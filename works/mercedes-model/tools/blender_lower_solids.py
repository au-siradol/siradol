"""Run in the PDF build environment, then Blender background mode. Only Blender outputs."""
import json,math,sys,runpy
from pathlib import Path
here=Path(__file__).resolve()
out=here.parents[3]/'outputs/mbm-ref/blender/tribune-123'
out.mkdir(parents=True,exist_ok=True)
raw=(here.parents[1]/'mbm-data.js').read_text()
D=json.loads(raw[raw.index('{'):raw.rindex('}')+1])
banks=[p for p in D['l2l']['parts'] if 'zs' in p]
def bearing(x,y):return math.degrees(math.atan2(y,x))%360

def prepare():
    import shapely as shp
    import numpy as np
    from shapely.geometry import Polygon,LineString,Point
    from shapely.ops import unary_union
    from scipy.spatial import cKDTree
    import pymupdf
    doc=pymupdf.open(Path.home()/'Desktop/Buy_me.pdf')
    lines=[item for path in doc[448].get_drawings() for item in path['items'] if item[0]=='l']
    def horizontal(y):
        a=min((i for i in lines if abs(i[1].x-i[2].x)>110 and abs(i[1].y-i[2].y)<.02),key=lambda i:abs(i[1].y-y))
        assert abs(a[1].y-y)<.05
        return a[1].y
    hall,stand,bottom=map(horizontal,(623.77,564.13,637.97))
    south=round(11.34-(hall-bottom)*4.86/(stand-hall),3)
    print('PDF 449 south base',south)
    by={}
    for p in banks:
        a=bearing(*Polygon(p['outer']).centroid.coords[0])
        k='south' if a>184 else 'west' if a>=121 else 'north' if a>65 else 'east'
        by.setdefault(k,[]).append(p)
    result={}
    for k,ps in by.items():
        base=south if k=='south' else 10.04
        # Close millimetre gaps where neighbouring strips were simplified separately.
        raw=unary_union([Polygon(p['outer']).buffer(0) for p in ps])
        g=raw.buffer(.015,join_style=2).buffer(-.015,join_style=2).simplify(.004)
        assert g.geom_type=='Polygon' and not g.interiors and abs(g.area-raw.area)<1
        samples=[(x,y,z) for p in ps for (x,y),z in zip(p['outer'],p['zs'])]
        tree=cKDTree([s[:2] for s in samples])
        def elev(x,y):
            a=bearing(x,y)
            high=14.33 if k!='south' else np.interp(a,[184,246],[14.33,15.61])
            dist,i=tree.query((x,y))
            z=samples[i][2]
            if dist>.04:
                dist,idx=tree.query((x,y),k=6)
                z=np.average([samples[j][2] for j in idx],weights=1/(.001+dist)**2)
            if abs(z-11.84)<.095:return 11.84
            if abs(z-high)<.10:return float(high)
            return z
        # Keep sections across the slope, weld common vertices and extrude only the perimeter.
        aa=[bearing(x,y) for x,y in g.exterior.coords]
        rays=[LineString([(0,0),(70*math.cos(math.radians(t)),70*math.sin(math.radians(t)))])
              for t in range(math.ceil(min(aa)),math.ceil(max(aa)))]
        network=unary_union([g.boundary,*rays])
        cells=[f for f in shp.get_parts(shp.polygonize([network])) if g.covers(f.representative_point())]
        verts=[];idx={};faces=[]
        def vertex(x,y):
            q=(round(x,6),round(y,6))
            if q not in idx:
                idx[q]=len(verts);verts.append([*q,round(elev(*q),5)])
            return idx[q]
        for cell in cells:
            for tri in shp.get_parts(shp.constrained_delaunay_triangles(cell)):
                ids=[vertex(*q) for q in tri.exterior.coords[:-1]]
                if len(set(ids))==3:faces.append(ids)
        from collections import Counter
        counts=Counter(tuple(sorted((a,b))) for tri in faces for a,b in zip(tri,tri[1:]+tri[:1]))
        rim=[e for e,n in counts.items() if n==1]
        assert max(counts.values())==2 and len(verts)-len(counts)+len(faces)==1
        assert abs(sum(Polygon([verts[i][:2] for i in t]).area for t in faces)-g.area)<.001
        print(k,len(ps),len(verts),round(g.area,2))
        result[k]=dict(vertices=verts,faces=faces,rim=rim,base=base)
    (out/'banks.json').write_text(json.dumps(result))
    # Use constrained triangles for concave floor boundaries and small shaft details.
    # Build sides from triangle edges to avoid unmatched collinear subdivisions.
    def shells(parts):
        records=[]
        for p in parts:
            poly=Polygon(p['outer'],p.get('holes',[])).buffer(0)
            for g in shp.get_parts(poly.buffer(.0001,join_style=2) if 'zs' not in p else poly):
                if g.area<1.e-6:continue
                heights=dict(zip(map(tuple,p['outer']),p.get('zs',[])))
                lookup={};v=[];tris=[]
                def get(q):
                    if q not in lookup:
                        z=heights[q] if heights else p.get('z',p.get('z1'))
                        lookup[q]=len(v);v.append([*q,min(22.1,z),p.get('z0',z-.7)])
                    return lookup[q]
                for tri in shp.get_parts(shp.constrained_delaunay_triangles(g)):
                    tris.append([get(q) for q in tri.exterior.coords[:-1]])
                edges=Counter(tuple(sorted((a,b))) for tri in tris for a,b in zip(tri,tri[1:]+tri[:1]))
                records.append([v,tris,[e for e,n in edges.items() if n==1]])
        return records
    import tribune_pdf
    revised,steps=tribune_pdf.rebuild(doc,D['floors']['L3']['parts'])
    probes=[]
    for step in steps:
        p=Polygon(step['outer']).representative_point()
        probes.append([240.8+4.316*p.x,304.3-4.316*p.y,step['z']])
    (out/'probes.json').write_text(json.dumps(probes))
    (out/'steps.json').write_text(json.dumps(shells(steps)))
    prepared=[shells(revised),shells([p for p in D['shafts'] if p['z0']<22.1])]
    (out/'plates.json').write_text(json.dumps(prepared))
if 'bpy' not in sys.modules:
    prepare()
    sys.exit()
import bpy,bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
m=runpy.run_path(str(here.with_name('blender_build.py')))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.name='Museum T | 123 solids'
sc.unit_settings.system='METRIC'
sc['scope']='PDF 35-38. In-place cutaway. Outer tribune stairs PDF 36-38. No new Twist or L2-L3 ramp.'
sc['bank_notes']='West UKRD +10.04 (56), also assumed north/east. South +10.183 derived from 449. No internal cavities.'
stats={}
def group(label):
    c=bpy.data.collections.new(label);sc.collection.children.link(c);return c
ground,one,two,bank,mid,three,core,context=[group(x) for x in ('00 Ground','01 L1','02 L2','02 Race bank','02 Mezzanine','03 L3','04 Cores','05 Existing shafts')]
white=(.83,.86,.89,1)
def build(c,name,fn,color=white,closed=False):
    bm=bmesh.new();fn(bm)
    if closed:
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0015)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.normal_update()
    if closed:
        flat=[e for e in bm.edges if e.is_manifold and all(abs(f.normal.z)>.999999 for f in e.link_faces) and e.calc_face_angle()<.0001]
        if flat:bmesh.ops.dissolve_edges(bm,edges=flat,use_verts=False)
        bm.normal_update()
    for f in bm.faces:f.smooth=abs(f.normal.z)<.001 or (c==bank and f.normal.z>.25)
    for e in bm.edges:
        e.smooth=e.is_manifold and e.calc_face_angle()<math.radians(22) and all(f.smooth for f in e.link_faces)
    bad=sum(not e.is_manifold or not e.is_contiguous for e in bm.edges)
    if closed:
        bm.faces.ensure_lookup_table()
        tree=BVHTree.FromBMesh(bm)
        hits=sum(a<b and not set(bm.faces[a].verts)&set(bm.faces[b].verts) for a,b in tree.overlap(tree))
        print(name,len(bm.verts),bad,hits,round(bm.calc_volume(),2),flush=True)
        assert not bad and not hits and bm.calc_volume()>0 and len(bm.verts)-len(bm.edges)+len(bm.faces)==2
    stats[name]=dict(vertices=len(bm.verts),bad_edges=bad)
    me=bpy.data.meshes.new(name);bm.to_mesh(me);bm.free()
    ob=bpy.data.objects.new(name,me);c.objects.link(ob);ob.color=color
    mat=bpy.data.materials.new(name);mat.diffuse_color=color;me.materials.append(mat)
    return ob
slab=m['add_slab'];floor=m['add_floor']
build(ground,'Site | E0',lambda b:[slab(b,p,-.7,0) for p in [D['ground_plan'],*D['ground_rooms']]],(.45,.51,.56,1))
for part in D['core_levels']:
    assert not part['holes']
    obj=build(core,'Solid core '+part['core'],lambda b:slab(b,part,0,part['z1']),(.47,.60,.66,1),True)
    # Preserve the entire E0-to-roof solid. A non-destructive cut exposes L3.
    obj['full_height']=part['z1']
    obj.scale.z=22.1/part['z1']
bank_data=json.loads((out/'banks.json').read_text())
def first(b):
    for p in D['floors']['L1']['parts']:floor(b,p)
    for p in D['l1']['seats']+D['l1']['escalator']:slab(b,p,0,p['z'])
    # Trim the existing wall heads only where they meet a newly filled bank.
    thickness=D['l1']['wall_t']
    bases=[(g['base'],BVHTree.FromPolygons([(x,y,0) for x,y,z in g['vertices']],g['faces']))
           for g in bank_data.values()]
    for w in D['l1']['walls']:
        tops=list(w['top'])
        for i,(a,bp) in enumerate(zip(w['pts'],w['pts'][1:])):
            u,v=Vector((*a,0)),Vector((*bp,0))
            n=max(1,math.ceil((v-u).length/.10))
            for h,tree in bases:
                if any(tree.find_nearest(u.lerp(v,j/n),thickness*.5+.002)[0] is not None for j in range(n+1)):
                    tops[i]=min(h,tops[i]);tops[i+1]=min(h,tops[i+1])
        m['add_wall'](b,w['pts'],thickness,5.62,tops)
build(one,'L1 | lobby and gallery',first)
for tag,st in D['drum_stairs'].items():
    build(one if max(p['z'] for p in st['blocks'])<6 else two,'Drum | '+tag,lambda b:[slab(b,p,p['z']-p['t'],p['z']) for p in st['blocks']])
build(two,'L2 | hall and offices',lambda b:[floor(b,p) for p in D['l2l']['parts'] if 'zs' not in p])
build(two,'L2 | existing walls and stair',lambda b:[slab(b,p,p['z0'],p['z1']) for p in D['l2_walls']])
build(mid,'Z2 | office mezzanine',lambda b:[slab(b,p,13.52,14.22) for p in D['mezzanine']['parts']],(.86,.72,.49,1))
def plates(b,records):
    for nodes,tris,rim in records:
        hi=[b.verts.new((x,y,z)) for x,y,z,_ in nodes]
        lo=[b.verts.new((x,y,h)) for x,y,_,h in nodes]
        for tri in tris:
            for row in (hi,lo):b.faces.new([row[i] for i in tri])
        for i,j in rim:b.faces.new((hi[i],hi[j],lo[j],lo[i]))
l3,service=json.loads((out/'plates.json').read_text())
build(three,'L3 | Collection and Legend',lambda b:plates(b,l3))
outer=build(three,'E3 | Tribune stairs 11 + 16 + 8',lambda b:plates(b,json.loads((out/'steps.json').read_text())),(.88,.75,.51,1))
outer['source']='PDF 36 + 38. Rises inferred from 11/16/8 lines and corresponding marks. Existing 0.70 m display depth.'
def surface(ob,x,y):
    tr=BVHTree.FromPolygons([v.co[:] for v in ob.data.vertices],[p.vertices[:] for p in ob.data.polygons])
    hit=tr.ray_cast(((x-240.8)/4.316,(304.3-y)/4.316,30),(0,0,-1))[0]
    return round(hit.z,4) if hit else None
tests=[]
for x,y,h in [(236.3,482.9,13.32),(303.6,445.9,16.20),(325.8,390.2,17.64)]:
    hits=[surface(o,x,y) for o in three.objects]
    print('landing',x,y,hits)
    assert hits==[None,h]
    tests.append([x,y,hits])
stats[outer.name]['landing_tests']=tests
for x,y,h in json.loads((out/'probes.json').read_text()):
    hits=[surface(o,x,y) for o in three.objects]
    assert hits==[None,h],(x,y,h,hits)
stats[outer.name]['checked_steps']=35
build(context,'Ancillary shafts | existing',lambda b:plates(b,service))
def wedge(b,g):
    top=[b.verts.new(v) for v in g['vertices']]
    bot=[b.verts.new((x,y,g['base'])) for x,y,z in g['vertices']]
    for tri in g['faces']:
        for row in (top,bot):b.faces.new([row[i] for i in tri])
    for i,j in g['rim']:b.faces.new([top[i],top[j],bot[j],bot[i]])
for k,g in bank_data.items():
    obj=build(bank,'Bank | '+k,lambda b:wedge(b,g),(.65,.78,.8,1),True)
    obj['soffit_m']=g['base']
    obj['basis']='PDF 449 scaled' if k=='south' else 'PDF 56 UKRD' if k=='west' else 'assumed from west'
    tr=BVHTree.FromPolygons([v.co[:] for v in obj.data.vertices],[p.vertices[:] for p in obj.data.polygons])
    tests=[]
    a,radii={'west':(140,[26,30,34,36]),'south':(270,[27,30,34]),'north':(90,[28,29]),'east':(52,[33,34])}[k]
    for r in radii:
        x,y=r*math.cos(math.radians(a)),r*math.sin(math.radians(a))
        lo=tr.ray_cast((x,y,0),(0,0,1))[0];hi=tr.ray_cast((x,y,30),(0,0,-1))[0]
        if lo and hi:
            assert abs(lo.z-g['base'])<.001 and hi.z>lo.z
            tests.append([a,r,round(hi.z,3),round(lo.z,3)])
    stats[obj.name]['ray_tests']=tests
    print(k,tests)
(out/'checks.json').write_text(json.dumps(stats,indent=2))
assert not any(row['bad_edges'] for row in stats.values()),stats
def setup(s):
    s.unit_settings.system='METRIC'
    s.world=bpy.data.worlds.new('Ink');s.world.color=(.033,.049,.069)
    s.render.engine='BLENDER_WORKBENCH';s.view_settings.view_transform='Standard'
    sh=s.display.shading
    sh.light='STUDIO';sh.color_type='OBJECT';sh.show_cavity=True;sh.cavity_type='BOTH'
    sh.curvature_ridge_factor=1.12;sh.curvature_valley_factor=1.6
    sh.background_type='WORLD';sh.show_shadows=True;sh.shadow_intensity=.29
    s.render.resolution_x=1728;s.render.resolution_y=1296;s.render.resolution_percentage=100
def render(s,label,direction):
    camera=bpy.data.objects.new(label,bpy.data.cameras.new(label))
    s.collection.objects.link(camera);s.camera=camera
    camera.data.type='ORTHO';camera.data.clip_end=600
    rot=Vector(direction).to_track_quat('Z','Y')
    s.view_layers[0].update()
    projected=[rot.inverted()@(o.matrix_world@v.co) for o in s.objects if o.type=='MESH' and (label!='Tribune' or o==outer) for v in o.data.vertices]
    bounds=[(min(t),max(t)) for t in zip(*projected)]
    centre=rot@Vector([(a+b)/2 for a,b in bounds])
    camera.location=centre+Vector(direction).normalized()*220;camera.rotation_euler=rot.to_euler()
    camera.data.ortho_scale=1.09*max((b-a)*f for (a,b),f in zip(bounds,[1,4/3]))
    s.render.filepath=str(out/(label+'.png'));bpy.ops.render.render(scene=s.name,write_still=True)
    return centre,rot
def study(name,groups,cut,explode=False):
    s=bpy.data.scenes.new('Museum T | '+name);setup(s)
    for g in groups:
        for ob in g.objects:
            o=ob.copy();s.collection.objects.link(o)
            if g==core:o.scale.z=cut/ob['full_height']
            if explode:o.location.z={three:36,two:18,mid:18,bank:18}.get(g,0)
    return s
setup(sc)
lower=study('L1 solids',[ground,one,core],9.4)
render(lower,'L1',(.42,-1,1.1))
second=study('L2 solids',[ground,one,two,bank,mid,core],15.65)
render(second,'L2',(.48,-1,1.32))
exploded=study('123 exploded',[one,two,bank,mid,three,core],58.1,True)
exploded['display_only']='Illustration. L2 and mezzanine moved up 18 m, L3 up 36 m. Use 123 solids for measurements.'
render(exploded,'exploded',(.52,-1,.58))
render(sc,'overview',(-.75,-1,.44))
render(sc,'L3',(.43,-1,1.14))
render(sc,'Tribune',(.42,-1,1.85))
centre,rot=render(sc,'assembled',(.64,-1,.48))
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':
        sp=a.spaces.active;sp.overlay.show_overlays=False
        sp.shading.color_type='OBJECT';sp.shading.show_cavity=True;sp.shading.show_shadows=True
        sp.region_3d.view_rotation=rot;sp.region_3d.view_location=centre
        sp.region_3d.view_distance=sc.camera.data.ortho_scale*.72
        sp.region_3d.view_perspective='ORTHO'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Museum-123-Tribune.blend'))
