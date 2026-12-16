"""PDF preparation in the build environment, then Blender -b --factory-startup -P this_file."""
import sys, math, json
from pathlib import Path
base=Path(__file__).resolve().parents[3]/'outputs/mbm-ref/blender'
out=base/'twist-guides'
out.mkdir(exist_ok=True,parents=True)
def length(points):
    return sum(math.dist(a,b) for a,b in zip(points,points[1:]))
def prepare():
    import pymupdf
    import twist_sections
    from shapely.geometry import LineString,Point
    doc=pymupdf.open(Path.home()/'Desktop/Buy_me.pdf')
    v=doc[37].get_drawings()
    def xy(p):return [(p.x-240.8)/4.316,(304.3-p.y)/4.316]
    def path(i,start=0,end=None):
        lines=v[i]['items'][start:end]
        assert all(abs(a[2]-b[1])<.035 for a,b in zip(lines,lines[1:])),i
        return [xy(lines[0][1])]+[xy(t[2]) for t in lines]
    a,b=path(16005),path(16006)
    bottom=path(8158,2,3)
    assert a[-1]==b[-1] and bottom==[a[0],b[0]]
    stair=[path(16694),path(16692),path(16690,0,6),path(16690,6)]
    cross=[path(16693,0,1),path(16693,1),path(16691)]
    inside=[path(16689,0,7),path(16689,7,20),path(16689,20)]
    core=path(16275)
    core2=path(13991,35)
    assert math.dist(core[-1],core2[0])<.003
    arc=core+core2[1:]
    structural=[path(26288,5,33),path(26322,0,9),path(26274,17),path(26273)]
    s=twist_sections.build()
    front,back=s['front_origin'],s['back_origin']
    def rot(x,y):return [-x*.5+y*math.sqrt(.75),-x*math.sqrt(.75)-y*.5]
    F,B=rot(*front[:2]),rot(*back[:2])
    sep=math.dist(F,B)
    normal=[(B[1]-F[1])/sep,(F[0]-B[0])/sep]
    profiles=[]
    report={'ramp_xy_m':[length(l) for l in (a,b,bottom)],'side_segments_m':[length(l) for l in stair],
            'cross_m':[length(l) for l in cross],'front_back_distance_m':sep,'core_arc_m':length(arc)}
    for key,origin in [('front',F),('back',B)]:
        section=s[key]
        def sampled(side):
            return [[origin[0]+normal[0]*u,origin[1]+normal[1]*u,h-4.68]
                for u,h in zip(section['stations'][::5],section[side][::5])]
        top,bot=sampled('top'),sampled('bottom')
        profiles.extend([top,bot,[top[0],bot[0]]])
        residual=LineString(arc).distance(Point(origin))
        report[key+'_core_distance_m']=residual
        assert residual<.11 and abs(min(p[2] for p in bot)-15.83)<.002
    assert all(abs(x-y)<.002 for x,y in zip(report['ramp_xy_m'],[12.649,13.187,5.094]))
    data=dict(arc=arc,structural=structural,profiles=profiles,ramp=[a,b,bottom],
              side=stair+inside+cross,report=report)
    (out/'survey.json').write_text(json.dumps(data,indent=1))
    print(report)
if 'bpy' not in sys.modules:
    prepare()
    sys.exit()

import bpy
from mathutils import Vector
D=json.loads((out/'survey.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(str(base/'tribune-123/Museum-123-Tribune.blend')) as (src,dst):
    dst.scenes=['Museum T | 123 solids']
scene=dst.scenes[0]
bpy.context.window.scene=scene
bpy.data.scenes.remove(bpy.data.scenes['Scene'])
scene.name='Survey | L1-3'
scene['scope']='Overlay study only. All building meshes retained. No ramp interpolation or loft.'
scene['reference']='Buy_me.pdf 36-40, 54-58, 81-85, 104. Units m. Select a curve to see its source.'
def collection(name):
    c=bpy.data.collections.new(name);scene.collection.children.link(c);return c
tw=collection('10 | Twist - plan 38')
ra=collection('11 | Ramp - plan 38')
ht=collection('12 | Height references')
trial=collection('13 | TEST ONLY - p85 rotated -120 deg')
green=(.01,.56,.27,1);teal=(.02,.36,.45,1);orange=(1,.24,.025,1);gold=(.98,.51,.015,1);pink=(.76,.045,.36,1)
def line(c,name,paths,col,source,r=.055):
    cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.resolution_u=1
    cu.bevel_depth=r;cu.bevel_resolution=1;cu.use_fill_caps=True
    for path in paths:
        sp=cu.splines.new('POLY');sp.points.add(len(path)-1)
        for p,q in zip(sp.points,path):p.co=(*q,1)
    ob=bpy.data.objects.new(name,cu);c.objects.link(ob)
    ob.color=col;ob.show_in_front=True;ob['source']=source
    ob['guide_only']=True
    return ob
def on(paths,z):return [[[*pt,z] for pt in path] for path in paths]
def ring(p,z,r):
    return [[p[0]+r*math.cos(t*math.pi/16),p[1]+r*math.sin(t*math.pi/16),z] for t in range(33)]
def marker(name,p,z,col,src):
    x,y=p
    return line(ht,name,[ring(p,z,.29),[(x-.44,y,z),(x+.44,y,z)],[(x,y-.44,z),(x,y+.44,z)]],col,src,.045)
arc=D['arc'];a,b,bottom=D['ramp']
line(tw,'T | Core arc XY',on([arc],17.28),green,'p38 16275 + 13991. Plan projection on Collection 5 datum, not skin Z.',.09)
line(tw,'T | Structural traces XY',on(D['structural'],17.28),teal,'p38 26288, 26322, 26274, 26273. Gaps retained. XY only.')
line(ra,'R | XY projection 12.649 and 13.187 m',on([a,b],17.64),orange,'p38 16005/16006. Plan only on lower datum. No assumed grade.',.075)
line(ra,'R | Side step traces XY',on(D['side'],17.64),gold,'p38 16689-16694. XY only. Step heights unassigned.',.04)
line(ra,'R | Base 5.094 m',on([bottom],17.64),orange,'p38 8158 E3_014',.075)
q=a[-1]
marker('R | Legend 6 +18.36',q,18.36,orange,'p38 high mark')
marker('R | Tribune +17.64',[(x+y)/2 for x,y in zip(*bottom)],17.64,orange,'p38 base midpoint E3_014, p57')
line(ht,'R | Rise 0.720 m',[[[*q,17.64],[*q,18.36]]],orange,'Difference of spot levels only.')
marker('T | Collection 5 +17.28',arc[0],17.28,green,'p38 and 56 - reference level only')
p=arc[-1]
for z,desc in [(15.83,'UK A1 p104'),(17.19,'RFB p56'),(17.28,'FFB p56'),(22.95,'RFB p39'),(23.04,'FFB p39')]:
    ob=line(ht,'T | +%.2f %s'%(z,desc),[[[*p,z],[p[0]+1.25,p[1],z]]],green,desc+' - gauge only; no local surface claim',.028)
line(ht,'T | Vertical datum ruler',[[[*p,15.83],[*p,23.04]]],teal,'Reference ruler at south end of arc',.035)
for j,key in enumerate(['Front','Back']):
    ob=line(trial,'TEST | '+key,D['profiles'][3*j:3*j+3],pink,'p85 raster Schott. Rotated -120 degrees, translated -4.68 m. Registration unverified. No end closure.',.035)
    ob['residual_m']=D['report'][key.lower()+'_core_distance_m']
trial.hide_render=True;trial.hide_viewport=True
def view(s,label,target,scale,direction):
    data=bpy.data.cameras.new(label);data.type='ORTHO';data.ortho_scale=scale;data.clip_end=500
    cam=bpy.data.objects.new(label,data);s.collection.objects.link(cam)
    cam.location=Vector(target)+Vector(direction).normalized()*180
    cam.rotation_euler=Vector(direction).to_track_quat('Z','Y').to_euler()
    s.camera=cam;s.render.filepath=str(out/(label+'.png'))
    bpy.ops.render.render(scene=s.name,write_still=True)
    return cam
def focus(label,groups,point,scale,direction):
    s=bpy.data.scenes.new('Survey | '+label);s.world=scene.world
    s.render.engine='BLENDER_WORKBENCH';s.display.shading.color_type='OBJECT'
    s.display.shading.light='FLAT';s.display.shading.background_type='WORLD'
    s.view_settings.view_transform='Standard';s.unit_settings.system='METRIC'
    s.render.resolution_x=1500;s.render.resolution_y=1200;s.render.resolution_percentage=100
    for g in groups:s.collection.children.link(g)
    for o in ht.objects:
        if o.name.startswith(label[0]):s.collection.objects.link(o)
    cam=view(s,label,point,scale,direction)
    def caption(msg,x,y,size,color):
        text=bpy.data.curves.new(msg,'FONT');text.body=msg;text.size=size
        o=bpy.data.objects.new(msg,text);s.collection.objects.link(o);o.color=color
        o.location=Vector(point)+cam.rotation_euler.to_quaternion()@Vector((x*scale,y*scale,12))
        o.rotation_euler=cam.rotation_euler
    if label=='Ramp':
        caption('E3   /   PLAN 38',-.45,.33,.71,(.95,.97,1,1))
        caption('XY projection at +17.64 m',-.45,.29,.46,gold)
        caption('+18.36 m',.19,.31,.62,orange)
        caption('+17.64 m',-.46,-.27,.62,orange)
        caption('5.094 m',-.46,-.31,.46,(.95,.97,1,1))
    else:
        caption('TWIST   /   PLAN 38',-.45,.33,1.02,(.95,.97,1,1))
        caption('Core edge   /   XY at +17.28 m',-.45,.28,.73,green)
        caption('Section 85   /   test placement only',-.45,.24,.73,(1,.23,.62,1))
        caption('A1   +15.83 m    /    Collection 5   +17.28 m    /    Mythos 5   +22.95 m RFB',-.45,-.35,.7,(.95,.97,1,1))
    bpy.ops.render.render(scene=s.name,write_still=True)
trial.hide_render=False;trial.hide_viewport=False
focus('Twist',[tw,trial],(-18,-6,18),34,(.48,-.68,1.0))
focus('Ramp',[ra],(21,-13.5,17.95),23,(.2,-.6,1))
trial.hide_render=True;trial.hide_viewport=True
# Make trial curves visible only in the separate study by default.
study=bpy.data.scenes['Survey | Twist']
study.collection.children.unlink(trial)
for o in trial.objects:study.collection.objects.link(o)
cam=view(scene,'Survey123',(0,0,11),126,(.22,-.73,1.1))
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        sp=area.spaces.active;sp.shading.color_type='OBJECT';sp.shading.show_cavity=True
        sp.overlay.show_overlays=False;sp.region_3d.view_location=(0,0,11)
        sp.region_3d.view_rotation=cam.rotation_euler.to_quaternion()
        sp.region_3d.view_distance=85;sp.region_3d.view_perspective='ORTHO'
expected=json.loads((base/'tribune-123/checks.json').read_text())
counts={o.name:len(o.data.vertices) for o in scene.objects if o.type=='MESH'}
assert counts=={n:data['vertices'] for n,data in expected.items()},counts
print('Verified mesh counts',len(counts))
for s in bpy.data.scenes:s.use_fake_user=True
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Museum-123-Guides.blend'))
