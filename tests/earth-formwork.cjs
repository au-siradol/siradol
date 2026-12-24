// Checks for works/earth-formwork. Run: node tests/earth-formwork.cjs
const assert = require('node:assert/strict');
const E = require('../works/earth-formwork/sim.js'), Surface = require('../works/earth-formwork/surface.js');
const { Sim, NX, NY, G, LAY, CELL, MOULDS, idx } = E;
const near = (a, b, tol, msg) => assert(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const settle = m => { let n = 0; while (m.slide()) assert(++n < 6000, 'the earth never comes to rest'); return n; };
const fill = m => { for (let n = 0, o; (o = m.lowestOpen()); n++) { assert(n < 5000, 'the mould never fills'); m.pour(o.x, o.y, 4000); } };
const shaft = (m, depth) => { for (let k = 0; k < 60; k++) m.dig(64, 64, 8, depth, 1); };
const cast = (name, rebar = true) => { const m = new Sim(); m.shape(MOULDS[name].depth); settle(m); m.setRebar(rebar);
  for (let n = 0, o; (o = m.lowestOpen()); n++) { assert(n < 5000); m.pour(o.x, o.y, 170); } assert(m.space < 0.05, `${name}: ${m.space} m3 left open`); m.cure(); return m; };

// the four wrong answers of the first version
{
  const m = new Sim(), p = m.stand(64, 64, G);
  assert(p.z === G && p.head === Infinity && p.fits, 'a person in the open has no ceiling');
  assert(m.stand(64, 128.4, 20).z === G, 'a click on the side of the block stands on top of it');
  assert.equal(m.analyse().total, 0, 'nothing cast, nothing to judge');
  m.soil = 'clay'; shaft(m, 16); fill(m); m.cure();
  const r = m.analyse(); assert(r.total > 1000 && r.fails === 0, 'a cast that rests on earth is carried');
  m.collapse(); m.reset(); assert(m.falling === null && !m.fall(), 'reset ends a collapse');
}
// earth: comes to rest, keeps its volume, and each soil keeps its own slope
for (const soil of ['sand', 'damp', 'clay']) {
  const m = new Sim(); m.soil = soil; shaft(m, 35); const before = m.H.reduce((a, b) => a + b, 0); settle(m);
  near(m.H.reduce((a, b) => a + b, 0), before, 1, `${soil} volume`);
  let steep = 0; for (let y = 0; y < NY; y++) for (let x = 1; x < NX; x++) steep = Math.max(steep, Math.abs(m.H[x + y * NX] - m.H[x - 1 + y * NX]));
  if (soil !== 'clay') assert(steep <= E.SOILS[soil].tan + 0.2, `${soil} stays too steep: ${steep}`);
  const depth = (G - m.H[64 + 64 * NX]) * CELL; console.log(`${soil}: a 3.5 m shaft ends ${depth.toFixed(2)} m deep`);
  assert(soil === 'sand' ? depth < 2 : depth > 2.7, `${soil} shaft`);
}
// concrete: volume is kept, a shaft fills before the rest, nothing rises above the ground
{
  const m = new Sim(); m.soil = 'clay'; shaft(m, 30); let given = 0;
  for (let k = 0; k < 40; k++) { m.pour(64, 64, 20); given += 20; }
  near(m.concrete / CELL ** 3 + m.pending / 255, given, given * 0.03, 'poured volume');
  fill(m); assert(m.space < 0.05, `left open: ${m.space}`); for (let i = G * LAY; i < E.N; i++) assert(!m.c[i]);
  for (let i = 0; i < E.N; i++) assert(m.s[i] + m.c[i] <= 255, 'overfull cell');
  assert(!m.pour(5, 5, 50).room, 'no room on untouched ground');
}
// ready moulds
for (const [name, rebar, ok] of [['column', true, true], ['roof', true, true], ['span', true, false], ['roof', false, false]]) {
  const m = cast(name, rebar), held = m.analyse(); assert(held.fails === 0 && held.propped, `${name}: earth still carries it`);
  m.clearAbove(8); const r = m.analyse();
  console.log(`${name}${rebar ? '' : ' without steel'}: ${m.concrete.toFixed(1)} m3, use ${(r.max * 100).toFixed(0)}%, ${r.fails} cells fail`);
  assert.equal(r.fails === 0, ok, `${name} rebar ${rebar}`);
  if (!ok) { const v = m.concrete, bars = m.rebar && m.rebar.length; m.collapse(); if (rebar) assert(m.rebar.length < bars, 'bars fall with the concrete'); let n = 0; while (m.fall()) assert(++n < 200); near(m.concrete, v, 1e-6, 'rubble volume'); }
  else if (name === 'roof') { const p = m.stand(64, 88, 20); assert(p.z === 8 && p.fits && p.head < 30, `a person fits under the roof: ${JSON.stringify(p)}`); }
}
// undercutting: clay hangs farther than damp earth, sand does not hang
{
  const left = {};
  for (const soil of ['sand', 'damp', 'clay']) {
    const m = new Sim(); m.soil = soil; m.phase = 'cured';
    for (let z = 5; z < 15; z++) for (let y = 40; y < 90; y++) for (let x = 0; x < 14; x++) m.s[idx(x, y, z)] = 0;
    const v = m.earth; m.crumble(); near(m.earth, v, 1e-6, 'crumbled volume'); m.loose = { x0: 0, x1: 30, y0: 30, y1: 100 }; let n = 0; while (m.run()) assert(++n < 4000, 'sand never rests');
    left[soil] = [...Array(14).keys()].filter(x => m.s[idx(x, 64, 36)] > 128).length;
  }
  console.log('undercut cells still hanging:', left); assert(left.sand < left.damp && left.damp < left.clay);
}
// the surface: closed towards the outside, facing outwards, and flat ground stays at ground level
{
  const m = new Sim(); m.shape(MOULDS.column.depth); fill(m); let t = Date.now(), n = 0;
  for (const f of [m.s, m.c]) for (let j = 0; j < E.CX; j++) for (let i = 0; i < E.CX; i++) {
    const g = Surface.build(f, i, j, m.skin, m.util); n++; if (!g) continue;
    for (let k = 0; k < g.tri.length; k += 3) {
      const [a, b, c] = [0, 1, 2].map(o => g.tri[k + o]); assert(a >= 0 && b >= 0 && c >= 0 && Math.max(a, b, c) < g.pos.length / 3, 'missing point');
      const P = v => [0, 1, 2].map(o => g.pos[3 * v + o]), A = P(a), B = P(b), C = P(c), u = B.map((v, o) => v - A[o]), w = C.map((v, o) => v - A[o]);
      const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], dot = cr.reduce((s, v, o) => s + v * g.nor[3 * a + o], 0);
      if (Math.hypot(...cr) > 1e-4) assert(dot > -2e-3, `a face looks inwards: ${dot}`);
    }
  }
  console.log(`surface: ${((Date.now() - t) / n).toFixed(1)} ms per chunk`);
  const g = Surface.build(new Sim().s, 1, 1); near(Math.max(...g.pos.filter((_, i) => i % 3 === 1)), 3.8, 0.001, 'ground level');
}
console.log('earth formwork: all checks pass');
