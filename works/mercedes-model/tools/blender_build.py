"""The white model in Blender, as works/mercedes-plans.html shows it at one level.

Reads mbm-data.js (the model) and, when it is there, outputs/mbm-ref/plans/plan-<level>.js
(the plan's own lines, from the book: made on this computer only, not for git), and builds
everything in one collection, "MBM". Nothing outside that collection is touched; running it
again replaces it.

Headless, to write a .blend:
    Blender -b --factory-startup -P works/mercedes-model/tools/blender_build.py -- --level L2 \
        --save outputs/mbm-ref/blender/mercedes-L2.blend
In a running Blender (the Python console, or Claude through the Blender MCP):
    import runpy; m = runpy.run_path('<repo>/works/mercedes-model/tools/blender_build.py', run_name='mbm')
    m['build']('L2')            # or m['set_level']('L3') once built

Plan coordinates are (x, north) in metres with the zero at the centre of the plan outline,
heights in metres: Blender's x, y, z as they are. Same parts as the page: floor slabs 0.7 m
thick, sloped parts after their marks, the Level 1 walls, the cores level by level, the stairs
in the round void, the mezzanine and the roof (hidden, as on the page). Everything above the
chosen level is taken away by one box, "MBM cut", with a Boolean on every solid.
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = os.path.dirname(HERE)                       # works/mercedes-model
ROOT = os.path.dirname(os.path.dirname(MODEL_DIR))      # the repository
DATA = os.path.join(MODEL_DIR, 'mbm-data.js')
PLANS = os.path.join(ROOT, 'outputs', 'mbm-ref', 'plans')

SLAB = 0.7
SMOOTH_ANGLE = 30          # deg
COLL = 'MBM'
WHITE = (0xf2 / 255, 0xf2 / 255, 0xef / 255)
INK = {'heavy': (0x1a / 255,) * 3, 'light': (0x8a / 255, 0x8a / 255, 0x86 / 255)}

# as the page: z of the level, cut height (just under the next floor up), mezzanine, Level 2 flat or with its levels
LEVELS = {
    'L1': dict(z='E1', cut=9.4, mezz=False, l2='flat'),
    'L2': dict(z='E2', cut=15.65, mezz=False, l2='levels'),
    '2L': dict(z='E2', cut=15.65, mezz=True, l2='levels'),
    'L3': dict(z='E3', cut=21.2, mezz=True, l2='levels'),
    # the whole building, nothing cut (2026-12-15): Level 2 with its levels, the mezzanine, no plan lines
    'ALL': dict(z='E4', cut=200.0, mezz=True, l2='levels'),
    # as the study model on p.58 (upper picture): one storey, Levels 4 and 5 cut over Level 5's raised floors,
    # nothing else but the cores and the Legend walls, the camera high from the south-west
    'P58': dict(z='E4', cut=28.6, mezz=False, l2='levels', cam=(-31.6, -86.8, 140.2),
                only=('Level 4', 'Level 5', 'Core B', 'Core R', 'Core TL', 'Legend walls on the ramp',
                      'Shaft north', 'Shaft west', 'Shaft south')),
}

# ---------- the Legend walls at the facade, as the page (mercedes-model.html) ----------
WALL = 0.5
EDGE = [[0, 1.58], [3.5, 1.58], [6.2, 0], [6.2, -0.7], [1.65, -0.13], [0, 0.70]]   # Legend 7's sloped edge, p.56


def legend_walls(bm, D):
    R = D['radius']
    def r_at(a):
        a %= 360; i = int(math.floor(a)); t = a - i
        p0, p1, p2, p3 = R[(i + 359) % 360], R[i], R[(i + 1) % 360], R[(i + 2) % 360]
        return p1 + .5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))
    def P(a):
        t = math.radians(a); r = r_at(a); return (r * math.cos(t), r * math.sin(t))
    def inward(a):
        (x0, y0), (x1, y1) = P(a - 0.25), P(a + 0.25)
        l = math.hypot(x1 - x0, y1 - y0); return (-(y1 - y0) / l, (x1 - x0) / l)
    L = D['levels']; top = D['roof']['top']
    legend_top = {'L2': L['E4'], 'L3': L['E5'], 'L4': L['E6'], 'L5': L['E7'], 'L6': L['E8'], 'L7': top, 'L8': top}
    LR = D.get('legend_ramp')
    A = [LR['start'][0]] + [m[0] for m in LR['marks']] if LR else []
    Z = [LR['start'][1]] + [m[1] for m in LR['marks']] if LR else []
    def ramp_z(a):
        if a <= A[0]: return Z[0]
        for i in range(1, len(A)):
            if a <= A[i]: return Z[i - 1] + (Z[i] - Z[i - 1]) * (a - A[i - 1]) / (A[i] - A[i - 1])
        return Z[-1]
    def on_ramp(k, a):
        for t in (a - 720, a - 360, a, a + 360, a + 720):
            if A[0] - 30 <= t <= A[-1] + 30 and abs(ramp_z(t) - D['legend_z'][k]) < 4.5: return t
        return None
    def sweep(prof, a0, a1, step=0.5):
        n = max(2, int(math.ceil((a1 - a0) / step)) + 1)
        rings = []
        for i in range(n):
            a = a0 + (a1 - a0) * i / (n - 1); (px, py), (qx, qy) = P(a), inward(a)
            rings.append([bm.verts.new((px + qx * u, py + qy * u, z)) for u, z in prof(a)])
        m = len(rings[0])
        for i in range(n - 1):
            for j in range(m):
                try: bm.faces.new((rings[i][j], rings[i][(j + 1) % m], rings[i + 1][(j + 1) % m], rings[i + 1][j]))
                except ValueError: pass
        for ring, flip in ((rings[0], True), (rings[-1], False)):
            try: bm.faces.new(ring[::-1] if flip else ring)
            except ValueError: pass
    for k, spans in D['spans'].items():
        if k == 'terrace': continue
        z0, zt = D['legend_z'][k], legend_top[k]
        for a0, a1 in spans:
            t0 = on_ramp(k, a0) if LR and k != 'L2' else None
            if t0 is None:
                sweep(lambda a: [[u, z0 + z] for u, z in EDGE], a0, a1)
                sweep(lambda a: [[0, z0 + EDGE[0][1]], [WALL, z0 + EDGE[0][1]], [WALL, zt], [0, zt]], a0, a1)
            else:
                sweep(lambda a, a0=a0, t0=t0, zt=zt: [[0, ramp_z(a - a0 + t0)], [WALL, ramp_z(a - a0 + t0)], [WALL, zt], [0, zt]], a0, a1)


def read_js(path, start):
    s = open(path, encoding='utf-8').read()
    i = s.index(start) + len(start) - 1
    return json.loads(s[i:s.rindex('}') + 1])


# ---------- geometry, into one bmesh per object ----------

def ring2(pts):
    """a plan ring without repeated points or a closing point"""
    out = []
    for x, y in pts:
        if not out or abs(out[-1][0] - x) + abs(out[-1][1] - y) > 1e-6:
            out.append((x, y))
    if len(out) > 1 and abs(out[0][0] - out[-1][0]) + abs(out[0][1] - out[-1][1]) <= 1e-6:
        out.pop()
    return out


def add_prism(bm, rings, ztop, zbot):
    """rings[0] the outline, the rest holes; ztop/zbot: a height, or one per point of the joined rings"""
    rings = [r for r in (ring2(r) for r in rings) if len(r) >= 3]
    if not rings:
        return
    flat = [p for r in rings for p in r]
    zt = ztop if isinstance(ztop, list) else [ztop] * len(flat)
    zb = zbot if isinstance(zbot, list) else [zbot] * len(flat)
    top = [bm.verts.new((x, y, zt[i])) for i, (x, y) in enumerate(flat)]
    bot = [bm.verts.new((x, y, zb[i])) for i, (x, y) in enumerate(flat)]
    for a, b, c in tessellate_polygon([[Vector((x, y, 0)) for x, y in r] for r in rings]):
        for vs in ((top[a], top[b], top[c]), (bot[a], bot[c], bot[b])):
            try:
                bm.faces.new(vs)
            except ValueError:
                pass
    k = 0
    for r in rings:
        n = len(r)
        for i in range(n):
            a, b = k + i, k + (i + 1) % n
            try:
                bm.faces.new((top[a], top[b], bot[b], bot[a]))
            except ValueError:
                pass
        k += n


def add_slab(bm, part, z0, z1):
    add_prism(bm, [part['outer']] + list(part.get('holes') or []), z1, z0)


def add_floor(bm, part):
    if part.get('zs'):                                   # sloped: a level at every corner, a slab under it
        zs = part['zs']
        pts = part['outer']
        keep = [i for i in range(len(pts)) if i == 0 or pts[i] != pts[i - 1]]
        pts, zs = [pts[i] for i in keep], [zs[i] for i in keep]
        if len(pts) > 1 and pts[0] == pts[-1]:
            pts, zs = pts[:-1], zs[:-1]
        add_prism(bm, [pts], zs, [part.get('base', z - SLAB) for z in zs])
    else:
        add_slab(bm, part, part['z'] - SLAB, part['z'])


def add_wall(bm, pts, t, z0, tops):
    """a wall along a plan polyline, t thick, from z0 up to a top at every point"""
    n = len(pts)
    V = [Vector(p) for p in pts]
    L, R = [], []
    for i in range(n):
        d = (V[min(n - 1, i + 1)] - V[max(0, i - 1)]).normalized()
        q = Vector((-d.y, d.x))
        L.append(V[i] + q * (t / 2))
        R.append(V[i] - q * (t / 2))
    lb = [bm.verts.new((p.x, p.y, z0)) for p in L]
    lt = [bm.verts.new((p.x, p.y, tops[i])) for i, p in enumerate(L)]
    rb = [bm.verts.new((p.x, p.y, z0)) for p in R]
    rt = [bm.verts.new((p.x, p.y, tops[i])) for i, p in enumerate(R)]
    for i in range(n - 1):
        j = i + 1
        for f in ((lb[i], lb[j], lt[j], lt[i]), (rb[j], rb[i], rt[i], rt[j]),
                  (lt[i], lt[j], rt[j], rt[i]), (lb[j], lb[i], rb[i], rb[j])):
            bm.faces.new(f)
    bm.faces.new((lb[0], lt[0], rt[0], rb[0]))
    bm.faces.new((lb[-1], rb[-1], rt[-1], lt[-1]))


# ---------- the scene ----------

def clear_collection():
    old = bpy.data.collections.get(COLL)
    if not old:
        return
    def walk(c):
        for ch in list(c.children):
            walk(ch)
        for ob in list(c.objects):
            data = ob.data
            bpy.data.objects.remove(ob, do_unlink=True)
            if data is not None and data.users == 0:
                if isinstance(data, bpy.types.Mesh):
                    bpy.data.meshes.remove(data)
                elif isinstance(data, bpy.types.Camera):
                    bpy.data.cameras.remove(data)
                elif isinstance(data, bpy.types.Light):
                    bpy.data.lights.remove(data)
        bpy.data.collections.remove(c)
    walk(old)


def sub(parent, name):
    c = bpy.data.collections.new(name)
    parent.children.link(c)
    return c


def material():
    m = bpy.data.materials.get('MBM white') or bpy.data.materials.new('MBM white')
    if m.node_tree is None:
        m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*WHITE, 1)
    bsdf.inputs['Roughness'].default_value = 0.92
    bsdf.inputs['Metallic'].default_value = 0
    m.diffuse_color = (*WHITE, 1)
    m.roughness = 0.92
    return m


def solid(coll, name, fill, mat, smooth=True):
    bm = bmesh.new()
    fill(bm)
    # pieces stay separate closed shells (no merging of points between them), so each stays manifold
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    # smooth by angle: the curved edges are many narrow faces, shaded flat they show as stripes;
    # faces meeting at less than SMOOTH_ANGLE shade as one surface, sharper corners stay sharp
    if smooth:                # floors only: the cores and stairs are straight walls, flat shading suits them
        for face in me.polygons: face.use_smooth = abs(face.normal.z) < 0.01
        me.set_sharp_from_angle(angle=math.radians(SMOOTH_ANGLE))
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


def lines(coll, name, flat, color):
    """plan (x, north, z) triples, two to a segment"""
    me = bpy.data.meshes.new(name)
    n = len(flat) // 3
    me.vertices.add(n)
    me.vertices.foreach_set('co', flat[:n * 3])
    me.edges.add(n // 2)
    me.edges.foreach_set('vertices', list(range(n // 2 * 2)))
    me.update()
    ob = bpy.data.objects.new(name, me)
    ob.color = (*color, 1)
    coll.objects.link(ob)
    return ob


def world():
    w = bpy.data.worlds.get('MBM world') or bpy.data.worlds.new('MBM world')
    if w.node_tree is None:
        w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    path = nt.nodes.new('ShaderNodeLightPath')
    sky = nt.nodes.new('ShaderNodeBackground')                 # the hemisphere light: grey all round
    sky.inputs['Color'].default_value = (0.55, 0.55, 0.55, 1)
    sky.inputs['Strength'].default_value = 0.45
    black = nt.nodes.new('ShaderNodeBackground')               # what the camera sees: black, as the page
    black.inputs['Color'].default_value = (0, 0, 0, 1)
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(path.outputs['Is Camera Ray'], mix.inputs['Fac'])
    nt.links.new(sky.outputs['Background'], mix.inputs[1])
    nt.links.new(black.outputs['Background'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    w.color = (0, 0, 0)
    bpy.context.scene.world = w


def sun(coll, name, pos, strength, angle_deg):
    li = bpy.data.lights.new(name, 'SUN')
    li.energy = strength
    li.angle = math.radians(angle_deg)
    ob = bpy.data.objects.new(name, li)
    ob.location = pos
    ob.rotation_euler = (-Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    coll.objects.link(ob)
    return ob


def aim(ob, target):
    ob.rotation_euler = (Vector(target) - ob.location).to_track_quat('-Z', 'Y').to_euler()


# ---------- build ----------

def build(level='L2'):
    D = read_js(DATA, 'window.MBM = {')
    Lz = D['levels']
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0
    clear_collection()
    root = bpy.data.collections.new(COLL)
    scene.collection.children.link(root)
    mat = material()

    c_floors = sub(root, 'MBM floors')
    c_l2 = sub(root, 'MBM Level 2')
    c_parts = sub(root, 'MBM cores and stairs')
    c_extra = sub(root, 'MBM mezzanine and roof')
    c_lines = sub(root, 'MBM plan lines')
    c_rig = sub(root, 'MBM camera and lights')

    solids = []
    # ground slab under Level 1's own edge, and the room beside it
    solids.append(solid(c_floors, 'Ground E0', lambda bm: (
        add_slab(bm, D['ground_plan'], Lz['E0'] - SLAB, Lz['E0']),
        [add_slab(bm, r, Lz['E0'] - SLAB, Lz['E0']) for r in D.get('ground_rooms') or []]), mat))

    def level1(bm):
        for p in D['floors']['L1']['parts']:
            add_slab(bm, p, p['z'] - SLAB, p['z'])
        l1 = D.get('l1')
        if l1:
            for p in l1['seats'] + l1['escalator']:
                add_slab(bm, {'outer': p['outer']}, Lz['E0'], p['z'])
            for w in l1['walls']:
                add_wall(bm, w['pts'], l1['wall_t'], Lz['E1'], w['top'])
    solids.append(solid(c_floors, 'Level 1', level1, mat))

    for k, f in D['floors'].items():
        if k in ('L1', 'L2'):
            continue
        solids.append(solid(c_floors, 'Level ' + k[1:], lambda bm, f=f: [add_floor(bm, p) for p in f['parts']], mat))

    l2 = {
        'flat': solid(c_l2, 'Level 2 flat +11.34', lambda bm: [add_floor(bm, p) for p in D['floors']['L2']['parts']], mat),
        'levels': solid(c_l2, 'Level 2 with its levels',
                        lambda bm: [add_floor(bm, p) for p in (D.get('l2l') or D['floors']['L2'])['parts']]
                        + [add_slab(bm, w, w['z0'], w['z1']) for w in D.get('l2_walls', [])], mat),
    }
    solids += list(l2.values())

    if D.get('drum_stairs'):
        solids.append(solid(c_parts, 'Stairs in the round void', lambda bm: [
            add_slab(bm, {'outer': b['outer']}, b['z'] - b['t'], b['z'])
            for st in D['drum_stairs'].values() for b in st['blocks']], mat, smooth=False))
    if D.get('core_levels'):
        for name in sorted({c['core'] for c in D['core_levels']}):
            solids.append(solid(c_parts, 'Core ' + name, lambda bm, name=name: [
                add_slab(bm, {'outer': c['outer'], 'holes': c.get('holes') or []}, c['z0'], c['z1'])
                for c in D['core_levels'] if c['core'] == name], mat, smooth=False))
    else:
        for name, c in D['cores'].items():
            solids.append(solid(c_parts, 'Core ' + name,
                                lambda bm, c=c: add_slab(bm, {'outer': c}, Lz['E0'], D['roof']['top']), mat, smooth=False))

    if D.get('shafts'):          # p.81's three yellow shafts, storey by storey from the plans
        for name in sorted({w['name'] for w in D['shafts']}):
            solids.append(solid(c_parts, name.capitalize(), lambda bm, name=name: [
                add_slab(bm, {'outer': w['outer'], 'holes': w.get('holes') or []}, w['z0'], w['z1'])
                for w in D['shafts'] if w['name'] == name], mat, smooth=False))

    c_legend = sub(root, 'MBM Legend walls')
    solids.append(solid(c_legend, 'Legend walls on the ramp', lambda bm: legend_walls(bm, D), mat, smooth=False))

    mezz = solid(c_extra, 'Mezzanine Z2 +14.22', lambda bm: [
        add_slab(bm, p, D['mezzanine']['z'] - SLAB, D['mezzanine']['z']) for p in D['mezzanine']['parts']], mat)
    solids.append(mezz)
    roof = solid(c_extra, 'Roof', lambda bm: add_slab(bm, {
        'outer': D['envelope'], 'holes': [D['floors']['L7']['rooms']['atrium'], D['floors']['L8']['rooms']['terrace']]},
        D['roof']['bottom'], D['roof']['top']), mat)
    roof.hide_viewport = roof.hide_render = True        # never shown on the page

    # everything above the chosen level is taken away by this box
    cut = solid(c_rig, 'MBM cut', lambda bm: add_slab(bm, {'outer': [(-150, -150), (150, -150), (150, 150), (-150, 150)]}, 0, 200), mat)
    cut.display_type = 'WIRE'
    cut.hide_render = True
    cut.hide_viewport = True
    for ob in solids:
        mod = ob.modifiers.new('MBM cut', 'BOOLEAN')
        mod.operation = 'DIFFERENCE'
        mod.object = cut
        mod.solver = 'EXACT'
        # the floors and the stairs are many pieces side by side (the Level 3 tribune: 25 sloped
        # strips whose sides touch; the stairs' treads); taken as separate shells the cut leaves
        # bits of them standing above it, so they are cut as one self-touching body.  The cores
        # do not need it (and it is slow)
        mod.use_self = not ob.name.startswith('Core ')

    # the ground: shadows only
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, Lz['E0'] - 0.01))
    ground = bpy.context.active_object
    ground.name = 'MBM ground (shadow catcher)'
    for c in ground.users_collection:
        c.objects.unlink(ground)
    c_rig.objects.link(ground)
    ground.is_shadow_catcher = True
    ground.hide_viewport = True                         # Cycles only; in the viewport it would hide the black
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.render.film_transparent = False

    # lights and camera as the page (three.js y up -> Blender z up: (x, y, z) -> (x, -z, y))
    world()
    sun(c_rig, 'MBM sun', (20, -110, 120), 1.1, 1.0)
    sun(c_rig, 'MBM fill', (-90, 40, 40), 0.3, 5.0)
    scene.view_settings.view_transform = 'Standard'    # as three.js: no tone curve
    cam_data = bpy.data.cameras.new('MBM camera')
    cam_data.sensor_fit = 'VERTICAL'
    cam_data.angle_y = math.radians(30)
    cam_data.clip_start, cam_data.clip_end = 1, 2000
    cam = bpy.data.objects.new('MBM camera', cam_data)
    c_rig.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 1600, 1000

    scene['mbm_parts'] = {'l2_flat': l2['flat'].name, 'l2_levels': l2['levels'].name, 'mezz': mezz.name}
    set_level(level)
    return {'objects': len(root.all_objects), 'level': level}


def set_level(level):
    """move the cut box, swap Level 2 and the mezzanine, show that level's plan lines, aim the camera"""
    Lv = LEVELS[level]
    D_levels = read_js(DATA, 'window.MBM = {')['levels']
    scene = bpy.context.scene
    names = scene['mbm_parts']
    z = D_levels[Lv['z']]

    bpy.data.objects['MBM cut'].location.z = Lv['cut']
    for k in ('flat', 'levels'):
        ob = bpy.data.objects[names['l2_' + k]]
        ob.hide_viewport = ob.hide_render = Lv['l2'] != k
    mz = bpy.data.objects[names['mezz']]
    mz.hide_viewport = mz.hide_render = not Lv['mezz']

    c_lines = bpy.data.collections['MBM plan lines']
    for ob in list(c_lines.objects):
        ob.hide_viewport = ob.hide_render = True
    path = os.path.join(PLANS, 'plan-%s.js' % level)
    if not any(ob.name.startswith('Plan %s ' % level) for ob in c_lines.objects) and os.path.exists(path):
        P = read_js(path, '= {')
        for w in ('light', 'heavy'):
            lines(c_lines, 'Plan %s %s' % (level, w), P[w], INK[w])
    for ob in c_lines.objects:
        if ob.name.startswith('Plan %s ' % level):
            ob.hide_viewport = ob.hide_render = False

    # 'only': show these parts and hide the other parts of the model (any other view shows them all again)
    for c in bpy.data.collections:
        if c.name in ('MBM floors', 'MBM cores and stairs', 'MBM Legend walls', 'MBM mezzanine and roof', 'MBM Level 2'):
            for ob in c.objects:
                if 'only' in Lv:
                    ob.hide_viewport = ob.hide_render = ob.name not in Lv['only']
                elif c.name in ('MBM floors', 'MBM cores and stairs', 'MBM Legend walls') or ob.name == 'Roof':
                    ob.hide_viewport = ob.hide_render = ob.name == 'Roof'
    gr = bpy.data.objects.get('MBM ground (shadow catcher)')
    if gr: gr.hide_viewport = gr.hide_render = 'only' in Lv

    cam = bpy.data.objects['MBM camera']
    cam.location = Lv.get('cam') or (70, -95, z + 75)
    aim(cam, (0, 0, z))
    scene['mbm_level'] = level

    # solid view as the page: white, object colours for the plan lines, nothing past 2 km clipped
    for scr in bpy.data.screens:
        for area in scr.areas:
            if area.type != 'VIEW_3D':
                continue
            sp = area.spaces.active
            sp.clip_end = 2000
            sh = sp.shading
            sh.type = 'SOLID'
            sh.color_type = 'MATERIAL'
            sh.wireframe_color_type = 'OBJECT'
            sh.background_type = 'VIEWPORT'
            sh.background_color = (0, 0, 0)
            sh.show_shadows = True
    return {'level': level, 'cut': Lv['cut'], 'lines': os.path.exists(path)}


def _args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    level, save = 'L2', None
    for i, a in enumerate(argv):
        if a == '--level':
            level = argv[i + 1]
        elif a == '--save':
            save = argv[i + 1]
    return level, save


if __name__ == '__main__':
    level, save = _args()
    print('MBM', build(level))
    if save:
        save = os.path.abspath(save)
        os.makedirs(os.path.dirname(save), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=save)
        print('MBM saved', save)
