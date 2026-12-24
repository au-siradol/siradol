// deno run -A tests/bruder-klaus-raising.cjs   Trunks from above: do they start clear, stay above ground, and end where they belong? Can corners be added and taken away?
const assert = require('node:assert'), path = require('node:path'), G = require(path.join(__dirname, '../works/bruder-klaus/geometry.js'));
const drawn = [[[0, 6], [-5, 3], [3, -2], [5, -5]], [[4, 5], [4, 0], [2, -5], [-4, -4]], [[0, 5], [0, 3], [0, 1], [0, -1]]].map((p, i) => G.settle({ path: p, half: 1.4 + 0.4 * i, open: 0.3, eye: [0, 0], H: 7 + 4 * i, sides: 3 + 2 * i }, 6).shape);
for (const [name, shape] of [...Object.entries(G.EXAMPLES), ...drawn.map((s, i) => ['drawn ' + i, s])]) {
  const g = G.build(shape), R = G.raising(g), n = g.trunks.length; let busy = 0;
  assert.equal(new Set(R.seq).size, n); assert.equal(R.standing(0), 0); assert.equal(R.standing(1), n); assert(R.standing(R.frameEnd + 0.06) >= 14);
  for (let k = 0; k <= 400; k++) { const P = g.trunks.map((_, i) => R.pose(i, k / 400)); busy = Math.max(busy, P.filter(p => p.s > 0 && p.s < 1).length); for (const p of P) { assert(p.p[1] >= 0); assert(Math.abs(Math.hypot(...p.v) - 1) < 1e-6); } }
  g.trunks.forEach((t, i) => { const a = R.pose(i, R.when[i][0] + R.when[i][1] * 0.9999), b = R.pose(i, 1); assert(Math.hypot(...a.v.map((v, k) => v - b.v[k])) < 1e-2, 'jump at the end'); assert(R.when[i][0] + R.when[i][1] < 1 + 1e-9); });
  // corners: one more in every wall, then away again; the corners beside the door set free
  let more = 0, less = 0, free = 0; for (const s of G.spots(g)) { const a = G.addCorner(g, s), h = G.reframe(g, a.frame); assert.equal(G.fault(h), ''); more++; for (const p of g.plan) assert(h.plan.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6), 'a corner moved'); if (G.dropCorner(h, a.k)) less++; }
  for (const k of [0, 1]) { const a = G.release(g, k); if (!a) continue; const h = G.reframe(g, a.frame.map((p, i) => i === a.k ? [p[0] + g.D[0] * 0.8, p[1] + g.D[1] * 0.8] : p)); assert.equal(G.fault(h), ''); free++; }
  console.log(name, { trunks: n, busy, sides: g.sides, more, less, free });
}
