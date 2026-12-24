// deno run -A tests/bruder-klaus.cjs   (or node)
const assert = require('node:assert'), path = require('node:path');
const G = require(path.join(__dirname, '../works/bruder-klaus/geometry.js')), THREE = require(path.join(__dirname, '../works/three-r160.min.js'));
const area = P => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
function check(name, g, log) {
  delete g.sound; assert.equal(G.fault(g), '', name); assert(g.wall >= 0.3); assert(g.longest <= G.TIMBER);
  // closed skin: its volume must equal the tower less the hollow, added up slice by slice
  const { outer, inner } = G.solid(THREE, g); let v = 0;
  const add = (a, b, c) => { v += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; };
  for (let i = 0; i < outer.length; i += 9) add(outer.slice(i, i + 3), outer.slice(i + 3, i + 6), outer.slice(i + 6, i + 9));
  const p = i => inner.pos.slice(3 * i, 3 * i + 3); for (let i = 0; i < inner.index.length; i += 3) add(p(inner.index[i]), p(inner.index[i + 1]), p(inner.index[i + 2]));
  let hollow = 0; const n = log ? 600 : 150; for (let i = 0; i < n; i++) hollow += Math.abs(area(g.outline((i + 0.5) * g.H / n))) * g.H / n;
  const want = Math.abs(area(g.plan)) * g.H - hollow, r = g.trunks.map(t => t.r * 2);
  if (log) console.log(name, { trunks: g.trunks.length, days: g.layers, path: g.len.toFixed(2), thinnest: g.wall.toFixed(2), concrete: v.toFixed(1), slices: want.toFixed(1), thick: [Math.min(...r), Math.max(...r)].map(x => x.toFixed(2)), ties: G.ties(g).length });
  assert(Math.abs(v - want) / want < 0.01, `${name}: skin is not closed ${v} ${want}`);
  for (const t of g.trunks) for (let k = 1; k <= 10; k++) { const q = k / 10, c = [0, 1].map(i => t.foot[i] + (t.head[i] - t.foot[i]) * q - g.D[i] * 2e-3); assert(G.inside(c, g.plan), name + ': trunk outside the tower'); }
}
for (const [k, s] of Object.entries(G.EXAMPLES)) check(k, G.build(s), true);
assert.equal(G.build(G.EXAMPLES.zumthor).trunks.length, 112); assert.equal(G.build(G.EXAMPLES.zumthor).layers, 24);
// anything that can be drawn must end as a shape that keeps the rules
// to run in parts at the same time: deno run -A tests/bruder-klaus.cjs 0 4, then 1 4, 2 4, 3 4
const [PART, OF] = process.argv.length > 3 ? process.argv.slice(2, 4).map(Number) : [0, 1];
const rnd = G.random(11), N = 400; const own = G.random(77 + PART); let moved = 0, inward = 0, bent = 0, narrowed = 0, lowered = 0, worst = 0, lost = 0, most = 0;
for (let i = 0; i < N; i++) {
  const line = [[(rnd() - 0.5) * 14, (rnd() - 0.5) * 14]]; let a = rnd() * 6.28, turn = 0; const steps = 8 + rnd() * 60;
  for (let k = 0; k < steps; k++) { turn = turn * 0.8 + (rnd() - 0.5) * (i % 4) * 0.35; a += turn; const z = line[line.length - 1]; line.push([z[0] + Math.cos(a) * 0.25, z[1] + Math.sin(a) * 0.25]); }
  const p = G.fit(line); if (!p) { lost++; continue; }
  const t = Date.now(), o = { path: p, half: 1 + rnd() * 1.4, open: 0.15 + rnd() * 0.4, eye: [(rnd() - 0.5), (rnd() - 0.5)], H: 6 + Math.round(rnd() * 18) / 2, sides: 3 + Math.floor(rnd() * 5) }; if (i % OF !== PART) continue;
  const s = G.settle(o, 6); worst = Math.max(worst, Date.now() - t);
  assert(s, 'no shape for drawing ' + i); check('drawing ' + i, s.g); bent += s.bent > 0;
  // then its tower is pulled about: corners added, moved anywhere, inwards too
  let h = s.g; for (let k = 0; k < 14; k++) { const q = G.spots(h); let f = h.plan; if (q.length && own() < 0.5) f = G.addCorner(h, q[Math.floor(own() * q.length)]).frame; const j = Math.floor(own() * f.length); f = f.map((p, m) => m === j ? [p[0] + (own() - 0.5) * 5, p[1] + (own() - 0.5) * 5] : p); const t = G.reframe(h, f); if (!G.fault(t)) { h = t; moved++; } }
  const turns = h.plan.map((a, m) => { const b = h.plan[(m + 1) % h.sides], c = h.plan[(m + 2) % h.sides]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); }); inward += turns.some(x => x > 0.2); check('pulled ' + i, h);
  const again = G.build({ ...s.shape, frame: h.plan }, 2); assert.equal(G.fault(again), ''); assert(Math.abs(again.wall - h.wall) < 1e-9, 'the rules depend on the fineness'); most = Math.max(most, s.g.trunks.length); narrowed += s.narrowed; lowered += s.lowered;
}
console.log({ drawings: N, moved, inward, bent, narrowed, lowered, tooShortToFit: lost, mostTrunks: most, slowestMs: worst });
// broken rules are refused
const Z = G.EXAMPLES.zumthor, bad = o => assert.notEqual(G.fault(G.build({ ...Z, ...o })), '');
bad({ eye: [1.8, 0] }); bad({ H: 13 }); bad({ path: [Z.path[0], [-1.6, 3], [-1.6, 2.5], [-1.6, 2]] }); bad({ path: [Z.path[0], [-1.6, -3], [3, -3], [3, 6]] }); bad({ frame: Z.frame.map((p, i) => i === 3 ? [p[0], p[1] + 5] : p) }); bad({ frame: Z.frame.map((p, i) => i === 3 ? [9, 9] : p) });
console.log('ok');
