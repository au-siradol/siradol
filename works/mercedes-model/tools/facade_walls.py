"""Closed facade walls of E1-E8, read from the unfolded elevation (PDF pp. 126-127).

The elevation is an image. Its 81 axes give the angle (C 270, B 30, A 150
degrees, 60 degrees = 149.6 px either side) and the storey lines +5.62 to
+41.58 give the height (4.9 px per metre), so a reading is good to about
0.2 m in height and 0.3 degrees. E5 is the clearest band; E3, E4 and E6 follow
it turned by 120 degrees and one storey apart, within the same tolerance.

E1 closes lobe B from under the lobby to the parapet of the offices. E2 is one
long wall from lobe A past lobe C; at lobe A its foot is the outer corner of
section 56 (+13.45), which the elevation gives as +13.2. E8 closes lobes B and A
on the facade. Between them the high roof steps back, and its wall stands under
the roof's edge (plan p. 43, section 57). The elevation cannot place that part.

Each wall is one unbroken skin. Slab, twist and ramp edges that used to show in
it are cut back behind it (`trim`); only the pieces in KEEP still cut the wall.
The sloping soffit under a wall is in facade_soffits.py.

Towards its ends a wall leaves the facade (`inset`), as the plans on pp. 38-42 draw it,
the same on every storey. The left end is upright; the right end leans in with the height.
The sloping strips stay on the facade, so they pass in front of the wall ends.

Between lobes A and C the edge of the high roof sweeps down to the terrace (`slope`):
the height along the facade is from the elevation (p. 126), the terrace's edge from
plan p. 43. On the other side of lobe C section 57 cuts an upright wall, so none is there.
"""
import manifold3d as md
import numpy as np
import shapely as sh

from floor_voids import as_mesh, solid as as_solid

THICK = .5                      # as the walls this replaces
M = .8                          # metres per degree at the facade, for the plane work only
KEEP = {0, 1, 8, 11, 14, 28, 39, 62, 88}      # drawn elsewhere or checked surface by surface
STEP = .5                       # degrees between vertical divisions

# degrees from the middle of the band, metres above the Collection floor below it
BOTTOM = [(-43, .10), (-20, .66), (0, 1.66), (20, 2.51), (47, 3.36)]
BAND = BOTTOM + [(43, 7.70), (43, 9.15), (-24, 9.15), (-32, 8.45), (-32, 7.05)]
WALLS = {                       # piece: [polygons as (degree, elevation)]
    piece: [[(mid+a, floor+z) for a, z in BAND]]
    for piece, mid, floor in ((23, 30, 17.28), (31, 150, 21.96), (42, 270, 26.64), (53, 390, 31.32))
}
WALLS[65] = [
    # E7: the wall runs out to the right under the belt at E8's floor
    [(107, 36.1), (130, 36.7), (150, 37.6), (171, 38.5), (197, 39.35), (214, 40.0), (217, 40.0),
     (217, 41.58), (51, 41.58), (51, 40.0), (112.5, 40.0)],
    # the sloping strip from the end of E5's wall to the start of E6's
    [(313, 34.34), (366, 38.97), (366, 40.47), (315, 35.80), (313, 35.62)],
]
WALLS[13] = [[                  # E2: foot from left to right, then the slanted end and the top
    (72, 10.0), (80, 10.4), (90, 11.15), (100, 12.0), (110, 12.8), (124, 13.45), (171, 13.45), (185, 12.85),
    (195, 11.9), (207, 11.15), (220, 11.6), (230, 12.05), (240, 12.6), (250, 13.0), (260, 13.6), (270, 14.0),
    (280, 14.4), (290, 14.85), (300, 15.3), (310, 15.75), (317, 16.1),
    (313, 20.4), (313, 21.96), (249, 21.96), (248, 21.2), (192, 16.9), (188, 17.28), (124.5, 17.28), (110, 15.7), (100, 14.6), (80, 12.4), (74, 11.7)]]
# the sloping strips from the end of one wall to the start of the next, as E5-E6 above
for _k, _turn, _drop in ((53, 120, 4.68), (42, 240, 9.36), (31, 0, 14.04)):
    WALLS[_k].append([(a-_turn, z-_drop) for a, z in WALLS[65][1]])
WALLS[73] = [                   # E8 on the facade: lobe B, then lobe A
    [(18.5, 41.58), (69.5, 41.58), (67, 45.26), (18.5, 45.26)],
    # beyond 161 degrees the top is the foot of the roof's slope
    [(115.5, 41.58), (230.5, 41.58), (230.5, 42.74), (225.7, 43.1), (220, 43.6), (210.3, 44.5), (200.7, 45.3),
     (192, 46.0), (183, 46.51), (161, 46.51), (161, 45.26), (120, 45.26)],
]
# terrace edge on plan p. 43, from the facade in to the high roof (x, north)
TERRACE = [(506.7, 1400.5), (532.6, 1382), (521, 1340), (512, 1314.5), (489, 1242), (478.7, 1188)]   # px of the page at 1500 wide

# depth of a wall's outer face behind the facade: degrees from the middle of the band
LEFT = [(-43, 4.5), (-39, 3.5), (-36, 2.7), (-33, 2.0), (-30, 1.35), (-27.5, .85), (-25, .45), (-22.5, .15), (-20, 0)]
RIGHT = [(20, 0), (22.5, .1), (25, .35), (27.5, .65), (30, 1.0), (35, 1.45), (41.5, 1.95), (47, 2.4)]   # 7.2 m above the floor
SLAB = 8.66                     # underside of the second floor above the wall's own
ENDS = {23: (30, 17.28), 31: (150, 21.96), 42: (270, 26.64), 53: (390, 31.32), 65: (150, 36.0), 13: (270, 12.60)}


def inset(k, a, z):
    """Metres a wall stands behind the facade at angle a and elevation z."""
    if k not in ENDS:
        return np.zeros(len(a))
    mid, floor = ENDS[k]
    rel = (np.asarray(a)-mid+180) % 360-180
    left = np.interp(rel, *np.array(LEFT).T) if k != 13 else 0
    right = np.interp(rel, *np.array(RIGHT).T) if k != 65 else 0
    return left + right*np.clip(.5+.5*(np.asarray(z)-floor-3.3)/3.9, 0, 1.25)
WALLS[95] = [[(356, 4.0), (427.3, 4.0), (426, 9.6), (430.5, 9.9), (430.5, 11.65), (363, 11.65), (363, 10.0), (356, 5.7)]]
E1 = {'name': 'E1 | closed wall over lobe B', 'extras': {'piece': 95, 'level': 1, 'role': 'wall'}}


def plane(v, f, ring):
    """Faces lying on the facade, unrolled to (degree*M, elevation)."""
    on = sh.distance(sh.points(v[:, [0, 2]]), ring) < .09
    tri = v[f[on[f].all(axis=1)]]
    if not len(tri):
        return []
    a = np.degrees(np.unwrap(np.arctan2(-tri[:, :, 2], tri[:, :, 0]), axis=1))
    out = []
    for turn in (-360, 0, 360):
        q = sh.polygons(np.stack([(a+turn)*M, tri[:, :, 1]], axis=2))
        out.extend(q[sh.area(q) > 1e-7])
    return out


def solid(shape, spot, out_by=0, thick=THICK, back_by=None):
    """Give an unrolled shape the facade's curve and the wall's thickness.

    out_by: metres outside the facade, a number or a function of (angle, elevation).
    back_by: the inner face, as metres inside the facade; else the outer face plus thick."""
    x0, _, x1, _ = shape.bounds
    cuts = np.arange(np.ceil(x0/M/STEP), np.floor(x1/M/STEP)+1)*STEP*M
    lines = sh.union_all([shape.boundary]+[sh.LineString([(x, -9), (x, 99)]) for x in cuts], grid_size=1e-4)
    cells = [c for c in sh.get_parts(sh.polygonize([lines])) if shape.contains(c.representative_point())]
    tri = np.concatenate([sh.get_coordinates(sh.constrained_delaunay_triangles(c)).reshape(-1, 4, 2)[:, :3] for c in cells])
    area = np.cross(np.c_[tri[:, 1]-tri[:, 0], np.zeros(len(tri))], np.c_[tri[:, 2]-tri[:, 0], np.zeros(len(tri))])[:, 2]
    tri[area < 0] = tri[area < 0][:, ::-1]
    key, idx = np.unique(np.round(tri.reshape(-1, 2), 4), axis=0, return_inverse=True)
    f = idx.reshape(-1, 3)
    out, back = spot(key[:, 0]/M)
    inward = (back-out)/THICK
    a, z = key[:, 0]/M, key[:, 1]
    o = out_by(a, z) if callable(out_by) else np.full(len(a), float(out_by))
    b = back_by(a, z) if back_by else np.full(len(a), float(thick)) if not callable(out_by) else thick-o
    out, back = out-o[:, None]*inward, out+b[:, None]*inward
    n = len(key)
    v = np.empty((2*n, 3))
    v[:n, [0, 2]], v[n:, [0, 2]] = out, back
    v[:n, 1] = v[n:, 1] = key[:, 1]
    e = np.stack([f, np.roll(f, -1, axis=1)], axis=2).reshape(-1, 2)
    code = {tuple(x) for x in e}
    rim = np.array([x for x in e if (x[1], x[0]) not in code])
    a, b = rim.T
    return v, np.vstack([f, f[:, ::-1]+n, np.c_[b, a, a+n], np.c_[b, a+n, b+n]])


def recess(roof, spot):
    """E8's wall under the edge of the high roof, where that edge leaves the facade."""
    v, f = roof
    tri = v[f]
    q = sh.polygons(tri[:, :, [0, 2]])
    q = q[(abs(tri[:, :, 1]-45.26) < .02).all(axis=1) & (sh.area(q) > 1e-7)]
    slab = sh.Polygon(max(sh.get_parts(sh.union_all(q, grid_size=1e-3)), key=lambda g: g.area).exterior)
    band = slab - slab.buffer(-THICK)
    # stop against the ends of the two walls on the facade
    ends = np.arange(18.5, 160.01, .5)
    out, _ = spot(ends)
    band = band - sh.Polygon(np.vstack([out*1.05, [[0, 0]]])).buffer(0)
    band = max(sh.get_parts(sh.set_precision(band, 1e-3)), key=lambda g: g.area)
    t = sh.get_coordinates(sh.constrained_delaunay_triangles(band)).reshape(-1, 4, 2)[:, :3]
    key, idx = np.unique(np.round(t.reshape(-1, 2), 5), axis=0, return_inverse=True)
    f = idx.reshape(-1, 3)
    a, b, c = key[f].transpose(1, 0, 2)
    turn = (b-a)[:, 0]*(c-a)[:, 1]-(b-a)[:, 1]*(c-a)[:, 0]
    f[turn > 0] = f[turn > 0][:, ::-1]          # faces up in x, z
    n = len(key)
    v = np.empty((2*n, 3))
    v[:n, [0, 2]] = v[n:, [0, 2]] = key
    v[:n, 1], v[n:, 1] = 45.26, 41.58
    e = np.stack([f, np.roll(f, -1, axis=1)], axis=2).reshape(-1, 2)
    code = {tuple(x) for x in e}
    a, b = np.array([x for x in e if (x[1], x[0]) not in code]).T
    return v, np.vstack([f, f[:, ::-1]+n, np.c_[b, a, a+n], np.c_[b, a+n, b+n]])


def slope(roof, spot):
    """The sweep from the edge of the high roof down to the facade and the terrace."""
    v, f = roof
    tri = v[f]
    q = sh.polygons(tri[:, :, [0, 2]]*[1, -1])
    q = q[(abs(tri[:, :, 1]-45.26) < .02).all(axis=1) & (sh.area(q) > 1e-7)]
    edge = sh.Polygon(max(sh.get_parts(sh.union_all(q, grid_size=1e-3)), key=lambda g: g.area).exterior).exterior
    x0, y0, x1, _ = sh.Polygon(spot(np.arange(0, 360, .25))[0]*[1, -1]).bounds
    scale = (x1-x0)/1140
    inner = np.array([(x0+(x-180)*scale, y0+(1569-y)*scale) for x, y in TERRACE])
    top = WALLS[73][1]
    ang = np.r_[np.arange(161, 230.5, 1.5), 230.5]
    foot = spot(ang)[0]*[1, -1]
    high = np.interp(ang, *np.array(sorted((a, z) for a, z in top if a >= 161 and z > 42)).T)
    high[0] = 46.51
    line = sh.LineString(inner[1:])
    inner = sh.get_coordinates(sh.line_interpolate_point(line, np.linspace(0, line.length, 14)))
    end = edge.interpolate(edge.project(sh.Point(inner[-1])))
    inner[-1] = end.x, end.y
    # roof edge: the point nearest the facade at an angle that falls behind the foot, 12 degrees at the corner
    behind = ang-12*np.clip((ang-183)/47.5, 0, 1)
    up = [edge.interpolate(edge.project(sh.Point(p))) for p in spot(behind)[0]*[1, -1]]
    a, b = edge.project(up[-1]), edge.project(end)
    d = (b-a+edge.length/2) % edge.length-edge.length/2
    up += [edge.interpolate((a+d*t) % edge.length) for t in np.linspace(0, 1, 15)[1:]]
    up = np.array([(p.x, p.y) for p in up])
    low = np.vstack([foot, inner])
    z = np.r_[high, np.full(len(inner), 42.74)]
    up[-1] += .02*(up[-2]-up[-1])/np.linalg.norm(up[-2]-up[-1])
    t = np.linspace(0, 1, 9)
    plan = low[:, None]*(1-t)[None, :, None]+up[:, None]*t[None, :, None]
    face = z[:, None]*(1-t)+46.51*t
    return plan, face


def build(pieces, ring, spline):
    """pieces: {number: (vertices, faces)} in display metres, y up. Returns the new walls."""
    t = np.linspace(0, spline.x[-1], 40001)[:-1]
    p, d = spline(t), spline(t, 1)
    d /= np.linalg.norm(d, axis=1)[:, None]
    inward = np.c_[-d[:, 1], d[:, 0]]
    if (inward*p).sum() > 0:
        inward = -inward
    angle = np.degrees(np.arctan2(-p[:, 1], p[:, 0])) % 360
    order = np.argsort(angle)

    def spot(a):
        ip = lambda c: np.interp(a % 360, angle[order], c[order], period=360)
        q = np.c_[ip(p[:, 0]), ip(p[:, 1])]
        n = np.c_[ip(inward[:, 0]), ip(inward[:, 1])]
        return q, q+THICK*n/np.linalg.norm(n, axis=1)[:, None]

    taken = [q for k, (v, f) in pieces.items() if k in KEEP for q in plane(v, f, ring)]
    taken = sh.union_all(taken, grid_size=1e-4)
    flat = {}
    for k in sorted(WALLS, reverse=True):       # E7 first: it owns the strip and the belt
        shape = sh.union_all([sh.Polygon([(a*M, z) for a, z in q]) for q in WALLS[k]])
        for turn in (-360, 0, 360):
            shape = sh.difference(shape, sh.transform(taken, lambda c: c+[turn*M, 0]), grid_size=1e-4)
        # drop hairlines left between the drawing and the model's own edges
        shape = shape.buffer(-.03, join_style='mitre').buffer(.03, join_style='mitre') & shape
        shape = sh.union_all([q for q in sh.get_parts(shape) if q.geom_type == 'Polygon' and q.area > .5], grid_size=1e-4)
        if k in ENDS:       # where the wall stands back it ends under the slab above
            mid, floor = ENDS[k]
            for turn in (-360, 0, 360):
                for lo, hi in ([(-60, -20)] if k == 65 else [(20, 60)] if k == 13 else [(-60, -20), (20, 60)]):
                    over = sh.box((mid+turn+lo)*M, floor+SLAB, (mid+turn+hi)*M, 99) & sh.union_all([sh.Polygon([((a+turn)*M, z) for a, z in WALLS[k][0]])])
                    shape = sh.difference(shape, over, grid_size=1e-4)
        flat[k] = shape
        taken = sh.union(taken, shape, grid_size=1e-4)
    result = {}
    for k, shape in flat.items():
        meshes, count = [], 0
        for q, band in parts(k, shape):
            v, f = solid(q, spot, (lambda a, z: -inset(k, a, z)) if band else 0)
            meshes.append((v, f+count))
            count += len(v)
        if k == 73:
            v, f = recess(pieces[75], spot)
            meshes.append((v, f+count))
            count += len(v)
            v, f = sweep(slope(pieces[75], spot))
            meshes.append((v, f+count))
        result[k] = np.vstack([m[0] for m in meshes]), np.vstack([m[1] for m in meshes])
    return result, flat, spot


def sweep(surface, thick=.3):
    """A plate with its upper face on the surface."""
    plan, face = surface
    na, nt = face.shape
    v = np.vstack([np.dstack([plan, face]).reshape(-1, 3), np.dstack([plan, face-thick]).reshape(-1, 3)])
    g = np.arange(na*nt).reshape(na, nt)
    a, b, c, d = (q.ravel() for q in (g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]))
    f = np.vstack([np.c_[a, b, c], np.c_[a, c, d]])
    rim = np.r_[g[:, 0], g[-1, 1:], g[-2::-1, -1], g[0, -2:0:-1]]
    p, q, n = rim, np.roll(rim, -1), na*nt
    f = np.vstack([f, f[:, ::-1]+n, np.c_[p, p+n, q+n], np.c_[p, q+n, q]])
    return np.c_[v[:, 0], v[:, 2], -v[:, 1]], f


def parts(k, shape):
    """A wall's unrolled pieces, with True for the band whose ends leave the facade."""
    if k not in ENDS:
        return [(q, False) for q in sh.get_parts(shape)]
    band = sh.union_all([sh.Polygon([((a+turn)*M, z) for a, z in WALLS[k][0]]) for turn in (-360, 0, 360)])
    if k == 65:                     # the belt under E8's floor runs on along the facade
        band = sh.difference(band, sh.union_all([sh.box((40+turn)*M, 40, (130+turn)*M, 99) for turn in (-360, 0, 360)]), grid_size=1e-4)
    both = (sh.intersection(shape, band, grid_size=1e-4), True), (sh.difference(shape, band, grid_size=1e-4), False)
    return [(q, on) for g, on in both for q in sh.get_parts(g) if q.geom_type == 'Polygon' and q.area > .02]


def trim(pieces, flat, spot):
    """Cut slabs, twists and ramp edges back behind the walls."""
    skin = []
    for k, s in flat.items():
        for q, band in parts(k, s):
            if not band:
                skin.append(solid(q, spot, .06))
                continue
            inner = lambda a, z: inset(k, a, z)+THICK
            skin.append(solid(q, spot, lambda a, z: .06-inset(k, a, z), back_by=inner))
            # in front of a wall that stands back only the slab over it stays, as the plans draw it
            under = q & sh.box(-900, -9, 900, ENDS[k][1]+SLAB)
            skin += [solid(g, spot, .06, back_by=inner) for g in sh.get_parts(under) if g.geom_type == 'Polygon' and g.area > .02]
    skin = md.Manifold.batch_boolean([as_solid(*m) for m in skin], md.OpType.Add)
    out = {}
    for k, (v, f) in pieces.items():
        if k in KEEP or k in WALLS or k in (89, 90, 91, 92):
            continue
        a = as_solid(v, f)
        b = a - skin
        if a.volume()-b.volume() > 1e-4:
            out[k] = as_mesh(b)
    return out
