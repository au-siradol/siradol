"""Read Buy_me.pdf with PyMuPDF first. Then build in Blender factory mode."""
import sys,json,math
from math import sqrt,hypot
from pathlib import Path
out=Path(__file__).resolve().parents[3]/'outputs/mbm-ref/core-arc'
out.mkdir(exist_ok=True,parents=True)
plan=4.316
def circle(points):
    x=sum(p[0] for p in points)/len(points)
    y=sum(p[1] for p in points)/len(points)
    q=[(a-x,b-y) for a,b in points]
    aa,ab,bb,c,d=[sum(col) for col in zip(*[(a*a,a*b,b*b,a*(a*a+b*b)/2,b*(a*a+b*b)/2) for a,b in q])]
    det=aa*bb-ab*ab
    x+=(bb*c-ab*d)/det;y+=(aa*d-ab*c)/det
    dist=[hypot(a-x,b-y) for a,b in points]
    r=sum(dist)/len(dist)
    return [x,y,r,max(abs(t-r) for t in dist)/plan]
def Y(key,x):
    a,b,r,_=C[key]
    return b+(-1 if key=='south' else 1)*sqrt(r*r-(x-a)**2)
def cross(a,b,l,h):
    for _ in range(50):
        m=(l+h)/2
        if (Y(a,l)-Y(b,l))*(Y(a,m)-Y(b,m))>0:l=m
        else:h=m
    return m
if 'bpy' not in sys.modules:
    import pymupdf as f
    doc=f.open(Path.home()/'Desktop/Buy_me.pdf')
    def pts(i,start=0,end=None):
        return [tuple(p) for item in v[i]['items'][start:end] for p in item[1:]]
    v=doc[38].get_drawings()
    sets={'inner':pts(5884),'webA':pts(27237,48,63)+pts(27249),'webB':pts(27237,3,29)}
    core=pts(26203)
    v=doc[39].get_drawings()
    sets.update(south=pts(33601),facade=pts(14145))
    C={k:circle(p) for k,p in sets.items()}
    print(C)
    for p in (core,pts(13291)):
        print('independent check m',max(abs(y-Y('inner',x)) for x,y in p)/plan)
    (out/'arcs.json').write_text(json.dumps(C,indent=2))
else:C=json.loads((out/'arcs.json').read_text())
start=233.32
corner=cross('south','facade',330,348)
tip=cross('inner','facade',405,417)
print('corner',corner,Y('south',corner),Y('facade',corner),'tip',tip,Y('inner',tip),Y('facade',tip))
def outside(x):return Y('south' if x<=corner else 'facade',x)
def mix(a,b,t):return a+(b-a)*t
def arc(x,z):
    a,b,r,_=C['inner']
    return r*(math.asin((z-a)/r)-math.asin((x-a)/r))/plan
end=tip-.06
print('lengths',arc(start,304.92),arc(start,tip))
def coords(x,y):return (x-240.8)/plan,(304.3-y)/plan
def smooth(t):
    t=min(1,max(0,t))
    return t*t*(3-2*t)
def levels(x,y):
    # E4/E5. The rise is modelled by continuous offsets from two circular
    # reference lines, independent of the direction of the perimeter edge.
    a,b,r,_=C['inner']
    d=(hypot(x-a,y-b)-r)/plan
    a,b,r,_=C['webB']
    s=(hypot(x-a,y-b)-r)/plan
    w=1-smooth((x-325.59)/(tip-325.59))
    # Approximation to p57 curved transition, excluding the stair and finish.
    u=.5*(s+sqrt(s*s+.16))
    top=21.96+w*5.67*math.exp(-.31*u)
    bottom=20.51+w*4.66*math.exp(-.26*d)
    return top,bottom
# Rib axes between boundaries of the structural cells p39.
def wa(x):return Y('webA',x)
def wb(x):return Y('webB',x)-1.18
ribs=[((249.7,wa(249.7)+1),(249.7,wb(249.7))),((278,wa(278)+1),(278.5,wb(278.5))),
      ((305.9,wa(305.9)),(306.9,wb(306.9))),((323.6,wa(323.6)),(322,wb(322))),
      ((278.5,371.5),(306.5,364.6)),((306.5,364.6),(323,358)),((323,358),(345,wa(345))),
      ((306.5,364.6),(317,wb(317))),((323,358),(342,wb(342))),((345,wa(345)+1),(360,346)),
      ((360,346),(355,361)),((355,361),(342,wb(342))),((360,346),(363,wa(363)+1)),
      ((360,346),(371,350)),((371,350),(378,wa(378)+1)),
      ((355,361),(366,365)),((366,365),(371,350)),
      ((371,350),(380,outside(380)-1)),((366,365),(369,outside(369)-1))]
def trace(key,a,b,n=240):
    return [(x,Y(key,x)) for x in (mix(a,b,i/n) for i in range(n+1))]
if 'bpy' not in sys.modules:
    for n in [39,40]:
        p=doc[n-1]
        for k,a,b in [('south',start,corner),('facade',corner,tip),('inner',start,tip),('webA',248.48,378.45),('webB',248.48,340.43)]:
            p.draw_polyline(trace(k,a,b),color=(0,.47,.37) if 'web' not in k else (.9,.32,.04),width=.65)
        for x in [start,304.92,325.59]:
            p.draw_circle((x,Y('inner',x)),1.4,fill=(.06,.25,.76),color=None)
        p.draw_rect(f.Rect(164,430,423,446),color=None,fill=(1,1,1))
        p.insert_text((167,436),f'PDF {n}    /    B to R   {arc(start,304.92):.2f} m along arc    /    R = {C["inner"][2]/plan:.2f} m',fontsize=4.8)
        p.insert_text((167,443),'Green   perimeter     /     Orange   structural webs     /     Blue   core contacts',fontsize=4)
        p.get_pixmap(matrix=f.Matrix(6,6),clip=f.Rect(164,260,425,447)).save(out/f'plan{n}.png')
    sys.exit()
import bpy,bmesh,json
from mathutils import Vector
from mathutils.bvhtree import BVHTree
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;sc.name='04 Twist | Core arc'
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
green=(.025,.46,.25);light=(.12,.66,.39);concrete=(.7,.75,.8)
def station(i):
    return mix(start,corner,2*i) if i<.5 else mix(corner,end,2*i-1)
def shell(i,j,upper):
    x=station(i);y=mix(Y('inner',x),outside(x),j)
    h,l=levels(x,y)
    return (x,y,h,h-.5) if upper else (x,y,l+.5,l)
lid=part('01 | Upper shell',lambda i,j:shell(i,j,True),320,112,green)
part('02 | Soffit',lambda i,j:shell(i,j,False),320,112,(.022,.32,.19))
def web(x,y):
    h,l=levels(x,y)
    return x,y,h-.5,l+.5
def edge(i,j,k):
    x=station(i);a=Y('inner',x);b=outside(x)
    width=min(2.15,(b-a)*.499)
    return web(x,a+j*width if k==0 else b-j*width)
for k in [0,1]:
    part(['03 | B - R continuous arc','04 | Outer edge'][k],lambda i,j:edge(i,j,k),320,5,green)
web_end=cross("webA","facade",375,408)-1.95
print("web_end",web_end)
def girder(i,j,k):
    if k==0:
        x=mix(270,web_end,i)
        return web(x,wa(x)+j*min(2.34,outside(x)-wa(x)-.20))
    x=mix(248.48,342,i)
    return web(x,wb(x)+(j-.5)*2.34)
for k in [0,1]:
    part('Girder %d'%(k+1),lambda i,j:girder(i,j,k),150,4,light)
for r,((a,b),(c,d)) in enumerate(ribs):
    def rib(i,j):
        s=(j-.5)*2.35/hypot(c-a,d-b)
        def point(t):return mix(a,c,t)-(d-b)*s,mix(b,d,t)+(c-a)*s
        def trim(t):
            def inside(t):
                x,y=point(t)
                return Y('inner',x)+.25<y<outside(x)-.25
            if inside(t):return t
            ok=.5
            for _ in range(22):
                mid=(ok+t)/2
                if inside(mid):ok=mid
                else:t=mid
            return ok
        extra=.55/hypot(c-a,d-b)
        return web(*point(mix(trim(-extra),trim(1+extra),i)))
    part('Web %02d'%(r+1),rib,40,4,light)
# Context only. Core end faces follow the same plan arcs as the girder.
def B(i,j):
    x=mix(173.6,start,i)
    return x,mix(Y('inner',x),Y('south',x),j),34,16
def R(i,j):
    x=mix(304.92,325.59,j)
    return x-i*mix(18.5,19,j)+8*i*(1-i),mix(Y('inner',x),mix(288,275,j),i),34,16
cores=[part('Context | B',B,72,8,concrete),part('Context | R',R,72,24,concrete)]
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
render('complete',(.35,-1,.88))
lid.hide_render=True
render('plan',(0,-.02,1))
render('oblique',(1,-.33,.58))
target,rot=render('open',(.35,-1,.88))


for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            sp=area.spaces.active;sp.overlay.show_overlays=False;sp.shading.color_type='MATERIAL'
            v=sp.region_3d;v.view_rotation=rot;v.view_location=target
            v.view_perspective='ORTHO';v.view_distance=cam.data.ortho_scale*.72
sc['limits']='Approximate vertical interpolation, rib thickness, context cores and facade taper. No building cuts.'
(out/'mesh-check.json').write_text(json.dumps(stats,indent=2))
bpy.ops.export_scene.gltf(filepath=str(out/'CoreArc.glb'),use_active_scene=True,export_cameras=False)
lid.hide_set(True)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'CoreArc.blend'))
