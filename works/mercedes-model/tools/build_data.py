"""Build mbm-data.js for the Mercedes-Benz Museum white model.

Everything comes from the book 'Buy me a Mercedes-Benz' (pages are Desktop-PDF
page numbers; the printed page number is +64):
  plans  pp.34-43 (Level 0 .. Level 8), vector drawings
  levels p.56 (cross section through main axis): E0 .. E8, roof
  scale  p.56 top strip: axes 5.50 / 6.00 m and 'projektion Nullpunkt'
  facade p.56 top strip (lobe A profile) and the renders pp.44-49

Run:  python build_data.py  (needs pymupdf numpy scipy scikit-image shapely pillow)
Writes ../mbm-data.js, and trace images to outputs/mbm-ref/check (not in git)
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from skimage import measure
from shapely.geometry import Polygon, Point, LineString, MultiPolygon
from shapely.ops import unary_union

sys.path.insert(0, os.path.dirname(__file__))
from plan_fill import barrier, region, S, doc, flat

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..')
CHECK = os.path.join(HERE, '..', '..', '..', 'outputs', 'mbm-ref', 'check')  # traces of the book's plans: not in git
os.makedirs(CHECK, exist_ok=True)

# ---- scale (p.56 top strip, fitted against the L6 plan; see README) ----------
CX, CY = 240.8, 304.3      # plan pt: centre of the outline = section's Nullpunkt
PT_PER_M = 4.316           # plan pt per metre
SEC_PT_PER_M = 6.7836      # p.56: 37.31 pt per 5.50 m axis bay

def to_m(pts):
    return [[round((x - CX) / PT_PER_M, 3), round(-(y - CY) / PT_PER_M, 3)] for x, y in pts]

# ---- levels (p.56, level marks) ----------------------------------------------
LEVELS = {'E0': 0.00, 'Z0': 2.88, 'E1': 5.62, 'E2': 11.34, 'Z2': 14.22, 'E3': 17.28,
          'E4': 21.96, 'E5': 26.64, 'E6': 31.32, 'E7': 36.00, 'E8': 40.68}
ROOF_TOP, ROOF_BOTTOM = 46.51, 45.26   # p.56: OKRD +46.51, UKFD +45.26 (1250 dim)

# ---- plan pages and seeds (pt on the page) -----------------------------------
PLANS = {
    'L1': dict(page=35, z='E1', holes={}),
    'L2': dict(page=36, z='E2', holes={'atrium': (245, 330)}),
    # L3 void: the race hall's void ('Luftraum Rennen & Rekorde +11.34') is closed by the hall's
    # heavy curved wall; thinner lines (exhibit outlines) cross it, so it is filled on lines >= 0.36 pt
    'L3': dict(page=38, z='E3', holes={'atrium': (245, 330), 'void': (236, 455)}, heavy={'void': (0.36, 6)},
               extra={'void_outer': (236, 455)}),   # the hall's outer part only: its facade span
    'L4': dict(page=39, z='E4', holes={'atrium': (245, 330), 'void': (335, 275)}),
    'L5': dict(page=40, z='E5', holes={'atrium': (245, 330), 'void': (135, 270)}),
    'L6': dict(page=41, z='E6', holes={'atrium': (245, 330), 'void': (243, 445)}),
    'L7': dict(page=42, z='E7', holes={'atrium': (245, 330), 'void': (344, 270)}),
    'L8': dict(page=43, z='E8', holes={'void': (131, 280)}, extra={'terrace': (243, 470), 'legend1': (330, 335)}),
}
# Legend rooms: finished floor level read on the plans (level marks; the 'void above
# legend' mark on the next plan gives the same value).  The open Collection floors
# keep the p.56 levels; every Legend room sits 1.08 m higher (Legend 1: 0.90 m).
LEGEND_Z = {
    'L2': 11.34,   # Legend 7 Race & Records: marks p.36 and p.38 (void), room tag E2_006 OKFFB 11.34
    'L3': 18.36,   # Legend 6: mark p.38, void p.39
    'L4': 23.04,   # Legend 5: void p.40
    'L5': 27.72,   # Legend 4: void p.41
    'L6': 32.40,   # Legend 3: mark p.41, void p.42
    'L7': 37.08,   # Legend 2: mark p.42, void p.43
    'L8': 41.58,   # Legend 1: mark p.43
}
TERRACE_Z = 42.04  # roof terrace: mark p.43

# Fascination of Technology drum, a void down to +-0.00 (mark 'Luftraum +0.00' on pp.35, 36).
# Level 1: the inner ring (circle path, p.35, c 349.2/239.8, r 38.1 pt); the floor between it
# and the drum wall is Level 1 (+5.62).  Level 2: open to the drum wall (heavy arc, pp.35-36,
# c 346.0/248.5, r 48.0 pt), with the Level 1 ring seen below ('+5.62' inside it on p.36).
DRUM = {'L1': dict(c=(349.2, 239.8), r=38.1), 'L2': dict(c=(346.0, 248.5), r=48.0)}

def contour(mask):
    cs = measure.find_contours(mask.astype(float), 0.5)
    c = max(cs, key=len)
    return Polygon([(x / S, y / S) for y, x in c]).buffer(0).simplify(0.12)

def trace(name, cfg):
    bar = barrier(cfg['page'], minw=0.2)
    outside = region(bar, (2, 2), 3)
    fp = ndimage.binary_fill_holes(~outside)
    lab, n = ndimage.label(fp)
    fp = lab == (np.argmax(ndimage.sum(fp, lab, range(1, n + 1))) + 1)
    masks = {'footprint': fp}
    for k, seed in {**cfg['holes'], **cfg.get('extra', {})}.items():
        if k in cfg.get('heavy', {}):
            w, close = cfg['heavy'][k]
            masks[k] = ndimage.binary_fill_holes(region(barrier(cfg['page'], minw=w), seed, close))
        else:
            masks[k] = ndimage.binary_fill_holes(region(bar, seed, 3))
    polys = {k: contour(m) for k, m in masks.items()}
    # check image
    rgb = np.stack([(~bar) * 255] * 3, -1).astype(np.uint8)
    rgb[fp & ~bar] = [215, 235, 255]
    pal = [[255, 140, 140], [140, 220, 140], [250, 200, 90], [200, 140, 250]]
    for i, k in enumerate([k for k in masks if k != 'footprint']):
        rgb[masks[k] & ~bar] = pal[i % 4]
    Image.fromarray(rgb).crop((40 * S, 140 * S, 440 * S, 520 * S)).resize((800, 760)).save(
        os.path.join(CHECK, f'trace-{name}.png'))
    return polys

def ang(px, py):
    return math.degrees(math.atan2(-(py - CY), px - CX)) % 360

def contact_span(env, poly, tol_m=2.5):
    """Angles (1 deg) where the outline touches poly: the facade of that room."""
    # rooms sit behind the ramp band, so 'touch' = within the room's own gap + tol
    gap = poly.distance(env.exterior)
    tol = gap / PT_PER_M + tol_m
    hit = []
    for a in range(360):
        t = math.radians(a)
        ray = LineString([(CX, CY), (CX + 300 * math.cos(t), CY - 300 * math.sin(t))])
        g = ray.intersection(env.exterior)
        pts = [g] if g.geom_type == 'Point' else [q for q in getattr(g, 'geoms', []) if q.geom_type == 'Point']
        p = max(pts, key=lambda q: q.distance(Point(CX, CY)))
        if poly.distance(p) < tol * PT_PER_M: hit.append(a)
    # to intervals
    if not hit: return []
    hit = sorted(hit); iv = [[hit[0], hit[0]]]
    for a in hit[1:]:
        if a == iv[-1][1] + 1: iv[-1][1] = a
        else: iv.append([a, a])
    if len(iv) > 1 and iv[0][0] == 0 and iv[-1][1] == 359:
        iv[0][0] = iv[-1][0] - 360; iv.pop()
    return [[a, b + 1] for a, b in iv]

BEND_IN = 6.2   # m: p.56 top strip, Legend 2: the sloped edge leaves the +37.08 floor 6.2 m in

def wedge(a, b):
    pts = [(CX, CY)] + [(CX + 400 * math.cos(math.radians(t)), CY - 400 * math.sin(math.radians(t)))
                        for t in np.linspace(a, b, max(2, int(b - a) + 1))]
    return Polygon(pts)

def radius_at(env, a):
    t = math.radians(a)
    ray = LineString([(CX, CY), (CX + 300 * math.cos(t), CY - 300 * math.sin(t))])
    g = ray.intersection(env.exterior)
    pts = [g] if g.geom_type == 'Point' else [q for q in getattr(g, 'geoms', []) if q.geom_type == 'Point']
    return max(q.distance(Point(CX, CY)) for q in pts)

def _pt(part):
    """metre part back to page pt (outer, holes) for shapely."""
    f = lambda ring: [(x * PT_PER_M + CX, -n * PT_PER_M + CY) for x, n in ring]
    return f(part['outer']), [f(h) for h in part['holes']]

def cores():
    """The three cores: smallest rectangle round the cut walls (0.6 pt lines) on L6."""
    from shapely.geometry import MultiPoint
    boxes = {'TL': (200, 205, 250, 290), 'R': (280, 270, 335, 375), 'B': (160, 330, 240, 385)}
    pts = {k: [] for k in boxes}
    for d in doc[41 - 1].get_drawings():
        if d['type'] == 'f' or round(d.get('width') or 0, 2) < 0.59: continue
        for poly in flat(d):
            for x, y in poly:
                for k, (a, b, c, e) in boxes.items():
                    if a < x < c and b < y < e: pts[k].append((x, y))
    return {k: to_m(list(MultiPoint(P).minimum_rotated_rectangle.exterior.coords)[:4]) for k, P in pts.items()}

def main():
    traced = {k: trace(k, c) for k, c in PLANS.items()}
    env = traced['L5']['footprint']          # the outline is the same on every plan
    data = dict(
        source='Buy me a Mercedes-Benz (Desktop PDF pages): plans 34-43, sections 44-49, levels/scale 56-57',
        scale=dict(pt_per_m=PT_PER_M, centre_pt=[CX, CY], section_pt_per_m=SEC_PT_PER_M),
        levels=LEVELS, roof=dict(top=ROOF_TOP, bottom=ROOF_BOTTOM),
        envelope=to_m(list(env.exterior.coords)),
        floors={}, spans={}, cores={}, drum={k: dict(c=to_m([v['c']])[0], r=round(v['r'] / PT_PER_M, 3)) for k, v in DRUM.items()})
    for k, polys in traced.items():
        holes = [v for h, v in polys.items() if h in PLANS[k]['holes']]
        if k in DRUM: holes.append(Point(*DRUM[k]['c']).buffer(DRUM[k]['r'], 64))
        plate = env.difference(unary_union(holes)) if holes else env
        geoms = list(plate.geoms) if isinstance(plate, MultiPolygon) else [plate]
        data['floors'][k] = dict(z=PLANS[k]['z'], parts=[
            dict(outer=to_m(list(g.exterior.coords)), holes=[to_m(list(i.coords)) for i in g.interiors])
            for g in geoms if g.area > 20])
        for h in ('void', 'atrium', 'terrace', 'legend1'):
            if h in polys:
                data['floors'][k].setdefault('rooms', {})[h] = to_m(list(polys[h].exterior.coords))
    # closed facade: a Legend room's facade is where its upper half (the 'void above legend'
    # on the next plan) meets the outline; Legend 1 on L8 is its own room.
    legend_floor = {'L2': 'L3', 'L3': 'L4', 'L4': 'L5', 'L5': 'L6', 'L6': 'L7', 'L7': 'L8'}
    for lf, up in legend_floor.items():
        data['spans'][lf] = contact_span(env, traced[up].get('void_outer', traced[up]['void']))
    # Legend 1 is a band from the east lobe round to the west; its own facade is the
    # east lobe (label '1' at 347,318 pt = -7 deg), so keep the span that holds it.
    data['spans']['L8'] = [iv for iv in contact_span(env, traced['L8']['legend1']) if iv[0] <= -7 <= iv[1]]
    data['spans']['terrace'] = contact_span(env, traced['L8']['terrace'])
    data['cores'] = cores()
    # Legend floors: the Legend room on plan k is the 'void above legend' on plan k+1
    # (its upper half) plus the facade band in front of it, inside its closed-wall span;
    # it is raised to LEGEND_Z.  Within the span the slab stops BEND_IN m short of the
    # outline, where the sloped edge rises to the closed wall (p.56 top strip).
    rim = env.difference(env.buffer(-BEND_IN * PT_PER_M))
    up = {'L2': 'L3', 'L3': 'L4', 'L4': 'L5', 'L5': 'L6', 'L6': 'L7', 'L7': 'L8'}
    for k, f in data['floors'].items():
        z0 = LEVELS[PLANS[k]['z']]
        plate = unary_union([Polygon(*_pt(p)) for p in f['parts']])
        pieces = []                                   # (polygon, top level)
        spans = data['spans'].get(k, [])
        sector = unary_union([wedge(a, b) for a, b in spans]) if spans else None
        if k in up:
            void = traced[up[k]]['void']
            band = env.difference(env.buffer(-(void.distance(env.exterior) + 1.0 * PT_PER_M))).intersection(sector)
            leg = plate.intersection(unary_union([void, band]))
        elif k == 'L8':
            leg = plate.intersection(traced['L8']['legend1'])
            ter = plate.intersection(traced['L8']['terrace']).difference(leg)
            pieces.append((ter, TERRACE_Z)); plate = plate.difference(ter)
        else:
            leg = None
        if leg is not None and not leg.is_empty:
            pieces.append((leg.difference(rim.intersection(sector)), LEGEND_Z[k]))
            plate = plate.difference(leg)
        pieces.append((plate, z0))
        f['parts'] = []
        for poly, z in pieces:
            geoms = list(poly.geoms) if hasattr(poly, 'geoms') else [poly]
            f['parts'] += [dict(z=z, outer=to_m(list(g.exterior.coords)), holes=[to_m(list(i.coords)) for i in g.interiors])
                           for g in geoms if g.geom_type == 'Polygon' and g.area > 20]
    data['legend_z'] = LEGEND_Z
    # outline radius every degree (m), for the facade pieces
    data['radius'] = [round(radius_at(env, a) / PT_PER_M, 3) for a in range(360)]
    with open(os.path.join(OUT, 'mbm-data.js'), 'w') as f:
        f.write('// generated by tools/build_data.py from the book; do not edit by hand\n')
        f.write('window.MBM = ' + json.dumps(data, separators=(',', ':')) + ';\n')
    print('spans', json.dumps(data['spans']))
    print({k: sorted({p['z'] for p in v['parts']}) for k, v in data['floors'].items()})

if __name__ == '__main__':
    main()
