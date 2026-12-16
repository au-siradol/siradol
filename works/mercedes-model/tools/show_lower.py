"""Build independent, evaluated lower-level scenes for viewing in Blender."""
from pathlib import Path
import runpy,bpy
from mathutils import Vector
here=Path(__file__).resolve()
out=here.parents[3]/'outputs/mbm-ref/lower-views'
out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
m=runpy.run_path(str(here.with_name('blender_build.py')))
m['set_level'].__globals__['PLANS']=str(out/'unused')
m['build']('ALL')
source=bpy.context.scene
scenes=[]
for name,level,cut,mezz in [('L1','L1',9.4,False),('L2','2L',15.65,False),('L2M','2L',15.65,True),('L3','L3',21.2,True)]:
    m['set_level'](level)
    bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get()
    sc=bpy.data.scenes.new('MBM 123 | '+name);scenes.append(sc)
    sc.unit_settings.system='METRIC'
    sc['cut_m']=cut
    for o in source.objects:
        if o.type!='MESH' or o.hide_viewport or o.name.startswith('MBM') or ('Mezzanine' in o.name and not mezz):continue
        if o.name.startswith('Level ') and int(o.name[6])>int(name[1]):continue
        me=bpy.data.meshes.new_from_object(o.evaluated_get(deps))
        if not me.polygons:continue
        z=max(v.co.z for v in me.vertices)
        print(name,o.name,round(z,3),flush=True)
        assert z<=cut+.005
        ob=bpy.data.objects.new(name+' | '+o.name,me);sc.collection.objects.link(ob)
        ob.color=(.81,.84,.85,1) if not o.name.startswith('Core') else (.56,.63,.66,1)
    sc.world=bpy.data.worlds.new('Slate');sc.world.color=(.038,.055,.075)
    sc.render.engine='BLENDER_WORKBENCH'
    sh=sc.display.shading;sh.light='STUDIO';sh.color_type='OBJECT';sh.show_cavity=True
    sh.cavity_type='BOTH';sh.curvature_ridge_factor=1.2;sh.curvature_valley_factor=1.6
    sh.background_type='WORLD';sh.show_shadows=True;sh.shadow_intensity=.34
    sc.render.resolution_x=1800;sc.render.resolution_y=1350;sc.render.resolution_percentage=100
    def view(suffix,direction):
        cam=bpy.data.objects.new(name+suffix,bpy.data.cameras.new(name+suffix))
        sc.collection.objects.link(cam);sc.camera=cam;cam.data.type='ORTHO';cam.data.clip_end=500
        rot=Vector(direction).to_track_quat('Z','Y')
        bounds=[(min(c),max(c)) for c in zip(*(rot.inverted()@v.co for o in sc.objects if o.type=='MESH' for v in o.data.vertices))]
        target=rot@Vector([(a+b)/2 for a,b in bounds])
        cam.location=target+Vector(direction).normalized()*160;cam.rotation_euler=rot.to_euler()
        cam.data.ortho_scale=1.12*max((b-a)*s for (a,b),s in zip(bounds,(1,4/3)))
        sc.render.filepath=str(out/(name+suffix+'.png'))
        bpy.ops.render.render(scene=sc.name,write_still=True)
    view('-plan',(0,-.00001,1))
    view('-axon',(.43,-1,1.18))
    if name=='L3':view('-all',(-.75,-1,.52))
bpy.context.window.scene=scenes[-1]
bpy.data.scenes.remove(source)
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':
        sp=a.spaces.active;sp.overlay.show_overlays=False;sp.shading.color_type='OBJECT'
        sp.camera=scenes[-1].camera;sp.region_3d.view_perspective='CAMERA'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Museum-L1-L3.blend'))
