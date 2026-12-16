/* Villa VPRO, Hilversum (MVRDV, 1993-1997): the numbers the builder (build-vpro.html) and the page draw from.

   Sources: MVRDV's plans and sections as published by ArchEyes ("Villa VPRO Headquarters / MVRDV", 2020; TP010_*
   drawings, 2000 px), and Guus Vreeburg, "Architecture of the interior. MVRDV: Villa VPRO", Archis, May 1997.
   Copies of the drawings are in outputs/vpro/ref (never commit them).

   Facts read off the drawings:
   - the columns stand on a square grid of 8 x 8, 7.2 m apart: plan 2 (second floor) prints 11268 and 6593 mm, which
     give 28.2 px a metre; the columns are 202.5 px apart (7.18 m). Plans 2, 3 and 4 share the same frame.
   - the slab edge stands 1.7 m outside the outer columns: 53.8 m square (Archis rounds it to "50 x 50 x 21").
   - floor tops, measured on both long sections against their 7.2 m footings: 0 (basement), 4.56 (entrance and
     garage), 7.60, 11.02, 14.44, roof 17.15. The floor is Archis's 72 cm sandwich.
   - the voids: every rectangle a plan crosses out (X), read off each plan; plan px -> metres with up() / first().
   - the garage floor turns 180 degrees at its end and becomes the floor over it (both sections: a half circle
     about 1.9 m out, between 4.56 and 7.60, at x 4.2).
   - the floor of the reception level rises towards the south-west corner (plan 2 draws its contours as arcs about
     that corner; the cross-section near that side shows it as an S-curve from 7.60 up to 11.02): Archis's "gently
     raked floor plane" that "curls up" over the entrance.
   - a floor rises in eight steps over three storeys, 11.02 to the roof, 33.5 m long (section 2 with the people on
     the steps): Archis's flight that "shoots up diagonally over three floors".

   My readings (not in the sources):
   - where the stepped floor lies in plan (no plan shows it plainly): the middle band between the two central voids of
     plan 3, z -3.16 to 3.20, rising from west to east; its top steps are spread evenly to meet the roof at 17.15.
   - the raked floor's heights between its arcs (a smooth S from 7.60 at its edge to 11.02 inside rho 12; see CURL).
     Plan 3's floor stands over its lower part, east of x -16 along the south facade, with no room under it there.
   - which voids are open to the sky: all of plan 4's.
   - the basement is drawn as one slab, the ground round the building at the entrance level (4.56) with the sunken
     middle of the forecourt at 0; no walls, glass or the roof's grass and boxes.

   Axes: x along the plans' width (to the right), z down the plans, metres from the middle of the column grid.
   On the plans north is at the bottom (section 1's key), so +z is north and +x is west. */
export const title = 'Villa VPRO';
export const out = 'villa-vpro.glb';

export const LV = { L0: 0, L1: 4.56, L2: 7.60, L3: 11.02, L4: 14.44, R: 17.15 };
export const SLAB = 0.72, ROOF_T = 0.5;
export const EDGE = 26.9;                                   // half the slab's width: 25.2 + 1.7
export const BAY = 7.2, GRID = [-25.2, -18, -10.8, -3.6, 3.6, 10.8, 18, 25.2];
export const COL_R = 0.25;                                  // the plans' column circles, 14 px across

// plan px -> metres. Plans 2-4 as displayed at 1932 px (column 0 at 233, 195.7 px a bay); plan 1 (first floor, entrance)
// at its own 2000 px (column 0 at 387, row 0 at 267, 182.6 px a bay).
const up = (px, py) => [+(0.03679 * px - 33.77).toFixed(2), +(0.03679 * py - 35.72).toFixed(2)];
const first = (px, py) => [+(0.03943 * px - 40.46).toFixed(2), +(0.03943 * py - 35.73).toFixed(2)];
const clampE = v => Math.max(-EDGE, Math.min(EDGE, v));
const rect = (a, b) => { const x0 = clampE(a[0]), z0 = clampE(a[1]), x1 = clampE(b[0]), z1 = clampE(b[1]);
  return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; };
const R = (f, x0, y0, x1, y1) => rect(f(x0, y0), f(x1, y1));
const poly = (f, pts) => pts.map(([x, y]) => f(x, y)).map(([x, z]) => [clampE(x), clampE(z)]);

/* the curl (the raked floor). Plan 2 draws it as four arcs and an outer edge, all quarter-ellipses about the south-west
   corner, each 1.43 times as long along the west facade as along the south one (arcs meet the west facade at z 5.7, 8.1,
   10.0, 11.5 and the south one at x -12.1, -13.8, -15.1, -16.2; the outer edge, where the floor is flat again, meets the
   south facade at x -6.6 and passes x -8.2 at z 15.5). So its height is a function of rho, the distance from the corner
   with z shrunk 1.43 times: 7.60 at the outer edge (rho 20.3) and beyond, 11.02 (level 3) inside rho 12; between, a smooth
   S. Section 1, cut through plan 3's void band (z about 14), has the floor at 11.02 at x -21 and flat at 7.60 from
   x -7: this gives x -20.9 and -8.7. Where it is level 3 high it joins plan 3's floor, flush. */
export const CURL = { corner: [-EDGE, EDGE], k: 1.43, rTop: 12, rEdge: 20.3 };
export const curlRho = (x, z) => Math.hypot(x - CURL.corner[0], (CURL.corner[1] - z) / CURL.k);
export function curlY(x, z) {
  const t = Math.min(1, Math.max(0, (CURL.rEdge - curlRho(x, z)) / (CURL.rEdge - CURL.rTop)));
  return LV.L2 + (LV.L3 - LV.L2) * t * t * (3 - 2 * t);
}
// a quarter-ellipse of the curl's rho about the corner, as a plan polygon
const ellipse = (rho, n = 72) => { const P = [[CURL.corner[0], CURL.corner[1]]];
  for (let i = 0; i <= n; i++) { const a = Math.PI / 2 * i / n; P.push([+(CURL.corner[0] + rho * Math.cos(a)).toFixed(3), +(CURL.corner[1] - CURL.k * rho * Math.sin(a)).toFixed(3)]); }
  return P; };
export const curlOutline = ellipse(CURL.rEdge);              // the whole raked floor; the hole in level 2
export const curlTop = ellipse(CURL.rTop);                   // its level-3 part; a hole in level 3, where the curl takes over
export const inCurl = (x, z) => x >= CURL.corner[0] && z <= CURL.corner[1] && curlRho(x, z) <= CURL.rEdge;

/* the stair from the entrance porch up to the curl (plans 1 and 2 draw it at the same place, x -15.4 to -11.4,
   z 12.0 to 15.6; plan 2's arrow points east on its south half). Two flights: up west along z 12.0-13.8 to a landing at
   the west end, then up east along z 13.8-15.6 onto the curl. The landing's 1 m and the even split are my reading. */
export const PORCH_STAIR = { x0: -15.4, x1: -11.4, z0: 12.0, zm: 13.8, z1: 15.6, land: 1.0 };
export const porchStairHole = rect([PORCH_STAIR.x0, PORCH_STAIR.z0], [PORCH_STAIR.x1, PORCH_STAIR.z1]);

// steps from section 2 (30.6 px a metre, footings 220 px apart): tread ends at section x 370, 460, 560, 645, 890, 1035,
// 1170, 1330, 1395 -> metres from the west edge; heights 11.86, 12.68, 13.50, then 14.44 (the level-4 floor), then four
// even steps to the roof
export const STEPS = { z0: -3.16, z1: 3.20, foot: -21.14, thick: 0.6,
  treads: [[-21.14, -18.20, 11.86], [-18.20, -14.93, 12.68], [-14.93, -12.15, 13.50], [-12.15, -4.15, 14.44],
           [-4.15, 0.59, 15.12], [0.59, 5.00, 15.80], [5.00, 10.23, 16.47], [10.23, 12.35, 17.15]] };
export const stepsBox = rect([STEPS.foot, STEPS.z0], [STEPS.treads.at(-1)[1], STEPS.z1]);
export const stepY = x => { const t = STEPS.treads.find(([a, b]) => x >= a && x <= b); return t ? t[2] : null; };

/* the garage's end, where its floor turns over into the floor above */
export const FOLD = { x: 4.2, z0: -7.69, z1: 14.50 };

/* each level: its outline and the voids cut from it (plan px in the comments' plan) */
const SQ = rect([-EDGE, -EDGE], [EDGE, EDGE]);
export const floors = {
  L0: { y: LV.L0, outline: rect([-25.6, -26.7], [26.4, 26.6]), holes: [] },        // basement block (ground plan)
  L1: { y: LV.L1, outline: SQ, holes: [                                              // first floor (entrance, garage)
    R(first, 1048, 272, 1695, 447),                    // over the double-height room with the 50 m glass wall
    [[FOLD.x, FOLD.z0], [9.42, FOLD.z0], [9.42, EDGE], [FOLD.x, EDGE]].map(([x, z]) => [x, z]),   // the long slot by the fold
    R(first, 1265, 1340, 1707, 1585),                   // the corner void over the lower hall
    poly(first, [[1265, 1100], [1265, 1340], [1500, 1340]]),   // the diagonal stair down
  ] },
  L2: { y: LV.L2, outline: SQ, holes: [                                              // second floor (reception)
    R(up, 712, 242, 822, 635), R(up, 190, 698, 605, 853), R(up, 668, 1088, 972, 1220),
    R(up, 1032, 762, 1172, 1365), R(up, 1032, 1428, 1172, 1700), R(up, 1232, 893, 1380, 1050),
    R(up, 1425, 1285, 1645, 1458), poly(up, [[1418, 695], [1645, 470], [1645, 695]]),
    curlOutline,                                       // the raked floor takes this part of level 2
  ] },
  L3: { y: LV.L3, outline: SQ, holes: [                                              // third floor (restaurant)
    R(up, 212, 418, 420, 463), R(up, 830, 242, 1172, 635), R(up, 448, 698, 605, 853),
    poly(up, [[1232, 698], [1645, 698], [1645, 850], [1388, 850], [1388, 1050], [1232, 1050]]),
    R(up, 668, 1088, 972, 1220), R(up, 1000, 1222, 1168, 1345), R(up, 1232, 1285, 1645, 1428),
    R(up, 272, 1280, 805, 1455),                       // the band over the raked floor, which shows through it
    curlTop,                                           // where the raked floor is level 3 itself
  ] },
  L4: { y: LV.L4, outline: SQ, holes: [                                              // fourth floor
    R(up, 438, 242, 778, 635), R(up, 448, 698, 805, 940), R(up, 838, 1088, 1168, 1220),
    R(up, 1060, 698, 1362, 853), R(up, 1232, 1280, 1388, 1700), R(up, 525, 1385, 800, 1700),
    stepsBox,
  ] },
};
// the roof: plan 4's voids stay open to the sky, and the band of the steps (they come up through it)
floors.R = { y: LV.R, outline: SQ, thick: ROOF_T, holes: [...floors.L4.holes] };

/* the ground: at the entrance level round the building, the middle of the forecourt sunk to the basement (plan 1, west) */
export const FORECOURT = rect(first(175, 460), first(345, 1180));
export const GROUND = { y: LV.L1, size: 80 };

/* the promenade (Archis 1997): forecourt, under the curled floor to the porch, the porch stair up onto the raked floor,
   uphill to the landing in the far corner, right along the west side (level 3) to the foot of the steps, up the steps over three
   storeys, out on the roof */
const ramp = (pts) => pts.map(([x, z, name]) => [x, +curlY(x, z).toFixed(3), z, ...(name ? [name] : [])]);
const stair = (() => { const S = PORCH_STAIR, y0 = LV.L1, yTop = curlY(S.x1, (S.zm + S.z1) / 2), yMid = (y0 + yTop) / 2,
  xL = S.x0 + S.land, za = (S.z0 + S.zm) / 2, zb = (S.zm + S.z1) / 2, r = v => +v.toFixed(3);
  return [[S.x1 + 0.6, y0, za], [S.x1 - 0.1, y0, za], [xL + 0.1, r(yMid), za], [S.x0 + 0.5, r(yMid), (S.z0 + S.z1) / 2, 'Landing of the porch stair'],
          [xL + 0.1, r(yMid), zb], [S.x1 - 0.1, r(yTop), zb]]; })();
// Section 02 shows small flights between the terraces. Their centre line,
// 1.2 m width, 0.28 m going and riser counts are diagrammatic.
export const access = STEPS.treads.map(([x, end, top], i) => {
  const base = i ? STEPS.treads[i-1][2] : LV.L3;
  const count = Math.ceil((top-base)/0.18);
  return { x, top, base, count, rise: (top-base)/count, going: 0.28, width: 1.2 };
});
const steps = access.flatMap(({x,base,top,count,going}, i) => {
  const start = x-(count-1)*going;
  const points = [[start-0.14,base,0], [x+0.14,top,0]];
  if (i === 3) points.push([-8.1, top, 0, 'Halfway up the steps · level 4']);
  return points;
});
export const route = [
  [-31, LV.L1, 16, 'Forecourt'],
  [-24, LV.L1, 18, 'Under the curled floor'],
  [-17.5, LV.L1, 10.6],
  [-12.5, LV.L1, 11, 'Entrance porch'],
  ...stair,
  // uphill in the band plan 3 leaves open over the curl (section 1 is cut here), to the level-3 part by the west facade
  ...ramp([[-10.4, 14.7, 'Top of the stair · the raked floor'], [-10.9, 16.4], [-16.5, 16.4, 'Uphill on the raked floor'], [-21.5, 15.2, 'Corner landing']]),
  [-24.2, LV.L3, 13],
  [-24.2, LV.L3, 0],
  [-23.0, LV.L3, 0, 'Foot of the steps'],
  ...steps,
  [16, LV.R, 0],
  [22, LV.R, 8, 'Roof garden'],
];
