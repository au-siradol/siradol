// Geometry and force checks for works/nomadic-dome.js. Run: node tests/nomadic-dome.cjs [santiago|yamanakako]
const assert = require('node:assert/strict');
const D = require('../works/nomadic-dome.js'), People = require('../works/nomadic-people.js');
const near = (a, b, tol, msg) => assert(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

// the paper people stand by themselves: centre of gravity at least 0.5 cm inside the feet
for (const name of Object.keys(People.FIGURES)) { const d = People.standing(name); assert(d > 0.5, `${name} falls over: ${d}`); }
// a figure is never seen from more than 35 degrees off its face (the sitter 50), whichever way the viewer walks
for (const [name, , , turn] of People.PLACES) for (let v = 0; v < 6.3; v += 0.1) assert(Math.abs(v - People.facing(name, turn, v)) < (People.FIGURES[name].sits ? 0.88 : 0.62));
// and touch no tube, cable or anchor of the dome (30 cm clear)
for (const key of ['santiago', 'yamanakako']) {
  const { nodes, members } = D.build(key), xyz = n => nodes[n].xyz || nodes[n];
  for (const [name, x, z, base] of People.PLACES) for (const turn of [base, 0, 1, 2, 3, 4, 5, 6]) {
    const pts = People.fold(name).flatMap(f => f.pts).map(([a, y, b]) => [x + (a * Math.cos(turn) + b * Math.sin(turn)) / 100, y / 100, z + (b * Math.cos(turn) - a * Math.sin(turn)) / 100]);
    for (const e of members) {
      const A = xyz(e.a), B = xyz(e.b), d = [0, 1, 2].map(j => B[j] - A[j]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
      for (const p of pts) {
        const t = Math.max(0, Math.min(1, [0, 1, 2].reduce((s, j) => s + (p[j] - A[j]) * d[j], 0) / l));
        const gap = Math.hypot(...[0, 1, 2].map(j => p[j] - A[j] - t * d[j]));
        assert(gap > 0.3, `${key}: ${name} is ${gap.toFixed(2)} m from a ${e.kind}`);
      }
    }
  }
}

for (const [key, long, short, height] of [['santiago', 32, 12, 6.06], ['yamanakako', 30, 13, 6]].filter(c => !process.argv[2] || c[0] === process.argv[2])) {
  const m = D.createModel(key), at = i => [m.X0[3 * i], m.X0[3 * i + 1], m.X0[3 * i + 2]];
  near(at(m.top[0][0])[0] - at(m.top[0][12])[0], long, 1e-9, 'outer ring length');
  near(at(m.top[0][18])[2] - at(m.top[0][6])[2], short, 1e-9, 'outer ring width');
  near(m.crown(), height, 1e-9, 'height');
  assert.equal(m.members.filter(e => e.kind === 'tube').length, 96);
  assert.equal(m.members.filter(e => e.kind === 'mast').length, 24);
  assert.equal(m.members.filter(e => e.kind === 'raker').length, 4);
  // floating means: no two tubes share a node, no floating tube reaches the ground
  const tubes = m.members.filter(e => !e.cable), ends = tubes.flatMap(e => [e.a, e.b]);
  assert.equal(new Set(ends).size, ends.length, 'a tube touches another tube');
  for (const e of m.members) if (e.kind === 'tube') assert(m.X0[3 * e.a + 1] > 2, 'floating tube too low');
  // every free node balances; cables only pull; tubes only push
  assert(m.residual() < 1e-5, 'not in balance: ' + m.residual());
  let hardest = 0;
  m.members.forEach((e, k) => { assert(e.cable ? m.T[k] > 0 : m.T[k] < 0, `${key} ${e.kind} ${k}: ${m.T[k]}`); if (m.T[k] > m.T[hardest]) hardest = k; });
  assert.equal(m.members[hardest].kind, 'hoop'); assert.equal(m.members[hardest].ring, 1);
  // vertical balance of the whole: supports carry exactly the weight
  let up = 0; for (let i = 0; i < m.nodes.length; i++) if (m.fixed[i]) up -= m.R[3 * i + 1];
  near(up, m.W.reduce((a, b) => a + b, 0), 1e-3, 'support reactions');

  // letting the cables out lowers the dome steadily, tightening brings it back
  let last = m.crown();
  for (const v of [0.8, 0.6, 0.4, 0]) { m.setTension(v); m.settle(2e-3, 60000); assert(m.crown() < last, 'does not sink at ' + v); last = m.crown(); m.T.forEach((t, k) => assert(!m.members[k].cable || t >= 0)); }
  assert(last < 0.5, 'should lie on the ground');
  m.setTension(1); assert(m.settle(1e-3, 150000) <= 1e-3); near(m.crown(), height, 0.01, 'lifts itself again');

  // the loop matters, a single sloping cable does not
  const drop = (kind, ring) => {
    m.setTension(1); m.restore();
    m.cutCable(m.members.findIndex(e => e.kind === kind && e.ring === ring && e.i === 18));
    assert(m.settle(1e-3, 150000) <= 1e-3, 'cut did not settle');
    let d = 0; for (let r = 1; r < 5; r++) for (const n of [...m.top[r], ...m.bottom[r]]) d = Math.max(d, m.X0[3 * n + 1] - m.X[3 * n + 1]);
    return d;
  };
  const loop = drop('hoop', 1), slope = drop('diagonal', 1);
  assert(loop > 0.2 && slope < 0.05, `loop ${loop}, sloping ${slope}`);
  m.mend(); m.settle(1e-3, 150000); near(m.crown(), height, 0.01, 'rejoined');

  // tighter is stiffer
  const sag = v => { m.restore(); m.setTension(v); m.settle(1e-3, 150000); const n = m.bottom[4][18], y = m.X[3 * n + 1]; m.load(0.75); m.settle(1e-3, 150000); const d = y - m.X[3 * n + 1]; m.load(0); return d; };
  const tight = sag(1), loose = sag(0.75);
  assert(loose > tight && tight > 0, `sag tight ${tight}, loose ${loose}`);
  console.log(key, 'ok', { hardest: +m.prestressForce[hardest].toFixed(2), loop: +loop.toFixed(2), slope: +slope.toFixed(2), sagTight: +tight.toFixed(2), sagLoose: +loose.toFixed(2) });
}

// The six steps: let go of tubes held upright and see which of them stay up.
{
  const m = D.createModel('yamanakako'), F = r => [...m.top[r], ...m.bottom[r]];
  const mean = a => a.reduce((s, i) => s + m.X[3 * i + 1], 0) / a.length;
  const lift = e => e.ring === 1 && e.kind === 'diagonal', loop = e => e.ring === 1 && e.kind === 'hoop';
  const tie = e => e.kind === 'ridge' && e.ring === 1 || e.ring === 2 && (e.kind === 'ridge' || e.kind === 'diagonal');
  const drop = (keep, r, hold) => {
    m.restore(); m.part(e => e.cable && !keep(e), hold);
    for (const i of m.top[r]) { const x = 3 * i, q = 0.12 / Math.hypot(m.X[x], m.X[x + 2]); m.X[x] *= 1 - q; m.X[x + 2] *= 1 - q; }
    m.step(20000); return [mean(m.bottom[r]), mean(m.top[r])];
  };
  const ring1 = new Set(F(1)), others = i => !ring1.has(i), foot0 = 2.16 * m.size.h, head0 = 4.64 * m.size.h;
  let [f, h] = drop(() => false, 1, others);
  assert(f < 0.1 && h < 0.1, 'no cables: the tubes lie on the ground');
  const [f2, h2] = drop(lift, 1, others);
  assert(f2 > 1 && h2 < 0.2, 'feet hung from the masts: feet in the air, heads down');
  const [f3, h3] = drop(e => lift(e) || loop(e), 1, others);
  assert(Math.abs(f3 - foot0) < 0.15 && f3 > f2 + 0.3 && h3 < 0.2, 'loop closed: feet in place, heads still down');
  [f, h] = drop(e => lift(e) || loop(e) || tie(e), 1, others);
  assert(Math.abs(f - foot0) < 0.02 && Math.abs(h - head0) < 0.02, 'heads tied: the tubes stand in the air');
  [f, h] = drop(e => !e.upper, 4, null);
  assert(h < f && Math.abs(mean(m.top[3]) - 5.77 * m.size.h) < 0.4, 'opening loop missing: only the last ring tips over');
  [f, h] = drop(() => true, 4, null);
  assert(Math.abs(h - 6) < 0.02, 'opening loop closed: the whole dome stands');
  m.part(); m.restore();
  console.log('six steps: fall and float as written on the page');
}
