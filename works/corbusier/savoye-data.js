/* Villa Savoye, drawn from numbers: every floor, wall, column, ramp, stair and window frame of the house, read off
   the plans and elevations of a drawing sheet by Vishant Kumar shown on architecture-history.org (image VS004).
   The plans were set on the 4.75 m column grid by their column dots (17.39 px a metre) and read on a 0.5 m grid;
   heights are from the elevations (15.85 px a metre). So each number is good to some 10 cm, and every piece is
   drawn from the same numbers, so they meet. build-savoye.html turns this into works/corbusier/villa-savoye.glb.

   Metres, in the model's frame: x across the house (west -), z along the ramp (north -, the curved glass of the
   entrance hall to the south +), y up. Heights from Zaparain, Ramos, Llamazares and Barba, "Los planos de estructura de
   la Villa Savoye", Informes de la Construccion 74 (566) e448, 2022 (measured in the house and on the contractor's
   structure drawings): 2.89 clear on the ground floor and 3.15 on the first; the slab 0.23 (18 + 5) inside, 0.17
   (12 + 5) under the first floor's terrace and the roof garden. So the ground floor at 0, its ceiling at 2.89, the
   first floor at 3.12, its ceiling at 6.27, the roof garden at 6.44; the walls of a storey stand to 2.89 / 6.27.

   A wall is { p: [[x, z], ...] its centre line, t thickness, y0, y1, open: [[s0, s1, head], ...] } where s0-s1 is a
   stretch along the line (m from its first point) left open up to head (a door: head = floor + 2.10, with a lintel
   over it to y1), or { ..., sill } a window between sill and head. arc(cx, cz, r, a0, a1) gives the points of an
   arc, angles in degrees from +x towards +z. */

export const arc = (cx, cz, r, a0, a1, step = 4) => {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / step)), out = [];
  for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; out.push([+(cx + r * Math.cos(a)).toFixed(3), +(cz + r * Math.sin(a)).toFixed(3)]); }
  return out;
};

const G = 0, F = 3.12, R = 6.44;               // floor tops (e448: 2.89 + 0.23; 3.12 + 3.15 + 0.17)
const GT = 2.89, FT = 6.27, TOP = 9.40;        // slab undersides over the ground and first floors; the solarium's screens
const FX = F - 0.17;                           // the underside of the first floor's terrace, a thinner slab (e448)
const D = 2.10;                                // door head over its floor
export const levels = { G, F, R, GT, FT, TOP, FX };

/* the house's outline: the first floor and roof slabs (19.2 x 21.44 m) and the ground floor inside its curved glass */
export const box = [-9.28, -11.12, 9.92, 10.32];
const hallC = [0.385, -0.33], hallR = 6.515;   // the curved glass: a half circle about the hall, its straight sides on to z -4.75 (east) and -10.1 (west)

/* the spiral stair: two straight flights side by side (x -4.33 to -2.80) turned by a half circle of winders at the
   east end, about (-2.80, 1.00); the same from the ground to the first floor and from there to the roof */
export const stair = { x0: -4.33, x1: -2.80, z0: 0.0, zm: 1.0, z1: 2.0, c: [-2.80, 1.0], r: 1.0, flight: 5, winders: 6,  // 17 risers a storey
  runs: [[G, F], [F, R]] };
const stairHole = [[-4.33, -0.05], [-2.80, -0.05], ...arc(-2.80, 1.0, 1.05, -90, 90).slice(1, -1), [-2.80, 2.05], [-4.33, 2.05]];

/* the ramp: two lanes 1.18 m wide either side of a centre wall at x 0.33, each flight 8.65 m long from z 1.95 (the
   floors' edge at the ramp's head) to -6.70, a landing from there to the north wall; up the east lane, round the
   landing, up the west lane. Each lane runs from the centre wall's face to the line of the walls and columns at its
   side: x -0.95 on the west (the faces of columns 13, 18 and 25, and of the walls and the floors' edges above them),
   1.575 on the east. */
export const ramp = {
  east: [0.39, 1.575], west: [-0.95, 0.27], wall: [0.27, 0.39], s: 1.95, n: -6.70,
  flights: [ // lane, y at z 1.95, y at z -6.70
    ['east', G, 1.56], ['west', F, 1.56], ['east', F, 4.78], ['west', R, 4.78]
  ],
  landings: [[1.56, -7.75], [4.78, -8.025]],   // height, north edge (the wall behind it); half way up each storey
  thick: 0.06, parapet: 1.0,                   // the ramp is a slab of 6 cm, its sides screens of 6 cm (e448, p. 10)
  // parapets where a lane is open at the side: [flight, x0, x1, z from, z to, top no higher than]
  parapets: [[1, -1.07, -0.95, -3.40, 1.95, F], [2, 1.45, 1.55, -5.25, 1.95, FT]]
};

/* the first floor's terrace, open to the sky: out to the house's edges, in to the ramp's glass, the hall's glass and
   the salon's sliding wall */
const terrace = [[1.62, -5.25], [box[2], -5.25], [box[2], 4.20], [0.33, 4.20], [0.33, 1.95], [1.62, 1.95]];
const onTerrace = (x, z) => x > 0.33 && z > -5.25 && z < 4.20 && (x > 1.62 || z > 1.95);

export const slabs = [
  { code: 'F-01', y0: G, y1: G + 0.005,  // the ground floor, inside the glass: a skin on the ground, so its edge line is where it meets the ground
    outline: [[-6.23, -11.15], [7.00, -11.15], [7.00, hallC[1]], ...arc(hallC[0], hallC[1], hallR + 0.05, 0, 180).slice(1, -1), [-6.23, hallC[1]]] },   // out to the faces of the chauffeur's and maids' walls
  { code: 'F-03', y0: GT, y1: F, outline: [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]],
    holes: [[[-0.95, -8.025], [1.575, -8.025], [1.575, 1.95], [-0.95, 1.95]], stairHole, terrace] },   // the ramp's hole, its edges on the faces of the walls round it and on the ramp's sides
  { code: 'F-04', y0: FX, y1: F, outline: terrace },  // the terrace, 0.17 thick (e448)
  { code: 'R-01', kind: 'roof', y0: FT, y1: R,  // the roof garden: open over the hanging garden and the ramp
    outline: [[box[0], box[1]], [box[2], box[1]], [box[2], -5.25], [1.575, -5.25], [1.575, -8.025], [-0.95, -8.025], [-0.95, 1.95],
      [0.33, 1.95], [0.33, 4.30], [box[2], 4.30], [box[2], box[3]], [box[0], box[3]]],
    holes: [stairHole] },
  { code: 'R-02', kind: 'roof', y0: TOP - 0.15, y1: TOP,  // the roof of the stair head
    outline: [[-6.50, -0.20], [-2.80, -0.20], ...arc(-2.80, 1.0, 1.20, -90, 90).slice(1, -1), [-2.80, 2.20], [-4.26, 2.20], [-4.26, 4.40], [-6.50, 4.40]] }
];

/* columns, where the plans have them, from the floor they stand on to the slab over it ([x, z, y0, y1], then a
   radius, or a half width and 'square'). Sizes as built, with their plaster, from e448 (p. 8): the ground floor's
   pilotis 0.28 round (19 alone stayed 0.22), the two with a rainwater pipe in them (2 and 4, on the entrance front)
   0.33 on both floors; the first floor's round columns 0.22; the square ones 0.22 + 2 x 1.5 cm of plaster, 0.25
   (Sbriglio, p. 45, gave the pilotis 30 cm). Where they stand on the ground floor is checked against the contractor's
   footing plan (Plan 2174, 27 March 1929, e448 fig. 1), drawn mirrored to this model: 7 on the 4.31 row, outside the
   curved glass, and 12 0.92 behind it, inside; 21 6.31 further, 24 3.54 further; 27 and 28 2.95 and 2.13 in from the
   back row; no columns past the back row. The ramp's columns are from its structure plan (FLC-H1-13-305, e448 fig.
   13): 13, 18, 25 square on its west side, 4.30 apart; 14 and 26 square and 19 round on the east, 2.75 across; 28 at
   the landing's end (26 and 28 16 x 22, in the walls). */
const col = (y0, y1, ...pts) => pts.map(([x, z, ...rest]) => rest.length ? [x, z, ...rest] : [x, z, y0, y1]);
const P = 0.14, P2 = 0.165, C = 0.11, SQ = 0.125;   // radii and half widths
export const columnR = P;
const ground = [
  ...[-9.94, -5.19, -0.44, 4.31, 9.06].flatMap(z => [[-9.17, z], [9.83, z]]),
  [-4.42, 9.06, P2], [0.33, 9.06], [5.08, 9.06, P2],                              // 4, 3, 2
  [-4.42, 4.31], [-0.87, 4.31], [1.73, 4.31], [5.08, 4.31],                       // 7 is the last, outside the glass
  [5.08, 3.39], [5.08, -2.92], [5.08, -6.46],                                     // 12 inside the glass, 21, 24
  [-4.42, -6.99], [-4.42, -9.94], [0.33, -9.94], [5.08, -9.94],                   // 27, 32, 31, 30
  [-4.42, 2.06], [-2.51, -1.29],
  [-1.075, 2.06, SQ, 'square'], [-1.075, -2.24, SQ, 'square'], [-1.075, -6.54, SQ, 'square'],   // 13, 18, 25, their faces on the ramp's west edge
  [1.73, 2.06, SQ, 'square'], [1.73, -2.24, C], [1.655, -6.54, [0.08, 0.11], 'square'],     // 14, 19, 26 (16 x 22, in the ramp's east wall, its face on the lane's edge)
  [0.33, -7.85, [0.11, 0.08], 'square']                                                       // 28 (22 x 16, in the wall behind the landing)
].map(([x, z, ...rest]) => [x, z, G, onTerrace(x, z) ? FX : GT, ...(rest.length ? rest : [P])]);
export const columns = [
  ...ground,
  ...col(F, FT, [-4.42, -6.99], [-4.42, -2.54], [-4.42, 2.06], [-2.51, -1.29], [-1.06, -2.27], [-1.06, 2.06], [0.35, 2.06],   // the two by the ramp with their faces on its hole's edge (-0.95), over 18 and 13
    [0.33, -9.94], [-4.42, 4.31], [0.33, 4.31], [5.08, 4.31], [0.33, 9.06]).map(c => [...c, C]),
  [-4.42, 9.06, F, FT, P2], [5.08, 9.06, F, FT, P2],                             // 4 and 2 go on up with their pipes
  /* the pilotis of the two long sides go on up inside the facade to the roof: the plans do not show them (they are in
     the wall), so this is a reading of the structure. 0.22 round, as thick as the facade, on its middle line, each in a
     pier between two lengths of the strip window (on the north-east side the piers measured off its elevation, Sbriglio
     p. 95, stand on the pilotis' lines; on the south-west the lengths are as before); the end ones past the window. */
  ...[-9.94, -5.20, -0.505, 4.32, 9.08].map(z => [-9.17, z, F, FT, 0.11]),
  ...[-9.94, -5.125, -0.40, 4.325, 9.08].map(z => [9.81, z, F, FT, 0.11])
];

/* the beams under the first floor, 0.30 deep, as wide as a column (e448, p. 9: the beams across the house hang 0.30
   under the slab, set back from its edges; the ones on the long sides stand up inside the facade, so are not drawn).
   Where they run is a reading of Le Corbusier's sketch of them (FLC-19556, e448 fig. 11): on the three inner lines from
   the entrance front's columns to the 4.31 row, outside the curved glass, and the trestle behind the entrance door
   across them; inside the glass on the 5.08 line from 12 to 21 (6.25 span, e448) and on to 24; at the ramp's foot
   from 13 to 14; and along the ramp's east side from 14 to 26. Under the terrace they meet its thinner slab.
   [x0, z0, x1, z1, width, depth, top] */
const BW = 0.22, BD = 0.30;
export const beams = [
  [-4.42, 9.06, -4.42, 4.31], [0.33, 9.06, 0.33, 4.31], [5.08, 9.06, 5.08, 4.31],
  [-0.87, 4.31, 1.73, 4.31],                     // behind the entrance door, under the first floor's column at (0.33, 4.31)
  [5.08, 3.39, 5.08, -5.25], [5.08, -5.25, 5.08, -6.46],
  [-1.075, 2.06, 1.73, 2.06],                    // at the ramp's foot, under (0.35, 2.06)
  [1.73, 2.06, 1.73, -6.54]
].map(([x0, z0, x1, z1]) => [x0, z0, x1, z1, BW, BD, onTerrace((x0 + x1) / 2, (z0 + z1) / 2) ? FX : GT]);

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
  g([[-1.025, -7.85], [-1.025, -3.40]], 0.15),                                    // the ramp's west side, its face on the lane's edge (-0.95)
  { p: [[-1.025, -3.40], [0.28, -2.62]], t: 0.15, y0: G, y1: 2.08 },               // shut under the rising west lane, up to its underside
  g([[1.65, -7.85], [1.65, -5.25]], 0.15),                                        // the ramp's east side, on the hall
  { p: [[1.65, -5.25], [1.65, 1.95]], t: 0.15, y0: G, y1: FX },                    // under the terrace: up to its underside, so column 19's head is in it
  g([[1.65, 1.95], [1.65, 2.00]], 0.15),
  g([[2.60, 1.95], [4.95, 4.30]], 0.15),                                          // the hall's diagonal wall
  g([[-2.10, -7.85], [-2.10, -1.62]], 0.15, [[1.40, 2.10], [2.90, 3.60]]),
  g([[-6.13, -1.62], [-2.10, -1.62]], 0.15, [[1.00, 1.70]]),
  g([[-6.13, -2.45], [-4.40, -2.45], [-4.40, -1.62]], 0.12),
  g([[-6.13, -5.60], [-2.10, -5.60]], 0.20),
  // first floor (the front all round is the facade below)
  f([[-4.45, -11.00], [-4.45, -10.00], [-5.27, -10.00], [-5.27, -7.00], [-4.83, -7.00], [-4.83, -0.11]], 0.15),
  f([[-4.83, -6.67], [-1.025, -6.67]], 0.12),
  f([[-1.025, 1.95], [-1.025, -8.10], [1.65, -8.10], [1.65, -5.25]], 0.15),      // round the ramp, its faces on the hole's edges (x -0.95, 1.575)
  f([[1.65, -11.00], [1.65, -8.10]], 0.15, [[1.30, 2.00]]),
  f([[5.05, -11.00], [5.05, -5.25], [1.62, -5.25]], 0.15, [[1.40, 2.10], [6.90, 8.10, F + 2.10, F + 0.90]]),   // the boudoir, its door from the shelter and its square window on the terrace and the salon across it (Sbriglio p. 70; the window's size and place a reading)
  f([[-9.15, -5.25], [-4.83, -5.25]], 0.15, [[2.55, 3.15], [3.45, 4.10]]),
  f([[-5.88, -5.25], [-5.88, 0.12], [-6.25, 0.12], [-6.25, 4.30]], 0.15, [[6.12, 6.77]]),
  f([[-9.15, -3.88], [-5.88, -3.88]], 0.12),
  f([[-9.15, 1.30], [-6.25, 1.30]], 0.12),
  f([[-9.15, 4.30], [0.33, 4.30]], 0.15, [[0.15, 0.75], [3.55, 4.25], [7.15, 7.90]]), // the hall's south wall
  f([[-4.83, -1.25], [-2.93, -1.25]], 0.12),
  f([[-3.85, -1.25], [-3.85, -0.11]], 0.10),
  f([[-2.93, -0.11], [-2.93, -2.58], [-1.025, -2.58]], 0.12, [[3.45, 4.10]]),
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
  { p: [[-1.025, 1.95], [-1.025, -8.10], [1.65, -8.10], [1.65, -5.25]], t: 0.15, y0: R, y1: R + 1.0 }, // round the ramp's hole, where the roof is under it
  // the fireplace in the salon and its flue through the roof
  { box: [3.45, 8.20, 4.45, 9.95], y0: F, y1: F + 0.95 },
  { box: [3.80, 8.85, 4.20, 9.25], y0: F, y1: TOP + 0.20 }
];

/* the facade of the first floor: a band all round, 0.22 thick, from the slab's underside to the roof, with the
   strip window from 4.15 to 5.20 in lengths set out side by side; where a terrace is behind it the window is an open
   slot, with no frame */
export const facade = { t: 0.22, y0: GT + 0.07, y1: R,   // from just over the cut at 2.92 (villa-savoye.html wallBreaks) and the terrace's underside, so none of it falls to the ground level
  sill: F + 1.05, head: F + 2.10, gap: 0.16,
  /* each side's lengths of window along it, [from, to, panes], 0 panes an open slot. N is the south-east front, S the
     north-west (entrance) front, W the north-east side, E the south-west side over the terrace.
     W: measured off the north-east elevation (Sbriglio p. 95, scaled by the pilotis 4.75 m apart): five lengths, the
     fourth open on the kitchen's terrace (p. 40). S: the north-west elevation: one length from end to end, running in
     front of the columns (p. 39). N: no elevation in the book; as the other front, one length, stopped by a pier at
     the guest room's wall (x 5.05, p. 39), the terrace's part an open slot (a reading). E: as before: four lengths,
     three of them open on the terrace, glass in front of the living room (p. 40). */
  windows: {
    W: [[-9.77, -5.33, 4], [-5.07, -0.59, 4], [-0.42, 1.10, 1], [1.28, 4.19, 0], [4.45, 8.93, 4]],
    S: [[-9.02, 9.68, 16]],
    N: [[-9.02, 4.97, 12], [5.13, 9.68, 0]],
    E: [[-9.77, -5.205, 0], [-5.045, -0.48, 0], [-0.32, 4.245, 0], [4.405, 8.97, 4]]
  } };

/* window frames, no glass: { p path, y0, y1, n posts or every metres, rails [heights], skip [[s0, s1]] } */
const hall = [[-6.13, -1.62], [-6.13, hallC[1]], ...arc(hallC[0], hallC[1], hallR, 180, 0).slice(1, -1), [6.90, hallC[1]], [6.90, -4.75]];
export const frames = [
  { p: hall, y0: G + 0.005, y1: GT, every: 1.10, rails: [2.10], door: [-1.10, 1.83] },   // the curved glass round the hall, the entrance in its middle
  { p: [[0.40, 4.20], [9.75, 4.20]], y0: F, y1: FT, every: 1.17, rails: [F + 2.10] }, // the salon's sliding wall on the terrace
  { p: [[0.33, 2.00], [0.33, 4.20]], y0: F, y1: FT, every: 1.10, rails: [F + 2.10] }, // the hall's glass on the terrace
  { p: [[1.62, -5.25], [1.62, 1.95]], y0: F, y1: FT, every: 1.20, rails: [] },       // the ramp's glass on the terrace
  { p: [[-1.50, 7.83], [-0.10, 7.83]], y0: 7.75, y1: 9.00, every: 0.70, rails: [] }  // the window in the solarium's screen
];
