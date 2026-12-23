"""Openings in the Collection floors of E3-E7, read from the plans (PDF pp. 38-42).

Beside the facade stair the study filled the floor out to the facade. The plans
show two openings there: the triangle marked 'Luftraum' between the stair and the
Legend rooms, and the strip along the facade, where the columns of the storey
below lean through. The slanted end of each floor is drawn on pp. 38-41, and it
meets the facade at 122 degrees on E6, where the elevation (pp. 126-127) brings
the sloping strip up to that floor.

One outline serves all five floors: they repeat turned by 120 degrees a storey,
and it lies within about 0.2 m of the lines on each plan.

OPENINGS takes out the flat slabs in the slanted openings between the lobes.
"""
import manifold3d as md
import numpy as np
import shapely as sh
from scipy.interpolate import CubicSpline
from shapely.affinity import rotate
from shapely.geometry.polygon import orient

THICK = .7
# E6, plan p. 41, in display metres (x east, y north)
_room = np.array([(-4.6, 26.2), (0, 28.3), (6, 30.2), (11, 31.2)])      # outside face of the Legend rooms
_x = np.linspace(-4.6, 11, 27)
OUTLINE = ([(-20.6, 36), (-20.2, 32.6), (-12.4, 30.0), (-11, 29.6), (-9.8, 28.6)]
           + list(zip(_x, CubicSpline(*_room.T)(_x))) + [(12, 36)])
FLOORS = {19: (17.28, 0), 33: (21.96, 120), 44: (26.64, 240), 55: (31.32, 0), 66: (36.0, 120)}


# Outside the Legend ramp, E5 as drawn on p. 41: facade stair and columns between
# the ramp's edge and the facade, from the wall's slanted end to the next Legend room.
RAMP = [(21.9, -25.0), (22.6, -23.2), (23.75, -19.6), (24.5, -16.3), (25.1, -12.0), (25.3, -9.0),
        (27.1, -7.85), (30.3, -5.0), (32.0, -3.4), (40, -3.4), (40, -30), (28.5, -30.5)]
RAMPS = {22: 120, 30: 240, 41: 0, 52: 120, 64: 240}


# The slanted openings between two lobes, all drawn turned to the lobes C-B side (330
# degrees). Section PDF p. 57 cuts there and shows no flat slab in any of them.
# The curve where the Legend floor ends beside the opening (same on pp. 38 and 42):
_CORNER = [(25.4, -9.2), (27.2, -8.1), (28.9, -6.95), (31.05, -4.9)]
# E3, p. 38: the floor ends at the edge of the Legend ramp.
E3 = ([(22.2, -24.4), (22.9, -22), (23.7, -19.2), (24.3, -17), (24.75, -15), (25.05, -13), (25.25, -11)]
      + _CORNER + [(33, -2.8), (40, -2.8), (40, -28), (24, -28)])
# E4-E6, pp. 39-41: the twist is the floor. The edge of the flat slab under it (dashed on
# p. 39) lies inside the solid twist; the slab is cut where the twist's underside is clear
# of it, and stays under the foot of the facade stair.
TWIST = [(2, -11.3), (5, -12.4), (6.5, -14.3), (14, -15.4), (19, -16.4), (21.3, -18.3), (23, -20.2), (24.6, -21.6),
         (25.7, -22.7), (24.9, -24.3), (24.1, -25.6), (23.5, -27), (24, -28), (40, -28), (40, -2), (35.6, -3.4),
         (30, -5.8), (25, -7.4), (19.5, -8.9), (14.5, -10), (10, -10.9), (5, -11.2)]
# E7, p. 42: 'Luftraum' down to E6, from the technical room to the ramp box (facade_closures.py).
E7 = ([(19.6, -8.0), (22, -6.95), (25, -5.4)] + _CORNER + [(31.7, -5.5), (32.2, -6), (30, -12.4), (27, -18), (24, -22.9),
      (21.6, -25.4), (21.3, -25.1), (19.1, -21.5), (19.45, -17), (19.8, -12.3)])
OPENINGS = {19: (E3, 0), 33: (TWIST, 0), 44: (TWIST, 120), 55: (TWIST, 240), 66: (E7, 0)}


def outline(piece):
    return rotate(sh.Polygon(OUTLINE), FLOORS[piece][1], origin=(0, 0))


def solid(v, f):
    """Display metres with y up -> a solid with z up."""
    q = np.c_[v[:, 0], -v[:, 2], v[:, 1]]
    _, first, idx = np.unique(np.round(q, 5), axis=0, return_index=True, return_inverse=True)
    m = md.Manifold(md.Mesh64(q[first].astype(float), idx.ravel()[f].astype('u8')))
    assert m.status() == md.Error.NoError
    return m


def prism(shape, low, high):
    rings = [np.asarray(r.coords)[:-1] for g in map(orient, sh.get_parts(shape)) if g.geom_type == 'Polygon'
             for r in (g.exterior, *g.interiors)]
    return md.Manifold.extrude(md.CrossSection(rings), high-low).translate([0, 0, low])


def as_mesh(m, crumb=.05):
    """A solid with z up -> display metres with y up, without crumbs."""
    m = md.Manifold.batch_boolean([q for q in m.decompose() if q.volume() > crumb], md.OpType.Add)
    mesh = m.to_mesh64()
    v = np.asarray(mesh.vert_properties)[:, :3]
    return np.c_[v[:, 0], v[:, 2], -v[:, 1]], np.asarray(mesh.tri_verts).astype(int)


def cut_ramps(pieces):
    """The ramps' outside pieces, without the floor they had beside the ramp."""
    return {k: as_mesh(solid(*pieces[k]) - prism(rotate(sh.Polygon(RAMP), turn, origin=(0, 0)), -1, 60), .5)
            for k, turn in RAMPS.items()}


def cut(pieces):
    """{number: (vertices, faces)} for the floors, with the openings taken out."""
    out = {}
    for k, (top, _) in FLOORS.items():
        m, hole = solid(*pieces[k]), outline(k)
        low, high = top-THICK-.01, top+.01
        m -= prism(hole, low, high)
        shape, turn = OPENINGS[k]
        full = m.volume()
        m -= prism(rotate(sh.Polygon(shape), turn, origin=(0, 0)), low, high)
        if k == 19:
            # E3 also has a twist (p. 38, lobes B-A), in one piece with its floor: E4's twist,
            # turned back and a storey lower, marks what has to stay.
            twist = solid(*pieces[32]).rotate([0, 0, -120]).translate([0, 0, 17.28-21.96])
            m -= prism(rotate(sh.Polygon(TWIST), -120, origin=(0, 0)), low, high)-twist
        print('floor', k, 'cut at the slanted opening', round(full-m.volume(), 1))
        # threads of floor left between the outline and the ramp or stair beside it
        rest = m.slice(top-THICK/2).to_polygons()
        plan = sh.Polygon()
        for p in rest:
            plan = plan.symmetric_difference(sh.Polygon(p).buffer(0))
        thin = plan.difference(plan.buffer(-.2, join_style='mitre').buffer(.21, join_style='mitre'))
        thin = [g for g in sh.get_parts(thin) if g.area > .01 and g.distance(hole) < .05]
        if thin:
            m -= prism(sh.union_all(thin).buffer(.01), low, high)
        out[k] = as_mesh(m, .5)
    # The twist of E4-E6 was made around the floor above it. Where that floor is now open the
    # twist gets the missing layer back, from E3's twist, which is whole.
    whole = solid(*pieces[19]) ^ prism(sh.box(-99, -99, 99, 99), 17.28, 99)
    for twist, above, turn, lift in ((32, 44, 120, 4.68), (43, 55, 240, 9.36), (54, 66, 0, 14.04)):
        top = FLOORS[above][0]
        layer = whole.rotate([0, 0, turn]).translate([0, 0, lift]) ^ prism(outline(above), top-THICK-.005, top+.005)
        a = solid(*pieces[twist])
        full = a+(layer-solid(*out[above]))
        print('twist', twist, 'filled at the floor above', round(full.volume()-a.volume(), 2))
        out[twist] = as_mesh(full, .5)
    return out
