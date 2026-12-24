/* The people of this website, used on every page that shows a person (Maison à Bordeaux keeps its own): each is one flat outline (centimetres), cut once and folded so it stands.
   Outlines are straight lines and arcs only: a point is [x, y, corner radius]. */
(function (root, make) { if (typeof module === 'object') module.exports = make(); else root.PaperPeople = make(); })(this, () => {
'use strict';
const FOLD = 0.35, SIT = 0.32;                 // half-angle of the centre fold, radians
const GLANCE = 0.6, SIT_GLANCE = 0.87;         // most a figure is seen from the side, radians
const LIGHT = [0.55, 0.55, 0.62];

// a head drawn as an ellipse, open at the neck (half-width n)
const head = (cx, top, rx, ry, n) => {
  const e = Math.acos(n / rx), o = [];
  for (let i = -20; i <= 20; i++) { const t = Math.PI / 2 - (Math.PI / 2 + e) * i / 20; o.push([cx + rx * Math.cos(t), top - ry + ry * Math.sin(t)]); }
  return o;
};
const canopy = (w, y, h) => { const o = []; for (let i = 0; i <= 28; i++) { const t = Math.PI * (1 - i / 28); o.push([w * Math.cos(t), y + h * Math.sin(t)]); } return o; };

// folds: x of each vertical crease; the paper turns back and forth at every one
const FIGURES = {
  pocket: { folds: [0], pts: [...head(0, 172, 7.4, 10.4, 3.9), [3.9, 147.5, 2], [16.5, 143, 7], [21, 128, 12], [25.5, 107, 5], [18.5, 92, 2], [18.2, 83], [16.6, 83], [15.6, 40, 20], [16.4, 4, 2], [21, 1.6, 1], [21, 0], [11, 0], [10.4, 7, 3], [9, 45, 20], [1.5, 80], [-4.6, 40, 20], [-6, 4, 2], [-6, 0], [-16.5, 0], [-16.5, 2, 1], [-14.4, 6, 3], [-15.6, 83], [-17, 83], [-17, 113], [-17.8, 113], [-18.4, 79, 2], [-22.6, 79, 2], [-22.6, 108, 20], [-20.5, 130, 10], [-16.5, 143, 7], [-3.9, 147.5, 2]] },
  walker: { folds: [4], pts: [...head(3.6, 170, 7.8, 10.4, 4), [7.6, 145.5, 2], [13, 140, 7], [15, 112, 30], [17.5, 60], [12.6, 60], [11, 24, 20], [9.6, 6, 3], [18, 2.4, 1.5], [18, 0], [2, 0], [1.6, 8, 4], [3, 34, 20], [-1, 60], [-2, 60], [-12, 32, 14], [-20, 10, 3], [-14, 1.6, 1], [-15, 0], [-19.5, 0, 2], [-29.5, 10.5, 2], [-22, 33, 14], [-13.5, 60], [-17, 60], [-15.4, 75], [-27, 75, 1.5], [-27, 96, 1.5], [-13, 96], [-10.6, 134, 9], [-4.6, 142.5, 5], [-0.4, 145.5, 2]] },
  family: { folds: [0, 33.5, 52], pts: [[-8.2, 164, 8], [8.2, 164, 8], [8.2, 143.5], [3.8, 143.5], [3.8, 141, 2], [15, 137, 6], [34, 75.5, 3], [44.5, 84, 3], [49, 85.4, 1], ...head(52, 106, 7.4, 9.6, 3), [55, 85.4, 1], [60, 83.5, 5], [64.5, 46], [60.6, 46], [60, 0], [54, 0], [53.4, 46], [50.8, 46], [50, 0], [44, 0], [43.4, 46], [40.5, 46], [43.4, 75, 2], [34, 67.5, 3], [30.5, 70.5, 2], [13.4, 117, 2], [10.4, 104, 14], [24, 44], [9, 44], [7.6, 5, 2], [10.6, 1.4, 1], [10.6, 0], [2.6, 0], [2.6, 44], [-2.6, 44], [-2.6, 0], [-10.6, 0], [-10.6, 1.4, 1], [-7.6, 5, 2], [-9, 44], [-24, 44], [-10.4, 104, 14], [-13, 117, 2], [-19.6, 80, 2], [-24, 81, 2], [-19.5, 120, 20], [-15, 137, 6], [-3.8, 141, 2], [-3.8, 143.5], [-8.2, 143.5]] },
  sitter: { sits: true, pts: [...head(0, 170, 7.4, 10.4, 3.9), [3.9, 146, 2], [19.6, 143, 8], [20.4, 82, 2.6], [14.8, 82, 2.6], [14.6, 124], [13.6, 124], [13.4, 82], [12.4, 42], [11, 0], [2, 0], [1, 82], [-1, 82], [-2, 0], [-11, 0], [-12.4, 42], [-13.4, 82], [-13.6, 124], [-14.6, 124], [-14.8, 82, 2.6], [-20.4, 82, 2.6], [-19.6, 143, 8], [-3.9, 146, 2]] },
  umbrella: { folds: [0], pts: [...canopy(34, 174, 24), [10, 174], [10, 131], [13.5, 130, 2], [20.5, 113, 4], [14.5, 103, 3], [17.5, 46], [11.4, 46], [10.6, 5, 2], [14, 1.5, 1], [14, 0], [4, 0], [3.4, 46], [-3.4, 46], [-4, 0], [-14, 0], [-14, 1.5, 1], [-10.6, 5, 2], [-11.4, 46], [-19.5, 46], [-17, 104, 30], [-17.5, 134, 9], [-6.6, 138.5, 2], ...head(-3, 163, 7.2, 10.2, 3.6), [0.6, 138.5, 2], [8.4, 135.5, 1], [8.4, 174]] }
};

// corners with a radius become arcs
function outline(pts) {
  const P = pts.filter((p, i, a) => { const q = a[(i + 1) % a.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.01; });
  const n = P.length, out = [], room = (l, r) => Math.max(l / 2, l - (r || 0));
  P.forEach((p, i) => {
    const a = P[(i - 1 + n) % n], b = P[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const r = Math.min(p[2] || 0, room(la, a[2]), room(lb, b[2]));
    if (r < 0.05) { out.push([p[0], p[1]]); return; }
    for (let k = 0; k <= 10; k++) {
      const s = k / 10, q = 1 - s, c = 0.4477;
      out.push([0, 1].map(d => p[d] + (a[d] - p[d]) / la * r * (q * q * q + 3 * q * q * s * c) + (b[d] - p[d]) / lb * r * (s * s * s + 3 * q * s * s * c)));
    }
  });
  return out;
}
// the part of a flat outline on one side of a crease
function clip(P, axis, at, side) {
  const o = [];
  P.forEach((a, i) => {
    const b = P[(i + 1) % P.length], A = (a[axis] - at) * side >= 0, B = (b[axis] - at) * side >= 0;
    if (A) o.push(a);
    if (A !== B) { const t = (at - a[axis]) / (b[axis] - a[axis]); o.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
  });
  return o;
}
// folded sheet: panels, each with its flat outline and the same points in space (centimetres)
function fold(name) {
  const f = FIGURES[name], o = outline(f.pts), panels = [];
  const add = (flat, place) => { if (flat.length > 2) panels.push({ flat, pts: flat.map(place) }); };
  if (f.sits) {                                // the standing outline, creased at hip (82), knee (42) and shoulder (124)
    const thigh = Math.PI / 2 + Math.asin(0.7), shin = Math.atan2(31.3, 28), arm = 1.2;
    for (const s of [1, -1]) {
      const at = (p, out, y) => { const u = Math.abs(p[0]); return [s * (u * Math.cos(SIT) + out * Math.sin(SIT)), y, out * Math.cos(SIT) - u * Math.sin(SIT)]; };
      const half = clip(o, 0, 0, s), upper = clip(half, 1, 82, 1), lower = clip(half, 1, 82, -1), below = clip(upper, 1, 124, -1);
      add(clip(upper, 1, 124, 1), p => at(p, 0, p[1] - 82));
      add(clip(below, 0, 14.1 * s, -s), p => at(p, 0, p[1] - 82));
      add(clip(below, 0, 14.1 * s, s), p => at(p, (124 - p[1]) * Math.sin(arm), 42 - (124 - p[1]) * Math.cos(arm)));
      add(clip(lower, 1, 42, 1), p => at(p, (82 - p[1]) * Math.sin(thigh), -(82 - p[1]) * Math.cos(thigh)));
      add(clip(lower, 1, 42, -1), p => at(p, 40 * Math.sin(thigh) + (42 - p[1]) * Math.sin(shin), Math.max(0, -40 * Math.cos(thigh) - (42 - p[1]) * Math.cos(shin))));
    }
    return panels;
  }
  const edge = [-1e3, ...f.folds, 1e3];
  const depth = x => { let z = 0; for (let i = 0; i < edge.length - 1; i++) { const c = v => Math.max(edge[i], Math.min(edge[i + 1], v)); z += (i % 2 ? -1 : 1) * (c(x) - c(f.folds[0])); } return z; };
  for (let i = 0; i < edge.length - 1; i++) {
    let q = o;
    if (i) q = clip(q, 0, edge[i], 1);
    if (i < edge.length - 2) q = clip(q, 0, edge[i + 1], -1);
    add(q, p => [p[0] * Math.cos(FOLD), p[1], depth(p[0]) * Math.sin(FOLD)]);
  }
  return panels;
}
function normal(q) {
  let a = 0, b = 0, c = 0;
  q.forEach((p, i) => { const w = q[(i + 1) % q.length]; a += (p[1] - w[1]) * (p[2] + w[2]); b += (p[2] - w[2]) * (p[0] + w[0]); c += (p[0] - w[0]) * (p[1] + w[1]); });
  const m = Math.hypot(a, b, c) || 1; return [a / m, b / m, c / m];
}
// how far (cm) the centre of gravity stays inside the feet; below zero it falls over
function standing(name) {
  let mass = 0, gx = 0, gz = 0; const feet = [];
  for (const { pts } of fold(name)) {
    const n = normal(pts), a = pts[0];
    for (let i = 1; i < pts.length - 1; i++) {
      const b = pts[i], d = pts[i + 1], e = [0, 1, 2].map(j => b[j] - a[j]), g = [0, 1, 2].map(j => d[j] - a[j]);
      const s = ((e[1] * g[2] - e[2] * g[1]) * n[0] + (e[2] * g[0] - e[0] * g[2]) * n[1] + (e[0] * g[1] - e[1] * g[0]) * n[2]) / 2;
      mass += s; gx += s * (a[0] + b[0] + d[0]) / 3; gz += s * (a[2] + b[2] + d[2]) / 3;
    }
    for (const p of pts) if (p[1] < 0.3) feet.push([p[0], p[2]]);
  }
  const c = [gx / mass, gz / mass], turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  feet.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const chain = l => { const h = []; for (const p of l) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 1e-9) h.pop(); h.push(p); } h.pop(); return h; };
  const hull = [...chain(feet), ...chain(feet.slice().reverse())];
  return Math.min(...hull.map((a, i) => { const b = hull[(i + 1) % hull.length]; return turn(a, b, c) / Math.hypot(b[0] - a[0], b[1] - a[1]); }));
}

// a figure follows a viewer in direction `to`, but lags, so the fold still shows and never hides half of it
const facing = (name, turn, to) => to - (FIGURES[name].sits ? SIT_GLANCE : GLANCE) * Math.sin(to - turn);

// one figure as a three.js group: two-sided paper with fixed light, and its shadow on the ground.
// userData.face(turn) turns the paper and works out its light and shadow again
function mesh(THREE, name, turn) {
  const g = new THREE.Group(), tris = [], LIT = [238, 234, 227], DIM = [140, 135, 128], col = new THREE.Color();
  for (const { flat, pts } of fold(name))
    for (const tri of THREE.ShapeUtils.triangulateShape(flat.map(p => new THREE.Vector2(p[0], p[1])), [])) {
      const t = tri.map(i => pts[i].map(v => v / 100)), u = [0, 1, 2].map(j => t[1][j] - t[0][j]), v = [0, 1, 2].map(j => t[2][j] - t[0][j]);
      const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = Math.hypot(...c);
      if (m > 1e-9) tris.push([t, c.map(x => x / m)]);
    }
  const n = tris.length * 9, pos = new Float32Array(n), front = new Float32Array(n), back = new Float32Array(n), shade = new Float32Array(n);
  const tone = v => { const k = Math.max(0, v); col.setRGB(...LIT.map((l, i) => (DIM[i] + (l - DIM[i]) * k) / 255), THREE.SRGBColorSpace); return [col.r, col.g, col.b]; };
  const part = (xyz, rgb, side) => {
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
    if (rgb) b.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    const o = new THREE.Mesh(b, new THREE.MeshBasicMaterial(rgb ? { vertexColors: true, side } : { color: 0xefeeec, side }));
    o.frustumCulled = false; return o;
  };
  g.add(part(pos, front, THREE.FrontSide), part(pos, back, THREE.BackSide), part(shade, null, THREE.DoubleSide));
  g.userData.face = a => {
    const ca = Math.cos(a), sa = Math.sin(a), spin = ([x, y, z]) => [x * ca + z * sa, y, z * ca - x * sa];
    tris.forEach(([t, c], k) => {
      const d = spin(c), lit = d[0] * LIGHT[0] + d[1] * LIGHT[1] + d[2] * LIGHT[2], f = tone(lit), b = tone(-lit);
      t.forEach((q, i) => {
        const p = spin(q), o = 9 * k + 3 * i;
        pos.set(p, o); front.set(f, o); back.set(b, o);
        shade.set([p[0] - LIGHT[0] / LIGHT[1] * p[1] * 0.4, 0.003, p[2] - LIGHT[2] / LIGHT[1] * p[1] * 0.4], o);
      });
    });
    for (const o of g.children) for (const v of Object.values(o.geometry.attributes)) v.needsUpdate = true;
    g.userData.turn = a;
  };
  g.userData.face(turn);
  return g;
}
// one figure for a page drawn in 2D: its panels turned by `turn`, in metres (x right, y up, z towards the viewer at turn 0),
// with how much light each face seen from direction `to` catches (0 to 1); far panels first
function panels(name, turn, to) {
  const ca = Math.cos(turn), sa = Math.sin(turn), spin = ([x, y, z]) => [x * ca + z * sa, y, z * ca - x * sa];
  const near = q => q.reduce((s, p) => s + p[0] * Math.sin(to) + p[2] * Math.cos(to), 0) / q.length;
  return fold(name).map(({ pts }) => {
    let n = spin(normal(pts)); if (n[0] * Math.sin(to) + n[2] * Math.cos(to) < 0) n = n.map(v => -v);
    // the light stays at the viewer's right, as the page may be turned
    const r = n[0] * Math.cos(to) - n[2] * Math.sin(to), f = n[0] * Math.sin(to) + n[2] * Math.cos(to);
    return { pts: pts.map(p => spin(p).map(v => v / 100)), light: Math.max(0, r * LIGHT[0] + n[1] * LIGHT[1] + f * LIGHT[2]) };
  }).sort((a, b) => near(a.pts) - near(b.pts));
}
return { FIGURES, outline, fold, standing, facing, mesh, panels };
});
