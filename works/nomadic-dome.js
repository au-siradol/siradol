// nomadic-dome.js — geometry and cable solver for the Nomadic Dome study.
//
// Geometry is read from the published YAP Pavilion 7 drawings (site plan 1:200,
// sections 1:100): five concentric ellipses of 24 tubes. The outer ring stands
// on the ground, the other four float. Every second ring is turned half a step,
// so each tube is held between two neighbours outside and two inside.
//
// The solver is dynamic relaxation: cables pull or go slack, tubes also push.
// Units: metres, kN. y is up.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NomadicDome = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const N = 24;                                   // tubes per ring
  const TOP = [3.65, 4.64, 5.27, 5.77, 6.06];     // written on section B-B'
  const BOTTOM = [0, 2.16, 3.23, 4.24, 5.03];     // 2.16 is written, the rest scaled off the section
  const SCALE = [6, 5, 4, 3, 2].map(v => v / 6);  // ring size against the outer ring
  const SIZES = {
    santiago:   { a: 16, b: 6,   h: 1,        label: 'Santiago 2017' },
    yamanakako: { a: 15, b: 6.5, h: 6 / 6.06, label: 'Yamanakako 2024' }
  };
  // Ground anchors for half the plan, scaled off the site plan (Santiago metres).
  // Gap k lies between mast k and mast k-1; the other half is a half-turn.
  const ANCHORS = [
    [6, 2.72, 7.62], [5, 7.50, 6.68], [4, 12.06, 5.79], [3, 17.10, 4.80], [2, 18.93, 2.77],
    [1, 18.56, 0.83], [0, 18.22, -0.81], [23, 17.86, -2.61], [20, 11.69, -10.41], [19, 3.11, -8.72]
  ];
  // The two raking masts of one entrance: head, height, foot, two tie-backs.
  const RAKERS = [
    [22, [17.44, -4.88], 3.23, [15.80, -4.42], [[18.69, -4.59], [17.70, -5.59]]],
    [21, [16.82, -8.04], 4.42, [15.14, -7.23], [[18.18, -8.11], [17.23, -8.99]]]
  ];
  // Not published: assumed so that the model has weight and stretch.
  const ASSUMED = {
    cableEA: 1500,       // kN, about a 6 mm steel wire rope
    tubeEA: 37000,       // kN, about a 60 x 3 mm aluminium tube
    tubeWeight: 0.0145,  // kN/m
    cableWeight: 0.0015, // kN/m
    pull: 2.5            // kN, target cable force when fully tightened
  };

  function build(sizeKey) {
    const size = SIZES[sizeKey];
    if (!size) throw new Error('Unknown size: ' + sizeKey);
    const nodes = [], fixed = [], members = [];
    const node = (x, y, z, held) => { nodes.push([x, y, z]); fixed.push(held ? 1 : 0); return nodes.length - 1; };
    const member = (kind, a, b, extra) => { members.push(Object.assign({ kind, a, b, cable: kind !== 'tube' && kind !== 'mast' && kind !== 'raker' }, extra)); return members.length - 1; };
    const kx = size.a / 16, kz = size.b / 6;

    const top = [], bottom = [];
    for (let r = 0; r < 5; r++) {
      top.push([]); bottom.push([]);
      for (let i = 0; i < N; i++) {
        const t = (i + (r % 2 ? 0.5 : 0)) * 2 * Math.PI / N;
        const x = size.a * SCALE[r] * Math.cos(t), z = -size.b * SCALE[r] * Math.sin(t);
        bottom[r].push(node(x, BOTTOM[r] * size.h, z, r === 0));
        top[r].push(node(x, TOP[r] * size.h, z));
        member(r ? 'tube' : 'mast', bottom[r][i], top[r][i], { ring: r, i });
      }
    }
    for (let r = 0; r < 4; r++) for (let i = 0; i < N; i++) {
      // the two tubes of ring r+1 that sit either side of tube i
      const pair = r % 2 ? [i, (i + 1) % N] : [i, (i + N - 1) % N];
      for (const j of pair) {
        member('ridge', top[r][i], top[r + 1][j], { ring: r + 1, i: j, from: i });
        member('diagonal', top[r][i], bottom[r + 1][j], { ring: r + 1, i: j, from: i });
      }
    }
    for (let r = 1; r < 5; r++) for (let i = 0; i < N; i++) member('hoop', bottom[r][i], bottom[r][(i + 1) % N], { ring: r, i });
    for (let i = 0; i < N; i++) member('hoop', top[4][i], top[4][(i + 1) % N], { ring: 4, i, upper: true });

    for (const turn of [0, 1]) {
      const s = turn ? -1 : 1, half = turn ? 12 : 0;
      const P = (p, y, held) => node(s * p[0] * kx, y, -s * p[1] * kz, held);
      const guys = (gap, n) => { for (const m of [gap, gap + N - 1]) member('guy', top[0][(m + half) % N], n, { ring: 0, i: (m + half) % N }); };
      for (const [gap, x, z] of ANCHORS) guys(gap, P([x, z], 0, true));
      for (const [gap, head, h, foot, ties] of RAKERS) {
        const n = P(head, h * size.h);
        guys(gap, n);
        member('raker', P(foot, 0, true), n, { ring: 0 });
        for (const t of ties) member('guy', n, P(t, 0, true), { ring: 0, tie: true });
      }
    }
    return { sizeKey, size, nodes, fixed, members, top, bottom };
  }

  // A set of member forces that balances the drawn shape under its own weight,
  // as close as possible to an even pull in every cable: alternate between
  // "all nodes balance" and "no cable pushes, no mast is pulled off its foot".
  function prestress(geo) {
    const { nodes, fixed, members } = geo, m = members.length;
    const eq = new Int32Array(nodes.length).fill(-1);
    let n = 0;
    nodes.forEach((_, i) => { if (!fixed[i]) { eq[i] = n; n += 3; } });
    const L = members.map(e => Math.hypot(...[0, 1, 2].map(d => nodes[e.b][d] - nodes[e.a][d])));
    const W = new Float64Array(n), col = [];
    members.forEach((e, k) => {
      const c = [], w = L[k] * (e.cable ? ASSUMED.cableWeight : ASSUMED.tubeWeight) / 2;
      for (const [p, q] of [[e.a, e.b], [e.b, e.a]]) if (eq[p] >= 0) {
        for (let d = 0; d < 3; d++) c.push([eq[p] + d, (nodes[q][d] - nodes[p][d]) / L[k]]);
        W[eq[p] + 1] -= w;
      }
      col.push(c);
    });
    const K = new Float64Array(n * n);
    for (const c of col) for (const [i, u] of c) for (const [j, v] of c) K[i * n + j] += u * v;
    for (let i = 0; i < n; i++) K[i * n + i] += 1e-6;
    for (let j = 0; j < n; j++) {                 // Cholesky, lower
      for (let i = j; i < n; i++) {
        let s = K[i * n + j];
        for (let k = 0; k < j; k++) s -= K[i * n + k] * K[j * n + k];
        K[i * n + j] = i === j ? Math.sqrt(s) : s / K[j * n + j];
      }
    }
    const T = Float64Array.from(members, e => e.cable ? ASSUMED.pull : -ASSUMED.pull);
    const r = new Float64Array(n);
    for (let it = 0; it < 400; it++) {
      r.set(W);
      col.forEach((c, k) => { for (const [i, u] of c) r[i] += u * T[k]; });
      for (let i = 0; i < n; i++) { let s = r[i]; for (let k = 0; k < i; k++) s -= K[i * n + k] * r[k]; r[i] = s / K[i * n + i]; }
      for (let i = n - 1; i >= 0; i--) { let s = r[i]; for (let k = i + 1; k < n; k++) s -= K[k * n + i] * r[k]; r[i] = s / K[i * n + i]; }
      col.forEach((c, k) => { let v = 0; for (const [i, u] of c) v += u * r[i]; T[k] -= v; });
      // cables pull at least a little; anything standing on the ground is pressed onto it
      const low = [];
      let bad = 0;
      members.forEach((e, k) => {
        if (e.kind === 'tube') return;
        const least = e.cable ? 0.02 : -0.1, short = e.cable ? least - T[k] : T[k] - least;
        if (short > 0) { bad = Math.max(bad, short); low.push([k, least]); }
      });
      if (bad < 1e-3 || it === 399) break;         // stop on a balanced state, never on a trimmed one
      for (const [k, least] of low) T[k] = least;
    }
    return { T, L };
  }

  function createModel(sizeKey) {
    const geo = build(sizeKey), { nodes, fixed, members } = geo;
    const n = nodes.length, m = members.length;
    const { T: T0, L } = prestress(geo);
    const X0 = Float64Array.from(nodes.flat()), X = X0.slice(), V = new Float64Array(3 * n);
    const R = new Float64Array(3 * n), M = new Float64Array(n), W = new Float64Array(n), P = new Float64Array(3 * n);
    const T = new Float64Array(m), L0 = new Float64Array(m), EA = new Float64Array(m), cut = new Uint8Array(m);
    const tight = new Float64Array(m), off = new Uint8Array(m), held = Uint8Array.from(fixed);
    members.forEach((e, k) => {
      EA[k] = e.cable ? ASSUMED.cableEA : ASSUMED.tubeEA;
      tight[k] = L[k] / (1 + T0[k] / EA[k]);
      const w = L[k] * (e.cable ? ASSUMED.cableWeight : ASSUMED.tubeWeight) / 2;
      W[e.a] += w; W[e.b] += w;
    });
    let KEprev = 0, iter = 0, tension = 1;

    function forces() {
      R.set(P);
      for (let i = 0; i < n; i++) {
        R[3 * i + 1] -= W[i];
        if (!held[i] && X[3 * i + 1] < 0.03) {      // the ground
          R[3 * i + 1] += 200 * (0.03 - X[3 * i + 1]);
        }
      }
      for (let k = 0; k < m; k++) {
        if (cut[k] || off[k]) { T[k] = 0; continue; }
        const a = 3 * members[k].a, b = 3 * members[k].b;
        const x = X[b] - X[a], y = X[b + 1] - X[a + 1], z = X[b + 2] - X[a + 2], l = Math.hypot(x, y, z) || 1e-9;
        let t = EA[k] * (l - L0[k]) / L0[k];
        if (t < 0 && members[k].cable) t = 0;
        T[k] = t;
        const f = t / l;
        R[a] += f * x; R[a + 1] += f * y; R[a + 2] += f * z;
        R[b] -= f * x; R[b + 1] -= f * y; R[b + 2] -= f * z;
      }
    }
    function masses() {
      M.fill(1);
      for (let k = 0; k < m; k++) { const s = 0.6 * EA[k] / L0[k]; M[members[k].a] += s; M[members[k].b] += s; }
      for (let i = 0; i < n; i++) M[i] += 100;
    }
    // 1 = tightened as designed; below 1 every cable is let out, to `slack` longer at 0
    // (squared, because the first few millimetres matter most)
    const slack = 0.05;
    function setTension(v) {
      tension = Math.max(0, Math.min(1, v));
      for (let k = 0; k < m; k++) L0[k] = members[k].cable && !cut[k] ? tight[k] * (1 + slack * (1 - tension) ** 2) : tight[k];
      masses(); forces(); KEprev = 0;
    }
    function residual() {
      let r = 0;
      for (let i = 0; i < n; i++) if (!held[i]) r = Math.max(r, Math.hypot(R[3 * i], R[3 * i + 1], R[3 * i + 2]));
      return r;
    }
    function step(count) {
      for (let s = 0; s < count; s++, iter++) {
        let KE = 0;
        for (let i = 0; i < n; i++) if (!held[i]) for (let d = 3 * i; d < 3 * i + 3; d++) { V[d] += R[d] / M[i]; KE += M[i] * V[d] * V[d]; }
        if (KE < KEprev) {                           // past the energy peak: step back and rest
          for (let i = 0; i < n; i++) if (!held[i]) for (let d = 3 * i; d < 3 * i + 3; d++) { X[d] -= 0.5 * (V[d] - R[d] / M[i]); V[d] = 0; }
          KEprev = 0;
        } else {
          for (let i = 0; i < n; i++) if (!held[i]) for (let d = 3 * i; d < 3 * i + 3; d++) X[d] += V[d];
          KEprev = KE;
        }
        forces();
      }
      return residual();
    }
    function settle(tol = 1e-3, max = 60000) { let r = residual(); for (let k = 0; k < max && r > tol; k += 50) r = step(50); return r; }
    const crown = () => geo.top[4].reduce((s, i) => s + X[3 * i + 1], 0) / N;
    const carrying = () => { let c = 0, all = 0; members.forEach((e, k) => { if (e.cable) { all++; if (T[k] > 0.005) c++; } }); return { carrying: c, all }; };
    function restore() { cut.fill(0); X.set(X0); V.fill(0); setTension(tension); }
    // Part of the dome only: members left out carry nothing, nodes held stay where they are.
    // Call without arguments for the whole dome again.
    function part(leaveOut, hold) {
      members.forEach((e, k) => { off[k] = leaveOut && leaveOut(e, k) ? 1 : 0; });
      for (let i = 0; i < n; i++) { held[i] = fixed[i] || hold && hold(i) ? 1 : 0; if (held[i]) for (let d = 3 * i; d < 3 * i + 3; d++) { X[d] = X0[d]; V[d] = 0; } }
      forces(); KEprev = 0;
    }
    // join every cut cable again and let the dome pull itself back up
    function mend() { cut.fill(0); setTension(tension); }
    setTension(1);
    return Object.assign(geo, {
      X, X0, T, L0, R, P, cut, W, prestressForce: T0, step, settle, residual, setTension, restore, mend, crown, carrying, part, off,
      cutCable(k) { if (!members[k].cable) return false; cut[k] = 1; forces(); KEprev = 0; return true; },
      // pull one tube of the opening down with a test load (kN); 0 takes it away
      load(weight, i = 18) { P.fill(0); P[3 * geo.bottom[4][i] + 1] = -weight; forces(); KEprev = 0; return geo.bottom[4][i]; },
      tension: () => tension, iterations: () => iter
    });
  }

  // where the paper people stand (metres): [figure, x, z, turn, inside the dome]
const PLACES = [['sitter', -0.2, -3.2, 1.2, true], ['family', -4.4, 0.2, -0.45, true], ['walker', -1, 3.2, -0.5, true], ['pocket', -9.6, -0.9, 0.35, true], ['umbrella', 4, 0.8, -0.5, true]];
return { PLACES, N, SIZES, ASSUMED, build, createModel };
});
