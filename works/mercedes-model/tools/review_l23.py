"""Make a reversible L2/L3 inspection view of the live scene, without rebuilding meshes.

Run inside Blender after saving a backup. Geometry and source data are not changed.
The separate .blend copy preserves this inspection view; the active file is not overwritten.
"""
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'outputs/mbm-ref/audit-L2-L3'

def review():
    OUT.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    keep = {'Level 2 with its levels', 'Level 3', 'Core B', 'Core R', 'Core TL',
            'Shaft north', 'Shaft south', 'Shaft west', 'Mezzanine Z2 +14.22',
            'Stairs in the round void', 'Legend walls on the ramp'}
    # Visibility is intentionally separate from mesh editing.
    for ob in scene.objects:
        if ob.type == 'MESH':
            ob.hide_viewport = ob.hide_render = ob.name not in keep
    cut = bpy.data.objects.get('MBM cut')
    if cut:
        cut.location.z = 21.2
    camera = bpy.data.objects.get('MBM camera')
    if camera is None:
        raise RuntimeError('Expected MBM camera; no model rebuilt.')
    camera.location = (75, -110, 100)
    camera.rotation_euler = (Vector((0, 0, 13)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 115
    scene.camera = camera
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_shadows = True
    scene.display.shading.show_cavity = True
    scene.display.shading.background_type = 'WORLD'
    scene.world.color = (0.8, 0.8, 0.8)
    scene.render.resolution_x = 1500
    scene.render.resolution_y = 1100
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(OUT / 'model-L2-L3.png')
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                r = area.spaces.active.region_3d
                r.view_perspective = 'ORTHO'
                r.view_rotation = camera.rotation_euler.to_quaternion()
                r.view_location = Vector((0, 0, 13))
                r.view_distance = 100
    bpy.ops.render.render(write_still=True)
    path = str(OUT / 'mercedes-L2-L3-review.blend')
    bpy.ops.wm.save_as_mainfile(filepath=path, copy=True)
    return {'review': path, 'image': scene.render.filepath, 'visible_meshes': sorted(keep)}

if __name__ == '__main__':
    print(review())
