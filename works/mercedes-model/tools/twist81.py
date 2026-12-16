"""Run with Python + PyMuPDF for overlays, then Blender -b --factory-startup -P twist81.py."""
from pathlib import Path
from math import hypot
import sys
out=Path(__file__).resolve().parents[3]/'outputs/mbm-ref/twist81'
out.mkdir(exist_ok=True,parents=True)
# PDF 39 trace in points. Opposite rail correspondence is interpretive.
A=[(248.48,352.70),(266,352.6),(283.33,351.71),(301,349.84),(317.9,347.1),(333,343.94),(345.6,340.6),(353,327.3),(365,320.6),(376,313.8),(386,306.6),(394,300.3)]
B=[(248.48,376.37),(278,384.38),(309,398.7),(344,407.2),(354,389),(363,370),(370,354),(377,340),(384,328),(390,318),(396,310),(400,302)]
# Include the outer corner explicitly. Keep the section at index 4.
A.insert(3,(292.8,350.84));B.insert(3,(335,418))
# p57 pixels, crop (205,439), 5 px/pt. Top transition spans the stair recess.
upper=[(50,28),(325,28),(348,35),(370,65),(386,87),(422,119),(463,145),(513,167),(570,187),(624,201),(668,211),(669,226),(750,226),(855,236)]
lower=[(50,148),(73,171),(102,193),(140,215),(185,235),(232,251),(290,265),(360,278),(440,288),(540,296),(650,301),(780,305),(855,305)]
plan=4.316
scale=(542.04-444.6)/10
def line(a,b,u):return tuple(x+(y-x)*u for x,y in zip(a,b))
def spline(P,t):
    j=min(len(P)-2,int(t));s=t-j
    a,b,c,e=[P[max(0,min(len(P)-1,j+k))] for k in (-1,0,1,2)]
    return tuple(y+.5*s*(z-x+s*(2*x-5*y+4*z-w+s*(3*y-3*z+w-x))) for x,y,z,w in zip(a,b,c,e))
def xy(t,u):return line(spline(A,t),spline(B,t),u)
def height(P,u):
    x=50+805*u
    for (a,b),(c,e) in zip(P,P[1:]):
        if x<=c:return 27.63-(b+(e-b)*(x-a)/(c-a)-28)/(5*scale)
def surfaces(t,u):
    # Collapse section depth at the facade end. No surveyed station there.
    w=min(1,max(0,(12-t)/6));w=w*w*(3-2*w)
    # Maintain the section at t=4 and fair the crest across the corner.
    factor=width(t)/width(4) if t<4 else 1.0
    v=u*factor
    if u>.45:v=.45*factor+(u-.45)*(1-.45*factor)/.55
    return line((21.96,20.51),(height(upper,v),height(lower,v)),w)
def width(t):return hypot(*(a-b for a,b in zip(*[spline(P,t) for P in (A,B)])))/plan
print('Section registration',width(4),'section drawing',161/scale,'start',width(0))
if 'bpy' not in sys.modules:
    import pymupdf as f
    doc=f.open(Path.home()/'Desktop/Buy_me.pdf')
    for n,clip in [(39,(224,272,423,435)),(40,(224,272,423,435)),(57,(194,426,389,514))]:
        p=doc[n-1]
        if n==57:
            for pts in [upper,lower]:
                p.draw_polyline([(205+x/5,439+y/5) for x,y in pts],color=(0,.62,.4),width=.65)
            p.draw_rect(f.Rect(215,506,363,513),color=None,fill=(1,1,1));p.insert_text((217,511),'PDF 57    /    16.52 m projected    /    transition at stair interpolated',fontsize=3.8)
        else:
            ring=[xy(i/20,0) for i in range(241)]+[xy(i/20,1) for i in reversed(range(241))]
            p.draw_polyline(ring+[ring[0]],color=(0,.55,.36),width=.65,fill=(0,.68,.44),fill_opacity=.18)
            p.draw_line(A[4],B[4],color=(1,.26,.04),width=.7,dashes='[2 1] 0')
            p.draw_rect(f.Rect(230,421,369,430),color=None,fill=(1,1,1));p.insert_text((233,427),f'PDF {n}    /    Twist outline    /    dashed = proposed section {width(4):.2f} m',fontsize=4)
        p.get_pixmap(matrix=f.Matrix(7,7),clip=f.Rect(clip)).save(out/f'check-{n}.png')
    sys.exit()
import bpy,bmesh,json
from mathutils import Vector
from mathutils.bvhtree import BVHTree
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;sc.name='03 Twist | PDF 81-83'
sc.unit_settings.system='METRIC'
stats={}
def part(name,fn,n,m,color):
    verts=[];faces=[]
    for i in range(n+1):
        for j in range(m+1):
            x,y,h,l=fn(i/n,j/m)
            assert h>l,(name,h,l)
            for z in (h,l):verts.append(((x-240.8)/plan,(304.3-y)/plan,z))
            a=2*(i*(m+1)+j);b=a-2*(m+1)
            if i and j:
                for k in (0,1):faces.append((a+k,b+k,b-2+k,a-2+k))
            if i and j in (0,m):faces.append((a,b,b+1,a+1))
            if j and i in (0,n):faces.append((a,a-2,a-1,a+1))
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces)
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.normal_update();bm.faces.ensure_lookup_table()
    for e in bm.edges:e.smooth=e.calc_face_angle()<.55
    for face in bm.faces:face.smooth=True
    tree=BVHTree.FromBMesh(bm)
    bad=sum(not e.is_manifold or not e.is_contiguous for e in bm.edges)
    hits=sum(a<b and not set(bm.faces[a].verts)&set(bm.faces[b].verts) for a,b in tree.overlap(tree))
    stats[name]=[bad,hits];print(name,bad,hits,flush=True)
    assert not bad and not hits
    bm.to_mesh(me);bm.free()
    ob=bpy.data.objects.new(name,me);sc.collection.objects.link(ob)
    mat=bpy.data.materials.new(name);mat.diffuse_color=(*color,1);me.materials.append(mat)
    return ob
def skin(i,j,top):
    t=12*i
    factor=width(t)/width(4) if t<4 else 1.0
    j=j/factor if j<=.45*factor else .45+(j-.45*factor)*.55/(1-.45*factor)
    h,l=surfaces(t,j)
    return (*xy(t,j),*((h,h-.5) if top else (l+.5,l)))
green=(.025,.45,.245)
lid=part('01 | Upper shell',lambda i,j:skin(i,j,True),192,120,green)
part('02 | Soffit',lambda i,j:skin(i,j,False),192,120,(.018,.31,.17))
def web(t,u):
    h,l=surfaces(t,u)
    return (*xy(t,u),h-.5,l+.5)
for k in (0,1):
    part(['03 | Atrium','04 | Perimeter'][k],lambda i,j:web(i*12,abs(k-j*.5/width(i*12))),192,4,(.02,.36,.19))
# Trace rib axes from p39. Project onto the two continuous skins.
def inverse(x,y):
    lo,hi=0,12
    for _ in range(25):
        t=(lo+hi)/2;a,b=xy(t,0);c,d=xy(t,1)
        if (x-a)*(d-b)>(y-b)*(c-a):lo=t
        else:hi=t
    return t,((x-a)*(c-a)+(y-b)*(d-b))/((c-a)**2+(d-b)**2)
ribs=[[(278.2,355.4),(278.5,374.3)],[(305.8,353),(307,372.6)],[(323.5,351),(322.7,370)],
      [(278.5,371.7),(306.4,364),(323,359),(346,346)],[(307,365),(317,372)],
      [(323,359),(344,367),(355,362)],[(324,362),(337,367)],
      [(251,375),(280,376),(305,375),(325,373),(352,370)],[(354,348),(347,369)]]
for r,pts in enumerate(ribs):
    def rib(i,j):
        # Smooth tangent at intermediate rib vertices.
        q=i*(len(pts)-1);x,y=spline(pts,q);a=spline(pts,max(0,q-.001));b=spline(pts,min(len(pts)-1,q+.001))
        dx,dy=b[0]-a[0],b[1]-a[1]
        s=(j-.5)*2.4/hypot(dx,dy)
        t,u=inverse(x-dy*s,y+dx*s)
        return web(t,u)
    part('Web %02d'%(r+1),rib,32*(len(pts)-1),3,(.09,.59,.34))
sc.world=bpy.data.worlds.new('Slate');sc.world.color=(.035,.05,.065)
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading;sh.light='STUDIO';sh.color_type='MATERIAL';sh.show_cavity=True
sh.background_type='WORLD';sh.show_shadows=True
sc.render.resolution_x=1440;sc.render.resolution_y=960;sc.render.resolution_percentage=100
cam=bpy.data.objects.new('Axon',bpy.data.cameras.new('Axon'))
sc.collection.objects.link(cam);sc.camera=cam;cam.data.type='ORTHO';cam.data.clip_end=500
def render(name,vector):
    rot=Vector(vector).to_track_quat('Z','Y')
    limits=[(min(c),max(c)) for c in zip(*(rot.inverted()@v.co for o in sc.objects if o.type=='MESH' for v in o.data.vertices))]
    target=rot@Vector([(a+b)/2 for a,b in limits])
    cam.location=target+Vector(vector).normalized()*100
    cam.rotation_euler=rot.to_euler()
    cam.data.ortho_scale=1.14*max((b-a)*s for (a,b),s in zip(limits,(1,1.5)))
    sc.render.filepath=str(out/(name+'.png'));bpy.ops.render.render(write_still=True)
    return target,rot
lid.hide_render=True
render('webs',(.25,-1,1.25))
lid.hide_render=False
render('below',(.2,-1,-.55))
target,rot=render('twist',(.2,-1,.66))
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            sp=area.spaces.active;sp.overlay.show_overlays=False;sp.shading.color_type='MATERIAL'
            v=sp.region_3d;v.view_rotation=rot;v.view_location=target
            v.view_perspective='ORTHO';v.view_distance=cam.data.ortho_scale*.72
sc['limits']='Interpretive station correspondence, rib thickness and facade taper. No building cuts.'
(out/'mesh-check.json').write_text(json.dumps(stats,indent=2))
bpy.ops.export_scene.gltf(filepath=str(out/'Twist81.glb'),use_active_scene=True,export_cameras=False)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Twist81.blend'))
