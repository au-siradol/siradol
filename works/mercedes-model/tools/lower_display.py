"""Re-render the evaluated scenes with plan north up and flat slab normals."""
import bpy
from pathlib import Path
out=Path(bpy.data.filepath).parent
for sc in bpy.data.scenes:
    sc.view_settings.view_transform='Standard'
    sh=sc.display.shading
    sh.show_object_outline=True;sh.object_outline_color=(.12,.16,.18)
    sh.shadow_intensity=.22
    sc.world.color=(.036,.051,.068)
    cams=[]
    for o in sc.objects:
        if o.type=='MESH':
            for f in o.data.polygons:
                if abs(f.normal.z)>.5:f.use_smooth=False
            if 'Core ' in o.name:o.color=(.43,.55,.62,1)
            if 'Mezzanine' in o.name:o.color=(.93,.74,.47,1)
        if o.type=='CAMERA':cams.append(o)
    for cam in sorted(cams,key=lambda o:o.name,reverse=True):
        if cam.name.endswith('plan'):
            cam.rotation_euler=(0,0,0)
        sc.camera=cam
        sc.render.filepath=str(out/(cam.name+'.png'))
        bpy.ops.render.render(scene=sc.name,write_still=True)
    sc.camera=next(c for c in cams if c.name.endswith('axon'))
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Museum-123.blend'))
