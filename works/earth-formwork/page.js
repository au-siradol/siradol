/* The page: six steps from digging to living in it. The ground and the forces are in sim.js, the skin in surface.js, the looks in materials.js. */
(() => {
'use strict';
const E = EarthSim, { NX, NY, NZ, G, CELL, LAY, CX, EARTH, MOULDS } = E, $ = id => document.getElementById(id);
const canvas = $('view'), LOW = matchMedia('(pointer: coarse)').matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (e) { $('note').textContent = 'This study needs WebGL, which this browser does not offer.'; $('wait').remove(); return; }
renderer.setClearColor(0xffffff); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
let ratio = Math.min(devicePixelRatio || 1, LOW ? 1.5 : 2);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.1, 300), sim = new E.Sim(), M = EarthMaterials.make(THREE, LOW);
scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc4b6, 1.7));
const sun = new THREE.DirectionalLight(0xfff6ea, 2.5); sun.position.set(-9, 17, 9); sun.castShadow = true; sun.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 45 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(sun);
const metre = (x, y, z) => new THREE.Vector3((x - NX / 2) * CELL, z * CELL, (y - NY / 2) * CELL), LEN = v => `${v.toFixed(1)} m`;

/* ---------- the model ---------- */
const table = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.16 })); table.position.y = -0.004; table.receiveShadow = true; scene.add(table);
const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[0, 0], [NX, 0], [NX, NY], [0, NY]].map(([x, y]) => metre(x, y, 0.05))), new THREE.LineBasicMaterial({ color: 0xc4c4c4 })); scene.add(outline);
const skinOf = (mat) => Array.from({ length: CX * CX }, () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.castShadow = m.receiveShadow = true; m.visible = false; scene.add(m); return m; });
const earthMesh = skinOf(M.soil), castMesh = skinOf(M.concrete);
function remesh(list, field, k, skin) {
  const g = EarthSurface.build(field, k % CX, (k / CX) | 0, skin && sim.skin, skin && sim.util), m = list[k];
  m.geometry.dispose(); m.visible = !!g; if (!g) return;
  const b = m.geometry = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); b.setAttribute('normal', new THREE.BufferAttribute(g.nor, 3)); b.setAttribute('info', new THREE.BufferAttribute(g.info, 2)); b.setIndex(new THREE.BufferAttribute(g.tri, 1));
}
let turn = 0;
function refresh(budget) {                       // as many changed pieces as fit in the time of one picture
  const end = performance.now() + budget; let any = false;
  for (let n = 0; n < 2 * CX * CX; n++) {
    turn = (turn + 1) % (2 * CX * CX); const k = turn >> 1, d = turn & 1 ? sim.dirtyC : sim.dirtyS;
    if (!d[k]) continue;
    d[k] = 0; any = true; if (turn & 1) remesh(castMesh, sim.c, k, true); else remesh(earthMesh, sim.s, k);
    if (performance.now() > end) break;
  }
  if (any) shade();
  return any;
}
const settled = () => !sim.dirtyS.includes(1) && !sim.dirtyC.includes(1);
let dirty = true; const wake = () => { dirty = true; }, shade = () => { renderer.shadowMap.needsUpdate = true; dirty = true; };

// steel
const bars = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), new THREE.MeshStandardMaterial({ color: 0x6a4a3c, roughness: 0.8 }), 16000); bars.count = 0; bars.frustumCulled = false; bars.castShadow = true; scene.add(bars);
let drawnBars = null, barsAll = 0, rise = null;
function drawBars() {
  if (drawnBars === sim.rebar) return; drawnBars = sim.rebar;
  const r = sim.rebar || [], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), mx = new THREE.Matrix4(); let n = 0;
  for (let i = 0; i < r.length && n < 16000; i += 6) { const a = metre(r[i], r[i + 1], r[i + 2]), b = metre(r[i + 3], r[i + 4], r[i + 5]), d = b.clone().sub(a), l = d.length(); bars.setMatrixAt(n++, mx.compose(a.add(b).multiplyScalar(0.5), q.setFromUnitVectors(up, d.divideScalar(l)), new THREE.Vector3(0.014, l, 0.014))); }
  barsAll = n; bars.count = rise ? 0 : n; bars.instanceMatrix.needsUpdate = true; shade();
}
function growBars(dt) {                          // lower mat, cages, upper mat: about a second each
  rise.t += dt; const k = Math.min(2, Math.floor(rise.t / 1.1)), from = k ? sim.tiers[k - 1] : 0, f = Math.min(1, (rise.t - k * 1.1) / 1.0);
  bars.count = Math.min(barsAll, Math.round(from + (sim.tiers[k] - from) * f)); shade(); if (rise.t >= 3.2) { rise = null; bars.count = barsAll; paint(); }
}
// the heap beside the block holds what came out of the mould
const heap = new THREE.Mesh(new THREE.BufferGeometry(), M.heap); heap.castShadow = heap.receiveShadow = true; scene.add(heap); let drawnHeap = '';
function drawHeap() {
  const key = `${Math.round(sim.heap * 4)}`; if (key === drawnHeap) return; drawnHeap = key;
  heap.geometry.dispose(); heap.visible = sim.heap > 0.1; if (!heap.visible) return;
  const t = EARTH.heap, r = Math.cbrt(3 * sim.heap / (Math.PI * t)), A = 56, K = 18, pos = [], tri = [];
  for (let k = 0; k <= K; k++) for (let a = 0; a < A; a++) {
    const w = a / A * 2 * Math.PI, q = k / K, R = r * q * (1 + 0.10 * E.noise(Math.cos(w) * 1.6 + 5, Math.sin(w) * 1.6, 2)), x = R * Math.cos(w), z = R * Math.sin(w);
    pos.push(x, Math.max(0, (r * (1 - q) - 0.16 * r * Math.exp(-((q * 5) ** 2))) * t + (1 - q) * 0.12 * E.noise(x * 2, z * 2, 1)), z);
    if (k < K) { const p = k * A + a, n = k * A + (a + 1) % A; tri.push(p, n, p + A, n, n + A, p + A); }
  }
  const b = heap.geometry = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('info', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); b.setIndex(tri); b.computeVertexNormals();
  heap.position.set(-NX * CELL / 2 - r * 1.08 - 0.5, 0, -1.5); shade();
}
// the wireframe: earth, heap and concrete as nets of lines, so that a column can be seen inside the ground
let wired = false;
const frameBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(NX * CELL, G * CELL, NY * CELL)), new THREE.LineBasicMaterial({ color: 0x9a8a74 })); frameBox.position.y = G * CELL / 2; frameBox.visible = false; scene.add(frameBox);
function setWire(on) {
  wired = on; const W = on ? M.wire : M;
  for (const m of earthMesh) m.material = W.soil; for (const m of castMesh) { m.material = W.concrete; m.renderOrder = on ? 2 : 0; } heap.material = W.heap;
  for (const m of [...earthMesh, ...castMesh, heap, bars]) m.castShadow = !on; frameBox.visible = on; shade();
}

// loose grains and drops
const GR = LOW ? 160 : 420, grains = { p: new Float32Array(GR * 3), v: new Float32Array(GR * 3), c: new Float32Array(GR * 3), life: new Float32Array(GR), next: 0, live: 0 }; grains.p.fill(-99);
const dots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.075, vertexColors: true })); dots.frustumCulled = false; scene.add(dots);
dots.geometry.setAttribute('position', new THREE.BufferAttribute(grains.p, 3)); dots.geometry.setAttribute('color', new THREE.BufferAttribute(grains.c, 3));
function throwGrains(at, n, wide, wet) {
  for (let k = 0; k < n; k++) {
    const i = grains.next = (grains.next + 1) % GR, a = Math.random() * 6.28, r = Math.random() * wide, t = 0.75 + Math.random() * 0.4;
    grains.p.set([at.x + r * Math.cos(a), at.y + 0.08, at.z + r * Math.sin(a)], 3 * i); grains.v.set([Math.cos(a) * 1.1 * Math.random(), 1.2 + Math.random() * 1.8, Math.sin(a) * 1.1 * Math.random()], 3 * i);
    grains.c.set(wet ? [0.17 * t, 0.18 * t, 0.18 * t] : [0.28 * t, 0.19 * t, 0.11 * t], 3 * i); grains.life[i] = 0.5 + Math.random() * 0.4;
  }
}
function moveGrains(dt) {
  let live = 0;
  for (let i = 0; i < GR; i++) if (grains.life[i] > 0) {
    live++; if ((grains.life[i] -= dt) <= 0) { grains.p[3 * i + 1] = -99; continue; }
    grains.v[3 * i + 1] -= 9.8 * dt; for (let a = 0; a < 3; a++) grains.p[3 * i + a] += grains.v[3 * i + a] * dt;
  }
  if (live) { dots.geometry.attributes.position.needsUpdate = dots.geometry.attributes.color.needsUpdate = true; wake(); }
}
const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 1, 14, 6, true), new THREE.MeshStandardMaterial({ color: 0x747876, roughness: 0.4 })); stream.visible = false; scene.add(stream);
function showStream(x, y, z, now) {
  const top = 6.4, low = z * CELL; stream.visible = true; stream.position.copy(metre(x, y, 0)).setY((top + low) / 2); const w = 1 + 0.12 * Math.sin(now / 60); stream.scale.set(w, top - low, w); wake();
}

// where the tool will work
const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos(i / 32 * Math.PI), 0, Math.sin(i / 32 * Math.PI)))), new THREE.LineBasicMaterial({ color: 0x1565c0, depthTest: false }));
const ringLow = ring.clone(), RIB = 14, posts = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * RIB * 6), 3)), ring.material); let ribbed = '';
for (const o of [ring, ringLow, posts]) { o.visible = false; o.renderOrder = 5; o.frustumCulled = false; scene.add(o); }
function ribs() {                                // the outline of the hole the tool will leave
  const key = `${size.dig} ${size.depth}`; if (key === ribbed) return; ribbed = key;
  const r = size.dig / 2, a = E.neck(r), at = posts.geometry.attributes.position, d = Array.from({ length: RIB + 1 }, (_, k) => r + (a - r) * k / RIB);
  for (let i = 0, n = 0; i < 8; i++) for (let k = 0; k < RIB; k++) for (const e of [d[k], d[k + 1]]) at.setXYZ(n++, e * CELL * Math.cos(i / 4 * Math.PI), -E.bowl(e, r, size.depth) * CELL, e * CELL * Math.sin(i / 4 * Math.PI));
  at.needsUpdate = true;
}

// what will be taken out in step 5: the edge of the floor, the edge at the ground and the slope between them, in blue
const blue = o => new THREE.MeshBasicMaterial({ color: 0x1e7ff0, depthTest: false, transparent: true, side: THREE.DoubleSide, ...o });
const area = new THREE.Mesh(new THREE.BufferGeometry(), blue()), areaFloor = new THREE.Mesh(new THREE.BufferGeometry(), blue({ opacity: 0.16 })); let drawnArea = '';
for (const o of [area, areaFloor]) { o.visible = false; o.frustumCulled = false; o.renderOrder = 5; scene.add(o); }
function drawArea() {
  area.visible = areaFloor.visible = step === 5 && !eye && !!sim.off && (!taken || taken !== size.floor);
  const key = `${casts} ${size.floor}`; if (!area.visible || key === drawnArea) return; drawnArea = key;
  const { off: far } = sim, floor = G - size.floor, room = E.PIT.room, wide = room + size.floor / E.PIT.tan, pos = [], ground = [], at = (x, y) => far[x + y * NX], high = f => Math.min(G, floor + Math.max(0, f - room) * E.PIT.tan);
  const line = (x0, y0, z0, x1, y1, z1) => {      // a thin cross of two bands, so that it reads from every side
    const a = metre(x0, y0, z0), b = metre(x1, y1, z1), l = Math.hypot(b.x - a.x, b.z - a.z) || 1, T = 0.024, sx = -(b.z - a.z) / l * T, sz = (b.x - a.x) / l * T;
    for (const [x, y, z] of [[sx, 0, sz], [0, T, 0]]) pos.push(a.x - x, a.y - y, a.z - z, b.x - x, b.y - y, b.z - z, b.x + x, b.y + y, b.z + z, a.x - x, a.y - y, a.z - z, b.x + x, b.y + y, b.z + z, a.x + x, a.y + y, a.z + z);
  };
  const ends = [];
  for (const [level, z] of [[room, floor], [wide, G]]) for (let y = 0; y < NY - 1; y++) for (let x = 0; x < NX - 1; x++) {
    const c = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], hit = [];
    for (let k = 0; k < 4; k++) { const [ax, ay] = c[k], [bx, by] = c[(k + 1) & 3], f = at(ax, ay) - level, g = at(bx, by) - level; if (f < 0 !== g < 0) { const t = f / (f - g); hit.push([ax + (bx - ax) * t + .5, ay + (by - ay) * t + .5]); } }
    for (let k = 0; k + 1 < hit.length; k += 2) { line(...hit[k], z, ...hit[k + 1], z); if (level === room) ends.push(hit[k]); }
  }
  const used = [];                               // slope lines about every 1.4 m, straight up the slope until the ground or the side of the block
  for (const [x, y] of ends) {
    if (used.some(u => Math.hypot(u[0] - x, u[1] - y) < 14)) continue; used.push([x, y]); let p = [x, y], f = room;
    for (let k = 0; k < 60; k++) {
      const i = Math.min(NX - 2, Math.max(1, p[0] | 0)), j = Math.min(NY - 2, Math.max(1, p[1] | 0)), gx = at(i + 1, j) - at(i - 1, j), gy = at(i, j + 1) - at(i, j - 1), l = Math.hypot(gx, gy); if (l < 0.6) break;
      const q = [p[0] + gx / l, p[1] + gy / l]; if (q[0] < 0 || q[1] < 0 || q[0] > NX || q[1] > NY || f >= wide) break; line(...p, high(f), ...q, high(f + 1)); p = q; f++;
    }
  }
  for (let k = 0; k < NX - 1; k++) for (const [ax, ay, bx, by, ox, oy] of [[k, 0, k + 1, 0, 0, -.5], [k, NY - 1, k + 1, NY - 1, 0, .5], [0, k, 0, k + 1, -.5, 0], [NX - 1, k, NX - 1, k + 1, .5, 0]]) {
    const f = at(ax, ay), g = at(bx, by); if (Math.min(f, g) < wide) line(ax + .5 + ox, ay + .5 + oy, high(f), bx + .5 + ox, by + .5 + oy, high(g));   // where the pit leaves the block
  }
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) if (at(x, y) <= room) { let e = x; while (e < NX && at(e, y) <= room) e++; const a = metre(x, y, floor), b = metre(e, y + 1, floor); ground.push(a.x, a.y, a.z, b.x, a.y, a.z, b.x, a.y, b.z, a.x, a.y, a.z, b.x, a.y, b.z, a.x, a.y, b.z); x = e; }
  for (const [m, p] of [[area, pos], [areaFloor, ground]]) { m.geometry.dispose(); m.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }
}
const sunk = () => { let low = 0; for (let k = 0; k < NX; k++) for (const p of [k, k + (NY - 1) * NX, k * NX, NX - 1 + k * NX]) if (sim.pit(p, G - taken) < G - taken + 12) low++; return low < 2 * NX; };   // more than half of the rim still stands above the floor

/* ---------- people ---------- */
const people = [], labels = $('labels');
function placePerson(st) {
  const mesh = PaperPeople.mesh(THREE, 'pocket', 0.35), label = document.createElement('span'); labels.append(label); scene.add(mesh); people.push({ mesh, label, x: st.x, y: st.y, z: st.z }); if (people.length > 8) dropPerson(people.shift()); settlePeople();
}
function dropPerson(p) { p.label.remove(); scene.remove(p.mesh); for (const o of p.mesh.children) { o.geometry.dispose(); o.material.dispose(); } }
function settlePeople() {
  for (const p of people) {
    const st = sim.stand(p.x, p.y, p.z); p.z = st.z; p.st = st; p.mesh.position.copy(metre(p.x + .5, p.y + .5, st.z));
    p.label.textContent = st.head === Infinity ? 'Open sky' : st.fits ? `${(st.head * CELL).toFixed(1)} m clear` : `${(st.head * CELL).toFixed(1)} m: too low`; p.label.classList.toggle('bad', !st.fits);
  }
  wake();
}
function clearPeople() { people.forEach(dropPerson); people.length = 0; wake(); }

/* ---------- camera ---------- */
const view = { yaw: 0.62, pitch: 0.55, zoom: 1 }, goal = { ...view }; let eye = null;
const aim = o => { Object.assign(goal, o); wake(); };
function placeCamera() {
  const a = camera.aspect;
  if (eye) {
    camera.fov = 62; camera.position.copy(eye.at); const c = Math.cos(eye.pitch); camera.lookAt(eye.at.x - Math.sin(eye.yaw) * c, eye.at.y + Math.sin(eye.pitch), eye.at.z - Math.cos(eye.yaw) * c);
  } else {
    camera.fov = 30; const t = Math.tan(Math.PI / 12), d = Math.max(8.8 / t, 9.8 / (t * a)) / view.zoom, c = Math.cos(view.pitch), wide = a > 1.3 && heap.visible ? -1.8 : 0;
    camera.position.set(wide + d * c * Math.sin(view.yaw), 1 + d * Math.sin(view.pitch), d * c * Math.cos(view.yaw)); camera.lookAt(wide, 1, 0);
  }
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
function orbit(dx, dy) {
  if (eye) { eye.yaw += dx * 0.004; eye.pitch = Math.max(-1.2, Math.min(1.2, eye.pitch + dy * 0.004)); wake(); return; }
  aim({ yaw: goal.yaw - dx * 0.008, pitch: Math.max(-0.05, Math.min(1.5, goal.pitch + dy * 0.008)) });
}
const zoom = k => { if (!eye) aim({ zoom: Math.max(0.6, Math.min(5, goal.zoom * k)) }); };
function rayAt(e) {
  const b = canvas.getBoundingClientRect(), v = new THREE.Vector3((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2, 0.5).unproject(camera).sub(camera.position).normalize(), p = camera.position;
  return { o: [p.x / CELL + NX / 2, p.z / CELL + NY / 2, p.y / CELL], d: [v.x, v.z, v.y] };
}
// digging aims at the ground surface, so the tool stays put while the hole gets deeper
function aimGround(e) {
  const { o, d } = rayAt(e); if (d[2] > -0.02 || o[2] < G) return null; const t = (G - o[2]) / d[2], x = o[0] + d[0] * t, y = o[1] + d[1] * t;
  return x < 0 || y < 0 || x >= NX || y >= NY ? null : { x, y };
}
const aimSolid = e => { const { o, d } = rayAt(e); return sim.ray(o, d); };

/* ---------- steps ---------- */
let step = 1, hold = null, hover = null, filling = null, carting = null, curing = null, verdict = null, taken = null, packed = null, casts = 0, look = 'skin', saved = [];
const size = { dig: 28, depth: 34, floor: 30 };
let space = 0, facts = 0;
const count = () => { space = Math.max(0, sim.space); };
function blocked(n) {                            // why a step cannot be opened; digging, steel and concrete go one way only
  const p = sim.phase;
  if (n === step) return '';
  if (n < step && n < 5) return n === 1 ? 'Digging ends with step 1. Start over to dig again.' : 'This step is done. Start over to repeat it.';
  if (n < 4 && space < 0.2) return 'Dig a mould first.';
  if (n === 4 && (p === 'dig' || space > 0.05)) return p === 'dig' ? 'Pour the concrete first.' : 'The mould is still filling.';
  if (n > 4 && (p !== 'cured' || curing)) return p === 'dig' ? 'Pour the concrete first.' : 'The concrete has to harden first.';
  if (n === 6 && !taken) return 'Take out the earth first.';
  return '';
}
// only results and reasons, at the foot of the picture; a reason goes away by itself
let hush = 0;
const say = (t, bad, brief) => { clearTimeout(hush); $('note').textContent = t || ''; $('note').classList.toggle('bad', !!bad); if (brief) hush = setTimeout(() => say(''), 5000); };
function go(n) {
  if (n === step) { if (n === 2) rise = { t: 0 }; wake(); return true; }
  const why = blocked(n) || (busy() ? 'One moment, this step is still running.' : ''); if (why) { say(why, false, true); return false; }
  release(); step = n; if (n !== 6 && eye) leaveEye(); say(''); showUse(false); saved.length = 0;
  if (n < 4) { for (let k = 0; k < 800 && sim.slide(); k++); count(); if (!sim.rebar) sim.setRebar(); rise = n === 2 ? { t: 0 } : null; drawnBars = 0; }
  if (n === 3) startFill(); if (n === 4) startCure();
  if (n === 5) aim({ pitch: 0.5, zoom: 1 });
  if (n === 6) { aim(sunk() ? { pitch: 0.62, zoom: 1 } : { pitch: 0.12, zoom: 1.3 }); if (!people.length) { const at = spots(3); at.forEach(placePerson); if (!at.length) say('There is no room under the roof yet. Go back to step 5 and take out more earth.'); } }
  paint(); return true;
}
function paint() {
  document.querySelectorAll('.station').forEach(b => { const n = +b.dataset.s, why = blocked(n); b.classList.toggle('on', n === step); b.setAttribute('aria-current', n === step ? 'step' : 'false'); b.classList.toggle('shut', !!why && n !== step); b.setAttribute('aria-disabled', !!why); b.title = why; });
  document.querySelectorAll('[data-for]').forEach(o => { o.hidden = !o.dataset.for.includes(step); });
  const on = (id, v) => { $(id).classList.toggle('active', v); $(id).setAttribute('aria-pressed', v); };
  on('wire', wired); on('eye', !!eye); $('eye').textContent = eye ? 'Step outside' : 'Stand inside';
  on('skin', look === 'skin'); on('washed', look === 'washed'); on('test', M.u.use.value > 0.5);
  $('undo').disabled = !saved.length; $('cart').disabled = busy() || taken === size.floor; $('test').disabled = busy(); drawArea();
  canvas.classList.toggle('tool', hasTool()); $('usekey').hidden = M.u.use.value < 0.5; drawBars(); drawHeap(); wake();
}
const hasTool = () => step === 1, busy = () => !!(filling || carting || curing || verdict || sim.falling);
function keep() { saved.push(sim.snapshot()); if (saved.length > 14) saved.shift(); $('undo').disabled = false; }
function still() { filling = rise = taken = packed = null; carting = null; curing = null; verdict = null; sim.falling = null; stream.visible = false; hold = null; }
function sync() { M.u.cure.value = sim.phase === 'cured' ? 1 : 0; showUse(false); count(); settlePeople(); drawnBars = 0; paint(); shade(); }
function undo() { if (step !== 1 || !saved.length) return; still(); sim.restore(saved.pop()); say(''); sync(); }
function fresh(name) {
  still(); if (eye) leaveEye(); if (step === 1) keep(); clearPeople(); step = 1; aim({ yaw: 0.62, pitch: 0.55, zoom: 1 });
  if (name) sim.shape(MOULDS[name].depth); else sim.reset();
  say(''); sync();
}
function showUse(on) { M.u.use.value = on ? 1 : 0; wake(); }
function release() { hold = null; count(); }

/* ---------- actions ---------- */
function judge() {
  if (busy()) return null;
  const r = sim.analyse(); if (!r.total) { say('There is no concrete to test.', false, true); return r; }
  showUse(true);
  const pct = r.max >= 3 ? 'more than 300%' : `${Math.round(r.max * 100)}%`;
  if (r.fails) { say(`Too far for its thickness: ${pct} of the limit. ${Math.max(1, Math.round(r.share * 100))}% of the concrete is too far from a support and falls.`, true); verdict = { at: performance.now() + 2200 }; }
  else say(r.propped ? `Earth still carries part of the concrete. As it stands: ${pct} of the limit. Take out more earth to test the roof alone.` : `It stands. The farthest part uses ${pct} of the limit, where the concrete is ${r.thick.toFixed(1)} m thick.`);
  paint(); return r;
}
function startCure() { sim.cure(); casts++; curing = { t: 0 }; }
function startFill() { const pour = sim.startPour(); filling = { pour, t: 0, at: null, move: 0 }; }
// taking out: the first time as it stands; for a shallower pit the earth is put back before
function startCart() {
  if (sim.phase !== 'cured' || busy()) return; showUse(false); say(''); clearPeople();
  if (!packed) packed = sim.s.slice(); else if (size.floor < taken) sim.refill(packed);
  taken = size.floor; carting = { level: G, to: G - size.floor }; paint();
}
// height of the concrete at a time from 0 to 1: half by height, half by volume, so that shafts and roof both take their time
function pourLevel(pour, t) {
  let low = 0; while (low < G - 1 && !pour.room[low]) low++;
  let sum = 0; for (let z = low; z < G; z++) { const w = 0.5 * pour.room[z] / pour.all + 0.5 / (G - low); if (sum + w >= t) return z + (t - sum) / w; sum += w; } return G;
}
function spots(many) {                           // places to stand: under the roof, away from columns and from each other
  const all = [];
  for (let y = 12; y < NY - 12; y += 4) for (let x = 12; x < NX - 12; x += 4) {
    const s = sim.stand(x, y, G - 8); if (!s.fits || s.head > 60) continue;
    let room = 0; for (let k = 0; k < 16; k++) { let r = 2; while (r < 40 && !sim.full(Math.round(x + r * Math.cos(k * .3927)), Math.round(y + r * Math.sin(k * .3927)), s.z + 14)) r += 2; room += Math.min(r, 24) + (r < 8 ? -30 : 0); }
    all.push({ ...s, v: room - Math.hypot(x - 64, y - 64) * 1.5 });
  }
  if (many > 1) {                                // first those the picture will show, seen from where the camera is going
    const was = { ...view }; Object.assign(view, goal); placeCamera(); const p = camera.position, o = [p.x / CELL + NX / 2, p.z / CELL + NY / 2, p.y / CELL];
    for (const s of all) for (const up of [4, 10, 16]) { const to = [s.x + .5 - o[0], s.y + .5 - o[1], s.z + up - o[2]], far = Math.hypot(...to), hit = sim.ray(o, to.map(v => v / far)); if (hit && Math.hypot(hit.p[0] - o[0], hit.p[1] - o[1], hit.p[2] - o[2]) < far - 1) s.v -= 150; }
    Object.assign(view, was); placeCamera();
  }
  all.sort((a, b) => b.v - a.v); const out = [], across = s => s.x * Math.cos(goal.yaw) - s.y * Math.sin(goal.yaw);
  for (const aside of [18, 0]) for (const s of all) { if (out.length === many) break; if (out.every(o => Math.hypot(o.x - s.x, o.y - s.y) > 20 && Math.abs(across(o) - across(s)) >= aside)) out.push(s); }   // side by side in the picture where there is room
  return out;
}
function enterEye() {
  const s = spots(1)[0]; if (!s) { say('There is no room under the roof yet. Go back to step 5 and take out more earth.', false, true); return false; }
  // look the way that is open longest
  let far = -1, yaw = 0; for (let k = 0; k < 48; k++) { const a = k / 48 * 6.283; let r = 2; while (r < 110 && !sim.full(Math.round(s.x - r * Math.sin(a)), Math.round(s.y - r * Math.cos(a)), s.z + 15)) r += 2; const v = r > 60 ? 60 - Math.abs(r - 60) * .1 : r; if (v > far) { far = v; yaw = a; } }
  eye = { at: metre(s.x + .5, s.y + .5, s.z + 16), yaw, pitch: 0.06 }; say(''); paint(); return true;
}
function leaveEye() { eye = null; paint(); }

/* ---------- one picture after another ---------- */
// The graphics card prepares each look the first time it is drawn, which can hold the page for a moment.
// So the looks of the later steps are drawn once, unseen, right after the first picture: the same picture is drawn over them at once.
function warm() {
  const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['info', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * n), n));
  const probe = new THREE.Mesh(g, M.concrete), shown = [bars, stream, dots, ring, posts, area, areaFloor].map(o => [o, o.visible]), many = bars.count; probe.castShadow = probe.receiveShadow = true; probe.frustumCulled = false; scene.add(probe);
  bars.count = Math.max(1, many); if (!many) bars.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0)); for (const [o] of shown) o.visible = true;
  const draw = () => { renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); };
  draw(); const was = wired; setWire(true); probe.material = M.wire.concrete; draw(); setWire(was);
  for (const [o, v] of shown) o.visible = v; bars.count = many; scene.remove(probe); g.dispose(); draw();
}

let first = true, warmed = false, last = 0, crumbleAt = 0, slow = 0, tip = $('tip');
function work(now, dt) {
  if (hold && hold.on) {
    const out = sim.dig(hold.on.x, hold.on.y, size.dig / 2, size.depth, 16 * dt); if (out > 1) { const p = (hold.on.x | 0) + (hold.on.y | 0) * NX; throwGrains(metre(hold.on.x, hold.on.y, sim.H[p]), LOW ? 1 : 3, size.dig / 2 * CELL * 0.35); }
  }
  if (rise) growBars(dt);
  if (filling) {
    const f = filling, { pour } = f; f.t = Math.min(1, f.t + dt / 4.5); sim.fillTo(pour, pourLevel(pour, f.t));
    if (now > f.move) {                          // the hose moves to another open place now and then
      const z = Math.min(G - 1, Math.floor(pour.level)) * LAY, open = []; for (let i = z; i < z + LAY; i += 7) if (sim.s[i] < 100) open.push(i - z);
      if (open.length) { const p = open[(Math.random() * open.length) | 0]; f.at = { x: p % NX, y: (p / NX) | 0 }; } f.move = now + 500;
    }
    if (f.at) { showStream(f.at.x + .5, f.at.y + .5, pour.level, now); throwGrains(metre(f.at.x, f.at.y, pour.level), 1, 0.25, true); }
    if (f.t >= 1) { filling = null; stream.visible = false; count(); paint(); }
  }
  if (sim.act) for (let k = 0; k < 3 && sim.act; k++) if (!sim.slide()) { count(); paint(); }
  if (curing) { curing.t += dt / 2.6; M.u.cure.value = Math.min(1, curing.t); say(`Day ${Math.min(14, 1 + Math.floor(curing.t * 14))} of 14`); if (curing.t >= 1) { curing = null; say(''); paint(); } wake(); }
  if (carting) {
    if (settled()) { carting.level = Math.max(carting.to, carting.level - Math.min(1.4, 9 * dt + 0.35)); sim.clearAbove(carting.level, carting.to); }
    if (carting.level <= carting.to) { carting = null; sim.crumble(); sim.loose = true; count(); paint(); }
  }
  if (sim.phase === 'cured' && !carting && sim.loose && now > crumbleAt) {
    crumbleAt = now + 260; const fell = sim.crumble(); sim.loose = fell > 0; if (!sim.loose) settlePeople();
  }
  if (verdict && now > verdict.at) { verdict = null; sim.collapse(); drawBars(); paint(); }
  if (sim.falling && settled()) { let on = true; for (let k = 0; k < 2 && on; k++) on = sim.fall(); if (!on) { settlePeople(); paint(); } }
}
function pointer() {                             // the ring under the pointer and its size in metres
  const at = !eye && hover && hasTool() ? aimGround(hover) : null, show = !!at;
  ring.visible = show; ringLow.visible = posts.visible = show; tip.hidden = !show; if (!show) return;
  const now = (G - sim.H[(at.x | 0) + (at.y | 0) * NX]) * CELL; ribs(); ring.position.copy(metre(at.x, at.y, G)); ring.scale.setScalar(size.dig / 2 * CELL);
  ringLow.position.copy(metre(at.x, at.y, G - size.depth)); ringLow.scale.setScalar(E.neck(size.dig / 2) * CELL); posts.position.copy(ring.position);
  tip.textContent = `${LEN(size.dig * CELL)} wide, ${now.toFixed(1)} of ${LEN(size.depth * CELL)} deep`;
  const b = canvas.getBoundingClientRect(); tip.style.transform = `translate(${Math.min(b.width - 170, hover.clientX - b.left + 16)}px, ${Math.max(4, hover.clientY - b.top - 26)}px)`;
}
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
  const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; wake(); }
  work(now, dt); const built = refresh(first ? 1e4 : LOW ? 12 : 9); moveGrains(dt);
  for (const k in view) { const d = goal[k] - view[k]; if (Math.abs(d) > 1e-4) { view[k] += d * Math.min(1, dt * 11); wake(); } }
  if (now > facts) { facts = now + 220; if (built || hold) { count(); if (!hold) paint(); } $('facts').textContent = `${sim.phase === 'cured' ? 'Open space' : 'Mould open'} ${space.toFixed(1)} m³ · Concrete ${sim.concrete.toFixed(1)} m³`; }
  if (!dirty) { if (!warmed && !hold && step === 1) { warmed = true; warm(); } return; } dirty = false;
  placeCamera(); pointer();
  for (const p of people) {
    p.mesh.userData.face(PaperPeople.facing('pocket', 0.35, Math.atan2(camera.position.x - p.mesh.position.x, camera.position.z - p.mesh.position.z)));
    const v = p.mesh.position.clone(); v.y += 1.95; const from = camera.position, to = v.clone().sub(from), far = to.length(); to.normalize();
    const hit = sim.ray([from.x / CELL + NX / 2, from.z / CELL + NY / 2, from.y / CELL], [to.x, to.z, to.y]), hid = !wired && hit && metre(...hit.p).distanceTo(from) < far - 0.6; v.project(camera);
    p.mesh.visible = !eye || Math.hypot(p.mesh.position.x - eye.at.x, p.mesh.position.z - eye.at.z) > 0.6; p.label.hidden = v.z > 1 || !!eye; p.label.classList.toggle('hid', !!hid); p.label.style.transform = `translate(${(v.x + 1) / 2 * w}px, ${(1 - v.y) / 2 * h}px) translate(-50%, -100%)`;
  }
  const t = performance.now(); renderer.render(scene, camera); if (first) { first = false; $('wait').remove(); return; }
  slow = slow * 0.95 + (performance.now() - t) * 0.05; if (slow > 40 && ratio > 1) { ratio = 1; slow = 0; renderer.shadowMap.enabled = false; for (const m of [M.soil, M.concrete, M.heap]) m.needsUpdate = true; }   // an old phone: less detail, same model
}

/* ---------- hands ---------- */
const fingers = new Map(); let pinch = null, press = null;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && fingers.size) return;
  canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e); hover = e;
  if (fingers.size === 2) {                       // the second finger turns the model; a stroke that has just begun is taken back
    if (hold && performance.now() - hold.since < 250 && saved.length) undo(); else if (hold) release();
    hold = null; press = null; pinch = null; return;
  }
  press = { x: e.clientX, y: e.clientY, moved: false, turn: true };
  if (e.button === 0 && !e.shiftKey && hasTool()) {
    const at = aimGround(e);
    if (at) { keep(); say(''); hold = { on: at, e, since: performance.now() }; press.turn = false; }
  }
  wake();
});
canvas.addEventListener('pointermove', e => {
  hover = e; wake(); const was = fingers.get(e.pointerId); if (!was) return;
  if (fingers.size === 2) {
    const other = [...fingers].find(([id]) => id !== e.pointerId)[1], d = Math.hypot(e.clientX - other.clientX, e.clientY - other.clientY); if (pinch) zoom(d / pinch); pinch = d;
    orbit((e.clientX - was.clientX) / 2, (e.clientY - was.clientY) / 2);
  } else if (hold) { hold.e = e; hold.on = aimGround(e); }
  else if (press && press.turn) { if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) press.moved = true; if (press.moved) orbit(e.clientX - was.clientX, e.clientY - was.clientY); }
  fingers.set(e.pointerId, e);
});
function up(e) {
  if (!fingers.delete(e.pointerId)) return; pinch = null;
  if (hold) { release(); paint(); }
  else if (press && !press.moved && step === 6 && !eye && e.type === 'pointerup' && e.button === 0) { const h = aimSolid(e), g = h || floorPoint(e); if (g) { const s = sim.stand(...(h ? h.before : g)); placePerson(s); paint(); } }
  press = null; if (e.pointerType !== 'mouse') hover = null; wake();
}
function floorPoint(e) { const { o, d } = rayAt(e); if (d[2] >= 0) return null; const t = -o[2] / d[2], x = o[0] + d[0] * t, y = o[1] + d[1] * t; return x >= 0 && y >= 0 && x < NX && y < NY ? [x, y, 0] : null; }
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { if (!fingers.size) { hover = null; wake(); } });
canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, -14], ArrowDown: [0, 14] }[e.key]; if (k) { e.preventDefault(); orbit(...k); } else if (e.key === '+' || e.key === '=') zoom(1.15); else if (e.key === '-') zoom(0.87); });
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } });

const press1 = (id, f) => $(id).addEventListener('click', f);
document.querySelectorAll('.station').forEach(b => b.addEventListener('click', () => go(+b.dataset.s)));
for (const k in MOULDS) press1(`mould-${k}`, () => fresh(k));
press1('cart', startCart); press1('test', () => { if (M.u.use.value) { showUse(false); say(''); paint(); } else judge(); });
press1('skin', () => { look = 'skin'; M.u.skin.value = 1; showUse(false); say(''); paint(); }); press1('washed', () => { look = 'washed'; M.u.skin.value = 0; showUse(false); say(''); paint(); });
press1('eye', () => { if (eye) leaveEye(); else enterEye(); });
press1('undo', undo); press1('reset', () => fresh()); press1('wire', () => { setWire(!wired); paint(); });
const slide = (id, key, text) => { const o = $(id), f = () => { size[key] = Math.round(o.value * 10); $(`${id}-v`).textContent = text(+o.value); if (step === 5) paint(); wake(); }; o.addEventListener('input', f); f(); };
slide('wide', 'dig', LEN); slide('deep', 'depth', LEN); slide('floor', 'floor', LEN);

fresh('roof'); saved.length = 0; paint(); requestAnimationFrame(frame);
window.earthFormwork = { sim, settled, get step() { return step; }, get cost() { return slow; }, get programs() { return renderer.info.programs.length; }, get warmed() { return warmed; } };
})();
