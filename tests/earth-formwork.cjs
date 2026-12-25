// Checks for works/earth-formwork. Run: node tests/earth-formwork.cjs
const assert = require('node:assert/strict');
const E = require('../works/earth-formwork/sim.js'), Surface = require('../works/earth-formwork/surface.js');
const { Sim, NX, NY, G, LAY, CELL, MOULDS, idx } = E;
const near = (a, b, tol, msg) => assert(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const settle = m => { let n = 0; while (m.slide()) assert(++n < 6000, 'the earth never comes to rest'); return n; };
const fill = m => { const p = m.startPour(); for (let z = 0.25; z <= G; z += 0.25) m.fillTo(p, z); };
const shaft = (m, depth) => { for (let k = 0; k < 60; k++) m.dig(64, 64, 14, depth, 1); };
const width = (m, d) => { let n = 0; for (let y = 40; y < 88; y++) for (let x = 40; x < 88; x++) if (G - m.H[x + y * NX] >= d) n++; return 2 * Math.sqrt(n / Math.PI) * CELL; };
const cast = name => { const m = new Sim(); m.shape(MOULDS[name].depth); settle(m); m.setRebar(); fill(m); assert(m.space < 0.05, `${name}: ${m.space} m3 left open`); m.cure(); return m; };

// the four wrong answers of the first version
{
  const m = new Sim(), p = m.stand(64, 64, G);
  assert(p.z === G && p.head === Infinity && p.fits, 'a person in the open has no ceiling');
  assert(m.stand(64, 128.4, 20).z === G, 'a click on the side of the block stands on top of it');
  assert.equal(m.analyse().total, 0, 'nothing cast, nothing to judge');
  shaft(m, 16); fill(m); m.cure();
  const r = m.analyse(); assert(r.total > 1000 && r.fails === 0, 'a cast that rests on earth is carried');
  m.collapse(); m.reset(); assert(m.falling === null && !m.fall(), 'reset ends a collapse');
}
// earth: comes to rest, keeps its volume and its slope
{
  const m = new Sim(); shaft(m, 35); const before = m.H.reduce((a, b) => a + b, 0); settle(m);
  near(m.H.reduce((a, b) => a + b, 0), before, 1, 'volume');
  let steep = 0; for (let y = 0; y < NY; y++) for (let x = 1; x < NX; x++) steep = Math.max(steep, Math.abs(m.H[x + y * NX] - m.H[x - 1 + y * NX]));
  assert(steep <= E.EARTH.tan + 0.2, `stays too steep: ${steep}`);
}
// the digging tool leaves the shape of the ready column: wide at the mouth, narrow at the foot
{
  const at = [2, 6, 10, 14, 20, 26, 32], ready = new Sim(), dug = new Sim(); ready.shape(MOULDS.column.depth); settle(ready); shaft(dug, 35); settle(dug);
  const a = at.map(d => width(ready, d)), b = at.map(d => width(dug, d));
  console.log('depth m   ', at.map(d => (d / 10).toFixed(1)).join('  ')); console.log('ready m   ', a.map(v => v.toFixed(1)).join('  ')); console.log('dug m     ', b.map(v => v.toFixed(1)).join('  '));
  for (let k = 1; k < at.length; k++) assert(b[k] <= b[k - 1] + 1e-9, 'the hole never widens downwards');
  assert(b[0] > 2.5 * b[6], 'the mouth is much wider than the foot'); for (let k = 1; k < at.length; k++) near(b[k], a[k], 0.45, `width ${at[k] / 10} m down`);
  const flat = new Sim(); for (let x = 30; x < 98; x += 2) flat.dig(x, 64, 14, 34, 1); assert(G - flat.H[64 + 64 * NX] < 16, 'a quick stroke stays shallower than a shaft');
  const two = new Sim(); for (let k = 0; k < 60; k++) { two.dig(50, 64, 14, 34, 1); two.dig(72, 64, 14, 34, 1); } settle(two); const mid = G - two.H[61 + 64 * NX]; assert(mid > 3 && mid < 16, `neighbouring holes join in a shallow roof: ${mid}`);
  two.setRebar(); fill(two); two.cure(); two.clearAbove(8); const r = two.analyse(); console.log(`two dug columns: use ${(r.max * 100).toFixed(0)}%`); assert.equal(r.fails, 0, 'two dug columns stand');
}
// concrete: rises level with itself, fills everything, and nothing rises above the ground
{
  const m = new Sim(); m.shape(MOULDS.roof.depth); settle(m); const room = m.space, p = m.startPour(); m.fillTo(p, 20);
  for (let i = 20 * LAY; i < E.N; i++) assert(!m.c[i], 'concrete above the level'); for (let i = 0; i < 20 * LAY; i++) assert(m.s[i] + m.c[i] === 255, 'a hole below the level');
  m.fillTo(p, G); near(m.concrete, room, 1e-6, 'poured volume'); assert(m.space < 1e-6); for (let i = G * LAY; i < E.N; i++) assert(!m.c[i]);
}
// steel: lower mat, cages from the foot up, upper mat, all inside the mould
{
  const m = new Sim(); m.shape(MOULDS.roof.depth); settle(m); m.setRebar(); const [a, b, c] = m.tiers, r = m.rebar; assert(a > 0 && b > a && c > b && c === r.length / 6 && c < 16000, `tiers ${m.tiers}`);
  for (let k = a + 1; k < b; k++) assert(r[6 * k + 2] >= r[6 * k - 4], 'cages rise from the foot'); for (let k = b; k < c; k++) assert(r[6 * k + 2] > G - 1);
  for (let k = 0; k < c; k++) for (const o of [0, 3]) assert(r[6 * k + o + 2] > m.H[(r[6 * k + o] | 0) + (r[6 * k + o + 1] | 0) * NX], 'a bar is in the ground'); console.log(`bars: ${m.tiers}`);
}
// ready moulds
for (const [name, ok] of [['column', true], ['roof', true], ['span', false]]) {
  const m = cast(name), held = m.analyse(); assert(held.fails === 0 && held.propped, `${name}: earth still carries it`);
  m.clearAbove(8); const r = m.analyse();
  console.log(`${name}: ${m.concrete.toFixed(1)} m3, use ${(r.max * 100).toFixed(0)}%, ${r.fails} cells fail`);
  assert.equal(r.fails === 0, ok, name);
  if (!ok) { const v = m.concrete, bars = m.rebar.length; m.collapse(); assert(m.rebar.length < bars, 'bars fall with the concrete'); let n = 0; while (m.fall()) assert(++n < 200); near(m.concrete, v, 1e-6, 'rubble volume'); }
  else if (name === 'roof') { const p = m.stand(64, 88, 20); assert(p.z === 8 && p.fits && p.head < 30, `a person fits under the roof: ${JSON.stringify(p)}`); }
}
// taking out: nothing is left under the concrete or beside it, the sides rise at 45 degrees, and the earth can be put back
for (const name of ['column', 'span', 'roof']) for (const floor of [8, 20]) {
  const m = cast(name), before = m.s.slice(); for (let z = G; z > floor; z -= 1) m.clearAbove(z, floor); m.clearAbove(floor, floor); const top = p => { let h = 0; for (let z = 0; z < G; z++) h += m.s[p + z * LAY] / 255; return h; }; let steep = 0;
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const p = x + y * NX; if (m.off[p] <= E.PIT.room) { for (let z = floor; z < G; z++) assert(!m.s[p + z * LAY], `${name}: earth left inside the pit`); continue; }
    if (m.pit(p, floor) > G + 1) for (let z = 0; z < G; z++) assert(m.s[p + z * LAY] === before[p + z * LAY], `${name}: earth beyond the slope is gone`);
    if (x + 8 < NX && m.off[p + 8] > E.PIT.room) steep = Math.max(steep, Math.abs(top(p) - top(p + 8)) / 8); if (y + 8 < NY && m.off[p + 8 * NX] > E.PIT.room) steep = Math.max(steep, Math.abs(top(p) - top(p + 8 * NX)) / 8);
  }
  assert(steep < E.PIT.tan + 2 * 0.7 / 8 + 0.01, `${name}: too steep ${steep}`);   // 45 degrees, and the spade dents of 0.7 cell up or down over the 8 cells measured
  if (name !== 'roof') assert(steep > 0.8, `${name}: no slope`); const v = m.earth; m.crumble(); near(m.earth, v, 1e-6, 'volume'); const h = m.analyse(); console.log(`${name}, ${(G - floor) / 10} m deep: steepest side ${(Math.atan(steep) * 57.3).toFixed(0)} degrees, use ${(h.max * 100).toFixed(0)}%`);
  m.refill(before); assert(m.s.every((v, i) => v === before[i]), 'the earth is back');
}
// undercutting: damp earth hangs a little, then drops
{
  const m = new Sim(); m.phase = 'cured';
  for (let z = 5; z < 15; z++) for (let y = 40; y < 90; y++) for (let x = 0; x < 14; x++) m.s[idx(x, y, z)] = 0;
  const v = m.earth; let n = 0; while (m.crumble()) assert(++n < 100, 'the earth never stops dropping'); near(m.earth, v, 1e-6, 'crumbled volume');
  const left = [...Array(14).keys()].filter(x => m.s[idx(x, 64, 36)] > 128).length; console.log('undercut cells still hanging:', left); assert(left > 3 && left < 14);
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
