/* Church of the Three Crosses, Vuoksenniska, Imatra (Alvar Aalto, 1956-1958): the numbers that the builder
   (build.html) and the page (../three-crosses.html) draw from.

   Sources: Alvar Aalto, The Complete Work, vol. 1: working plan (p. 220), plan of the organ gallery with the ceiling
   construction dotted in (p. 221), longitudinal section (p. 222), site plan (p. 219), photographs (pp. 223-229).
   F. Xie, "Ambiguous Rationality", Architectural Research in Finland 6/1 (2022): the frame (trident beams, paired
   columns, ribs). Tower height, 34 m: Docomomo Finland. No page of the book is in this repository.

   Read off the drawings:
   - scale: p. 220 prints 42.41 m and 39.20 m overall, both 33.83 px a metre in the px used here. The section, set
     square to the partition tracks, has the same length at 53.3 px a metre, so its heights are to scale.
   - walls, doors, pews, altar steps, columns, tracks: p. 220. Gallery, tops of the leaning windows, ribs: p. 221.
   - each 40 cm partition runs in two parts, a straight one kept in a slot between the western rooms and a curved one
     kept behind the windows of the hall before it. Both tracks fit circles (p. 220) to a few centimetres.
   - the ceiling along the section line, the ceiling light over hall A, the gallery's heights: p. 222.
   - tower and parsonage in plan: pp. 219-220.

   My readings (not in the sources):
   - the ceiling away from the section line: the section's curve is kept across each hall and brought down to the beam
     along the curved track.
   - the outer roof's heights. D-D gives a different profile from this later gallery model. Do not treat it as as-built. The west wall's peak (9.9 m), its slanted end and the fall
     to the south were measured off the photograph on p. 227, its camera found from the wall's windows and doors; the
     pattern of ridge and folds is Xie's (fig. 18), but the ridge stands further east than there, to leave room for the
     windows' heads on p. 222; the edges of the three halls are by eye from p. 226.
   - V7 retains the V6 levels. Its geometry corrections do not verify the bearing detail.
   - V6 straight head follows AAA 20-1080 section D-D (1956), scaled by partition axes.
     Off-section fork heights and variable rib depths remain unverified. Upper bearing zones are inferred from Xie pp.155–156, not construction details.
   - heights of the western rooms, outer walls, canopy, pulpit, organ pipes, crosses and halls B and C's west windows, by eye from the
     photographs; the ground flat, 30 cm under the floor; the tower's upper half; the parsonage as one plain mass.
   - the walk. Aalto drew no route: this one goes C, B, A and leaves by the north door kept for ceremonies.

   Axes: x to the right of the plan (about south), z down the plan (about west), y up from the church floor. */
export const PX = 33.83;
export const P = (x, y) => [(x - 1150) / PX, (y - 800) / PX];
export const xOfSec = sx => 1151.5 + (sx - 1070) / 1.5755;        // section px -> plan px
export const SY = y => (1546 - y) / 53.3;                          // section px -> metres over the floor
export const S2P = (x, y) => [1800 + (x - 1510) * 2.513, 935 + (y - 600) * 2.513];   // site plan px -> plan px

export const GROUND = -0.3, BEAM = SY(1298), SILL = 3.0, PANEL_TOP = 5.12;

/* the ceiling on the section line, [section x, section y] */
const prof = a => a.map(([x, y]) => [xOfSec(x), SY(y)]);
export const PROFILE = {
  A: prof([[164,1400],[168,1385],[197,1312],[215,1262],[230,1240],[250,1222],[303,1193],[402,1133],[460,1098],[485,1088],[510,1082],[530,1079],[552,1080],[577,1086],[603,1096],[660,1117],[700,1131],[800,1169],[923,1213],[960,1226],[985,1237],[1005,1253],[1043,1298],[1070,1298]]),
  B: prof([[1070,1298],[1099,1298],[1106,1294],[1129,1263],[1158,1232],[1187,1214],[1212,1205],[1240,1201],[1265,1203],[1305,1212],[1370,1233],[1445,1260],[1470,1270],[1490,1282],[1510,1297],[1536,1298]]),
  C: prof([[1536,1298],[1565,1297],[1575,1292],[1595,1273],[1620,1254],[1648,1241],[1680,1235],[1700,1234],[1730,1238],[1770,1250],[1840,1276],[1910,1302],[1935,1313],[1950,1323],[1965,1337],[2037,1425],[2045,1438]]) };
const interp = (a, x) => {
  if (x <= a[0][0]) return a[0][1];
  // Shape-preserving Hermite interpolation keeps the measured section extrema.
  const span=i=>a[i+1][0]-a[i][0], slope=i=>(a[i+1][1]-a[i][1])/span(i);
  const tangent=i=>{
    if (!i || i===a.length-1) return slope(i ? i-1 : 0);
    const m=slope(i-1), n=slope(i);
    if (m*n<=0) return 0;
    const u=2*span(i)+span(i-1),v=span(i)+2*span(i-1);
    return (u+v)/(u/m+v/n);
  };
  for(let i=0;i<a.length-1;i++) if(x<=a[i+1][0]){
    const d=span(i), t=(x-a[i][0])/d, u=1-t;
    return u*u*((1+2*t)*a[i][1]+d*t*tangent(i))+t*t*((1+2*u)*a[i+1][1]-d*u*tangent(i+1));
  }
  return a.at(-1)[1];
};

/* the two tracks: centre and radius of the curve, the straight part at x = cx + r; `to` the angle where the closed
   curved part meets the eastern pier; `turn` how far it goes round into its slot; `y0` the straight part's west end */
const rad = Math.PI / 180;
export const TRACKS = [
  { cx: 950, cy: 753, r: 197.5, to: 70, turn: 70, y0: 1047, slot: 1347 },
  { cx: 1210, cy: 626, r: 237.5, to: 63, turn: 63, y0: 978, slot: 1347 } ];
export const arc = (T, off, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * rad;
  return [T.cx + (T.r + off) * Math.cos(a), T.cy - (T.r + off) * Math.sin(a)]; });

/* the outer roof: a copper skin of its own over the ribs, in flat facets that meet in straight folds. px in, metres out.
   West of the ridge its height is the lowest of five planes: the main fall from the crest over the altar steps to the
   south; two slopes down to the altar wall; the steep one over the pulpit's niche, which cuts the west wall off on the
   slant (p. 227); the fall to the south eave. East of the ridge it is a net of triangles between the ridge and the
   curved edge of each hall, with a fold running in from each junction of two halls (Xie, fig. 18) */
const altarX = y => 548 + (y - 905) * 0.3353;                      // the altar wall's inner line
export const ROOF_PLANES = [
  x => 10.15 - 0.00478 * (x - 768),
  (x, y) => 6.4 + 0.0351 * (x - altarX(y) - 38), (x, y) => 6.4 + 0.047 * (x - altarX(y) - 38),
  (x, y) => 3.85 + 0.0495 * (x - 666) - 0.0502 * (y - 1160),
  x => 5.46 - 0.0424 * (x - 1739) ];
const low = (x, y) => Math.min(...ROOF_PLANES.map(f => f(x, y))), on = (x, y) => [x, y, low(x, y)];
// Intersection of the two pitches at the first ridge station.
const delta = x => ROOF_PLANES[0](x,850) - ROOF_PLANES[1](x,850);
const crestX = 682 + delta(682)/(delta(682)-delta(683));
const spine=[on(crestX,850),on(994,690),on(1282,528),on(1600,360),on(1739,345)];
const JAB = [955,512,5.5], JBC = [1303,373,5.35];                   // where two halls' edges meet
export const EDGE_A = [on(655,768),[655,650,8.0],[672,632,7.9],[800,562,7.89],[880,526,6.90],JAB];
export const EDGE_B = [JAB,[1002,460,5.5],[1040,421,5.5],[1068,401,5.5],[1100,381,5.5],[1130,368,5.5],[1165,358,5.5],[1210,355,5.5],[1255,360,5.4],JBC];
export const EDGE_C = [JBC,[1370,299,5.5],[1385,303,5.5],[1402,296,5.5],[1443,246,5.5],[1471,239,5.5],[1490,249,5.5],[1545,239,5.5],[1557,220,5.5],[1578,220,5.5],[1595,236,5.5],[1670,251,5.5],[1685,241,5.5],on(1739,291.6)];
// Match each surveyed eave turn to a station along the ridge. The stations
// are interpolated, not measured dimensions. Adjacent bays share their valley.
export const FACETS=[], RIDGE=[spine[0]];
function bay(edge,stations) {
  for(let i=1;i<edge.length;i++){
    const a=edge[i-1], b=edge[i], c=RIDGE.at(-1), x=stations[i-1];
    const j=spine.findIndex(p=>p[0]>=x), l=spine[j-1], r=spine[j];
    const d=x===r[0]?r:on(x,l[1]+(r[1]-l[1])*(x-l[0])/(r[0]-l[0]));
    const area=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    if(Math.min(area(a,b,c),area(c,b,d))>0) FACETS.push([a,b,c],[c,b,d]);
    else if(Math.min(area(a,b,d),area(a,d,c))>0) FACETS.push([a,b,d],[a,d,c]);
    else throw Error('Folded strip at '+x);
    RIDGE.push(d);
  }
}
bay(EDGE_A,[708,742,851,927,994]);
bay(EDGE_B,[1030,1060,1086,1114,1146,1179,1214,1248,1282]);
bay(EDGE_C,[1366,1383,1401,1446,1472,1491,1544,1558,1578,1600,1668,1686,1739]);
export const VALLEYS=[[JAB,spine[1]],[JBC,spine[2]]];
export function roofZ(x, y) {
  for (const [a, b, c] of FACETS) { const d = (b[0]-a[0]) * (c[1]-a[1]) - (c[0]-a[0]) * (b[1]-a[1]);
    const u = ((x-a[0]) * (c[1]-a[1]) - (c[0]-a[0]) * (y-a[1])) / d, v = ((b[0]-a[0]) * (y-a[1]) - (x-a[0]) * (b[1]-a[1])) / d;
    if (u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6) return a[2] + u * (b[2]-a[2]) + v * (c[2]-a[2]); }
  return low(x, y);
}

/* ceiling height at a plan point. In A and B it also falls to the beam along the curved track. In A the curve starts from
   the altar wall, which is not square to the section */
const CREST = { A: xOfSec(530), B: xOfSec(1240) };
export function height(h, x, y) {
  const T = h === 'A' ? TRACKS[0] : h === 'B' ? TRACKS[1] : null, xe = 1147.5, xs = 576.5;
  const xa = altarX(Math.max(905, y)), X = h === 'A' ? xs + (x - xa) * (xe - xs) / (xe - xa) : x;
  // Corrections fade out toward the original springing points.
  const rise={A:.105,B:.055,C:.012}[h], crown={A:8.762,B:6.473,C:5.854}[h];
  let H=interp(PROFILE[h], X);
  H+=rise*Math.max(0,(H-BEAM)/(crown-BEAM));
  // Estimated transverse fall into the organ recess, independent of roof facets.
  if(h==='A' && x<970 && y<700) H-=.86*Math.min(1,Math.max(0,(970-x)/140))*Math.pow((700-y)/73,2);
  if (!T) return H;
  // Bring the ceiling and the rib feet down together at the beam face.
  const clearance = T.r - G - Math.hypot(x - T.cx, Math.min(y - T.cy,0));
  const seat=z=>{
    if(x<T.cx || z<=BEAM)return z;
    const t=Math.max(0,clearance)*.055/(z-BEAM);
    if(t>=1.38)return z;
    const r=Math.max(0,t-.62);
    return BEAM+(z-BEAM)*(t-r*r/1.52);
  };
  if (y >= T.cy) return seat(H);
  // beyond the beam's eastern end, the distance to that end
  const a = Math.atan2(T.cy - y, x - T.cx), e = (h === 'A' ? 85 : 63) * rad;
  // it falls more steeply towards that end: p. 222 keeps the windows' heads on the section's curve almost up to the beam
  const d = (1 + 1.6 * Math.min(1, a / e)) * (a < e ? T.r - Math.hypot(x - T.cx, y - T.cy) : Math.hypot(x - T.cx - T.r * Math.cos(e), y - T.cy + T.r * Math.sin(e)));
  // Blend the two transverse slopes through the turn instead of a sharp valley.
  const endH=interp(PROFILE[h], Math.max(CREST[h], T.cx + T.r - d));
  const blend=.34*Math.min(1,(T.cy-y)/50);
  const gap=Math.max(0,blend-Math.abs(H-endH));
  const fade=Math.min(1,(T.cy-y)/24);
  const eased=Math.min(H,endH)-gap*gap/(4*blend);
  return seat(H+(eased-H)*fade*fade*(3-2*fade));
}

/* the west wall: inner face, 0.5 m thick */
export const westY = x => 1103 - 0.2005 * (x - 865);
export const G = 19;                                               // track to the far side of either beam: the ceilings stop there
const T1 = TRACKS[0], T2 = TRACKS[1], X1 = T1.cx + T1.r, X2 = T2.cx + T2.r;

/* Continuous west and east boundaries include the apse and organ recess. */
export const CEIL = {
  A: { W: [[548,905],[606,1078],[660,1069],[672,1100],[700,1124],[735,1130],[800,1116],[830,1110],[X1-G,westY(X1-G)]],
       E: [[548,905],[674,785],[680,675],[790,627],[823,668],[895,645],[968,624],...arc(T1,-G,70,0)] },
  B: { W: [[X1+G, westY(X1+G)],[X2-G, westY(X2-G)]], E: [[X1+G,480],[1185,484],[1240,487], ...arc(T2, -G, 63, 0)] },
  C: { W: [[X2+G, westY(X2+G)],[1775, westY(1775)]],
       E: [[X2+G,354],[1498,360],[1538,357],[1570,342],[1597,354],[1638,351],[1655,300],[1700,306],[1745,350],[1768,395],[1775,440]] } };
/* between the straight and the curved branch of each trident the ceiling is flat, at the beam's underside */
export const WEDGE = [
  [...arc(T1, G, 19, 70), [1030,545],[1060,520],[1090,511],[1120,490],[X1+7.5,480]],
  [...arc(T2, G, 17.3, 63), [1360,392],[1403,380],[1430,360],[X2+7.5,354]] ];
/* the part of the roof west of the ridge, between a west and an east side, y by x */
export const ROOF_LINE = {
  W: [[512,893],[590,1098],[664,1166],[1802, westY(1802)+23]],
  E: [[512,893],[655,768],...RIDGE.map(([x, y]) => [x, y]),EDGE_C.at(-1).slice(0,2),[1748,300],[1793,378],[1802,420]] };

/* the ribs: p. 221 dots them in as straight strips 30 cm wide, fanning out from the altar wall and running on through
   all three halls to the south wall. Centre lines, hall by hall */
const tracedRibs = {
  A: [[[672,779],[1050,620]], [[560,899],[1101,684]], [[584,955],[1131,745]], [[598,1000],[1133,834]], [[612,1044],[1133,907]], [[604,1073],[1133,974]]],
  B: [[[1168,567],[1372,485]], [[1168,655],[1415,555]], [[1168,727],[1430,627]], [[1168,819],[1430,735]], [[1168,897],[1430,829]], [[1168,965],[1430,910]]],
  C: [[[1467,440],[1692,342]], [[1467,528],[1742,410]], [[1467,608],[1742,505]], [[1467,721],[1742,638]], [[1467,818],[1742,747]], [[1467,904],[1742,848]]] };

// Normal offsets at the two ends, from matching paired dashes to scan 221.
// Points close to the line width uncertainty are retained.
const offsets={A:[[0,-1],[9.4,-1.9],[-1.4,-3.1],[-.6,-3.6],[-2.6,-.3],[8.6,.1]],
 B:[[.4,-5.8],[-2,-5.6],[-1,-2.4],[0,0],[1.2,1.2],[2.1,3.5]],
 C:[[-2.9,-.5],[.1,3],[1.8,.3],[1.6,-2.3],[2.6,2.3],[2,2.4]]};
export const RIBS=Object.fromEntries(Object.entries(tracedRibs).map(([h,rows])=>[h,rows.map(([a,b],i)=>{
  const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy);
  return [a,b].map(([x,y],j)=>[x-dy/L*offsets[h][i][j],y+dx/L*offsets[h][i][j]]);
})]));

/* the ceiling light over the altar's side of hall A: its section on p. 222, its place across the hall p. 221, where two
   ribs part it in three. `hole` is the opening in the ceiling, `at` the plan point under a section point */
// Register the four corners of the opening to p.221. Preserve the slope
// of the p.222 upper profile in a longitudinal cut through the skew well.
const mouth=(u,w)=>[790+41*w+68*u,851+115*w-24*u];
export const SCOOP = {
  hole:[mouth(0,0),mouth(1,0),mouth(1,1),mouth(0,1)],
  at:(sx,w)=>mouth(sx<=659?(sx-552)/107:1+(sx-659)/126,w),
  sec:[[552,8.88],[601,9.58],[730,11.28],[755,10.24],[689,8.91],[659,8.22]] };

/* outer walls: outer face, thickness inwards (px) */
export const OUT_B = [[955,520],[1002,464],[1040,425],[1068,405],[1100,385],[1130,372],[1165,362],[1210,359],[1255,364],[1303,377]];
export const OUT_C = [[1303,377],[1370,303],[1385,307],[1402,300],[1443,250],[1471,243],[1490,253],[1545,243],[1557,224],[1578,224],[1595,240],[1670,255],[1685,245]];
export const OUT_C2 = [[1685,245],[1745,303],[1790,380],[1800,420],[1800,490]];
/* inner concrete walls under the windows: hall-side face */
export const IN_B = [[1027,540],[1055,492],[1075,474],[1145,454],[1170,441],[1288,420]];
export const IN_C = [[1326,392],[1375,335],[1400,328],[1445,291],[1465,278],[1480,284],[1555,263],[1565,251],[1585,272],[1650,283]];
export const IN_C2 = [[1650,283],[1700,306],[1745,350],[1768,395],[1775,440],[1775,490]];
/* the leaning windows: foot (on the sill) and head (at the ceiling) */
export const WINDOWS = [
  { hall: 'A', y: 5.2, foot: [[790,627],[880,590],[965,566]], head: [[823,668],[895,645],[968,624]], n: 12 },
  { hall: 'W', y: SILL, foot: [[1027,540],[1055,492],[1075,474],[1145,454]], head: [[1030,545],[1060,520],[1090,511],[1120,490],[1147,480]], n: 7 },
  { hall: 'B', y: SILL, foot: [[1170,441],[1288,420]], head: [[1160,481],[1185,484],[1240,487],[1295,470]], n: 6 },
  { hall: 'W', y: SILL, foot: [[1326,392],[1375,335]], head: [[1332,404],[1375,388]], n: 4 },
  { hall: 'W', y: SILL, foot: [[1375,335],[1400,328],[1445,291]], head: [[1375,388],[1403,380],[1430,360],[1447,354]], n: 5 },
  { hall: 'C', y: SILL, foot: [[1465,278],[1480,284],[1555,263]], head: [[1470,356],[1498,360],[1538,357],[1555,349]], n: 6 },
  { hall: 'C', y: SILL, foot: [[1565,251],[1585,272],[1650,283]], head: [[1570,342],[1597,354],[1638,351]], n: 6 } ];

/* columns and piers in plan, all up to the beams' underside. The pairs stand under the beams on either side of a track;
   `to` moves the top of a pier that leans from 2.1 m up (p. 222) to the end of the trident's middle prong (p. 221) */
// Rounded ends and tapered companion posts, traced on the enlarged plan.
function post(x,y,w,l) {
  const r=w/2;
  return [-1,1].flatMap(sign=>Array.from({length:13},(_,i)=>{
    const a=i*Math.PI/12;
    return [x+sign*r*Math.cos(a),y+sign*((l-w)/2+r*Math.sin(a))];
  }));
}
export const COLUMNS = [
  {p:[[1130.5,741],[1133.1,718],[1134.4,715],[1135.7,715],[1139.6,745],[1138,747],[1134,747],[1131.5,745]]},
  {p:post(1161.6,722.5,14,36)},
  {p:[[1430.5,626],[1434.5,599],[1436,597],[1438,598],[1439.5,630],[1434,630]]},
  {p:post(1462.1,606.5,14.4,36)},
  { p: [[993,538],[1020,534],[1026,556],[993,546]] }, { p: [[1051,466],[1075,474],[1061,497],[1056,491]], to: [29,34] },
  { p: [[1155,406],[1166,406],[1172,437],[1184,443],[1160,458],[1146,452]] }, { p: [[1286,379],[1312,388],[1322,402],[1291,392]] },
  { p: [[1450,265],[1469,261],[1467,279],[1451,284]], head:[[1451,262],[1467,262],[1467,308],[1451,308]], to:[0,0] }, { p: [[1366,326],[1385,322],[1392,334],[1375,345]], to: [41,46] } ];
export const PRONGS = [[[1149,690],[1141,650],[1128,607],[1110,556],[1092,512]], [[1449,545],[1441,510],[1429,465],[1414,417],[1403,384]]];

/* the gallery: slab, parapet front */
export const GALLERY = { y0: SY(1440), floor: 2.25, top: SY(1385),
  front: [[674,796],[684,833],[769,769],[773,799],[1032,615],[1012,578]],
  back: [...arc(T1, -10, 71, 139, 14), [690,690],[682,690]] };

export const PEWS = [
  ...[[851,910,1063],[879,900,1057],[910,890,1051],[940,880,1044],[971,870,1038],[1002,860,1031],[1032,851,1025],[1062,840,1019],[1092,831,992]],
  ...[1186,1215,1245,1276,1306,1336,1367,1397].map((x, i) => [x, 800 - 10 * i, 993 - 6.6 * i]),
  ...[1489,1519,1550,1580,1611,1641,1671,1702].map((x, i) => [x, 700 - 10 * i, 928 - 6.6 * i]) ].map(([x, a, b]) => [[x, a], [x, b]]);
const row = (a, b, c, d, n) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1);
  return [[a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t], [c[0] + (d[0]-c[0])*t, c[1] + (d[1]-c[1])*t]]; });
export const SKEW = [ ...row([800,752],[1005,608],[850,862],[1085,770],9), ...row([1092,525],[1298,445],[1224,718],[1408,607],8),
  [[1340,455],[1411,555]], ...[[1376,398,1512,603],[1403,372,1542,590],[1425,360,1572,577],[1450,340,1600,567],[1478,322,1628,557],[1505,305,1657,545],[1535,298,1688,533],[1580,310,1712,515],[1616,308,1727,478],[1655,315,1737,440]].map(([a,b,c,d]) => [[a,b],[c,d]]) ];

export const STEPS = [[[683,790],[735,860],[782,993],[782,1119]], [[674,797],[725,866],[772,997],[772,1121]], [[664,804],[716,870],[762,1000],[762,1123]]];
export const APSE = [[606,1078],[660,1069],[672,1100],[700,1124],[735,1130],[800,1116]];

export const TOWER = { c: [1492,1366], r: 22, fin: 40, h: 34 };
export const PARSONAGE = [[1253,1143],[1362,1143],[1362,1094],[1520,1094],[1520,1117],[1778,1117],[1778,1211],[1698,1211],[1698,1302],[1551,1302],[1551,1221],[1253,1221]].map(p => S2P(...p));
export const YARD = [[[1253,1075],[1253,1143]], [[1315,1062],[1690,1062]], [[1250,868],[1250,1030]]].map(w => w.map(p => S2P(...p)));

/* the walk, in plan px, with the floor's height */
const w = (x, y, h, name, face) => { const [a, b] = P(x, y); return [a, h, b, ...(name ? [name] : []), ...(face ? [{ face: P(...face) }] : [])]; };
export const route = [
  w(1660,1800,GROUND,'Courtyard, before the tower'),
  w(1600,1500,GROUND),
  w(1552,1345,-0.15,'Foot of the bell tower'),
  w(1505,1277,0),
  w(1527,1130,0,'Vestibule of hall C'),
  w(1527,985,0),
  w(1540,944,0,'Hall C, under the low ceiling', [1300,600]),
  w(1712,908,0),
  w(1747,860,0),
  w(1747,650,0,'Back of hall C: three halls in line'),
  w(1712,580,0),
  w(1600,622,0),
  w(1500,655,0),
  w(1448,680,0,'First partition line'),
  w(1300,727,0,'Hall B, leaning windows to the east', [1215,480]),
  w(1200,760,0),
  w(1148,787,0,'Second partition line'),
  w(1050,822,0,'Hall A, light from above the altar'),
  w(900,885,0),
  w(790,905,0),
  w(728,893,0.345,'Altar, three crosses', [597,984]),
  w(752,835,0),
  w(715,762,0,'Ceremonial door, under the gallery'),
  w(640,765,0),
  w(486,822,0),
  w(400,868,-0.15,'North porch'),
  w(230,945,-0.15),
  w(120,1010,GROUND,'Out to the pines') ];
