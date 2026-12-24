// Second step after compile.py: puts the pieces that are not joined to the frame (fills, walls and glass under the roof) into the
// release GLB as build.html draws them, and drops drawing lines that lie inside a flat or curved face.
// The frame, the ceiling's surface and the main roof are carried over untouched. Run: node refit.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as D from './data.js';
const file = new URL('three-crosses.glb', import.meta.url), glb = fs.readFileSync(file);
const TAKE = ['F-COL4', 'F-COL5', 'F-COL6', 'F-COL7', 'F-COL8', 'F-COL9', 'W-I0', 'W-I1', 'W-I2', 'W-I3', 'W-I4', 'W-I5', 'W-I6', 'W-PIER', 'W-FRM', 'W-LOW', ...Array.from({ length: 9 }, (_, i) => 'W-WIN' + i), 'W-INB', 'W-INC', 'W-FILL', 'W-SILL', 'W-ENDS', 'F-ORGP', 'R-FILL', 'F-GRIL', 'F-LIP', 'W-ALT', 'W-APSE', 'W-EA1', 'W-ORG', 'W-OUTA', 'W-OUTB', 'W-OUTC2', 'W-RETURNS', 'W-OA', 'W-OB', 'W-OC', 'W-SKIRT', 'W-LIGHT'];
const DROP = ['W-TIES'];
const size = glb.readUInt32LE(12), doc = JSON.parse(glb.subarray(20, 20 + size)), bin = glb.subarray(28 + size);
const read = i => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType];
  const n = a.count * (a.type === 'VEC3' ? 3 : 1), b = bin.subarray(v.byteOffset, v.byteOffset + n * T.BYTES_PER_ELEMENT); return new T(new Uint8Array(b).buffer); };
const parts = new Map(doc.nodes.map(n => { const p = doc.meshes[n.mesh].primitives[0]; return [n.name, [read(p.attributes.POSITION), read(p.indices)]]; }));
const raw = JSON.parse(execFileSync(process.execPath, [new URL('raw.mjs', import.meta.url).pathname], { maxBuffer: 1 << 28 }));
const weld = (pos, n) => { const v = [], at = new Map(), ix = []; pos = Float32Array.from(pos);
  for (let i = 0; i < pos.length; i += 3) { const k = pos[i] + ',' + pos[i+1] + ',' + pos[i+2]; if (!at.has(k)) { at.set(k, v.length / 3); v.push(pos[i], pos[i+1], pos[i+2]); } ix.push(at.get(k)); }
  const o = []; for (let i = 0; i < ix.length; i += n) { const f = ix.slice(i, i + n); if (new Set(f).size === n) o.push(...f); }
  return [Float32Array.from(v), Uint32Array.from(o)]; };
for (const [kind, code, geo, lines] of raw.pieces) if (TAKE.includes(code)) { parts.set(kind + '|' + code, weld(geo, 3)); parts.set('edges|' + code, weld(lines, 2)); }
for (const c of DROP) for (const n of [...parts.keys()]) if (n.endsWith('|' + c)) parts.delete(n);
const px = (v, i) => [v[i*3] * D.PX + 1150, v[i*3+2] * D.PX + 800, v[i*3+1]];
const keep = (name, ok) => { const [v, ix] = parts.get(name), o = []; for (let i = 0; i < ix.length; i += 2) if (ok(px(v, ix[i]), px(v, ix[i+1]))) o.push(ix[i], ix[i+1]); console.log(name, ix.length / 2, '->', o.length / 2); parts.set(name, [v, Uint32Array.from(o)]); };
// slivers along the south wall's head made three false diagonals on its outer face
keep('edges|W-SOU', (a, b) => !(a[0] > 1799 && b[0] > 1799 && Math.abs(a[1] - b[1]) > 40 && Math.abs(a[2] - b[2]) > 0.4));
// the low roofs' old rims, now inside R-FILL
const rim = (l, p) => { const [a, b] = l, d = [b[0]-a[0], b[1]-a[1]], t = ((p[0]-a[0])*d[0] + (p[1]-a[1])*d[1]) / (d[0]*d[0] + d[1]*d[1]); return t > -0.03 && t < 1.03 && Math.hypot(p[0]-a[0]-t*d[0], p[1]-a[1]-t*d[1]) < 2.5; };
const RIMS = [[[572,722],[800,600]], [[572,722],[674,785]], [[474,1045],[590,1098]]];
keep('edges|R-W', (a, b) => !RIMS.some(l => rim(l, a) && rim(l, b)));
// the slot walls' old ends, now run on into the church's wall
keep('edges|W-W2', (a, b) => !(Math.abs(a[2] - b[2]) > 1 && [[1130,1082],[1139.5,1082],[1155,1072],[1161,1072],[1437,1015],[1440,1015],[1455,1015],[1459,1015]].some(([x, y]) => Math.hypot(a[0]-x, a[1]-y) < 1)));
const out = { ...doc, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] }, chunks = []; let at = 0;
const put = (a, ix) => { if (ix && a.every(v => v < 65535)) a = Uint16Array.from(a);
  const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), n = ix ? 1 : 3, lo = Array(n).fill(Infinity), hi = Array(n).fill(-Infinity); a.forEach((v, i) => { lo[i%n] = Math.min(lo[i%n], v); hi[i%n] = Math.max(hi[i%n], v); });
  out.accessors.push({ bufferView: out.bufferViews.length, count: a.length / n, componentType: ix ? (a instanceof Uint16Array ? 5123 : 5125) : 5126, type: ix ? 'SCALAR' : 'VEC3', min: lo, max: hi });
  out.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: b.length, target: ix ? 34963 : 34962 }); const pad = -b.length & 3; chunks.push(b, Buffer.alloc(pad)); at += b.length + pad; return out.accessors.length - 1; };
for (const [name, [v, ix]] of parts) { out.scenes[0].nodes.push(out.nodes.length); out.nodes.push({ name, mesh: out.meshes.length });
  out.meshes.push({ primitives: [{ attributes: { POSITION: put(v) }, indices: put(ix, true), material: 0, mode: name.startsWith('edges|') ? 1 : 4 }] }); }
out.buffers.push({ byteLength: at });
let head = Buffer.from(JSON.stringify(out)); head = Buffer.concat([head, Buffer.alloc(-head.length & 3, 32)]);
const h = Buffer.alloc(20); h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + head.length + at, 8); h.writeUInt32LE(head.length, 12); h.write('JSON', 16);
const b = Buffer.alloc(8); b.writeUInt32LE(at, 0); b.write('BIN\0', 4);
fs.writeFileSync(file, Buffer.concat([h, head, b, ...chunks])); console.log(out.nodes.length, 'parts', 28 + head.length + at, 'bytes');
