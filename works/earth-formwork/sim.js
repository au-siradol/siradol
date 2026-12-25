/* Earth as formwork: the ground, the concrete and the rule-of-thumb span check, without any drawing.
   A block of 12.8 x 12.8 m in cells of 10 cm. Every cell stores how full it is of earth (s) and of concrete (c), 0 to 255 together.
   Lengths are in cells unless a name says metres; z points up and the ground surface is at z = G. */
(function (root, make) { if (typeof module === 'object') module.exports = make(); else root.EarthSim = make(); })(this, () => {
'use strict';
const NX = 128, NY = 128, NZ = 44, G = 38, CELL = 0.1, LAY = NX * NY, N = LAY * NZ, CHUNK = 16, CX = NX / CHUNK;
// One ground, damp earth that holds together, because the method needs a hole that stays open until the concrete is in.
// tan: steepest slope that stays; reach: how far (cells) an undercut can hang; heap: slope of the spoil heap. Illustrative values, not a soil test.
const EARTH = { tan: 12, reach: 8, heap: 0.8 };
// the pit in step 5: its floor reaches 60 cm beyond the outline of the concrete, and from there the earth rises at 45 degrees (tan 1).
const PIT = { room: 6, tan: 1 };
// farthest distance to a support, as a multiple of the thickness of the concrete
const REACH = 8;
const BODY = 17.2;                               // the paper person is 1.72 m tall

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// smooth noise, -1 to 1
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  let r = 0;
  for (let c = 0; c < 8; c++) { const a = c & 1, b = c >> 1 & 1, d = c >> 2; r += hash(i + a, j + b, k + d) * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w); }
  return r * 2 - 1;
}
const idx = (x, y, z) => x + y * NX + z * LAY;
// depth of the hole the tool leaves, at a distance e from its middle; r is the radius of the mouth. All in cells.
const neck = r => Math.max(1.5, r * 0.29);
function bowl(e, r, depth) {
  if (e >= r) return 0;
  const a = neck(r), w = r - a, slab = Math.min(3.6, r * 0.3), flare = Math.min(12, w); if (e <= a) return depth - Math.min(1, depth / 10) * (Math.max(0, e) / a) ** 2;
  return Math.min(depth, Math.max(slab * Math.min(1, 0.35 + (r - e) / 3), slab * Math.min(1, (r - e) / 3) + flare * (1 - (e - a) / w) ** 2, depth - 1 - 10 * (e - a)));
}
const box = () => ({ x0: NX, x1: -1, y0: NY, y1: -1 });
const grow = (b, x, y) => { if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; };

class Sim {
  constructor() {
    this.s = new Uint8Array(N); this.c = new Uint8Array(N); this.skin = new Uint8Array(N); this.util = new Uint8Array(N);
    this.H = new Float32Array(LAY);              // ground level per column; leads while the mould is dug from above
    this.delta = new Float32Array(LAY);
    this.hang = new Uint8Array(N);
    this.dirtyS = new Uint8Array(CX * CX); this.dirtyC = new Uint8Array(CX * CX);
    this.reset();
  }
  reset() {
    this.s.fill(0); this.s.fill(255, 0, G * LAY); this.c.fill(0); this.skin.fill(0); this.util.fill(0); this.H.fill(G);
    this.phase = 'dig'; this.rebar = null; this.act = null; this.loose = false; this.falling = null; this.heap = 0;
    this.touchAll();
  }
  touchAll() { this.dirtyS.fill(1); this.dirtyC.fill(1); }
  mark(d, x, y) {                                // cells within two of a chunk edge also shape the surface next door
    for (let j = Math.max(0, y - 2) >> 4; j <= Math.min(NY - 1, y + 2) >> 4; j++) for (let i = Math.max(0, x - 2) >> 4; i <= Math.min(NX - 1, x + 2) >> 4; i++) d[i + j * CX] = 1;
  }
  snapshot() { return { s: this.s.slice(), c: this.c.slice(), skin: this.skin.slice(), H: this.H.slice(), phase: this.phase, rebar: this.rebar, heap: this.heap }; }
  restore(o) {
    this.s.set(o.s); this.c.set(o.c); this.skin.set(o.skin); this.H.set(o.H); this.util.fill(0);
    this.phase = o.phase; this.rebar = o.rebar; this.heap = o.heap;
    this.falling = null; this.act = null; this.loose = false; this.wake(); this.touchAll();
  }
  wake() {                                       // look at every slope and every overhang again
    if (this.phase === 'dig') this.act = { x0: 0, x1: NX - 1, y0: 0, y1: NY - 1 };
    if (this.phase === 'cured') this.loose = true;
  }
  volume(a) { let t = 0; for (let i = 0; i < N; i++) t += a[i]; return t / 255 * CELL ** 3; }
  get earth() { return this.volume(this.s); }
  get concrete() { return this.volume(this.c); }
  get space() { return G * LAY * CELL ** 3 - this.earth - this.concrete; }   // what is still open in the mould

  /* ---------- 1. digging the mould from above ---------- */
  column(x, y) {
    const p = x + y * NX, h = this.H[p]; let hit = false;
    for (let z = 0, i = p; z < G; z++, i += LAY) { const v = Math.round(clamp(h - z, 0, 1) * 255); if (this.s[i] !== v) { this.s[i] = v; hit = true; } }
    if (hit) this.mark(this.dirtyS, x, y);
  }
  // the digging tool leaves the shape of a ready mould: a shallow plate, a flare below it and a narrow shaft in the middle.
  // Held still it ends as a column with its head; moved on it stays shallow, and neighbouring holes join into one roof.
  dig(cx, cy, r, depth, step) {
    if (this.phase !== 'dig') return 0;
    const b = this.act || box(); let out = 0;
    for (let y = Math.max(0, Math.floor(cy - r - 1)); y <= Math.min(NY - 1, cy + r + 1); y++) for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(NX - 1, cx + r + 1); x++) {
      const p = x + y * NX, h = this.H[p], d = bowl(Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + noise(x / 5, y / 5, 3) * 0.6, r, depth); if (d <= 0) continue;
      const floor = Math.max(0, G - d + noise(x / 4, y / 4, 9) * 0.4 * Math.min(1, d / 6)), to = Math.max(floor, h - step);
      if (to >= h) continue;
      out += h - to; this.H[p] = to; this.column(x, y); grow(b, x, y);
    }
    if (b.x1 >= 0) this.act = b;
    this.heap += out * CELL ** 3; return out;
  }
  // earth runs down where it is too steep, only near what changed, and stops when nothing is too steep
  slide() {
    const { tan } = EARTH;
    if (!this.act) return false;
    if (this.phase !== 'dig') { this.act = null; return false; }
    const { H, delta, act } = this, x0 = Math.max(0, act.x0 - 1), x1 = Math.min(NX - 1, act.x1 + 1), y0 = Math.max(0, act.y0 - 1), y1 = Math.min(NY - 1, act.y1 + 1);
    const near = [[1, 0, 1], [0, 1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2]];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (const [dx, dy, l] of near) {
      const u = x + dx, v = y + dy; if (u > x1 || v < y0 || v > y1) continue;
      const p = x + y * NX, q = u + v * NX, d = H[p] - H[q], over = Math.abs(d) - tan * l;
      if (over > 0.15) { const m = over * 0.11 * Math.sign(d); delta[p] -= m; delta[q] += m; }
    }
    const b = box();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p = x + y * NX; if (delta[p]) { H[p] += delta[p]; delta[p] = 0; this.column(x, y); grow(b, x, y); } }
    this.act = b.x1 < 0 ? null : b; return !!this.act;
  }
  shape(depthAt) {                               // a ready mould: depthAt(x, y) in cells
    this.reset();
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const d = depthAt(x + 0.5, y + 0.5); if (d > 0) { this.H[x + y * NX] = Math.max(0, G - d); this.heap += Math.min(G, d) * CELL ** 3; this.column(x, y); } }
    this.wake();
  }

  /* ---------- 2. steel ---------- */
  // bars every 30 cm: one mat follows the bottom of the mould, one lies near the top, and cages stand in the shafts. Segments x y z x y z.
  // They are kept in the order of the work: the lower mat, the cages from the foot up, the upper mat; tiers says where each part ends.
  setRebar() {
    if (this.phase !== 'dig') return;
    const { H } = this, low = [], cage = [], top = [], S = 3, deep = (x, y) => x < 1 || y < 1 || x > NX - 2 || y > NY - 2 ? 0 : G - Math.max(H[x + y * NX], H[x - 1 + y * NX], H[x + 1 + y * NX], H[x + y * NX - NX], H[x + y * NX + NX]);
    for (let y = 1; y < NY; y += S) for (let x = 1; x < NX; x += S) {
      const d = deep(x, y); if (d < 2) continue;
      if (d > 10) for (let z = G - d + 0.8; z < G - 0.8; z += 4) cage.push([x + .5, y + .5, z, x + .5, y + .5, Math.min(G - 0.8, z + 4)]);
      for (const [u, v] of [[x + S, y], [x, y + S]]) {
        const e = deep(u, v); if (e < 2 || deep((x + u) / 2 | 0, (y + v) / 2 | 0) < 2) continue;
        if (Math.abs(d - e) < 6) low.push([x + .5, y + .5, G - d + 0.8, u + .5, v + .5, G - e + 0.8]);
        if (Math.min(d, e) > 3.2) top.push([x + .5, y + .5, G - 0.8, u + .5, v + .5, G - 0.8]);
        for (let z = 6; z < Math.min(d, e) - 2; z += 4) if (Math.min(d, e) > 12) cage.push([x + .5, y + .5, G - z, u + .5, v + .5, G - z]);
      }
    }
    cage.sort((a, b) => a[2] - b[2]); this.tiers = [low.length, low.length + cage.length, low.length + cage.length + top.length];
    this.rebar = new Float32Array([...low, ...cage, ...top].flat());
  }

  /* ---------- 3. pouring ---------- */
  open(i) { return 255 - this.s[i] - this.c[i]; }
  // The mould fills from below, level with itself, as wet concrete does. room holds what is open in each layer, in full cells.
  startPour() {
    const room = new Float64Array(G); let all = 0; for (let i = 0; i < G * LAY; i++) { const o = this.open(i); if (o > 0) { room[(i / LAY) | 0] += o / 255; all += o / 255; } }
    this.phase = 'wet'; this.act = null; return { room, all, level: 0 };
  }
  fillTo(pour, level) {                          // level in cells above the bottom of the block
    const { s, c } = this; level = Math.min(G, level);
    for (let z = Math.floor(pour.level); z < Math.min(G, Math.ceil(level)); z++) if (pour.room[z]) {
      const part = Math.min(1, level - z);
      for (let i = z * LAY; i < (z + 1) * LAY; i++) if (s[i] < 255) { const v = Math.max(c[i], Math.round((255 - s[i]) * part)); if (v !== c[i]) { c[i] = v; this.mark(this.dirtyC, i % NX, ((i % LAY) / NX) | 0); } }
    }
    pour.level = level;
  }

  /* ---------- 4. curing ---------- */
  cure() {
    if (this.phase !== 'wet') return;
    const { s, c, skin } = this;
    for (let i = 0; i < G * LAY; i++) if (c[i]) {   // concrete that touched the ground keeps a skin of earth
      const x = i % NX, y = ((i % LAY) / NX) | 0;
      if (s[i] > 20 || (i >= LAY && s[i - LAY] > 20) || (x && s[i - 1] > 20) || (x < NX - 1 && s[i + 1] > 20) || (y && s[i - NX] > 20) || (y < NY - 1 && s[i + NX] > 20)) skin[i] = 255;
    }
    this.phase = 'cured'; this.act = null; this.dirtyC.fill(1); this.outline();
  }

  /* ---------- 5. taking the ground away ---------- */
  // off: how far every column of the block lies from the outline of the concrete seen from above, in cells
  outline() {
    const { c } = this, solid = new Uint8Array(LAY), rim = [], off = this.off = new Float32Array(LAY);
    for (let i = 0; i < G * LAY; i++) if (c[i] >= 100) solid[i % LAY] = 1;
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const p = x + y * NX; if (solid[p] && (!x || !y || x === NX - 1 || y === NY - 1 || !solid[p - 1] || !solid[p + 1] || !solid[p - NX] || !solid[p + NX])) rim.push(x, y); }
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const p = x + y * NX; if (solid[p]) continue; let d = 1e9; for (let k = 0; k < rim.length; k += 2) d = Math.min(d, (rim[k] - x) ** 2 + (rim[k + 1] - y) ** 2); off[p] = Math.sqrt(d); }
  }
  pit(p, floor) { return floor + Math.max(0, this.off[p] - PIT.room) * PIT.tan; }   // the ground that is meant to stay in column p
  // takes away the earth above a level, but never below the floor and its slopes; the spade leaves small dents in the slope
  clearAbove(level, floor = level) {
    const { s, off } = this;
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      const p = x + y * NX, rise = off[p] - PIT.room, top = Math.max(level, this.pit(p, floor) + (rise > 0 ? noise(x / 6, y / 6, 11) * Math.min(0.7, rise / 4) : 0)); if (top >= G) continue;
      for (let z = Math.floor(top); z < G; z++) { const i = p + z * LAY, keep = Math.round(clamp(top - z, 0, 1) * 255); if (s[i] > keep) { s[i] = keep; this.mark(this.dirtyS, x, y); } }
    }
    this.loose = true;
  }
  refill(before) { for (let i = 0; i < N; i++) this.s[i] = Math.min(before[i], 255 - this.c[i]); this.dirtyS.fill(1); }   // earth back as it was, for another try
  move(i, j) { const m = Math.min(this.s[i], 255 - this.s[j] - this.c[j]); this.s[i] -= m; this.s[j] += m; if (m) { this.mark(this.dirtyS, i % NX, ((i % LAY) / NX) | 0); this.mark(this.dirtyS, j % NX, ((j % LAY) / NX) | 0); } return m; }
  // earth that hangs farther than its cohesion allows drops straight down
  crumble() {
    if (this.phase !== 'cured') return 0;
    const { s, c, hang } = this, { reach } = EARTH, FAR = 255; let fell = 0;
    hang.fill(FAR);
    for (let z = 0; z < G; z++) {
      let q = [];
      for (let i = z * LAY; i < (z + 1) * LAY; i++) if (s[i] >= 60) {
        if (z === 0 || c[i - LAY] >= 100) hang[i] = 0; else if (s[i - LAY] >= 60) hang[i] = hang[i - LAY];
        if (hang[i] < reach) q.push(i);
      }
      q.sort((a, b) => hang[a] - hang[b]);
      for (let h = 0; h < q.length; h++) {
        const i = q[h], d = hang[i] + 1, x = i % NX, y = ((i % LAY) / NX) | 0; if (d > reach) continue;
        for (const j of [x ? i - 1 : -1, x < NX - 1 ? i + 1 : -1, y ? i - NX : -1, y < NY - 1 ? i + NX : -1]) if (j >= 0 && s[j] >= 60 && hang[j] > d) { hang[j] = d; q.push(j); }
      }
    }
    for (let i = LAY; i < G * LAY; i++) if (s[i] && hang[i] === FAR && this.open(i - LAY) > 60) {
      let j = i - LAY; while (j >= LAY && this.open(j - LAY) > 60) j -= LAY;
      fell += this.move(i, j); if (s[i] && j + LAY < i) fell += this.move(i, j + LAY);
    }
    return fell / 255;
  }
  /* ---------- the span check ---------- */
  // Each piece of concrete looks for the easiest way to a support (the ground below it). Going sideways costs more where the concrete is thin.
  // use = distance / (REACH x thickness), summed along the way; above 1 it falls. A comparison, not an engineering calculation.
  analyse() {
    const { s, c, util } = this, k = REACH, TOP = 3000, cost = new Int16Array(N).fill(-1), thick = new Uint8Array(N), far = [];
    const buckets = Array.from({ length: TOP + 1 }, () => []); let total = 0, onEarth = 0, contact = 0;
    for (let p = 0; p < LAY; p++) for (let z = 0; z < NZ; z++) if (c[p + z * LAY] >= 128) { let e = z; while (e < NZ && c[p + e * LAY] >= 128) e++; for (let q = z; q < e; q++) thick[p + q * LAY] = e - z; z = e; }
    for (let i = 0; i < N; i++) if (thick[i]) {
      total++;
      const base = i < LAY, soil = !base && s[i - LAY] >= 128;
      if (base || soil) { cost[i] = 0; buckets[0].push(i); contact++; if (soil && i >= 15 * LAY) onEarth++; }
    }
    if (!total) return { total: 0, max: 0, fails: 0, reach: 0, thick: 0, propped: false };
    for (let b = 0; b <= TOP; b++) for (let h = 0; h < buckets[b].length; h++) {
      const i = buckets[b][h]; if (cost[i] !== b) continue;
      const x = i % NX, y = ((i % LAY) / NX) | 0, go = (j, l) => {
        if (!thick[j]) return; const n = Math.min(TOP, b + (l ? Math.round(1000 * l / (k * Math.min(thick[i], thick[j]))) : 0));
        if (cost[j] < 0 || n < cost[j]) { cost[j] = n; buckets[n].push(j); }
      };
      if (i >= LAY) go(i - LAY, 0); if (i < N - LAY) go(i + LAY, 0);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && x + dx >= 0 && x + dx < NX && y + dy >= 0 && y + dy < NY) go(i + dx + dy * NX, dx && dy ? Math.SQRT2 : 1);
    }
    let max = 0, at = -1;
    for (let i = 0; i < N; i++) { if (!thick[i]) { util[i] = 0; continue; } const u = cost[i] < 0 ? TOP : cost[i]; util[i] = Math.min(255, u / 1000 * 128); if (u > 1000) far.push(i); if (u > max) { max = u; at = i; } }
    this.dirtyC.fill(1); this.far = far;
    return { total, max: max / 1000, fails: far.length, share: far.length / total, thick: thick[at] * CELL, propped: onEarth > contact * 0.02, at: [at % NX, ((at % LAY) / NX) | 0, (at / LAY) | 0] };
  }
  collapse() {                                   // the failed cells, with the thin partly filled cells around them
    const all = new Set(this.far || []), { c } = this;
    for (const i of this.far || []) for (const j of [i - 1, i + 1, i - NX, i + NX, i - LAY, i + LAY]) if (j >= 0 && j < N && c[j] && c[j] < 128) all.add(j);
    if (this.rebar) {                            // bars go down with the concrete around them
      const r = this.rebar, o = [];
      for (let k = 0; k < r.length; k += 6) if (!all.has(idx((r[k] + r[k + 3]) / 2 | 0, (r[k + 1] + r[k + 4]) / 2 | 0, (r[k + 2] + r[k + 5]) / 2 | 0))) o.push(...r.subarray(k, k + 6));
      this.rebar = new Float32Array(o);
    }
    this.falling = [...all].sort((a, b) => a - b); return this.falling.length;
  }
  fall() {                                       // every loose piece drops by one cell
    const f = this.falling; if (!f) return false; let moved = false;
    const { s, c, skin, util } = this;
    for (let n = 0; n < f.length; n++) {
      const i = f[n], j = i - LAY; if (j < 0 || s[j] + c[j] > 60) continue;
      const rest = c[j]; c[j] = c[i]; c[i] = rest; s[j] = Math.min(s[j], 255 - c[j]); skin[j] = skin[i]; skin[i] = 0; util[j] = util[i]; util[i] = 0; f[n] = j; moved = true; this.mark(this.dirtyC, i % NX, ((i % LAY) / NX) | 0);
    }
    if (!moved) this.falling = null; return moved;
  }

  /* ---------- 6. people ---------- */
  full(x, y, z) { return z < 0 || (x >= 0 && y >= 0 && x < NX && y < NY && z < NZ && this.s[idx(x, y, z)] + this.c[idx(x, y, z)] >= 128); }
  // a person near x, y at height z drops to the floor below; head is the clear height in cells, Infinity under the open sky
  stand(x, y, z) {
    x = clamp(Math.floor(x), 1, NX - 2); y = clamp(Math.floor(y), 1, NY - 2); z = clamp(Math.floor(z), 0, NZ);
    while (z < NZ && this.full(x, y, z)) z++;
    while (z > 0 && !this.full(x, y, z - 1)) z--;
    let head = Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (let q = z + 3; q < NZ; q++) if (this.full(x + dx, y + dy, q)) { head = Math.min(head, q - z); break; }
    return { x, y, z, head, fits: head >= BODY };
  }
  // first full cell along a ray (cells)
  ray(o, d) {
    let t0 = 0, t1 = 1e9;
    for (const [a, lo, hi] of [[0, 0, NX], [1, 0, NY], [2, 0, NZ]]) {
      if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo || o[a] > hi) return null; continue; }
      let p = (lo - o[a]) / d[a], q = (hi - o[a]) / d[a]; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q);
    }
    for (let t = t0 + 1e-3; t < t1; t += 0.25) {
      const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], x = Math.floor(p[0]), y = Math.floor(p[1]), z = Math.floor(p[2]);
      if (x >= 0 && y >= 0 && z >= 0 && this.full(x, y, z)) return { p, before: [p[0] - d[0] * 0.5, p[1] - d[1] * 0.5, p[2] - d[2] * 0.5], earth: this.s[idx(x, y, z)] >= this.c[idx(x, y, z)] };
    }
    return null;
  }
}

/* ---------- ready moulds: depth in cells at x, y ---------- */
const mould = (inside, slab, shafts, wide, flare) => (x, y) => {
  const w = noise(x / 9, y / 9, 3) * 1.1 + noise(x / 4, y / 4, 7) * 0.4, edge = inside(x, y) + w; let d = 0;
  if (edge > 0) d = slab * Math.min(1, 0.45 + edge / 4) + noise(x / 6, y / 6, 5) * 0.25;
  for (const [cx, cy, r, D = 35] of shafts) {
    const e = Math.hypot(x - cx, y - cy) + w - r;
    if (e <= 0) d = Math.max(d, D + Math.max(-1.5, e) * 0.6); else if (e < wide && edge > 0) d = Math.max(d, slab + flare * (1 - e / wide) ** 2);
  }
  return d;
};
const MOULDS = {
  column: { name: 'One column', depth: mould((x, y) => 23 - Math.hypot(x - 64, y - 64), 3.6, [[64, 64, 4]], 10, 10) },
  roof: {
    name: 'Continuous roof',
    depth: mould((x, y) => {
      const a = Math.atan2(y - 64, x - 64), r = Math.hypot(x - 64, y - 64);
      return Math.min(53 + 4 * Math.sin(3 * a + 0.6) + 2.5 * Math.sin(5 * a) - r, Math.hypot(x - 51, y - 76) - 9, Math.hypot(x - 82, y - 50) - 8);
    }, 4.6, [[35, 43, 6], [60, 31, 4.5], [98, 36, 5], [64, 57, 7], [27, 78, 5], [103, 68, 6], [80, 81, 5.5], [48, 101, 6.5], [83, 105, 4.5]], 11, 11),
  },
  span: { name: 'Too wide a span', depth: mould((x, y) => Math.min(55 - Math.abs(x - 64), 23 - Math.abs(y - 64)), 2.6, [[20, 64, 5], [108, 64, 5]], 7, 6) },
};
return { NX, NY, NZ, G, CELL, LAY, N, CHUNK, CX, EARTH, PIT, REACH, BODY, MOULDS, Sim, idx, noise, bowl, neck };
});
