"""The Legend ramp, Levels 3-8, round 2026-12-15: one helix along the facade.

Data.  The plans pp.39-43 mark the ramp's finished level (FFB) along the facade:
  11 deg +19.396, 32 +20.376, 52 +21.338, 75 +22.300 (p.39); 131 +24.076, 152 +25.056,
  172 +26.018 (p.40); 251 +28.756, 272 +29.736, 292 +30.698 (p.41); 371 +33.436, 392 +34.416,
  412 +35.378 (p.42); 491 +38.116 (p.43)       (angles counted on round, 371 = 11 + 360)
It rises 4.68 m every 120 deg, a storey a turn-third; inside a Legend span 0.98 m per 20.5 deg,
6.4 % at the band's middle (p.78 gives 6.31 %).  Between the mark groups (75-131, 172-251,
292-371, 412-491) there are no marks: the level runs straight from one mark to the next (a reading).
Before 11 deg it is carried back at its first slope to the Legend 6 floor (+18.36, at -11 deg; a
reading).
Its width.  On every mark's ray the same lines: the facade (0), its posts (0.3-0.9 m in), a line
1.5 m in, an open band, then a 0.6 m wall 4.65-5.3 m in (pens 0.37/0.32) between the ramp and the
Legend room.  So the ramp is the band from the facade 4.65 m in.
Each marked level is seen, not cut, on the plan of the storey above (the mark stands on the plan
above): that storey's floor is open over the band, and the storey below carries it.
"""
import math
import numpy as np
from shapely.geometry import Polygon, Point
from shapely.ops import unary_union

MARKS = [(11, 19.396), (32, 20.376), (52, 21.338), (75, 22.300), (131, 24.076), (152, 25.056),
         (172, 26.018), (251, 28.756), (272, 29.736), (292, 30.698), (371, 33.436), (392, 34.416),
         (412, 35.378), (491, 38.116)]
# p.56 (lobe A, about 150 deg), the top strip: Legend 2's landing at the facade, 'Podest OKRFB
# +39.04' (+0.09 to the finished floor, as Mythos 5 and Mythos 2 on the same sheet); the lower
# sheet's Mythos 5 landing OKRFB +25.00 is the check at 150 deg (+25.09; the marks give +24.96)
MARKS.append((510, 39.13))
# past it, to the end of Legend 2 (553 deg): the slope the marks keep inside a Legend span (a reading)
IN_SPAN = 0.0474
MARKS.append((553, round(39.13 + (553 - 510) * IN_SPAN, 3)))
START = (MARKS[0][0] - (MARKS[0][1] - 18.36) / ((MARKS[1][1] - MARKS[0][1]) / (MARKS[1][0] - MARKS[0][0])), 18.36)
BAND = 4.65          # the wall line on the plans: the storey above is open this far in
LEDGE, FOOT = 3.5, 6.2   # p.56: the landing 3.5 m from the facade, then a slab down to the room floor 6.2 m in
LEVEL_ORDER = ['L3', 'L4', 'L5', 'L6', 'L7', 'L8']


def ramp_z(a):
    """the ramp's level at angle a (deg, counted on round from START)"""
    A = [START[0]] + [m[0] for m in MARKS]; Z = [START[1]] + [m[1] for m in MARKS]
    return float(np.interp(a, A, Z))


def wedge(a, b, r=80):
    return Polygon([(0, 0)] + [(r * math.cos(math.radians(t)), r * math.sin(math.radians(t))) for t in np.linspace(a, b, 5)])


def _floor_z(parts, x, y):
    pt = Point(x, y)
    for p in parts:
        if 'zs' in p: continue
        g = Polygon(p['outer'], p.get('holes') or []).buffer(0)
        if g.contains(pt): return p['z']
    return None


def add_legend_ramp(data):
    env = Polygon(data['envelope'])
    e_led, e_foot, e_band = (env.buffer(-d, join_style='mitre') for d in (LEDGE, FOOT, BAND))
    ledge_ring, slope_ring, open_ring = env.difference(e_led), e_led.difference(e_foot), env.difference(e_band)
    levels = {k: data['levels']['E' + k[1]] for k in LEVEL_ORDER}
    a0, a1 = math.floor(START[0]), MARKS[-1][0]
    parts_before = {k: list(data['floors'][k]['parts']) for k in LEVEL_ORDER}
    strips, cut, no_slope = {}, {k: [] for k in LEVEL_ORDER}, []
    cover, filled = {}, [0.0]
    def ring_pts(p):
        pts = list(p.exterior.coords)[:-1]
        return pts if p.exterior.is_ccw else pts[::-1]
    for a in range(a0, a1):
        za = ramp_z(a + 0.5)
        host = max([k for k in LEVEL_ORDER if levels[k] <= za + 1e-6], key=lambda k: levels[k])
        above = LEVEL_ORDER[LEVEL_ORDER.index(host) + 1] if host != 'L8' else None
        def zr(x, y):
            t = math.degrees(math.atan2(y, x)); t += 360 * round((a + 0.5 - t) / 360)
            return ramp_z(min(max(t, a), a + 1))
        w = wedge(a, a + 1)
        # the floor the slab comes down to: the host storey's floor 0.3 m inside the slab's foot
        m = math.radians(a + 0.5)
        foot_pt = e_foot.exterior.interpolate(e_foot.exterior.project(Point(80 * math.cos(m), 80 * math.sin(m))))
        r = math.hypot(foot_pt.x, foot_pt.y); fx, fy = foot_pt.x * (r - 0.3) / r, foot_pt.y * (r - 0.3) / r
        zf = _floor_z(parts_before[host], fx, fy)
        if zf is None or zf > za - 0.05:
            zf = None; no_slope.append(a)
        for ring, kind in ((ledge_ring, 'ledge'), (slope_ring, 'slope')):
            if kind == 'slope' and zf is None: continue
            g = ring.intersection(w)
            for p in getattr(g, 'geoms', [g]):
                if p.geom_type != 'Polygon' or p.area < 0.01: continue
                pts = ring_pts(p.simplify(0.01))
                if kind == 'ledge':
                    zs = [round(zr(x, y), 3) for x, y in pts]
                else:
                    def zs_of(x, y):
                        d = env.exterior.distance(Point(x, y)); t = min(max((d - LEDGE) / (FOOT - LEDGE), 0), 1)
                        return round(zr(x, y) + (zf - zr(x, y)) * t, 3)
                    zs = [zs_of(x, y) for x, y in pts]
                strips.setdefault(host, []).append(dict(outer=[[round(x, 3), round(y, 3)] for x, y in pts], zs=zs, ramp=kind))
                cut[host].append(p)
        # p.56: the room floor runs on from the slab's foot; where the storey's lower floor shows
        # between the foot and the Legend floor (a strip left by the plan fill), it is filled at the
        # Legend floor's level
        if zf is not None:
            key = (host, zf)
            if key not in cover:
                flat_q = [q for q in parts_before[host] if 'zs' not in q]
                cover[key] = (unary_union([Polygon(q['outer'], q.get('holes') or []).buffer(0) for q in flat_q if q['z'] >= zf - 0.05]),
                              unary_union([Polygon(q['outer'], q.get('holes') or []).buffer(0) for q in flat_q if q['z'] < zf - 0.05]))
            hi, lo = cover[key]
            g = e_foot.difference(e_foot.buffer(-2.0, join_style='mitre')).intersection(w).intersection(lo).difference(hi)
            for q in getattr(g, 'geoms', [g]):
                if q.geom_type != 'Polygon' or q.area < 0.01: continue
                q = q.simplify(0.01)
                strips.setdefault(host, []).append(dict(z=zf, outer=[[round(x, 3), round(y, 3)] for x, y in q.exterior.coords], holes=[], ramp='fill'))
                cut[host].append(q); filled[0] += q.area
        if above:
            g = open_ring.intersection(w)
            cut[above] += [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon']
    report = {}
    for k in LEVEL_ORDER:
        if not cut[k]: continue
        c = unary_union(cut[k]).buffer(0 if k == 'L3' else 0.005)
        parts, removed = [], 0.0
        for part in data['floors'][k]['parts']:
            if 'zs' in part:
                g = Polygon(part['outer'])
                if g.intersects(c) and g.intersection(c).area > 0.5:
                    report.setdefault('sloped_overlap', []).append(k)
                parts.append(part); continue
            g = Polygon(part['outer'], part.get('holes') or []).buffer(0)
            d = g.difference(c)
            removed += g.area - d.area
            for q in getattr(d, 'geoms', [d]):
                if q.geom_type != 'Polygon' or q.area < 0.3: continue
                parts.append(dict(part, outer=[[round(x, 3), round(y, 3)] for x, y in q.exterior.coords],
                                  holes=[[[round(x, 3), round(y, 3)] for x, y in h.coords] for h in q.interiors]))
        parts += strips.get(k, [])
        data['floors'][k]['parts'] = parts
        report[k] = dict(floor_cut_m2=round(removed, 1), strips=len(strips.get(k, [])))
    data['legend_ramp'] = dict(marks=MARKS, start=[round(START[0], 1), START[1]], band=BAND, ledge=LEDGE, foot=FOOT,
                               source='marks pp.39-43; 510 deg p.56 top strip (Podest OKRFB +39.04); past 510 and between mark groups straight (reading); '
                                      'cross-section p.56: landing 3.5 m, slab down to the room floor 6.2 m in')
    print('  legend ramp:', round(START[0], 1), '->', a1, 'deg', report, 'ledge only (no floor below the foot):', len(no_slope), 'deg', 'filled at the foot:', round(filled[0], 1), 'm2')
