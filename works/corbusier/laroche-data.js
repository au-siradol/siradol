/* Villa La Roche (Maison La Roche), drawn from numbers, in the same form as savoye-data.js; build-savoye.html?data=laroche
   turns it into works/corbusier/villa-la-roche.glb.

   Sources. The outline is the cadastre's (OpenStreetMap way 85224488, from the 2010 French cadastre): the block 17.1
   x 8.06 m, the gallery wing 9.0 m out from it. The rooms, the hall, the bridge, the stair, the ramp and the column are
   read off the Fondation Le Corbusier's plans of the ground, first and second floors (FLC 2049-5522, Agence
   Pierre-Antoine Gatier 2018, pp. 12-14), each page set on the cadastre's outline by its party walls (the pages are
   stretched, each its own way: about 84.6 px a metre across and 91.4 along on the first floor's), so a number is good
   to some 10 cm. Heights are the SketchUp model's that the page used before (first floor 2.95, library 5.35, the
   gallery's roof 7.8; the private side's second floor 5.95 and roof 9.05): not checked, no dimensioned section found.
   The gallery's light is read off the Fondation's photographs (the leaflet "The Maison La Roche", FLC): the house from
   the forecourt in 1926 (a strip window round the top of the curved wall, 6.3 to 7.45, scaled off the photograph), the
   ramp in 1926 (strip windows high on both sides, none at eye level: "the gallery does not offer direct views on to the
   exterior") and the gallery after 1928 (the sheet-metal light shelf on brackets along the straight wall, under the
   high windows: it keeps the sun off the paintings and throws the light up onto the ceiling). Good to some 20 cm.
   Readings, not measured: the hall stair (the plans draw it unclearly: placed by the descriptions, "the stairway to
   the library and gallery thrusts forward into the hallway", a little balcony above it), the windows, the column
   under the middle of the curve and the one at the wing's far corner (the SketchUp model's).

   Metres, in the model's frame: x along the block (the gallery's end +, Maison Jeanneret's side -), z across it (the
   party wall at the back +7.17, the forecourt -; the wing runs out to -10), y up. Walls as in savoye-data.js:
   { p centre line, t, y0, y1, open: [[s0, s1, head, sill?], ...] }. */

export const title = 'Villa La Roche', out = 'villa-la-roche.glb';

const G = 0, F = 2.95, FU = 2.65;              // the first floor's top and underside (gallery, bridge, dining room)
const L = 5.35, LU = 5.10;                     // the library
const P = 5.95, PU = 5.65;                     // the private side's second floor
const RL = 7.80, RLU = 7.50;                   // the roof over the hall, the gallery and the library
const RP = 9.05, RPU = 8.75;                   // the private side's roof
export const levels = { G, F, FU, L, LU, P, PU, RL, RLU, RP, RPU };

/* the gallery's curved wall, its outer face, measured off the first floor's plan every 0.6 m: out to x 6.44 at its
   middle, 5.45 from the wing's straight side (the cadastre: 5.7) */
/* a smooth curve through the measured points (Catmull-Rom), a point every 5 cm or so: the curved wall, the slabs'
   edge and the ramp all follow it, so none of them breaks into straight lengths */
const smooth = (P, step = 0.05) => {
  const out = [P[0]];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || P[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      out.push([+f(0).toFixed(4), +f(1).toFixed(4)]);
    }
  }
  return out;
};
const curveM = [[7.55, -0.96], [6.9, -1.8], [6.66, -3], [6.48, -4.2], [6.44, -5.4], [6.46, -6.4], [6.6, -7.4], [6.85, -8.4], [7.2, -9.3], [7.45, -10.0]];
const curve = smooth(curveM);
const plenP = P => P.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - P[i][0], q[1] - P[i][1]), 0);
const trim = (P, a, b) => {                    // the stretch of a path from a to b along it
  const out = []; let s = 0;
  for (let i = 1; i < P.length; i++) {
    const p = P[i - 1], q = P[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), pt = u => [p[0] + (q[0] - p[0]) * (u - s) / l, p[1] + (q[1] - p[1]) * (u - s) / l];
    if (s + l > a && s < b) { if (!out.length) out.push(pt(Math.max(a, s))); out.push(pt(Math.min(b, s + l))); }
    s += l;
  }
  return out;
};
const curveC = curve.map(([x, z]) => [x + 0.125, z]), curveL = plenP(curveC);
const sAtZ = (P, z) => {                       // how far along a path it first comes to z
  let s = 0;
  for (let i = 1; i < P.length; i++) {
    const p = P[i - 1], q = P[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if ((p[1] - z) * (q[1] - z) <= 0 && p[1] !== q[1]) return s + l * (p[1] - z) / (p[1] - q[1]);
    s += l;
  }
  return s;
};
/* the gallery's high windows, matched to two photographs of the gallery today with the model's camera set on them
   (outputs/laroche/photomatch.html, not kept here): both sills at 6.22 (6.19-6.27 off the two), the heads at the
   ceiling (the photographs put it at 7.15-7.4, the model's roof at 7.50: left as it is). In the curved wall a pane
   every 0.5 and one dark pier, 0.3 wide, 3.55 from the library's edge; the straight wall's window runs unbroken (the
   two round posts read off the photographs at the light shelf's brackets, 2.95 and 6.25 from the block, are left out). */
const HS = 6.22, HH = 7.45;
const sPier = sAtZ(curveC, -3.55), sEnd = sAtZ(curveC, -9.75);
const upper = [[11.9, 7.17], [-5.2, 7.17], [-5.2, -0.96], [2.1, -0.96], [2.1, 1.0], [7.25, 1.0], [7.25, -0.96], ...curve, [11.9, -10.0]];
export const box = [-5.2, -10.0, 11.9, 7.17];

const privateTop = [[-5.2, -0.96], [2.1, -0.96], [2.1, 7.17], [-0.6, 7.17], [-0.6, 3.0], [-5.2, 3.0]];   // open over the terrace (11) and the yard (16)
export const slabs = [
  { code: 'F-01', y0: G, y1: G + 0.005,       // the ground floor, inside the walls: the forecourt runs in under the hall's front at z 1.0
    outline: [[-5.2, -0.96], [2.1, -0.96], [2.1, 1.0], [11.9, 1.0], [11.9, 7.17], [-5.2, 7.17]] },
  { code: 'F-02', y0: FU, y1: F, outline: upper,   // the first floor: the bridge across the front of the hall, the void behind it
    holes: [[[2.1, 3.0], [7.25, 3.0], [7.25, 6.92], [2.1, 6.92]]] },
  { code: 'F-03', y0: LU, y1: L,               // the library, and its little balcony over the hall stair
    outline: [[7.25, -0.96], [11.9, -0.96], [11.9, 7.17], [7.25, 7.17], [7.25, 5.9], [6.4, 5.9], [6.4, 5.0], [7.25, 5.0]] },
  { code: 'F-04', y0: PU, y1: P, outline: privateTop },
  { code: 'R-01', kind: 'roof', y0: RLU, y1: RL,
    outline: [[2.1, 7.17], [2.1, 1.0], [7.25, 1.0], [7.25, -0.96], ...curve, [11.9, -10.0], [11.9, 7.17]] },
  { code: 'R-02', kind: 'roof', y0: RPU, y1: RP, outline: privateTop }
];

/* the hall stair: one straight flight 0.90 wide beside the bedroom's wall, its foot near the back of the hall, rising
   towards the entrance onto the bridge's end; 16 risers of 0.184, goings of 0.24 */
export const flights = [{ from: [6.85, 6.6], to: [6.85, 3.0], w: 0.9, y0: G, y1: F, n: 16 }];

/* the ramp, up the inside of the curved wall from near the gallery's far end (room behind its foot to walk on) to the library's edge, 1.0 wide (the plans'
   lines), its centre 0.75 in from the wall's outer face; a parapet on its open side */
export const curvedRamps = [{
  c: smooth([[8.05, -9.1], [7.7, -8.4], [7.4, -7.4], [7.25, -6.4], [7.23, -5.4], [7.27, -4.2], [7.45, -3], [7.75, -2.0], [8.25, -0.96]]),
  w: 1.0, y0: F, y1: L, thick: 0.12, parapet: { side: -1, h: 1.0, t: 0.06 }
}];

/* columns [x, z, y0, y1, radius or half width, shape]: the square post the ground plan draws by the hall (7.85, -1.1);
   the round piloti under the middle of the curve (the SketchUp model's, at 7.5, -5.4: the Fondation's educational guide
   on the house, FLC, draws its dot on the ground plan, p. 5, at about 7.6, -5.1, and shows it, p. 6); the hall's
   corner. The wing's back stands on the party wall (below), not on a column: the round post the SketchUp model had at
   its near corner (11.77, -0.87), which no plan draws, is gone */
export const columnR = 0.125;
export const columns = [
  [7.85, -1.1, G, FU, 0.15, 'square'],
  [7.5, -5.4, G, FU, 0.125],
  [2.27, 1.15, G, RLU, 0.125]
];

/* walls: outer 0.25, inner 0.20; a wall stood in bands storey by storey where it has windows one over another */
const w = (p, t, y0, y1, open = []) => ({ p, t, y0, y1, open });
const front = [[-5.2, -0.835], [2.1, -0.835]], hallFront = [[2.1, 1.125], [7.25, 1.125]];
export const walls = [
  // the party walls at the back and at Maison Jeanneret's end, solid
  w([[2.1, 7.045], [11.9, 7.045]], 0.25, G, RLU),
  w([[-5.2, 7.045], [2.1, 7.045]], 0.25, G, RPU),
  w([[-5.075, -0.96], [-5.075, 7.17]], 0.25, G, RPU),
  // the private side's front: the garage door and a window; the dining room's and the second floor's strip windows
  w(front, 0.25, G, FU, [[0.3, 2.6, 2.3], [3.2, 6.9, 2.1, 0.9]]),
  w(front, 0.25, FU, PU, [[0.4, 6.9, F + 2.1, F + 0.9]]),
  w(front, 0.25, PU, RPU, [[0.4, 6.9, P + 2.1, P + 0.9]]),
  w([[1.975, -0.96], [1.975, 1.0]], 0.25, G, RPU),                 // the side of the private block, at the hall's corner
  // the hall's front: the entrance door between two windows; over the bridge the big glazing, from 1.0 over its floor
  w(hallFront, 0.25, G, FU, [[0.3, 2.0, 2.1, 0.9], [2.35, 3.35, 2.1], [3.7, 4.9, 2.1, 0.9]]),
  w(hallFront, 0.25, FU, RLU, [[0.15, 5.0, 7.2, F + 1.0]]),
  w([[7.375, -0.96], [7.375, 1.0]], 0.25, FU, RLU),                // the wing's end over the forecourt, beside the hall
  w([[7.25, 1.125], [11.9, 1.125]], 0.25, G, FU, [[0.8, 3.8, 2.1, 0.9]]),   // the bedroom's front, under the gallery
  w([[11.775, 1.0], [11.775, 7.17]], 0.25, G, FU),                 // the gallery's end of the block
  w([[11.775, -0.96], [11.775, 7.17]], 0.25, FU, RLU, [[2.0, 7.5, L + 2.0, L + 0.9]]),   // the library's end window
  // the gallery wing: the straight side and the curved wall, each with a strip window high up; the far end; the pilotis
  w([[11.775, 1.0], [11.775, -9.75]], 0.25, G, FU),                  // under it, the party wall the ground plan draws all along the wing
  w([[11.775, -0.96], [11.775, -10.0]], 0.25, FU, HS),
  w([[11.775, -0.96], [11.775, -10.0]], 0.25, HS, RLU, [[0.04, 8.79, HH]]),
  w([[11.9, -9.875], [7.45, -9.875]], 0.25, FU, RLU, [[0.28, 0.77, F + 1.94, F + 0.75]]),   // a narrow window by the straight wall
  w([[11.9, -9.875], [7.45, -9.875]], 0.25, G, FU, [[1.9, 2.9, 2.1]]),   // the garden wall under the wing's end, a gate in it
  w(curveC, 0.25, FU, HS, [[sEnd - 0.5, sEnd - 0.05, F + 1.87, F + 0.9]]),   // a small window by the far end (its sill hidden: a reading)
  w(curveC, 0.25, HS, RLU, [[0.4, sPier - 0.15, HH], [sPier + 0.15, sEnd - 0.05, HH]]),
  // inside: the hall's side towards the private block (a door at the ground, the bridge's way into the dining room)
  w([[2.0, 1.0], [2.0, 7.17]], 0.2, G, FU, [[4.0, 4.9, 2.1]]),
  w([[2.0, 1.0], [2.0, 7.17]], 0.2, FU, RPU, [[0.1, 2.0, F + 2.1]]),
  // the bedroom (4) and the toilets (5) on the ground floor
  w([[7.35, 1.0], [7.35, 5.0], [10.2, 5.0]], 0.2, G, FU),
  w([[10.2, 5.0], [10.2, 7.17]], 0.2, G, FU, [[0.6, 1.4, 2.1]]),
  // the first floor's parapet along the hall void, from the stair's head to the back; the library's side, open at the balcony
  w([[7.35, 3.0], [7.35, 6.92]], 0.2, F, F + 1.0),
  w([[7.35, 1.0], [7.35, 7.17]], 0.2, LU, RLU, [[4.0, 4.9, RLU]]),
  w([[2.1, 3.05], [6.4, 3.05]], 0.1, F, F + 1.0),                  // the bridge's parapet over the void
  // the library's edge over the gallery: the concrete bookshelf that is its guard, from a downstand under the floor
  // (photographs: 4.88 to 6.13, a rail 0.5 over it), from the ramp's head to the straight wall
  w([[8.75, -0.86], [11.65, -0.86]], 0.2, 4.88, 6.13),
  // the private side: the dining room's wall on the terrace, the second floor's on the yard, the pantry's side
  w([[-5.2, 3.0], [-0.6, 3.0]], 0.2, FU, PU, [[0.3, 2.8, F + 2.1, F + 0.9], [3.2, 4.0, F + 2.1]]),
  w([[-5.2, 3.0], [-0.6, 3.0]], 0.2, PU, RPU, [[0.4, 4.2, P + 2.1, P + 0.9]]),
  w([[-0.6, 3.0], [-0.6, 7.17]], 0.2, FU, RPU)
];

/* window frames, no glass, single lines (savoye-data.js) */
export const frames = [
  { p: [[2.25, 1.125], [7.1, 1.125]], y0: F + 1.0, y1: 7.2, every: 1.0, rails: [5.6] },   // the hall's big glazing
  { p: [[2.4, 1.125], [4.1, 1.125]], y0: 0.9, y1: 2.1, every: 0.85, rails: [] },
  { p: [[5.8, 1.125], [7.0, 1.125]], y0: 0.9, y1: 2.1, every: 0.6, rails: [] },
  { p: [[8.05, 1.125], [11.05, 1.125]], y0: 0.9, y1: 2.1, every: 1.0, rails: [] },          // the bedroom
  { p: [[-2.0, -0.835], [1.7, -0.835]], y0: 0.9, y1: 2.1, every: 0.93, rails: [] },
  { p: [[-4.8, -0.835], [1.7, -0.835]], y0: F + 0.9, y1: F + 2.1, every: 1.08, rails: [] }, // the dining room
  { p: [[-4.8, -0.835], [1.7, -0.835]], y0: P + 0.9, y1: P + 2.1, every: 1.08, rails: [] },
  { p: [[11.775, 1.04], [11.775, 6.54]], y0: L + 0.9, y1: L + 2.0, every: 1.1, rails: [] }, // the library
  { p: [[11.775, -1.0], [11.775, -2.85]], y0: HS, y1: HH, every: 0.93, rails: [] },       // the gallery's high windows
  { p: [[11.775, -3.05], [11.775, -6.15]], y0: HS, y1: HH, every: 1.03, rails: [] },
  { p: [[11.775, -6.35], [11.775, -9.75]], y0: HS, y1: HH, every: 1.13, rails: [] },
  { p: trim(curveC, 0.4, sPier - 0.15), y0: HS, y1: HH, every: 0.5, rails: [] },
  { p: trim(curveC, sPier + 0.15, sEnd - 0.05), y0: HS, y1: HH, every: 0.5, rails: [] },
  { p: trim(curveC, sEnd - 0.5, sEnd - 0.05), y0: F + 0.9, y1: F + 1.87, every: 0.45, rails: [] },
  { p: [[11.62, -9.875], [11.13, -9.875]], y0: F + 0.75, y1: F + 1.94, every: 0.49, rails: [] },
  { p: [[8.75, -0.86], [11.65, -0.86]], y0: 6.13, y1: 6.63, every: 0.97, rails: [] },      // the library's rail over its guard
  { p: [[-4.9, 3.0], [-2.4, 3.0]], y0: F + 0.9, y1: F + 2.1, every: 0.83, rails: [] },
  { p: [[-4.8, 3.0], [-1.0, 3.0]], y0: P + 0.9, y1: P + 2.1, every: 0.95, rails: [] }
];

/* the gallery's light shelf (1928), matched to the photographs: a sheet-metal plate along the straight wall from the
   library's edge to 1.15 short of the far end, its lower edge on the ends of two L-shaped brackets (2.95 and 6.25
   from the block; arm 0.66 out from the wall's face, its top at 6.13, 0.09 under the sill; leg 0.66 down the wall),
   tilted up into the room: its upper edge 0.21 further in and 0.31 higher (some 56 degrees). The builder's fins:
   u out from the line, - is inside here; the wall's inside face at -0.125 */
export const fins = [{ p: [[11.775, -1.0], [11.775, -8.6]], wall: -0.125, u0: -0.785, y0: 6.13, u1: -0.995, y1: 6.44, t: 0.02, at: [1.95, 5.25], drop: 0.66 }];
