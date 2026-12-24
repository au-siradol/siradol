// The website's one kind of person. Run: node tests/paper-people.cjs
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const P = require('../works/paper-people.js');
for (const name of Object.keys(P.FIGURES)) for (const to of [0, 1.5, 3, 4.5]) {
  const q = P.panels(name, P.facing(name, 0.35, to), to), y = q.flatMap(s => s.pts.map(p => p[1]));
  assert(Math.min(...y) > -0.001 && Math.max(...y) < 2, `${name}: height`);
  assert(q.every(s => s.light >= 0 && s.light <= 1), `${name}: light`);
  const across = q.flatMap(s => s.pts.map(p => p[0] * Math.cos(to) - p[2] * Math.sin(to)));
  assert(Math.max(...across) - Math.min(...across) > 0.25, `${name}: never seen edge-on`);
}
const page = fs.readFileSync(path.join(__dirname, '../works/ground_excavation_cast_simulation.html'), 'utf8');
assert(page.includes('paper-people.js') && fs.readFileSync(path.join(__dirname, '../works/earth-formwork/page.js'), 'utf8').includes("PaperPeople.mesh(THREE, 'pocket'"));
console.log('paper people ok');
