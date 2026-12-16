"""PDF 85 Schott section study. Independent extrusions, NOT a registered Twist shell.

Outer curves use twist_section readings; opening vertices are read from native
image 655x776, PDF 85. Thickness 1.00 m is the printed Schott b=100cm.
Display offsets separate the two drawings and are not building coordinates.
"""
import json
import math
import runpy
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'outputs/mbm-ref/twist-prototype'
FRONT_HOLE = [(185,94),(298,94),(298,235),(282,227),(247,206),
              (216,183),(190,157),(185,147)]
BACK_HOLES = [
    [(318,484),(529,484),(529,508),(325,508)],
    [(328,515),(529,515),(529,644),(489,633),(448,616),
     (409,597),(378,575),(352,548)],
]

def area(r):
    return sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(r,r[1:]+r[:1]))/2

def build():
    OUT.mkdir(parents=True, exist_ok=True)
    name = 'Twist - PDF85 section study'
    if bpy.data.scenes.get(name):
        raise RuntimeError('Study scene already exists; preserve it and use another name.')
    old = bpy.context.scene
    scene = bpy.data.scenes.new(name)
    bpy.context.window.scene = scene
    raw = (ROOT/'works/mercedes-model/mbm-data.js').read_text()
    D = json.loads(raw[raw.index('{'):raw.rindex('}')+1])['twist_section']
    add = runpy.run_path(str(Path(__file__).with_name('blender_build.py')), run_name='mbm')['add_prism']
    report = {'source':'PDF 85 native raster 655x776',
              'status':'Independent Schott section extrusions; no global placement or full shell',
              'opening_method':'manually read vertices; straight segments between samples',
              'reading_tolerance_m':0.10, 'tolerance_verified':False, 'profiles':{}}
    for label, offset, x0, x1, y0, y1, holes_px in (
        ('front',0,170,539,78,298,[FRONT_HOLE]),
        ('back',15,166,529,477,696,BACK_HOLES)):
        data=D[label]; length=data['length']; stations=data['stations']
        def point(p):
            return ((p[0]-x0)/(x1-x0)*length,27.63-(p[1]-y0)/(y1-y0)*7.12)
        if label=='front':
            outer=list(zip(stations,data['top']))+list(zip(stations[::-1],data['bottom'][::-1]))
        else:
            # Back drawing includes horizontal ties above the curved Schott and a right post.
            # Keep only the extent above the printed +20.51 datum; support below is excluded.
            outer=[point((166,477)),point((539,477)),point((539,696))]+list(zip(stations[::-1],data['bottom'][::-1]))
        holes=[[point(p) for p in h] for h in holes_px]
        outer=list(outer)
        if area(outer)<0:outer.reverse()
        holes=[h[::-1] if area(h)>0 else h for h in holes]
        bm=bmesh.new();add(bm,[outer]+holes,1.0,0.0)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bad=sum(not e.is_manifold for e in bm.edges)
        volume=abs(bm.calc_volume(signed=True))
        expected=abs(area(outer))-sum(abs(area(h)) for h in holes)
        assert bad==0, (label,'non-manifold',bad)
        assert abs(volume-expected)<1e-5,(label,volume,expected)
        for v in bm.verts:v.co=Vector((v.co.x+offset,-v.co.z,v.co.y-20.51))
        mesh=bpy.data.meshes.new('PDF85 '+label);bm.to_mesh(mesh);bm.free()
        ob=bpy.data.objects.new('Schott '+label.upper()+' - reference only',mesh)
        scene.collection.objects.link(ob)
        ob['source']='PDF 85';ob['thickness_m']=1.0
        ob['placement']='Display coordinates; not building coordinates'
        ob['openings']='Approximate raster trace, not construction geometry'
        mat=bpy.data.materials.new('Study '+label);mat.diffuse_color=(0.66,0.76,0.83,1) if label=='front' else (0.88,0.73,0.51,1)
        mesh.materials.append(mat)
        report['profiles'][label]={'section_length_m':length,'thickness_m':1.0,
            'height_range_m':[20.51,27.63],'openings':len(holes),
            'non_manifold_edges':bad,'volume_m3':round(volume,4),
            'section_area_m2':round(expected,4)}
        font=bpy.data.curves.new(label+' label','FONT');font.body=label.upper()+'  |  PDF 85  |  Schott 1.00 m'
        font.size=.5;tx=bpy.data.objects.new(label+' label',font);scene.collection.objects.link(tx)
        tx.location=(offset,-.05,8.1);tx.rotation_euler=(math.pi/2,0,0)
    camera=bpy.data.objects.new('Study camera',bpy.data.cameras.new('Study camera'))
    scene.collection.objects.link(camera);scene.camera=camera
    camera.location=(13,-38,15)
    camera.rotation_euler=(Vector((13,0,4))-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.type='ORTHO';camera.data.ortho_scale=31
    scene.world=bpy.data.worlds.new('Study world');scene.world.color=(.9,.9,.9)
    scene.render.engine='BLENDER_WORKBENCH'
    sh=scene.display.shading;sh.light='STUDIO';sh.color_type='MATERIAL';sh.show_cavity=True
    sh.background_type='WORLD';sh.show_shadows=True
    scene.render.resolution_x=1600;scene.render.resolution_y=720;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG';scene.render.filepath=str(OUT/'sections.png')
    scene['warning']='Section study only. Not a full Twist. No building floors cut.'
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type=='VIEW_3D':
                a.spaces.active.region_3d.view_perspective='CAMERA'
    bpy.ops.render.render(write_still=True)
    (OUT/'validation.json').write_text(json.dumps(report,indent=2))
    # A standalone library contains only the study scene, not the user's museum scene.
    bpy.data.libraries.write(str(OUT/'twist-sections-study.blend'),{scene},fake_user=True)
    report['previous_scene']=old.name
    return report

if __name__=='__main__':
    print(build())
