/* Villa Savoye, drawn from numbers: every floor, wall, column, ramp, stair and window frame of the house, read off
   the plans and elevations of a drawing sheet by Vishant Kumar shown on architecture-history.org (image VS004).
   The plans were set on the 4.75 m column grid by their column dots (17.39 px a metre) and read on a 0.5 m grid;
   heights are from the elevations (15.85 px a metre). So each number is good to some 10 cm, and every piece is
   drawn from the same numbers, so they meet. build-savoye.html turns this into works/corbusier/villa-savoye.glb.

   Metres, in the model's frame: x across the house (west -), z along the ramp (north -, the curved glass of the
   entrance hall to the south +), y up. The ground floor at 0, the first floor at 3.10, the roof garden at 6.60;
   each slab 0.30 thick, so the walls of a storey stand from its floor to 2.80 / 6.30.

   A wall is { p: [[x, z], ...] its centre line, t thickness, y0, y1, open: [[s0, s1, head], ...] } where s0-s1 is a
   stretch along the line (m from its first point) left open up to head (a door: head = floor + 2.10, with a lintel
   over it to y1), or { ..., sill } a window between sill and head. arc(cx, cz, r, a0, a1) gives the points of an
   arc, angles in degrees from +x towards +z. */

export const arc = (cx, cz, r, a0, a1, step = 4) => {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / step)), out = [];
  for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; out.push([+(cx + r * Math.cos(a)).toFixed(3), +(cz + r * Math.sin(a)).toFixed(3)]); }
  return out;
};

const G = 0, F = 3.10, R = 6.60;               // floor tops
const GT = 2.80, FT = 6.30, TOP = 9.40;        // slab undersides over the ground and first floors; the solarium's screens
const D = 2.10;                                // door head over its floor
export const levels = { G, F, R, GT, FT, TOP };

/* the house's outline: the first floor and roof slabs (19.2 x 21.44 m) and the ground floor inside its curved glass */
export const box = [-9.28, -11.12, 9.92, 10.32];
const hallC = [0.385, -0.33], hallR = 6.515;   // the curved glass: a half circle about the hall, its straight sides on to z -4.75 (east) and -10.1 (west)

/* the spiral stair: two straight flights side by side (x -4.33 to -2.80) turned by a half circle of winders at the
   east end, about (-2.80, 1.00); the same from the ground to the first floor and from there to the roof */
export const stair = { x0: -4.33, x1: -2.80, z0: 0.0, zm: 1.0, z1: 2.0, c: [-2.80, 1.0], r: 1.0, flight: 5, winders: 6,  // 17 risers a storey
  runs: [[G, F], [F, R]] };
const stairHole = [[-4.33, -0.05], [-2.80, -0.05], ...arc(-2.80, 1.0, 1.05, -90, 90).slice(1, -1), [-2.80, 2.05], [-4.33, 2.05]];

/* the ramp: two lanes 1.15 m wide either side of a centre wall at x 0.33, each flight 8.70 m long from z 2.00 to
   -6.70, a landing from there to the north wall; up the east lane, round the landing, up the west lane. */
export const ramp = {
  east: [0.40, 1.575], west: [-0.95, 0.26], wall: [0.27, 0.39], s: 2.00, n: -6.70,
  flights: [ // lane, y at z 2.00, y at z -6.70
    ['east', G, 1.55], ['west', 3.10, 1.55], ['east', F, 4.85], ['west', R, 4.85]
  ],
  landings: [[1.55, -7.75], [4.85, -8.025]],   // height, north edge (the wall behind it)
  thick: 0.25, parapet: 1.0,
  // parapets where a lane is open at the side: [flight, x0, x1, z from, z to, top no higher than]
  parapets: [[1, -1.07, -0.95, -3.40, 2.00, F], [2, 1.45, 1.55, -5.25, 2.00, FT]]
};

export const slabs = [
  { code: 'F-01', y0: G, y1: G + 0.005,  // the ground floor, inside the glass: a skin on the ground, so its edge line is where it meets the ground
    outline: [[-6.23, -11.15], [7.00, -11.15], [7.00, hallC[1]], ...arc(hallC[0], hallC[1], hallR + 0.05, 0, 180).slice(1, -1), [-6.23, hallC[1]]] },   // out to the faces of the chauffeur's and maids' walls
  { code: 'F-03', y0: GT, y1: F, outline: [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]],
    holes: [[[-1.025, -8.025], [1.575, -8.025], [1.575, 1.95], [-1.025, 1.95]], stairHole] },   // the ramp's hole, its edges on the faces of the walls round it
  { code: 'R-01', kind: 'roof', y0: FT, y1: R,  // the roof garden: open over the hanging garden and the ramp
    outline: [[box[0], box[1]], [box[2], box[1]], [box[2], -5.25], [1.545, -5.25], [1.545, -8.025], [-1.025, -8.025], [-1.025, 1.95],
      [0.33, 1.95], [0.33, 4.30], [box[2], 4.30], [box[2], box[3]], [box[0], box[3]]],
    holes: [stairHole] },
  { code: 'R-02', kind: 'roof', y0: TOP - 0.15, y1: TOP,  // the roof of the stair head
    outline: [[-6.50, -0.20], [-2.80, -0.20], ...arc(-2.80, 1.0, 1.20, -90, 90).slice(1, -1), [-2.80, 2.20], [-4.26, 2.20], [-4.26, 4.40], [-6.50, 4.40]] }
];

/* columns, 0.28 m round, where the plans have them: from the floor they stand on to the slab over it
   ([x, z, y0, y1] or [x, z, y0, y1, radius]) */
const col = (y0, y1, ...pts) => pts.map(([x, z]) => [x, z, y0, y1]);
export const columnR = 0.14;
export const columns = [
  ...col(G, GT, ...[-9.94, -5.19, -0.44, 4.31, 9.06].flatMap(z => [[-9.17, z], [9.83, z]]),
    [-4.42, -11.05], [5.08, -11.05], [-4.42, -9.94], [0.33, -9.94], [-4.42, -6.99], [-1.00, -6.60],
    [-2.51, -1.29], [-1.02, -2.24], [-1.02, 2.06], [-4.42, 2.06], [5.08, -3.28],
    [-4.42, 4.31], [-0.87, 4.31], [1.73, 4.31], [5.08, 4.31], [-4.42, 9.06], [0.33, 9.06], [5.08, 9.06]),
  ...col(F, FT, [-4.42, -6.99], [-4.42, -2.54], [-4.42, 2.06], [-2.51, -1.29], [-1.02, -2.27], [-1.02, 2.06], [0.35, 2.06],
    [0.33, -9.94], [-4.42, 4.31], [0.33, 4.31], [5.08, 4.31], [-4.42, 9.06], [0.33, 9.06], [5.08, 9.06]),
  /* the pilotis of the east and west sides go on up inside the facade to the roof: the plans do not show them (they
     are in the wall), so this is a reading of the structure. 0.22 round, as thick as the facade, on its middle line,
     each in a pier between two lengths of the strip window (z -5.125, -0.40, 4.325; the ends at -9.94 and 9.08 are
     past the window), a few centimetres off the piloti below. */
  ...[-9.17, 9.81].flatMap(x => [-9.94, -5.125, -0.40, 4.325, 9.08].map(z => [x, z, F, FT, 0.11]))
];

/* walls */
const g = (p, t, open = []) => ({ p, t, y0: G, y1: GT, open: open.map(o => o.length === 2 ? [...o, G + D] : o) });
const f = (p, t, open = []) => ({ p, t, y0: F, y1: FT, open: open.map(o => o.length === 2 ? [...o, F + D] : o) });
export const walls = [
  // ground floor
  g([[-4.40, -11.00], [5.05, -11.00]], 0.25),                                     // the back wall
  g([[5.05, -11.00], [5.05, -10.05], [6.90, -10.05], [6.90, -4.75]], 0.20, [[0.10, 0.85]]),   // the chauffeur's rooms
  g([[-4.35, -11.00], [-4.35, -10.10], [-6.13, -10.10], [-6.13, -1.62]], 0.20, [[0.15, 0.80]]), // the maids' wing
  g([[-6.13, -7.85], [3.00, -7.85], [3.55, -7.78], [4.05, -7.55], [4.45, -7.20], [6.90, -4.75]], 0.20, [[4.08, 4.98]]), // across, round to the diagonal
  g([[-0.95, -11.00], [-0.95, -7.85]], 0.15),                                     // the garage
  g([[1.65, -9.90], [1.65, -7.85]], 0.12),
  g([[-0.95, -7.85], [-0.95, -3.40]], 0.15),                                      // the ramp's west side
  { p: [[-0.95, -3.40], [0.28, -2.62]], t: 0.15, y0: G, y1: 1.85 },               // shut under the rising west lane
  g([[1.65, -7.85], [1.65, 2.00]], 0.15),                                         // the ramp's east side, on the hall
  g([[2.60, 1.95], [4.95, 4.30]], 0.15),                                          // the hall's diagonal wall
  g([[-2.10, -7.85], [-2.10, -1.62]], 0.15, [[1.40, 2.10], [2.90, 3.60]]),
  g([[-6.13, -1.62], [-2.10, -1.62]], 0.15, [[1.00, 1.70]]),
  g([[-6.13, -2.45], [-4.40, -2.45], [-4.40, -1.62]], 0.12),
  g([[-6.13, -5.60], [-2.10, -5.60]], 0.20),
  // first floor (the front all round is the facade below)
  f([[-4.45, -11.00], [-4.45, -10.00], [-5.27, -10.00], [-5.27, -7.00], [-4.83, -7.00], [-4.83, -0.11]], 0.15),
  f([[-4.83, -6.67], [-1.10, -6.67]], 0.12),
  f([[-1.10, 2.00], [-1.10, -8.10], [1.62, -8.10], [1.62, -5.25]], 0.15),        // round the ramp
  f([[1.62, -11.00], [1.62, -8.10]], 0.15, [[1.30, 2.00]]),
  f([[5.05, -11.00], [5.05, -5.25], [1.62, -5.25]], 0.15, [[1.40, 2.10]]),        // the guest room, on the terrace
  f([[-9.15, -5.25], [-4.83, -5.25]], 0.15, [[2.55, 3.15], [3.45, 4.10]]),
  f([[-5.88, -5.25], [-5.88, 0.12], [-6.25, 0.12], [-6.25, 4.30]], 0.15, [[6.12, 6.77]]),
  f([[-9.15, -3.88], [-5.88, -3.88]], 0.12),
  f([[-9.15, 1.30], [-6.25, 1.30]], 0.12),
  f([[-9.15, 4.30], [0.33, 4.30]], 0.15, [[0.15, 0.75], [3.55, 4.25], [7.15, 7.90]]), // the hall's south wall
  f([[-4.83, -1.25], [-2.93, -1.25]], 0.12),
  f([[-3.85, -1.25], [-3.85, -0.11]], 0.10),
  f([[-2.93, -0.11], [-2.93, -2.58], [-1.10, -2.58]], 0.12, [[3.45, 4.10]]),
  f([[-4.83, -0.11], [-2.93, -0.11]], 0.12),                                    // on the stair's hole, not over it
  f([[-6.47, 4.30], [-6.47, 10.10]], 0.15),                                       // the kitchen
  f([[-4.33, 4.30], [-4.33, 10.10]], 0.15, [[0.80, 1.65]]),
  // roof: the stair head, the solarium's screens, the bathroom's skylight curb
  { p: [[-6.43, -0.125], [-2.80, -0.125], ...arc(-2.80, 1.0, 1.125, -90, 90).slice(1), [-4.33, 2.125], [-4.33, 4.33], [-6.43, 4.33], [-6.43, -0.125]],   // its inside on the edge of the stair's hole
    t: 0.15, y0: R, y1: TOP, open: [[11.62, 12.37, R + D]] },
  { p: [[-9.15, 1.38], [-6.47, 1.38], [-6.47, 4.22], [-9.15, 4.22], [-9.15, 1.38]], t: 0.20, y0: R, y1: R + 0.40 },
  { spline: [[-7.38, 4.33], [-7.52, 6.25], [-6.62, 7.95], [-5.55, 8.50], [-4.13, 8.62], [-2.80, 8.40], [-1.63, 7.83]], t: 0.15, y0: R, y1: TOP },
  { p: [[-1.63, 7.83], [4.53, 7.83], [4.53, 9.22], [5.95, 9.22]], t: 0.15, y0: R, y1: TOP, open: [[0.13, 1.53, 9.00, 7.75]] }, // the window at the ramp's end
  { spline: [[5.95, 9.22], [7.00, 8.55], [7.52, 7.45], [7.60, 6.75], [7.30, 5.95], [6.70, 5.42], [5.70, 5.25]], t: 0.15, y0: R, y1: TOP },
  { p: [[-1.10, 1.95], [-1.10, -8.10], [1.62, -8.10], [1.62, -5.25]], t: 0.15, y0: R, y1: R + 1.0 }, // round the ramp's hole, where the roof is under it
  // the fireplace in the salon and its flue through the roof
  { box: [3.45, 8.20, 4.45, 9.95], y0: F, y1: F + 0.95 },
  { box: [3.80, 8.85, 4.20, 9.25], y0: F, y1: TOP + 0.20 }
];

/* the facade of the first floor: a band all round, 0.22 thick, from the slab's underside to the roof, with the
   strip window from 4.15 to 5.20 in four lengths a side, 1.35 m in from the corners; where the terrace is behind
   it the window is an open slot, with no frame */
export const facade = { t: 0.22, y0: GT + 0.07, y1: R,   // from just over the cut at 2.85 (villa-savoye.html wallBreaks), so none of it falls to the ground level
  sill: 4.15, head: 5.20, inset: 1.35, lengths: 4, gap: 0.16, panes: 4,
  open: { N: [3], E: [0, 1, 2] } };   // which lengths (0 from the west / north end) are open slots

/* window frames, no glass: { p path, y0, y1, n posts or every metres, rails [heights], skip [[s0, s1]] } */
const hall = [[-6.13, -1.62], [-6.13, hallC[1]], ...arc(hallC[0], hallC[1], hallR, 180, 0).slice(1, -1), [6.90, hallC[1]], [6.90, -4.75]];
export const frames = [
  { p: hall, y0: G + 0.005, y1: GT, every: 1.10, rails: [2.10], door: [-1.10, 1.83] },   // the curved glass round the hall, the entrance in its middle
  { p: [[0.40, 4.20], [9.75, 4.20]], y0: F, y1: FT, every: 1.17, rails: [F + 2.10] }, // the salon's sliding wall on the terrace
  { p: [[0.33, 2.00], [0.33, 4.20]], y0: F, y1: FT, every: 1.10, rails: [F + 2.10] }, // the hall's glass on the terrace
  { p: [[1.62, -5.25], [1.62, 1.95]], y0: F, y1: FT, every: 1.20, rails: [] },       // the ramp's glass on the terrace
  { p: [[-1.50, 7.83], [-0.10, 7.83]], y0: 7.75, y1: 9.00, every: 0.70, rails: [] }  // the window in the solarium's screen
];
