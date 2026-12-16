"""Build a standalone interpretive Twist and a separate p85 solid in factory Blender."""
import bpy, bmesh, json, math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
root = Path(__file__).resolve().parents[3]
out = root/'outputs/mbm-ref/twist-prototype'
out.mkdir(parents=True, exist_ok=True)
raw = (root/'works/mercedes-model/mbm-data.js').read_text()
d = json.loads(raw[raw.index('{'):raw.rindex('}')+1])['twist_section']
# Approximate design rails picked on adjoining 2x raster views, p78 and p79.
# 5.5m grid ~114px. Coordinates are for a study only, not survey coordinates.
rails = [((420,430),(430,479)),((510,425),(520,508)),((666,410),(680,590)),
         ((880,400),(886,758)),((1090,390),(1020,730)),((1300,417),(1060,835)),
         ((1320,555),(1140,950)),((1360,690),(1165,1060)),
         ((1410,900),(1250,1230)),((1470,1150),(1330,1310))]
def rail(t,side):
    x=t*(len(rails)-1)
    k=min(int(x),len(rails)-2)
    u=x-k
    a,b,c,e=[Vector(rails[max(0,min(len(rails)-1,k+i))][side]) for i in (-1,0,1,2)]
    q=b+0.5*u*((c-a)+u*((2*a-5*b+4*c-e)+u*(3*b-3*c+e-a)))
    return Vector(((q.x-960)*5.5/114,(700-q.y)*5.5/114))
def mix(a,b,t): return a+(b-a)*t
def sample(t,i,local):
    f,b=d['front'],d['back']
    if local:
        xy=(mix(f['stations'][i],b['stations'][i],t),t)
    else:
        xy=rail(t,0).lerp(rail(t,1),i/240)
    z=[mix(f[key][i],b[key][i],t) for key in ('top','bottom')]
    if not local:
        # Continuous illustrative transition to the two floor edges. No extrapolated
        # heights are represented as measured B3 stations.
        weight=abs(2*t-1)**2
        end=27.63 if t<.5 else 21.96
        z=[mix(v,end-j*(.5 if t<.5 else 1.45),weight) for j,v in enumerate(z)]
    return [(*xy,v) for v in z]
def solid(scene,local):
    n,m=(1,240) if local else (144,120)
    verts=[]; faces=[]
    def idx(j,i,s): return 2*(j*(m+1)+i)+s
    for j in range(n+1):
        for i in range(m+1):
            verts.extend(sample(j/n,i*240//m,local))
    for j in range(n):
        for i in range(m):
            for s in (0,1):
                faces.append([idx(j,i,s),idx(j,i+1,s),idx(j+1,i+1,s),idx(j+1,i,s)])
        for i in (0,m):
            faces.append([idx(j,i,0),idx(j+1,i,0),idx(j+1,i,1),idx(j,i,1)])
    for j in (0,n):
        for i in range(m):
            faces.append([idx(j,i,0),idx(j,i+1,0),idx(j,i+1,1),idx(j,i,1)])
    name='Schott | 1 m envelope' if local else 'Twist B3 | interpretive envelope'
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],faces)
    bm=bmesh.new();bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    if bm.calc_volume(signed=True)<0: bmesh.ops.reverse_faces(bm,faces=list(bm.faces))
    bm.normal_update()
    for edge in bm.edges: edge.smooth=edge.calc_face_angle()<math.radians(32)
    for face in bm.faces:face.smooth=True
    bad=sum(not e.is_manifold or not e.is_contiguous for e in bm.edges)
    bm.faces.ensure_lookup_table()
    tree=BVHTree.FromBMesh(bm)
    collisions=sum(a<b and not set(bm.faces[a].verts).intersection(bm.faces[b].verts) for a,b in tree.overlap(tree))
    stats=dict(non_manifold_or_flipped=bad,intersections=collisions,volume=round(bm.calc_volume(),4),
               min_area=min(f.calc_area() for f in bm.faces),vertices=len(verts))
    print(name,stats,flush=True)
    assert not bad and not collisions and stats['min_area']>0
    bm.to_mesh(me);bm.free()
    ob=bpy.data.objects.new(name,me);scene.collection.objects.link(ob)
    ob['basis']='PDF 85 interpolated outer curves, nominal depth' if local else 'PDF 78-79 approximate rails, PDF 85 profile family. Illustrative height transition.'
    ob['scope']='Exterior only. Internal cavities and global registration unresolved.'
    material=bpy.data.materials.new('Warm concrete')
    material.diffuse_color=(.88,.80,.68,1)
    me.materials.append(material)
    return ob,stats
def view(sc,ob,direction,file):
    cam=sc.camera
    rot=Vector(direction).to_track_quat('Z','Y')
    p=[rot.inverted()@v.co for v in ob.data.vertices]
    limits=[(min(c),max(c)) for c in zip(*p)]
    target=rot@Vector([(a+b)/2 for a,b in limits])
    cam.location=target+Vector(direction).normalized()*100
    cam.rotation_euler=rot.to_euler()
    cam.data.ortho_scale=1.18*max((b-a)*scale for (a,b),scale in zip(limits,(1,1.6)))
    sc.render.filepath=str(out/file)
    bpy.ops.render.render(scene=sc.name,write_still=True)
    return target,rot
def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    report={}
    for local in (False,True):
        sc=bpy.data.scenes.new('02 Schott | PDF 85') if local else bpy.context.scene
        if not local:sc.name='01 Twist | B3 study'
        sc.unit_settings.system='METRIC'
        ob,report[sc.name]=solid(sc,local)
        cam=bpy.data.objects.new('Orthographic',bpy.data.cameras.new('Orthographic'))
        sc.collection.objects.link(cam);sc.camera=cam;cam.data.type='ORTHO';cam.data.clip_end=500
        sc.world=bpy.data.worlds.new('Slate');sc.world.color=(.055,.075,.1)
        sc.render.engine='BLENDER_WORKBENCH'
        sh=sc.display.shading;sh.light='STUDIO';sh.color_type='MATERIAL';sh.show_cavity=True
        sh.background_type='WORLD';sh.show_shadows=True
        sc.render.resolution_x=1280;sc.render.resolution_y=800;sc.render.resolution_percentage=100
        if local:
            view(sc,ob,(.38,-1,.38),'schott-solid.png')
        else:
            view(sc,ob,(-.4,-.7,-.65),'underside.png')
            target,rot=view(sc,ob,(.9,-1,.85),'twist.png')
            for screen in bpy.data.screens:
                for area in screen.areas:
                    if area.type=='VIEW_3D':
                        sp=area.spaces.active;sp.overlay.show_overlays=False
                        r=sp.region_3d;r.view_rotation=rot;r.view_location=target
                        r.view_perspective='ORTHO';r.view_distance=cam.data.ortho_scale*.72
            bpy.ops.export_scene.gltf(filepath=str(out/'Twist-B3.glb'),use_active_scene=True,export_cameras=False)
    with bpy.data.libraries.load(str(out/'twist-sections-study.blend')) as (src,dst):
        dst.scenes = [s for s in src.scenes if s.startswith('Twist - PDF85')]
    assert len(dst.scenes)==1
    dst.scenes[0].name='03 Front and Back | PDF 85'
    report['scope']='Concept massing only. No building placement. Openings illustrated in scene 03 only.'
    (out/'assembly-check.json').write_text(json.dumps(report,indent=2))
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Twist-B3.blend'))
if __name__=='__main__' and bpy.app.background:build()
