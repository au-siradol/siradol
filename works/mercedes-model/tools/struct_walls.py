"""The three small shafts between the cores and the facade, round 2026-12-15.

Data.  p.81's upper picture draws three yellow upright boxes, at the ends of the Twists, the full
height of its model; its lower plan draws them as three small walled boxes out between the cores
and the facade (p.56 names one 'satellite G').  On the plans pp.35-43 each is a ring of grey cut
walls in the same place on every storey:
  north  67 deg, 28.7 m from the centre, about 4.5 x 4.8 m
  west  187 deg, 28.6 m,                 about 5.6 x 4.8 m
  south 307 deg, 28.7 m,                 about 3.9 x 5.0 m
On some plans other walls touch them (facade posts, a stair); so each shaft's footprint is taken
from the plans where it stands alone, and on every plan only the grey walls inside that footprint
(grown 0.4 m) are kept, storey by storey, from the storey's floor to the next one (or the roof),
as the cores' cut walls are.  Below Level 1 (p.34, ground) they are carried down from Level 1's
walls (a reading: the ground plan's walls there are not read).
"""
import math
from shapely.geometry import Point, box
from shapely.ops import unary_union

SHAFTS = {'north': (67, 29.2), 'west': (186, 28.8), 'south': (306, 28.5)}   # p.39, read by eye; refined below
NEAR, ALONE, GROW, MIN_AREA = 4.5, 6.5, 0.4, 0.05      # m


def add_shafts(data, grey_walls, plans, levels, roof_top, cx, cy, ptm, to_m):
    def pt(x, y): return Point(cx + x * ptm, cy - y * ptm)
    walls = {cfg['page']: grey_walls(cfg['page']) for cfg in plans.values()}
    out, report = [], {}
    for name, (a, r) in SHAFTS.items():
        p = pt(r * math.cos(math.radians(a)), r * math.sin(math.radians(a)))
        alone = []
        for pg, G in walls.items():
            u = unary_union([g for g in G if g.distance(p) < NEAR * ptm])
            if u.is_empty: continue
            b = u.bounds
            if max(b[2] - b[0], b[3] - b[1]) < ALONE * ptm: alone.append(u)
        if len(alone) < 2:
            report[name] = 'not found alone on two plans: not built'; continue
        foot = box(*unary_union(alone).bounds).buffer(GROW * ptm, join_style='mitre')
        spread = max(Point(u.centroid).distance(Point(alone[0].centroid)) for u in alone) / ptm
        n = 0
        for k, cfg in plans.items():
            z0 = levels[cfg['z']]
            z1 = levels.get('E' + str(int(k[1:]) + 1), roof_top)
            if k == 'L1': z0 = levels['E0']        # carried down to the ground (a reading)
            cut = unary_union(walls[cfg['page']]).intersection(foot)
            for g in getattr(cut, 'geoms', [cut]):
                if g.geom_type == 'Polygon' and g.area > MIN_AREA * ptm * ptm:
                    g = g.simplify(0.01 * ptm)
                    out.append(dict(name='shaft ' + name, z0=z0, z1=z1, source_page=cfg['page'],
                                    outer=to_m(list(g.exterior.coords)), holes=[to_m(list(h.coords)) for h in g.interiors]))
                    n += 1
        c = foot.centroid; x, y = (c.x - cx) / ptm, -(c.y - cy) / ptm
        report[name] = dict(at_deg=round(math.degrees(math.atan2(y, x)) % 360, 1), r=round(math.hypot(x, y), 2),
                            size_m=[round((foot.bounds[2] - foot.bounds[0]) / ptm - 2 * GROW, 2), round((foot.bounds[3] - foot.bounds[1]) / ptm - 2 * GROW, 2)],
                            plans_alone=len(alone), spread_m=round(spread, 2), pieces=n)
    data['shafts'] = out
    print('  shafts:', report)
    return report
