(() => {
'use strict';
const G = ChapelGeometry, X = G.EXAMPLES, $ = id => document.getElementById(id), canvas = $('view'), { clamp, smooth, mix } = G;
const LOW = matchMedia('(pointer: coarse)').matches || innerWidth < 600, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true }); } catch (e) { $('note').textContent = 'This study needs WebGL, which this browser does not offer.'; $('wait').remove(); return; }
renderer.setClearColor(0xffffff); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.localClippingEnabled = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.05, 150), M = ChapelMaterials.make(THREE, LOW), U = M.u;
const orbit = new OrbitControls(camera, canvas);
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

const sky = new THREE.HemisphereLight(0xffffff, 0xd8cdbd, 1.75), sun = new THREE.DirectionalLight(0xfff4e2, 2.5);
sun.position.set(9, 25, 14); sun.castShadow = true; sun.shadow.mapSize.setScalar(LOW ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
const ember = new THREE.PointLight(0xff7a2a, 0, 9, 1.6); scene.add(sky, sun, sun.target, ember);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.ShadowMaterial({ opacity: 0.2 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

let dirty = true; const wake = () => { dirty = true; }, shade = () => { renderer.shadowMap.needsUpdate = true; dirty = true; };
orbit.addEventListener('change', wake);

/* ---------- section and pour: two moving planes, both cuts filled ---------- */
const FACE = V(1, 0, 0), section = new THREE.Plane(FACE.clone().negate(), 99), pour = new THREE.Plane(V(0, -1, 0), 0);
for (const m of [M.outer, M.inner]) { m.clippingPlanes = [section, pour]; m.clipShadows = true; }
const caps = [[section, pour, FACE], [pour, section, UP]].map(([mine, other, normal], i) => {
  const mat = M.cut.clone(); mat.onBeforeCompile = M.cut.onBeforeCompile; mat.customProgramCacheKey = M.cut.customProgramCacheKey;
  Object.assign(mat, { clippingPlanes: [other], stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp });
  const cap = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), mat); cap.quaternion.setFromUnitVectors(V(0, 0, 1), normal); cap.renderOrder = 2 * i + 2; cap.receiveShadow = true; cap.onAfterRender = r => r.clearStencil();
  const marks = [[THREE.BackSide, THREE.IncrementWrapStencilOp], [THREE.FrontSide, THREE.DecrementWrapStencilOp]].map(([side, op]) => new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, clippingPlanes: [mine], stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op }));
  scene.add(cap); return { cap, marks, order: 2 * i + 1 };
});

/* ---------- the building ---------- */
let g = null, shape = null, empty = true, tower = new THREE.Group(), tent = new THREE.Group(), plugs, holes, door, stale = true, todo = null, cutAt = 0; scene.add(tower, tent);
const put = (geo, mat, o = {}) => { const m = new THREE.Mesh(geo, mat); Object.assign(m, { renderOrder: 6, castShadow: true, receiveShadow: true }, o); tower.add(m); return m; };
const buffer = (pos, index) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (index) b.setIndex(index); b.computeVertexNormals(); return b; };
const flat = (ring, y) => { const s = new THREE.ShapeGeometry(new THREE.Shape(ring.map(p => new THREE.Vector2(p[0], -p[1])))); s.rotateX(-Math.PI / 2); s.translate(0, y, 0); return s; };
const wipe = group => { group.traverse(o => { if (o.geometry && o.geometry !== stick) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); group.clear(); };
const tmp = new THREE.Object3D(), MOST = 420, stick = new THREE.CylinderGeometry(0.82, 1, 1, LOW ? 7 : 10); stick.translate(0, 0.5, 0);
const glass = new THREE.MeshBasicMaterial({ color: 0xffffff, clippingPlanes: [section] }), dark = new THREE.MeshBasicMaterial({ color: 0x4d443a, clippingPlanes: [section] });
const trunks = new THREE.InstancedMesh(stick, M.trunk, MOST); Object.assign(trunks, { castShadow: true, receiveShadow: true, renderOrder: 6, frustumCulled: false }); trunks.count = 0; scene.add(trunks);
{ const r = G.random(5); for (let i = 0; i < MOST; i++) { const v = 0.86 + 0.2 * r(); trunks.setColorAt(i, new THREE.Color(v, v, v)); } }
const at3 = (s, y, d = 0) => V(g.door[0] + g.E[0] * s + g.D[0] * d, y, g.door[1] + g.E[1] * s + g.D[1] * d);   // along the wall of the door, and out of it

// the shape as an idea: one line for every trunk to come, a thin skin between them, and the tower as an empty box
const mind = new THREE.Group(), film = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 1 } },
  vertexShader: 'varying vec3 vN, vE; void main(){ vec4 e = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vE = -e.xyz; gl_Position = projectionMatrix * e; }',
  fragmentShader: 'uniform float uA; varying vec3 vN, vE; void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vE))); gl_FragColor = vec4(.70, .15, .12, uA * (.045 + .20 * f * f)); }' });
const thin = new THREE.LineBasicMaterial({ color: 0xb3261e, transparent: true, opacity: 0.4, depthWrite: false }), rim = new THREE.LineBasicMaterial({ color: 0xb3261e, transparent: true, depthWrite: false }), hull = new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.3, depthWrite: false }); scene.add(mind);
const level = new THREE.Plane(V(0, -1, 0), 999); for (const m of [thin, rim, hull]) m.clippingPlanes = [level];   // a wireframe grows with the pour
const lines = (p, mat) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const o = new THREE.LineSegments(b, mat); o.renderOrder = 5; return o; };
function idea() {
  wipe(mind); const T = g.trunks, bars = [], edge = [], skin = [], box = [], P = g.plan, foot = t => [t.foot[0], 0.02, t.foot[1]], head = t => [t.head[0], t.h, t.head[1]];
  T.forEach((t, i) => { bars.push(...foot(t), ...head(t)); const u = T[i + 1]; if (!u) return; edge.push(...foot(t), ...foot(u), ...head(t), ...head(u)); skin.push(...foot(t), ...foot(u), ...head(u), ...foot(t), ...head(u), ...head(t)); });
  P.forEach((a, i) => { const b = P[(i + 1) % P.length]; box.push(a[0], 0.02, a[1], b[0], 0.02, b[1], a[0], 0, a[1], a[0], g.H, a[1], a[0], g.H, a[1], b[0], g.H, b[1]); });
  const s = new THREE.Mesh(buffer(skin), film); s.renderOrder = 4; mind.film = s; mind.add(s, lines(bars, thin), lines(edge, rim), mind.box = lines(box, hull));
}

// a new shape: only the tent and the floor plan at once; the tower is cast when a later step needs it
function raise(next) {
  g = next; stale = true; todo = null; empty = false; wipe(tent); idea();
  const eye = g.outline(g.H); g.over = [0, 1].map(k => eye.reduce((s, q) => s + q[k], 0) / eye.length); g.gap = Math.abs(eye.reduce((s, a, i) => { const b = eye[(i + 1) % eye.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);
  // cut from the door to the opening, on the side that leaves the curve of the passage standing
  const c = [g.over[0] - g.door[0], g.over[1] - g.door[1]], l = Math.hypot(...c), m = g.at(0.4), bow = (m[0] - g.door[0]) * -c[1] + (m[1] - g.door[1]) * c[0]; let f = [-c[1] / l, c[0] / l];
  if (bow > 0.05 * l || (Math.abs(bow) <= 0.05 * l && f[0] * g.E[0] + f[1] * g.E[1] < 0)) f = [-f[0], -f[1]];
  FACE.set(f[0], 0, f[1]); section.normal.copy(FACE).negate(); cutAt = f[0] * g.door[0] + f[1] * g.door[1]; caps[0].cap.quaternion.setFromUnitVectors(V(0, 0, 1), FACE);
  const da = Math.atan2(g.D[0], g.D[1]); let df = Math.atan2(f[0], f[1]) - da; df -= Math.round(df / 6.2832) * 6.2832; g.hand = Math.sign(df) || 1; g.az = da; g.face = da + df;
  // light from between the door and the cut
  const s = Math.max(g.H / 12, g.reach / 6.2, 0.7), a = da + df * 0.5; sun.target.position.set(g.centre[0], 0, g.centre[1]); sun.position.set(g.centre[0] + Math.sin(a) * 16.6, 25, g.centre[1] + Math.cos(a) * 16.6).sub(sun.target.position).multiplyScalar(s).add(sun.target.position);
  Object.assign(sun.shadow.camera, { left: -13 * s, right: 13 * s, top: 13 * s, bottom: -13 * s, far: 60 * s }); sun.shadow.camera.updateProjectionMatrix(); g.scale = s;
  U.uH.value = g.H; U.uRoom.value.set(g.room[0], 0, g.room[1]); U.uDoor.value.set(g.door[0], 1, g.door[1]); ember.position.set(g.room[0], 0.9, g.room[1]);
  // the plan of the tower, drawn on the ground
  tent.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(g.plan.map(p => V(p[0], 0.02, p[1]))), new THREE.LineBasicMaterial({ color: 0x111111 })));
  people[0].m.position.copy(at3(-0.15, 0, 3.1)); people[0].turn = 3 + da; people[1].m.position.copy(at3(g.hand * 4.6, 0, 2.6)); people[1].turn = 0.5 + da; people[2].turn = 0.6 + da; people[2].m.position.set(g.room[0] + 0.25, 0.02, g.room[1] + 0.2);
  apply();
}
// the tower in parts, so that it can be made ready bit by bit while nobody is waiting; a step that needs it sooner makes the rest at once
const PARTS = [() => {
  wipe(tower); const s = G.solid(THREE, g, LOW ? 12 : 20), outer = buffer(s.outer), inner = buffer(s.inner.pos, s.inner.index); inner.setAttribute('aId', new THREE.Float32BufferAttribute(s.inner.id, 1));
  g.walls = [put(outer, M.outer), put(inner, M.inner)];
  g.marks = caps.map(c => c.marks.flatMap(m => [outer, inner].map(b => put(b, m, { renderOrder: c.order, castShadow: false }))));
}, () => {
  g.floor = put(flat(g.outline(0), 0.01), M.floor, { castShadow: false });
  const T = G.ties(g); plugs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.024, 8, 6), glass, T.length); holes = new THREE.InstancedMesh(new THREE.CircleGeometry(0.03, 10), dark, T.length);
  T.forEach((t, i) => { tmp.scale.setScalar(1); tmp.rotation.set(0, 0, 0); tmp.position.set(t.in[0], t.y, t.in[1]); tmp.updateMatrix(); plugs.setMatrixAt(i, tmp.matrix);
    tmp.position.set(t.out[0] + t.n[0] * 0.006, t.y, t.out[1] + t.n[1] * 0.006); tmp.rotation.y = Math.atan2(t.n[0], t.n[1]); tmp.updateMatrix(); holes.setMatrixAt(i, tmp.matrix); });
  for (const m of [plugs, holes]) { m.renderOrder = 6; m.frustumCulled = false; tower.add(m); } g.ties = T.length;
  // a three-cornered steel leaf, hinged on its left foot
  const w = 2 * G.DOOR_W, leaf = new THREE.Shape([[0.03, 0.02], [w - 0.03, 0.02], [w / 2, G.DOOR_H - 0.08]].map(p => new THREE.Vector2(...p)));
  door = put(new THREE.ExtrudeGeometry(leaf, { depth: 0.05, bevelEnabled: false }), M.steel); door.position.copy(at3(-G.DOOR_W, 0, 0.01));
}, () => frame3(), () => field(), () => kindle()];
function cast(some) { if (!todo) todo = [...PARTS]; do todo.shift()(); while (todo.length && !some); if (!todo.length) stale = false; }

/* ---------- boards, one lift high, and the lifts to come ---------- */
const boards = new THREE.Group(), lifts = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x9a8f80, transparent: true, opacity: 0.6 })); lifts.frustumCulled = false; scene.add(boards, lifts);
function frame3() {
  wipe(boards); boards.position.set(g.centre[0], 0, g.centre[1]); const P = g.plan, n = P.length, line = [];
  P.forEach((a, i) => { const b = P[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]), side = new THREE.Group();
    for (let k = 1; k <= g.layers; k++) line.push(a[0], k * G.LIFT, a[1], b[0], k * G.LIFT, b[1]); line.push(a[0], 0, a[1], a[0], g.H, a[1]);
    const add = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.board); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.renderOrder = 6; side.add(m); };
    side.position.set((a[0] + b[0]) / 2 - g.centre[0], 0, (a[1] + b[1]) / 2 - g.centre[1]); side.rotation.y = Math.atan2(a[1] - b[1], b[0] - a[0]);
    add(len + 0.1, 0.75, 0.04, 0, 0.3, 0.03); for (const y of [0.1, 0.52]) add(len + 0.35, 0.09, 0.09, 0, y, 0.095); for (let k = 0, m = Math.max(1, Math.round(len / 1.1)); k <= m; k++) add(0.08, 0.95, 0.07, (k / m - 0.5) * (len - 0.2), 0.36, 0.175);
    boards.add(side); });
  lifts.geometry.dispose(); lifts.geometry = new THREE.BufferGeometry(); lifts.geometry.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
}

/* ---------- smoke, sparks and grass ---------- */
const N = LOW ? 70 : 130, rnd = G.random(3), puff = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.5, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const smoke = Array.from({ length: N }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0x77736e, transparent: true, depthWrite: false })); s.renderOrder = 9; s.userData = { p: rnd(), a: rnd() * 6.28, r: Math.sqrt(rnd()), k: 0.7 + rnd() * 0.6 }; s.visible = false; scene.add(s); return s; });
const sparks = Array.from({ length: LOW ? 26 : 50 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xff6a1a, transparent: true, depthWrite: false, blending: THREE.NormalBlending })); s.renderOrder = 8; s.userData = { a: rnd() * 6.28, r: Math.sqrt(rnd()), p: rnd() * 6.28, y: rnd() }; s.visible = false; scene.add(s); return s; });
// flames are cards along the trunks that turn to the eye; each burns while the fire front passes it
const flames = new THREE.Mesh(new THREE.InstancedBufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uFront: U.uFront, uClock: U.uClock, uH: U.uH, uFire: { value: 0 } },
  vertexShader: `attribute vec3 aAt; attribute vec2 aSeed; uniform float uFront, uClock, uH, uFire; varying vec2 vU; varying float vS, vL;
    void main(){ float d = uFront - aAt.y / uH, low = 1. - smoothstep(.05, .30, aAt.y / uH); vL = uFire * smoothstep(-.03, .05, d) * mix(1. - smoothstep(.16, .50, d), 1., low * .8); vS = aSeed.x; vU = vec2(position.x * 2., position.y);
      vec3 to = cameraPosition - aAt; vec3 side = normalize(vec3(to.z, 0., -to.x)); float s = (.55 + .75 * aSeed.y) * sqrt(vL), y = position.y;
      vec3 p = aAt + side * (position.x * .62 * s + y * y * .22 * s * sin(uClock * 3.1 + aSeed.x * 40.)) + vec3(0., (y - .12) * 1.75 * s, 0.);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
  fragmentShader: `uniform float uClock; varying vec2 vU; varying float vS, vL;
    float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main(){ vec2 q = vec2(vU.x * 1.6 + vS * 31., vU.y * 2.4 - uClock * (1.7 + vS)); float t = n(q) * .65 + n(q * 2.3) * .35, w = (1. - vU.y) * smoothstep(0., .16, vU.y);
      float f = smoothstep(.0, .55, w * 1.25 - abs(vU.x) * .85 - (1. - t) * .42) * vL; if (f < .01) discard;
      vec3 c = mix(vec3(.85, .13, .01), vec3(1., .52, .10), smoothstep(.15, .6, f)); c = mix(c, vec3(1., .88, .55), smoothstep(.65, 1., f)); gl_FragColor = vec4(c * f * .8, 1.); }` }));
{ const q = new THREE.PlaneGeometry(1, 1); q.translate(0, 0.5, 0); flames.geometry.index = q.index; flames.geometry.setAttribute('position', q.attributes.position); } flames.frustumCulled = false; flames.renderOrder = 8; flames.visible = false; scene.add(flames);
// sparks thrown out of the opening
const jet = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uClock: U.uClock, uH: U.uH, uRoom: U.uRoom, uOver: { value: V(0, 0, 0) }, uBurst: { value: 0 }, uPix: { value: 1 } },
  vertexShader: `attribute vec4 aSeed; uniform float uClock, uH, uBurst, uPix; uniform vec3 uRoom, uOver; varying float vA;
    void main(){ float a = fract(aSeed.x + uClock * (.22 + .20 * aSeed.y)), y = a * (uH + 5.5), k = min(1., y / uH), o = max(0., y - uH), r = mix(1., .12, k) + o * (.10 + .30 * aSeed.w), t = aSeed.z * 6.283 + sin(uClock + aSeed.x * 9.) * .4;
      vec3 p = vec3(mix(uRoom.xz, uOver.xz, k), 0.).xzy; p += vec3(cos(t) * r + o * o * .05, y, sin(t) * r); vA = uBurst * (1. - smoothstep(.55, 1., a)) * (.5 + .5 * sin(uClock * 9. + aSeed.y * 50.));
      vec4 e = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e; gl_PointSize = uPix * (.09 + .15 * aSeed.w * aSeed.w) / -e.z; }`,
  fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .55, .18) * vA * smoothstep(1., .05, d) * 2.2, 1.); }' }));
{ const s = [], n = LOW ? 160 : 380; for (let i = 0; i < n * 4; i++) s.push(rnd()); jet.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Array(n * 3).fill(0), 3)); jet.geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(s, 4)); } jet.frustumCulled = false; jet.renderOrder = 9; jet.visible = false; scene.add(jet);
// the line that was drawn, now a fuse; light spilling from the door; and the first light of the morning
const add2 = (o, order) => { Object.assign(o, { renderOrder: order, visible: false, frustumCulled: false }); scene.add(o); return o; }, lit = o => ({ map: puff, color: 0xff7a22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o });
const fuse = add2(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(lit({ map: null, color: 0xff5a14, depthTest: false, side: THREE.DoubleSide }))), 10), head = add2(new THREE.Sprite(new THREE.SpriteMaterial(lit({ color: 0xffa040, depthTest: false }))), 11);
const spill = add2(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial(lit())), 7), mouth = add2(new THREE.Sprite(new THREE.SpriteMaterial(lit())), 8), crown = add2(new THREE.Sprite(new THREE.SpriteMaterial(lit())), 8);
const beam = add2(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uH: U.uH, uA: { value: 0 } }, vertexShader: 'varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uA, uH; varying float vY; void main(){ gl_FragColor = vec4(vec3(1., .90, .74) * uA * (.05 + .22 * vY / uH), 1.); }' })), 8);
function kindle() {
  const at = [], seed = [], r = G.random(21), n = LOW ? 200 : 460; for (let i = 0; i < n; i++) { const t = g.trunks[Math.floor(r() * g.trunks.length)], k = Math.pow(r(), 1.25) * 0.96, d = r() < 0.65 ? 0.16 : -0.2; at.push(mix(t.foot[0], t.head[0], k) + t.out[0] * d, k * t.h, mix(t.foot[1], t.head[1], k) + t.out[1] * d); seed.push(r(), r()); }
  // the last of them stand in the opening
  for (let i = n - (LOW ? 14 : 26); i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * g.open * g.half * 0.9; at.splice(3 * i, 3, g.over[0] + Math.cos(a) * d, g.H * (0.97 + 0.07 * r()), g.over[1] + Math.sin(a) * d); seed[2 * i + 1] = 0.8 + 0.5 * r(); }
  flames.geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 3)); flames.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 2)); flames.geometry.instanceCount = n;
  const f = [], S = 60; for (let i = 0; i < S; i++) { const [a, b] = [i / S, (i + 1) / S].map(t => { const u = 0.77 * t, c = g.at(u), m = g.side(u); return [[c[0] + m[0] * 0.05, 0.05, c[1] + m[1] * 0.05], [c[0] - m[0] * 0.05, 0.05, c[1] - m[1] * 0.05]]; }); f.push(...a[0], ...a[1], ...b[0], ...a[1], ...b[1], ...b[0]); }
  fuse.geometry.dispose(); fuse.geometry = buffer(f); jet.material.uniforms.uOver.value.set(g.over[0], 0, g.over[1]);
  const eye = g.outline(g.H), low = p => [g.room[0] + (p[0] - g.over[0]) * 1.5, 0.03, g.room[1] + (p[1] - g.over[1]) * 1.5], b = []; eye.forEach((p, i) => { const q = eye[(i + 1) % eye.length], a = [p[0], g.H, p[1]], c = [q[0], g.H, q[1]]; b.push(...a, ...low(p), ...c, ...c, ...low(p), ...low(q)); });
  beam.geometry.dispose(); beam.geometry = buffer(b); spill.position.copy(at3(0, 0.02, 0.9)); spill.rotation.y = g.az; spill.scale.set(3.4, 1, 5.2); mouth.position.copy(at3(0, 0.9, 0.12)); mouth.scale.set(2.2, 3, 1); crown.position.set(g.over[0], g.H + 0.7, g.over[1]); crown.scale.set(4.5, 5.5, 1);
}
const grass = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xb09a62, transparent: true, opacity: 0.75 }));
grass.frustumCulled = false; scene.add(grass);
function field() {
  const p = [], r = G.random(9), P = g.plan; for (let i = 0; i < (LOW ? 4000 : 11000); i++) {
    const a = r() * 6.283, d = g.reach * 0.6 + 14.5 * Math.pow(r(), 0.9), x = g.centre[0] + d * Math.cos(a), z = g.centre[1] + d * Math.sin(a), h = 0.25 + 0.4 * r(); let off = d > g.reach + 2.6 ? 9 : G.beyond([x, z], P);
    const s = (x - g.door[0]) * g.E[0] + (z - g.door[1]) * g.E[1], o = (x - g.door[0]) * g.D[0] + (z - g.door[1]) * g.D[1];
    if (off < 0.5 + 2 * r() || (o > 0 && Math.abs(s + 0.12 * o) < 0.8 + 0.5 * r())) continue; p.push(x, 0, z, x + (r() - 0.3) * 0.18, h, z + (r() - 0.5) * 0.18); }
  grass.geometry.dispose(); grass.geometry = new THREE.BufferGeometry(); grass.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}

/* ---------- people: the folded paper figures of this website ---------- */
const people = [['walker', -2.6, 4.2, 2.6], ['family', 4.1, 6.4, 0.5], ['pocket', 0, 0, 0.6]].map(([name, x, z, turn]) => { const m = PaperPeople.mesh(THREE, name, turn); m.position.set(x, 0, z); m.visible = false; m.traverse(o => { o.renderOrder = 6; }); scene.add(m); return { m, name, turn }; });
{ const inside = people[2].m; inside.children[2].visible = false; for (const o of inside.children.slice(0, 2)) o.material.color.setScalar(0.72); }

/* ---------- timber: a frame of leaning pairs, then every gap filled, all from above; the movement itself is worked out in geometry.js ---------- */
const TIME = [0, 2, 8, 2.5, 9, 14, 4.5, 3];
function plot() { if (g.stack) return; g.stack = G.raising(g); }
const standing = () => step === 1 ? g.trunks.length : (plot(), g.stack.standing(clamp(T - 1))), way = V(0, 0, 0);
function erect(t, i, now) { const q = g.stack.pose(i, now); tmp.position.set(...q.p); tmp.quaternion.setFromUnitVectors(UP, way.set(...q.v).normalize()); { const w = q.s > 0 ? t.r * Math.min(1, q.s * 8) : 0; tmp.scale.set(w, w && q.len, w); }; tmp.updateMatrix(); }

/* ---------- time: everything on screen follows from T, so every step runs both ways ---------- */
let T = 1, step = 1, cut = false, wire = false, within = false, inner = 0, last = {}, line = null;
const ease = t => t * t * (3 - 2 * t);
const days = () => clamp(Math.ceil((T - 3) * g.layers - 1e-6), 0, g.layers);
const NIGHT = new THREE.Color(0x0e1219), WHITE = new THREE.Color(0xffffff), DAY = new THREE.Color(0xfff4e2), MOON = new THREE.Color(0x9db4dc), HOLE = new THREE.Color(0x4d443a), HOT = new THREE.Color(0xff8a35), back = new THREE.Color();
// the fire as a story, all from one number between 0 and 1: dusk, fuse, climb, burst, three weeks of embers, morning
const fireDay = f => f < 0.62 ? 1 : Math.min(21, 1 + Math.floor(21 * (f - 0.62) / 0.26));
function story(f) {
  const x = clamp((f - 0.62) / 0.26), sun = x > 0 && x < 1 ? 0.5 - 0.5 * Math.cos(x * 6.2832 * 3) : 0;
  return { dark: smooth(0, 0.09, f) * (1 - smooth(0.88, 0.99, f)) * (1 - 0.6 * sun), run: ease(clamp((f - 0.08) / 0.15)), fuse: smooth(0.07, 0.1, f) * (1 - smooth(0.24, 0.34, f)), open: ease(clamp((f - 0.23) / 0.13)),
    front: f <= 0.21 ? -1 : f < 0.44 ? 1.1 * (f - 0.21) / 0.23 : f < 0.69 ? 1.1 + 0.25 * (f - 0.44) / 0.16 : 9, blaze: smooth(0.21, 0.27, f) * (1 - smooth(0.56, 0.68, f)), burst: smooth(0.40, 0.48, f) * (1 - smooth(0.58, 0.70, f)), coal: smooth(0.36, 0.52, f) * (1 - smooth(0.82, 0.92, f)), smoke: smooth(0.28, 0.42, f) * (1 - smooth(0.86, 1, f)), morning: smooth(0.88, 1, f) };
}
function light(s) {
  renderer.setClearColor(back.copy(WHITE).lerp(NIGHT, s.dark)); sky.intensity = mix(1.75, 3.2, inner) * (1 - 0.86 * s.dark); sun.intensity = 2.5 * (1 - 0.88 * s.dark); sun.color.copy(DAY).lerp(MOON, s.dark); box.classList.toggle('night', s.dark > 0.5);
}
function apply() {
  grid.visible = step < 3; tent.visible = step < 4; people[0].m.visible = step < 3;
  const s = story(empty || T >= 5 ? 1 : clamp(T - 4)); light(s); mind.visible = !empty && (step < 3 || wire);
  if (empty) { trunks.count = 0; for (const o of [tower, boards, lifts, grass, beam, caps[0].cap, caps[1].cap, people[1].m, people[2].m]) o.visible = false; marks(); facts(); shade(); return; }
  if (step === 2) plot();
  if (mind.visible) { const x = step > 2, k = step === 2 ? 1 - smooth(0.3, 1, T - 1) : 1, h = clamp(T - 3) * g.H; mind.scale.y = Math.max(1e-3, ease(clamp(T))); film.uniforms.uA.value = k; thin.opacity = 0.4 * k; rim.opacity = k; mind.box.visible = step !== 2; level.constant = x && h > 0 && h < g.H ? h : 999;
    for (const m of [thin, rim]) m.color.setHex(x ? 0xe07a1f : 0xb3261e); hull.color.setHex(x ? 0x2f7fd6 : 0x111111); hull.opacity = x ? 1 : 0.3; mind.film.visible = !x; }
  if (stale && T > 2) cast(); tower.visible = T > 2 && !stale; trunks.count = step === 1 ? 0 : Math.min(g.trunks.length, MOST);
  const form = clamp(T - 2), y = clamp(T - 3) * g.H, fire = clamp(T - 4), fit = clamp(T - 5), live = clamp(T - 6), built = step === 1 ? 1 : clamp(T - 1);
  // trunks: one after another, later charred, thinner and gone
  const char = smooth(0.25, 0.55, fire), gone = smooth(0.66, 0.9, fire), q = new THREE.Quaternion(), d = V(0, 0, 0);
  const still = `${built}|${char}|${gone}`; if (step > 1 && (still !== last.still || g !== last.g)) { last.still = still; last.g = g; g.trunks.forEach((t, i) => {
    if (built < 1) { if (i < MOST) { erect(t, i, built); trunks.setMatrixAt(i, tmp.matrix); } return; }
    const chamber = !t.pass, k = chamber ? 1.045 : 1;
    d.set((t.head[0] - t.foot[0]) * k, t.h * k, (t.head[1] - t.foot[1]) * k); const l = d.length(); q.setFromUnitVectors(UP, d.normalize());
    const down = clamp(gone * 1.4 - t.id * 0.4), r = t.r * (1 - 0.45 * char) * (down < 1 ? 1 : 0);
    tmp.position.set(t.foot[0], 0, t.foot[1]); tmp.quaternion.copy(q); tmp.scale.set(Math.max(1e-4, r), Math.max(1e-4, l * (1 - down)), Math.max(1e-4, r)); tmp.updateMatrix(); if (i < MOST) trunks.setMatrixAt(i, tmp.matrix);
  }); trunks.instanceMatrix.needsUpdate = true; }
  trunks.visible = gone < 1 && T > 0 && !(wire && (step === 3 || step === 4));
  U.uFront.value = T >= 5 ? 9 : s.front; U.uEdge.value = s.blaze; U.uCoal.value = T < 5 ? s.coal : 0; tale = s;
  if (stale) { U.uChar.value = 0; ember.intensity = 0; for (const o of [boards, lifts, grass, beam, caps[0].cap, caps[1].cap, people[1].m, people[2].m]) o.visible = false; marks(); facts(); shade(); return; }
  // concrete
  pour.constant = y >= g.H ? 99 : y; const solid = y > 0.001 && !wire; section.constant = cut ? cutAt - 0.1 + (step === 5 && T < 5 ? (1 - s.open) * g.reach * 2.1 : 0) : 999;
  g.walls.forEach(m => { m.visible = solid; }); g.marks[0].forEach(m => { m.visible = solid && cut; }); g.marks[1].forEach(m => { m.visible = solid && y < g.H; });
  caps[0].cap.visible = solid && cut; caps[0].cap.position.copy(FACE).multiplyScalar(section.constant); caps[1].cap.visible = solid && y < g.H; caps[1].cap.position.y = y;
  U.uPour.value = y < g.H ? y : 99; U.uChar.value = char; U.uLead.value = fit * Math.max(1, (g.len + 1) / 6.5); U.uOpen.value = y < g.H ? 0.8 * (1 - y / g.H) + (cut ? 0.2 : 0) : cut ? 0.42 : 0;
  U.uDim.value = mix(0.13, 0.5, inner);   // eyes adapt to the dark, see light()
  // boards climb with the pour and leave before the fire
  const off = smooth(0, 0.08, fire); boards.visible = form > 0 && off < 1 && !wire; boards.position.y = Math.max(0, Math.min(g.H - 0.5, Math.floor(y / 0.5 + 1e-6) * 0.5)); boards.scale.set(1 + off * 0.12, Math.max(1e-3, ease(form)), 1 + off * 0.12);
  lifts.visible = form > 0 && off < 1; lifts.scale.y = Math.max(1e-3, ease(form)); lifts.material.opacity = 0.6 * (1 - off);
  // finish
  const shown = smooth(0.45, 0.9, fit); plugs.visible = shown > 0; plugs.count = Math.round(shown * g.ties); holes.visible = off > 0.6; { const k = T < 5 ? Math.max(s.blaze, s.coal * 0.6) : 0; dark.color.copy(HOLE).lerp(HOT, k); }
  beam.material.uniforms.uA.value = T > 4 && !within ? s.morning * (1 - 0.35 * fit) : 0; beam.visible = beam.material.uniforms.uA.value > 0.01 && cut;
  if (wire) plugs.visible = holes.visible = beam.visible = false;
  door.visible = fit > 0.3; door.rotation.y = g.az - mix(0.02, 1.25, smooth(0.6, 1, fit)); 
  // life
  grass.visible = live > 0; grass.scale.y = Math.max(1e-3, ease(live)); people.forEach((p, i) => { p.m.visible = (live > 0.25 + 0.2 * i && !(within && i === 2) && (i < 2 || cut)) || (!i && step < 3); }); marks();
  facts(); shade();
}
let tale = story(1);
function burn(now) {
  const s = tale, t = now / 1000, on = !empty && !stale && T > 4 && T < 5; if (!on && !last.fire) return false; last.fire = on; U.uClock.value = t % 1000;
  const beat = 1 + 0.16 * Math.sin(t * 7) + 0.12 * Math.sin(t * 11.3), heat = on ? s.blaze * beat + s.coal * 0.2 * (1 + 0.4 * Math.sin(t * 1.3)) : 0, R = g.half * 0.8, H = g.H;
  ember.intensity = heat * 90; ember.distance = H * 1.4; ember.position.y = 0.9 + clamp(s.front, 0, 1) * H * 0.35;
  flames.visible = on && s.blaze > 0.01; flames.material.uniforms.uFire.value = s.blaze; jet.visible = on && s.burst > 0.01; jet.material.uniforms.uBurst.value = s.burst; jet.material.uniforms.uPix.value = canvas.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  const u = 0.77 * s.run, c = g.at(u); fuse.visible = head.visible = on && s.fuse > 0.01; fuse.geometry.setDrawRange(0, Math.floor(s.run * 60) * 6); fuse.material.opacity = s.fuse * 0.9; head.position.set(c[0], 0.15, c[1]); head.scale.setScalar((0.9 + 0.8 * s.run) * beat); head.material.opacity = s.fuse;
  const glow = Math.max(s.blaze * 0.8 * beat, s.coal * 0.35, s.fuse * 0.5 * (1 - s.run)); spill.visible = mouth.visible = on && glow > 0.01; spill.material.opacity = glow * 0.65; mouth.material.opacity = glow * 0.55; crown.visible = on && s.burst > 0.01; crown.material.opacity = s.burst * 0.6 * beat;
  for (const p of smoke) { const d = p.userData, a = (d.p + t * 0.075 * d.k) % 1, y = 0.6 + a * (H + 6), k = Math.min(1, y / H), over = Math.max(0, y - H), c = [mix(g.room[0], g.over[0], k), mix(g.room[1], g.over[1], k)], r = d.r * (mix(R, 0.28, k) + over * 0.2);
    p.visible = on && s.smoke > 0.01; p.position.set(c[0] + Math.cos(d.a + a * 3) * r + over * over * 0.09, y, c[1] + Math.sin(d.a + a * 3) * r - over * over * 0.03); p.scale.setScalar(0.7 + over * 0.6 + 0.5 * (1 - k));
    p.material.color.setRGB(mix(0.18, 0.7, s.blaze * (1 - 0.13 * over)), mix(0.17, 0.27, s.blaze * (1 - 0.13 * over)), 0.16); p.material.opacity = s.smoke * (0.16 + 0.2 * s.burst + 0.14 * (1 - s.blaze)) * smooth(0, 0.08, a) * (1 - smooth(0.72, 1, a)); }
  // while the fuse runs the sparks fly from its head; later they lie on the floor of the room
  const fly = s.fuse > 0.5; for (const p of sparks) { const d = p.userData, q = (d.y + t * 1.6 + d.p) % 1; p.visible = on && (fly ? s.run > 0.01 : s.coal > 0.01 || s.blaze > 0.01); p.material.depthTest = !fly;
    if (fly) { p.position.set(c[0] + Math.cos(d.a) * q * 0.9 * d.r, 0.1 + 1.5 * q * d.r - 1.3 * q * q, c[1] + Math.sin(d.a) * q * 0.9 * d.r); p.scale.setScalar(0.12 * (1 - q) + 0.02); p.material.opacity = 1 - q; }
    else { p.position.set(g.room[0] + Math.cos(d.a) * d.r * R, 0.08 + 0.25 * d.y, g.room[1] + Math.sin(d.a) * d.r * R); p.scale.setScalar(0.2 + 0.2 * d.y); p.material.opacity = Math.max(s.blaze, s.coal) * (0.55 + 0.4 * Math.sin(t * 3 + d.p)); } }
  return on;
}

/* ---------- views ---------- */
// One camera for all steps: it keeps the direction the visitor gave it, and moves only when something would fall out of the picture
// or when the open side of the section would be turned away
const START = 0.62, HIGH = 0.36, probe = new THREE.PerspectiveCamera(), around = a => a - Math.round(a / 6.2832) * 6.2832;
const sight = () => { const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target)); return { az: s.theta, el: Math.PI / 2 - s.phi }; };
const toCut = az => { const d = around(az - g.face); return g.face + clamp(d, -0.6, 0.6); };
const whole = () => [...g.plan.flatMap(p => [V(p[0], 0, p[1]), V(p[0], g.H, p[1])]), V(g.over[0], g.H + 2.4, g.over[1]), at3(0, 0, 1)];
const seen = () => { camera.updateMatrixWorld(); return whole().every(p => { p.project(camera); return Math.abs(p.x) < 0.985 && Math.abs(p.y) < 0.985 && p.z < 1; }); };
function frameUp(az, el) {
  const pts = whole();
  const h = canvas.clientHeight || 1, low = -0.94, high = 1 - 2 * ($('reset').getBoundingClientRect().height + 20 + ($('facts').parentElement.offsetTop < h / 2 && innerWidth > 760 ? 6 : 0)) / h, side = 0.93, to = V(g.centre[0], g.H * 0.45, g.centre[1]), pos = V(0, 0, 0); let far = 30;
  const dir = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), across = V(Math.cos(az), 0, -Math.sin(az)), tall = Math.tan(32 * Math.PI / 360);
  probe.fov = 32; probe.aspect = camera.aspect; probe.updateProjectionMatrix();
  for (let k = 0; k < 24; k++) {
    pos.copy(dir).multiplyScalar(far).add(to); probe.position.copy(pos); probe.lookAt(to); probe.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const p of pts) { const q = p.clone().project(probe); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    to.y += ((y0 + y1) / 2 - (low + high) / 2) * far * tall / Math.cos(el); to.addScaledVector(across, (x0 + x1) / 2 * far * tall * camera.aspect); far *= 1 + 0.8 * (Math.max((x1 - x0) / (2 * side), (y1 - y0) / (high - low)) - 1); far = clamp(far, 8, 85);
  }
  return { to, pos: dir.multiplyScalar(far).add(to) };
}
let fly = null;
function glide(to, pos, quick, secs = 1.5) {
  if (quick || CALM) { fly = null; inner = 0; outside(); camera.position.copy(pos); orbit.target.copy(to); orbit.update(); wake(); return; }
  const A = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target)), B = new THREE.Spherical().setFromVector3(pos.clone().sub(to));
  fly = { t: 0, secs, A, B, dt: around(B.theta - A.theta), from: orbit.target.clone(), to };
}
const ground0 = quick => glide(V(0, 0, 0), V(0, Math.sin(START), Math.cos(START)).multiplyScalar(27 * Math.max(1, 1.02 / camera.aspect)), quick);
function look(quick, high) {
  if (empty) return ground0(quick);
  const s = fly && fly.B ? { az: fly.B.theta, el: Math.PI / 2 - fly.B.phi } : sight(), az = cut || high ? toCut(s.az) : s.az, el = high ? Math.min(s.el, high) : clamp(s.el, 0.02, 1.5);
  if (!quick && !high && Math.abs(around(az - s.az)) < 0.01 && !fly && seen()) return;
  const f = frameUp(az, el); glide(f.to, f.pos, quick);
}
function outside() { orbit.minDistance = 6; orbit.maxDistance = 90; orbit.maxPolarAngle = 1.55; orbit.minPolarAngle = 0; orbit.rotateSpeed = 0.8; orbit.enablePan = false; orbit.enableZoom = true; camera.fov = 32; camera.updateProjectionMatrix(); }
// from outside round to the door, along the narrow way, and then the look up; backwards on the way out
let walk = null;
const syncEye = () => { $('eye').classList.toggle('active', within); $('eye').setAttribute('aria-pressed', within); $('eye').textContent = within ? 'Step outside' : 'Stand inside'; };
const upward = () => { const d = V(g.door[0] - g.room[0], 0, g.door[1] - g.room[1]).normalize(); d.y = 1.9; return d.normalize(); };
function pace(p) {
  const { S, T0 } = walk, front = at3(0, 1.6, 3.4), c = T0, F = new THREE.Spherical().setFromVector3(front.clone().sub(c)), pos = V(0, 0, 0), aim = V(0, 0, 0), up = upward();
  if (p < 0.42) { const k = ease(p / 0.42); pos.setFromSpherical(new THREE.Spherical(mix(S.radius, F.radius, k), mix(S.phi, F.phi, k), S.theta + around(F.theta - S.theta) * k)).add(c); aim.copy(c).sub(pos).normalize().lerp(at3(0, 1.5, -1).sub(pos).normalize(), smooth(0.2, 1, k)).normalize(); }
  else { const w = smooth(0.42, 0.9, p), long = 3.4 + 0.77 * g.len, on = s => { if (s < 3.4) return at3(0, 1.6, 3.4 - s); const q = g.at((s - 3.4) / g.len); return V(q[0], 1.6, q[1]); }; const s = w * long; pos.copy(on(s)); aim.copy(on(Math.min(s + 1.2, long + 1.2))).sub(pos).normalize().lerp(up, smooth(0.8, 1, p)).normalize(); }
  camera.fov = mix(32, 78, smooth(0.3, 0.62, p)); inner = smooth(0.5, 0.75, p); return { pos, aim };
}
function settle(on) {
  walk = null; const e = V(g.room[0], 1.6, g.room[1]); inner = on ? 1 : 0;
  if (on) { orbit.minDistance = 0; orbit.maxDistance = 1; orbit.minPolarAngle = 0.03; orbit.maxPolarAngle = 3.1; orbit.rotateSpeed = -0.45; orbit.enableZoom = false; camera.fov = 78; camera.updateProjectionMatrix(); camera.position.copy(e); orbit.target.copy(e).addScaledVector(upward(), 0.02); }
  orbit.enabled = true; orbit.update(); if (!on) cut = step === 5 || step === 6; apply();
}
function stand(on, quick) {
  if (walk && !quick) { walk.on = within = on; syncEye(); apply(); return; }
  const was = within; within = on; syncEye(); note(); fly = null;
  if (on) { cut = wire = false; syncWire(); const S = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target)); last.out = { S, T0: orbit.target.clone() }; }
  if (quick || CALM) { settle(on); if (!on) { outside(); const o = last.out; if (o) { camera.position.setFromSpherical(o.S).add(o.T0); orbit.target.copy(o.T0); orbit.update(); } } return; }
  if (!on && !was) return; walk = { ...last.out, on, p: on ? 0 : 1, dir: camera.getWorldDirection(V(0, 0, 0)) }; orbit.enabled = false; apply();
}
function stroll(dt) {
  walk.p = clamp(walk.p + dt / (walk.on ? 6 : -3.5)); const { pos, aim } = pace(walk.p), k = 1 - Math.exp(-dt * 5); walk.dir.lerp(aim, k).normalize(); camera.position.copy(pos); camera.up.set(0, 1, 0); camera.lookAt(pos.clone().add(walk.dir)); camera.updateProjectionMatrix(); light(tale); U.uDim.value = mix(0.13, 0.5, inner); wake();
  if (walk.on ? walk.p >= 1 && walk.dir.angleTo(aim) < 0.01 : walk.p <= 0 && walk.dir.angleTo(aim) < 0.004) { const { on, S, T0 } = walk; if (!on) { outside(); camera.position.setFromSpherical(S).add(T0); orbit.target.copy(T0); } settle(on); }
}

/* ---------- words ---------- */
// the picture speaks for itself; a line of text appears in it only to show how to begin and when a rule holds you back
let quiet = 0;
function note(text, bad) {
  if (!text && !empty && !line && $('note').textContent && !$('note').classList.contains('bad') && grab) return;
  clearTimeout(quiet); const t = text || (empty ? 'Draw the way in on the ground, from the door to the middle of the room' : ''); $('note').textContent = t; $('note').hidden = !t; $('note').classList.toggle('bad', !!bad);
  if (text && !line) quiet = setTimeout(() => note(), 4500);
}
function facts() {
  if (empty) { $('facts').textContent = 'Empty ground · dots are 1 m apart'; return; }
  const d = days(), f = clamp(T - 4), n = g.trunks.length;
  $('facts').textContent = ['', `${n} trunks to come · ${g.layers} days · ${g.H} m high · longest trunk ${g.longest.toFixed(1)} of ${G.TIMBER} m`, `Trunk ${standing()} of ${n}`, `${g.sides} sides · ${g.H} m high · ${g.layers} lifts`, `Day ${d} of ${g.layers} · ${(clamp(T - 3) * g.H).toFixed(1)} m`, `Fire, day ${fireDay(f)} of about 21`, 'Lead floor · glass plugs · steel door', `Opening ${g.gap.toFixed(2)} m² · ${g.H} m above the floor · ${n} trunks`][step];
}

/* ---------- steps ---------- */
let run = null;
const SLIDER = [0, '', 'Trunks', 'Boards', 'Pour', 'Fire', 'Finish', 'Field'];
function syncWire() { $('wire').classList.toggle('active', wire); $('wire').setAttribute('aria-pressed', wire); }
function show(s, move = true) {
  if (within && s < 6) stand(false, true);
  step = s; cut = !within && (s === 5 || s === 6); if (move && !within && !walk) look();
  document.querySelectorAll('.station').forEach(b => { const on = +b.dataset.s === s; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
  document.querySelectorAll('[data-for]').forEach(e => { e.hidden = !e.dataset.for.includes(s) || (empty && !e.dataset.empty); });
  document.querySelectorAll('.station').forEach(b => b.classList.toggle('shut', empty && +b.dataset.s > 1)); $('wire').disabled = $('reset').disabled = empty; if (empty) orbit.enabled = false; else if (!grab && !walk) orbit.enabled = true; canvas.classList.toggle('tool', empty);
  $('timename').textContent = SLIDER[s]; note(); apply();
}
function halt() { run = null; }
function go(s) { if (empty) { if (s > 1) note('Draw a shape first.', true); return; } const back = s < step; halt(); if (back || CALM || s === 1) T = s; else { T = s - 1; run = { to: s }; } show(s); slide(); }
function slide() { const t = clamp(T - step + 1); $('time').value = Math.round(t * 240); $('time-v').textContent = empty || step === 1 ? '' : step === 2 ? `${standing()} of ${g.trunks.length}` : step === 4 ? `Day ${days()}` : step === 5 ? `Day ${fireDay(t)}` : `${Math.round(t * 100)}%`; }
document.querySelectorAll('.station').forEach(b => { b.onclick = () => go(+b.dataset.s); });
$('time').oninput = e => { halt(); T = step - 1 + e.target.value / 240; apply(); slide(); };
$('wire').onclick = () => { if (within || walk) stand(false, true); wire = !wire; syncWire(); apply(); note(); };
$('eye').onclick = () => { halt(); T = Math.max(T, step); stand(!within); slide(); };

/* ---------- the shape: drawn, then pulled ---------- */
const grid = (() => { const p = []; for (let x = -10; x <= 10; x++) for (let z = -10; z <= 10; z++) p.push(x, 0.01, z); const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return new THREE.Points(b, new THREE.PointsMaterial({ color: 0xb8b8b8, size: 1.5 * Math.min(devicePixelRatio, 2), sizeAttenuation: false })); })(); scene.add(grid);
const box = canvas.parentElement, ray = new THREE.Raycaster(); let grab = null, pending = null, hot = null;
const aim = e => { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera); return ray.ray; };
const spot = (e, y = 0) => { const p = V(0, 0, 0); return aim(e).intersectPlane(new THREE.Plane(UP, -y), p) && [clamp(p.x, -14, 14), clamp(p.z, -14, 14)]; };
const DEFAULT = { half: 1.6, open: 0.3, eye: [0, 0], H: 10, sides: 5 };
function use(next, words, bad) { shape = next.shape || next; raise(next.g || G.build(shape, LOW ? 4 : 6)); G.fault(g); if (words !== undefined) note(words, bad); }
function start(name, quiet) { halt(); if (within || walk) stand(false, true); T = 1; empty = false; ink.visible = false; use({ shape: { ...X[name] }, g: checked(X[name]).g }); if (!quiet) { T = 0; run = { to: 1 }; } show(1, false); look(false, HIGH); slide(); }
const FINE = LOW ? 4 : 6;
function checked(s, sub = FINE) { const n = G.build(s, sub); return { g: n, wrong: G.fault(n), shape: s }; }
function clear() { halt(); if (within || walk) stand(false, true); T = 1; empty = true; shape = null; wipe(tent); people[0].m.position.set(-2.6, 0, 4.2); people[0].turn = 2.6; show(1, false); look(); note(); }
$('reset').onclick = clear;

// ink on the ground
const ink = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xb3261e, side: THREE.DoubleSide, transparent: true, depthTest: false })); ink.frustumCulled = false; ink.renderOrder = 10; scene.add(ink);
function ribbon(pts) { const p = []; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l * 0.05, (b[0] - a[0]) / l * 0.05], q = [[a[0] + n[0], a[1] + n[1]], [a[0] - n[0], a[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]]].map(c => [c[0], 0.03, c[1]]); p.push(...q[0], ...q[1], ...q[2], ...q[1], ...q[3], ...q[2]); } return p; }
function trace(pts, faint) { const p = ribbon(pts);
  ink.geometry.dispose(); ink.geometry = new THREE.BufferGeometry(); ink.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); ink.material.opacity = faint || 1; ink.visible = pts.length > 1; wake(); }
// on empty ground a faint line shows what to do
function demo(now) { const t = (now / 1000) % 4.6, k = clamp(t / 2.8), P = [[-1.2, 5], [-1.4, 1.5], [0, -0.6], [3.4, -1.4]]; trace(Array.from({ length: Math.max(2, Math.round(40 * k)) }, (_, i) => G.bezier(P, i / 40)), 0.32 * (1 - smooth(3.6, 4.5, t))); }
// before the line is long enough for a room, pairs of lines lean together over it
const sketch = lines([0, 0, 0, 0, 0, 0], rim); sketch.frustumCulled = false; sketch.visible = false; scene.add(sketch);
function pairs() {
  const p = []; let L = 0, next = 0.1; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!l) continue;
    while (next <= L + l) { const t = (next - L) / l, c = [mix(a[0], b[0], t), mix(a[1], b[1], t)], h = 2.7 + 0.5 * next; for (const s of [0.6, -0.6]) p.push(c[0] - (b[1] - a[1]) / l * s, 0, c[1] + (b[0] - a[0]) / l * s, c[0], h, c[1]); next += 0.17; } L += l; }
  sketch.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); sketch.geometry.setDrawRange(0, p.length / 3); rim.opacity = 0.5; sketch.visible = true; wake();
}
function extend(e) {
  const p = spot(e), z = line[line.length - 1]; if (!p || Math.hypot(p[0] - z[0], p[1] - z[1]) < 0.12) return; line.push(p); trace(line);
  const path = G.fit(line), long = path && G.measure(path) >= G.SHORT; if (!long) { if (line.live) return; pairs(); return; }
  const got = G.settle({ ...DEFAULT, path }, 2, true); if (!got) return; line.live = true; sketch.visible = false; shape = got.shape; const v = T; T = 1; raise(got.g); T = v; empty = true; ink.visible = true;
}
function finish() {
  const pts = line; line = null; ink.visible = sketch.visible = false; const path = G.fit(pts);
  if (!path || G.measure(path) < 1.5) { clear(); note('That line is too short. Draw from the door to the middle of the room.', true); return; }
  const got = G.settle({ ...DEFAULT, path }, LOW ? 4 : 6); if (!got) { clear(); note('That line cannot be built. Draw again.', true); return; }
  T = 1; empty = false; use(got); show(1, false); look(false, HIGH); slide();
  if (got.bent || got.narrowed || got.lowered) note([got.bent > 0.05 && 'The line was straightened a little so that the trunks do not cross.', got.narrowed && 'The room was made smaller to fit the curve.', got.lowered && `The tower was lowered: no trunk is longer than ${G.TIMBER} m.`].filter(Boolean).join(' '));
}

// marks to pull. Round and red: the hollow. Square and black: the tower
const icon = draw => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); draw(x); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const ICON = { round: icon(x => { x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); x.fillStyle = '#b3261e'; x.beginPath(); x.arc(32, 32, 22, 0, 7); x.fill(); }), square: icon(x => { x.fillStyle = '#fff'; x.fillRect(6, 6, 52, 52); x.fillStyle = '#111'; x.fillRect(13, 13, 38, 38); }),
  plus: icon(x => { x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); x.fillStyle = '#111'; x.fillRect(12, 28, 40, 8); x.fillRect(28, 12, 8, 40); }),
  tall: icon(x => { x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); x.fillStyle = '#111'; x.beginPath(); x.moveTo(32, 6); x.lineTo(46, 26); x.lineTo(18, 26); x.moveTo(32, 58); x.lineTo(46, 38); x.lineTo(18, 38); x.fill(); }) };
const add = (p, d, k = 1) => [p[0] + d[0] * k, p[1] + d[1] * k], handles = [];
const handle = (id, icon, label, pos, pull) => { const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: ICON[icon], depthTest: false, transparent: true, sizeAttenuation: false })); mark.renderOrder = 20; mark.visible = false; scene.add(mark); handles.push({ id, label, pos, pull, mark }); };
const bendAt = () => g.at(0.4), path = (s, ...d) => ({ ...s, path: s.path.map((p, i) => add(p, d[i] || [0, 0])) }), scaled = (d, k) => d.map(v => v * k);
handle('door', 'round', 'Door', () => V(g.door[0], 0.05, g.door[1]), (s, d) => path(s, d, scaled(d, 0.7)));
handle('bend', 'round', 'Bend the way in', () => V(bendAt()[0], 0.05, bendAt()[1]), (s, d) => path(s, 0, scaled(d, 1.2), scaled(d, 0.9)));
handle('room', 'round', 'Move the room', () => V(g.room[0], 0.05, g.room[1]), (s, d) => path(s, 0, 0, scaled(d, 0.8), d));
handle('width', 'round', 'Widen the room', () => { const p = g.base(0.77, sideOf()); return V(p[0], 0.05, p[1]); }, (s, d, o) => ({ ...s, half: clamp(s.half + d[0] * o.n[0] + d[1] * o.n[1], 1, 2.6) }));
handle('eye', 'round', 'Move the opening', () => V(g.over[0], g.H, g.over[1]), (s, d) => ({ ...s, eye: add(s.eye, d) }));
// at the edge of the opening, on the side away from the way in
const lip = () => { const a = g.at(0.55), d = [g.room[0] - a[0], g.room[1] - a[1]], l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l]; };
handle('open', 'round', 'Opening', () => { const n = lip(), r = 0.7 + g.open * g.half; return V(g.over[0] + n[0] * r, g.H, g.over[1] + n[1] * r); }, (s, d, o) => ({ ...s, open: clamp(s.open + (d[0] * o.m[0] + d[1] * o.m[1]) / s.half, 0.15, 0.55) }));
handle('height', 'tall', 'Height', () => V(g.over[0], g.H + 1.5, g.over[1]), (s, d) => ({ ...s, H: clamp(Math.round((s.H + d) * 2) / 2, 6, 15) }));
for (let i = 0; i < 12; i++) handle('wall' + i, 'square', 'Move this corner', () => g.plan[i] && V(g.plan[i][0], 0.05, g.plan[i][1]));
for (let i = 0; i < 13; i++) handle('plus' + i, 'plus', 'Add a corner', () => { const s = !grab && (g.spots || (g.spots = G.spots(g)))[i]; return s ? V(s.p[0], 0.05, s.p[1]) : null; });
const sideOf = () => { const n = g.side(0.77); return n[0] * FACE.x + n[1] * FACE.z > 0 ? 1 : -1; };
function marks() { const on = !empty && !line && step === 1 && !run && !within; for (const h of handles) { const p = on && h.pos(); h.mark.visible = !!p; if (p) h.mark.position.copy(p); } }
function sizeMarks() {
  const k = 2 * Math.tan(camera.fov * Math.PI / 360) / canvas.clientHeight, x = camera.position.x - g?.centre[0], z = camera.position.z - g?.centre[1], l = Math.hypot(x, z) || 1;
  for (const h of handles) { if (!h.mark.visible) continue; const on = h === hot || (grab && grab.h === h), p = h.mark.position, plus = h.id.startsWith('plus'), back = (plus || h.id.startsWith('wall')) && ((p.x - g.centre[0]) * x + (p.z - g.centre[1]) * z) / l < -0.8;
    h.mark.scale.setScalar((on ? 22 : LOW ? 16 : h.id === 'height' ? 15 : plus ? 13 : 11) * k); h.mark.material.opacity = on ? 1 : grab ? 0.15 : back ? 0.35 : plus ? 0.55 : 1; }
}
function near(e) {
  const r = canvas.getBoundingClientRect(); let best = null, far = e.pointerType === 'touch' ? 26 : 15; camera.updateMatrixWorld();
  for (const h of handles) { if (!h.mark.visible) continue; const p = h.mark.position.clone().project(camera); h.sx = r.left + (p.x + 1) / 2 * r.width; h.sy = r.top + (1 - p.y) / 2 * r.height; const d = Math.hypot(h.sx - e.clientX, h.sy - e.clientY); if (d < far) { far = d; best = h; } }
  return best || side(e, r);
}
// the line of a wall can be taken hold of too, between its corners; it moves as a whole
const flank = { id: 'side', label: 'Move this wall', mark: { visible: false, position: V(0, 0, 0) } }, bar = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide, depthTest: false, transparent: true })); bar.frustumCulled = false; bar.renderOrder = 9; bar.visible = false; scene.add(bar);
function side(e, r) {
  if (empty || step !== 1 || within || run) return null; let best = -1, far = e.pointerType === 'touch' ? 14 : 7; const x = e.clientX - r.left, y = e.clientY - r.top, S = g.plan.map(p => { const q = V(p[0], 0.05, p[1]).project(camera); return [(q.x + 1) / 2 * r.width, (1 - q.y) / 2 * r.height]; });
  for (let i = 1; i < S.length; i++) { const a = S[i], b = S[(i + 1) % S.length], u = [b[0] - a[0], b[1] - a[1]], t = clamp(((x - a[0]) * u[0] + (y - a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2 || 1)), d = Math.hypot(x - a[0] - u[0] * t, y - a[1] - u[1] * t); if (d < far) { far = d; best = i; } }
  if (best < 0) return null; flank.i = best; return flank;
}
function showSide() { const h = grab ? grab.h : hot, on = h === flank && !empty && step === 1; bar.visible = on; if (!on) return; const a = g.plan[flank.i], b = g.plan[(flank.i + 1) % g.sides]; bar.geometry.dispose(); bar.geometry = new THREE.BufferGeometry(); bar.geometry.setAttribute('position', new THREE.Float32BufferAttribute(ribbon([a, b]), 3)); }
function tip(h, e) { $('tip').hidden = !h; if (!h) return; const r = box.getBoundingClientRect(); $('tip').textContent = h.id === 'height' ? `Height ${g.H} m` : h.id === 'width' ? `Room ${(g.half * 2).toFixed(1)} m wide` : h.id === 'open' ? `Opening ${g.gap.toFixed(2)} m²` : h.label; $('tip').style.transform = `translate(${Math.min(e.clientX - r.left + 16, r.width - 150)}px, ${Math.max(4, e.clientY - r.top - 30)}px)`; }
const rise = e => { const o = grab.at, n = V(camera.position.x - o.x, 0, camera.position.z - o.z).normalize(), p = V(0, 0, 0); return aim(e).intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, o), p) ? p.y : null; };
// towards the hand as far as the rules allow, and then along the edge of what they allow
function reach(trial, from, want) {
  let t = trial(want); if (!t.wrong) return { ...t, at: want }; const wrong = t.wrong; let lo = 0, hi = 1, ok = null, at = from;
  for (let i = 0; i < 4; i++) { const m = (lo + hi) / 2, v = [mix(from[0], want[0], m), mix(from[1], want[1], m)]; t = trial(v); if (t.wrong) hi = m; else { lo = m; ok = t; at = v; } }
  const r = [want[0] - at[0], want[1] - at[1]]; if (Math.hypot(...r) > 0.04) for (const a of [0.6, -0.6, 1.2, -1.2, 1.5, -1.5]) { const c = Math.cos(a), s = Math.sin(a), v = [at[0] + (r[0] * c - r[1] * s) * c, at[1] + (r[0] * s + r[1] * c) * c]; t = trial(v); if (!t.wrong) { ok = t; at = v; break; } }
  return { ...(ok || {}), at, wrong: Math.hypot(want[0] - at[0], want[1] - at[1]) > 0.25 ? wrong : '', none: !ok };
}
const judged = frame => { const n = G.reframe(g, frame); n.spots = null; return { g: n, wrong: G.fault(n), shape: { ...shape, frame } }; };
function pull(e) {
  const { h, s } = grab;
  if (h.id === 'height') {
    const y = rise(e); if (y === null) return; const d = y - grab.y, trial = k => checked(h.pull(s, d * k, grab), 2); let t = trial(1), ok = null, lo = 0, hi = 1; const wrong = t.wrong;
    if (!wrong) ok = t; else for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; t = trial(m); if (t.wrong) hi = m; else { lo = m; ok = t; } }
    if (ok) { shape = ok.shape; raise(ok.g); } note(wrong, true); tip(h, e); return;
  }
  const p = spot(e, grab.at.y); if (!p) return; let d = [p[0] - grab.p[0], p[1] - grab.p[1]];
  if (h !== flank && !h.id.startsWith('wall')) { const r = reach(v => checked(h.pull(s, v, grab), 2), grab.got, d); grab.got = r.at; if (!r.none) { shape = r.shape; raise(r.g); } note(r.wrong, true); tip(h, e); return; }
  let i = h === flank ? flank.i : +h.id.slice(4);
  // a corner beside the door leaves the line of its wall: a short piece stays, the corner is free
  if (h !== flank && i < 2 && Math.abs(d[0] * g.D[0] + d[1] * g.D[1]) > 0.35) { const f = G.release(g, i); if (f && !judged(f.frame).wrong) { grab.plan = f.frame.map(q => [...q]); const now = f.frame[f.k]; d = [p[0] - now[0], p[1] - now[1]]; grab.p = [now[0], now[1]]; grab.got = [0, 0]; grab.freed = true; i = f.k; grab.h = hot = handles.find(q => q.id === 'wall' + i); } }
  const n = grab.plan.length;
  if (h !== flank && !grab.freed) { const to = i > 1 ? add(grab.plan[i], d) : add(grab.plan[i], g.E, d[0] * g.E[0] + d[1] * g.E[1]);   // a corner pulled onto the next one is one corner less
    for (const j of [(i + 1) % n, (i + n - 1) % n]) { if (Math.hypot(to[0] - g.plan[j][0], to[1] - g.plan[j][1]) > 0.45) continue; const f = G.dropCorner(g, i > 1 ? i : j); if (!f) continue; const t = judged(f); grab = hot = null; orbit.enabled = true; tip(null); shape = t.shape; raise(t.g); ready(); note(`One corner less: the tower now has ${n - 1}.`); return; } }
  const move = h === flank ? [i, (i + 1) % n] : [i], r = reach(v => judged(grab.plan.map((q, k) => move.includes(k) ? add(q, v) : q)), grab.got, d); grab.got = r.at; if (!r.none) { shape = r.shape; raise(r.g); } note(r.wrong, true); tip(grab.h, e);
}
// when the hand lets go the shape is worked out finely once
function ready() { if (g.sub !== FINE) raise(checked(shape).g); }
box.addEventListener('pointerdown', e => {
  if (e.target !== canvas || e.button || grab || line) return; fly = null;
  if (empty) { const p = spot(e); if (!p) return; line = [p]; line.id = e.pointerId; note('Lead the line to the middle of the room, then let go.'); }
  else { let h = near(e); if (!h || walk) return;
    if (h.id.startsWith('plus')) { const f = G.addCorner(g, g.spots[+h.id.slice(4)]), t = judged(f.frame); if (t.wrong) { note('There is no room for another corner in this wall.', true); return; } shape = t.shape; raise(t.g); note('A new corner. Drag it, or pull it onto the next one to take it away.'); h = handles.find(q => q.id === 'wall' + f.k); }
    const c = h === flank ? V(0, 0.05, 0) : h.mark.position.clone(); grab = { got: [0, 0], plan: g.plan.map(q => [...q]), moved: false, h, s: { ...shape }, at: c, id: e.pointerId, n: scaled(g.side(0.77), sideOf()), m: lip() }; marks(); grab.p = spot(e, c.y); grab.y = h.id === 'height' ? rise(e) : 0; orbit.enabled = false; hot = h; tip(h, e); showSide(); wake(); }
  try { box.setPointerCapture(e.pointerId); } catch (_) {}
}, true);
box.addEventListener('pointermove', e => { const a = line || grab; if (a) { if (e.pointerId === a.id) { pending = e; if (grab) grab.moved = true; } return; } if (empty || e.pointerType === 'touch') return; const h = e.target === canvas && !e.buttons ? near(e) : null; if (h !== hot) { hot = h; canvas.style.cursor = h ? 'pointer' : ''; wake(); } showSide(); tip(h, e); });
const drop = e => { const a = line || grab; if (!a || e.pointerId !== a.id) return; if (pending) { const p = pending; pending = null; line ? extend(p) : grab.moved && pull(p); } if (line) finish(); else { grab = null; ready(); if (!seen()) look(); hot = null; orbit.enabled = true; tip(null); marks(); showSide(); wake(); } };
box.addEventListener('pointerup', drop); box.addEventListener('pointercancel', drop);

canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!k || empty) return; e.preventDefault(); fly = null;
  const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target)), f = within ? -1 : 1; s.theta += k[0] * 0.12 * f; s.phi = clamp(s.phi - k[1] * 0.08 * f, orbit.minPolarAngle + 0.02, orbit.maxPolarAngle); const off = V(0, 0, 0).setFromSpherical(s);
  if (within) orbit.target.copy(camera.position).sub(off); else camera.position.copy(orbit.target).add(off); orbit.update(); wake(); });
canvas.addEventListener('pointerdown', () => { fly = null; });

/* ---------- frames ---------- */
let ratio = Math.min(devicePixelRatio, LOW ? 1.75 : 2), before = performance.now(), slow = 0, first = true, wide = 0, odd = false, rest = 0, warmed = 0;
// while the picture stands still: cast the tower part by part, then draw each later step once out of sight, so that no step has to wait for its surfaces
const AHEAD = [1.5, 2.6, 3.5, 4.17, 4.45, 5.6, 6.9];
function prepare() {
  if (stale) { cast(true); return; }
  if (warmed >= AHEAD.length) return;
  const was = [T, step, cut]; T = AHEAD[warmed++]; step = Math.ceil(T); cut = step === 5 || step === 6; apply(); burn(before); renderer.render(scene, camera); [T, step, cut] = was; apply(); burn(before); wake();
}
function frame(now) {
  requestAnimationFrame(frame); const gapT = now - before, dt = Math.min(0.25, gapT / 1000); before = now;
  const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (Math.abs(wide - camera.aspect) > 0.02 && !within) { wide = camera.aspect; if (!walk) look(true); } wake(); }
  if (run) {
    T = Math.min(run.to, T + dt / TIME[Math.min(7, Math.floor(T + 1e-9) + 1)]); apply(); slide();
    if (T >= run.to) { const one = step === 1; halt(); if (one) apply(); }
  }
  if (fly) { fly.t = Math.min(1, fly.t + dt / fly.secs); const k = ease(fly.t), S = new THREE.Spherical(mix(fly.A.radius, fly.B.radius, k), mix(fly.A.phi, fly.B.phi, k), fly.A.theta + fly.dt * k); orbit.target.lerpVectors(fly.from, fly.to, k); camera.position.setFromSpherical(S).add(orbit.target); camera.lookAt(orbit.target); if (fly.t >= 1) fly = null; wake(); }
  if (walk) stroll(dt);
  if (pending) { const e = pending; pending = null; line ? extend(e) : pull(e); showSide(); }
  if (empty && !line && !CALM) { demo(now); wake(); }
  if (burn(now)) wake();
  rest = empty || run || fly || walk || grab || line || dirty || T !== step || step > 4 || within ? 0 : rest + 1; if (rest > 20) { rest = 14; prepare(); }
  if (!dirty) return; dirty = false;
  if (!within && !empty && step === 1) sizeMarks();
  for (const p of people) if (p.m.visible) p.m.userData.face(PaperPeople.facing(p.name, p.turn, Math.atan2(camera.position.x - p.m.position.x, camera.position.z - p.m.position.z)));
  if (LOW && run && renderer.shadowMap.needsUpdate) { odd = !odd; if (odd) renderer.shadowMap.needsUpdate = false; }
  renderer.render(scene, camera); if (first) { first = false; $('wait').remove(); return; }
  if (gapT < 200) slow = slow * 0.95 + gapT * 0.05; if (slow > 45 && ratio > 1 && (run || last.fire)) { ratio = 1; slow = 0; }
}
outside(); show(1, false); slide(); requestAnimationFrame(frame);
window.chapel = { get T() { return T; }, set T(v) { if (empty) start('long', true); halt(); T = v; show(clamp(Math.ceil(v), 1, 7)); slide(); }, get g() { return g; }, get shape() { return shape; }, get step() { return step; }, get empty() { return empty; }, marks: () => handles.map(h => ({ id: h.id, x: h.sx, y: h.sy, on: h.mark.visible })), start, renderer, camera, orbit };
})();
