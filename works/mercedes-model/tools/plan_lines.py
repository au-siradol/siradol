"""Plan lines laid on the model's floors, one level at a time.

Reads the vector strokes of a floor plan from the book's PDF (text, drawn as filled
glyphs, is left out), registers them with the plan scale used for the model, and drapes
them on the top of that level's floor pieces (flat or sloped) in mbm-data.js, 2 cm up
(on Level 1 also on the seating rows and escalator steps in its voids, and on the round
void's stair each plan draws whole).  Level 2L: p.36 on Level 2's own levels, p.37 on the
+14.22 mezzanine.
Lines over no floor (voids, outside) are dropped, and so are those round the glass lifts.

Writes outputs/mbm-ref/plans/plan-<level>.js.  These are the book's drawings: they stay
out of git, and works/mercedes-plans.html shows them only where the files exist.

    python tools/plan_lines.py L1 L2 2L L3
"""
import json, math, os, sys
import numpy as np
import shapely
from shapely.geometry import Polygon
from scipy.interpolate import LinearNDInterpolator

sys.path.insert(0, os.path.dirname(__file__))
from plan_fill import doc, flat

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', '..', 'outputs', 'mbm-ref', 'plans')
PT_PER_M, CX, CY = 4.316, 240.8, 304.3            # as build_data.py
PAGES = {'L1': 35, 'L2': 36, '2L': 36, 'L3': 38, 'L4': 39, 'L5': 40, 'L6': 41, 'L7': 42, 'L8': 43}
LIFT = 0.02          # m above the floor top
STEP = 0.5           # m: longest piece of a draped line
JUMP = 0.3           # m: a level change larger than this between two points breaks the line
HEAVY = 0.35         # pt: cut walls and outlines

def load_data():
    s = open(os.path.join(HERE, '..', 'mbm-data.js')).read()
    return json.loads(s[s.index('{'):s.rindex('}') + 1])

def flat_tops(parts):
    return [(Polygon(p['outer'], p.get('holes', [])).buffer(0), lambda x, y, z=p['z']: np.full(len(x), z)) for p in parts]

def surfaces(data, k):
    """[(polygon (m), z function of x, y arrays)] for the floor tops of level k (2L: Level 2's
    own levels, data l2l; Level 2 itself is flat)"""
    out = []
    parts = data['l2l']['parts'] if k == '2L' else data['floors'][k]['parts']
    for p in parts:
        g = Polygon(p['outer'], p.get('holes', [])).buffer(0)
        if 'zs' in p:
            f = LinearNDInterpolator(np.array(p['outer']), np.array(p['zs']))
            near = np.array(p['zs'])
            def zf(x, y, f=f, pts=np.array(p['outer']), zs=near):
                z = f(x, y)
                bad = np.isnan(z)
                if bad.any():                       # outside the vertices' hull: nearest corner
                    d = (x[bad, None] - pts[None, :, 0]) ** 2 + (y[bad, None] - pts[None, :, 1]) ** 2
                    z[bad] = zs[d.argmin(1)]
                return z
        else:
            zf = lambda x, y, z=p['z']: np.full(len(x), z)
        out.append((g, zf))
    if k == 'L1' and 'l1' in data:                    # the seating rows and escalator steps in Level 1's voids
        out += flat_tops(data['l1']['seats'] + data['l1']['escalator'])
    stair = {'L1': 'A', 'L2': 'B', '2L': 'B'}.get(k)  # the round void's stair that this plan draws whole
    if stair and 'drum_stairs' in data:
        out += flat_tops(data['drum_stairs'][stair]['blocks'])
    return out

def strokes(page):
    """[(polyline (m), line width pt)] of the plan's stroked paths"""
    out = []
    for d in doc[page - 1].get_drawings():
        if d['type'] == 'f' or not d.get('color'):
            continue
        w = d.get('width') or 0
        for poly in flat(d):
            if len(poly) < 2: continue
            out.append(([((x - CX) / PT_PER_M, -(y - CY) / PT_PER_M) for x, y in poly], w))
    return out

def lift_zone(data, k):
    """where the plan lines round the glass lifts lie (m): each lift's U, 0.35 m wider, less the
    cores on that plan (their walls keep their lines).  The user (2026-12-15): no lift lines."""
    key = {'2L': 'L2'}.get(k, k)
    U = [Polygon(r).buffer(0.35) for r in data.get('lifts', {}).get(key, [])]
    if not U: return None
    cores = [Polygon(c['outer']).buffer(0) for c in data['core_levels'] if c['page'] == PAGES[k]]
    return shapely.unary_union(U).difference(shapely.unary_union(cores)) if cores else shapely.unary_union(U)

def drape(polyline, surf, skip=None):
    """pieces [(x, y, z) ...] of the polyline lying on a floor (and not in skip)"""
    pts = []
    for (x0, y0), (x1, y1) in zip(polyline, polyline[1:]):
        n = max(1, math.ceil(math.hypot(x1 - x0, y1 - y0) / STEP))
        t = np.arange(n) / n
        pts.append(np.c_[x0 + (x1 - x0) * t, y0 + (y1 - y0) * t])
    pts.append(np.array([polyline[-1]]))
    P = np.vstack(pts)
    z = np.full(len(P), np.nan)
    for g, zf in surf:
        inside = shapely.contains_xy(g, P[:, 0], P[:, 1]) & np.isnan(z)
        if inside.any(): z[inside] = zf(P[inside, 0], P[inside, 1])
    if skip is not None:
        z[shapely.contains_xy(skip, P[:, 0], P[:, 1])] = np.nan
    pieces, cur = [], []
    for (x, y), zz in zip(P, z):
        if np.isnan(zz) or (cur and abs(zz - cur[-1][2]) > JUMP):
            if len(cur) > 1: pieces.append(cur)
            cur = [] if np.isnan(zz) else [(x, y, zz)]
            continue
        cur.append((x, y, zz))
    if len(cur) > 1: pieces.append(cur)
    return pieces

def build(k, data):
    jobs = [(PAGES[k], surfaces(data, k))]
    if k == '2L':                                     # the +14.22 mezzanine with its own plan, p.37
        jobs.append((37, flat_tops([dict(p, z=data['mezzanine']['z']) for p in data['mezzanine']['parts']])))
    segs = {'heavy': [], 'light': []}
    skip = lift_zone(data, k)
    for page, surf in jobs:
        for line, w in strokes(page):
            for piece in drape(line, surf, skip):
                arr = segs['heavy' if w >= HEAVY else 'light']
                for a, b in zip(piece, piece[1:]):
                    arr += [round(a[0], 2), round(a[1], 2), round(a[2] + LIFT, 3),
                            round(b[0], 2), round(b[1], 2), round(b[2] + LIFT, 3)]
    return dict(page=PAGES[k], lift=LIFT, **segs)

def main(levels):
    data = load_data()
    os.makedirs(OUT, exist_ok=True)
    for k in levels:
        d = build(k, data)
        with open(os.path.join(OUT, f'plan-{k}.js'), 'w') as f:
            f.write('// plan lines from the book (PDF p.%d), draped on the model: not for git\n' % d['page'])
            f.write('(window.MBM_PLAN = window.MBM_PLAN || {})[%s] = %s;\n' % (json.dumps(k), json.dumps(d, separators=(',', ':'))))
        print(k, 'p.%d' % d['page'], 'heavy', len(d['heavy']) // 6, 'light', len(d['light']) // 6, 'segments')

if __name__ == '__main__':
    main(sys.argv[1:] or ['L1', 'L2', '2L', 'L3'])
