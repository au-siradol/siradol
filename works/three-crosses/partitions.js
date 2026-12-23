/* The two movable partitions, 40 cm of concrete each, in the two parts the working plan shows: a straight one that
   slides west into a slot between the outer rooms, and a curved one that turns about the centre of its track into the
   space behind the windows of the hall before it. Open is the resting place. */
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { TRACKS, PX, P, PANEL_TOP } from './data.js?v=20261223c';

const HALF = 0.2, SECONDS = 4;

export function addPartitions(lc, onChange) {
  const hall = lc.levels[0];
  // the viewer's own materials, so the panels turn black or white with the building
  const face = hall.children.find(o => o.isMesh && !o.isLineSegments2).material, edge = hall.children.find(o => o.isLineSegments2).material;
  const panel = (geo, crease) => { const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, face), new LineSegments2(new LineSegmentsGeometry().setPositions(new THREE.EdgesGeometry(geo, crease).attributes.position.array), edge));
    hall.add(g); return g; };
  const moves = [];
  for (const T of TRACKS) {
    const [cx, cz] = P(T.cx, T.cy), r = T.r / PX, a1 = T.to * Math.PI / 180;
    const s = new THREE.Shape();                                   // the curved part, about its centre
    s.absarc(0, 0, r + HALF, 0, a1, false); s.absarc(0, 0, r - HALF, a1, 0, true); s.closePath();
    const curved = panel(new THREE.ExtrudeGeometry(s, { depth: PANEL_TOP, bevelEnabled: false, curveSegments: 24 }).rotateX(-Math.PI / 2), 20);
    curved.position.set(cx, 0, cz);
    const L = (T.y0 - T.cy) / PX, straight = panel(new THREE.BoxGeometry(2 * HALF, PANEL_TOP, L).translate(0, PANEL_TOP / 2, 0), 20);
    straight.position.set(cx + r, 0, cz + L / 2);
    const far = (T.slot - T.y0) / PX, turn = T.turn * Math.PI / 180, z0 = cz + L / 2;
    moves.push(k => { straight.position.z = z0 + far * k; curved.rotation.y = turn * k; });
  }
  let open = 1, to = 1, last = 0, frame = 0;
  const place = () => { const e = open * open * (3 - 2 * open); moves.forEach(m => m(e)); lc.need(); };
  const tick = now => {
    const d = Math.min(0.5, (now - last) / 1000) / SECONDS; last = now;
    open = to > open ? Math.min(to, open + d) : Math.max(to, open - d);
    place(); frame = open === to ? 0 : requestAnimationFrame(tick);
  };
  const slide = shut => {
    to = shut ? 0 : 1; onChange(shut);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { open = to; place(); return; }
    if (!frame && open !== to) { last = performance.now(); frame = requestAnimationFrame(tick); }
  };
  slide.shut = () => to === 0;
  place();
  return slide;
}
