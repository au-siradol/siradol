"""Closed surfaces behind the slanted openings, from section PDF p. 57 and plans pp. 37-42.

1. Leaning walls. On the plans the closed wall of a band does not stop at its slanted
   end: it turns in behind the glass and runs on to the corner of the toilet block, 8 m
   from the facade, then back along the block. Section 57 cuts it under E6 and under E3:
   upright beside the floor above, then leaning in about 0.3 m per metre down to the
   floor's underside. The plans repeat it on every storey, turned by 120 degrees.
   Where it starts it takes over the slope of the soffit (facade_soffits.py).

2. The closed ramp box of E7 between lobes C and B (plan p. 42): a wall 2-3 m behind the
   facade from the sloping strip up to E8, with a floor out to the strip. Section 57 shows
   nothing else at the facade there, so the study's slab at +36.00 is cut away outside it.
   The storeys below have the twist in this place instead.

Depths are metres behind the facade, read off the plans unrolled along it (about 0.15 m).
"""
import manifold3d as md
import numpy as np
import shapely as sh
from scipy.interpolate import PchipInterpolator

from facade_soffits import DEEP, UNDER, shell
from facade_walls import BOTTOM, WALLS, inset
from floor_voids import as_mesh, prism, solid

# degrees from the middle of the band: edge of the floor above, and the wall 2.25 m above the floor
EDGE = [(41, 1.9), (46, 2.75), (50, 3.5), (55, 4.45), (60, 5.35), (63, 6.05), (68, 7.4)]
WALL = [(41, 2.8), (45, 3.3), (50, 4.0), (55, 4.9), (60, 5.9), (65, 7.35), (68, 8.0)]
BACK = (59, 11.3)                       # the far corner of the return wall
TURN, TOP, SLAB = 4.16, 4.9, .7         # upright from here up; top; the floor's own depth
THICK = .5
# wall piece: middle of the lobe, its floor, foot and top above it, room piece over the soffit
BANDS = {23: (30, 17.28, -SLAB, TOP, 25), 31: (150, 21.96, -SLAB, TOP, 34), 42: (270, 26.64, -SLAB, TOP, 45),
         53: (30, 31.32, -SLAB, TOP, 56), 65: (150, 36.0, -SLAB, 4.88, 67), 13: (270, 12.60, 1.5, 4.3, None)}
FLOORS = {23: 19, 31: 33, 42: 44, 53: 55, 65: 66}

# E7's box, plan p. 42: (degree, depth) round the wall; the strip's underside
BOX = [(300, 1.67), (326, 2.4), (345.6, 2.95), (349.4, .5), (353.8, .5), (348.6, 3.45), (326, 2.87), (300, 2.12)]
STRIP = [(313, 34.34), (366, 38.97)]
END = [(313, 34.34), (307, 37.6)]      # the box's left end: the strip's tip, and plan p. 42; slanted as on the physical model
CEILING = 40.88


def leaning(k, at, pieces):
    mid, floor, foot, top, room = BANDS[k]
    rel = np.linspace(43, 68, 26)
    edge, wall = PchipInterpolator(*np.array(EDGE).T)(rel), PchipInterpolator(*np.array(WALL).T)(rel)
    z = np.unique(np.r_[np.linspace(foot, TURN, 5 if room else 2), top])
    lean = (wall-edge)/(TURN-2.25)
    face = edge[:, None]+lean[:, None]*np.clip(TURN-z, 0, None)[None]
    if room:
        # hand over from the slope of the soffit within six degrees
        low = np.interp(rel, *np.array(BOTTOM).T)
        start = inset(k, mid+rel, floor+low)
        inner = pieces[room][0][:, 1].max()-UNDER-floor
        slope = start[:, None]+(DEEP-start[:, None])*np.clip((low[:, None]-z)/(low-inner)[:, None], 0, 1)
        t = np.clip((rel-43)/6, 0, 1)[:, None]
        t = t*t*(3-2*t)
        face = np.where(z < low[:, None], slope*(1-t)+face*t, face)
    na, nz = face.shape
    grid = lambda d: np.dstack([at(np.repeat(mid+rel, nz), d.ravel()).reshape(na, nz, 2), np.broadcast_to(floor+z, d.shape)])
    plate = lambda a, b: hull_grid(grid(a), grid(b))
    body = plate(face, face+THICK*1.05)
    if not room:                    # plan p. 37 has no return wall in the race hall
        return body, None
    # the return wall along the end of the block, upright
    a, b = at([mid+68], [face[-1, len(z)//2]])[0], at([mid+BACK[0]], [BACK[1]])[0]
    n = np.array([b[1]-a[1], a[0]-b[0]])/np.linalg.norm(b-a)
    if n @ (at([mid+60], [7.5])[0]-a) < 0:
        n = -n
    body += prism(sh.Polygon([a, b, b+THICK*n, a+THICK*n]), floor+foot, floor+top) - plate(face-9, face)
    return body, plate(np.full_like(face, -.5), face)


def hull_grid(p, q):
    """Closed solid between two grids of points of the same shape."""
    na, nz, _ = p.shape
    g = np.arange(na*nz).reshape(na, nz)
    a, b, c, d = (s.ravel() for s in (g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]))
    f = np.vstack([np.c_[a, b, c], np.c_[a, c, d]])
    rim = np.r_[g[:, 0], g[-1, 1:], g[-2::-1, -1], g[0, -2:0:-1]]
    s, t, n = rim, np.roll(rim, -1), na*nz
    f = np.vstack([f, f[:, ::-1]+n, np.c_[s, s+n, t+n], np.c_[s, t+n, t]])
    m = md.Manifold(md.Mesh64(np.vstack([p.reshape(-1, 3), q.reshape(-1, 3)]), f.astype('u8')))
    if m.volume() < 0:
        m = md.Manifold(md.Mesh64(np.vstack([p.reshape(-1, 3), q.reshape(-1, 3)]), f[:, ::-1].astype('u8')))
    assert m.status() == md.Error.NoError and m.volume() > 0, (m.status(), m.volume())
    return m


def along(at, points):
    """A drawn line, given as (degree, depth), with a point at least every 1.5 degrees."""
    out = []
    for (a, d), (b, e) in zip(points, points[1:]):
        t = np.linspace(0, 1, max(1, round(abs(b-a)/1.5))+1)[:-1]
        out += list(at(a+(b-a)*t, d+(e-d)*t))
    return out + list(at([points[-1][0]], [points[-1][1]]))


def box(at):
    """The box, and the plan area outside the back of its wall."""
    rise = (STRIP[1][1]-STRIP[0][1])/(STRIP[1][0]-STRIP[0][0])
    under = lambda a: STRIP[0][1]+rise*np.maximum(a-STRIP[0][0], 0)
    ang, depth = np.linspace(306, 355, 34), (-.6, 3.9)
    plan = np.stack([at(ang, np.full(len(ang), d)) for d in depth], axis=1)
    level = np.repeat(under(ang)[:, None], 2, axis=1)
    wall = prism(sh.Polygon(along(at, BOX+BOX[:1])[:-1]), 33, CEILING) - shell(plan, np.full_like(level, 30), level)
    # the left end, from the wall out to the facade
    z = np.array([33, 34.34, 36, 37.6, 39.3, CEILING+.05])
    end = END[0][0]+(z-END[0][1])*(END[1][0]-END[0][0])/(END[1][1]-END[0][1])
    side = lambda a, depth: np.stack([np.c_[at(a, np.full(len(z), d)), z] for d in depth])
    wall -= hull_grid(side(end-20, (-.6, 3.9)), side(end, (-.6, 3.9)))
    close = hull_grid(side(end, (.3, 2.2)), side(end+1.3, (.3, 2.2))) ^ prism(sh.box(-99, -99, 99, 99), END[0][1], CEILING)
    # floor of the box, from the back of the strip into the wall
    ang = np.linspace(312.6, 349, 25)
    inner = np.interp(ang, [308, 326, 345.6, 349.4], [2.0, 2.5, 3.05, .6])
    plan = np.stack([at(ang, np.full(len(ang), .4)), at(ang, inner)], axis=1)
    level = np.repeat(under(ang)[:, None], 2, axis=1)
    floor = shell(plan, level, level+.4)
    outside = sh.Polygon(along(at, [(310.5, -1.5), (353.8, -1.5), *BOX[4:7], (310.5, 2.42)]))
    return wall+close+floor, outside


def build(pieces, walls, spot):
    """Adds the surfaces to the walls (changed in place); returns the floors cut for them."""
    def at(a, d):
        o, back = spot(np.asarray(a, float))
        o, back = o*[1, -1], back*[1, -1]
        n = (back-o)/np.linalg.norm(back-o, axis=1)[:, None]
        return o+np.asarray(d, float)[:, None]*n

    out, extra = {}, {}
    now = lambda k: out.get(k, pieces[k])
    for k in BANDS:
        body, front = leaning(k, at, pieces)
        if k in FLOORS:             # the floor below ends at the leaning wall
            j = FLOORS[k]
            a = solid(*now(j))
            b = a-front
            print('floor', j, 'cut at the leaning wall', round(a.volume()-b.volume(), 2))
            if a.volume()-b.volume() > .01:
                out[j] = as_mesh(b)
            # and so do the ramp's edges where the wall turns in
            tip = front ^ prism(sh.Polygon(np.vstack([[[0, 0]], at(BANDS[k][0]+np.linspace(43, 53, 6), np.full(6, -3.))])), -9, 99)
            low, high = BANDS[k][1]-1, BANDS[k][1]+3
            for i in pieces:
                v = now(i)[0]
                if i in (j, 76, 89, 90, 91, 92) or v[:, 1].max() > high+3 or v[:, 1].max() < low or v[:, 1].min() > high or v[:, 1].min() < low-1:
                    continue
                a = solid(*now(i))
                b = a-tip
                if a.volume()-b.volume() > .01:
                    print('  edge', i, 'cut', round(a.volume()-b.volume(), 2))
                    out[i] = as_mesh(b)
        extra[k] = body
    # E3's twist runs a few centimetres past the closed wall between lobes B and A: flush with it
    ang = np.linspace(195, 238, 60)
    a = solid(*now(19))
    b = a-prism(sh.Polygon(np.vstack([at(ang, np.full(60, .02)), at(ang[::-1], np.full(60, -2.))])), 17.3, 30)
    print('floor 19 flush with the facade', round(a.volume()-b.volume(), 2))
    out[19] = as_mesh(b)
    body, room = box(at)
    a = solid(*now(66))
    b = a-prism(room, 35, 36.5)
    print('floor 66 cut at the box', round(a.volume()-b.volume(), 2))
    out[66] = as_mesh(b)
    extra[65] += body
    for k, body in extra.items():
        lo, hi = body.bounding_box()[2], body.bounding_box()[5]
        cut = [solid(*now(j)) for j in pieces if j not in (76, 89, 90, 91, 92)
               and now(j)[0][:, 1].max() > lo and now(j)[0][:, 1].min() < hi]
        cut += [solid(*walls[j]) for j in walls if walls[j][0][:, 1].max() > lo and walls[j][0][:, 1].min() < hi]
        left = body-md.Manifold.batch_boolean(cut, md.OpType.Add)
        parts = [p for p in left.decompose() if p.volume() > .3]
        print('closure', k, 'volume', round(body.volume(), 1), 'kept', [round(p.volume(), 1) for p in parts])
        meshes, count = [walls[k]], len(walls[k][0])
        for p in parts:
            v, f = as_mesh(p.simplify(.003))
            meshes.append((v, f+count))
            count += len(v)
        walls[k] = np.vstack([m[0] for m in meshes]), np.vstack([m[1] for m in meshes])
    return out
