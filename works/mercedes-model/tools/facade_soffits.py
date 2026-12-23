"""Sloping soffits under the closed walls of E3-E7, from section PDF p. 56.

In the section (97 px/m at the size measured) the underside of the Legend ramp
runs straight from the foot of the wall to the ceiling of the Collection floor,
6.46 m in from the facade and 1.30 m under the Legend floor (+21.74 for E4). The
foot is the one in facade_walls.py, so the soffit climbs with the ramp. Section 56
puts the foot at lobe A at +23.96; the elevation, which gives the whole curve, at +23.62.
The space between the soffit and the ramp is a closed box in the drawing, filled here.

E2 has one soffit from lobe A round to lobe C. Its inner edge is the thin dashed line on
plan PDF p. 35 (EDGE2; the first eight points read by eye, the rest from its strokes).
Section 56 meets it 14 m in at lobe A, the render on p. 45 about 8 m in at lobe C.
The underside there is +10.04 ("UKRD +10.04", p. 56; "Deckenkante auf 10.04m", p. 35).
"""
import manifold3d as md
import numpy as np
import shapely as sh
from scipy.interpolate import CubicSpline

from facade_walls import BOTTOM, WALLS, inset
from floor_voids import as_mesh, prism, solid

DEEP, UNDER = 6.46, 1.30
LEDGE, FOOT = 3.4, 6.1                  # the ramp's walkway, then the bank down to the room
# ramp edge piece: middle of the lobe, Collection floor below, ramp piece, room piece
LOBES = {22: (30, 17.28, 20, 25), 30: (150, 21.96, 28, 34), 41: (270, 26.64, 39, 45),
         52: (30, 31.32, 50, 56), 64: (150, 36.0, 62, 67)}
WALL = {22: 23, 30: 31, 41: 42, 52: 53, 64: 65}

EDGE2 = [(8, 33.2), (4, 33.2), (0, 33.0), (-4, 32.5), (-7, 31.7), (-10, 30.6), (-14, 28.4), (-19, 25.3),
        (-21.9, 22.7), (-25.8, 18.2), (-27.4, 15.8), (-29.8, 10.6), (-30.5, 8.1), (-31.0, 6.1), (-31.5, 0.3), (-31.4, -2.5),
        (-30.2, -8.4), (-29.1, -11.4), (-27.3, -15.3), (-25.5, -18.6), (-23.4, -21.9), (-20.9, -25.2), (-18.3, -28.3), (-15.4, -31.2),
        (-12.7, -33.6), (-9.1, -35.8), (-5.0, -37.2), (-1.0, -37.9), (3.3, -37.8), (7.4, -36.9), (10.7, -35.6), (13.4, -33.9),
        (16.7, -30.7)]
UNDER2, THICK2, FLOOR2 = 10.04, .62, 11.34


def top_of(v, f, points):
    """Highest upward face over each plan point (x, north); nan where there is none."""
    t = np.c_[v[:, 0], -v[:, 2], v[:, 1]][f]
    a, b, c = t.transpose(1, 0, 2)
    n = np.cross(b-a, c-a)
    t, n = t[n[:, 2] > 1e-6], n[n[:, 2] > 1e-6]
    tree = sh.STRtree(sh.polygons(t[:, :, :2]))
    i, j = tree.query(sh.points(points), predicate='intersects')
    z = t[j, 0, 2]-((points[i]-t[j, 0, :2])*n[j, :2]).sum(1)/n[j, 2]
    out = np.full(len(points), np.nan)
    np.fmax.at(out, i, z)
    return out


def shell(plan, low, high):
    """Solid between two height fields on an (angle, depth) grid of plan points."""
    na, nd = low.shape
    v = np.vstack([np.c_[plan.reshape(-1, 2), low.ravel()], np.c_[plan.reshape(-1, 2), high.ravel()]])
    g = np.arange(na*nd).reshape(na, nd)
    a, b, c, d = (q.ravel() for q in (g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]))
    f = np.vstack([np.c_[a, b, c], np.c_[a, c, d]])         # inward depth to the left: faces up
    rim = np.r_[g[:, 0], g[-1, 1:], g[-2::-1, -1], g[0, -2:0:-1]]
    p, q, n = rim, np.roll(rim, -1), na*nd
    m = md.Manifold(md.Mesh64(v, np.vstack([f+n, f[:, ::-1], np.c_[p, q, q+n], np.c_[p, q+n, p+n]]).astype('u8')))
    assert m.status() == md.Error.NoError and m.volume() > 0, (m.status(), m.volume())
    return m


def build(pieces, spot):
    out = {}
    for k, (mid, floor, ramp, room) in LOBES.items():
        rel = np.linspace(-43, 43, 44)
        depth = np.array([0, .5, 1.8, LEDGE, 4.8, FOOT, DEEP])
        o, back = spot(mid+rel)
        o, back = o*[1, -1], back*[1, -1]
        n = (back-o)/np.linalg.norm(back-o, axis=1)[:, None]
        foot = floor+np.interp(rel, *np.array(BOTTOM).T)
        # the soffit starts under the wall, also where the wall leaves the facade
        start = inset(WALL[k], mid+rel, foot)
        depth = start[:, None]+(DEEP-start[:, None])*depth/DEEP
        plan = o[:, None]+depth[:, :, None]*n[:, None]
        level = pieces[room][0][:, 1].max()
        inner = level-UNDER
        low = foot[:, None]+(inner-foot)[:, None]*(depth-start[:, None])/(DEEP-start[:, None])
        walk = np.full(len(rel), np.nan)
        for d in (2.1, 1.2, 3.0, 4.0):
            q = top_of(*pieces[ramp], o+d*n)
            walk = np.where(np.isnan(walk), q, walk)
        ok = ~np.isnan(walk)
        walk = np.interp(rel, rel[ok], walk[ok])
        t = np.clip((depth-LEDGE)/(FOOT-LEDGE), 0, 1)
        high = walk[:, None]*(1-t)+level*t-.35
        body = shell(plan, low, np.maximum(high, low+.1))
        # the room's own floor is as deep as the soffit's inner edge
        v, f = pieces[room]
        tri = np.c_[v[:, 0], -v[:, 2]][f]
        q = sh.polygons(tri)
        up = np.cross(np.c_[tri[:, 1]-tri[:, 0], np.zeros(len(f))], np.c_[tri[:, 2]-tri[:, 0], np.zeros(len(f))])[:, 2] > 1e-7
        ring = sh.Polygon(np.vstack([plan[:, 0], plan[::-1, -1]]))
        area = sh.union_all(q[up], grid_size=1e-3).difference(ring, grid_size=1e-3)
        area = area.buffer(-.02).buffer(.02)
        area = sh.union_all([g for g in sh.get_parts(area) if g.area > 1])
        body += prism(area.simplify(.005), inner, level-.35)
        lo, hi = low.min(), high.max()
        for j, (v, f) in pieces.items():
            if j != k and j not in (76, 89, 90, 91, 92) and v[:, 1].max() > lo and v[:, 1].min() < hi:
                body -= solid(v, f)
        out[k] = as_mesh(solid(*pieces[k]) + body, .5)
    return out


def build_e2(pieces, spot):
    """The soffit of E2; whatever hung below it is cut away, tops stay as they are."""
    edge = sh.LineString(CubicSpline(np.arange(len(EDGE2)), EDGE2)(np.linspace(0, len(EDGE2)-1, 200)))
    ang = np.linspace(80, 299, 110)
    o, back = spot(ang)
    o, back = o*[1, -1], back*[1, -1]
    n = (back-o)/np.linalg.norm(back-o, axis=1)[:, None]
    deep = np.full(len(ang), np.nan)
    for i in range(len(ang)):
        hit = edge.intersection(sh.LineString([o[i], o[i]+20*n[i]]))
        if not hit.is_empty:
            deep[i] = sh.Point(o[i]).distance(hit)
    ok = ~np.isnan(deep)
    print('E2 soffit from', ang[ok][0], 'to', ang[ok][-1], 'depth', [round(float(np.interp(a, ang[ok], deep[ok])), 1) for a in (100, 150, 210, 270, 290)])
    first, last = np.flatnonzero(ok)[[0, -1]]
    sel = slice(first, last+1)
    ang, o, n, deep = ang[sel], o[sel], n[sel], np.interp(ang[sel], ang[ok], deep[ok])
    foot = np.interp(ang, *np.array([p for p in WALLS[13][0][:19]]).T)
    t = np.linspace(0, 1, 11)
    start = inset(13, ang, foot)
    plan = o[:, None]+(start[:, None]*(1-t)+deep[:, None]*t)[:, :, None]*n[:, None]
    low = foot[:, None]*(1-t)+UNDER2*t
    under = shell(plan, np.full_like(low, 9.0), low)
    # no higher than the race hall's floor where the soffit runs under it: the way out crosses there
    flush = np.maximum(FLOOR2, low+.1)
    high = low+THICK2
    body = shell(plan, low, np.where(low < FLOOR2-.1, np.minimum(high, flush), flush+(high-flush)*np.clip((low-FLOOR2+.1)/.4, 0, 1)))
    # the slab over E1 is as deep as the soffit's inner edge
    v, f = pieces[6]
    tri = np.c_[v[:, 0], -v[:, 2]][f]
    top = (abs(v[f][:, :, 1]-FLOOR2) < .01).all(1) & (sh.area(sh.polygons(tri)) > 1e-7)
    area = sh.union_all(sh.polygons(tri[top]), grid_size=1e-3)
    area = area.difference(sh.Polygon(np.vstack([plan[:, 0], plan[::-1, -1]])), grid_size=1e-3).buffer(-.02).buffer(.02)
    area = sh.union_all([g for g in sh.get_parts(area) if g.area > 1]).simplify(.005)
    body += prism(area, UNDER2, FLOOR2-.35)
    out = {}
    for j, (v, f) in pieces.items():
        if j in (13, 76, 89, 90, 91, 92, 95) or v[:, 1].max() < UNDER2 or v[:, 1].min() > foot.max():
            continue
        a = solid(v, f)
        b = a if j == 1 else a-under        # E1's own walls stand under the soffit
        if a.volume()-b.volume() > .01:
            print('  cut below the soffit', j, round(a.volume()-b.volume(), 1))
            out[j] = as_mesh(b, .5)
            a = b
        if j != 6:
            body -= a
    out[6] = as_mesh(solid(*out.get(6, pieces[6]))+body, .5)
    return out
