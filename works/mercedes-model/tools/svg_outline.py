"""An outline the user drew over one of the study pictures, into metres, for tools/outlines.json.

The user (2026-12-15) drew the office mezzanine's edge in red over study5_mezz_lines.png (exported
from Illustrator as study5_mezz_lines.svg).  That picture's right half is PDF p.37 cropped to
(300,160)-(445,470) pt, rendered at 4.4 px/pt, then scaled to 1100 px high and set 873 px from the
left; this undoes that.  Curves are sampled every 0.1 m, then thinned to 3 cm (the user: few
points, smooth, proportions right).

Run:  python svg_outline.py <file.svg> <name> [note]     adds/replaces <name> in outlines.json
"""
import json, os, re, sys, datetime
from shapely.geometry import Polygon

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_data import CX, CY, PT_PER_M as K

HERE = os.path.dirname(os.path.abspath(__file__))
PIC = dict(x0=873, clip=(300, 160), f=4.4 * 1100 / 1364)     # study5_mezz_lines.png, right half


def path_points(d, step=0.4):
    """points of an SVG path (absolute M, relative l h v c s, Z), cubic curves sampled"""
    tok = re.findall(r'[MmLlHhVvCcSsZz]|-?\d*\.?\d+(?:e-?\d+)?', d)
    pts, cur, cmd, i, last_c2 = [], (0.0, 0.0), None, 0, None

    def num():
        nonlocal i
        i += 1
        return float(tok[i - 1])
    while i < len(tok):
        if tok[i].isalpha():
            cmd = tok[i]; i += 1
            if cmd in 'Zz': continue
        x, y = cur
        if cmd in 'Mm':
            a, b = num(), num(); cur = (a, b) if cmd == 'M' else (x + a, y + b); pts.append(cur)
            cmd = 'L' if cmd == 'M' else 'l'; last_c2 = None
        elif cmd in 'Ll':
            a, b = num(), num(); cur = (a, b) if cmd == 'L' else (x + a, y + b); pts.append(cur); last_c2 = None
        elif cmd in 'Hh':
            a = num(); cur = (a, y) if cmd == 'H' else (x + a, y); pts.append(cur); last_c2 = None
        elif cmd in 'Vv':
            a = num(); cur = (x, a) if cmd == 'V' else (x, y + a); pts.append(cur); last_c2 = None
        elif cmd in 'CcSs':
            if cmd in 'Cc':
                v = [num() for _ in range(6)]
                if cmd == 'c': v = [v[0] + x, v[1] + y, v[2] + x, v[3] + y, v[4] + x, v[5] + y]
                c1, c2, p = (v[0], v[1]), (v[2], v[3]), (v[4], v[5])
            else:
                v = [num() for _ in range(4)]
                if cmd == 's': v = [v[0] + x, v[1] + y, v[2] + x, v[3] + y]
                c1 = (2 * x - last_c2[0], 2 * y - last_c2[1]) if last_c2 else (x, y)
                c2, p = (v[0], v[1]), (v[2], v[3])
            n = max(4, int((abs(p[0] - x) + abs(p[1] - y)) / step))
            for k in range(1, n + 1):
                t = k / n; u = 1 - t
                pts.append((u**3 * x + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t**3 * p[0],
                            u**3 * y + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t**3 * p[1]))
            cur, last_c2 = p, c2
    return pts


def to_metres(px, py, pic=PIC):
    x = pic['clip'][0] + (px - pic['x0']) / pic['f']
    y = pic['clip'][1] + py / pic['f']
    return ((x - CX) / K, -(y - CY) / K)


def main(svg, name, note=''):
    src = open(svg).read()
    d = re.findall(r'<path[^>]*\sd="([^"]+)"', src)
    assert len(d) == 1, ('one drawn path expected', len(d))
    ring = Polygon([to_metres(*q) for q in path_points(d[0])]).buffer(0)
    ring = ring.simplify(0.03)
    path = os.path.join(HERE, 'outlines.json')
    out = json.load(open(path)) if os.path.exists(path) else {}
    out[name] = dict(source=os.path.basename(svg), drawn_over='PDF p.37 (300,160)-(445,470) pt', note=note,
                     date=datetime.date.today().isoformat(), area_m2=round(ring.area, 1),
                     outer=[[round(x, 3), round(y, 3)] for x, y in ring.exterior.coords])
    json.dump(out, open(path, 'w'), indent=1, ensure_ascii=False)
    print(name, len(ring.exterior.coords), 'points', round(ring.area, 1), 'm2')


if __name__ == '__main__':
    main(*sys.argv[1:])
