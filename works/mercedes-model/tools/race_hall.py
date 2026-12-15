"""Level 2's race hall, round 2026-12-15 (the user's go-ahead after the studies with pictures):
wall D round the Fascination of Technology drum, and the stairs in the manner of p.477.

Wall D.  p.461 ('Record-breakers') draws the race hall at a larger scale: the seven record cars
hang on a wall round the drum, 'the formal continuation of the steep-bank curve, with the
curvature transforming into a vertical plane'.  p.461 is laid on p.37 by matching its heavy
(0.367 pt, black) wall lines to p.37's cut walls (similarity fit, 2026-12-15: 0.17672 m per p.461
pt, turned 0.089 deg; 91% of p.461's wall lines within 0.3 m of p.37's, median 0.11 m).  Wall D is
p.461's double heavy line round the drum: on every degree round the drum's centre the innermost
heavy line 10.4-19 m out and its pair (0.2-0.8 m further), from 266 deg (the south core, car 7)
round by the east to 122 deg (where it has become the inner edge of the bank).
Its height: it is cut on p.36 (Level 2) and p.37 (mezzanine), not on p.38 (Level 3); p.46's render
shows it up to the floor above.  So it stands from Level 2's floor to the underside of whatever
Level 3 floor is over it (no section with levels cuts it: a reading).
"""
import math
import numpy as np
from shapely.geometry import Polygon, Point
from shapely.ops import unary_union

from plan_fill import doc, flat

REG461 = dict(s=0.176722806, turn=0.0888093, t=(-26.307051, 65.707848))   # p.461 pt -> m (see above)
D_FROM, D_TO = 266, 122 + 360          # deg round the drum's centre, anticlockwise via 0
SLAB = 0.7


def p461_lines(width=0.367):
    """p.461's heavy black lines, as points every 0.5 pt, in metres"""
    s, th = REG461['s'], math.radians(REG461['turn'])
    R = np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]])
    pts = []
    for d in doc[460].get_drawings():
        if d['type'] != 's' or abs((d.get('width') or 0) - width) > 0.01 or max(d.get('color') or (1,)) > 0.05:
            continue
        for poly in flat(d):
            for a, b in zip(poly, poly[1:]):
                n = max(2, int(math.dist(a, b) / 0.5))
                pts += [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in np.linspace(0, 1, n)]
    P = np.array(pts)
    X = np.c_[P[:, 0], -P[:, 1]]
    return (s * (R @ X.T)).T + np.array(REG461['t'])


def wall_d(centre):
    """wall D's plan (m): its two faces per degree round the drum's centre, smoothed, as a polygon"""
    A = p461_lines()
    v = A - centre
    r = np.hypot(*v.T)
    a = np.degrees(np.arctan2(v[:, 1], v[:, 0])) % 360
    rows = []
    for deg in range(D_FROM, D_TO + 1):
        g = deg % 360
        m = (np.abs(((a - g + 180) % 360) - 180) < 0.6) & (r > 10.4) & (r < 19)
        if m.sum() < 2: continue
        rr = np.sort(r[m]); rin = rr[0]; pair = rr[(rr > rin + 0.2) & (rr < rin + 0.8)]
        if len(pair): rows.append((deg, rin, pair.min()))
    rows = np.array(rows)
    # a running median over 5 degrees: the faces are smooth curves; single readings on a door
    # jamb or a car's fixing are not the wall
    def med(x): return np.array([np.median(x[max(0, i - 2):i + 3]) for i in range(len(x))])
    deg, rin, rout = rows[:, 0], med(rows[:, 1]), med(rows[:, 2])
    P = lambda dg, rr: (centre[0] + rr * math.cos(math.radians(dg)), centre[1] + rr * math.sin(math.radians(dg)))
    poly = Polygon([P(dg, x) for dg, x in zip(deg, rin)] + [P(dg, x) for dg, x in zip(deg[::-1], rout[::-1])]).buffer(0)
    poly = max(getattr(poly, 'geoms', [poly]), key=lambda q: q.area).simplify(0.03)
    return poly, dict(degrees=[int(deg[0]), int(deg[-1])], found=len(rows), of=D_TO - D_FROM + 1,
                      thickness=round(float(np.median(rout - rin)), 2))


def floor_z_at(parts, x, y):
    """the level of the floor part over (x, y) (m), or None: flat parts their z, sloped parts the
    level of their nearest corner"""
    pt = Point(x, y)
    for p in parts:
        g = Polygon(p['outer'], p.get('holes') or [])
        if g.is_valid and g.contains(pt) or (not g.is_valid and g.buffer(0).contains(pt)):
            if 'zs' in p:
                i = int(np.argmin([math.dist(q, (x, y)) for q in p['outer']]))
                return p['zs'][i]
            return p.get('z')
    return None


def add_wall_d(data):
    """wall D into data['l2_walls'], in pieces of about 3 m, each up to the Level 3 floor over it"""
    c = np.array(data['drum']['L2']['c'])
    poly, info = wall_d(c)
    z0 = data['levels']['E2'] - SLAB
    above = data['floors']['L3']['parts']
    pieces = []
    for deg in range(D_FROM, D_TO, 15):
        w = Polygon([tuple(c)] + [(c[0] + 40 * math.cos(math.radians(t)), c[1] + 40 * math.sin(math.radians(t)))
                                  for t in np.linspace(deg, min(deg + 15, D_TO), 8)])
        g = poly.intersection(w)
        for q in getattr(g, 'geoms', [g]):
            if q.geom_type != 'Polygon' or q.area < 0.05: continue
            ctr = q.representative_point()
            zs = [floor_z_at(above, *ctr.coords[0])]
            # the floor above may stop at the wall: look 0.6 m to either side too
            for dx in (-0.6, 0.6):
                rr = math.dist(ctr.coords[0], c) + dx; t = math.atan2(ctr.y - c[1], ctr.x - c[0])
                zs.append(floor_z_at(above, c[0] + rr * math.cos(t), c[1] + rr * math.sin(t)))
            zs = [z for z in zs if z is not None]
            top = (min(zs) if zs else data['levels']['E3']) - SLAB
            pieces.append(dict(name='wall D', z0=round(z0, 2), z1=round(top, 2),
                               outer=[[round(x, 3), round(y, 3)] for x, y in q.exterior.coords], holes=[]))
    # neighbouring pieces with the same top become one
    merged = []
    for p in pieces:
        if merged and merged[-1]['z1'] == p['z1']:
            u = unary_union([Polygon(merged[-1]['outer']), Polygon(p['outer'])]).buffer(0.001).buffer(-0.001)
            if u.geom_type == 'Polygon':
                merged[-1]['outer'] = [[round(x, 3), round(y, 3)] for x, y in u.simplify(0.01).exterior.coords]
                continue
        merged.append(p)
    data['l2_walls'] += merged
    info.update(pieces=len(merged), area_m2=round(poly.area, 1), tops=sorted({p['z1'] for p in merged}))
    data['wall_d'] = dict(source='p.461 laid on p.37 (REG461); height: cut on pp.36-37, not p.38', **info)
    print('  wall D:', info)


# ---- the south stair ('line 2'), p.37, in the manner of p.477 ---------------------------------
# Two straight flights, read as chains of tread lines (pen 0.32, 1.23 m long; pp.37 and 38 agree
# within 0.4 m): the lower one at 291 deg, 10 tread lines, from the hall (+11.34) out to a landing;
# the upper one at 282 deg, 11 tread lines, from that landing out to the gallery cell +15.12
# (p.37-38 marks).  The landing is '+13.22' (p.38, 288 deg).  So the risers are 1.88/10 = 0.19 m
# and 1.90/11 = 0.17 m.  Each tread line is a riser; the last going is the landing's.  p.477: the
# flights stand on solid white walls, no rails: every step is a block down to the floor slab, and
# a 0.2 m wall runs along each side, 1.0 m above the steps.
FLIGHTS = [  # (first tread line, last tread line, number of lines, foot level, head level), m, from p.37
    (((11.62, -25.23), (10.36, -25.58)), ((11.17, -31.89), (10.03, -31.43)), 10, 11.34, 13.22),
    (((9.44, -32.61), (10.50, -33.23)), ((5.08, -38.32), (4.66, -37.07)), 11, 13.22, 15.12),
]
PARAPET, SIDE = 1.0, 0.2


def _side_sorted(first, last):
    """the tread lines' ends paired side by side (left end first for both lines)"""
    d = np.subtract(np.mean(last, 0), np.mean(first, 0))
    def order(line):
        a, b = map(np.array, line)
        return (a, b) if (d[0] * (b - a)[1] - d[1] * (b - a)[0]) > 0 else (b, a)
    return order(first), order(last), d / np.linalg.norm(d)


def stairs():
    blocks = []
    ends = []
    for first, last, n, z_foot, z_head in FLIGHTS:
        (fa, fb), (la, lb), d = _side_sorted(first, last)
        rise = (z_head - z_foot) / n
        lines = [(fa + (la - fa) * k / (n - 1), fb + (lb - fb) * k / (n - 1)) for k in range(n)]
        going = np.linalg.norm(np.mean(lines[1], 0) - np.mean(lines[0], 0))
        # the first going starts one going before the first line, at the foot floor
        lines = [(lines[0][0] - d * going, lines[0][1] - d * going)] + lines
        for k in range(n):
            a0, b0 = lines[k]; a1, b1 = lines[k + 1]
            top = z_foot + rise * (k + 1)
            q = [a0, b0, b1, a1]
            blocks.append(dict(name='stair', z0=round(z_foot - SLAB, 2), z1=round(top, 2),
                               outer=[[round(x, 3), round(y, 3)] for x, y in q], holes=[]))
            # the side walls: a 0.2 m strip outside each end of the step, 1.0 m above it
            u = (b0 - a0) / np.linalg.norm(b0 - a0)
            for p0, p1, s in ((a0, a1, -1), (b0, b1, 1)):
                w = [p0, p1, p1 + s * u * SIDE, p0 + s * u * SIDE]
                blocks.append(dict(name='stair wall', z0=round(z_foot - SLAB, 2), z1=round(top + PARAPET, 2),
                                   outer=[[round(x, 3), round(y, 3)] for x, y in w], holes=[]))
        ends.append((lines[-1], z_head))
    # the landing between the flights (+13.22): from the lower flight's last line to the upper's first
    (la, lb), z = ends[0]
    (fa, fb), _, _ = _side_sorted(FLIGHTS[1][0], FLIGHTS[1][1])
    land = Polygon([tuple(la), tuple(lb), tuple(fb), tuple(fa)]).convex_hull
    blocks.append(dict(name='stair landing', z0=round(z - SLAB, 2), z1=z,
                       outer=[[round(x, 3), round(y, 3)] for x, y in land.exterior.coords], holes=[]))
    return blocks


def add_stairs(data):
    b = stairs()
    data['l2_walls'] += b
    data['stairs'] = dict(source='p.37 tread lines (pp.37-38), levels p.38; manner of p.477',
                          flights=[dict(lines=n, foot=zf, head=zh, riser=round((zh - zf) / n, 3)) for _, _, n, zf, zh in FLIGHTS])
    print('  south stair:', data['stairs']['flights'], len(b), 'blocks')
