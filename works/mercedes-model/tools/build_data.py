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

# ---- Level 2 and Level 3 details ------------------------------------------------
# Level 2, west lobe (121-184 deg): the race hall's banked curve.  Walls read off the grey cut
# walls of p.36 along rays from the centre: hall wall | middle wall | outer wall | facade.
# Levels from the main-axis section, p.56 bottom strip (its own scale, read off its E1/E2/Z2
# level lines, +-0.3 m), cut at 140 deg: the bank surface runs up from the hall floor +11.34 to
# about +12.6 at the middle wall and about +14.0 at the outer wall; from there to the facade is
# the control gallery 'Regiegang', floor +13.50 (also marked on the mezzanine plan p.37), with a
# sloped soffit under it and the space below open to Level 1.  The plan p.36 is cut below the
# bank, so its marks +10.24 (a hollow under the bank) and +5.62 (Level 1 under the gallery) are
# levels under the surface, not the surface.
BAND_A = (121, 184)
MID_WALL = (31.05, 31.86)      # m from the centre, constant on p.36
HALL_Z, BANK_MID_Z, BANK_OUT_Z, GALLERY_Z = 11.34, 12.6, 14.0, 13.50
OFFICES = dict(page=36, seed=(334, 320), minw=0.3, z=10.62)   # 'Offices' crescent: marks +10.62 (p.36)
LANDING = dict(page=36, seed=(306, 169), minw=0.2, z=11.52)   # stair landing: mark +11.52 (p.36)
# Level 3: the racing tribune ('Tribuene Rennen & Rekorde', p.38), the crescent round the race
# hall's void, sloping from +17.64 by the core to +16.20 at the stair down (marks p.38)
TRIBUNE = dict(page=38, seed=(262, 372), minw=0.36, hi=((306.22, 372.18), 17.64), lo=((303.61, 445.9), 16.20))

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

def grey_walls(page):
    """the grey-filled cut walls of a plan, as polygons (pt)"""
    out = []
    for d in doc[page - 1].get_drawings():
        f = d.get('fill')
        if d['type'] == 'f' and f and max(f) < 0.85 and min(f) > 0.3:
            for poly in flat(d):
                if len(poly) >= 3:
                    g = Polygon(poly).buffer(0)
                    if g.area > 0.05: out.append(g)
    return out

def ray_walls(polys, a, gap=0.25):
    """[[r0, r1] ...] (m) where the ray at angle a crosses grey walls, merged"""
    t = math.radians(a)
    ray = LineString([(CX, CY), (CX + 260 * math.cos(t), CY - 260 * math.sin(t))])
    iv = []
    for g in polys:
        x = ray.intersection(g)
        for seg in getattr(x, 'geoms', [x]):
            if not seg.is_empty and seg.length > 0:
                ds = [math.hypot(px - CX, py - CY) / PT_PER_M for px, py in seg.coords]
                iv.append([min(ds), max(ds)])
    iv.sort(); m = []
    for lo, hi in iv:
        if m and lo - m[-1][1] < gap: m[-1][1] = max(m[-1][1], hi)
        else: m.append([lo, hi])
    return [w for w in m if w[1] - w[0] > 0.2]

def band_edges(env):
    """per degree of BAND_A: hall wall outer face, outer wall inner/outer face, outline (m)"""
    G = grey_walls(36); A = np.arange(BAND_A[0], BAND_A[1] + 1); rows = []
    for a in A:
        w = ray_walls(G, a); R = radius_at(env, a) / PT_PER_M
        hall = [x for x in w if 24 < x[0] < 28.6 and x[1] - x[0] < 1.6]          # skip rays along a rib
        out = [x for x in w if x[0] > 33 and x[1] - x[0] < 2.6 and x[1] < R - 1]
        rows.append([hall[0][1] if hall else np.nan, out[-1][0] if out else np.nan, out[-1][1] if out else np.nan, R])
    T = np.array(rows, float)
    for j in range(3):
        bad = np.isnan(T[:, j]); T[bad, j] = np.interp(A[bad], A[~bad], T[~bad, j])
        T[:, j] = ndimage.median_filter(T[:, j], size=9, mode='nearest')   # rays that run along a facade fin
    return A, T

def ring(A, r_in, r_out):
    """polygon (pt) between two radius lists over the angles A"""
    P = lambda a, r: (CX + r * PT_PER_M * math.cos(math.radians(a)), CY - r * PT_PER_M * math.sin(math.radians(a)))
    return Polygon([P(a, r) for a, r in zip(A, r_in)] + [P(a, r) for a, r in reversed(list(zip(A, r_out)))]).buffer(0)

def fill_region(cfg):
    from plan_fill import barrier, region
    m = ndimage.binary_fill_holes(region(barrier(cfg['page'], minw=cfg['minw']), cfg['seed'], 3))
    return contour(m)

def sloped(poly, zfun):
    """a sloped part: its outline (m), densified, with a level at every vertex"""
    g = poly.simplify(0.1).segmentize(1.0 * PT_PER_M)
    ring_pt = list(g.exterior.coords)[:-1]
    if g.exterior.is_ccw is False: ring_pt = ring_pt[::-1]
    return dict(outer=to_m(ring_pt), zs=[round(zfun(x, y), 3) for x, y in ring_pt])

def details(data, env, traced):
    """Level 2 band, slot, offices, landing; Level 3 tribune.  Replaces the plain parts there."""
    def plate_of(k):
        return [(Polygon(*_pt(p)), p['z']) for p in data['floors'][k]['parts'] if 'zs' not in p]
    def write(k, flat_parts, slopes):
        f = data['floors'][k]; f['parts'] = []
        for poly, z in flat_parts:
            for g in (poly.geoms if hasattr(poly, 'geoms') else [poly]):
                if g.geom_type == 'Polygon' and g.area > 20:
                    f['parts'].append(dict(z=z, outer=to_m(list(g.exterior.coords)), holes=[to_m(list(i.coords)) for i in g.interiors]))
        f['parts'] += slopes
    # Level 2
    A, T = band_edges(env)
    n = len(A)
    mid = sum(MID_WALL) / 2
    inner = ring(A, T[:, 0], [mid] * n)                  # hall wall to middle wall
    outer = ring(A, [mid] * n, T[:, 1])                  # middle wall to outer wall
    gallery = ring(A, T[:, 1], T[:, 3] + 2)              # outer wall to the facade
    # grown by the drawn line (0.3 m): the marks sit on the room edge
    offices = fill_region(OFFICES).buffer(0.3 * PT_PER_M); landing = fill_region(LANDING).buffer(0.3 * PT_PER_M)
    special = unary_union([inner, outer, gallery, offices, landing])
    parts = []
    for poly, z in plate_of('L2'):
        parts.append((poly.difference(special), z))
        parts += [(poly.intersection(gallery), GALLERY_Z), (poly.intersection(offices).difference(landing), OFFICES['z']),
                  (poly.intersection(landing), LANDING['z'])]
    polar = lambda x, y: (math.hypot(x - CX, y - CY) / PT_PER_M, math.degrees(math.atan2(-(y - CY), x - CX)) % 360)
    lerp = lambda r, r0, r1, z0, z1: z0 + (z1 - z0) * min(1, max(0, (r - r0) / (r1 - r0)))
    def inner_z(x, y):
        r, a = polar(x, y); return lerp(r, np.interp(a, A, T[:, 0]), mid, HALL_Z, BANK_MID_Z)
    def outer_z(x, y):
        r, a = polar(x, y); return lerp(r, mid, np.interp(a, A, T[:, 1]), BANK_MID_Z, BANK_OUT_Z)
    plate = unary_union([p for p, z in plate_of('L2')])
    slopes = []
    for region, zf in ((inner, inner_z), (outer, outer_z)):
        g = plate.intersection(region)
        slopes += [sloped(q, zf) for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon' and q.area > 20]
    write('L2', parts, slopes)
    data['band'] = dict(angles=[int(A[0]), int(A[-1])], hall=T[:, 0].round(2).tolist(), mid_wall=MID_WALL,
                        outer_wall=[T[:, 1].round(2).tolist(), T[:, 2].round(2).tolist()])
    # Level 3 tribune: level by angle round the race hall void's centre, between the two marks
    trib = fill_region(TRIBUNE)
    c = traced['L3']['void'].centroid
    ang = lambda x, y: math.degrees(math.atan2(-(y - c.y), x - c.x))
    a_hi, a_lo = ang(*TRIBUNE['hi'][0]), ang(*TRIBUNE['lo'][0])
    def trib_z(x, y):
        a = ang(x, y)
        # unwrap towards the span between the two marks
        while a - a_hi > 180: a -= 360
        while a - a_hi < -180: a += 360
        f = (a - a_hi) / (a_lo - a_hi)
        return TRIBUNE['hi'][1] + (TRIBUNE['lo'][1] - TRIBUNE['hi'][1]) * min(1, max(0, f))
    parts = []; slopes = []
    for poly, z in plate_of('L3'):
        parts.append((poly.difference(trib), z))
        t = poly.intersection(trib)
        slopes += [sloped(g, trib_z) for g in getattr(t, 'geoms', [t]) if g.geom_type == 'Polygon' and g.area > 20]
    write('L3', parts, slopes)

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
    details(data, env, traced)
    # Office mezzanine traced independently from its own plan, PDF p.37.
    # Level +14.22: p.37 level mark and p.56 Z2 datum.
    mezz = fill_region(dict(page=37, seed=(334, 320), minw=0.3)).intersection(env)
    assert 250 < mezz.area / PT_PER_M**2 < 450, 'Mezzanine fill leaked'
    data['mezzanine'] = dict(z=LEVELS['Z2'], source_page=37,
        parts=[dict(outer=to_m(list(mezz.exterior.coords)),
                    holes=[to_m(list(r.coords)) for r in mezz.interiors])])
    # outline radius every degree (m), for the facade pieces
    data['radius'] = [round(radius_at(env, a) / PT_PER_M, 3) for a in range(360)]
    with open(os.path.join(OUT, 'mbm-data.js'), 'w') as f:
        f.write('// generated by tools/build_data.py from the book; do not edit by hand\n')
        f.write('window.MBM = ' + json.dumps(data, separators=(',', ':')) + ';\n')
    print('spans', json.dumps(data['spans']))
    print({k: sorted({p.get('z', 'slope') for p in v['parts']}, key=str) for k, v in data['floors'].items()})

if __name__ == '__main__':
    main()
