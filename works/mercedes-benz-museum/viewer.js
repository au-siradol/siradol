/* The Le Corbusier promenade pages: one house a page, drawn the way works/kunsthal.html draws the Kunsthal.
   No light and no shadow: flat white slabs with thin grey edge lines on a light grey base, the promenade over them in
   red; whole, or exploded into its levels.
   Geometry: works/corbusier/build-model.html -> Export -> works/corbusier/<house>.glb, one mesh a piece named
   "floors|F-01" (floors, ramps, stairs), "roof|R-01", "columns|C-01", "ground|B-1", with the piece's edge lines as
   "edges|F-01". A house may also have "walls|W-01" (with "edges|W-01") and "glass|G-01": a layer of its own, hidden
   until the page's Walls button (#tWalls) shows it; and "bare|F-01", a floor's edges that a wall stands flush on, drawn
   only while the walls are hidden.

   The page passes:
     glb        the model
     breaks     heights where no floor lies; exploded, the levels between them lift apart
     gap        how far each level lifts over the one below (m)
     top        everything above this height is cut away
     overview   { pos, tgt, fov } for the whole model; overviewEx the same for the exploded one
     look       how far ahead a station looks along the line (m), 6 if not given
     wallBreaks heights the walls and glass are cut at, each band going with the level of the same number (a band
                from a slab's underside up to the next one's stands on that slab); breaks if not given
     route      the promenade in order: [x, y, z] a turn, [x, y, z, 'name'] a station. y is the floor there: the line
                lies on the highest top it finds from 0.4 m over that height to 0.7 m under it (a beam or a parapet higher up
                is passed under), so a ramp needs only its two ends. The string
                'gap' before a point says the model has no stair or ramp on the way to it: that leg is drawn dashed
                and straight.
     routes     instead of route, several promenades through the same building: [{ name, route }, ...]. The page's
                buttons in #routes (data-r = the number in the list) switch between them; the first is shown. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

export function promenade(C) {
  const canvas = document.getElementById('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: !!C.smooth });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));     // as works/kunsthal.html: a retina screen at its own sharpness
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffffff);
  /* two cameras: the overview, and the model turned and zoomed by hand, are a true axonometric (orthographic: parallel
     lines stay parallel); walking the stations is a perspective at eye height. `camera` is whichever is in use. */
  const persp = new THREE.PerspectiveCamera(30, 1, 0.3, 300);     // a tight depth range, so an edge line is never lost in its face
  // a view 2 units high at zoom 1 (zoom = 2 / the height in metres). The depth range is set wide on purpose: a face's
  // constant depth offset (polygonOffsetUnits) is one step of it, and 6 km makes that step about the perspective's at
  // 40 m, so the faces still sit behind their edge lines
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 6000);   // near: it flies right in to a station's eye
  let camera = persp;
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.15;                                     // follows the hand, stops soon after it
  controls.maxPolarAngle = Math.PI * 0.495;

  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), C.top);
  const clip = [cut];
  const MAT = {
    solid: new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, clippingPlanes: clip,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    // pushed further back than the slabs: paving that lies at 0, level with the base, is drawn over it, not through it
    ground: new THREE.MeshBasicMaterial({ color: 0xc9cbcc, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 8 }),
    // the columns white like the floors, read by their edge lines; C.columnColor gives a page another colour
    columns: new THREE.MeshBasicMaterial({ color: C.columnColor ?? 0xffffff, clippingPlanes: clip,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    // the edges as lines one screen pixel wide (the resolution is the drawing buffer's), as thin as works/kunsthal.html draws them
    edge: new LineMaterial({ color: 0x7d8285, linewidth: 1, clippingPlanes: clip }),
    groundEdge: new LineMaterial({ color: 0xa9acae, linewidth: 1 }),
    glass: new THREE.MeshBasicMaterial({ color: 0xc9dde4, transparent: true, opacity: 0.4, depthWrite: false,
      side: THREE.DoubleSide, clippingPlanes: clip })
  };
  // At a grazing angle a slope-scaled depth offset can expose the far edge
  // of a perpendicular partition. Use a small constant offset on Savoye walls.
  const wallMaterial = C.exposedWallHeights ? MAT.solid.clone() : MAT.solid;
  if (C.exposedWallHeights) wallMaterial.polygonOffsetFactor = 0;
  if (C.builtStructureEdges) MAT.columns.side = THREE.DoubleSide;
  const ground = new THREE.Group(); scene.add(ground);
  // a line object from a geometry of segments (or a flat array of their ends)
  const lines = (src, mat) => {
    const arr = Array.isArray(src) || ArrayBuffer.isView(src) ? src : (src.index ? src.toNonIndexed() : src).attributes.position.array;
    return new LineSegments2(new LineSegmentsGeometry().setPositions(arr), mat);
  };
  /* the outline of a curved surface: a column, a curved wall, the curve of a slab's edge. Their facets meet at under
     20 degrees, so no edge line is drawn there; the outline is where the surface turns from facing the eye to facing
     away, and it moves with the camera. Each piece keeps its seams under 20 degrees (with the facets either side); each
     frame drawn, the seams whose two facets face opposite ways from the eye are drawn as edge lines. */
  const sils = [];
  function addSil(mesh, group) {
    const P = mesh.geometry.attributes.position, index = C.smooth && mesh.geometry.index;
    // Smooth's indices already separate hard normal fans. Match shared vertices directly.
    const vertex = index ? i => index.getX(i) : i => i;
    const nt = (index || P).count / 3, q = k => Math.round(k * 1e4);
    const vk = i => `${q(P.getX(i))},${q(P.getY(i))},${q(P.getZ(i))}`;
    const open = new Map(), seams = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const nrm = new Float32Array(nt * 3), cos20 = Math.cos(20 * Math.PI / 180);
    for (let t = 0; t < nt; t++) {
      a.fromBufferAttribute(P, vertex(3 * t)); b.fromBufferAttribute(P, vertex(3 * t + 1)); c.fromBufferAttribute(P, vertex(3 * t + 2));
      const n = c.sub(b).cross(a.sub(b)); const l = n.length(); if (l < 1e-10) continue; n.divideScalar(l);
      nrm[3 * t] = n.x; nrm[3 * t + 1] = n.y; nrm[3 * t + 2] = n.z;
      for (let e = 0; e < 3; e++) {
        const i = vertex(3 * t + e), j = vertex(3 * t + (e + 1) % 3);
        let key;
        if (index) key = Math.min(i, j) * P.count + Math.max(i, j);
        else {
          const ki = vk(i), kj = vk(j);
          key = ki < kj ? ki + '|' + kj : kj + '|' + ki;
        }
        const o = open.get(key);
        if (o === undefined) { open.set(key, { t, i, j }); continue; }
        open.delete(key);
        const d = nrm[3 * t] * nrm[3 * o.t] + nrm[3 * t + 1] * nrm[3 * o.t + 1] + nrm[3 * t + 2] * nrm[3 * o.t + 2];
        if (d >= cos20 && d < 0.99999) seams.push(                    // curved, not flat, and not already an edge line
          P.getX(i), P.getY(i), P.getZ(i), P.getX(j), P.getY(j), P.getZ(j),
          nrm[3 * t], nrm[3 * t + 1], nrm[3 * t + 2], nrm[3 * o.t], nrm[3 * o.t + 1], nrm[3 * o.t + 2]);
      }
    }
    if (!seams.length) return;
    const n = seams.length / 12, line = new LineSegments2(new LineSegmentsGeometry().setPositions(new Float32Array(n * 6)), MAT.edge);
    line.frustumCulled = false; line.geometry.instanceCount = 0; group.add(line);
    sils.push({ group, seams: Float32Array.from(seams), n, line });
  }
  const eyeL = new THREE.Vector3();
  function updateSils() {
    if (!MAT.edge.visible) return;
    const parallel = C.smooth && camera.isOrthographicCamera;
    if (parallel) camera.getWorldDirection(eyeL).negate();
    for (const S of sils) {
      if (!S.group.visible) continue;
      // Wall groups inherit their storey lift in Exploded. Test the silhouette in their local coordinates.
      if (!parallel) S.group.worldToLocal(eyeL.copy(camera.position));
      const A = S.seams, buf = S.line.geometry.attributes.instanceStart.data, out = buf.array; let m = 0;
      for (let k = 0; k < S.n; k++) {
        const o = 12 * k, vx = parallel ? eyeL.x : eyeL.x - A[o],
          vy = parallel ? eyeL.y : eyeL.y - A[o + 1], vz = parallel ? eyeL.z : eyeL.z - A[o + 2];
        const d1 = A[o + 6] * vx + A[o + 7] * vy + A[o + 8] * vz, d2 = A[o + 9] * vx + A[o + 10] * vy + A[o + 11] * vz;
        if ((d1 > 0) !== (d2 > 0)) { out.set(A.subarray(o, o + 6), 6 * m); m++; }
      }
      buf.needsUpdate = true; S.line.geometry.instanceCount = m;
    }
  }
  // drawn only when something moves: the camera, the floors, a layer switched; need() asks for the next frame
  let dirty = true;
  const need = () => { dirty = true; };

  /* ================= the levels, for the exploded view =================
     A floor, ramp or roof goes with the level its middle height falls in, so a ramp between two floors stays whole
     with one of them; a column goes with the floor it stands on and is cut where it runs through a slab. Exploded,
     each level rises whole, GAP metres over the one below; nothing bends, only the promenade stretches. */
  const BREAKS = C.breaks, GAP = C.gap, NL = BREAKS.length + 1;
  const levelOf = y => BREAKS.filter(b => y > b).length;
  const levels = Array.from({ length: NL }, () => { const g = new THREE.Group(); scene.add(g); return g; });
  // the walls and glass, a group in each level (so they lift with it), shown or hidden together
  const wallGroups = levels.map(L => { const g = new THREE.Group(); g.visible = false; L.add(g); return g; });
  const bareGroups = levels.map(L => { const g = new THREE.Group(); L.add(g); return g; });
  const exposedEdges = [];
  let ex = 0, exTo = 0;
  const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  const off = (L, e = ex) => L * GAP * smooth(e);
  const pickable = [];                                               // the pieces, unmerged, to find the floor under the route
  const pickMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  /* cut a geometry by level planes at the heights in `cuts`; returns its triangles in bins by the band they fall in */
  function sliceBands(geo, cuts) {
    const P = geo.attributes.position.array, bins = cuts.map(() => []).concat([[]]);
    const lerp = (a, b, c) => { const t = (c - a[1]) / (b[1] - a[1]); return [a[0] + (b[0] - a[0]) * t, c, a[2] + (b[2] - a[2]) * t]; };
    for (let i = 0; i < P.length; i += 9) {
      let polys = [[[P[i], P[i + 1], P[i + 2]], [P[i + 3], P[i + 4], P[i + 5]], [P[i + 6], P[i + 7], P[i + 8]]]];
      for (const c of cuts) {
        const next = [];
        for (const poly of polys) {
          const ys = poly.map(q => q[1]);
          if (Math.min(...ys) >= c || Math.max(...ys) <= c) { next.push(poly); continue; }
          const lo = [], hi = [];
          for (let j = 0; j < poly.length; j++) {
            const a = poly[j], b = poly[(j + 1) % poly.length];
            if (a[1] <= c) lo.push(a);
            if (a[1] >= c) hi.push(a);
            if ((a[1] < c && b[1] > c) || (a[1] > c && b[1] < c)) { const m = lerp(a, b, c); lo.push(m); hi.push(m); }
          }
          if (lo.length >= 3) next.push(lo);
          if (hi.length >= 3) next.push(hi);
        }
        polys = next;
      }
      for (const poly of polys) {
        const yc = poly.reduce((t, q) => t + q[1], 0) / poly.length, band = cuts.filter(c => yc > c).length;
        for (let j = 1; j < poly.length - 1; j++) bins[band].push(...poly[0], ...poly[j], ...poly[j + 1]);
      }
    }
    return bins.map(a => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3)));
  }
  /* the same for line segments: each cut where it crosses a height in `cuts`; returns flat arrays, one a band */
  function sliceLines(geo, cuts) {
    const P = geo.attributes.position.array, bins = cuts.map(() => []).concat([[]]);
    for (let i = 0; i < P.length; i += 6) {
      let a = [P[i], P[i + 1], P[i + 2]], b = [P[i + 3], P[i + 4], P[i + 5]];
      if (a[1] > b[1]) [a, b] = [b, a];
      const ys = [a[1], ...cuts.filter(c => c > a[1] && c < b[1]), b[1]];
      for (let j = 0; j < ys.length - 1; j++) {
        const at = y => { const t = b[1] > a[1] ? (y - a[1]) / (b[1] - a[1]) : 0; return [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]; };
        const p = j === 0 ? a : at(ys[j]), q = j === ys.length - 2 ? b : at(ys[j + 1]);
        bins[cuts.filter(c => (p[1] + q[1]) / 2 > c).length].push(...p, ...q);
      }
    }
    return bins;
  }

  const api = { scene, camera, controls, levels, pickable, off, getEx: () => ex, ready: false };
  window.lc = api;

  let studio;
  const loader = new GLTFLoader();
  const loadError = err => { console.error(C.glb + ' did not load', err); C.onError?.(err); };
  if (C.smooth) {
    controls.enabled = false;
    const source = C.modelBytes.then(bytes => bytes ? loader.parseAsync(bytes, '') : loader.loadAsync(C.glb));
    Promise.all([source, loader.loadAsync(C.entrance)]).then(([model, entrance]) => {
      studio = C.smooth({ model, entrance, renderer, scene, levels, wallGroups, pickable, MAT, lines, exposedEdges, addSil });
      setWalls(true);
      modelReady();
      controls.enabled = true;
    }).catch(loadError);
  } else loader.load(C.glb, gltf => {
    gltf.scene.updateMatrixWorld(true);
    // Packed GLBs carry the level and layer on each node, plus indexed edge pairs.
    if (C.prepared) {
      for (const node of gltf.scene.children) {
        const { level, layer } = node.userData;
        const target = layer === 'body' ? levels[level] : wallGroups[level];
        for (const part of node.children) {
          if (part.isLineSegments) {
            const pairs = node.userData.explodedPairs || 0;
            if (!pairs) {
              target.add(lines(part.geometry, MAT.edge));
              continue;
            }
            const positions = part.geometry.toNonIndexed().attributes.position.array;
            const split = positions.length - pairs * 6;
            target.add(lines(positions.subarray(0, split), MAT.edge));
            const exposed = lines(positions.subarray(split), MAT.edge);
            exposed.visible = false;
            exposedEdges.push(exposed);
            target.add(exposed);
          } else if (part.isMesh) target.add(new THREE.Mesh(part.geometry, layer === 'glass' ? MAT.glass : MAT.solid));
        }
      }
      return modelReady();
    }
    const bins = {}, lineBins = {};                                  // level|kind -> geometries, merged below
    const put = (L, k, geo) => { const key = `${L}|${k}`; (bins[key] = bins[key] || []).push(geo.index ? geo.toNonIndexed() : geo); };
    const cols = [], edges = [], bares = [], levelOfCode = {}, wallBins = {};      // wallBins: level|kind -> geometries
    const rampOutlines = new Set();
    const WB = C.wallBreaks || BREAKS;
    const putWall = (k, geo) => sliceBands(geo.index ? geo.toNonIndexed() : geo, WB).forEach((g, L) => {
      if (g.attributes.position.count) (wallBins[`${Math.min(L, NL - 1)}|${k}`] = wallBins[`${Math.min(L, NL - 1)}|${k}`] || []).push(g); });
    gltf.scene.traverse(o => {
      const [k, code] = o.name.split('|');
      if (C.omitPieces?.includes(code)) return;
      if (o.isLineSegments) {
        if (k === 'bare') { bares.push({ o, code }); return; }
        if (k !== 'edges') return;
        if (code.startsWith('W-')) {                                 // a wall's lines, cut into the same bands as the walls
          const g = new THREE.BufferGeometry().setAttribute('position', o.geometry.attributes.position.clone());
          if (o.geometry.index) g.setIndex(o.geometry.index.clone());
          g.applyMatrix4(o.matrixWorld);
          sliceLines(g.index ? g.toNonIndexed() : g, WB).forEach((a, L) => {
            if (a.length) (wallBins[`${Math.min(L, NL - 1)}|lines`] = wallBins[`${Math.min(L, NL - 1)}|lines`] || []).push(a); });
        } else edges.push({ o, code });
        return;
      }
      if (!o.isMesh) return;
      const geo = new THREE.BufferGeometry().setAttribute('position', o.geometry.attributes.position.clone());
      if (o.geometry.index) geo.setIndex(o.geometry.index.clone());
      geo.applyMatrix4(o.matrixWorld);
      if (k === 'walls' || k === 'glass') { putWall(k, geo); return; }      // not a floor: the route does not stand on it
      if (k === 'ground') {
        ground.add(new THREE.Mesh(geo, MAT.ground));
        ground.add(lines(new THREE.EdgesGeometry(geo, 20), MAT.groundEdge));
        const m = new THREE.Mesh(geo, pickMat); m.userData.level = 0; m.name = 'ground'; pickable.push(m);
        return;
      }
      geo.computeBoundingBox();
      if (k === 'columns' && C.builtStructureEdges) {
        // These storey-sized pieces already carry the exposed beam/post joint lines.
        const L = levelOf(geo.boundingBox.min.y + 0.05);
        levelOfCode[code] = L;
        put(L, 'columns', geo);
        return;
      }
      if (k === 'columns') { cols.push(geo.index ? geo.toNonIndexed() : geo); cols[cols.length - 1].computeBoundingBox(); return; }
      const { min, max } = geo.boundingBox, L = levelOf((min.y + max.y) / 2);
      levelOfCode[code] = L;
      if (C.exposedWallHeights && code.startsWith('RA-')) {
        // Each inclined slab owns its perimeter as it lifts away from adjacent walls.
        (lineBins[L] ||= []).push(new THREE.EdgesGeometry(geo, 20));
        rampOutlines.add(code);
      }
      put(L, 'solid', geo);
      const m = new THREE.Mesh(geo, pickMat); m.userData.level = L; m.name = o.name; pickable.push(m);
    });
    // each piece's own edge lines (worked out when the model was built), with its level
    for (const { o, code } of edges) {
      if (rampOutlines.has(code)) continue;
      const L = levelOfCode[code];
      if (L === undefined) continue;
      const g = new THREE.BufferGeometry().setAttribute('position', o.geometry.attributes.position.clone());
      if (o.geometry.index) g.setIndex(o.geometry.index.clone());
      g.applyMatrix4(o.matrixWorld);
      (lineBins[L] = lineBins[L] || []).push(g.index ? g.toNonIndexed() : g);
    }
    /* a column goes with the floor it stands on; where it runs on through a slab it is cut at that slab's underside
       and top, and the part above goes with that slab */
    const slabsOnly = pickable.filter(m => m.name !== 'ground'), rc = new THREE.Raycaster();
    cols.forEach(geo => {
      const { min, max } = geo.boundingBox, P = geo.attributes.position;
      const end = lo => { const c = new THREE.Vector3(); let n = 0;
        for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (lo ? y < min.y + 0.06 : y > max.y - 0.06) { c.x += P.getX(i); c.y += y; c.z += P.getZ(i); n++; } }
        return c.divideScalar(n); };
      const a = end(true), b = end(false), dir = b.clone().sub(a), len = dir.length(); dir.normalize();
      rc.set(a.clone().addScaledVector(dir, 0.02), dir); rc.far = len - 0.04;
      const hits = {};
      rc.intersectObjects(slabsOnly, false).forEach(h => { (hits[h.object.uuid] = hits[h.object.uuid] || { L: h.object.userData.level, y: [] }).y.push(h.point.y); });
      const through = Object.values(hits).filter(h => h.y.length >= 2).map(h => ({ L: h.L, y0: Math.min(...h.y), y1: Math.max(...h.y) }))
        .sort((p, q) => p.y0 - q.y0);
      const base = levelOf(min.y + 0.05);
      if (!through.length) { put(base, 'columns', geo); return; }
      const cuts = [], bandL = [base];
      through.forEach(t => { cuts.push(t.y0); bandL.push(t.L); cuts.push(t.y1); bandL.push(t.L); });
      sliceBands(geo, cuts).forEach((g, i) => { if (g.attributes.position.count) put(bandL[i], 'columns', g); });
    });
    for (const [key, geos] of Object.entries(bins)) {
      const [L, k] = key.split('|'), geo = mergeGeometries(geos);
      levels[+L].add(new THREE.Mesh(geo, k === 'columns' ? MAT.columns : MAT.solid));
      if (k === 'columns' && !C.builtStructureEdges) levels[+L].add(lines(new THREE.EdgesGeometry(geo, 20), MAT.edge));
    }
    for (const [L, geos] of Object.entries(lineBins)) levels[+L].add(lines(mergeGeometries(geos), MAT.edge));
    // the edges a wall stands flush on: a group in each level, shown while the walls are not
    const bareBins = {};
    for (const { o, code } of bares) {
      if (rampOutlines.has(code)) continue;
      const L = levelOfCode[code]; if (L === undefined) continue;
      const g = new THREE.BufferGeometry().setAttribute('position', o.geometry.attributes.position.clone());
      if (o.geometry.index) g.setIndex(o.geometry.index.clone());
      g.applyMatrix4(o.matrixWorld);
      (bareBins[L] = bareBins[L] || []).push(g.index ? g.toNonIndexed() : g);
    }
    for (const [L, geos] of Object.entries(bareBins)) bareGroups[+L].add(lines(mergeGeometries(geos), MAT.edge));
    for (const [key, list] of Object.entries(wallBins)) {
      const [L, k] = key.split('|'), g = wallGroups[+L];
      if (k === 'lines') g.add(lines(new Float32Array(list.flat()), MAT.edge));
      else {
        const geo = mergeGeometries(list);
        g.add(new THREE.Mesh(geo, k === 'glass' ? MAT.glass : wallMaterial));
        if (k === 'walls' && C.exposedWallHeights) {
          // Work on the separated wall band: slicing creates new perimeter edges.
          // Keep horizontal boundaries at the slab junctions, excluding face diagonals.
          const creases = new THREE.EdgesGeometry(geo, 20);
          const p = creases.attributes.position, segments = [];
          for (let i = 0; i < p.count; i += 2) {
            const y = p.getY(i);
            if (Math.abs(y - p.getY(i + 1)) > 0.001 ||
                !C.exposedWallHeights.some(h => Math.abs(h - y) < 0.002)) continue;
            segments.push(p.getX(i), y, p.getZ(i), p.getX(i + 1), y, p.getZ(i + 1));
          }
          creases.dispose();
          if (segments.length) {
            const outline = lines(new Float32Array(segments), MAT.edge);
            outline.visible = false;
            g.add(outline);
            exposedEdges.push(outline);
          }
        }
      }
    }
    [...levels, ...wallGroups].forEach(g => g.children.slice().forEach(o => {
      if (o.isMesh && !o.isLineSegments2 && (o.material === MAT.solid || o.material === wallMaterial || o.material === MAT.columns)) addSil(o, g); }));
    if (wallsBtn) wallsBtn.disabled = !Object.keys(wallBins).length;
    modelReady();
  }, undefined, loadError);

  function modelReady() {
    if (!C.smooth) buildRoute();
    api.ready = true;
    if (current < 0 && !touched) setOrtho(axoFit(exTo));             // the opening view: the whole model, in axonometric
    need();
    C.onReady?.();
  }

  function setLook(l) { exTo = l === 'explode' ? 1 : 0; }
  document.querySelectorAll('#looks button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('#looks button').forEach(x => x.classList.toggle('active', x === b));
    const was = exTo;
    setLook(b.dataset.l);
    if (exTo !== was) { if (current >= 0) flyTo(eyeView(stations[current], facing)); else toOverview(); }   // follow the floors
  }));

  /* ================= the promenade ================= */
  const LIFT = 0.3;                                                  // the line floats this far over the floor
  class Polyline extends THREE.Curve {
    constructor(pts) { super(); this.pts = pts; this.len = [0];
      for (let i = 1; i < pts.length; i++) this.len.push(this.len[i - 1] + pts[i].distanceTo(pts[i - 1])); }
    getPoint(t, out = new THREE.Vector3()) {
      const L = t * this.len[this.len.length - 1]; let lo = 0, i = this.len.length - 1;
      while (i - lo > 1) {
        const mid = (i + lo) >> 1;
        if (this.len[mid] < L) lo = mid; else i = mid;
      }
      const a = this.len[i - 1], b = this.len[i];
      return out.lerpVectors(this.pts[i - 1], this.pts[i], b > a ? (L - a) / (b - a) : 0);
    }
    getPointAt(u, out) { return this.getPoint(u, out); }             // getPoint already goes by length
  }
  const RED = 0xe02a1f;
  const routeG = new THREE.Group(); scene.add(routeG);
  const tubeMat = new THREE.MeshBasicMaterial({ color: RED });
  // the same line, faint, through whatever hides it, so the whole route reads in the solid model too
  const ghostMat = new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.28, depthTest: false, depthWrite: false });
  // Keep the 5 cm tube legible below one pixel in an orthographic overview.
  const guideMat = C.floorIndex
    ? new LineMaterial({color: RED, linewidth: 1.4, transparent: true, opacity: .78, depthTest: false, depthWrite: false})
    : new THREE.LineBasicMaterial({color: RED, transparent: true, opacity: 0.84, depthTest: false, depthWrite: false});
  const stations = [];
  let line = null, caps = [], dots = [], routeNo = 0;               // routeNo: which of C.routes is drawn
  const STEP = 0.25;                                                 // the line is laid on the floor every 25 cm

  let support;
  function buildRoute() {
    if (C.floorIndex) support ??= C.floorIndex(pickable);
    // the points as given; a leg the model has no stair or ramp for is marked on the point it leads to
    const pts = [], names = [], faces = [], gapTo = [], bands = [];
    let gapNext = false;
    for (const e of (C.routes ? C.routes[routeNo].route : C.route)) {
      if (e === 'gap') { gapNext = true; continue; }
      if (C.prepared) bands.push(e[4]);
      pts.push(new THREE.Vector3(e[0], e[1], e[2])); names.push(e[3] || null); faces.push(e[4] && e[4].face || null); gapTo.push(gapNext); gapNext = false;
    }
    /* every turn rounded (a quadratic curve starting and ending up to 1.5 m from the corner, never more than 45% of
       either leg; a station on a corner moves to its middle) */
    const rounded = [pts[0]], at = [0];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      const u = a.clone().sub(b), w = c.clone().sub(b), d1 = u.length(), d2 = w.length();
      const r = Math.min(1.5, 0.45 * d1, 0.45 * d2);
      if (C.prepared || r < 1e-3 || u.clone().normalize().dot(w.clone().normalize()) < -0.9995 || gapTo[i] || gapTo[i + 1]) { at.push(rounded.length); rounded.push(b); continue; }
      const p1 = b.clone().addScaledVector(u.normalize(), r), p2 = b.clone().addScaledVector(w.normalize(), r);
      for (let k = 0; k <= 8; k++) {
        const t = k / 8, q = p1.clone().multiplyScalar((1 - t) ** 2).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(p2, t * t);
        if (k === 4) at.push(rounded.length);
        rounded.push(q);
      }
    }
    at.push(rounded.length); rounded.push(pts[pts.length - 1]);
    const plan = new Polyline(rounded), total = plan.len[plan.len.length - 1];
    // samples every STEP along it, laid on the floor found near the given height; a missing leg is straight
    // On the registered museum walks preserve every bend, stop and gap endpoint.
    // The route's own heights are kept: meeting the floor point by point ripples on treads.
    const sam = [], gapRanges = [];
    let inGap, stationIndex;
    if (support) {
      const flags = [];
      stationIndex = [];
      const add = (q, band, gap) => {
        flags.push(gap);
        sam.push(q);
      };
      add(pts[0].clone(), bands[0], false);
      stationIndex.push(0);
      for (let i = 1; i < pts.length; i++) {
        const count = Math.ceil(pts[i-1].distanceTo(pts[i]) / STEP);
        for (let j = 1; j <= count; j++) {
          add(pts[i-1].clone().lerp(pts[i], j/count), bands[j*2 < count ? i-1 : i], gapTo[i] && j < count);
        }
        stationIndex.push(sam.length - 1);
      }
      inGap = Uint8Array.from(flags);
    } else {
      const n = Math.ceil(total / STEP);
      inGap = new Uint8Array(n + 1);
      for (let i = 1; i < pts.length; i++) if (gapTo[i]) gapRanges.push([plan.len[at[i - 1]], plan.len[at[i]]]);
      const rc = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), o = new THREE.Vector3();
      rc.far = 1.1;
      for (let j = 0; j <= n; j++) {
        const s = j / n * total, q = plan.getPoint(j / n);
        if (gapRanges.some(([a, b]) => s > a + 1e-6 && s < b - 1e-6)) inGap[j] = 1;
        else if (!C.prepared) { rc.set(o.set(q.x, q.y + 0.4, q.z), down); const h = rc.intersectObjects(pickable, false)[0]; if (h) q.y = h.point.y; }
        sam.push(q);
      }
      // across a missing leg, straight from the floor at one end to the floor at the other
      for (let j = 0; j <= n; j++) {
        if (!inGap[j] || inGap[j - 1]) continue;
        let k = j; while (k <= n && inGap[k]) k++;
        const a = sam[j - 1], b = sam[Math.min(k, n)];
        for (let m = j; m < k; m++) sam[m].y = a.y + (b.y - a.y) * (m - j + 1) / (k - j + 1);
      }
      // eased over half a metre each way, so a stair reads as a slope and a threshold as nothing
      const ys = sam.map(q => q.y);
      for (let j = 0; j <= n; j++) {
        if (inGap[j]) continue;
        let t = 0, c = 0;
        for (let m = Math.max(0, j - 2); m <= Math.min(n, j + 2); m++) if (!inGap[m]) { t += ys[m]; c++; }
        sam[j].y = t / c;
      }
    }
    const n = sam.length - 1;
    const lifted = sam.map(q => q.clone().setY(q.y + LIFT));
    const curve = new Polyline(lifted), len = curve.len[curve.len.length - 1];
    const samples = Math.ceil(len / .15);
    const ringDistance = Float64Array.from({length:samples+1}, (_, i) => i / samples * len);
    if (support) {
      // Pin each station and each gap endpoint to an actual tube ring.
      stationIndex.forEach((j, i) => {
        if (names[i] || gapTo[i] || gapTo[i+1]) {
          const d = curve.len[j];
          ringDistance[Math.round(d / len * samples)] = d;
        }
      });
      curve.getPointAt = (u, out) => curve.getPoint(ringDistance[Math.round(u*samples)] / len, out);
    }
    const geo = new THREE.TubeGeometry(curve, samples, C.routeWidth ? C.routeWidth / 2 : 0.07, 8, false);   // routeWidth: the line's width (m), 14 cm unless a page says
    // a missing leg dashed: 30 cm drawn, 30 cm left out
    const segs = geo.parameters.tubularSegments, rad = geo.parameters.radialSegments;
    const pairs = [], centres = [], levelsAtRing = support ? new Float32Array(segs + 1) : new Uint8Array(segs + 1);
    if (support) {
      const stops = stationIndex.map(j => curve.len[j]);
      const gaps = stops.flatMap((d, i) => gapTo[i] ? [[stops[i-1], d, i]] : []);
      let k = 0;
      for (let i = 0; i <= segs; i++) {
        const d = ringDistance[i], point = curve.getPointAt(i / segs);
        while (k + 1 < stops.length && d > (stops[k] + stops[k+1]) / 2) k++;
        const gap = gaps.find(([a,b]) => d > a && d < b);
        if (gap) {
          // Stretch all dashes evenly between the two landings in Exploded.
          const [a,b,j] = gap;
          levelsAtRing[i] = bands[j-1] + (bands[j]-bands[j-1]) * (d-a)/(b-a);
        } else {
          const hit = support(point.clone().setY(point.y - LIFT), bands[k]);
          levelsAtRing[i] = hit?.level ?? bands[k];
        }
        centres.push(point);
      }
      // Split the same segments in the 3D tube and in the overview guide.
      const I = geo.index.array, keep = [];
      for (let i = 0; i < segs; i++) {
        const d = (ringDistance[i] + ringDistance[i+1]) / 2;
        if (gaps.some(([a,b]) => d > a && d < b && (d-a) % .6 >= .3)) continue;
        pairs.push(i, i+1);
        keep.push(...I.subarray(i*rad*6, (i+1)*rad*6));
      }
      geo.setIndex(keep);
    } else if (inGap.some(v => v)) {
      const I = geo.index.array, keep = [];
      for (let t = 0; t < I.length; t += 6) {
        const seg = Math.floor(t / 6 / rad), j = Math.round((seg + 0.5) / segs * n);
        if (inGap[j] && seg % 4 >= 2) continue;
        for (let k = 0; k < 6; k++) keep.push(I[t + k]);
      }
      geo.setIndex(keep);
    }
    for (const mat of [tubeMat, ghostMat]) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; if (mat === ghostMat) m.renderOrder = 5; routeG.add(m); }
    const attr = geo.attributes.position;
    cost = null;
    line = { curve, total: len, attr, y0: Float32Array.from({ length: attr.count }, (_, i) => attr.getY(i)), segs, ring: rad + 1,
      ringL: levelsAtRing, sam, inGap };
    if (support) {
      line.distances = ringDistance;
      line.exploded = new Polyline(centres.map((p,i) => p.clone().setY(p.y + off(levelsAtRing[i], 1))));
    }
    names.forEach((name, i) => {
      if (!name) return;
      const j = stationIndex?.[i] ?? Math.round(plan.len[at[i]] / total * n), here = curve.len[j];
      stations.push({ name, j, here, p: sam[j].clone(), L: 0, face: faces[i] });
    });
    caps = stations.map(s => { const c = new THREE.Mesh(capGeo, capMat); c.position.copy(s.p).setY(s.p.y + 0.03); routeG.add(c); return c; });
    makeDots();
    if (C.prepared) {
      const centre = new THREE.BufferGeometry();
      if (!support) for (let i = 0; i < n; i++) {
        if (!inGap[i] || i % 14 < 8) pairs.push(i, i + 1);
      }
      centre.setFromPoints(support ? centres : lifted).setIndex(pairs);
      if (support) {
        line.guide = lines(centre, guideMat);
        line.guideY = Float32Array.from(centres, p => p.y);
        line.guidePairs = centre.index.array;
        centre.dispose();
      } else line.guide = new THREE.LineSegments(centre, guideMat);
      line.guide.frustumCulled = false;
      line.guide.renderOrder = 6;
      routeG.add(line.guide);
    }
    if (C.prepared && !support) {
      // The exported walks specify their supporting slab even where several paths overlap.
      const metres = at.map(i => curve.len[Math.round(plan.len[i] / total * n)]);
      let k = 0;
      for (let i = 0; i <= line.segs; i++) {
        const d = i * len / line.segs;
        while (k + 1 < metres.length && d > (metres[k] + metres[k + 1]) / 2) k++;
        line.ringL[i] = bands[k];
      }
    } else if (!C.prepared) routeLevels();
    stations.forEach(s => {
      const ring = ringAt(s.here / line.total);
      s.L = support ? support(s.p, Math.round(ring))?.level ?? Math.round(ring) : ring;
    });
    applyExplode();
    api.line = line; api.stations = stations; api.SEQ = SEQ;
  }
  const capGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.04, 24);
  const capMat = new THREE.MeshBasicMaterial({ color: RED });
  const ringAt = t => line.ringL[Math.round(Math.min(1, Math.max(0, t)) * line.segs)];
  /* the route rises with the floor under it: each ring of the tube (every 0.15 m) takes the level of the piece it lies
     on, found by a ray straight down; across a gap it keeps the level it had, and stretches where the level changes */
  function routeLevels() {
    const rc = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), q = new THREE.Vector3();
    rc.far = 1.2;
    const under = p => { rc.set(q.copy(p).setY(p.y + 0.05), down); const h = rc.intersectObjects(pickable, false)[0]; return h ? h.object.userData.level : -1; };
    let last = 0;
    for (let i = 0; i <= line.segs; i++) { const L = under(line.curve.getPoint(i / line.segs)); if (L >= 0) last = L; line.ringL[i] = last; }
  }
  function applyExplode() {
    exposedEdges.forEach(o => { o.visible = ex > 0.01; });
    if (C.exposedWallHeights) bareGroups.forEach((g, i) => { g.visible = (i > 0 && ex > 0.01) || !wallGroups[i].visible; });
    if (line) {
      for (let i = 0; i <= line.segs; i++) {
        const d = off(line.ringL[i]);
        for (let v = i * line.ring; v < (i + 1) * line.ring; v++) line.attr.setY(v, line.y0[v] + d);
      }
      line.attr.needsUpdate = true;
      if (line.guidePairs) {
        const data = line.guide.geometry.attributes.instanceStart.data;
        for (let j = 0; j < line.guidePairs.length; j++) {
          const ring = line.guidePairs[j];
          data.array[3*j+1] = line.guideY[ring] + off(line.ringL[ring]);
        }
        data.needsUpdate = true;
      } else if (line.guide) {
        const pos = line.guide.geometry.attributes.position;
        for (let j = 0; j < pos.count; j++) {
          const dy = off(ringAt(j / (pos.count - 1)));
          pos.setY(j, line.sam[j].y + LIFT + dy);
        }
        pos.needsUpdate = true;
      }
      stations.forEach((s, n) => { caps[n].position.y = s.p.y + 0.03 + off(s.L); });
    }
    levels.forEach((g, L) => { g.position.y = off(L); });
    cut.constant = C.top + off(NL - 1);
  }

  /* ================= cameras ================= */
  const V = a => new THREE.Vector3(...a);
  /* the overview: an axonometric from high up, 45 degrees over the horizon, from the side the page's overview faces
     (C.overview), framed to the whole building, every floor, solid or exploded (e), on this screen's shape */
  const AXO_UP = (C.overview.elevation ?? 45) * Math.PI / 180, PFOV = 30;
  const axoDir = (() => { const d = V(C.overview.pos).sub(V(C.overview.tgt)); const az = Math.atan2(d.x, d.z);
    return new THREE.Vector3(Math.sin(az) * Math.cos(AXO_UP), Math.sin(AXO_UP), Math.cos(az) * Math.cos(AXO_UP)); })();
  // Cache projected bounds of the packed surfaces. A rectangular box around a
  // trefoil gives a misleading centre and leaves much of a phone screen empty.
  let extents;
  function packedFit(e) {
    const right = new THREE.Vector3(0, 1, 0).cross(axoDir).normalize();
    const up = axoDir.clone().cross(right);
    if (!extents) extents = levels.map(group => {
      const b = new THREE.Box3(), p = new THREE.Vector3();
      group.traverse(m => {
        if (!m.isMesh || m.isLineSegments2) return;
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i);
          b.expandByPoint(p.set(p.dot(right), p.dot(up), p.dot(axoDir)));
        }
      });
      return b;
    });
    const bounds = new THREE.Box3(), dy = new THREE.Vector3(0, up.y, axoDir.y);
    extents.forEach((b, L) => bounds.union(b.clone().translate(dy.clone().multiplyScalar(off(L, e)))));
    const centre = bounds.getCenter(new THREE.Vector3()), size = bounds.getSize(new THREE.Vector3());
    let height = 1.12 * Math.max(size.y, size.x / persp.aspect);
    // The land round the building comes into view as far as the building gives up an eighth of its
    // size for it: all of it on a wide window, with its corners off the edges on a phone.
    const land = studio?.land?.geometry.attributes.position;
    if (land) {
      const all = bounds.clone(), p = new THREE.Vector3();
      for (let i = 0; i < land.count; i++) {
        p.fromBufferAttribute(land, i);
        all.expandByPoint(p.set(p.dot(right), p.dot(up), p.dot(axoDir)));
      }
      const whole = all.getSize(new THREE.Vector3());
      const wide = Math.max(height, 1.05 * Math.max(whole.y, whole.x / persp.aspect));
      const near = Math.min(wide, height * 1.14);
      if (wide > height) centre.lerp(all.getCenter(p), (near - height) / (wide - height));
      height = near;
    }
    const tgt = right.multiplyScalar(centre.x).addScaledVector(up, centre.y).addScaledVector(axoDir, centre.z);
    return { pos: tgt.clone().addScaledVector(axoDir, size.length() * 2), tgt, zoom: 2 / height, ortho: true };
  }
  let boxes = null;                                                  // [box, level]: each level's pieces
  function axoFit(e) {
    if (C.prepared) return packedFit(e);
    if (!boxes) {
      boxes = [];                                                    // the building only: the base may run off the edges
      levels.forEach((g, L) => { const y = g.position.y; g.position.y = 0; g.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(g); g.position.y = y; g.updateMatrixWorld(true); if (!b.isEmpty()) boxes.push([b, L]); });
    }
    const right = new THREE.Vector3(0, 1, 0).cross(axoDir).normalize(), up = axoDir.clone().cross(right).normalize();
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], p = new THREE.Vector3(), all = new THREE.Box3();
    for (const [b, L] of boxes) for (let i = 0; i < 8; i++) {
      p.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
      if (L > 0) p.y += L * GAP * smooth(e);
      all.expandByPoint(p);
      [p.dot(right), p.dot(up), p.dot(axoDir)].forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
    }
    const tgt = right.clone().multiplyScalar((lo[0] + hi[0]) / 2).addScaledVector(up, (lo[1] + hi[1]) / 2).addScaledVector(axoDir, (lo[2] + hi[2]) / 2);
    const asp = Math.max(0.1, persp.aspect), H = 1.15 * Math.max(hi[1] - lo[1], (hi[0] - lo[0]) / asp);
    const R = all.getSize(p).length();                                // far enough back that nothing is behind the camera
    return { pos: tgt.clone().addScaledVector(axoDir, R * 2), tgt, zoom: 2 / H, ortho: true };
  }
  const overview = () => (boxes || api.ready ? axoFit(exTo) : { pos: V(C.overview.pos), tgt: V(C.overview.tgt), zoom: 0.05, ortho: true });
  // the height in metres the axonometric shows, and the perspective (30 degrees) that shows the same at its target
  const orthoH = () => 2 / ortho.zoom;
  const perspAt = (o, H) => { const d = H / 2 / Math.tan(PFOV / 2 * Math.PI / 180);
    return { pos: o.tgt.clone().add(o.pos.clone().sub(o.tgt).normalize().multiplyScalar(d)), tgt: o.tgt.clone(), fov: PFOV }; };
  function useCam(c) {
    if (camera === c) return;
    camera = c; controls.object = c; api.camera = c;
    // The axonometric horizon limit would push a level or uphill eye off its route.
    if (C.prepared) controls.maxPolarAngle = c === persp ? Math.PI : Math.PI * 0.495;
    ghostMat.visible = c === ortho;                                  // the faint line through the building: the axonometric only
    controls.minDistance = 0; controls.maxDistance = Infinity; need();
  }
  function setOrtho(o) { useCam(ortho); ortho.position.copy(o.pos); controls.target.copy(o.tgt); ortho.zoom = o.zoom; ortho.updateProjectionMatrix(); controls.update(); }
  function setPersp(o) { useCam(persp); persp.position.copy(o.pos); controls.target.copy(o.tgt); persp.fov = o.fov; persp.updateProjectionMatrix(); controls.update(); }
  // the height the perspective shows at its target, so the axonometric that shows the same can stand in for it
  const perspH = () => 2 * camera.position.distanceTo(controls.target) * Math.tan(camera.fov / 2 * Math.PI / 180);
  /* into a station from the axonometric: the axonometric flies to the station's eye, turned to its view and zoomed to
     show what the eye will see at its target, and turns perspective only there */
  function axoInto(end) {
    const H = 2 * end.pos.distanceTo(end.tgt) * Math.tan(end.fov / 2 * Math.PI / 180);
    flyTo({ pos: end.pos, tgt: end.tgt, zoom: 2 / H, ortho: true, persp: end });
    ghostMat.visible = false;                                        // flying in is walking already: no faint line, no numbers (placeDots)
  }
  // back to the overview: from a station, it turns axonometric where it stands, then flies out
  function toOverview() {
    if (C.smooth) touched = false;
    if (camera !== ortho) { camAnim = null; setOrtho({ pos: camera.position.clone(), tgt: controls.target.clone(), zoom: 2 / perspH() }); }
    ghostMat.visible = true;
    flyTo(overview());
  }
  const EYE = 1.6, LOOK = C.look || 6;
  let camAnim = null, current = -1, facing = 1;
  function flyTo(to) {
    camAnim = { from: { pos: camera.position.clone(), tgt: controls.target.clone(), fov: camera.fov, zoom: camera.zoom }, to, t0: performance.now() };
    need();
  }
  /* from one station to another the camera walks the line at eye height: 6 m a second, no hop under 1.2 s or over 8 s
     (a long one goes faster), easing in and out; it looks 4 m ahead along the line, turning gently; over its first 0.6 s
     it eases from where the camera was, and over its last 1.5 s it turns into the station's own view */
  const WALK = 6, WALK_MIN = 1.2, WALK_MAX = 8, AHEAD = 4, BLEND = 600;
  // the eye on the line at s metres along it; its level's lift averaged over the 6 m round it, so a change of level in
  // the exploded view is a slope, not a jump
  // The separated walk has its own arc length. Traverse a level change on the
  // drawn connector itself, without averaging a storey drop into either deck.
  function walkDistance(s, from, to) {
    let lo = 0, hi = from.length - 1;
    while (hi-lo > 1) {
      const m = (lo+hi) >> 1;
      if (from[m] < s) lo = m; else hi = m;
    }
    return THREE.MathUtils.mapLinear(s, from[lo], from[hi], to[lo], to[hi]);
  }
  function eyeOn(s, out) {
    if (line.exploded) {
      const path = exTo ? line.exploded : line.curve;
      const distance = exTo ? walkDistance(s, line.distances, path.len) : s;
      path.getPoint(THREE.MathUtils.clamp(distance / path.len.at(-1), 0, 1), out);
      out.y += EYE - LIFT;
      return out;
    }
    const T = line.total, n = line.segs, ds = T / n, W = 3;
    line.curve.getPoint(Math.min(1, Math.max(0, s / T)), out);
    // each ring of the tube stands for ds of the line; its lift counts by how much of [s - W, s + W] it covers
    let o = 0;
    for (let i = Math.floor((s - W) / ds); i <= Math.ceil((s + W) / ds); i++) {
      const a = Math.max(s - W, (i - 0.5) * ds), b = Math.min(s + W, (i + 0.5) * ds);
      if (b > a) o += off(line.ringL[Math.min(n, Math.max(0, i))], exTo) * (b - a);
    }
    out.y += o / (2 * W) - LIFT + EYE; return out;
  }
  /* a tight bend is walked slower: each 25 cm of the line costs 1 + its turn in degrees a metre / 30, so the half circle
     on a ramp's landing takes about four times as long as the same length straight; time goes with the cost */
  let cost = null;
  function walkCost() {
    const T = line.total, n = Math.ceil(T / 0.25), c = [0], a = new THREE.Vector3(), b = new THREE.Vector3(), d0 = new THREE.Vector3(), d1 = new THREE.Vector3();
    for (let i = 1; i <= n; i++) {
      line.curve.getPoint(Math.max(0, (i - 1.5) / n), a); line.curve.getPoint(Math.min(1, (i - 0.5) / n), b); d0.subVectors(b, a).setY(0);
      line.curve.getPoint(Math.max(0, (i - 0.5) / n), a); line.curve.getPoint(Math.min(1, (i + 0.5) / n), b); d1.subVectors(b, a).setY(0);
      const turn = d0.lengthSq() > 1e-8 && d1.lengthSq() > 1e-8 ? d0.angleTo(d1) * 180 / Math.PI / (T / n) : 0;
      c.push(c[i - 1] + (T / n) * (1 + turn / 30));
    }
    if (C.prepared) {
      // Spread a turn over its approach and exit. A tiny change of direction
      // on a sampled stair should never cause a one-frame change in speed.
      const weights = c.slice(1).map((v, i) => v - c[i]);
      for (let i = 0; i < n; i++) {
        let sum = 0, count = 0;
        for (let j = Math.max(0, i - 8); j <= Math.min(n - 1, i + 8); j++) {
          const w = 9 - Math.abs(j - i);
          sum += w * weights[j]; count += w;
        }
        c[i + 1] = c[i] + sum / count;
      }
    }
    return { n, T, c };
  }
  const costAt = s => { const k = Math.min(cost.n, Math.max(0, s / cost.T * cost.n)), i = Math.floor(k), f = k - i;
    return i >= cost.n ? cost.c[cost.n] : cost.c[i] + (cost.c[i + 1] - cost.c[i]) * f; };
  const sAt = q => { let lo = 0, hi = cost.n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cost.c[m] < q) lo = m; else hi = m; }
    const f = (q - cost.c[lo]) / ((cost.c[hi] - cost.c[lo]) || 1); return (lo + Math.min(1, Math.max(0, f))) / cost.n * cost.T; };
  function walkTo(s0, to, d) {                                      // s0: where on the line the walk starts
    if (!cost) cost = walkCost();
    const separated = exTo && line.exploded;
    const distance = s => separated ? walkDistance(s, line.distances, separated.len) : costAt(s);
    const q0 = distance(s0), q1 = distance(to.here);
    const maxSeconds = C.prepared ? 16 : WALK_MAX;
    camAnim = { walk: true, q0, q1, separated, s: s0, dir: Math.sign(to.here - s0), end: eyeView(to, d),
      dur: Math.min(maxSeconds, Math.max(WALK_MIN, Math.abs(q1 - q0) / WALK)) * 1000, t0: performance.now(), tl: performance.now(),
      p0: camera.position.clone(), fov0: camera.fov, look: controls.target.clone().sub(camera.position).normalize() };
    need();
  }
  const ease = k => { const a = 0.15, m = 2 * a * (1 - a);              // speeds up over the first 15%, slows over the last
    return k < a ? k * k / m : k > 1 - a ? 1 - (1 - k) * (1 - k) / m : (k - a / 2) / (1 - a); };
  const sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  // the view is steered by its heading and pitch: a turn goes left or right, never through a flip, at most 100 degrees a
  // second, easing into it; at the end the camera stands at the station and finishes turning to its view
  const wP = new THREE.Vector3(), wQ = new THREE.Vector3(), wD = new THREE.Vector3();
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const angles = v => [Math.atan2(v.x, v.z), Math.asin(Math.max(-1, Math.min(1, v.y / (v.length() || 1))))];
  const TURN = 100 * Math.PI / 180;
  function walkStep(A, now) {
    // Bound catch-up after an expensive frame or a background tab.
    const el = C.prepared ? (A.elapsed = (A.elapsed || 0) + Math.min(40, Math.max(0, now - A.tl))) : now - A.t0;
    const k = Math.min(1, el / A.dur), q = A.q0 + (A.q1 - A.q0) * ease(k);
    const s = A.s = A.separated ? walkDistance(q, A.separated.len, line.distances) : sAt(q);
    const dt = Math.min(C.prepared ? 0.04 : 0.1, Math.max(0.001, (now - A.tl) / 1000)); A.tl = now;
    if (A.yaw === undefined) [A.yaw, A.pitch] = angles(A.look);
    const [yE, pE] = angles(wD.copy(A.end.tgt).sub(A.end.pos));
    let yT = yE, pT = pE;
    if (k < 1) {
      eyeOn(s, wP);
      wD.copy(eyeOn(s + A.dir * AHEAD, wQ)).sub(wP);
      // Keep the last horizontal heading in the lift.
      if (C.prepared && Math.hypot(wD.x, wD.z) < 0.2) {
        if (A.yT === undefined) A.yT = A.yaw;
        A.pT = 0;
      } else if (wD.lengthSq() > 1e-6) {
        // A look-ahead that straddles the lift should keep looking into the hall.
        wD.y = C.prepared && Math.abs(wD.y) > Math.hypot(wD.x, wD.z) ? 0 : wD.y * 0.5;
        [A.yT, A.pT] = angles(wD);
      }
      const w1 = sstep(1 - (A.dur - el) / Math.min(1500, A.dur * 0.5));   // into the station's view over the last 1.5 s
      if (A.yT !== undefined) { yT = A.yT + wrap(yE - A.yT) * w1; pT = A.pT + (pE - A.pT) * w1; }
      const w0 = 1 - sstep(el / BLEND);
      if (!A.separated) wP.lerp(A.p0, w0).lerp(A.end.pos, sstep(1 - (A.dur - el) / BLEND));
    } else wP.copy(A.end.pos);
    const g = 1 - Math.exp(-dt / 0.2), lim = TURN * dt;
    const dy = wrap(yT - A.yaw), dp = pT - A.pitch;
    A.yaw += Math.max(-lim, Math.min(lim, dy * g)); A.pitch += Math.max(-lim, Math.min(lim, dp * g));
    camera.position.copy(wP);
    controls.target.copy(wP).add(wD.set(Math.sin(A.yaw) * Math.cos(A.pitch), Math.sin(A.pitch), Math.cos(A.yaw) * Math.cos(A.pitch)).multiplyScalar(2.5));
    camera.fov = A.fov0 + (A.end.fov - A.fov0) * sstep(el / BLEND); camera.updateProjectionMatrix();
    if (k >= 1 && Math.abs(wrap(yE - A.yaw)) < 0.003 && Math.abs(pE - A.pitch) < 0.003) {
      camera.position.copy(A.end.pos); controls.target.copy(A.end.tgt); camera.fov = A.end.fov; camera.updateProjectionMatrix(); return true; }
    return false;
  }
  // standing at a station: eyes 1.6 m over the floor, looking along the line, onwards (d = 1) or back (d = -1)
  // (lifted with its level, so it also stands on the floors of the exploded view)
  function eyeView(s, d = 1) {
    const pos = s.p.clone().setY(s.p.y + off(s.L, exTo) + EYE);
    const look = dd => { const t = Math.min(1, Math.max(0, (s.here + dd * LOOK) / line.total)), q = line.curve.getPoint(t);
      q.y += off(ringAt(t), exTo) - LIFT + EYE; return { q, gone: Math.abs(t * line.total - s.here) < 1 }; };
    let { q, gone } = look(d), dir;
    // a station may say where it faces, [x, z], when the line runs on from it some other way (the boudoir's window)
    if (s.face && d > 0) dir = new THREE.Vector3(s.face[0] - pos.x, 0, s.face[1] - pos.z);
    else if (!gone) dir = q.sub(pos);
    else { const back = look(-d).q; dir = pos.clone().sub(back); }  // at the end of the line: keep facing the way it came
    if (C.prepared && Math.hypot(dir.x, dir.z) < 0.2) dir.copy(pos).sub(look(-d).q).setY(0);
    dir.y *= 0.5;                                                    // on a ramp, look up or down it, but not steeply
    dir.normalize();
    return { pos, tgt: pos.clone().addScaledVector(dir, 2.5), fov: 62 };
  }
  const box = document.getElementById('stations'), nameEl = document.getElementById('stnName');
  /* ‹ ›: out along the route 1 → N, then back N-1 → 1 facing the other way, and round again; before 1, the overview */
  const SEQ = [];
  function makeDots() {
    dots = stations.map((s, n) => {
      const b = document.createElement('div');                       // not a <button>: the site's button rules would square it off
      b.className = 'stn'; b.tabIndex = 0; b.setAttribute('role', 'button'); b.textContent = n + 1; b.title = `${n + 1}. ${s.name}`;
      b.addEventListener('click', () => (current === n ? goOverview() : goStation(n, 1)));
      b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.click(); } });
      box.appendChild(b);
      return b;
    });
    for (let n = 0; n < stations.length; n++) SEQ.push([n, C.turnAtEnd && n === stations.length - 1 ? -1 : 1]);
    for (let n = stations.length - 2; n >= 0; n--) SEQ.push([n, -1]);
    updateSteps();
  }
  let step = -1;                                                     // place in SEQ; -1 the overview
  function goStation(n, d = 1, k) {
    if (C.turnAtEnd && n === stations.length - 1) d = -1;
    // a walk starts where the camera is on the line: at the station it stands at, or part way along if still walking
    const from = camAnim && camAnim.walk ? camAnim.s : current >= 0 ? stations[current].here : null;
    current = n; facing = d;
    step = k !== undefined ? k : (d > 0 ? n : SEQ.findIndex(([m, e]) => m === n && e === d));
    if (camera === ortho) axoInto(eyeView(stations[n], d));          // in from the overview: perspective on arrival
    else if (from !== null && Math.abs(from - stations[n].here) > 0.5) walkTo(from, stations[n], d);   // along the line
    else flyTo(eyeView(stations[n], d));                             // turning on the spot
    updateSteps();
    dots.forEach((dot, m) => dot.classList.toggle('on', m === n));
    nameEl.hidden = false; nameEl.textContent = `${n + 1}. ${stations[n].name}${d < 0 ? ' · back' : ''}`;
    if (axoBtn) axoBtn.hidden = false;
  }
  function goOverview() {
    current = -1; facing = 1; step = -1; toOverview(); updateSteps();
    dots.forEach(d => d.classList.remove('on'));
    nameEl.hidden = true;
    if (axoBtn) axoBtn.hidden = true;
  }
  const goStep = k => { const [n, d] = SEQ[k]; goStation(n, d, k); };
  /* back to the overview: the word Axonometric in the bar, shown only while at a station, or Esc; also ‹ at the first
     station, or the dot of the station stood at */
  const axoBtn = document.getElementById('tAxo');
  if (axoBtn) axoBtn.addEventListener('click', goOverview);
  addEventListener('keydown', e => { if (e.key === 'Escape' && current >= 0) goOverview(); });
  const prevBtn = document.getElementById('prev'), nextBtn = document.getElementById('next'), routeBtn = document.getElementById('tRoute');
  function updateSteps() {
    const on = routeG.visible && stations.length > 0;
    prevBtn.disabled = !on || current < 0; nextBtn.disabled = !on;
  }
  prevBtn.addEventListener('click', () => (step <= 0 ? goOverview() : goStep(step - 1)));
  nextBtn.addEventListener('click', () => (step === -1 ? goStep(0) : goStep((step + 1) % SEQ.length)));
  // the page opens on the building alone: the promenade and its stations come with the Promenade button
  routeG.visible = false; box.hidden = true; routeBtn.classList.remove('active');
  let restoreWalls;
  routeBtn.addEventListener('click', () => {
    if (C.smooth && !line) buildRoute();
    routeG.visible = !routeG.visible; routeBtn.classList.toggle('active', routeG.visible);
    if (C.smooth) {
      routeBtn.setAttribute('aria-pressed', String(routeG.visible));
      if (routeG.visible) {
        restoreWalls = wallGroups[0].visible;
        setWalls(false);
      } else if (restoreWalls !== undefined) setWalls(restoreWalls);
    }
    if (C.prepared) {
      document.getElementById('routes').hidden = !routeG.visible;
      document.getElementById('steps').hidden = !routeG.visible;
      if (!routeG.visible && current >= 0) goOverview();
    }
    box.hidden = !routeG.visible; updateSteps(); need();
  });
  /* several promenades (C.routes): a button each in #routes; choosing one goes back to the overview, draws that route
     with its own stations, and shows the promenade if it was hidden */
  const routeBtns = [...document.querySelectorAll('#routes button')];
  function setRoute(i) {
    if (!line || i === routeNo) return;
    goOverview();
    routeG.children.slice().forEach(o => { routeG.remove(o); if (o.geometry !== capGeo) o.geometry.dispose(); });
    stations.length = 0; SEQ.length = 0; caps = []; box.replaceChildren(); dots = []; line = null; occ = [];
    routeNo = i; buildRoute();
    routeBtns.forEach(b => b.classList.toggle('active', +b.dataset.r === i));
    if (!routeG.visible) routeBtn.click();
    updateSteps(); need();
  }
  routeBtns.forEach(b => { b.classList.toggle('active', +b.dataset.r === routeNo); b.addEventListener('click', () => setRoute(+b.dataset.r)); });
  // Walls: the walls and glass, hidden when the page opens (the button is turned off once the model has none)
  const wallsBtn = document.getElementById('tWalls');
  function setWalls(on) { wallGroups.forEach(g => { g.visible = on; }); bareGroups.forEach((g, i) => { g.visible = !on || (i > 0 && C.exposedWallHeights && ex > 0.01); }); if (wallsBtn) wallsBtn.classList.toggle('active', on);
    if (C.smooth) wallsBtn?.setAttribute('aria-pressed', String(on));
    need();
  }
  if (wallsBtn) wallsBtn.addEventListener('click', () => {
    restoreWalls = undefined;
    setWalls(!wallGroups[0].visible);
  });
  /* Black, the page's own look (on a page with a Line button, #tLine): the building inverted, black with thin white
     edges, on the same white page with the promenade still red, as an ink drawing. Line turns it back to the white model
     with grey lines, and is underlined while it is. Every face and line takes its colour from MAT, so the swap is only a
     change of colours there (and the Savoye walls' own copy of MAT.solid). A page without the button stays white. */
  const lineBtn = document.getElementById('tLine');
  if (lineBtn || C.smooth) {
    const INK = { solid: 0x111111, columns: 0x111111, edge: 0xe8e8e8, ground: 0xdcdedf, groundEdge: 0xa9acae, glass: 0x3a3d40 };
    const PAPER = {}; for (const k in INK) PAPER[k] = MAT[k].color.getHex();
    const glassOpacity = MAT.glass.opacity;
    function setInk(on) {
      const pal = on ? INK : PAPER;
      for (const k in pal) MAT[k].color.setHex(pal[k]);
      if (wallMaterial !== MAT.solid) wallMaterial.color.setHex(pal.solid);
      MAT.glass.opacity = on ? 0.55 : glassOpacity;
      lineBtn?.classList.toggle('active', !on); need();
    }
    if (C.smooth) {
      const buttons = document.querySelectorAll('#styles button');
      const ink = document.getElementById('tInk');
      let loaded = false, requested;
      const select = async id => {
        requested = id;
        if (id === 'tInk' && !loaded) {
          if (ink.disabled) return;
          ink.disabled = true;
          ink.setAttribute('aria-busy', 'true');
          try {
            const detail = await loader.loadAsync(C.detail);
            studio.mountInk(detail, ex > .01);
            loaded = true;
          } catch (error) {
            console.error(error);
            if (requested === id) C.onInkError?.();
            return;
          } finally {
            ink.disabled = false;
            ink.removeAttribute('aria-busy');
          }
          if (requested !== id) return;
        }
        setInk(id === 'tInk');
        studio.setSmooth(id === 'tSmooth');
        buttons.forEach(b => {
          b.classList.toggle('active', b.id === id);
          b.setAttribute('aria-pressed', String(b.id === id));
        });
      };
      buttons.forEach(b => b.addEventListener('click', () => select(b.id)));
      api.setInk = on => select(on ? 'tInk' : 'tSmooth');
    } else {
      lineBtn.addEventListener('click', () => setInk(lineBtn.classList.contains('active')));
      setInk(true);
      api.setInk = setInk;
    }
  }
  updateSteps();
  let touched = false;
  controls.addEventListener('start', () => { camAnim = null; touched = true; });
  controls.addEventListener('change', need);

  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(1, Math.floor(r.width)), h = Math.max(1, Math.floor(r.height));
    renderer.setSize(w, h, false);
    persp.aspect = w / h; persp.updateProjectionMatrix();
    ortho.left = -w / h; ortho.right = w / h; ortho.updateProjectionMatrix();
    if (C.prepared && api.ready && current < 0 && !touched) {
      if (!camAnim) setOrtho(axoFit(exTo));
      else if (C.smooth && camAnim.to?.ortho) camAnim.to = axoFit(exTo);
    }
    if (C.floorIndex) guideMat.resolution.set(w, h);
    const pr = renderer.getPixelRatio(); MAT.edge.resolution.set(w * pr, h * pr); MAT.groundEdge.resolution.set(w * pr, h * pr);
    need();
  }
  new ResizeObserver(resize).observe(canvas.parentElement);
  resize();
  setOrtho(overview());                                              // framed again once the model is in

  const v = new THREE.Vector3(), w3 = new THREE.Vector3();
  /* in perspective (at or between the stations) a station's number shows only where nothing of the building stands
     between it and the eye: a ray to it, checked every 0.15 s while the camera moves and again once it stops */
  const occRay = new THREE.Raycaster(); let occAt = 0, occ = [], occMeshes = null;
  function updateOcclusion(now) {
    if (camera === ortho) { occ = []; return; }
    if (camAnim && now - occAt < 150) return;
    occAt = now;
    // gathered once the building is in (a list gathered before it was would stay empty, and no number would hide)
    if (!occMeshes || !occMeshes.length) { occMeshes = []; levels.forEach(g => g.traverse(o => { if (o.isMesh && !o.isLineSegments2 && o.material !== MAT.glass) occMeshes.push(o); })); }
    const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };   // hidden walls do not hide it
    const list = occMeshes.filter(shown);
    occ = stations.map((s, index) => {
      if (C.prepared) {
        if (index === current) return true;
        v.copy(s.p).setY(s.p.y + off(s.L) + LIFT).project(camera);
        if (v.z < -1 || v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return true;
      }
      w3.copy(s.p).setY(s.p.y + off(s.L) + LIFT).sub(camera.position);
      const d = w3.length(); if (d < 0.5) return false;
      occRay.set(camera.position, w3.divideScalar(d)); occRay.far = d - 0.3;
      return occRay.intersectObjects(list, false).length > 0;
    });
  }
  function placeDots() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (C.prepared && !routeG.visible) return;
    // Packed storeys have many triangles. Test station visibility only at
    // rest, never on the walking frames or while the model is separating.
    if (C.prepared) {
      const moving = camera === persp && (camAnim || ex !== exTo);
      box.hidden = !!moving;
      if (moving) return;
    }
    const placed = [];
    updateOcclusion(performance.now());
    const flyingIn = !!(camAnim && camAnim.to && camAnim.to.persp);  // on the way in from the axonometric to a station
    stations.forEach((s, n) => {
      v.copy(s.p).setY(s.p.y + off(s.L) + LIFT).project(camera);
      const away = v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05 || n === current || occ[n] || flyingIn;
      dots[n].hidden = away;
      if (away) return;
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
      let a = x, b = y;
      if (C.prepared && camera === ortho) {
        // In elevation, several stops can project to the same point.
        for (let j = 0; j < 80 && placed.some(([u, v]) => Math.hypot(a - u, b - v) < 22); j++) {
          const angle = j * Math.PI / 4, r = 6 * (1 + Math.floor(j / 8));
          a = Math.max(10, Math.min(w - 10, x + r * Math.cos(angle)));
          b = Math.max(10, Math.min(h - 10, y + r * Math.sin(angle)));
        }
        placed.push([a, b]);
      }
      dots[n].style.transform = `translate(${a}px, ${b}px)`;
    });
  }

  const lastPos = new THREE.Vector3(), lastQuat = new THREE.Quaternion(); let lastFov = 0;
  renderer.setAnimationLoop(now => {
    if (camAnim || ex !== exTo) dirty = true;
    if (camAnim && camAnim.walk) { if (walkStep(camAnim, now)) camAnim = null; }
    else if (camAnim) {
      const k = Math.min(1, (now - camAnim.t0) / 1100), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      camera.position.lerpVectors(camAnim.from.pos, camAnim.to.pos, e);
      controls.target.lerpVectors(camAnim.from.tgt, camAnim.to.tgt, e);
      if (camera.isOrthographicCamera) camera.zoom = camAnim.from.zoom * Math.pow(camAnim.to.zoom / camAnim.from.zoom, e);   // zoom evenly
      else camera.fov = camAnim.from.fov + (camAnim.to.fov - camAnim.from.fov) * e;
      camera.updateProjectionMatrix();
      if (k >= 1) { const to = camAnim.to; camAnim = null; if (to.persp) setPersp(to.persp); }
    }
    if (ex !== exTo) {                                               // ease the floors apart or together over about a second
      ex = exTo > ex ? Math.min(exTo, ex + 0.035) : Math.max(exTo, ex - 0.035);
      applyExplode();
    }
    controls.update();                                               // its return value is true every frame, so compare instead
    if (lastPos.distanceToSquared(camera.position) > 1e-10 || 1 - Math.abs(lastQuat.dot(camera.quaternion)) > 1e-12 ||
        lastFov !== (camera.zoom * 1000 + camera.fov)) dirty = true;                        // the camera is still easing to a stop
    if (!dirty) return;
    dirty = false;
    lastPos.copy(camera.position); lastQuat.copy(camera.quaternion); lastFov = camera.zoom * 1000 + camera.fov;
    if (studio?.beforeRender(ex > 0.01, current >= 0, camera, controls.target)) dirty = true;                       // its lamps are still changing
    updateSils();
    if (line?.guide) line.guide.visible = camera === ortho && ghostMat.visible;
    renderer.render(scene, camera);
    placeDots();
  });
  Object.assign(api, { LIFT, goStation, goOverview, setLook, setWalls, getStep: () => step, routeG, wallGroups, renderer, need });
}
