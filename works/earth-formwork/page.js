/* The page: six steps from digging to living in it. The ground and the forces are in sim.js, the skin in surface.js, the looks in materials.js. */
(() => {
'use strict';
const E = EarthSim, { NX, NY, NZ, G, CELL, LAY, CX, SOILS, MOULDS } = E, $ = id => document.getElementById(id);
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
  if (any) { shade(); if (cut.on) drawCap(); }
  return any;
}
const settled = () => !sim.dirtyS.includes(1) && !sim.dirtyC.includes(1);
let dirty = true; const wake = () => { dirty = true; }, shade = () => { renderer.shadowMap.needsUpdate = true; dirty = true; };

// steel
const bars = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), new THREE.MeshStandardMaterial({ color: 0x6a4a3c, roughness: 0.8 }), 16000); bars.count = 0; bars.frustumCulled = false; bars.castShadow = true; scene.add(bars);
let drawnBars = null;
function drawBars() {
  if (drawnBars === sim.rebar) return; drawnBars = sim.rebar;
  const r = sim.rebar || [], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), mx = new THREE.Matrix4(); let n = 0;
  for (let i = 0; i < r.length && n < 16000; i += 6) { const a = metre(r[i], r[i + 1], r[i + 2]), b = metre(r[i + 3], r[i + 4], r[i + 5]), d = b.clone().sub(a), l = d.length(); bars.setMatrixAt(n++, mx.compose(a.add(b).multiplyScalar(0.5), q.setFromUnitVectors(up, d.divideScalar(l)), new THREE.Vector3(0.014, l, 0.014))); }
  bars.count = n; bars.instanceMatrix.needsUpdate = true; shade();
}
// the heap beside the block holds what came out of the mould
const heap = new THREE.Mesh(new THREE.BufferGeometry(), M.heap); heap.castShadow = heap.receiveShadow = true; scene.add(heap); let drawnHeap = '';
function drawHeap() {
  const key = sim.soil + Math.round(sim.heap * 4); if (key === drawnHeap) return; drawnHeap = key;
  heap.geometry.dispose(); heap.visible = sim.heap > 0.1; if (!heap.visible) return;
  const t = SOILS[sim.soil].heap, r = Math.cbrt(3 * sim.heap / (Math.PI * t)), A = 56, K = 18, pos = [], tri = [];
  for (let k = 0; k <= K; k++) for (let a = 0; a < A; a++) {
    const w = a / A * 2 * Math.PI, q = k / K, R = r * q * (1 + 0.10 * E.noise(Math.cos(w) * 1.6 + 5, Math.sin(w) * 1.6, 2)), x = R * Math.cos(w), z = R * Math.sin(w);
    pos.push(x, Math.max(0, (r * (1 - q) - 0.16 * r * Math.exp(-((q * 5) ** 2))) * t + (1 - q) * 0.12 * E.noise(x * 2, z * 2, 1)), z);
    if (k < K) { const p = k * A + a, n = k * A + (a + 1) % A; tri.push(p, n, p + A, n, n + A, p + A); }
  }
  const b = heap.geometry = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('info', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); b.setIndex(tri); b.computeVertexNormals();
  heap.position.set(-NX * CELL / 2 - r * 1.08 - 0.5, 0, -1.5); shade();
}
// the cut
const cut = { on: false, y: 64 }, plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), sliceData = new Uint8Array(NX * NZ * 4);
const slice = new THREE.DataTexture(sliceData, NX, NZ); slice.minFilter = slice.magFilter = THREE.LinearFilter; M.cap.uniforms.map.value = slice;
const cap = new THREE.Mesh(new THREE.PlaneGeometry(NX * CELL, NZ * CELL), M.cap); cap.visible = false; scene.add(cap);
function drawCap() {
  const y = Math.min(NY - 1, Math.max(0, Math.round(cut.y - 0.5))), get = (f, x, z) => f[Math.min(NX - 1, Math.max(0, x)) + y * NX + Math.min(NZ - 1, Math.max(0, z)) * LAY];
  const soft = (f, x, z) => (4 * get(f, x, z) + 2 * (get(f, x - 1, z) + get(f, x + 1, z) + get(f, x, z - 1) + get(f, x, z + 1)) + get(f, x - 1, z - 1) + get(f, x + 1, z - 1) + get(f, x - 1, z + 1) + get(f, x + 1, z + 1)) / 16;
  for (let z = 0, p = 0; z < NZ; z++) for (let x = 0; x < NX; x++, p += 4) { sliceData[p] = soft(sim.s, x, z); sliceData[p + 1] = soft(sim.c, x, z); sliceData[p + 3] = 255; }
  slice.needsUpdate = true; plane.constant = (cut.y - NY / 2) * CELL; cap.position.set(0, NZ * CELL / 2, plane.constant); wake();
}
function setCut(on, unseen) {
  cut.on = on; cap.visible = on; renderer.localClippingEnabled = on; const c = on ? [plane] : null;
  for (const m of [M.soil, M.concrete, bars.material]) { m.clippingPlanes = c; m.clipShadows = false; }
  M.soil.side = M.concrete.side = on ? THREE.DoubleSide : THREE.FrontSide; M.soil.needsUpdate = M.concrete.needsUpdate = true;
  if (unseen) return;
  $('section').setAttribute('aria-pressed', on); $('section').classList.toggle('active', on); $('cutrow').hidden = !on;
  if (on) { drawCap(); if (!eye) aim({ yaw: 0.28, pitch: 0.3 }); } shade();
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
const ringLow = ring.clone(), posts = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 16 }, (_, i) => new THREE.Vector3(Math.cos((i >> 1) / 4 * Math.PI), -(i & 1), Math.sin((i >> 1) / 4 * Math.PI)))), ring.material);
for (const o of [ring, ringLow, posts]) { o.visible = false; o.renderOrder = 5; o.frustumCulled = false; scene.add(o); }

/* ---------- people ---------- */
const people = [], labels = $('labels');
function placePerson(st) {
  const mesh = PaperPeople.mesh(THREE, 'pocket', 0.35), label = document.createElement('span'); labels.append(label); scene.add(mesh); people.push({ mesh, label, x: st.x, y: st.y, z: st.z }); settlePeople();
}
function settlePeople() {
  for (const p of people) {
    const st = sim.stand(p.x, p.y, p.z); p.z = st.z; p.st = st; p.mesh.position.copy(metre(p.x + .5, p.y + .5, st.z));
    p.label.textContent = st.head === Infinity ? 'Open sky' : st.fits ? `${(st.head * CELL).toFixed(1)} m clear` : `${(st.head * CELL).toFixed(1)} m: too low`; p.label.classList.toggle('bad', !st.fits);
  }
  wake();
}
function clearPeople() { for (const p of people) { p.label.remove(); scene.remove(p.mesh); for (const o of p.mesh.children) { o.geometry.dispose(); o.material.dispose(); } } people.length = 0; wake(); }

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
// digging and pouring aim at the ground surface, so the tool stays put while the hole gets deeper
function aimGround(e) {
  const { o, d } = rayAt(e); if (d[2] > -0.02 || o[2] < G) return null; const t = (G - o[2]) / d[2], x = o[0] + d[0] * t, y = o[1] + d[1] * t;
  return x < 0 || y < 0 || x >= NX || y >= NY || (cut.on && y > cut.y) ? null : { x, y };
}
const aimSolid = e => { const { o, d } = rayAt(e); return sim.ray(o, d, cut.on ? cut.y : Infinity); };

/* ---------- steps ---------- */
const STEPS = {
  1: 'Hold on the ground to dig. The hole you leave is the shape of the building, upside down and inside out.',
  2: 'Bars go into the open mould before the concrete. By the rule used here, a roof without them reaches only a quarter as far.',
  3: 'Hold to pour. Concrete runs to the lowest place first: shafts become columns, then the shallow part becomes the roof.',
  4: 'The earth holds everything still while the concrete hardens.',
  5: 'Now the earth between the columns comes out, from above or from the side. What was ground becomes a room.',
  6: 'Click a floor to place a person and read the height above them. Drag to turn.',
};
let step = 1, playing = 0, orbiting = false, hold = null, hover = null, filling = false, carting = null, curing = null, verdict = null, said = '', steelAsked = false, look = 'skin', saved = [];
const size = { dig: 16, depth: 30, take: 14, floor: 30 };
let space = 0, facts = 0;
const count = () => { space = sim.space; };
function blocked(n) {                            // why a step cannot be opened yet
  const p = sim.phase;
  if (n === 1 && p !== 'dig') return 'Concrete is already in the mould. Undo or reset to dig again.';
  if (n === 2) return p !== 'dig' ? 'Steel goes in before the concrete. Undo to change it.' : space < 0.2 ? 'Dig a mould first; there is nowhere to put the steel.' : '';
  if (n === 3) return p === 'cured' ? 'The concrete is hard. Reset to cast again.' : p === 'dig' && space < 0.2 ? 'Dig a mould first; there is nothing to fill.' : '';
  if (n === 4 && p === 'dig') return 'Pour some concrete first.';
  if (n > 4 && p !== 'cured') return p === 'wet' ? 'The concrete is still wet. Let it cure first.' : 'Cast and cure some concrete first.';
  return '';
}
const say = (t, bad) => { said = t; $('note').textContent = t; $('note').classList.toggle('bad', !!bad); };
function go(n, quiet) {
  const why = blocked(n); if (why) { say(why); return false; }
  step = n; release(); if (n !== 6 && eye) leaveEye();
  if (n === 2 && !steelAsked && !sim.rebar) { keep(); sim.setRebar(true); drawBars(); }
  if (n === 2) steelAsked = true;
  if (!quiet) say(STEPS[n]); showUse(false); paint(); return true;
}
function paint() {
  document.querySelectorAll('.station').forEach(b => { const n = +b.dataset.s, why = blocked(n); b.classList.toggle('on', n === step); b.setAttribute('aria-current', n === step ? 'step' : 'false'); b.classList.toggle('shut', !!why && n !== step); b.setAttribute('aria-disabled', !!why); b.title = why; });
  document.querySelectorAll('[data-for]').forEach(o => { o.hidden = !o.dataset.for.includes(step); });
  const on = (id, v) => { $(id).classList.toggle('active', v); $(id).setAttribute('aria-pressed', v); };
  for (const k in SOILS) on(`soil-${k}`, sim.soil === k);
  on('steel', !!sim.rebar); on('bare', !sim.rebar); on('orbit', orbiting); on('play', !!playing); $('play').textContent = playing ? 'Stop' : 'Play all'; on('eye', !!eye); $('eye').textContent = eye ? 'Step outside' : 'Stand inside';
  on('skin', look === 'skin'); on('washed', look === 'washed'); on('use', M.u.use.value > 0.5);
  $('undo').disabled = !saved.length; $('fill').disabled = filling || space < 0.05; $('cure').disabled = sim.phase !== 'wet' || !!curing; $('cart').disabled = !!carting; $('test').disabled = !!sim.falling || !!verdict;
  $('nobody').disabled = !people.length; $('next').hidden = step === 6; $('next').disabled = !!blocked(step + 1);
  canvas.classList.toggle('tool', hasTool() && !orbiting); $('usekey').hidden = M.u.use.value < 0.5; drawBars(); drawHeap(); wake();
}
const hasTool = () => step === 1 || step === 3 || step === 5;
function keep() { saved.push({ ...sim.snapshot(), step, steelAsked }); if (saved.length > 14) saved.shift(); $('undo').disabled = false; }
function still() { filling = false; carting = null; curing = null; verdict = null; sim.falling = null; stream.visible = false; hold = null; }
function sync() { M.tint(sim.soil); M.u.cure.value = sim.phase === 'cured' ? 1 : 0; showUse(false); count(); settlePeople(); drawnBars = 0; paint(); shade(); }
function undo() { if (!saved.length) return; stop(); still(); if (eye) leaveEye(); const o = saved.pop(); sim.restore(o); step = o.step; steelAsked = o.steelAsked; if (sim.phase !== 'cured') clearPeople(); say(STEPS[step]); sync(); }
function fresh(name) {
  stop(); still(); if (eye) leaveEye(); keep(); clearPeople(); steelAsked = false; step = 1;
  if (name) sim.shape(MOULDS[name].depth); else sim.reset();
  say(name ? `${MOULDS[name].name}: the mould is dug. Change it by digging, or go on to the steel.` : STEPS[1]); sync();
}
function showUse(on) { M.u.use.value = on ? 1 : 0; wake(); }
function release() { if (hold && step === 5) hold.end = true; hold = null; if (!filling) stream.visible = false; count(); settlePeople(); }

/* ---------- actions ---------- */
function judge(fallAfter) {
  if (carting || curing || sim.falling || verdict) return null;
  const r = sim.analyse(); if (!r.total) { say('There is no concrete to test.'); return r; }
  showUse(true);
  const pct = r.max >= 3 ? 'more than 300%' : `${Math.round(r.max * 100)}%`;
  if (r.fails) { say(`Too far for its thickness: ${pct} of the limit. ${Math.max(1, Math.round(r.share * 100))}% of the concrete is too far from a support and falls.`, true); if (fallAfter) { keep(); verdict = { at: performance.now() + 2200 }; } }
  else say(r.propped ? `Earth still carries part of the concrete. As it stands: ${pct} of the limit. Take out more earth and test again.` : `It stands. The farthest part uses ${pct} of the limit, where the concrete is ${r.thick.toFixed(1)} m thick.`);
  paint(); return r;
}
function startCure() { if (sim.phase !== 'wet') return; keep(); sim.cure(); curing = { t: 0 }; paint(); }
function startCart() { if (sim.phase !== 'cured' || carting) return; keep(); showUse(false); carting = { level: G, to: G - size.floor }; paint(); }
function startFill() { if (space < 0.05) return; keep(); filling = { rate: Math.max(900, space / CELL ** 3 / (LOW ? 5 : 4)), at: null, left: 0 }; paint(); }
function insideSpot() {                          // a place to stand: under the roof, away from columns
  let best = null;
  for (let y = 12; y < NY - 12; y += 4) for (let x = 12; x < NX - 12; x += 4) {
    const s = sim.stand(x, y, G - 8); if (!s.fits || s.head > 60 || (cut.on && y > cut.y)) continue;
    let room = 0; for (let k = 0; k < 16; k++) { let r = 2; while (r < 40 && !sim.full(Math.round(x + r * Math.cos(k * .3927)), Math.round(y + r * Math.sin(k * .3927)), s.z + 14)) r += 2; room += Math.min(r, 24) + (r < 8 ? -30 : 0); }
    const v = room - Math.hypot(x - 64, y - 64) * 1.5; if (!best || v > best.v) best = { ...s, v };
  }
  return best;
}
function enterEye() {
  const s = insideSpot(); if (!s) { say('There is no room to stand under the concrete yet. Take out more earth first.'); return false; }
  // look the way that is open longest
  let far = -1, yaw = 0; for (let k = 0; k < 48; k++) { const a = k / 48 * 6.283; let r = 2; while (r < 110 && !sim.full(Math.round(s.x - r * Math.sin(a)), Math.round(s.y - r * Math.cos(a)), s.z + 15)) r += 2; const v = r > 60 ? 60 - Math.abs(r - 60) * .1 : r; if (v > far) { far = v; yaw = a; } }
  eye = { at: metre(s.x + .5, s.y + .5, s.z + 16), yaw, pitch: 0.06 }; say('Eye level, 1.6 m above the floor. Drag to look around.'); paint(); return true;
}
function leaveEye() { eye = null; paint(); }

/* ---------- play all ---------- */
const wait = ms => new Promise(r => setTimeout(r, ms));
function stop() { if (playing) { playing = 0; paint(); } }
let runs = 0;
async function play() {
  if (playing) { stop(); return; }
  if (sim.phase !== 'dig' || space < 0.2) fresh('roof');
  const me = playing = ++runs, off = () => playing !== me, until = async f => { while (!off() && !f()) await wait(80); }; step = 1; clearPeople(); aim({ yaw: 0.62, pitch: 0.55, zoom: 1 }); paint();
  await until(() => settled() && !sim.act); await wait(900); if (off()) return;
  go(2); await until(settled); await wait(2200); if (off()) return;
  go(3); startFill(); await until(() => !filling && settled()); await wait(700); if (off()) return;
  go(4); startCure(); await until(() => !curing); await wait(700); if (off()) return;
  go(5); startCart(); await until(() => !carting && settled()); await wait(700); if (off()) return;
  judge(true); await until(() => !verdict && !sim.falling && settled()); await wait(3200); if (off()) return;
  const t = said; go(6, true); say(t); const s = insideSpot(); if (s) placePerson(s); aim({ pitch: 0.14, zoom: 1.25 }); playing = 0; paint();
}

/* ---------- one picture after another ---------- */
// The graphics card prepares each look the first time it is drawn, which can hold the page for a moment.
// So the looks of the later steps are drawn once, unseen, right after the first picture: the same picture is drawn over them at once.
function warm() {
  const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['info', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * n), n));
  const probe = new THREE.Mesh(g, M.concrete), shown = [bars, stream, dots, ring, posts, cap].map(o => [o, o.visible]), many = bars.count; probe.castShadow = probe.receiveShadow = true; probe.frustumCulled = false; scene.add(probe);
  bars.count = Math.max(1, many); if (!many) bars.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0)); for (const [o] of shown) o.visible = true;
  const draw = () => { renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); };
  draw(); setCut(true, true); cap.visible = true; draw(); setCut(false, true);
  for (const [o, v] of shown) o.visible = v; bars.count = many; scene.remove(probe); g.dispose(); draw();
}

let first = true, warmed = false, last = 0, crumbleAt = 0, slow = 0, tip = $('tip');
function work(now, dt) {
  if (hold && hold.on && !orbiting) {
    if (step === 1 && hold.on) {
      const out = sim.dig(hold.on.x, hold.on.y, size.dig / 2, size.depth, 16 * dt); if (out > 1) { const p = (hold.on.x | 0) + (hold.on.y | 0) * NX; throwGrains(metre(hold.on.x, hold.on.y, sim.H[p]), LOW ? 1 : 3, size.dig / 2 * CELL * 0.7); }
    } else if (step === 3) {
      const r = sim.pour(hold.on.x, hold.on.y, 1500 * dt); showStream(hold.on.x, hold.on.y, r.z, now);
      if (r.room) { if (said !== STEPS[3]) say(STEPS[3]); throwGrains(metre(hold.on.x, hold.on.y, r.z), 1, 0.25, true); } else say(space < 0.05 ? 'The mould is full, level with the ground.' : 'This spot is full. Move over an open part of the mould.');
    } else if (step === 5) {
      const h = aimSolid(hold.e); if (h) { const out = sim.digBall(...h.p, size.take / 2, 5 * dt); if (out > 1) throwGrains(metre(...h.before), LOW ? 1 : 3, 0.3); }
    }
  }
  if (filling) {
    let give = filling.rate * dt, z = G;
    for (let k = 0; k < 4 && give > 0; k++) { const o = filling.at = sim.lowestOpen(); if (!o) break; const had = sim.pending / 255; z = sim.pour(o.x, o.y, give / 2).z; give /= 2; if (sim.pending / 255 > had) break; }
    if (filling.at) showStream(filling.at.x + .5, filling.at.y + .5, z, now); else { filling = false; stream.visible = false; count(); say('The mould is full, level with the ground.'); paint(); }
  }
  if (sim.act) for (let k = 0; k < 3 && sim.act; k++) if (!sim.slide()) { count(); paint(); }
  if (curing) { curing.t += dt / 2.6; M.u.cure.value = Math.min(1, curing.t); say(`Day ${Math.min(14, 1 + Math.floor(curing.t * 14))} of 14. The earth holds everything still while the concrete hardens.`); if (curing.t >= 1) { curing = null; say('Hard enough to stand. The earth has done its work as formwork; now it can go.'); paint(); } wake(); }
  if (carting) {
    if (settled()) { carting.level = Math.max(carting.to, carting.level - Math.min(1.4, 9 * dt + 0.35)); sim.clearAbove(carting.level); }
    if (carting.level <= carting.to) { carting = null; sim.crumble(); sim.wake(); count(); settlePeople(); say('The earth is out and the floor is open. Test the spans, or go inside.'); paint(); }
  }
  if (sim.phase === 'cured' && !carting && sim.loose) {
    if (now > crumbleAt) { crumbleAt = now + 260; const fell = sim.crumble(); if (fell > 3 && hold && hold.on) say(sim.soil === 'sand' ? 'Dry sand does not hang: it runs into every space you open.' : 'That was too far to undercut: the earth above dropped.'); }
    if (!sim.run() && !hold) settlePeople();
  }
  if (verdict && now > verdict.at) { verdict = null; sim.collapse(); drawBars(); paint(); }
  if (sim.falling && settled()) { let on = true; for (let k = 0; k < 2 && on; k++) on = sim.fall(); if (!on) { settlePeople(); paint(); } }
}
function pointer() {                             // the ring under the pointer and its size in metres
  const at = !orbiting && !eye && hover && hasTool() ? (step === 5 ? aimSolid(hover) : aimGround(hover)) : null, show = !!at && !filling && !carting;
  ring.visible = show; ringLow.visible = posts.visible = show && step === 1; tip.hidden = !show; if (!show) return;
  if (step === 5) { const r = size.take / 2 * CELL; ring.position.copy(metre(...at.p)); ring.scale.setScalar(r); ring.quaternion.copy(camera.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)); tip.textContent = `${LEN(size.take * CELL)} wide`; }
  else {
    const r = step === 1 ? size.dig / 2 * CELL : 0.3, now = (G - sim.H[(at.x | 0) + (at.y | 0) * NX]) * CELL; ring.quaternion.identity(); ring.position.copy(metre(at.x, at.y, G)); ring.scale.setScalar(r);
    ringLow.position.copy(metre(at.x, at.y, G - size.depth)); ringLow.scale.setScalar(r); posts.position.copy(ring.position); posts.scale.set(r, size.depth * CELL, r);
    tip.textContent = step === 1 ? `${LEN(size.dig * CELL)} wide, ${now.toFixed(1)} of ${LEN(size.depth * CELL)} deep` : 'Pour here';
  }
  const b = canvas.getBoundingClientRect(); tip.style.transform = `translate(${Math.min(b.width - 170, hover.clientX - b.left + 16)}px, ${Math.max(4, hover.clientY - b.top - 26)}px)`;
}
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
  const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; wake(); }
  work(now, dt); const built = refresh(first ? 1e4 : LOW ? 12 : 9); moveGrains(dt);
  for (const k in view) { const d = goal[k] - view[k]; if (Math.abs(d) > 1e-4) { view[k] += d * Math.min(1, dt * 11); wake(); } }
  if (now > facts) { facts = now + 220; if (built || hold) { count(); if (!hold) paint(); } $('facts').textContent = `${sim.phase === 'cured' ? 'Open space' : 'Mould open'} ${space.toFixed(1)} m³ · Concrete ${sim.concrete.toFixed(1)} m³${sim.rebar ? ' · With steel' : ''}`; }
  if (!dirty) { if (!warmed && !hold && !playing) { warmed = true; warm(); } return; } dirty = false;
  placeCamera(); pointer();
  for (const p of people) {
    p.mesh.userData.face(PaperPeople.facing('pocket', 0.35, Math.atan2(camera.position.x - p.mesh.position.x, camera.position.z - p.mesh.position.z)));
    p.mesh.visible = !(cut.on && p.y > cut.y);
    const v = p.mesh.position.clone(); v.y += 1.95; const from = camera.position, to = v.clone().sub(from), far = to.length(); to.normalize();
    const hit = sim.ray([from.x / CELL + NX / 2, from.z / CELL + NY / 2, from.y / CELL], [to.x, to.z, to.y], cut.on ? cut.y : Infinity), hid = hit && metre(...hit.p).distanceTo(from) < far - 0.6; v.project(camera);
    p.label.hidden = !p.mesh.visible || v.z > 1 || !!eye; p.label.classList.toggle('hid', !!hid); p.label.style.transform = `translate(${(v.x + 1) / 2 * w}px, ${(1 - v.y) / 2 * h}px) translate(-50%, -100%)`;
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
  canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e); hover = e; if (playing) stop();
  if (fingers.size === 2) {                       // the second finger turns the model; a stroke that has just begun is taken back
    if (hold && performance.now() - hold.since < 250 && saved.length) { const s = step; undo(); step = s; paint(); } else if (hold) release();
    hold = null; press = null; pinch = null; return;
  }
  press = { x: e.clientX, y: e.clientY, moved: false, turn: true };
  const busy = filling || carting || curing || verdict || sim.falling;
  if (e.button === 0 && !orbiting && !busy && !e.shiftKey && hasTool()) {
    const at = step === 5 ? aimSolid(e) : aimGround(e);
    if (at) { keep(); if (step === 1) { sim.rebar = null; steelAsked = false; drawBars(); } showUse(false); hold = { on: at, e, since: performance.now() }; press.turn = false; }
  }
  wake();
});
canvas.addEventListener('pointermove', e => {
  hover = e; wake(); const was = fingers.get(e.pointerId); if (!was) return;
  if (fingers.size === 2) {
    const other = [...fingers].find(([id]) => id !== e.pointerId)[1], d = Math.hypot(e.clientX - other.clientX, e.clientY - other.clientY); if (pinch) zoom(d / pinch); pinch = d;
    orbit((e.clientX - was.clientX) / 2, (e.clientY - was.clientY) / 2);
  } else if (hold) { hold.e = e; hold.on = step === 5 ? aimSolid(e) : aimGround(e); if (step === 3 && !hold.on) stream.visible = false; }
  else if (press && press.turn) { if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) press.moved = true; if (press.moved) orbit(e.clientX - was.clientX, e.clientY - was.clientY); }
  fingers.set(e.pointerId, e);
});
function up(e) {
  if (!fingers.delete(e.pointerId)) return; pinch = null;
  if (hold) { release(); paint(); }
  else if (press && !press.moved && step === 6 && !eye && !orbiting && e.type === 'pointerup' && e.button === 0) { const h = aimSolid(e), g = h || floorPoint(e); if (g) { const s = sim.stand(...(h ? h.before : g)); placePerson(s); paint(); } }
  press = null; if (e.pointerType !== 'mouse') hover = null; wake();
}
function floorPoint(e) { const { o, d } = rayAt(e); if (d[2] >= 0) return null; const t = -o[2] / d[2], x = o[0] + d[0] * t, y = o[1] + d[1] * t; return x >= 0 && y >= 0 && x < NX && y < NY ? [x, y, 0] : null; }
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { if (!fingers.size) { hover = null; wake(); } });
canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, -14], ArrowDown: [0, 14] }[e.key]; if (k) { e.preventDefault(); orbit(...k); } else if (e.key === '+' || e.key === '=') zoom(1.15); else if (e.key === '-') zoom(0.87); });
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } });

const press1 = (id, f) => $(id).addEventListener('click', () => { if (id !== 'play' && playing) stop(); f(); });
document.querySelectorAll('.station').forEach(b => b.addEventListener('click', () => { stop(); if (filling || carting || curing || verdict || sim.falling) return; go(+b.dataset.s); }));
for (const k in MOULDS) press1(`mould-${k}`, () => fresh(k));
for (const k in SOILS) press1(`soil-${k}`, () => { if (sim.phase !== 'dig' || sim.soil === k) return; keep(); sim.soil = k; sim.wake(); M.tint(k); say({ sand: 'Dry sand rests at about 34 degrees, so a deep shaft fills itself. This is why the method needs earth that holds together.', damp: 'Damp earth stands almost upright. A narrow shaft stays open long enough to cast.', clay: 'Stiff clay stands upright and can be undercut the farthest.' }[k]); paint(); });
press1('steel', () => { if (!sim.rebar) { keep(); sim.setRebar(true); } paint(); }); press1('bare', () => { if (sim.rebar) { keep(); sim.setRebar(false); } paint(); });
press1('fill', startFill); press1('cure', startCure); press1('cart', startCart); press1('test', () => judge(true)); press1('use', () => { if (M.u.use.value) { showUse(false); paint(); } else if (!sim.falling && !verdict) judge(false); });
press1('skin', () => { look = 'skin'; M.u.skin.value = 1; showUse(false); say('The earth stays on the concrete, as at Maison Owl.'); paint(); }); press1('washed', () => { look = 'washed'; M.u.skin.value = 0; showUse(false); say('Washed grey concrete: the first intention at Maison Owl, given up once the caked surface was seen.'); paint(); });
press1('eye', () => { if (eye) { leaveEye(); say(STEPS[6]); } else enterEye(); }); press1('nobody', () => { clearPeople(); paint(); });
press1('next', () => { if (!(filling || carting || curing || verdict || sim.falling)) go(step + 1); }); press1('play', play); press1('undo', undo); press1('reset', () => fresh()); press1('orbit', () => { orbiting = !orbiting; paint(); }); press1('section', () => { setCut(!cut.on); });
const slide = (id, key, text) => { const o = $(id), f = () => { size[key] = Math.round(o.value * 10); $(`${id}-v`).textContent = text(+o.value); wake(); }; o.addEventListener('input', f); f(); };
slide('wide', 'dig', LEN); slide('deep', 'depth', LEN); slide('take', 'take', LEN); slide('floor', 'floor', v => `${v.toFixed(1)} m down`);
$('cut').addEventListener('input', e => { cut.y = +e.target.value; drawCap(); });

fresh('roof'); saved.length = 0; paint(); requestAnimationFrame(frame);
window.earthFormwork = { sim, settled, get step() { return step; }, get cost() { return slow; }, get programs() { return renderer.info.programs.length; }, get warmed() { return warmed; } };
})();
