"""A1 study v2. Run with scientific Python, then twist_a1_compare.py, then blender -b --factory-startup -P this_file. Requires the v1 loft and L1-3 survey.
Source: Desktop/Buy_me.pdf (PDF indices are one-based) and the L1-3 survey blend.
The only new architectural mesh is an interpolated envelope. No construction claim.
"""
from pathlib import Path
import math, sys, json
here = Path(__file__).resolve()
base = here.parents[3]/'outputs/mbm-ref/blender'
out = base/'twist-a1-v2'
out.mkdir(exist_ok=True,parents=True)
spec = out/'loft.json'
def prepare():
    import numpy as np
    import pymupdf as fitz
    from scipy.optimize import brentq
    from scipy.interpolate import PchipInterpolator, CubicSpline
    from scipy.ndimage import gaussian_filter1d
    from shapely.geometry import Polygon, LineString, Point
    doc=fitz.open(Path.home()/'Desktop/Buy_me.pdf')
    src=(here.parents[1]/'mbm-data.js').read_text()
    data=json.loads(src[src.index('{'):src.rindex('}')+1])
    cores={o['core']:np.array(o['outer']) for o in data['core_levels']}
    M=4.316
    def xy(p):return (np.asarray(p)-[240.8,304.3])/[M,-M]
    def pdf(p):return np.asarray(p)*[M,-M]+[240.8,304.3]
    def circle(p):
        x,y,c=np.linalg.lstsq(np.c_[2*p,np.ones(len(p))],(p*p).sum(1),rcond=None)[0]
        ctr=np.array([x,y])
        R=math.sqrt(c+x*x+y*y)
        return ctr,R,float(np.max(np.abs(np.linalg.norm(p-ctr,axis=1)-R)))
    v=doc[37].get_drawings()
    def path(i,start=0,end=None):
        t=v[i]['items'][start:end]
        assert all(j[0]=='l' for j in t)
        assert max([abs(l[2]-h[1]) for l,h in zip(t,t[1:])]+[0])<.04
        return xy([tuple(t[1]) for t in t]+[tuple(t[-1][2])])
    arc=np.vstack([path(16275),path(13991,35)[1:]])
    ext=[path(i) for i in (2781,16290,15459)]
    fac=path(7951)
    C,R,err=circle(arc)
    A,ra,ea=circle(np.vstack(ext))
    F,rf,ef=circle(fac)
    # Polar stations follow a single plan circle. Positive offset goes away from the atrium.
    zero=math.radians(150)
    def sd(p):
        q=np.asarray(p)-C
        return R*((np.arctan2(q[...,1],q[...,0])-zero+np.pi)%(2*np.pi)-np.pi),np.linalg.norm(q,axis=-1)-R
    def direction(s):
        return np.stack((np.cos(s/R+zero),np.sin(s/R+zero)),axis=-1)
    def position(s,d):
        return C+np.asarray(R+d)[...,None]*direction(s)
    def crossing(s,c,r,sign):
        b=(direction(s)*(c-C)).sum(-1)
        return b+sign*np.sqrt(np.maximum(0,r*r+b*b-np.dot(c-C,c-C)))-R
    def oa(s):return crossing(s,A,ra,-1)
    def of(s):return crossing(s,F,rf,1)
    tl=cores['TL'][[0,-1]]
    south=cores['B'][[-1,0]]
    (s0,so),(d0,do)=sd(tl)
    (sb,se),(db,de)=sd(south)
    sc=brentq(lambda t:oa(t)-of(t),14,17)
    tip=brentq(of,41,45)
    print('stations',s0,so,sb,se,sc,tip,'offsets',d0,do,db,de)
    def ease(t):
        t=np.clip(t,0,1)
        return t**3*(10-15*t+6*t*t)
    # Match L1 core faces, which are slightly displaced from the L3 drawing.
    # Smooth radial correction on the contact interval, including chord clearance.
    def inside(t):
        edge=south[1]-south[0]
        normal=np.array([edge[1],-edge[0]])
        chord=((south[0]-C)@normal)/(direction(t)@normal)-R
        def gradient(x):
            def value(s):return ((south[0]-C)@normal)/(direction(s)@normal)-R
            return (value(x+.001)-value(x-.001))/.002
        head=CubicSpline([s0,4,sb],[d0,0,db],bc_type=('natural',(1,gradient(sb))))
        tail=CubicSpline([se,25,tip],[de,0,0],bc_type=((1,gradient(se)),(1,0)))
        return np.where(t<sb,head(t),np.where(t>se,tail(t),chord))
    def outside(t):return np.minimum(oa(t),of(t))+(do-oa(so))*(1-ease((t-so)/4))
    # Page 57 analogue. Calibrate in metres with E3 FFB +17.64 and UKRD +16.94.
    # Read the outer contour, excluding the cladding, the enclosed cavity and stair recess.
    sec=doc[56].get_drawings()
    def section_vertices(ids,x1,x2):
        p=sorted(set((float(x.x),float(x.y)) for i in ids for l in sec[i]['items']
                     if l[0]=='l' for x in l[1:] if x1<=x.x<=x2))
        p=np.array(p)
        return p[np.r_[True,np.diff(p[:,0])>.01]]
    under=section_vertices(range(27924,27930),215,370.5)
    crown=section_vertices(range(27918,27923),281,338.8)
    crown=np.vstack([[[214.78,444.73],[266,444.73],[269.12,444.73]],crown,[[350.48,484.16],[370.48,485.8]]])
    dz=4.68
    # Place the E4/E5 cut approximately at A1 by rotating the registered E3 section line.
    # Translation applies only to this comparison, never to the original floor mesh.
    def transfer(p):
        m=np.array([322.324565,357.160416])+(p[:,0:1]-262.919)*M/9.736*np.array([.869963,.493116])
        q=(m-[240.8,304.3])@np.array([[-.5,math.sqrt(.75)],[-math.sqrt(.75),-.5]])+[240.8,304.3]
        return np.c_[xy(q),17.64+(541.989-p[:,1])/9.736-dz]
    t57,b57=map(transfer,(crown,under))
    # Surveyed Schott is from a different sector. Both rotated faces are reference only.
    survey=json.loads((base/'twist-guides/survey.json').read_text())
    t85,b85,t85b,b85b=[np.array(survey['profiles'][j]) for j in [0,1,3,4]]
    hi,lo=22.95,15.83
    def curve(ref,cap,z0,z1,width):
        xp=sd(ref[:,:2])[1]
        assert (np.diff(xp)>0).all(),xp
        xx=np.arange(-2,24,.01)
        # Use a narrow fairing filter on the digitised section, including the stair exclusion.
        zz=PchipInterpolator(np.r_[-2,xp,cap,24],np.r_[z0,ref[:,2],z1,z1])(xx)
        return CubicSpline(xx,gaussian_filter1d(zz,width/.01))
    T57=curve(t57,15,hi,t57[-1,2],.18)
    B57=curve(b57,15,20.51,b57[-1,2],.10)
    TF=curve(t85,13,hi,17.19,.128)
    TB=curve(t85b,13,hi,17.19,.128)
    B85=curve((b85+b85b)/2,12.85,20.65,lo,.12)
    # p39 adjacent slab levels. Tip assignment and 1.36 m return depth are assumptions.
    # p58/81 and the two superposed views on pp82-83 show a high continuation,
    # a deep root and a rising soffit toward the facade, not a sagging crest.
    tip_top=21.96
    tip_low=tip_top-(17.19-lo)
    def profile_width(t,w):
        # Preserve the original d spacing through the reference cut. Fade into
        # similar sections, with a common grid tracking the entire narrowing crest.
        loss=np.maximum(15.5-w,0)
        return w+ease((t-20)/3)*(loss-2.3*np.tanh(loss/2.3))
    def levels(t,d):
        near=ease((t-s0)/(12.96-s0))
        weight=ease((t-12.96)/np.maximum(1.4,12.62+.77*(.5*(d+12.6-np.hypot(d-12.6,.65)))-12.96))
        phase=ease((t-11.92)/2.05)
        top=((1-phase)*TF(d)+phase*TB(d))*(1-weight)+T57(d)*weight
        low=B85(d)*(1-weight)+B57(d)*weight
        top=hi+near*(top-hi)
        low=lo+near*(low-lo)
        # Keep the p57 cut. Fair the remaining width into a tapered, lifting wing.
        # The crown stays high while the soffit and the outer edge converge.
        u=np.clip((t-21.8)/(tip-21.8),0,1)
        crown=hi+(tip_top-hi)*ease((t-se)/(tip-se))
        w=outside(t)-inside(t)
        r=np.clip((d-inside(t))/np.maximum(w,.001),0,1)
        # Linear rise with short tangent run-in at the transferred cut.
        rise=u*u*(2-u)
        edge_top=18.73+(tip_top-18.73)*rise
        edge_low=17.26+(tip_low-17.26)*rise
        # Carry the profile across a shrinking width. Keep a defined crest without a second hump.
        fw=profile_width(t,w)
        q=inside(t)+r*fw
        h=(hi-T57(q))/(hi-T57(inside(t)+fw))
        l=(B57(inside(t))-B57(q))/(B57(inside(t))-B57(inside(t)+fw))
        t2=crown-(crown-edge_top)*h
        l2=tip_low-(tip_low-edge_low)*l
        blend=ease((t-20.6)/3.7)
        return (1-blend)*top+blend*t2,(1-blend)*low+blend*l2
    def fair_return(t,d,top,low):
        # Carry the outer tangent across the cut rather than flattening at the section.
        # The inboard samples of the transferred profiles retain their elevations.
        from scipy.interpolate import CubicHermiteSpline
        edge=outside(t)
        old=levels(t,edge)[1]
        target=CubicHermiteSpline([12.96,sc,17.73,22.2,tip],
                                  [lo,15.90,16.21,17.26,tip_low],
                                  [0,.07,.21,.173,.161])(np.clip(t,12.96,tip))
        r=(d-inside(t))/(edge-inside(t))
        fade=ease((t-13.0)/2.55)
        periphery=ease((r-.74)/.26)
        broad=ease((t-21.8)/4.5)
        delta=(target-old)*fade*(periphery*(1-broad)+broad*ease(r))
        return top+delta,low+delta
    # One mesh with a shared rim. A single vertex pair closes the pointed facade end.
    stations=np.r_[np.linspace(s0,sb,48,endpoint=False),np.linspace(sb,sc,20,endpoint=False),
                   np.linspace(sc,se,20,endpoint=False),np.linspace(se,tip,74,endpoint=False)]
    n=len(stations)
    k=56
    U=np.linspace(0,1,k+1)[None,:]
    t=stations[:,None]
    a=inside(t)
    b=outside(t)
    # Keep the grid aligned with the crest so a changing width cannot scallop the highlights.
    width=b-a
    ww=profile_width(t,width)
    mid=.5*(.86*ww+6.4-np.hypot(.86*ww-6.4,.24*ww/(1+ww)))*width/ww
    fixed=np.r_[np.linspace(0,3.9,16,endpoint=False),np.linspace(3.9,5.6,19,endpoint=False),
                np.linspace(5.6,6.4,5,endpoint=False)]/6.4
    d=a+np.hstack((mid*fixed,mid+(width-mid)*np.linspace(0,1,17)))
    tt=t+U*(so-s0)*(1-ease((t-s0)/5))
    p=position(tt,d)
    p[0]=tl[0]+U[0,:,None]*(tl[1]-tl[0])
    top,low=fair_return(tt,d,*levels(tt,d))
    z=np.stack((top,low),axis=-1)
    xyz=np.concatenate((np.repeat(p[:,:,None,:],2,axis=2),z[...,None]),axis=-1)
    vertices=np.vstack((xyz.reshape(-1,3),np.c_[np.tile(position(tip,0),(2,1)),[tip_top,tip_low]]))
    faces=[];groups=[]
    def add(inds,tag):faces.append(list(inds));groups.append(tag)
    def idx(i,j):return 2*(i*(k+1)+j) if i<n else len(vertices)-2
    for i in range(n):
        for j in range(k):
            a0,b0,c0,d0i=idx(i,j),idx(i+1,j),idx(i+1,j+1),idx(i,j+1)
            face=[a0,b0,c0,d0i] if i<n-1 else [a0,b0,d0i]
            add(face,0);add([x+1 for x in face[::-1]],1)
        for j,tag in [(0,2),(k,3 if stations[i]<sc else 4)]:
            a0,b0=idx(i,j),idx(i+1,j)
            add([a0,a0+1,b0+1,b0],tag)
    for j in range(k):
        e=idx(0,j);add([e,e+1,e+3,e+2],5)
    footprint=Polygon(np.vstack((p[:,0],position(tip,0),p[::-1,-1])))
    assert footprint.is_valid and np.min(top-low)>.4
    metrics={'plan_arc_radius_m':R,'plan_fit_max_m':err,'outer_fit_max_m':ea,'facade_fit_max_m':ef,
             'drawn_arc_m':LineString(arc).length,'footprint_m2':footprint.area,
             'core_overlap_m2':{c:Polygon(cores[c]).intersection(footprint).area for c in ('TL','B')},
             'core_gap_m':{c:Polygon(cores[c]).distance(footprint) for c in ('TL','B')},
             'min_depth_m':float(np.min(top-low)),'max_depth_m':float(np.max(top-low))}
    rail=p[:,0]
    metrics['rail_max_offset_m']=max(LineString(rail).distance(Point(q)) for q in arc)
    dirs=np.diff(rail,axis=0);dirs/=np.linalg.norm(dirs,axis=1)[:,None]
    metrics['rail_max_turn_deg']=float(np.degrees(np.arccos(np.clip((dirs[1:]*dirs[:-1]).sum(1),-1,1))).max())
    print('metrics',metrics)
    guide=dict(plan=[np.c_[q,np.full(len(q),17.28)].tolist() for q in [arc,*ext,fac]],
               analogue=[q.tolist() for q in (t57,b57,t85,b85,t85b,b85b)],
               interpolated=[xyz[:,j,0,:].tolist() for j in (0,k)]+[xyz[i,:,0,:].tolist() for i in (9,24,38,58,75,92,108,126,143)])
    spec.write_text(json.dumps(dict(vertices=vertices.round(7).tolist(),faces=faces,groups=groups,
                    guides=guide,metrics=metrics,rows=n,cols=k,corner=int(np.argmin(abs(stations-sc))))))
if 'bpy' not in sys.modules:
    prepare()
    sys.exit()

import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
bpy.ops.wm.read_factory_settings(use_empty=True)
D=json.loads(spec.read_text())
sc=bpy.context.scene
sc.name='01  A1  |  Core to core'
with bpy.data.libraries.load(str(base/'twist-guides/Museum-123-Guides.blend')) as (src,dst):
    dst.scenes=['Survey | L1-3']
full=dst.scenes[0]
full.name='04  A1  |  L1-3 overlay'
for col in list(full.collection.children):
    if col.name.startswith(('10 ','11 ','12 ','13 ')):full.collection.children.unlink(col)
full['scope']='Study overlay. Original floors intact. No Boolean work or change to survey.'
def group(scene,name):
    c=bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c
def material(o,color):
    mat=bpy.data.materials.new(o.name)
    mat.diffuse_color=(*color,1)
    o.data.materials.append(mat)
    o.color=mat.diffuse_color
study=group(sc,'A1   |   INTERPOLATED solid')
context=group(sc,'Context   |   core geometry from L1')
solo=bpy.data.scenes.new('02  A1  |  Solid only')
refs=bpy.data.scenes.new('03  A1  |  Interpolation map')
for sn in (solo,refs,full):sn.collection.children.link(study)
for o in list(full.objects):
    if o.name in ['Solid core TL','Solid core B']:
        c=o.copy();c.data=o.data.copy();context.objects.link(c)
        c.name=o.name+' | display cut'
        c.scale.z=29/c['full_height']
        c.data.materials.clear();material(c,(.68,.72,.77))
me=bpy.data.meshes.new('A1 | closed loft')
me.from_pydata(D['vertices'],[],D['faces'])
assert not me.validate()
bm=bmesh.new();bm.from_mesh(me)
bm.faces.ensure_lookup_table()
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.normal_update()
for f in bm.faces:f.smooth=True
for e in bm.edges:
    e.smooth=len({D['groups'][f.index] for f in e.link_faces})==1
report=D['metrics']
report.update(vertices=len(bm.verts),faces=len(bm.faces),volume_m3=bm.calc_volume(signed=True),
              bad_edges=sum(not e.is_contiguous or not e.is_manifold for e in bm.edges),
              euler=len(bm.verts)-len(bm.edges)+len(bm.faces))
bm.to_mesh(me)
bmesh.ops.triangulate(bm,faces=list(bm.faces),quad_method='FIXED')
bm.faces.ensure_lookup_table();bm.faces.index_update()
tree=BVHTree.FromBMesh(bm)
report['intersections']=sum(i<j and not set(bm.faces[i].verts).intersection(bm.faces[j].verts) for i,j in tree.overlap(tree))
report['min_triangle_area_m2']=min(f.calc_area() for f in bm.faces)
print('QA',report,flush=True)
assert report['intersections']==report['bad_edges']==0 and report['euler']==2 and report['volume_m3']>0
assert report['min_triangle_area_m2']>1e-9
bm.free()
obj=bpy.data.objects.new('Twist A1 | INTERPOLATED | D sector',me)
study.objects.link(obj);material(obj,(.025,.51,.27))
obj['source']='Buy_me.pdf 54-58, 81-83. Plan 38 XY. Section 57 and Schott 85 are rotated analogues.'
obj['status']='Whole envelope is a hypothesis. Smooth station blending, -4.68 m shift, taper and end conditions are interpreted.'
obj['reference']='03 | Blue = plan XY only, pink = transferred section, amber = loft interpolation.'
obj['context']='Uncut existing slabs in 04. Mesh is not united with building.'
obj['projected_arc_m']=report['drawn_arc_m']
obj['contact_TL_B']='End cap at TL. Tangent run at B. L1 footprints.'
sc.view_layers[0].objects.active=obj
k=D['cols'];n=D['rows']
for label,indices in [('01 | Top - interpolation',range(0,len(me.vertices),2)),
                      ('02 | Soffit - interpolation',range(1,len(me.vertices),2)),
                      ('03 | Core edge - adjusted XY',[i*(k+1)*2+h for i in range(n) for h in (0,1)]),
                      ('04 | Facade return - interpolated Z',[2*(i*(k+1)+k)+h for i in range(D['corner'],n) for h in (0,1)])]:
    obj.vertex_groups.new(name=label).add(list(indices),1,'REPLACE')
obj['V2']='Interpreted wing to +21.96 and root soffit to +15.83. Reference overlays in Comparison.png.'
for label,rows in [('05 | V2 root interpolation',range(48)),('06 | V2 wing interpolation',range(89,n))]:
    ids=[i*2*(k+1)+j for i in rows for j in range(2*(k+1))]
    if 89 in rows:ids.extend([len(me.vertices)-2,len(me.vertices)-1])
    obj.vertex_groups.new(name=label).add(ids,1,'REPLACE')
def line(name,paths,color,rad):
    col=group(refs,name)
    cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.bevel_depth=rad;cu.bevel_resolution=1;cu.use_fill_caps=True
    for path in paths:
        sp=cu.splines.new('POLY');sp.points.add(len(path)-1)
        for a,b in zip(sp.points,path):a.co=(*b,1)
    ob=bpy.data.objects.new(name,cu);col.objects.link(ob);material(ob,color);ob.show_in_front=True
    return ob
line('BLUE | p38 XY projected at +17.28',D['guides']['plan'][:-1]+[[q for q in D['guides']['plan'][-1] if -41<q[1]<-5]],(.03,.36,1),.083)
line('PINK | p57 and p85 transferred | test only',D['guides']['analogue'],(.95,.04,.29),.069)
line('AMBER | generated profiles and rails',D['guides']['interpolated'],(1,.54,.03),.043)
# Compare the actual mesh, sampling vertical rays through each transferred template.
tree=BVHTree.FromPolygons([v.co for v in me.vertices],[p.vertices[:] for p in me.polygons])
checks=[]
for j,ref in enumerate(D['guides']['analogue']):
    top=j%2==0
    pairs=[]
    for x,y,z in ref:
        q=tree.ray_cast((x,y,40 if top else 0),(0,0,-1 if top else 1))[0]
        pairs.append([x,y,z,q.z if q is not None else None])
    errs=[abs(a-b) for x,y,a,b in pairs if b is not None]
    checks.append(pairs)
    report['section_'+str(j)]={'total':len(ref),'hits':len(errs),'mean_abs_m':sum(errs)/len(errs),'max_abs_m':max(errs)}
(out/'mesh-check.json').write_text(json.dumps(report,indent=2))
(out/'sections.json').write_text(json.dumps(checks))
note=bpy.data.texts.new('A1 - READ ME')
note.write("""V2   /   WEST TWIST   /   ONE INTERPOLATED STUDY     |     metres
01   The two original L1 footprints are shown with a display cut at +29 m.
02   Same single solid, isolated.
03   Toggle the colour collections. Blue paths represent p38 plan data at an arbitrary common height.
     Pink curves are transferred sections, not sections measured in situ. Amber paths follow the loft.
04   Check fit against the unchanged L1-3 model. Adjacent slabs may overlap this design study.

p58, p81 and pp82-83 are visual references. See Comparison.png for the fixed registrations.
The tip borrows +21.96 m from the adjoining p39 floor, and its 1.36 m thickness is inferred.
The TL root extends to +15.83 m by analogy. The entire wing lift and root depth are interpolated.
The green volume is an interpolated outer shell. No internal diaphragms, stair recesses or facade detailing.
PDF 54-58 and 81-83 establish form and relationships. PDF 38 provides the circular plan rails.
The core side follows a fair curve tangent to the B contact and fitted to TL.
Page 57 is rotated from another sector and shifted down 4.68 m. The two p85 Schott contours are
rotated and lowered by the same height. Neither registration is verified for this member.
Profile blending, height at the two ends, facade closure and thickness away from the sections are inferred.
The two layers in 04 are intentionally overlaid for comparison. No existing floor was cut or replaced.
""")
def view(sn,key,vec,objs,scale=1.15):
    sn.unit_settings.system='METRIC'
    sn.world=bpy.data.worlds.new(key);sn.world.color=(.035,.05,.069)
    sn.render.engine='BLENDER_WORKBENCH';sn.view_settings.view_transform='Standard'
    sn.render.resolution_x=1600;sn.render.resolution_y=1100;sn.render.resolution_percentage=100
    sn.render.image_settings.file_format='PNG';sn.render.film_transparent=False
    sh=sn.display.shading;sh.color_type='MATERIAL';sh.light='STUDIO'
    sh.background_type='WORLD';sh.show_shadows=True;sh.show_cavity=True;sh.cavity_type='BOTH'
    sh.curvature_ridge_factor=.65;sh.curvature_valley_factor=.8;sh.show_specular_highlight=True
    sh.show_object_outline=False
    sn.display.render_aa='16'
    cam=bpy.data.objects.new(key,bpy.data.cameras.new(key));sn.collection.objects.link(cam)
    rot=Vector(vec).to_track_quat('Z','Y')
    pts=[rot.inverted()@(o.matrix_world@v.co) for o in objs for v in o.data.vertices]
    bounds=[(min(a),max(a)) for a in zip(*pts)]
    ctr=rot@Vector([(x+y)*.5 for x,y in bounds])
    cam.data.type='ORTHO';cam.data.clip_end=500
    cam.data.ortho_scale=scale*max(bounds[0][1]-bounds[0][0],(bounds[1][1]-bounds[1][0])*1600/1100)
    cam.location=ctr+Vector(vec).normalized()*180;cam.rotation_euler=rot.to_euler()
    sn.camera=cam;sn.render.filepath=str(out/(key+'.png'))
    bpy.ops.render.render(scene=sn.name,write_still=True)
    return ctr,rot,cam.data.ortho_scale
bpy.context.view_layer.update()
objs=[obj,*context.objects]
view(solo,'Underside',(-1,.42,-.58),[obj])
view(solo,'Solid',(-.98,-.45,.53),[obj])
view(refs,'Profiles',(-1,-.45,.95),[obj],1.28)
view(full,'Levels',(-1,-.32,.84),[o for o in full.objects if o.type=='MESH'],1.06)
ctr,rot,width=view(sc,'A1',(-1,-.35,.79),objs,1.09)
# Render the same perspective registrations used in twist_a1_compare.py.
registration=json.loads((out/'registration.json').read_text())
for ix,(page,reg) in enumerate(registration.items(),5):
    az,el,s,dx,dy,p=reg['camera']
    x0,y0,x1,y1=reg['crop']
    w,h=x1-x0,y1-y0
    sn=bpy.data.scenes.new('%02d  A1  |  PDF %s'%(ix,page))
    sn.collection.children.link(study)
    sn.unit_settings.system='METRIC'
    sn.render.engine='BLENDER_WORKBENCH';sn.view_settings.view_transform='Standard'
    sn.world=sc.world
    sh=sn.display.shading
    sh.color_type='MATERIAL';sh.light='STUDIO';sh.show_cavity=False;sh.show_object_outline=False
    sn.display.render_aa='16'
    mult=math.ceil(1350/w)
    sn.render.resolution_x=w*mult;sn.render.resolution_y=h*mult;sn.render.resolution_percentage=100
    cam=bpy.data.objects.new('PDF '+page,bpy.data.cameras.new('Lens '+page));sn.collection.objects.link(cam)
    c=cam.data;c.type='PERSP';c.sensor_fit='HORIZONTAL';c.clip_start=25;c.clip_end=1250
    sin,cos=math.sin,math.cos
    ctr0=Vector((0,0,22.95))
    if page=='82-83':
        axis=Vector((cos(az),sin(az),0))
        dist=1/(p*cos(el))
        ctr0.z+=dist*sin(el)
        dy-=dist*sin(el)*s
    else:
        axis=Vector((cos(az)*cos(el),sin(az)*cos(el),sin(el)))
        dist=1/p
    cam.location=ctr0+axis*dist;cam.rotation_euler=axis.to_track_quat('Z','Y').to_euler()
    c.lens=s*dist*c.sensor_width/w
    c.shift_x=(w*.5+x0-dx)/w;c.shift_y=(dy-y0-h*.5)/w
    sn.camera=cam;sn.view_layers[0].update()
    sn.render.filepath=str(out/('PDF-'+page+'.png'))
    bpy.ops.render.render(scene=sn.name,write_still=True)
    from bpy_extras.object_utils import world_to_camera_view
    # Check the actual Blender projection against the same native pixel coordinates.
    err=0
    for v in list(me.vertices)[::91]:
        a,b,z0=v.co;z0-=22.95
        H=a*cos(az)+b*sin(az)
        X=-a*sin(az)+b*cos(az)
        Z=z0 if page=='82-83' else z0*cos(el)
        k0=s/(1-p*(cos(el)*H+(0 if page=='82-83' else z0*sin(el))))
        u,vv,_=world_to_camera_view(sn,cam,v.co)
        err=max(err,abs(u*w+x0-reg['camera'][3]-X*k0),abs((1-vv)*h+y0-reg['camera'][4]-(H*sin(el)-Z)*k0))
    print('Camera projection error (px)',page,err)
    assert err<.05
    sn['camera_check_px']=err
img=bpy.data.images.load(str(out/'Comparison.png'));img.pack();img.use_fake_user=True
note.write('05-07   Use camera view (Numpad 0) for the 58, 81 and 82-83 registrations. Image Editor > Comparison.png holds the line study.\n')
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type!='VIEW_3D':continue
        sp=area.spaces.active;sp.overlay.show_overlays=False
        sh=sp.shading;sh.type='SOLID';sh.color_type='MATERIAL';sh.light='STUDIO'
        sh.show_cavity=True;sh.show_shadows=True;sh.show_object_outline=False
        rv=sp.region_3d;rv.view_perspective='ORTHO';rv.view_rotation=rot;rv.view_location=ctr;rv.view_distance=width*.67
bpy.context.window.scene=sc
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Twist-A1-v2.blend'),compress=True)
