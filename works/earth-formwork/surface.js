/* A smooth skin around the cells (surface nets on lightly blurred fill), one 16 x 16 cell chunk at a time.
   Returns metres with y up, centred on the block; info holds per point: earth skin 0..1 and span use (1 = limit). */
(function (root, make) { if (typeof module === 'object') module.exports = make(require('./sim.js')); else root.EarthSurface = make(root.EarthSim); })(this, E => {
'use strict';
const { NX, NY, NZ, CELL, LAY, CHUNK } = E;
const R = CHUNK + 4, RZ = NZ + 4, S = CHUNK + 2, SZ = NZ + 2;   // raw samples (padded for the blur) and blurred samples
const raw = new Float32Array(R * R * RZ), tmp = new Float32Array(R * R * RZ), f = new Float32Array(S * S * SZ), vert = new Int32Array(S * S * SZ);
const CORNER = Array.from({ length: 8 }, (_, c) => [c & 1, c >> 1 & 1, c >> 2]);
const EDGE = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) EDGE.push([a, a | b]);

function build(field, i, j, skin, util) {
  const x0 = i * CHUNK - 2, y0 = j * CHUNK - 2, RR = R * R, SS = S * S; let any = false, all = true;
  for (let z = 0; z < RZ; z++) { const zz = Math.max(0, z - 2); for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
    const X = x0 + x, Y = y0 + y, v = zz >= NZ || X < 0 || Y < 0 || X >= NX || Y >= NY ? 0 : field[X + Y * NX + zz * LAY] / 255;
    raw[x + y * R + z * RR] = v; if (v) any = true; if (v < 1) all = false;
  } }
  if (!any || all) return null;
  // blur 1 2 1 along each axis: takes the stairs out of round shapes, keeps flat faces where they are
  for (let z = 0; z < RZ; z++) for (let y = 0; y < R; y++) for (let x = 1, p = 1 + y * R + z * RR; x < R - 1; x++, p++) tmp[p] = (raw[p - 1] + 2 * raw[p] + raw[p + 1]) / 4;
  for (let z = 0; z < RZ; z++) for (let y = 1; y < R - 1; y++) for (let x = 1, p = 1 + y * R + z * RR; x < R - 1; x++, p++) raw[p] = (tmp[p - R] + 2 * tmp[p] + tmp[p + R]) / 4;
  for (let z = 0; z < SZ; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const p = x + 1 + (y + 1) * R + (z + 1) * RR; f[x + y * S + z * SS] = (raw[p - RR] + 2 * raw[p] + raw[p + RR]) / 4; }

  const pos = [], nor = [], info = [], tri = [], off = CORNER.map(([a, b, c]) => a + b * S + c * SS), q = new Float32Array(8);
  for (let z = 0; z < SZ - 1; z++) for (let y = 0; y < S - 1; y++) for (let x = 0; x < S - 1; x++) {
    const p = x + y * S + z * SS; let m = 0;
    for (let k = 0; k < 8; k++) { q[k] = f[p + off[k]]; if (q[k] >= 0.5) m |= 1 << k; }
    vert[p] = -1; if (!m || m === 255) continue;
    let a = 0, b = 0, c = 0, n = 0;
    for (const [u, v] of EDGE) if ((m >> u & 1) !== (m >> v & 1)) { const t = (0.5 - q[u]) / (q[v] - q[u]), U = CORNER[u], V = CORNER[v]; a += U[0] + (V[0] - U[0]) * t; b += U[1] + (V[1] - U[1]) * t; c += U[2] + (V[2] - U[2]) * t; n++; }
    vert[p] = pos.length / 3;
    const X = x0 + 1 + x, Y = y0 + 1 + y, Z = z - 1;
    pos.push((X + 0.5 + a / n - NX / 2) * CELL, Math.max(0, (Z + 0.5 + c / n) * CELL), (Y + 0.5 + b / n - NY / 2) * CELL);
    let gx = 0, gy = 0, gz = 0; for (let k = 0; k < 8; k++) { gx += CORNER[k][0] ? -q[k] : q[k]; gy += CORNER[k][1] ? -q[k] : q[k]; gz += CORNER[k][2] ? -q[k] : q[k]; }
    const l = Math.hypot(gx, gy, gz) || 1; nor.push(gx / l, gz / l, gy / l);
    let w = 0, sk = 0, ut = 0;
    if (skin) for (const [d, e, g] of CORNER) { const A = X + d, B = Y + e, C = Math.max(0, Z + g); if (A < 0 || B < 0 || A >= NX || B >= NY || C >= NZ) continue; const r = A + B * NX + C * LAY; if (field[r] >= 60) { w++; sk += skin[r]; ut = Math.max(ut, util[r]); } }
    info.push(w ? sk / w / 255 : 0, ut / 128);
  }
  // one square for every pair of neighbours with the surface between them
  const D = [1, S, SS];
  for (let z = 1; z < SZ - 1; z++) for (let y = 0; y < S - 1; y++) for (let x = 0; x < S - 1; x++) {
    const p = x + y * S + z * SS, here = f[p] >= 0.5;
    if ((x === 0 && i > 0) || (y === 0 && j > 0)) continue;       // belongs to the chunk before
    for (let a = 0; a < 3; a++) {
      if ((f[p + D[a]] >= 0.5) === here) continue;
      const u = D[(a + 1) % 3], v = D[(a + 2) % 3];
      if ((a !== 0 && x === 0) || (a !== 1 && y === 0)) continue;
      const A = vert[p], B = vert[p - u], C = vert[p - u - v], E2 = vert[p - v];
      if (here) tri.push(A, C, B, A, E2, C); else tri.push(A, B, C, A, C, E2);   // y and z change places between cells and metres, so the turn is reversed
    }
  }
  return tri.length ? { pos: new Float32Array(pos), nor: new Float32Array(nor), info: new Float32Array(info), tri: new Uint32Array(tri) } : null;
}
return { build };
});
