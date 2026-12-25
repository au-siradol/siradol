"""The land round the museum, cut as a close rectangular base like the physical model's.

Read from the book in model metres (x east, y north, z up), each line laid
over the museum's own outline first:
  PDF 34, 35  floor edges, street +-0.00 on the east, plateau +5.62 on the south
              and west, +5.48 at the entrance, the retaining wall beside the ramp
  PDF 214     contours of the plaza every 0.25 m, registered to 0.3 m on average
  PDF 215     the 45 risers of the grand staircase and its section: 58.50 m long,
              5.62 to 0.00 in treads of about 1.30 m
The base itself (its size, depth and square edge) is a choice, not a reading.
Trees, the arena, the delivery ramp and the paving pattern are left out.
"""
import json
from pathlib import Path

import manifold3d as md
import numpy as np
import shapely as sh
from scipy.interpolate import RBFInterpolator
from shapely.geometry.polygon import orient
from shapely.ops import polygonize

WEST, SOUTH, EAST, NORTH = -52, -56, 52, 44
TOP, STREET, BOTTOM = 5.62, 0.0, -1.6
STEPS = np.array(json.loads(Path(__file__).with_name('ground_steps.json').read_text())['lines'])
# Carry every riser on under the building, so the lowest ones end at its front.
STEPS = np.concatenate([STEPS[:, :1] * [1, 0] + [0, 20], STEPS], axis=1)
RISE = TOP / len(STEPS)
# The kerb where the sloping plaza meets the ends of the steps, up to the base's edge and past it.
KERB = [(-20.7, 37.35), (-14, 42), (-10.4, 44.5), (-8, 47)]
WALL = [(20.5, -22), (37.7, -32.4), (33.2, -57)]
CONTOURS = [
    # The plans give +5.62 along the south-west front but not where the fall begins: this first line is judged.
    (5.62, [(-38.5, 8.5), (-43.5, 1), (-46.5, -5), (-49, -10), (-53, -16)]),
    (5.50, [(-53, -8), (-51, -4), (-48.3, 2.5), (-45, 7.5), (-42.8, 12), (-39, 17)]),
    (5.50, [(-34, 30), (-31, 32), (-26, 34.2), (-20.7, 37.35)]),
    (5.25, [(-54.5, 9), (-51.5, 17), (-48.5, 23.5), (-46, 28), (-42, 33.5), (-38, 37.3), (-34, 40.3),
            (-30, 42.8), (-27, 43.7), (-22.5, 43.6), (-19.5, 41.5), (-17.6, 39.5)]),
    (5.00, [(-54, 24), (-50, 31), (-46.5, 35.5), (-42, 40), (-38, 43), (-35, 45)]),
    (5.00, [(-20, 45), (-17.3, 43), (-15.1, 41.2)]),
    (4.75, [(-54, 32.5), (-48, 39.5), (-44, 43), (-41, 45.2)]),
    (4.75, [(-16, 45), (-13, 42.7)]),
    (4.50, [(-54, 40.5), (-48.5, 45.5)]),
]


def outline(v, f, level):
    """Outer edge of the floor at this level, from the displayed mesh (Y up)."""
    q = v[f]
    q = q[(abs(q[:, :, 1] - level) < .02).all(axis=1)][:, :, [0, 2]] * [1, -1]
    whole = sh.union_all(sh.polygons(q), grid_size=1e-3)
    # Walls stand in slits of the floor. Where one reaches the edge the outline would follow it inside.
    whole = sh.union(whole, whole.buffer(.5).buffer(-.52))
    return sh.Polygon(max(sh.get_parts(whole), key=sh.area).exterior)


def prism(shape, low, high):
    shape = sh.MultiPolygon([p for p in sh.get_parts(shape) if p.geom_type == 'Polygon'])
    rings = [np.array(r.coords)[:-1] for p in map(orient, sh.get_parts(shape)) if p.area > 1e-4
             for r in (p.exterior, *p.interiors)]
    return md.CrossSection(rings).extrude(high - low).translate((0, 0, low))


def sloped(region):
    """The plaza as one solid whose top runs through the contours."""
    lines = [(z, sh.intersection(sh.LineString(c), region)) for z, c in CONTOURS]
    known = [(z, sh.get_coordinates(sh.segmentize(sh.LineString(c), 1.5))) for z, c in CONTOURS]
    xy = np.vstack([p for _, p in known])
    # The far south is level.
    level = np.array([(x, y) for x in range(-52, 53, 8) for y in range(-56, -19, 6)], float)
    height = RBFInterpolator(np.vstack([xy, level]), np.r_[np.repeat([z for z, _ in known], [len(p) for _, p in known]),
                                                            np.full(len(level), TOP)], kernel='linear')
    region = sh.segmentize(region, 3)
    cells = list(polygonize(sh.union_all([region.boundary, *(sh.segmentize(g, 2) for _, g in lines)], grid_size=1e-4)))
    cells = [c for c in cells if region.buffer(.01).contains(c)]
    points, faces = {}, []
    south = sh.LineString(CONTOURS[0][1])
    for cell in cells:
        for t in sh.get_parts(sh.constrained_delaunay_triangles(cell)):
            c = np.array(t.exterior.coords)[:3]
            if np.linalg.det([c[1] - c[0], c[2] - c[0]]) < 0:
                c = c[::-1]
            faces.append([points.setdefault(tuple(np.round(p, 4)), len(points)) for p in c])
    p = np.array(list(points)); f = np.array(faces); n = len(p)
    z = height(p)
    on = sh.points(p)
    for h, g in lines:
        z[sh.distance(on, g) < .002] = h
    # South of the first line, and between the front and the first riser, the plateau is flat.
    flat = sh.Polygon([(-60, -20), *CONTOURS[0][1][::-1], (0, 0), (60, 0), (60, -70), (-60, -70)])
    z[sh.distance(on, flat) < .002] = TOP
    z = np.minimum(z, TOP)
    z[abs(z - TOP) < .02] = TOP
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    have = set(map(tuple, e))
    rim = np.array([(a, b) for a, b in e if (b, a) not in have])
    v = np.vstack([np.c_[p, z], np.c_[p, np.full(n, BOTTOM)]])
    f = np.vstack([f, f[:, ::-1] + n, np.c_[rim[:, 0], rim[:, 0] + n, rim[:, 1] + n], np.c_[rim[:, 0], rim[:, 1] + n, rim[:, 1]]])
    solid = md.Manifold(md.Mesh64(v, f))
    assert solid.status() == md.Error.NoError and solid.volume() > 0, solid.status()
    return solid


def build(parts):
    """parts: {piece: (vertices, faces)} in display metres, Y up. Returns the base the same way."""
    lobby, lowest = outline(*parts[1], TOP), outline(*parts[0], STREET)
    whole = sh.box(WEST, SOUTH, EAST, NORTH)
    first = STEPS[0][STEPS[0][:, 1] < 37]
    # From the wall, through the building, up the first riser and along the kerb.
    plaza = sh.Polygon([(WEST, SOUTH - 9), (WALL[2][0], SOUTH - 9), *WALL[::-1], (first[0][0], 0), *first, *KERB, (KERB[-1][0], 60), (WEST, 60)])
    plaza = sh.intersection(plaza, whole)
    base = prism(whole, BOTTOM, STREET) + sloped(sh.difference(plaza, lobby))
    beyond = sh.Polygon([(first[0][0], 0), *first, *KERB, (60, 47), (60, 0)])
    solids = []
    for k, (a, b) in enumerate(zip(STEPS, STEPS[1:])):
        tread = sh.intersection(sh.Polygon([*a, *b[::-1]]).buffer(0), sh.intersection(beyond, whole))
        solids.append(prism(tread, BOTTOM, TOP - (k + 1) * RISE))
    base = base + md.Manifold.batch_boolean(solids, md.OpType.Add)
    base = base - prism(lowest, -.7, 4.9) - prism(lobby, 4.9, 9)
    base = max(base.decompose(), key=lambda m: m.volume()).simplify(.01)
    assert base.status() == md.Error.NoError
    mesh = base.to_mesh64()
    v = mesh.vert_properties[:, :3]
    return np.c_[v[:, 0], v[:, 2], -v[:, 1]], mesh.tri_verts.astype(int)
