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
from shapely.geometry import Polygon, Point, LineString, LinearRing, MultiPolygon
from shapely.strtree import STRtree
from shapely.ops import unary_union
from twist_sections import build as twist_sections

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
# Level 2, west lobe (121-184 deg): the race hall's bank (Legend 7, 'Rennen & Rekorde'), from
# the section through it, p.56 lower sheet (9.736 pt/m: its 5.50 m axis bays are 53.55 pt apart,
# and E1 +5.62 at y 659.01 pt to UKRD +10.04 at 615.98 is 4.42 m), and the plans pp.36-37:
#  - the bank is one straight slope ('STO Superlite befahrbarer Putz', 20 % at 140 deg): its top
#    +11.84 at the foot (y 598.43), +14.33 at the head (y 574.20), against the wall of the ring
#    room behind it (Z2_025 Technik, OKFFB +13.50, up to UKFD +16.99).  Renders pp.44-45 show
#    the same straight rise from the hall floor.
#  - p.36 is cut at about +12.3 and draws what lies below the cut: '+10.24' is the floor of the
#    closed hollow under the bank (y 614.03) and '+5.62' the terrace under the cantilever.  Its
#    grey ring at 27.3-28.3 m is the cut through the bank's 0.2 m slab (0.2 m at 20 % is 1.0 m;
#    both faces at +12.31 by the section).  This replaces the reading of 2026-12-12 (a trough at
#    +10.24 and a bank from +10.24 to +13.50).
#  - per degree from p.36's lines: the foot its 0.37/0.44 line at 24.6-25.1 m, the head the
#    inner of the 0.24 pair (the ring room's 0.2 m wall; p.37 draws it double) at 34.5-37.6 m.
#    The section gives both levels at 140 deg only; they are used at every degree.
#  - outward of the head the ring room's floor at +13.50 ('Regiegang +13.50', p.37) to the facade,
#    and its 0.2 m wall at the head up to +16.99 (data['l2_walls']).
BAND_A = (121, 184)
BANK_FOOT_Z, BANK_HEAD_Z = 11.84, 14.33
RING_Z = 13.50
RING_WALL_TOP = 16.99          # p.56: Z2_025 Technik, UKFD 16.99
# Level 2, south of the stair (186-292 deg): the same steep-bank curve ('Steilkurve', pp.444-447;
# p.445 draws it as one C round the hall) carried on past the stair core and round the south
# lobe, rising.  Its outline: p.37's hatched bank ('Ansicht Boeschung Rennen & Rekorde' on p.38),
# traced at the 0.36 pen.  Its levels, from the race hall section p.449 (no scale or marks on it:
# set by its two floors, the hall +11.34 at y 623.8 pt and the tribune's deck +16.20 at y 564.0,
# so 12.305 pt/m), checked twice against the book:
#  - foot y 617.9: +11.82 (p.56 has +11.84 for the west bank's foot; +11.84 kept)
#  - head y 571.2: +15.61
#  - the walkway behind the head y 582.48: +14.70 (p.38 marks 'Regiegang +14.715' at 246 deg)
# Between the west bank's head (+14.33, to 184 deg) and +15.61 the head rises with the angle to
# 246 deg (the +14.715 mark); p.37's walkway marks on the way, '+13.?05' at 207 deg and '+14.?1'
# at 229 deg (a digit under a line in each), sit 0.9 m under that head, as +13.50 and +14.715 do.
SOUTH_BANK = dict(page=37, seed=(235, 435), minw=0.36)
SOUTH_HEAD = ((184, 14.33), (246, 15.61))
# Level 2, north of the west bank (69-121 deg) and past the north core (33-62 deg): the same bank
# run on round the hall to wall D (p.461: 'the formal continuation of the steep-bank curve, with the
# curvature transforming into a vertical plane'; its blue hatching laid on p.37 covers 30-108 deg).
# Outlines: p.37's hatched bank, filled like the south bank (the 69-184 fill is the west band too,
# so only its part north of 121 deg is used).  Levels: no section cuts it; the west bank's own
# (+11.84 foot, +14.33 head, p.56 at 140 deg) are used (a reading, as the west bank's at every degree)
NORTH_BANK = dict(page=37, seed=(240.8, 177.0), minw=0.36)
NE_BANK = dict(page=37, seed=(352.2, 192.9), minw=0.36)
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

def fair_ring(ring):
    # Remove raster stair steps only. Straight edges and corners remain fixed.
    line = LineString(ring)
    count = max(12, int(line.length / 0.20))
    xy = np.array([line.interpolate(i * line.length / count).coords[0] for i in range(count)])
    smooth = ndimage.gaussian_filter1d(xy, 1.25, axis=0, mode='wrap')
    delta = np.linalg.norm(smooth - xy, axis=1)
    # At a true corner the displacement is larger: preserve it.
    smooth[delta > 0.15] = xy[delta > 0.15]
    result = Polygon(smooth).buffer(0).simplify(0.06, preserve_topology=True)
    original = Polygon(ring)
    if result.geom_type != 'Polygon' or original.hausdorff_distance(result) > 0.24:
        return original.simplify(0.12, preserve_topology=True)
    return result

def contour(mask, page=None, minw=0.2, name='', lost=None):
    """the edge of a filled region (pt); given the page and the pen width the fill was stopped by,
    put on the plan's own lines (snap_to_lines)"""
    cs = measure.find_contours(mask.astype(float), 0.5)
    c = max(cs, key=len)
    g = fair_ring([(x / S, y / S) for y, x in c])
    return snap_to_lines(g, page, minw, name, lost) if page else g

# ---- region edges on the plan's own lines ---------------------------------------------------
# A region filled on the raster (a room, a void, the mezzanine) has a stepped edge, about 0.14 m
# inside the line that stopped the fill.  The user (2026-12-15): every line as the PDF plan draws
# it, curve or polyline, so no wall or floor edge is rough.  So: every SNAP_STEP along the edge a
# short ray goes out square to it, and the edge point moves to the first drawn line it meets (of
# the pen widths that stopped the fill) within SNAP_REACH, if that line runs with the edge (within
# SNAP_ANGLE).  Where no line is met (a corner, a door the fill was closed across) the move is
# taken over from the points either side.
SNAP_STEP = 0.15    # m
SNAP_REACH = 0.35   # m out from the traced edge (0.1 m back in)
SNAP_ANGLE = 25     # deg
SNAP_TOL = 0.01     # m: points off the line by less go
SNAP_MIN = 0.3      # share of the edge that must meet a line, else the traced edge is kept
SNAP_MAXMOVE = 0.5  # m: an edge moved further than this anywhere is not taken
SNAP_LOST = 1.0     # m: a nub of the traced edge (a fill into a doorway) up to this deep may go
SNAP_NUB = 0.3      # m: a deeper nub wider than this is kept as traced
SNAP_JUMP = 0.06    # m: a line further than this from its neighbours' run is not taken
SNAP_LOG = []
_SEGS = {}

def page_segments(page, minw):
    """the stroked lines of a plan as straight pieces (pt), those of pen width minw and more, as
    barrier() draws them"""
    key = (page, minw)
    if key not in _SEGS:
        A, B = [], []
        for d in doc[page - 1].get_drawings():
            if d['type'] == 'f' or round(d.get('width') or 0, 2) < minw: continue
            for poly in flat(d):
                for a, b in zip(poly, poly[1:]):
                    if math.dist(a, b) > 1e-6: A.append(a); B.append(b)
        A, B = np.array(A, float), np.array(B, float)
        _SEGS[key] = (A, B, STRtree([LineString([a, b]) for a, b in zip(A, B)]))
    return _SEGS[key]

def snap_to_lines(poly, page, minw, name='', lost_max=None):
    ext = poly.exterior if poly.exterior.is_ccw else LinearRing(list(poly.exterior.coords)[::-1])
    A, B, tree = page_segments(page, minw)
    L = ext.length
    n = max(16, int(L / (SNAP_STEP * PT_PER_M)))
    P = np.array([ext.interpolate(i * L / n).coords[0] for i in range(n)])
    T = ndimage.uniform_filter1d(np.roll(P, -1, 0) - np.roll(P, 1, 0), 5, axis=0, mode='wrap')
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    N = np.stack([T[:, 1], -T[:, 0]], 1)            # outward: the inside of a ccw ring is on its left
    R, back = SNAP_REACH * PT_PER_M, 0.1 * PT_PER_M
    rays = [LineString([p - back * q, p + R * q]) for p, q in zip(P, N)]
    i, j = tree.query(rays, predicate='intersects')
    e = B[j] - A[j]; el = np.linalg.norm(e, axis=1)
    den = N[i, 0] * e[:, 1] - N[i, 1] * e[:, 0]
    w = A[j] - P[i]
    ok = (np.abs((e * T[i]).sum(1)) / el >= math.cos(math.radians(SNAP_ANGLE))) & (np.abs(den) > 1e-9)
    t = np.where(ok, (w[:, 0] * e[:, 1] - w[:, 1] * e[:, 0]) / np.where(ok, den, 1), np.inf)
    k = np.arange(n)
    def fill(D):                                    # the move where no line is met, from either side
        hit = np.isfinite(D); h = k[hit]
        if not hit.any(): return D, hit
        D = D.copy(); D[~hit] = np.interp(k[~hit], np.r_[h - n, h, h + n], np.r_[D[hit], D[hit], D[hit]])
        return D, hit
    D = np.full(n, np.inf)
    np.minimum.at(D, i, t)                          # first pass: the first line met going out
    # second pass: of the lines met, the one nearest the run of its neighbours' (two lines close
    # together, a glass line and its frame, are not taken by turns)
    ref = ndimage.median_filter(fill(D)[0], 9, mode='wrap')
    cost = np.abs(t - ref[i])
    keep = cost < SNAP_JUMP * PT_PER_M
    D = np.full(n, np.inf); C = np.full(n, np.inf)
    o = np.lexsort((cost, i)); i2, t2, c2, k2 = i[o], t[o], cost[o], keep[o]
    first = np.r_[True, i2[1:] != i2[:-1]] & k2
    D[i2[first]] = t2[first]
    D, hit = fill(D)
    share = hit.mean()
    if share < SNAP_MIN:
        SNAP_LOG.append((name, round(float(share), 2), 0.0, 'kept')); return poly
    Q = P + D[:, None] * N
    # where no line was met the points still carry the raster's steps: those are smoothed (the
    # points on a line stay on it)
    Q = np.where(hit[:, None], Q, ndimage.gaussian_filter1d(Q, 1.5, axis=0, mode='wrap'))
    g = Polygon(Q)
    if not g.is_valid: g = g.buffer(0)
    g = max(getattr(g, 'geoms', [g]), key=lambda q: q.area) if not g.is_empty else g
    if g.is_empty or g.geom_type != 'Polygon':
        SNAP_LOG.append((name, round(float(share), 2), 0.0, 'rejected')); return poly
    g = Polygon(g.exterior).simplify(SNAP_TOL * PT_PER_M, preserve_topology=True)
    def far(a, b):                                  # how far a's edge gets from b's (m)
        q = a.exterior.segmentize(SNAP_STEP * PT_PER_M)
        return max(b.exterior.distance(Point(c)) for c in q.coords) / PT_PER_M
    move = far(g, poly)
    if move > SNAP_MAXMOVE:
        SNAP_LOG.append((name, round(float(share), 2), round(move, 2), 'rejected')); return poly
    # a nub of the traced region the snapped edge cuts off (a fill into a doorway, between two
    # lines that meet): wider than SNAP_NUB it stays as traced; thinner ones are the raster's steps
    out = g
    if far(poly, g) > (lost_max or SNAP_LOST):
        r = SNAP_NUB / 2 * PT_PER_M
        nubs = [q for q in _polys(poly.difference(g)) if not q.buffer(-r).is_empty]
        if nubs:
            out = unary_union([g] + nubs).buffer(0.002 * PT_PER_M).buffer(-0.002 * PT_PER_M)
            out = Polygon(max(_polys(out), key=lambda q: q.area).exterior)
    SNAP_LOG.append((name, round(float(share), 2), round(move, 2), round(far(poly, out), 2), 'snapped'))
    return out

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
    polys = {k: contour(m) if k == 'footprint' else
                contour(m, cfg['page'], cfg['heavy'][k][0] if k in cfg.get('heavy', {}) else 0.2, f'{name} {k}')
             for k, m in masks.items()}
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

_LW = {}
def plan_hits(page, a, r0, r1):
    """[(r m, pen pt)] where the ray at angle a crosses the plan's stroked lines, r0 < r < r1"""
    if page not in _LW:
        segs, W = [], []
        for d in doc[page - 1].get_drawings():
            if d['type'] == 'f' or not d.get('width'): continue
            for poly in flat(d):
                for p, q in zip(poly, poly[1:]):
                    if math.dist(p, q) > 1e-6: segs.append(LineString([p, q])); W.append(round(d['width'], 2))
        _LW[page] = (segs, W, STRtree(segs))
    segs, W, tree = _LW[page]
    t = math.radians(a); c, s = math.cos(t) * PT_PER_M, -math.sin(t) * PT_PER_M
    ray = LineString([(CX + r0 * c, CY + r0 * s), (CX + r1 * c, CY + r1 * s)])
    hits = set()
    for i in tree.query(ray):
        x = ray.intersection(segs[i])
        if x.geom_type == 'Point': hits.add((round(math.hypot(x.x - CX, x.y - CY) / PT_PER_M, 3), W[i]))
    return sorted(hits)

def by_degree(A, r, tol=0.25):
    """a line's radius per degree: where it was not found, or is more than tol from the median of
    the nine degrees round it (a ray along a rib or a fin), from its neighbours.  No smoothing."""
    r = np.array(r, float); ok = ~np.isnan(r)
    med = ndimage.median_filter(np.interp(A, A[ok], r[ok]), size=9, mode='nearest')
    ok &= np.abs(np.nan_to_num(r, nan=1e9) - med) <= tol
    return np.interp(A, A[ok], r[ok]), int((~ok).sum())

def band_edges(env):
    """per degree of BAND_A (m): the bank's foot and head (p.36's lines), the outer wall's outer
    face (p.36's grey cut) and the outline"""
    G = grey_walls(36); A = np.arange(BAND_A[0], BAND_A[1] + 1); foot, head, head2, wall, R = [], [], [], [], []
    for a in A:
        h = plan_hits(36, a, 24.0, 39.0)
        f = [r for r, w in h if w in (0.37, 0.44) and 24.3 < r < 25.4]
        thin = [r for r, w in h if w == 0.24 and 33.5 < r < 38.3]
        hd = [r for r in thin if any(0.17 <= q - r <= 0.24 for q in thin)]
        hd2 = [min(q for q in thin if 0.17 <= q - r <= 0.24) for r in hd]
        R.append(radius_at(env, a) / PT_PER_M)
        out = [x for x in ray_walls(G, a) if x[0] > 33 and x[1] - x[0] < 2.6 and x[1] < R[-1] - 1]
        foot.append(f[0] if f else np.nan); head.append(hd[0] if hd else np.nan); wall.append(out[-1][1] if out else np.nan)
        head2.append(hd2[0] - hd[0] if hd else np.nan)
    (F, nf), (H, nh), (W, nw) = (by_degree(A, x) for x in (foot, head, wall))
    t = np.nanmedian(head2)                                     # the head wall's thickness (m)
    print(f'  bank: foot line at {len(A) - nf}/{len(A)} degrees, head {len(A) - nh}, outer wall {len(A) - nw}; the rest from their neighbours')
    return A, F, H, W, np.array(R), t

def ring(A, r_in, r_out):
    """polygon (pt) between two radius lists over the angles A"""
    P = lambda a, r: (CX + r * PT_PER_M * math.cos(math.radians(a)), CY - r * PT_PER_M * math.sin(math.radians(a)))
    return Polygon([P(a, r) for a, r in zip(A, r_in)] + [P(a, r) for a, r in reversed(list(zip(A, r_out)))]).buffer(0)

def fill_region(cfg):
    from plan_fill import barrier, region
    m = ndimage.binary_fill_holes(region(barrier(cfg['page'], minw=cfg['minw']), cfg['seed'], 3))
    return contour(m, cfg['page'], cfg['minw'], f"p.{cfg['page']} {cfg['seed']}", cfg.get('lost'))

def sloped(poly, zfun):
    """a sloped part: its outline (m), densified, with a level at every vertex"""
    g = poly.simplify(0.1).segmentize(1.0 * PT_PER_M)
    ring_pt = list(g.exterior.coords)[:-1]
    if g.exterior.is_ccw is False: ring_pt = ring_pt[::-1]
    return dict(outer=to_m(ring_pt), zs=[round(zfun(x, y), 3) for x, y in ring_pt])

# Level 2's edge where p.36 draws the glass line in short pieces: the user (2026-12-15) marked
# the notches the long-line rule left there and said to follow the plan's line, so within these
# angles (deg) lines of the given length (pt) and more count.  125-135 and 169-189: pieces of
# 2-4 m at the facade fins (to 189: a dent at 187.5); 287-312 (south): pieces of 0.8-6 m (0.37
# pen) 0.2 m outside the wall's outer face, as the glass line on either side
L2_SHORT_LINES = [(125, 135, 8), (169, 189, 8), (287, 312, 2)]

def floor_edge(env, page, minw=0.3, minlen=40, step=0.25, short=()):
    """a floor's edge from its own plan: on every ray from the centre, the outermost line of at
    least minw pt and minlen pt long (the glass line and the walls; facade fins, columns, room
    numbers and furniture are shorter), no further out than the outline.  No filtering: the
    edge is the drawn lines themselves (the user, 2026-12-14: the red line all round).  Within
    the 'short' angle spans (a0, a1 deg, length pt) shorter lines count too."""
    from shapely import STRtree
    segs = []
    for d in doc[page - 1].get_drawings():
        if d['type'] == 'f' or (d.get('width') or 0) < minw: continue
        for poly in flat(d):
            if len(poly) >= 2 and LineString(poly).length >= min([minlen] + [m for _, _, m in short]): segs.append(LineString(poly))
    tree, A, R = STRtree(segs), np.arange(0, 360, step), []
    for a in A:
        t = math.radians(a)
        ray = LineString([(CX, CY), (CX + 300 * math.cos(t), CY - 300 * math.sin(t))])
        re, best = radius_at(env, a), np.nan
        least = min([minlen] + [m for a0, a1, m in short if a0 <= a <= a1])
        for i in tree.query(ray):
            if segs[i].length < least: continue
            x = ray.intersection(segs[i])
            for g in getattr(x, 'geoms', [x]):
                if g.is_empty: continue
                for px, py in g.coords:
                    r = math.hypot(px - CX, py - CY)
                    if r <= re + 1 and not r <= best: best = r
        R.append(best)
    R = np.array(R); bad = np.isnan(R)
    R[bad] = np.interp(A[bad], A[~bad], R[~bad], period=360)
    return Polygon([(CX + r * math.cos(math.radians(a)), CY - r * math.sin(math.radians(a))) for a, r in zip(A, R)]).buffer(0)

OUTLINE_PAGE, OUTLINE_BAND, OUTLINE_MINLEN, OUTLINE_STEP = 40, 0.6, 20, 0.1   # page, m, pt, deg

def vector_outline(env):
    """the outline from the plan's own lines (p.40), not from the flood fill: on every ray from
    the centre (every OUTLINE_STEP deg) the outermost drawn line within OUTLINE_BAND m of the
    filled outline.  The fill's edge is a raster staircase, 300 turns of more than 10 deg all
    round; the lines give a smooth edge on the lines' middle (the user, 2026-12-15: 'ขอบอาคาร
    ให้ smooth ไม่ขรุขระ อ้างอิงจาก pdf plan').  It lies up to 0.2 m inside the fill's edge."""
    from shapely import STRtree
    segs = []
    for d in doc[OUTLINE_PAGE - 1].get_drawings():
        if d['type'] == 'f': continue
        for poly in flat(d):
            if len(poly) >= 2 and LineString(poly).length >= OUTLINE_MINLEN: segs.append(LineString(poly))
    tree, A, R = STRtree(segs), np.arange(0, 360, OUTLINE_STEP), []
    for a in A:
        t = math.radians(a)
        ray = LineString([(CX, CY), (CX + 300 * math.cos(t), CY - 300 * math.sin(t))])
        re, best = radius_at(env, a), np.nan
        for i in tree.query(ray):
            x = ray.intersection(segs[i])
            for g in getattr(x, 'geoms', [x]):
                if g.is_empty: continue
                for px, py in g.coords:
                    r = math.hypot(px - CX, py - CY)
                    if abs(r - re) <= OUTLINE_BAND * PT_PER_M and not r <= best: best = r
        R.append(best)
    R = np.array(R); bad = np.isnan(R)
    if bad.any(): R[bad] = np.interp(A[bad], A[~bad], R[~bad], period=360)
    return Polygon([(CX + r * math.cos(math.radians(a)), CY - r * math.sin(math.radians(a))) for a, r in zip(A, R)]).buffer(0).simplify(0.01 * PT_PER_M)

def smooth_region(g, close, open_):
    """a room fill with its notches (doors, furniture, partitions) closed and its spikes opened"""
    # Square returns at p.36 office and landing corners. Keep curves in the source.
    for delta in (close, -close, -open_, open_):
        g = g.buffer(delta * PT_PER_M, join_style='mitre', mitre_limit=2)
    return Polygon(max(getattr(g, 'geoms', [g]), key=lambda q: q.area).exterior)

L2_GROW = 3.0   # m: the offices reach out to the facade line (past the facade columns) within their sector

def level2_plan(env):
    """Level 2 from p.36: its edge (the facade line), the offices (+10.62) as one smooth piece
    between Fascination of Technology's ring wall, the facade and the end walls, less the cores'
    band, and the stair landing (+11.52)"""
    ray = floor_edge(env, 36, short=L2_SHORT_LINES)
    core_pt = unary_union(cores_on(36, cores()))
    off = smooth_region(fill_region(OFFICES).buffer(0.3 * PT_PER_M, join_style='mitre', mitre_limit=2), 2.0, 0.5)
    off = off.difference(core_pt.buffer(0.1 * PT_PER_M)).intersection(env)
    off = Polygon(max(getattr(off, 'geoms', [off]), key=lambda q: q.area).exterior)
    ang = [math.degrees(math.atan2(-(y - CY), x - CX)) for x, y in off.exterior.coords]
    span = wedge(min(ang), max(ang))                    # the offices' own sector (it does not cross 180)
    strip = ray.difference(ray.buffer(-L2_GROW * PT_PER_M))
    off = unary_union([off, strip.intersection(off.buffer(L2_GROW * PT_PER_M)).intersection(span)]).buffer(0.05).buffer(-0.05)
    off = Polygon(max(getattr(off, 'geoms', [off]), key=lambda q: q.area).exterior).simplify(0.01 * PT_PER_M)
    land = smooth_region(fill_region(LANDING).buffer(0.3 * PT_PER_M, join_style='mitre', mitre_limit=2), 1.0, 0.3).difference(off).simplify(0.01 * PT_PER_M)
    edge = unary_union([ray, off, land]).buffer(0.05).buffer(-0.05)
    edge = Polygon(max(getattr(edge, 'geoms', [edge]), key=lambda q: q.area).exterior)
    return dict(edge=edge, offices=off, landing=land)

def details(data, env, traced, l2):
    """Level 2 band, slot, offices, landing; Level 3 tribune.  Replaces the plain parts there."""
    def plate_of(k):
        return [(Polygon(*_pt(p)).buffer(0), p['z']) for p in data['floors'][k]['parts'] if 'zs' not in p]
    def write(k, flat_parts, slopes):
        f = data['floors'][k]; f['parts'] = []
        for poly, z in flat_parts:
            for g in (poly.geoms if hasattr(poly, 'geoms') else [poly]):
                if g.geom_type == 'Polygon' and g.area > 20:
                    f['parts'].append(dict(z=z, outer=to_m(list(g.exterior.coords)), holes=[to_m(list(i.coords)) for i in g.interiors]))
        f['parts'] += slopes
    # Level 2
    A, F, H, W, R, t = band_edges(env)
    bank = ring(A, F, H)
    # the ring room's floor runs out to the facade: p.37 draws it (hatched, 'Regiegang +13.50')
    # over p.36's slot, and the section p.56 has the Technik floor +13.50 on to the facade's
    # cantilever (2026-12-15; the slot was p.36's cut looking down to the terrace +5.62)
    room = ring(A, H, R + 2)
    slot = Polygon()
    # its wall at the head: p.36's 0.24 pair (p.37 draws it double), from the room's floor slab
    # to UKFD +16.99 (p.56, Z2_025 Technik)
    hw = ring(A, H, H + t)
    data['l2_walls'] = [dict(name='ring room wall', z0=round(RING_Z - SLAB, 2), z1=RING_WALL_TOP, outer=to_m(list(hw.exterior.coords)), holes=[])]
    # grown by the drawn line (0.3 m): the marks sit on the room edge
    offices, landing = l2['offices'], l2['landing']        # smooth, from level2_plan
    # south of the stair: the bank's outline from p.37, in one-degree strips; a point's level by
    # how far it lies from the foot (the edge by the hall, +11.84) and from the head (the arc)
    sb = fill_region(SOUTH_BANK).difference(unary_union([bank, room, offices, landing]))
    sb = max(_polys(sb), key=lambda q: q.area)
    nb = fill_region(NORTH_BANK).intersection(wedge(60, BAND_A[0])).difference(unary_union([bank, room, offices, landing]))
    nb = max(_polys(nb), key=lambda q: q.area)
    neb = fill_region(NE_BANK).difference(unary_union([bank, room, offices, landing, nb]))
    neb = max(_polys(neb), key=lambda q: q.area)
    special = unary_union([bank, room, slot, offices, landing, sb, nb, neb])
    parts = []
    for poly, z in plate_of('L2'):
        parts.append((poly.difference(special), z))
        parts += [(poly.intersection(room), RING_Z), (poly.intersection(offices).difference(landing), OFFICES['z']),
                  (poly.intersection(landing), LANDING['z'])]
    def bank_z(x, y):
        r = math.hypot(x - CX, y - CY) / PT_PER_M; a = math.degrees(math.atan2(-(y - CY), x - CX)) % 360
        f0, h0 = np.interp(a, A, F), np.interp(a, A, H)
        return BANK_FOOT_Z + (BANK_HEAD_Z - BANK_FOOT_Z) * min(1, max(0, (r - f0) / (h0 - f0)))
    # one strip a degree, its corners on the foot and the head: a straight rise between them
    plate = unary_union([p for p, z in plate_of('L2')]).difference(unary_union([offices, landing]))
    P = lambda a, r: (CX + r * PT_PER_M * math.cos(math.radians(a)), CY - r * PT_PER_M * math.sin(math.radians(a)))
    slopes = []
    for i in range(len(A) - 1):
        q = Polygon([P(A[i], F[i]), P(A[i], H[i]), P(A[i + 1], H[i + 1]), P(A[i + 1], F[i + 1])])
        g = plate.intersection(q)
        for p in getattr(g, 'geoms', [g]):
            if p.geom_type != 'Polygon' or p.area < 2: continue
            pts = list(p.exterior.coords)[:-1]
            if not p.exterior.is_ccw: pts = pts[::-1]
            slopes.append(dict(outer=to_m(pts), zs=[round(bank_z(x, y), 3) for x, y in pts]))
    from scipy.spatial import cKDTree
    def bank_strips(sb, zhead, label):
        """one-degree strips of a bank outline (pt); a point's level by how far it lies from the
        foot edge (+11.84) and from the head edge (zhead(angle))"""
        bd = np.array(sb.exterior.segmentize(0.25 * PT_PER_M).coords[:-1])
        b_a = np.degrees(np.arctan2(-(bd[:, 1] - CY), bd[:, 0] - CX)) % 360
        # an edge point is on the foot where the bank's outside, square to its edge, faces the
        # building's centre (the hall), on the head where it faces away (the walkway, the facade);
        # an edge across the slope (the ends; the notch by 'Abgang von Mythos 7 und Tribuene') is
        # neither, and takes its levels from the two
        tg = np.roll(bd, -1, 0) - np.roll(bd, 1, 0); tg /= np.linalg.norm(tg, axis=1)[:, None]
        nm = np.stack([-tg[:, 1], tg[:, 0]], 1)
        nm = np.array([v if not sb.contains(Point(*(q + v * 0.3 * PT_PER_M))) else -v for q, v in zip(bd, nm)])
        rad = (bd - (CX, CY)) / np.linalg.norm(bd - (CX, CY), axis=1)[:, None]
        facing = (nm * rad).sum(1)
        is_foot, is_head = facing < -0.6, facing > 0.6
        tf, th = cKDTree(bd[is_foot]), cKDTree(bd[is_head])
        head_a = b_a[is_head]
        def z(x, y):
            df, _ = tf.query((x, y)); dh, j = th.query((x, y))
            return BANK_FOOT_Z + (zhead(head_a[j]) - BANK_FOOT_Z) * df / max(df + dh, 1e-9)
        s_a = np.degrees(np.arctan2(-(np.array(sb.exterior.coords)[:, 1] - CY), np.array(sb.exterior.coords)[:, 0] - CX)) % 360
        a0, a1 = int(math.floor(s_a.min())), int(math.ceil(s_a.max()))
        sbp = plate.intersection(sb); out = []
        for a in range(a0, a1):
            q = Polygon([(CX, CY), P(a, 80), P(a + 1, 80)])
            g = sbp.intersection(q)
            for p in getattr(g, 'geoms', [g]):
                if p.geom_type != 'Polygon' or p.area < 0.05 * PT_PER_M ** 2: continue
                p = p.simplify(0.02 * PT_PER_M)      # its corners only: a straight rise from foot to head
                pts = list(p.exterior.coords)[:-1]
                if not p.exterior.is_ccw: pts = pts[::-1]
                out.append(dict(outer=to_m(pts), zs=[round(z(x, y), 3) for x, y in pts]))
        print(f'  {label}: {a0}-{a1} deg, {sb.area / PT_PER_M ** 2:.0f} m2, foot {int(is_foot.sum())} / head {int(is_head.sum())} of {len(bd)} edge points, {len(out)} strips')
        return out, a0, a1
    zhead = lambda a: float(np.interp(a, [SOUTH_HEAD[0][0], SOUTH_HEAD[1][0]], [SOUTH_HEAD[0][1], SOUTH_HEAD[1][1]]))
    south, a0, a1 = bank_strips(sb, zhead, 'south bank')
    north, _, _ = bank_strips(nb, lambda a: BANK_HEAD_Z, 'north bank')
    ne, _, _ = bank_strips(neb, lambda a: BANK_HEAD_Z, 'bank past the north core')
    slopes += north + ne
    slopes += south
    # Closed exterior of the bank, pp.48,56,449. UKRD +10.04 is
    # measured at the west section and extended as a simplified soffit.
    for p in slopes: p['base'] = 10.04
    write('L2', parts, slopes)
    data['band'] = dict(south=dict(angles=[a0, a1], head=[list(h) for h in SOUTH_HEAD], foot=BANK_FOOT_Z, source='outline p.37, levels p.449'), north=dict(foot=BANK_FOOT_Z, head=BANK_HEAD_Z, source='outline p.37 (p.461), levels as the west bank (reading)'),angles=[int(A[0]), int(A[-1])], foot=F.round(2).tolist(), head=H.round(2).tolist(),
                        outer_wall=W.round(2).tolist(), levels=dict(foot=BANK_FOOT_Z, head=BANK_HEAD_Z, ring=RING_Z))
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

# ---- Level 1 from its own plan (p.35) -----------------------------------------
SLAB = 0.7                    # as the pages: floor slab thickness
L1_PAGE = 35
SEAT_C = (351.3, 372.5)       # p.35: centre of the seating rows (arcs fitted, 0.01 pt)
SEAT_ROW0, SEAT_PITCH = 218.90, 2.485   # p.35: first row at r 218.90 pt, rows every 2.485 pt (0.58 m)
SEAT_MARK = 9                 # p.35: the +2.72 mark (205.1, 181.9 pt; r 240.2) is on the 9th row up; ±0.00 (221.5, 198.9; r 216.8) in front of the first
ESC_U, ESC_N = (-0.648, 0.762), (0.762, 0.648)   # escalator axis (130.4 deg on the page) and across it
ESC_S, ESC_T = (148.5, 214.0), (303.5, 317.7)    # its ends (p.35 top, p.34 foot) and sides, pt along / across
ESC_STEPS = 28                # 5.62 m in steps of 0.20 m
HALL5 = ((254.0, 432.45), 48.9)   # p.35: round hall 5, centre and mid-radius of its double wall line (48.4 / 49.4 pt)
def _hall5_arc(p0, p1, n=24):
    (cx, cy), r = HALL5
    a0, a1 = (math.atan2(y - cy, x - cx) for x, y in (p0, p1))
    if a1 - a0 > math.pi: a1 -= 2 * math.pi                 # the short way round
    elif a1 - a0 < -math.pi: a1 += 2 * math.pi
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cy + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
L1_WALLS = {                  # walls marked on the model (Level 1), on p.35's lines (pt)
    # glass line of the entrance hall round the revolving doors, then out to the facade (snapped)
    'entrance glass': [(131, 172), (134, 186), (137, 201), (126, 222), (115, 240), (106, 260), (100, 275), (97, 281), (78, 284)],
    # the wedge of rooms west of hall 5: its outer wall and its end wall (snapped)
    'wedge west': [(152, 333), (152, 345), (153, 360), (155, 382), (158.6, 405), (166, 425), (180.7, 443.6)],
    'wedge south': [(180.7, 443.6), (199, 454), (217.9, 464.3)],     # along the middle of its grey wall
    # hall 5: its round wall (fitted circle), the line of its folding doors (0.26 pt line, as drawn)
    # and the wall from there to the facade (0.64 pt)
    'hall 5 west': _hall5_arc((217.9, 464.3), (233.1, 388.8)),
    'hall 5 north': [(233.1, 388.8), (236.2, 387.7), (244.3, 385.3), (252.7, 384.3), (261.0, 384.8), (269.2, 386.7),
                     (276.9, 390.1), (284.0, 394.7), (306.6, 413.0)],
    'hall 5 to facade': [(306.6, 413.0), (325.4, 428.2), (333, 434)],
    # from the east and south cores down to hall 5 (0.26 / 0.64 pt lines)
    'east core to hall 5': [(306.0, 348), (306.4, 353.5), (307.4, 362.0), (308.0, 370.6), (308.5, 379.2), (308.6, 389.4),
                            (308.2, 395.1), (307.6, 403.7), (307.0, 410.1), (306.6, 413.0)],
    'south core to hall 5': [(232.9, 372.0), (232.9, 386.3), (233.1, 388.8)],
}
L1_SNAP = {'wedge west'}      # read by eye: snapped to the nearest line
L1_ON_EDGE = {'entrance glass'}   # Level 1's edge runs along this glass line: the wall follows the edge
WALL_T = 0.25                 # m

def l1_outline(env, minw=0.34, step=0.25):
    """Level 1's floor edge: on every ray from the centre, the outermost line of p.35 at or above
    minw pt (dashed lines of the floors above are lighter and left out; so are the columns and
    the room numbers: small closed shapes), no further out than the outline."""
    from shapely import STRtree
    segs = []
    for d in doc[L1_PAGE - 1].get_drawings():
        if d['type'] == 'f' or round(d.get('width') or 0, 2) < minw: continue
        for poly in flat(d):
            if len(poly) < 2: continue
            xs, ys = [p[0] for p in poly], [p[1] for p in poly]
            if math.dist(poly[0], poly[-1]) < 0.1 and max(max(xs) - min(xs), max(ys) - min(ys)) < 12: continue
            segs.append(LineString(poly))
    tree, A, R = STRtree(segs), np.arange(0, 360, step), []
    for a in A:
        t = math.radians(a)
        ray = LineString([(CX, CY), (CX + 300 * math.cos(t), CY - 300 * math.sin(t))])
        re, best = radius_at(env, a), np.nan
        for i in tree.query(ray):
            x = ray.intersection(segs[i])
            for g in getattr(x, 'geoms', [x]):
                if g.is_empty: continue
                for px, py in g.coords:
                    r = math.hypot(px - CX, py - CY)
                    if r <= re + 1 and not r <= best: best = r
        R.append(best)
    R = np.array(R); bad = np.isnan(R)
    R[bad] = np.interp(A[bad], A[~bad], R[~bad], period=360)
    R = ndimage.median_filter(R, size=5, mode='wrap')         # a ray through a door to the line behind
    return Polygon([(CX + r * math.cos(math.radians(a)), CY - r * math.sin(math.radians(a))) for a, r in zip(A, R)]).buffer(0).simplify(0.05)

def l1_escalator():
    P = lambda s, t: (s * ESC_U[0] + t * ESC_N[0], s * ESC_U[1] + t * ESC_N[1])
    s0, s1 = ESC_S; t0, t1 = ESC_T
    return P, Polygon([P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1)])

def l1_voids():
    """the two voids of p.35 the model shows: by the escalator (fills either side of it, with it)
    and over the seating (fill on lines >= 0.39 pt: the rows are 0.34 pt)"""
    bar = barrier(L1_PAGE, minw=0.34)
    side = [contour(ndimage.binary_fill_holes(region(bar, seed, 2)), L1_PAGE, 0.34, f'L1 side {seed}') for seed in ((103, 320), (130, 372))]
    _, esc = l1_escalator()
    stair = unary_union(side)
    stair = unary_union(side + [esc.intersection(stair.convex_hull)]).buffer(1).buffer(-1)
    seats = contour(ndimage.binary_fill_holes(region(barrier(L1_PAGE, minw=0.39), (215, 205), 3)), L1_PAGE, 0.39, 'L1 seats')
    seats = seats.buffer(1.5).buffer(-1.5)     # the ±0.00 mark's leader line cuts a notch into the fill
    for g, lo, hi in ((stair, 100, 170), (seats, 150, 260)):
        assert lo < g.area / PT_PER_M ** 2 < hi, 'Level 1 void fill leaked'
    return stair, seats

def l1_seats(seats):
    """the rows: rings round SEAT_C cut by the void; ±0.00 in front, a riser of 2.72/SEAT_MARK m a row,
    up to Level 1 (+5.62) and no higher"""
    rise, out, i = 2.72 / SEAT_MARK, [], 0
    while True:
        r0 = SEAT_ROW0 + i * SEAT_PITCH
        ring_ = Point(SEAT_C).buffer(r0 + SEAT_PITCH, 256).difference(Point(SEAT_C).buffer(r0, 256))
        if i > 40: break
        top = Point(SEAT_C).buffer(400, 256).difference(Point(SEAT_C).buffer(r0, 256)) if (i + 1) * rise >= LEVELS['E1'] else ring_
        g = seats.intersection(top)
        z = round(min((i + 1) * rise, LEVELS['E1']), 3)
        for q in getattr(g, 'geoms', [g]):
            if q.geom_type == 'Polygon' and q.area > 0.05 * PT_PER_M ** 2:
                out.append(dict(z=z, outer=to_m(list(q.exterior.coords))))
        if (i + 1) * rise >= LEVELS['E1']: break
        i += 1
    return out

def l1_escalator_steps():
    P, _ = l1_escalator()
    s0, s1 = ESC_S; t0, t1 = ESC_T; ds = (s1 - s0) / ESC_STEPS
    out = []
    for i in range(ESC_STEPS):                 # from the foot (s1, ±0.00) up to the top (s0, +5.62)
        a, b = s1 - i * ds, s1 - (i + 1) * ds
        out.append(dict(z=round((i + 1) * LEVELS['E1'] / ESC_STEPS, 3), outer=to_m([P(a, t0), P(b, t0), P(b, t1), P(a, t1)])))
    return out

def l1_walls(data, edge):
    """the marked walls, snapped to the nearest line of p.35 (>= 0.34 pt, within 1.5 pt); from the
    Level 1 floor up to the underside of whatever Level 2 floor is over each point"""
    from shapely import STRtree
    from shapely.ops import nearest_points
    lines = []
    for d in doc[L1_PAGE - 1].get_drawings():
        if d['type'] == 'f' or round(d.get('width') or 0, 2) < 0.34: continue
        for p in flat(d):
            if len(p) < 2: continue
            xs, ys = [q[0] for q in p], [q[1] for q in p]
            if max(max(xs) - min(xs), max(ys) - min(ys)) < 14: continue     # doors, revolving doors, columns
            lines.append(LineString(p))
    tree = STRtree(lines)
    over = []
    for p in data['floors']['L2']['parts']:
        g = Polygon(p['outer'], p.get('holes', [])).buffer(0)
        over.append((g, p))
    def top(x, n):
        best = None
        for g, p in over:
            if g.contains(Point(x, n)):
                if 'zs' in p:
                    i = int(np.argmin([(x - a) ** 2 + (n - b) ** 2 for a, b in p['outer']])); z = p['zs'][i]
                else: z = p['z']
                best = z if best is None else min(best, z)
        return round((best if best is not None else LEVELS['E2']) - SLAB, 3)
    out = []
    for name, route in L1_WALLS.items():
        pts = list(LineString(route).segmentize(0.5).coords)
        if name in L1_ON_EDGE:                  # the stretch of the edge between the route's ends, the short way
            from shapely.ops import substring
            ring = edge.exterior
            d0, d1 = sorted(ring.project(Point(q)) for q in (route[0], route[-1]))
            piece = substring(ring, d0, d1)
            if piece.length > ring.length / 2:
                piece = LineString(list(substring(ring, d1, ring.length).coords) + list(substring(ring, 0, d0).coords)[1:])
            pts = list(piece.coords)
        if name in L1_SNAP:
            for j, q in enumerate(pts):
                P = Point(q); near = [lines[i] for i in tree.query(P.buffer(1.5))]
                if near:
                    l = min(near, key=P.distance)
                    if l.distance(P) < 1.5: pts[j] = nearest_points(l, P)[0].coords[0]
        line = LineString(pts).simplify(0.1).intersection(edge.buffer(0.3))   # no further out than the floor's edge
        line = max(getattr(line, 'geoms', [line]), key=lambda g: g.length)
        m = to_m(list(line.coords))
        out.append(dict(name=name, pts=m, top=[top(x, n) for x, n in m]))
    return out

def lift_pulpits(page, cores_pt):
    """the glass lifts ('Preshow Aufzugskanzel'), a U on each core's atrium side (pt): the round
    end is one drawn block, the same 143-point curve on pp.35-43; its legs run straight back,
    square to the round end's chord, to the core's outline (and 0.3 m into it)"""
    out = []
    for d in doc[page - 1].get_drawings():
        w = d.get('width') or 0
        if d['type'] == 'f' or not (140 <= len(d['items']) <= 146) or not (0.35 < w < 0.41): continue
        if not 4 < max(d['rect'].width, d['rect'].height) < 10: continue
        P = np.array([q for poly in flat(d) for q in poly]); a, b = P[0], P[-1]; m = (a + b) / 2
        core = min(cores_pt, key=lambda c: c.distance(Point(*m)))
        ch = (b - a) / np.linalg.norm(b - a); ax = np.array([-ch[1], ch[0]])
        if np.dot(np.array(core.centroid.coords[0]) - m, ax) < 0: ax = -ax
        ends = []
        for p0 in (b, a):
            x = LineString([p0, p0 + ax * 30]).intersection(core)
            t = min(np.dot(np.array(c) - p0, ax) for g in getattr(x, 'geoms', [x]) for c in g.coords) if not x.is_empty else 2.0
            ends.append(tuple(p0 + ax * (t + 0.3 * PT_PER_M)))
        out.append(Polygon([tuple(q) for q in P] + ends).buffer(0))
    return out

LIP_W, LIP_ZONE = 0.8, 1.0    # m: floor thinner than LIP_W within LIP_ZONE of a lift's U is taken away
NOTCH_R = 2.0                 # m: and the notch the U's base leaves in the floor edge is filled, as by a disc this big

def trim_lips(g, U):
    """the floor fill runs round the drawn round end of each lift, so cutting the U leaves a thin
    floor lip round it, out into the atrium.  The atrium's floor edges are smooth past the lifts,
    the lifts outside them (the user, 2026-12-15: 'ของจริงเรียบ smooth'; photo looking up the
    atrium, M. Schnell, ArchDaily 72802): what is thinner than LIP_W near the U goes, and the
    shallow notch its base leaves in the edge is filled, so the edge runs on past the lift (pt)"""
    if U.is_empty or not g.intersects(U.buffer(LIP_ZONE * PT_PER_M)): return g
    r, R, near = LIP_W / 2 * PT_PER_M, NOTCH_R * PT_PER_M, U.buffer(LIP_ZONE * PT_PER_M)
    thin = g.difference(g.buffer(-r).buffer(r)).intersection(near)
    g = g.difference(thin).buffer(0)
    closed = g.buffer(R).buffer(-R)
    fill = []
    for u in getattr(U, 'geoms', [U]):
        n = closed.difference(g).intersection(u.buffer(r))
        if n.area < 0.5 * u.area: fill.append(n)        # a notch at the edge; a U ringed by floor (the top of a lift) stays open
    return unary_union([g] + fill).buffer(0)

def cut_lifts(data):
    """the lifts are not modelled (the user, 2026-12-14): their U, its legs run back to the core, is
    cut out of every floor, Level 2 to 8 and 2L; Level 1's floor is whole there (the user,
    2026-12-15: 'ตัดรูป U ทั้งรูป', the slab's U faces showing).  Every level's U is kept in
    data['lifts'] (m), so that the plan lines round the lifts can be left out (plan_lines.py)"""
    cut = {}
    data['lifts'] = {}
    for k, cfg in PLANS.items():
        cores_pt = cores_on(cfg['page'], data['cores'])
        U = lift_pulpits(cfg['page'], cores_pt)
        data['lifts'][k] = [to_m(list(u.exterior.coords)) for u in U]
        cut[k] = unary_union(U) if k != 'L1' else Polygon()
        if cut[k].is_empty: continue
        parts = []
        for p in data['floors'][k]['parts']:
            g0 = Polygon(*_pt(dict(p, holes=p.get('holes', [])))).buffer(0)
            if not g0.intersects(cut[k]): parts.append(p); continue
            g = trim_lips(g0.difference(cut[k]), cut[k])
            for q in getattr(g, 'geoms', [g]):
                if q.geom_type != 'Polygon' or q.area <= 20: continue
                n = dict(p, outer=to_m(list(q.exterior.coords)), holes=[to_m(list(i.coords)) for i in q.interiors])
                if 'zs' in p:                       # a sloped piece: heights at the new corners from the old ones
                    from scipy.interpolate import LinearNDInterpolator
                    P0, Z0 = np.array(p['outer']), np.array(p['zs']); P1 = np.array(n['outer'])
                    z = LinearNDInterpolator(P0, Z0)(P1[:, 0], P1[:, 1]); bad = np.isnan(z)
                    if bad.any(): z[bad] = Z0[((P1[bad, None, :] - P0[None]) ** 2).sum(2).argmin(1)]
                    n['zs'] = [round(float(v), 3) for v in z]
                parts.append(n)
        data['floors'][k]['parts'] = parts
    return cut

_WALL_MASS = {}
def wall_mass(page, t=0.2):
    """the thick walls with a grey middle (pt): in the PDF their grey is drawn as thin grey (0.7)
    and black hatch strips; the strips are merged and a mass kept where it is thicker than t m"""
    if page not in _WALL_MASS:
        P = []
        for d in doc[page - 1].get_drawings():
            f = d.get('fill')
            if d['type'] != 'f' or not f: continue
            if not (max(f) < 0.05 or all(abs(v - 0.7) < 0.03 for v in f[:3])): continue
            for poly in flat(d):
                if len(poly) >= 3:
                    g = Polygon(poly).buffer(0)
                    if not g.is_empty: P.append(g.buffer(0.01 * PT_PER_M))
        U = unary_union(P)
        _WALL_MASS[page] = [q for q in getattr(U, 'geoms', [U]) if q.geom_type == 'Polygon'
                            and q.area > 0.3 * PT_PER_M ** 2 and not q.buffer(-t / 2 * PT_PER_M).is_empty]
    return _WALL_MASS[page]

def _polys(g): return [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon' and not q.is_empty]

def core_outline(W, rect, join=1.0, reach=0.8, door=3.0, share=0.3):
    """one core on one plan (pt), solid, its edge the outer face of its thick grey walls (W from
    wall_mass) as drawn (the user, 2026-12-14: 'ผนัง core คือผนังหนาที่ตรงกลางเป็นสีเทา').
    The walls: those reaching 0.6 m inside the core's rectangle, and any within `join` m of them,
    up to `reach` m outside the rectangle.  The rooms they enclose are core; an opening up to
    `door` m wide is closed by a straight line from wall end to wall end; an outer corner of the
    walls (a jog) stays as drawn.  The lift pulpit is not part of it."""
    seed, zone = rect.buffer(-0.6 * PT_PER_M), rect.buffer(reach * PT_PER_M)
    cand = [g for g in W if g.intersects(zone)]
    body = [g for g in cand if g.intersects(seed)]
    if not body: return None
    rest = [g for g in cand if not g.intersects(seed)]
    U = unary_union(body)
    while True:
        near = [g for g in rest if g.distance(U) < join * PT_PER_M]
        if not near: break
        U = unary_union([U] + near); rest = [g for g in rest if g not in near]
    U = U.intersection(zone)
    r = door / 2 * PT_PER_M
    E = Polygon(max(_polys(U.buffer(r, 32).buffer(-r, 32)), key=lambda q: q.area).exterior)
    fil = [q for q in _polys(E.difference(U)) if q.area > 0.005 * PT_PER_M ** 2 and
           q.exterior.intersection(E.exterior.buffer(0.02 * PT_PER_M)).length / q.exterior.length >= share]
    C = E.difference(unary_union(fil).buffer(0.002 * PT_PER_M)) if fil else E
    C = Polygon(max(_polys(C), key=lambda q: q.area).exterior).segmentize(0.1 * PT_PER_M)
    pts = list(C.exterior.coords)[:-1]; on = [U.distance(Point(q)) < 0.03 * PT_PER_M for q in pts]
    if any(on):                          # off the walls = a bridged opening: straight, wall end to wall end
        k = on.index(True); pts, on = pts[k:] + pts[:k], on[k:] + on[:k]
        g = Polygon([q for q, o in zip(pts, on) if o]).buffer(0)
        if not g.is_empty: C = Polygon(max(_polys(g), key=lambda q: q.area).exterior)
    return C.simplify(0.02 * PT_PER_M)

# the user's own picks (pick_lines.py page): for a core on a plan, the thick grey wall pieces
# to use, each named by a point inside it (pt), less any 'drop' areas (pt) the user left out of
# them.  Without a pick, core_outline finds them.
PICKS = json.load(open(os.path.join(HERE, 'picks.json'))) if os.path.exists(os.path.join(HERE, 'picks.json')) else []
# outlines the user drew over the study pictures (svg_outline.py), in metres
OUTLINES = json.load(open(os.path.join(HERE, 'outlines.json'))) if os.path.exists(os.path.join(HERE, 'outlines.json')) else {}

CORE_PAGE = 35   # the user (2026-12-15): every level's cores are Level 1's (p.35, with the user's picks)

def core_on(page, name, rect_m):
    """one core (pt): from the user's picked walls if there is a pick, else as core_outline.  The
    core is read on p.35 whatever plan asks (CORE_PAGE): the same core on every level."""
    page = CORE_PAGE
    rect = Polygon([(x * PT_PER_M + CX, -n * PT_PER_M + CY) for x, n in rect_m])
    W = wall_mass(page)
    for p in PICKS:
        if p['page'] == page and p['core'] == name:
            pts = [Point(*q) for q in p['walls']]
            chosen = [g for g in W if any(g.buffer(0.02 * PT_PER_M).contains(q) for q in pts)]
            assert len(chosen) == len({id(g) for g in chosen}) and len(chosen) >= 1, ('pick not found', p['job'])
            if p.get('drop'):                              # parts of a picked piece the user left out
                cut = unary_union([Polygon(d) for d in p['drop']])
                chosen = [q for g in chosen for q in _polys(g.difference(cut)) if q.area > 0.05 * PT_PER_M ** 2]
            return hollow(core_outline(chosen, rect, join=1000), W)   # only the picked walls, all of them
    return hollow(core_outline(W, rect), W)

CORE_CELL_MIN = 2.0   # m²: a room inside the core (lift shaft, stair, duct) is left open
CORE_SKIN = 0.2       # m: kept across a door in the core's outer wall
def hollow(C, W):
    """the core as its walls: the rooms inside its outline between the plan's drawn walls are cut
    out, a door in the outer wall closed by a CORE_SKIN strip (the axonometrics pp.54-55 show the
    cores as open tubes with walls inside)"""
    if C is None: return None
    U = unary_union([g for g in W if g.intersects(C)]).buffer(0.01 * PT_PER_M)
    skin = C.exterior.buffer(CORE_SKIN * PT_PER_M)
    cells = [q for q in _polys(C.difference(U).difference(skin)) if q.area > CORE_CELL_MIN * PT_PER_M ** 2]
    if not cells: return C
    g = C.difference(unary_union(cells).buffer(0))
    return max(_polys(g), key=lambda q: q.area)

def cores_on(page, rects):
    return [c for c in (core_on(page, k, r) for k, r in rects.items()) if c is not None]

def core_levels(rects):
    """p.35 exterior control points in model metres. Ignore door returns and partitions.
    The axial ends are straight. Sample each circular side to <= 12 mm sagitta."""
    sides = {
        'B': [((-16.833,-12.773),(-9.59,-15.15),(-1.766,-16.294)),
              ((-1.773,-10.827),(-9.963,-9.581),(-15.691,-7.891))],
        'TL': [((-8.648,7.194),(-3.578,13.552),(.853,17.788)),
               ((-2.812,21.208),(-8.546,16.054),(-13.222,10.118))],
        'R': [((10.398,4.147),(13.72,-4.638),(15.233,-11.347)),
              ((20.284,-10.545),(18.286,-1.305),(15.128,6.877))]}
    def arc(points):
        p=np.array(points);q=p[1:]-p[0]
        c=p[0]+np.linalg.solve(2*q,(q*q).sum(axis=1))
        r=np.linalg.norm(p[0]-c)
        a,b=np.unwrap(np.arctan2(*(p-c).T[::-1]))[[0,-1]]
        n=math.ceil(abs(a-b)/(2*math.acos(1-.012/r)))
        angles=np.linspace(a,b,n+1)
        return (c+r*np.c_[np.cos(angles),np.sin(angles)]).round(3).tolist()
    assert set(sides)==set(rects)
    return [dict(core=k,page=35,z0=LEVELS['E0'],z1=ROOF_TOP,holes=[],
                 outer=arc(v[0])+arc(v[1])) for k,v in sides.items()]

# ---- the two stairs in the round void (hall 4 on p.35, 'Luftraum Faszination Technik') ----
# A: ±0.00 to Level 1 +5.62, landings +1.80 and +3.60 (marks p.34); flights read on p.35
# B: Level 1 +5.62 to Level 2 +11.34, landings +6.86, +7.94, +9.02, +10.10 (marks p.36)
# each: axis start/end (pt), width over the strings (m), flights (from, to along the axis in
# pt, level at 'from', level at 'to', nosing lines), landings (from, to, level)
DRUM_STAIRS = {
    'A': dict(a=(339.15, 214.75), b=(354.5, 276.25), w=2.45, pages=(34, 35),
              flights=[(10.21, 23.21, 0.00, 1.80, 11), (30.65, 43.65, 1.80, 3.60, 11), (51.08, 64.08, 3.60, 5.62, 11)],
              landings=[(23.21, 30.65, 1.80), (43.65, 51.08, 3.60), (64.08, 67.5, 5.62)]),
    'B': dict(a=(304.6, 219.4), b=(395.0, 251.5), w=2.36, pages=(35, 36),
              flights=[(87.81, 77.13, 5.62, 6.86, 8), (67.44, 58.28, 6.86, 7.94, 7), (48.59, 39.43, 7.94, 9.02, 7),
                       (29.75, 20.59, 9.02, 10.10, 7), (12.52, 3.36, 10.10, 11.34, 7)],
              landings=[(-0.5, 3.36, 11.34), (12.52, 20.59, 10.10), (29.75, 39.43, 9.02), (48.59, 58.28, 7.94),
                        (67.44, 77.13, 6.86), (87.81, 95.9, 5.62)]),
}
TREAD_WAIST = 0.25     # m under each tread
LANDING_T = 0.3        # m

def drum_stairs():
    out = {}
    for k, st in DRUM_STAIRS.items():
        a, b = np.array(st['a']), np.array(st['b'])
        u = (b - a) / np.linalg.norm(b - a); n = np.array([-u[1], u[0]]); hw = st['w'] / 2 * PT_PER_M
        quad = lambda s0, s1: to_m([tuple(a + u * s0 + n * hw), tuple(a + u * s1 + n * hw), tuple(a + u * s1 - n * hw), tuple(a + u * s0 - n * hw)])
        blocks = []
        for s0, s1, z0, z1, m in st['flights']:
            ds, dz = (s1 - s0) / m, (z1 - z0) / m
            for i in range(m):
                blocks.append(dict(outer=quad(s0 + i * ds, s0 + (i + 1) * ds), z=round(z0 + (i + 1) * dz, 3), t=round(abs(dz) + TREAD_WAIST, 3)))
        for s0, s1, z in st['landings']:
            blocks.append(dict(outer=quad(s0, s1), z=z, t=LANDING_T))
        out[k] = dict(pages=st['pages'], blocks=blocks)
    return out

L1_EDGE_TOL = 0.02   # m

def level1(data, env):
    edge = l1_outline(env)
    # the covered entrance outside the glass line (room 1 on p.35, its floor +5.62 on p.36) is
    # floor too, out to the outline of the floors above; the thin strip between the two
    # outlines elsewhere is not (opened away, 2.5 m)
    porch = env.difference(edge).buffer(-2.5 * PT_PER_M).buffer(2.5 * PT_PER_M).intersection(env)
    porch = unary_union([g for g in getattr(porch, 'geoms', [porch]) if g.geom_type == 'Polygon' and g.area > 30 * PT_PER_M ** 2])
    glass = edge
    edge = unary_union([edge, porch]).buffer(0.2).buffer(-0.2)
    # the union and the buffers leave pairs of points 1 mm apart all along the edge (rounded
    # joins, and where the two outlines cross): a kink at every pair, stripes on the slab's
    # edge.  Points off the line by less than L1_EDGE_TOL go; true corners stay.
    edge = edge.simplify(L1_EDGE_TOL * PT_PER_M, preserve_topology=True)
    stair, seats = l1_voids()
    holes = [stair, seats] + ([Point(*DRUM['L1']['c']).buffer(DRUM['L1']['r'], 64)] if 'L1' in DRUM else [])
    plate = edge.difference(unary_union(holes))
    geoms = list(plate.geoms) if hasattr(plate, 'geoms') else [plate]
    data['floors']['L1']['parts'] = [dict(z=LEVELS['E1'], outer=to_m(list(g.exterior.coords)), holes=[to_m(list(i.coords)) for i in g.interiors])
                                     for g in geoms if g.geom_type == 'Polygon' and g.area > 20]
    data['l1'] = dict(source_page=L1_PAGE, edge=to_m(list(edge.exterior.coords)),
                      voids=dict(stair=to_m(list(stair.exterior.coords)), seats=to_m(list(seats.exterior.coords))),
                      seats=l1_seats(seats), escalator=l1_escalator_steps(), wall_t=WALL_T)
    data['l1']['walls'] = l1_walls(data, glass)
    print('L1 porch %.0f m2,' % (porch.area / PT_PER_M ** 2), 'drum' if 'L1' in DRUM else 'no drum')
    print('L1 edge %.0f m2, stair void %.0f m2, seat void %.0f m2, %d rows, %d walls' % (
        edge.area / PT_PER_M ** 2, stair.area / PT_PER_M ** 2, seats.area / PT_PER_M ** 2,
        len({p['z'] for p in data['l1']['seats']}), len(data['l1']['walls'])))

def main():
    traced = {k: trace(k, c) for k, c in PLANS.items()}
    # the central opening (atrium) is the same on every level: p.36's (the user, 2026-12-15; the
    # plans differ by 0.1-0.4 m)
    for k in traced:
        if 'atrium' in traced[k]: traced[k]['atrium'] = traced['L2']['atrium']
    env = vector_outline(traced['L5']['footprint'])   # the outline is the same on every plan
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
    from struct_walls import add_shafts            # p.81's three yellow shafts (2026-12-15)
    add_shafts(data, grey_walls, PLANS, LEVELS, ROOF_TOP, CX, CY, PT_PER_M, to_m)
    data['twist_section'] = twist_sections()
    # Legend floors: the Legend room on plan k is the 'void above legend' on plan k+1
    # (its upper half) plus the facade band in front of it, inside its closed-wall span;
    # it is raised to LEGEND_Z.  Within the span the slab stops BEND_IN m short of the
    # outline: the strip is open to the floor below (p.36 shows +5.62 through it at 270 deg).
    # The sloped edge and closed wall read there from p.56 are not drawn on the plans page.
    rim = env.difference(env.buffer(-BEND_IN * PT_PER_M))
    up = {'L2': 'L3', 'L3': 'L4', 'L4': 'L5', 'L5': 'L6', 'L6': 'L7', 'L7': 'L8'}
    l2 = level2_plan(env)
    for k, f in data['floors'].items():
        z0 = LEVELS[PLANS[k]['z']]
        plate = unary_union([Polygon(*_pt(p)) for p in f['parts']])
        if k == 'L2': plate = plate.intersection(l2['edge'])    # Level 2 stops at its own facade line (p.36)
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
            # L3 p.38 has a continuous floor up to the ramp. Only the actual ramp footprint replaces it.
            # Level 2 runs out to its own edge (the user, 2026-12-14): no open strip there
            pieces.append((leg if k in ('L2','L3') else leg.difference(rim.intersection(sector)), LEGEND_Z[k]))
            plate = plate.difference(leg)
        pieces.append((plate, z0))
        f['parts'] = []
        for poly, z in pieces:
            geoms = list(poly.geoms) if hasattr(poly, 'geoms') else [poly]
            f['parts'] += [dict(z=z, outer=to_m(list(g.exterior.coords)), holes=[to_m(list(i.coords)) for i in g.interiors])
                           for g in geoms if g.geom_type == 'Polygon' and g.area > 20]
    data['legend_z'] = LEGEND_Z
    # Level 2 is shown flat at +11.34 (the user, 2026-12-14); the levels inside it (trough,
    # bank, offices, landing, the slot to Level 1) are kept apart as Level 2L
    l2_flat = unary_union([Polygon(*_pt(p)).buffer(0) for p in data['floors']['L2']['parts']])
    details(data, env, traced, l2)
    # Office mezzanine traced independently from its own plan, PDF p.37.
    # Level +14.22: p.37 level mark and p.56 Z2 datum.
    # (its fill's nubs into the furniture, up to 1.5 m, may go on its own lines: smooth_region below closes them)
    mezz = fill_region(dict(page=37, seed=(334, 320), minw=0.3, lost=1.5)).intersection(env)
    assert 250 < mezz.area / PT_PER_M**2 < 450, 'Mezzanine fill leaked'
    # smooth edge along its walls: the room fill's notches closed, less the cores, inside Level 2's edge
    cores37 = unary_union(cores_on(37, data['cores']))
    mezz = smooth_region(mezz, 1.5, 0.5).difference(cores37.buffer(0.1 * PT_PER_M)).intersection(l2['edge'])
    mezz = Polygon(max(getattr(mezz, 'geoms', [mezz]), key=lambda q: q.area).exterior)
    # out to Level 2's glass line (p.36; p.37's outermost lines are the slanted facade fins),
    # past the facade columns, within its own sector
    e37 = l2['edge']
    ang = [math.degrees(math.atan2(-(y - CY), x - CX)) for x, y in mezz.exterior.coords]
    strip = e37.difference(e37.buffer(-L2_GROW * PT_PER_M))
    mezz = unary_union([mezz, strip.intersection(mezz.buffer(L2_GROW * PT_PER_M)).intersection(wedge(min(ang), max(ang)))])
    mezz = mezz.buffer(0.05).buffer(-0.05).difference(cores37.buffer(0.1 * PT_PER_M))
    mezz = Polygon(max(getattr(mezz, 'geoms', [mezz]), key=lambda q: q.area).exterior).simplify(0.01 * PT_PER_M)
    data['mezzanine'] = dict(z=LEVELS['Z2'], source_page=37,
        parts=[dict(outer=to_m(list(mezz.exterior.coords)),
                    holes=[to_m(list(r.coords)) for r in mezz.interiors])])
    # the user's own outline wins (outlines.json, drawn over p.37 2026-12-15: the office strip
    # between wall D and the glass line, whole, no hole at the +10.62 void)
    if 'mezzanine' in OUTLINES:
        data['mezzanine'] = dict(z=LEVELS['Z2'], source_page=37, user=OUTLINES['mezzanine']['source'],
                                 parts=[dict(outer=OUTLINES['mezzanine']['outer'], holes=[])])
    # Level 1 from p.35: its own edge, the voids, seating, escalator and the marked walls (after
    # the Level 2 floors, which give the walls' tops); every core on every plan
    level1(data, env)
    data['core_levels'] = core_levels(data['cores'])
    data['drum_stairs'] = drum_stairs()
    lifts = cut_lifts(data)
    l2_flat = trim_lips(l2_flat.difference(lifts['L2']), lifts['L2'])
    data['l2l'] = dict(source_page=36, parts=data['floors']['L2']['parts'])
    data['floors']['L2']['parts'] = [dict(z=LEVELS['E2'], outer=to_m(list(g.exterior.coords)), holes=[to_m(list(i.coords)) for i in g.interiors])
                                     for g in getattr(l2_flat, 'geoms', [l2_flat]) if g.geom_type == 'Polygon' and g.area > 20]
    # outline radius every degree (m), for the facade pieces
    data['radius'] = [round(radius_at(env, a) / PT_PER_M, 3) for a in range(360)]
    from lower_revision import patch
    patch(data)
    # Level 2's race hall, round of 2026-12-15: wall D (p.461), after the Level 3 floors it runs up to
    from race_hall import add_wall_d, add_stairs
    add_wall_d(data)
    add_stairs(data)
    from legend_ramp import add_legend_ramp
    add_legend_ramp(data)
    # slivers (a flat part no 0.6 m wide anywhere, under 2 m²): what the hand-drawn cells and the
    # cuts leave between them, not floors on the plans
    gone = []
    for key, f in [('l2l', data['l2l']), ('mezzanine', data['mezzanine'])] + list(data['floors'].items()):
        keep = []
        for p in f['parts']:
            g = Polygon(p['outer'], p.get('holes') or []).buffer(0)
            if key != 'L3' and 'zs' not in p and g.area < 2 and g.buffer(-0.3).is_empty: gone.append((key, p.get('z'), round(g.area, 2)))
            elif g.area < 1e-4: gone.append((key, 'slope', 0.0))
            else: keep.append(p)
        f['parts'] = keep
    print('slivers removed', gone)
    # p.38 Legend 6 is continuous. The strips between its floor and the ramp
    # are portions of the floor, even if individually narrower than 60 cm.
    l3 = data['floors']['L3']
    for z in [17.28,18.36]:
        matching = [p for p in l3['parts'] if p.get('z') == z]
        merged = unary_union([Polygon(p['outer'],p.get('holes') or []).buffer(0) for p in matching])
        l3['parts'] = [p for p in l3['parts'] if p.get('z') != z]
        for g in _polys(merged):
            l3['parts'].append(dict(z=z,outer=list(g.exterior.coords), holes=[list(h.coords) for h in g.interiors]))
    from fair_edges import fair_all
    fair_all(data)
    with open(os.path.join(OUT, 'mbm-data.js'), 'w') as f:
        f.write('// generated by tools/build_data.py from the book; do not edit by hand\n')
        f.write('window.MBM = ' + json.dumps(data, separators=(',', ':')) + ';\n')
    print('snap', SNAP_LOG)
    print('spans', json.dumps(data['spans']))
    print({k: sorted({p.get('z', 'slope') for p in v['parts']}, key=str) for k, v in data['floors'].items()})

if __name__ == '__main__':
    main()
