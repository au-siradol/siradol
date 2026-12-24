/* A chapel built by the rules of Bruder Klaus: a tent of straight trunks, a many-sided tower around it, and the hollow the trunks leave.
   A shape is { path, half, open, eye, H, sides, frame }: the way in (Bezier, from the door), half the room's width, the size and shift of the
   opening, the height, and the corners of the tower. Without a frame the tower wraps itself around the tent with so many sides.
   The first two corners stand on either side of the door, on the line of its wall; all others are free, inward corners too. Metres, y up; plans are [x, z].
   The hollow is a ruled surface: every trunk is a straight line from the plan on the ground to the ridge or the opening above. */
(function (root, make) { if (typeof module === 'object') module.exports = make(); else root.ChapelGeometry = make(); })(this, () => {
'use strict';
const LIFT = 0.5, SPLIT = 0.55, DOOR_H = 2.7, DOOR_W = 0.62, THICK = 0.3, COVER = 0.85, SHORT = 4.5, LONG = 14, TIMBER = 13, JAMB = 1, CORNERS = 12;   // no trunk is longer than TIMBER
const TRUNK = 0.1720;                          // mean trunk, so that the shape after Zumthor needs his 112
const SKEW = [0, 0.13, -0.10, 0.08, -0.08, 0.10, -0.05];   // the walls are never quite regular

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const random = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const bezier = (P, t) => { const q = 1 - t, w = [q * q * q, 3 * q * q * t, 3 * q * t * t, t * t * t]; return [0, 1].map(d => P.reduce((s, p, i) => s + p[d] * w[i], 0)); };
const inside = (p, poly) => { let c = false; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; }); return c; };
// where segment ab meets segment cd, as a share of ab
const meet = (a, b, c, d) => {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], m = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(m) < 1e-12) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / m, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / m;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
};

// half width of the plan along the way in: door, narrow passage, then the room
function width(u, half) {
  if (u > 0.77) return half * Math.sqrt(Math.max(0, 1 - ((u - 0.77) / 0.23) ** 2));
  return mix(mix(0.62, 0.52, smooth(0, 0.2, u)), half, smooth(0.36, 0.77, u));
}
const ridge = (u, H) => u >= SPLIT ? H : 2.7 + 0.9 * u / 0.36 + (H - 2.7 - 0.9 * SPLIT / 0.36) * Math.pow(smooth(0.3, SPLIT, u), 1.5);

function build(o, sub = 6) {
  const { path, half, open, H } = o, eye = o.eye || [0, 0];
  // the path by equal lengths
  const raw = []; let len = 0;
  for (let i = 0; i <= 400; i++) { const p = bezier(path, i / 400); if (i) len += Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]); raw.push([...p, len]); }
  const at = u => { const L = u * len; let a = 0, b = 400; while (b - a > 1) { const m = (a + b) >> 1; raw[m][2] < L ? a = m : b = m; } const p = raw[a], q = raw[b], t = clamp((L - p[2]) / (q[2] - p[2] || 1)); return [mix(p[0], q[0], t), mix(p[1], q[1], t)]; };
  const door = path[0], dl = Math.hypot(path[1][0] - door[0], path[1][1] - door[1]) || 1, D = [(door[0] - path[1][0]) / dl, (door[1] - path[1][1]) / dl], E = [D[1], -D[0]];   // out of the door, and along its wall
  const side = u => { if (u < 1e-6) return E; const a = at(Math.max(0, u - 0.004)), b = at(Math.min(1, u + 0.004)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  const room = at(0.77), shrink = p => [room[0] + eye[0] + open * (p[0] - room[0]), room[1] + eye[1] + open * (p[1] - room[1])];
  const tip = shrink(at(SPLIT));
  const base = (u, s) => { const c = at(u), n = side(u), w = width(u, half) * s; return [c[0] + n[0] * w, c[1] + n[1] * w]; };
  const top = (u, s) => {
    const c = at(u);
    if (u <= SPLIT) { const m = smooth(0.24, SPLIT, u); return [mix(c[0], tip[0], m), mix(c[1], tip[1], m)]; }
    const q = shrink(c), n = side(u), w = open * width(u, half) * smooth(SPLIT, 0.72, u) * s; return [q[0] + n[0] * w, q[1] + n[1] * w];
  };
  // as many trunks as it takes to line the hollow without gaps, counted at the foot or at the head, whichever is wider apart
  const rnd = random(7), fine = 1000, us = [], run = [0]; let last = null;
  for (let i = 0; i <= fine; i++) {
    const u = 1 - (1 - i / fine) ** 2, h = ridge(u, H), now = [1, -1].map(s => ({ b: base(u, s), t: top(u, s), h })); us.push(u);
    if (i) run.push(run[i - 1] + now.reduce((sum, c, k) => {
      const p = last[k], d = [c.t[0] - c.b[0], c.h, c.t[1] - c.b[1]], l = Math.hypot(...d), e = [c.t[0] - p.t[0], c.h - p.h, c.t[1] - p.t[1]], a = (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / l;
      return sum + Math.max(Math.hypot(c.b[0] - p.b[0], c.b[1] - p.b[1]), Math.sqrt(Math.max(0, e[0] ** 2 + e[1] ** 2 + e[2] ** 2 - a * a)));
    }, 0) / 2); last = now;
  }
  const n = Math.max(20, Math.round(run[fine] / TRUNK)), share = Array.from({ length: n }, () => 0.8 + 0.4 * rnd()), sum = share.reduce((a, b) => a + b);
  const uAt = L => { let a = 0, b = fine; while (b - a > 1) { const m = (a + b) >> 1; run[m] < L ? a = m : b = m; } return mix(us[a], us[b], clamp((L - run[a]) / (run[b] - run[a] || 1))); };
  const strips = [], thick = []; let from = 0;
  share.forEach((w, k) => {
    const L = w / sum * run[fine], cols = Array.from({ length: sub + 1 }, (_, j) => k === n - 1 && j === sub ? 1 : k === 0 && j === 0 ? 0 : uAt(from + L * j / sub));
    from += L; strips.push(cols); thick.push(L / 2);
  });
  // around the hollow: in along one side, back along the other
  const trunk = (cols, s, r) => {
    const m = cols[sub / 2 | 0], P = cols.map(u => ({ u, b: base(u, s), t: top(u, s), h: ridge(u, H) }));
    const a = P[0], z = P[sub], w0 = Math.hypot(a.b[0] - z.b[0], a.b[1] - z.b[1]), w1 = Math.hypot(a.t[0] - z.t[0], a.t[1] - z.t[1]);
    // going round the hollow, the concrete is always on the same hand
    const l = w0 || 1, out = [-(z.b[1] - a.b[1]) / l, (z.b[0] - a.b[0]) / l];
    return { cols: P, out, w0, w1, pass: a.u < SPLIT, id: rnd(), foot: base(m, s), head: top(m, s), h: ridge(m, H), r };
  };
  const trunks = [...strips.map((c, i) => trunk(c, 1, thick[i])), ...strips.map((c, i) => trunk([...c].reverse(), -1, thick[i])).reverse()];
  // a point on the concrete, bulging outwards where the trunk was
  const point = (t, j, v) => {
    const c = t.cols[j], q = 2 * j / sub - 1, w = mix(t.w0, t.w1, v), d = 0.42 * w * Math.sqrt(Math.max(0, 1 - q * q)) * (t.pass ? 1 - v ** 4 : 1);
    return [mix(c.b[0], c.t[0], v) + t.out[0] * d, v * c.h, mix(c.b[1], c.t[1], v) + t.out[1] * d];
  };
  // the edge of the hollow at one height, open at the door
  const outline = (y, few) => { const o = []; for (const t of trunks) t.cols.forEach((c, j) => { if (few && j % (sub / 2)) return; if (c.h >= y - 1e-9) { const p = point(t, j, Math.min(1, y / c.h)); o.push([p[0], p[2]]); } }); return o.filter((p, i) => !i || Math.hypot(p[0] - o[i - 1][0], p[1] - o[i - 1][1]) > 1e-7); };
  const g = { ...o, eye, sub, len, trunks, point, outline, room, at, tip, side, base, door, D, E, layers: Math.round(H / LIFT), doorL: base(0, -1), doorR: base(0, 1) };
  g.longest = Math.max(...trunks.map(t => (t.pass ? 1 : 1.045) * Math.hypot(t.head[0] - t.foot[0], t.h, t.head[1] - t.foot[1])));
  // a few rings are enough to measure by, and they are the same at any fineness
  g.rings = [0, 1.5, H * 0.2, H * 0.3, H * 0.6, H].map(y => outline(y, true));
  g.auto = walls(g); stand(g, o.frame || g.auto);
  return g;
}

// put corners around the hollow; the wall of the door stays on the line of the door
function stand(g, frame) {
  const { door, E } = g; g.plan = frame.map((p, i) => { if (i > 1) return [p[0], p[1]]; const k = (p[0] - door[0]) * E[0] + (p[1] - door[1]) * E[1]; return [door[0] + E[0] * k, door[1] + E[1] * k]; });
  const P = g.plan, n = P.length; g.sides = n; g.centre = [0, 1].map(k => P.reduce((a, p) => a + p[k], 0) / n); g.reach = Math.max(...P.map(p => Math.hypot(p[0] - g.centre[0], p[1] - g.centre[1]))); return g;
}
const reframe = (g, frame) => stand({ ...g, frame }, frame);   // the same hollow in another tower
const near = (p, a, b) => { const x = b[0] - a[0], z = b[1] - a[1], t = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z || 1)); return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - z * t); };
// how far a point lies outside the tower; less than nothing within it
const beyond = (p, P) => { let d = 1e9; for (let i = 0; i < P.length; i++) d = Math.min(d, near(p, P[i], P[(i + 1) % P.length])); return inside(p, P) ? -d : d; };

// the tower wraps itself around the tent: each wall stands COVER away from it, and the first wall holds the door
function walls(g) {
  const pts = [...g.rings[0], ...g.rings[5]], a0 = Math.atan2(g.D[0], g.D[1]), n = g.sides, edges = [];
  for (let k = 0; k < n; k++) { const a = a0 + (2 * Math.PI * k + (SKEW[k] * 5)) / n, d = [Math.sin(a), Math.cos(a)]; edges.push([d, k ? Math.max(...pts.map(p => p[0] * d[0] + p[1] * d[1])) + COVER : g.door[0] * d[0] + g.door[1] * d[1]]); }
  return edges.map(([b, q], k) => { const [a, p] = edges[(k + n - 1) % n], m = a[0] * b[1] - a[1] * b[0]; return [(p * b[1] - q * a[1]) / m, (a[0] * q - b[0] * p) / m]; });
}

// which rule a shape breaks, or '' when it can be built
function fault(g) { if (g.sound === undefined) g.sound = hollow(g); return g.sound || tower(g); }
function hollow(g) {
  const out = p => (p[0] - g.door[0]) * g.D[0] + (p[1] - g.door[1]) * g.D[1];
  if (g.len < SHORT) return 'The way in is too short to lead from a narrow passage to a room.';
  if (g.len > LONG) return 'The way in is longer than 14 m.';
  if (g.longest > TIMBER) return `No trunk is longer than ${TIMBER} m. The more they lean, the lower the room must be.`;
  if (Math.hypot(...g.eye) > g.half * 0.95) return 'The opening must stay above the room, so that smoke can leave.';
  for (const ring of g.rings) for (const p of ring) if (out(p) > 1e-6) return 'The way in turns back through the wall of the door.';
  for (const k of [0, 2, 4]) { const o = g.rings[k].filter((_, i, a) => i % 2 === 0 || i === a.length - 1), m = o.length; for (let i = 0; i < m - 1; i++) { const a = o[i], b = o[i + 1], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]); for (let j = i + 2; j < m - 1; j++) { const c = o[j], d = o[j + 1]; if ((c[0] < x0 && d[0] < x0) || (c[0] > x1 && d[0] > x1)) continue; if (meet(a, b, c, d) !== null && !(k && i === 0 && j === m - 2)) return 'The way in turns so sharply that the trunks would cross.'; } } }
  return '';
}
function tower(g) {
  const P = g.plan, n = P.length, along = p => (p[0] - g.door[0]) * g.E[0] + (p[1] - g.door[1]) * g.E[1]; let turn = 0;
  if (along(P[0]) > -JAMB + 0.02 || along(P[1]) < JAMB - 0.02) return 'The wall must stay straight for a step on either side of the door.';
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], c = P[(i + 2) % n], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], l = Math.hypot(...u), m = Math.hypot(...v); turn += a[0] * b[1] - b[0] * a[1];
    if (l < 0.5) return 'Two corners would meet.';
    if ((u[0] * v[0] + u[1] * v[1]) / (l * m) < -0.9) return 'The corner would be too sharp to cast.';
    for (let j = i + 2; j < n; j++) if ((i || j < n - 1) && meet(a, b, P[j], P[(j + 1) % n]) !== null) return 'The outer walls would cross.';
    if (i && meet([g.door[0] + g.D[0] * 0.01, g.door[1] + g.D[1] * 0.01], [g.door[0] + g.D[0] * 1.6, g.door[1] + g.D[1] * 1.6], a, b) !== null) return 'A wall would stand in front of the door.';
  }
  if (turn > 0) return 'The outer walls would cross.';
  let least = 9;
  for (const k of [0, 1, 3, 4, 5]) for (const p of g.rings[k]) {
    const door = Math.abs(along(p)) < 0.95, at = (p[0] - g.door[0]) * g.D[0] + (p[1] - g.door[1]) * g.D[1];
    if (at < -1e-3 && !inside(p, P)) return 'The hollow would break through the outer wall.';
    for (let i = door ? 1 : 0; i < n; i++) least = Math.min(least, near(p, P[i], P[(i + 1) % n]));
  }
  g.wall = least; return least < THICK ? 'The concrete would be thinner than 30 cm. Move the outer wall away first.' : '';
}

// the best smooth path through a drawn line
function fit(points) {
  const P = [], L = [];
  for (const p of points) { const z = P[P.length - 1], d = z ? Math.hypot(p[0] - z[0], p[1] - z[1]) : 1; if (d < 0.05) continue; const l = z ? L[L.length - 1] + d : 0; if (l > 13.5) break; P.push(p); L.push(l); }
  const total = L[L.length - 1]; if (P.length < 4 || total < 0.8) return null;
  const a = P[0], z = P[P.length - 1]; let aa = 1e-3, bb = 1e-3, ab = 0; const x = [0, 0], y = [0, 0];
  P.forEach((p, i) => { const t = L[i] / total, q = 1 - t, u = 3 * q * q * t, v = 3 * q * t * t; aa += u * u; bb += v * v; ab += u * v; for (const k of [0, 1]) { const r = p[k] - q ** 3 * a[k] - t ** 3 * z[k]; x[k] += u * r; y[k] += v * r; } });
  for (const k of [0, 1]) { x[k] += 1e-3 * mix(a[k], z[k], 1 / 3); y[k] += 1e-3 * mix(a[k], z[k], 2 / 3); }
  const m = aa * bb - ab * ab; return [a, [0, 1].map(k => (x[k] * bb - y[k] * ab) / m), [0, 1].map(k => (y[k] * aa - x[k] * ab) / m), z];
}
const measure = path => { let l = 0, a = path[0]; for (let i = 1; i <= 60; i++) { const b = bezier(path, i / 60); l += Math.hypot(b[0] - a[0], b[1] - a[1]); a = b; } return l; };
const stretch = path => { const l = measure(path), k = l < SHORT + 0.1 ? (SHORT + 0.15) / Math.max(l, 0.01) : l > LONG - 0.1 ? (LONG - 0.2) / l : 1; return path.map(p => [0, 1].map(i => path[0][i] + (p[i] - path[0][i]) * k)); };
// the nearest shape that keeps every rule: first a smaller room, then a straighter way in
function settle(o, sub, quick) {
  const line = [0, 1 / 3, 2 / 3, 1].map(t => [0, 1].map(k => mix(o.path[0][k], o.path[3][k], t)));
  for (let bent = 0; bent < 1.01; bent += quick ? 0.25 : 0.1) for (let half = o.half; half > 0.95; half -= quick ? 0.5 : 0.25) {
    const s = { ...o, half, path: stretch(o.path.map((p, i) => p.map((v, k) => mix(v, line[i][k], bent)))), eye: (o.eye || [0, 0]).map(v => v * (1 - bent) * half / o.half) }; let g = build(s, 2);
    // too high for the timber: lower it by half metres
    while (g.longest > TIMBER && s.H > 6) { const lean = (g.longest / 1.045) ** 2 - s.H ** 2; s.H = Math.max(6, Math.min(s.H - 0.5, Math.floor(2 * Math.sqrt(Math.max(0, (TIMBER / 1.045) ** 2 - lean))) / 2)); g = build(s, 2); }
    if (!fault(g)) return { g: sub > 2 ? build(s, sub) : g, shape: s, bent, narrowed: half < o.half - 0.01, lowered: s.H < o.H };
  }
  return null;
}

// raising the tent. First a frame: pairs that lean on each other, spread from the room to the door. Then every gap is filled at once.
// Each trunk is lowered upright from above, touches down on its mark and leans in.
const FRAME = [0.77, 0.92, 0.64, 0.5, 0.36, 0.2, 0.04], ease = t => t * t * (3 - 2 * t);
function raising(g) {
  const T = g.trunks, n = T.length, m = n >> 1, frame = [];
  const mid = i => { const q = T[i].cols; return q[q.length >> 1].u; };
  for (const u of FRAME) { let b = -1, far = 9; for (let i = 0; i < m; i++) { const d = Math.abs(mid(i) - u); if (d < far && !frame.includes(i)) { far = d; b = i; } } frame.push(b, n - 1 - b); }
  const gap = i => Math.min(...frame.map(f => Math.abs(f - i))), rest = T.map((_, i) => i).filter(i => !frame.includes(i)).sort((a, b) => gap(a) - gap(b) || T[a].id - T[b].id), seq = [...frame, ...rest];
  const A = 0.4, D = 0.115, when = [], pace = FRAME.map((_, k) => 1.5 - 0.13 * k), all = pace.reduce((a, b) => a + b); let t = 0;
  pace.forEach((w, k) => { when[frame[2 * k]] = [t, D]; when[frame[2 * k + 1]] = [t + 0.012, D]; t += w / all * (A - 0.05); });
  rest.forEach((i, k) => { const x = (k + 0.5) / rest.length, q = (-0.35 + Math.sqrt(0.1225 + 2.6 * x)) / 1.3; when[i] = [mix(A - 0.02, 1 - D, q), D]; });
  const lean = T.map(t => { const k = t.pass ? 1 : 1.045, v = [(t.head[0] - t.foot[0]) * k, t.h * k, (t.head[1] - t.foot[1]) * k], len = Math.hypot(...v), a = Math.acos(clamp(v[1] / len)), f = Math.hypot(v[0], v[2]) || 1; return { v: v.map(x => x / len), len, a, x: v[0] / f, z: v[2] / f }; });
  // one trunk at one moment: its foot, its direction, its length and how far it is on its way
  function pose(i, now) {
    const t = T[i], l = lean[i], s = clamp((now - when[i][0]) / when[i][1]), p = [t.foot[0], 0, t.foot[1]];
    if (s >= 1) return { p, v: l.v, len: l.len, s };
    p[1] = g.H * 1.25 * (1 - clamp(s / 0.68)) ** 2; const a = l.a * clamp((s - 0.45) / 0.55) ** 2;
    return { p, v: [l.x * Math.sin(a), Math.cos(a), l.z * Math.sin(a)], len: l.len, s };
  }
  return { frame, seq, when, pose, frameEnd: A, standing: now => when.reduce((c, w) => c + (now >= w[0] + w[1] - 1e-9), 0) };
}

// one corner more in wall i, or one less; the other corners stay where they are. In the wall of the door, `hand` says on which side of it:
// there a short piece beside the door stays in line, so that everything beyond it becomes free
const beside = (g, s) => [g.door[0] + g.E[0] * s, g.door[1] + g.E[1] * s];
function spots(g) {
  const P = g.plan, o = []; if (P.length >= CORNERS) return o;
  for (let i = 1; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1.1) o.push({ i, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }); }
  if (P.length < CORNERS - 1) for (const [k, hand] of [[0, -1], [1, 1]]) { const s = ((P[k][0] - g.door[0]) * g.E[0] + (P[k][1] - g.door[1]) * g.E[1]) * hand; if (s > JAMB + 1.1) o.push({ i: 0, hand, p: beside(g, hand * (s + JAMB) / 2) }); }
  return o;
}
function addCorner(g, spot) {
  const P = g.plan, { i, hand, p } = spot;
  if (i) return { frame: [...P.slice(0, i + 1), p, ...P.slice(i + 1)], k: i + 1 };
  return hand > 0 ? { frame: [P[0], beside(g, JAMB), p, ...P.slice(1)], k: 2 } : { frame: [beside(g, -JAMB), ...P.slice(1), P[0], p], k: P.length + 1 };
}
// a corner beside the door that is pulled off the line of its wall
function release(g, k) {
  const P = g.plan, hand = k ? 1 : -1, s = ((P[k][0] - g.door[0]) * g.E[0] + (P[k][1] - g.door[1]) * g.E[1]) * hand; if (P.length >= CORNERS) return null; const free = beside(g, hand * Math.max(s, JAMB + 0.6));
  return k ? { frame: [P[0], beside(g, JAMB), free, ...P.slice(2)], k: 2 } : { frame: [beside(g, -JAMB), ...P.slice(1), free], k: P.length };
}
function dropCorner(g, k) { if (g.sides < 4) return null; const frame = g.plan.filter((_, i) => i !== k); return fault(reframe(g, frame)) ? null : frame; }

// tie holes: straight through from the outer boards to the trunks
function ties(g) {
  const o = [], P = g.plan;
  for (let y = 0.75; y < g.H; y += 1) {
    const ring = g.outline(y);
    P.forEach((a, i) => {
      const b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], k = Math.round(l / 0.85);
      for (let j = 0; j < k; j++) {
        const t = (j + 0.5) / k, p = [mix(a[0], b[0], t), mix(a[1], b[1], t)], q = [p[0] - n[0] * 20, p[1] - n[1] * 20]; let hit = null;
        for (let s = 0; s < ring.length - 1; s++) { const x = meet(p, q, ring[s], ring[s + 1]); if (x !== null && x > 0.01 && (hit === null || x < hit)) hit = x; }
        for (let e = 0; hit !== null && e < P.length; e++) if (e !== i) { const x = meet(p, q, P[e], P[(e + 1) % P.length]); if (x !== null && x < hit) hit = null; }
        if (hit !== null && hit < 0.25) o.push({ y, out: p, n, in: [mix(p[0], q[0], hit), mix(p[1], q[1], hit)] });
      }
    });
  }
  return o;
}

// the concrete: closed skin in two parts, outside (walls, top, underside) and hollow
function solid(THREE, g, rows = 20) {
  const outer = [], tri = (a, b, c, n) => {
    const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    outer.push(...a, ...(x[0] * n[0] + x[1] * n[1] + x[2] * n[2] < 0 ? [...c, ...b] : [...b, ...c]));
  };
  const flat = (ring, holes, place, n) => { const all = [...ring, ...holes.flat()]; for (const f of THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(...p)), holes.map(h => h.map(p => new THREE.Vector2(...p))))) tri(...f.map(i => place(all[i])), n); };
  const P = g.plan, n = P.length, H = g.H, s = p => (p[0] - g.door[0]) * g.E[0] + (p[1] - g.door[1]) * g.E[1], foot = g.outline(0);
  flat([P[0], ...(s(foot[0]) > 0 ? [...foot].reverse() : foot), ...P.slice(1)], [], p => [p[0], 0, p[1]], [0, -1, 0]);
  flat([[s(P[0]), 0], [-DOOR_W, 0], [0, DOOR_H], [DOOR_W, 0], [s(P[1]), 0], [s(P[1]), H], [s(P[0]), H]], [], p => [g.door[0] + g.E[0] * p[0], p[1], g.door[1] + g.E[1] * p[0]], [g.D[0], 0, g.D[1]]);
  for (let i = 1; i < n; i++) { const a = P[i], b = P[(i + 1) % n], m = [a[1] - b[1], 0, b[0] - a[0]];
    tri([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], H, b[1]], m); tri([a[0], 0, a[1]], [b[0], H, b[1]], [a[0], H, a[1]], m); }
  const eye = g.outline(H); if (Math.hypot(eye[0][0] - eye[eye.length - 1][0], eye[0][1] - eye[eye.length - 1][1]) < 1e-6) eye.pop();
  flat(P, [eye], p => [p[0], H, p[1]], [0, 1, 0]);

  const pos = [], id = [], index = [];
  for (const t of g.trunks) {
    const s = pos.length / 3, W = g.sub + 1;
    for (let k = 0; k <= rows; k++) for (let j = 0; j < W; j++) { pos.push(...g.point(t, j, k / rows)); id.push(t.id); }
    const a = g.point(t, 0, 0), b = g.point(t, g.sub, 0), up = g.point(t, 0, 0.5), u = b.map((v, i) => v - a[i]), w = up.map((v, i) => v - a[i]);
    const flip = (u[1] * w[2] - u[2] * w[1]) * t.out[0] + (u[0] * w[1] - u[1] * w[0]) * t.out[1] > 0;   // face the hollow
    for (let k = 0; k < rows; k++) for (let j = 0; j < g.sub; j++) { const q = s + k * W + j; for (const f of [[q, q + 1, q + W], [q + 1, q + W + 1, q + W]]) index.push(...(flip ? [f[0], f[2], f[1]] : f)); }
  }
  return { outer, inner: { pos, id, index } };
}
// shapes to start from
const EXAMPLES = {
  zumthor: { path: [[-1.6, 4.05], [-1.6, 1.2], [-1.3, -0.7], [2.7, -0.9]], half: 1.65, open: 0.3, eye: [0, 0], H: 12, sides: 5 },
  long: { path: [[-4.6, 3.6], [-4.6, -2.2], [-0.8, -3.6], [4.4, 0.4]], half: 1.5, open: 0.28, eye: [0, 0], H: 9, sides: 4 },
  round: { path: [[0, 4.6], [0, 2.6], [0, 0], [0, -2.6]], half: 2.3, open: 0.2, eye: [0.5, -0.6], H: 12, sides: 7 },
};
EXAMPLES.zumthor.frame = [[-4.1, 4.05], [2.7, 4.05], [4.7, -0.7], [0.9, -4.3], [-4.0, -2.6]];
return { TIMBER, LIFT, DOOR_H, DOOR_W, SHORT, LONG, EXAMPLES, build, fault, fit, settle, measure, raising, reframe, beyond, spots, addCorner, release, dropCorner, ties, solid, inside, bezier, smooth, clamp, mix, random };
});
