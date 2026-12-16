"""Fewer points on every floor edge, round 2026-12-15 (the user: 'simplify, few nodes, smooth, the
proportions right').  Last step before the data is written, after every edge has been placed.

Each flat floor part's edge is thinned (Douglas-Peucker, 3 cm) between held points: a point on
another part's edge is held (so two parts' shared edge stays shared and no gap opens), and so is
a corner sharper than 30 deg.  Sloped parts (zs: banks, the Legend ramp strips) keep their points,
since each carries a level.  A part that would move more than 0.1 m is left as it was.
"""
import shapely
from shapely.geometry import Polygon, Point, LineString
from shapely.ops import unary_union

TOL = 0.03


def _poly(p):
    return Polygon(p['outer'], p.get('holes') or []).buffer(0)


def _pts(g):
    return len(g.exterior.coords) + sum(len(h.coords) for h in g.interiors)


def _thin(ring, others):
    """a ring's points thinned to TOL, holding every point that lies on another part's edge"""
    pts = list(ring.coords)[:-1]
    if len(pts) < 5: return pts
    lock = [others is not None and others.distance(Point(q)) < 0.01 for q in pts]   # others: lines, or areas (already widened)
    # also hold sharp corners (> 30 deg): they are the plan's corners, not noise
    import math
    for i in range(len(pts)):
        a, b, c = pts[i - 1], pts[i], pts[(i + 1) % len(pts)]
        t1 = math.atan2(b[1] - a[1], b[0] - a[0]); t2 = math.atan2(c[1] - b[1], c[0] - b[0])
        if abs((t2 - t1 + math.pi) % (2 * math.pi) - math.pi) > math.radians(30): lock[i] = True
    if not any(lock): lock[0] = True
    k0 = lock.index(True); pts = pts[k0:] + pts[:k0]; lock = lock[k0:] + lock[:k0]
    out = []; i = 0; n = len(pts)
    while i < n:
        j = i + 1
        while j < n and not lock[j]: j += 1
        run = pts[i:j + 1] if j < n else pts[i:] + [pts[0]]
        out += list(LineString(run).simplify(TOL).coords)[:-1] if len(run) > 2 else run[:-1]
        i = j
    from shapely.geometry import LinearRing
    if len(out) < 3 or not LinearRing(out).is_simple:      # thinning made the ring cross itself: keep it
        return list(ring.coords)[:-1]
    return out


def _simplify(parts):
    geoms = [_poly(p) for p in parts]
    before = after = 0; worst = 0.0
    for k, p in enumerate(parts):
        g = geoms[k]
        if 'zs' in p or g.geom_type != 'Polygon' or g.is_empty: continue   # sloped parts: each point has its level
        others = unary_union([geoms[j].boundary for j in range(len(parts)) if j != k and geoms[j].distance(g) < 0.05]) if len(parts) > 1 else None
        if others is not None and others.is_empty: others = None
        # a ring also holds its points near the part's own other rings (a hole close to the outline)
        rings = [g.exterior] + list(g.interiors)
        def held(i):
            own = unary_union([r for j, r in enumerate(rings) if j != i]) if len(rings) > 1 else None
            near = [x for x in (others, own) if x is not None and not x.is_empty]
            return unary_union(near).buffer(0.05) if near else None
        ext = _thin(g.exterior, held(0)); holes = [_thin(h, held(i + 1)) for i, h in enumerate(g.interiors)]
        g2 = Polygon(ext, [h for h in holes if len(h) >= 3])
        if not g2.is_valid: g2 = g2.buffer(0)                                # a hole's thinned edge touching the outline
        if g2.geom_type != 'Polygon' or abs(g2.area - g.area) > 0.02 * g.area or g.hausdorff_distance(g2) > 0.1:
            print('    left as it was:', len(p['outer']), 'points', g2.geom_type, round(g.hausdorff_distance(g2), 3)); continue
        before += _pts(g); after += _pts(g2); worst = max(worst, g.hausdorff_distance(g2))
        parts[k] = dict(p, outer=[[round(x, 3), round(y, 3)] for x, y in g2.exterior.coords],
                        holes=[[[round(x, 3), round(y, 3)] for x, y in h.coords] for h in g2.interiors])
    return parts, before, after, worst


def fair_all(data):
    rep = {}
    groups = [('l2l', data['l2l'])] + [(k, f) for k, f in data['floors'].items() if k != 'L2'] + [('mezz', data['mezzanine'])]
    for k, f in groups:
        f['parts'], b, a, w = _simplify(f['parts'])
        rep[k] = (b, a, round(w, 3))
    print('  fewer points (before, after, largest move m):', rep)
    data['fair_edges'] = dict(tolerance=TOL, points=rep)
