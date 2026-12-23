"""Leaning supports behind the glass ("Facade supports", PDF p. 81), E2-E7.

facade_supports.json holds what the plans on PDF pp. 36 and 38-42 draw for each
support: the edge it stands on and its outline where the plan cuts it. The cut is
2.5 m above the floor: that height puts the feet of the V pairs on the sloping
strip below them on two plans in a row, and the blade in section 56 has the
depth there that the plans show. Each support is the hull of its foot, the cut
outline and an equal edge at the top, where its axis meets the model above.
Beside the ramp two supports lean together and join; the plan of the storey above
draws the joint and its arm back to the edge of the ramp ("nodes").
"""
import json
from pathlib import Path

import manifold3d as md
import numpy as np

from facade_soffits import top_of
from floor_voids import as_mesh, solid

FLOORS = {2: 11.34, 3: 17.28, 4: 21.96, 5: 26.64, 6: 31.32, 7: 36.0}
PIECE = 94                              # E2 is piece 96
CUT, SINK = 2.5, .04
NODES = [{'name': f'E{k} | facade supports', 'extras': {'piece': PIECE+k, 'level': k, 'role': 'support'}} for k in FLOORS]


def build(pieces):
    data = json.loads(Path(__file__).with_suffix('.json').read_text())
    skip = (12, 76, 89, 90, 91, 92)       # the offices' slab (12) stops short of the E2 supports, which pass it
    v = np.vstack([v[f].reshape(-1, 3) for k, (v, f) in pieces.items() if k not in skip])
    tri = np.c_[v[:, 0], -v[:, 2], v[:, 1]].reshape(-1, 3, 3)
    out, log, table = {}, [], []
    for level, floor in FLOORS.items():
        parts, joints = [], []
        for row in data['nodes'].get(str(level), []):
            cut, arm = np.array(row['cut']), np.array(row['arm'])
            c, a = (cut.max(0)+cut.min(0))/2, arm.mean(0)
            inward = (a-c)/np.linalg.norm(a-c)
            # The arm ends on a line 1-2 m outside the ramp; what is between them is not
            # legible, so the arm runs on until it reaches the ramp's edge.
            for reach in np.arange(.1, 5, .1):
                z = ground(tri, a+reach*inward, floor+7.5)-.06
                if z > floor+3:
                    break
            else:
                raise SystemExit(f'no ramp behind the joint {c} on E{level}')
            reach += .15
            log.append(('joint', level, round(z-floor, 2), round(reach, 1)))
            joints.append((c, cut, z))
            end = np.vstack([cut, arm+reach*inward])
            parts.append(md.Manifold.hull_points(np.vstack([np.c_[end, np.full(len(end), h)] for h in (z-.45, z)])))
        for row in data[str(level)]:
            foot, cut = np.array(row['foot']), np.array(row['cut'])
            f, c = foot.mean(0), (cut.max(0)+cut.min(0))/2
            z = ground(tri, f, floor+1.6)
            lean = (c-f)/(floor+CUT-z)
            up = np.r_[lean, 1]
            top = ceiling(tri, np.r_[c, floor+CUT]+up*.3, up)
            joint = min(joints, key=lambda j: np.hypot(*(j[0]-c)), default=None)
            if joint and np.hypot(*(joint[0]-c)) > 1.8:
                joint = None
            if joint:
                top = joint[2]
            elif top > floor+8:
                top = last                      # the last one stands beside the wall's slanted end
            last = top
            if not (.8 < floor+CUT-z < 10) or not (floor+3 < top < floor+11):
                log.append((level, f.round(1).tolist(), round(z, 2), round(top, 2)))
                continue
            table.append((level, round(float(np.degrees(np.arctan2(*f[::-1])) - (level-3)*120) % 360), round(z-floor, 1), round(top-floor, 1)))
            edge = foot[1]-foot[0]
            side = np.array([-edge[1], edge[0]])/np.linalg.norm(edge)*.09
            def rim(q, h, size):
                return [np.r_[q+s*edge/2*size+w*side, h] for s in (-1, 1) for w in (-1, 1)]
            head = ([np.r_[p, top-.2] for p in joint[1]] if joint else
                    rim(f+lean*(top+SINK-z), top+SINK, 1))
            pts = rim(f, z-SINK, 1)+head+[np.r_[p, floor+CUT] for p in cut]
            parts.append(md.Manifold.hull_points(np.array(pts)))
        out[PIECE+level] = as_mesh(md.Manifold.batch_boolean(parts, md.OpType.Add), .01)
        print('E%d supports' % level, len(parts))
    print('joints and supports not placed', log)
    for k in FLOORS:
        print(k, *[r[1:] for r in table if r[0] == k])
    return out


def hits(tri, p, d):
    a, b, c = tri.transpose(1, 0, 2)
    e, g = b-a, c-a
    h = np.cross(np.broadcast_to(d, g.shape), g)
    det = (e*h).sum(1)
    with np.errstate(divide='ignore', invalid='ignore'):
        s = p-a
        u = (s*h).sum(1)/det
        q = np.cross(s, e)
        w = (q @ d)/det
        t = (g*q).sum(1)/det
    return t[(abs(det) > 1e-9) & (u >= 0) & (w >= 0) & (u+w <= 1) & (t > 0)]


def ground(tri, f, high):
    t = hits(tri, np.r_[f, high], np.array([0, 0, -1.]))
    return high-t.min() if len(t) else -99


def ceiling(tri, p, d):
    t = hits(tri, p, d)
    return p[2]+t.min() if len(t) else 99
