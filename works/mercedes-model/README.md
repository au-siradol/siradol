# Mercedes-Benz Museum: the white model

The page `works/mercedes-model.html` is built only from the book *Buy me a Mercedes-Benz*.
Page numbers here are pages of the Desktop PDF; the printed page number is 64 higher.

## Current HTML viewer

The main viewer opens on the first of three radial sections from PDF 44–49. The cut faces are computed from intersections with the two radial planes. The core volumes follow simplified arcs from PDF 35, with no partitions. L2 and L2 with mezzanine use identical slab elevations. The office finished floor is +10.62 m (E2_019 and E2_021 on PDF 36). The bank is shown as a solid to +10.04 m, extending the west soffit from PDF 56 to the other sectors as a modelling assumption. PDF 48 and 449 show the enclosed profile. PDF 38 identifies the southern opening as the space above Legend 7. The Level 3 ramp replaces only its own footprint. Narrow floor fragments at the ramp are retained.

Run `tools/check_web.py` after `tools/build_data.py` to check the two primary openings and produce local PDF overlays. Run `tools/standalone.py LIBRARY_DIR` with Three.js 0.160.0 files named mbm-three.js (three.module.min.js), mbm-controls.js (OrbitControls.js), mbm-utils.js (BufferGeometryUtils.js) and mbm-license (LICENSE) to make the two offline HTML pages. Keep both pages in the same folder for navigation. The plan line overlay remains local to the development site.

## Facts read from the book

| What | Value | Where |
|---|---|---|
| Levels (Collection floors and the rest) | E0 ±0.00, Z0 +2.88, E1 +5.62, E2 +11.34, Z2 +14.22, E3 +17.28, E4 +21.96, E5 +26.64, E6 +31.32, E7 +36.00, E8 +40.68 | p. 56, level marks |
| Roof | +45.26 underside to +46.51 top (the 1250 dimension) | p. 56 top strip |
| Section scale | 37.31 pt for each 5.50 m bay (6.7836 pt/m), measured from "projektion Nullpunkt" | p. 56 top strip, axes 16 to 10 |
| Plan scale | 4.316 pt/m, with the zero point at the centre of the plan outline (240.8, 304.3 pt) | fitted: section line at 140° against the facade (45.49 m) and both walls of core A (11.05 m, 16.30 m); misfit up to 0.33 m |
| Floors, atrium, voids | flood-filled on the vector plans | pp. 35–43, Levels 1–8 |
| Legend facades | where each "void above legend" room meets the outline; they turn exactly 120° per level | pp. 38–43 |
| Legend floors | Legend 7 +11.34, 6 +18.36, 5 +23.04, 4 +27.72, 3 +32.40, 2 +37.08, 1 +41.58: 1.08 m above the Collection floor of the same plan (Legend 1: 0.90 m) | level marks on pp. 36–43, each Legend also marked in its void on the next plan |
| Roof terrace | +42.04 | p. 43 |
| Legend room outline | the 'void above legend' on the next plan, plus the facade band in front of it | pp. 38–43 |
| Race hall void | 'Luftraum Rennen & Rekorde +11.34', closed by the hall's heavy curved wall | p. 38 |
| Fascination of Technology drum | open to ±0.00 through Level 1 (inner ring r 38.1 pt = 8.8 m) and Level 2 (drum wall r 48.0 pt = 11.1 m) | pp. 35–36, marks +0.00 and +5.62 inside |
| Level 2 race hall bank (121–184°) | one straight slope, top +11.84 at its foot to +14.33 at its head (20 % at 140°), against the 0.2 m wall of the ring room (+13.50) behind it; foot and head per degree from p.36's lines (foot: its 0.37/0.44 line at 24.6–25.1 m; head: the inner of the 0.24 pair at 34.5–37.6 m) | p. 56 lower sheet (9.736 pt/m), p. 36, p. 37 |
| Level 2 control gallery | 'Regiegang +13.50' at the outer wall of the band | p. 37 (mezzanine) |
| Level 2 offices, stair landing | +10.62 (the 'Offices' crescent round the drum) and +11.52 | p. 36 |
| Level 3 racing tribune | from +17.64 by the core to +16.20 at the stair down | p. 38 |
| Facade profile | closed wall 0.5 m. Legend floor edge (Legend 2, floor +37.08): top flat at +38.66 to 3.5 m in, then down to the floor 6.2 m in; underside +37.78 at the facade | p. 56 top strip, lobe A |
| Section views | a 120° wedge between lines A (150°), B (30°) and C (270°) is taken away | key plans on pp. 45, 47, 49 |

Page 56 is a collage of three strips at two scales. Only the top strip, which carries both the axes and the zero point, was measured.

## Readings (not stated in the book)

- The three core solids have curved sides from Level 1 and straight ends, extruded from Level 0 to the roof.
- The glass lifts' U is cut out of Levels 2–8, but the floor edge at the atrium runs smoothly past each lift: no thin lip round the U, and no notch where its base meets the edge (Levels 2–7). Photos looking up the atrium show smooth edges there. On Level 8 the U stays a hole in the floor.
- The outline is the outermost line of the plans. It is the same on every plan, so every floor uses it. It is read from p.40's own vector lines: for every 0.1° from the centre, the outermost line within 0.6 m of the flood-filled outline. The filled outline is used only to find those lines; its raster staircase (about 320 turns of more than 10°) is gone. The outline is now smooth, and lies up to 0.2 m inside the old fill (about 30 m² less).
- The edges inside the outline (the central opening, the voids and Legend rooms, the terrace, the offices, the stair landing, the tribune, the mezzanine, Level 1's voids and seats) are filled on the raster first, then put on the plan's own lines (`snap_to_lines`): every 0.15 m a short ray goes out square to the traced edge, and the point moves to the first drawn line it meets within 0.35 m that runs with the edge (within 25°), of the pen widths that stopped the fill. 76-99% of each edge meets a line; where none does (a corner, a doorway) the move is taken over from either side. Thin slivers of the fill (under 0.3 m wide) go. The edges sit on the lines' middle, about 0.2 m out from the old fill. Turns of more than 10° on Levels 4-7 went from 505-712 to 92-127, and the left-right zigzag from 576-716 to 48-95.
- Floor slabs are 0.7 m thick.
- There is no glass, as in the study model on p. 2.
- The Level 2 bank (2026-12-15, replacing the trough reading): p. 36 is cut at about +12.3 and draws what lies below the cut. Its '+10.24' is the floor of the closed hollow under the bank (p. 56: y 614.03 pt), its '+5.62' the terrace under the cantilever, and its grey ring at 27.3–28.3 m the cut through the bank's 0.2 m slab (0.2 m at 20 % is 1.0 m wide). Check: where the model's slope reaches +12.31 lies on average 0.28 m (0.06 m in height) inside that grey ring, at 55 of 64 degrees, and the ring's width follows the slope (0.74 m at 121°, 0.99 m at 162°). The section gives the two levels at 140° only; they are used at every degree. The slot to Level 1 beyond the outer wall is kept, though p. 37 draws the ring room's floor over it.
- Level 2 bank, continued (2026-12-15): the ring room's floor +13.50 now runs from the bank's head to the facade. p. 37 draws it hatched over p. 36's slot ('Regiegang +13.50'), and p. 56 carries the Technik floor on to the facade's cantilever, so the slot was p. 36's cut looking down to the terrace +5.62. The ring room's 0.2 m wall stands at the bank's head (p. 36's 0.24 pair, drawn double on p. 37), from the floor slab to +16.99 (p. 56, Z2_025 Technik, UKFD), as `l2_walls`.
- Level 2 steep-bank curve, south of the stair (2026-12-15): the bank does not stop at 184°. The book draws the 'Steilkurve' as one C round the race hall (p. 445), the renders pp. 446-447 show it running on round the south lobe, and p. 37 hatches it from the stair core at 186° to 292° ('Ansicht Böschung Rennen & Rekorde' on p. 38). Its outline is that hatch, traced at the 0.36 pen (448 m²). Its levels come from the race hall section p. 449, which has no marks or scale. Its two floors set the scale: the hall +11.34 at y 623.8 pt and the tribune's deck +16.20 at y 564.0, so 12.305 pt/m. That gives the foot at +11.82, the head at +15.61 and the walkway behind the head at +14.70. Two checks hold: p. 56 has +11.84 for the foot (kept), and p. 38 marks the walkway 'Regiegang +14.715' at 246°. The head rises with the angle from the west bank's +14.33 at 184° to +15.61 at 246°, then stays there. p. 37's walkway marks on the way ('+13.?05' at 207°, '+14.?1' at 229°, a digit hidden in each) sit about 0.9 m under that head, as +13.50 and +14.715 do. A point's level comes from how far it lies from the foot (the edges facing the hall) and from the head (the arc). The edges across the slope (the ends, and the notch by 'Abgang von Mythos 7 und Tribüne') take their levels from those two. The bank is cut into one-degree strips with their corners only, so each strip rises straight. The +10.24 hollow at 191-207° now lies under it. The Level 2L view is cut at +15.65 (was +15.4) to keep the head.
- Cores (2026-12-15): each core is Level 1's (p. 35) on every level, now hollow: the rooms inside its outline between p. 35's drawn walls (lift shafts, stairs, ducts, over 2 m²) are cut out, and a door in the outer wall is closed by a 0.2 m strip. The cores then read as the open tubes with walls inside of the axonometrics pp. 54-55. The white model page now draws these (`core_levels`) as the plans page and Blender do; the per-plan `core_walls` stay in the data.
- Flat floor parts under 2 m² that are nowhere 0.6 m wide are dropped after the hand corrections (six: four on Level 2L at 272-279°, two on Level 3).
- The Level 3 tribune is a smooth slope (not steps) by angle round the race hall void, from the +17.64 mark to the +16.20 mark. Past the +16.20 mark the strip along the facade stays at +16.20.

## Not in the model

The facade columns, connecting ramps, twist girders and curved Legend soffits remain absent. Z2 office mezzanine is now traced from p.37 at +14.22.

Checked against the book 2026-12-15 and left as they were, since the book gives no numbers to build them from:
- The south facade slot at about 270° (lower_revision.py): p. 36 marks +5.62 in it, while p. 37 draws a stair (+13.32) and a hatched band between the fins there. Whether that band is a floor is not clear from the plans.
- The Legend (Mythos) ramps: p. 78 gives 'Mythos-Rampe 6,31% Steigung' at R 17.00/17.50. On p. 39 the band round Legend 5 carries +24.376 FFB at its top and +22.000 RFB at its foot, about 60 m apart along the facade, a fall of about 4%. That is not 6.31%, so those marks are not the ramp's own run; the ramp crosses several plans and has to be read plan by plan.
- The Twist: pp. 78, 80-82 and 85 give its plan at +27.72, its bulkhead profiles and its repetition through the building, but not the 3D edges of the warped surface ('UK Twist ... variierende Höhe', p. 76).

## Plan levels not followed

Of 49 level marks on the plans (Levels 1–8), 39 match the model (sloped parts within 3 cm). The rest:

- Level 1: the stair down to Level 0 (±0.00), the stepped hall at +2.72 / ±0.00 and a WC at +5.48 remain unmodelled; the fictitious solid plinth has been removed.
- Level 1: the ground outside is at +5.62 on three sides and ±0.00 on the east. The white model has no ground; the promenade page has one (see its README, Land).
- Level 2: a second +10.24 at 202°, where the walls round the race hall differ from the band at 121–184°; it is not modelled.
- Level 3: the +17.64 mark sits at the core, 1.9 m past the traced edge of the tribune; the tribune's top edge is at +17.64.

## Rebuild

```
python tools/build_data.py
```

This needs pymupdf, numpy, scipy, scikit-image, shapely and pillow. It reads `~/Desktop/Buy_me.pdf`, or the path in `MBM_PDF`. It writes `mbm-data.js`.

## Section correction, in progress

The filled E0–E1 plinth has been replaced with separate ground and entrance plates. This restores the open volume seen in pp.44–49; partition walls and stairs still need reconstruction. Ground extent and slab thickness remain simplified.

Z2 office mezzanine: independently flood-filled from p.37 at seed (334,320), not copied from L2. Its level is +14.22 (pp.37,56).

Twist geometry is not yet corrected. pp.80–81 explicitly show variable-section surfaces. p.85 provides front/back profiles and p.86 formwork sections; these need digitising and registering before replacing the constant-section edge. Do not treat the current model as an exact reconstruction. The previous 39/49 mark result predates this revision and is not a section-accuracy score.

## Plans on the floors

`works/mercedes-plans.html` is the same model cut away above one level, with that level's plan
drawn on its floors (Levels 1–3 so far: PDF pp. 35, 36, 38). The lines are the plan's own vector
strokes, registered with the plan scale above and laid on the floor tops, flat or sloped, 2 cm up;
lines over voids are left out, and text is left out. They are the book's drawings, so they are
made on this computer only and kept out of git:

```
python tools/plan_lines.py L1 L2 L3
```

This writes `outputs/mbm-ref/plans/plan-L*.js`. Without those files the page shows the model only.

## In Blender

`tools/blender_build.py` builds the same model in Blender (5.2) from `mbm-data.js`, as the plans
page shows it at one level: everything above the level taken away by one box ("MBM cut", a Boolean on
every solid), Level 2 flat or with its levels, the mezzanine from 2L up, the roof hidden, and that
level's plan lines when `outputs/mbm-ref/plans/plan-<level>.js` is there. Everything goes in one
collection, "MBM"; running it again replaces that collection and nothing else. Camera, lights and
the white material follow the page; the render is Cycles, with a shadow catcher for the ground.
The plan lines are loose edges: they show in the viewport, not in a render.

```
Blender -b --factory-startup -P works/mercedes-model/tools/blender_build.py -- --level L2 \
    --save outputs/mbm-ref/blender/mercedes-L2.blend
```

or, in a running Blender:

```
import runpy; m = runpy.run_path('<repo>/works/mercedes-model/tools/blender_build.py', run_name='mbm')
m['build']('L2')        # then m['set_level']('L3') to move the cut, the camera and the lines
```

The .blend carries the book's lines, so it stays in `outputs/`, out of git.

## Level 1 from its own plan (p. 35)

Facts read on p. 35 (and p. 34 for the escalator's foot):

- **Floor edge**: on every ray from the centre, the outermost line of p. 35 at 0.34 pt or heavier
  (the dashed outlines of the floors above are lighter; columns and room numbers are left out).
  The covered entrance outside the glass line (room 1; its floor +5.62 on p. 36) is floor too,
  out to the outline of the floors above. The ground slab follows the same edge.
- **Voids**: the void by the escalator (fills either side of it, with it) and the void over the
  seating (fill on lines at 0.39 pt or heavier; the rows are 0.34 pt). Hall 4's round void as before.
- **Seating**: the rows are arcs round one centre (351.3, 372.5 pt), 2.485 pt (0.58 m) apart from
  r 218.90 pt. ±0.00 (r 216.8) is in front of the first row; +2.72 (r 240.2) is on the 9th row up,
  so each row rises 0.302 m; the 18th row is +5.44, and the last strip meets Level 1 at +5.62.
- **Escalator**: from its foot on p. 34 (±0.00) to its head on p. 35 (+5.62), 15.2 m along its axis,
  3.3 m wide; drawn as 28 steps of 0.20 m. Its foot lies outside Level 1's edge, as on p. 34.
- **Walls marked on the model**: the entrance glass line (it is Level 1's edge there), the wedge of
  rooms west of hall 5, hall 5's round wall (circle fitted to its double line, c 254.0/432.45,
  r 48.9 pt), the line of hall 5's folding doors, the wall from there to the facade, and the walls
  from the east and south cores down to hall 5. All stand from +5.62 to the underside of the Level 2
  floor over them: upright, as the entrance walls are in the sections pp. 44–49 (the leaning
  pieces there are columns).

Readings:

- The rows' rise is the same for every row (only two marks are given: ±0.00 and +2.72).
- The cores: replaced in the next section (they now follow their walls).
- Floor edges traced from the plans' fills are blurred a little (2 px at 4 px/pt) before the edge is
  taken, so they are smooth lines and not pixel steps.

Level marks after this change: 41 of 49 match. The +16.20 mark at the foot of the Level 3 tribune
is now 4 cm off (16.24) because its outline moved with the smoothing.

## Cores, Level 2 / 2L, the round void's stairs (plans page)

Facts read from the plans:

- **Lift pulpits** ('Preshow Aufzugskanzel', glass front 1.50 m high): one U on each core's atrium
  side, drawn as the same curve on pp. 35–43 (not on p. 34). They are lifts, not core walls, and
  are not modelled (the user, 2026-12-14): their U (the round end, with its legs run straight
  back to the core's outline) is cut out of every floor, Level 2 to 8 and 2L, the slab's own
  faces showing round it (the user, 2026-12-15: 'ตัดรูป U ทั้งรูป'); sloped pieces that are cut
  keep the heights of their old corners. Level 1's floor is whole there (the user, 2026-12-15).
  Every level's U is kept in the data (`lifts`), and the plan lines round the lifts (within
  0.35 m of the U, off the cores) are left out on every level (the user: no lift edges).
- **Stair A** in the round void: from ±0.00 in the void (its north-west end) to Level 1 (+5.62, its
  south-east end, where p. 35 marks +5.62). Three flights of 11 nosings 0.30 m apart, landings at
  +1.80 and +3.60 (marks p. 34); 2.45 m over the strings.
- **Stair B**: from Level 1 (+5.62, its east end, outside the Level 1 opening) up to Level 2
  (+11.34, its west end). Five flights; landings at +6.86, +7.94, +9.02 and +10.10 (marks p. 36);
  2.36 m over the strings.
- **The central opening** (atrium) is p. 36's on every level, Level 2 to 7 (the user,
  2026-12-15: one shape, no floor in or out; the plans' own traces differ by 0.1-0.4 m).
- The strip along the facade inside each Legend room's closed span stays open to the floor below:
  p. 36 shows +5.62 through it at 270°.

Readings:

- **Cores**: solid, and the same on every level: Level 1's (p. 35, with the user's picks), from
  Level 0 to the roof (the user, 2026-12-15: 'core wall ทุกชั้นเหมือนชั้น 1'; `CORE_PAGE`). The
  east core is therefore 90.8 m² on every level (p. 35 has no drop), where p. 36's pick gave
  78.0 m². The core's walls are the thick walls with a grey middle (the
  user: 'ผนัง core คือผนังหนาที่ตรงกลางเป็นสีเทา'); in the PDF their grey is thin grey and black
  hatch strips, merged here and kept where thicker than 0.2 m. The walls reaching 0.6 m inside the
  core's rectangle, and walls within 1 m of them, up to 0.8 m past the rectangle, are its walls.
  The edge is their outer face as drawn, every jog kept; the rooms they enclose are core; an
  opening up to 3 m is closed by a straight line from wall end to wall end. The doubts this
  left on pp. 35-36 were settled by the user's picks (below).
- **The user's picks**: `tools/pick_lines.py` draws a spot of a plan with its own lines sorted by
  kind (pen width, the grey wall pieces), on a page in `outputs/mbm-ref/pick/` (not in git), where
  the user picks what to use and saves `pick-<job>.json`. The picks go into `tools/picks.json`
  (a point inside each chosen wall piece, and any `drop` area the user ringed to leave out of a
  piece); `core_on` then builds that core from the picked walls only. So far (only p. 35's
  are used now that every level takes Level 1's cores; p. 36's are kept):
  - p. 35 (Level 1), north-west core: two pieces, without the small room to its north (91.5 to
    78.3 m²);
  - p. 36 (Level 2), south core: two pieces, the same as the automatic reading (58.8 m²);
  - p. 36, east core: one piece, less the round void's curved wall (cut along the outer face of
    the core's east wall) and the walls on by the WCs (cut along the lower face of the cross wall
    under the lift), so the core ends at that cross wall (84.9 to 78.0 m²).
- **Level 2** is flat at +11.34 (the user's choice). Its own levels (the bank +11.84 to +14.33, ring room +13.50,
  offices +10.62, landing +11.52, the slot to Level 1) are kept as **Level 2L** (`l2l` in the data),
  shown with the +14.22 mezzanine (its lines from p. 37). They are kept apart so each floor joining
  Level 2 to Level 3 can be made in turn. The main model page also gets the flat Level 2.
- **Level 2's edge** is read from p. 36 itself: on every ray from the centre, the outermost line
  at least 0.3 pt wide and 40 pt long (the glass line and the walls; fins, columns, numbers and
  furniture are shorter), inside the outline, with no filtering: the edge is the drawn lines (the
  user chose this line all round). Where p. 36 draws the glass line in short pieces the
  long-line rule left the edge short, so within these angles shorter lines count
  (`L2_SHORT_LINES`), and the edge follows the plan's glass line (the user, 2026-12-15, after a
  check of the whole edge against p. 36):
  - 125-135° and 169-189° (west and north-west): pieces of 2-4 m between the fins, lines of
    8 pt (1.9 m) and more; this filled two notches 3-4 m deep (and a 1 m dent at 187.5°);
  - 287-312° (south): pieces of 0.8-6 m (0.37 pen), 0.2 m outside the wall's outer face as on
    either side, lines of 2 pt and more; the edge had stopped on the wall's inner face, 1.0-1.6 m
    in.
  At 106-112° the edge steps in 0.3-0.5 m: that is the glass line's own step on p. 36 (beyond it
  are only 0.24 pt ticks and text), so it stays. On the east and south it is the glass line; on the west and
  north it runs out to the outer wall lines, with their steps. Both the flat Level 2 and 2L stop
  there. Level 2's Legend room no longer keeps the open strip along the facade, so the +5.62 seen
  through it at 270° (p. 36) is no longer met.
- **Offices (+10.62)**: one piece between Fascination of Technology's ring wall, the facade line and
  the end walls of the zone. Its outline is the room fill of p. 36 with its notches (doors,
  furniture, partitions) closed and its spikes cut (2 m and 0.5 m rounds), the cores' band taken
  out, and widened up to the facade line, within 3 m of it and inside its own sector (past the facade
  columns). **Landing (+11.52)** is
  a piece of its own, smoothed the same way (1 m and 0.3 m).
- **Mezzanine (+14.22)**: the room fill of p. 37 smoothed the same way (1.5 m and 0.5 m), less the
  cores, run out to Level 2's glass line (p. 37's outermost lines are the slanted facade fins)
  past the facade columns within its own sector, as the offices are (3 m).
- The stairs: every flight rises evenly between its two marks. Treads have a 0.25 m waist and
  landings are 0.30 m thick.
- The plans page no longer draws the Legend rooms' sloped edge or closed wall read from p. 56
  (the user: wrong).

Level marks: 40 of 49 with Level 2L (the +5.62 through the closed strip is the one lost). With
Level 2 flat it is 35: the four Level 2 marks at other heights (+10.24, +10.62 twice, +11.52)
belong to 2L, and the +5.62 at 140° is now under the floor too.


## Round of 2026-12-15: race hall, Legend ramp, fewer points

- **Mezzanine (+14.22)**: the user's own outline (`tools/outlines.json`, drawn over the p.37
  study picture, read by `tools/svg_outline.py`), 370 m², whole (no hole at the +10.62 void).
- **Wall D** (`tools/race_hall.py`): p.461 laid on p.37 (similarity fit, 91 % of its wall lines
  within 0.3 m); the double heavy line round the drum, 0.5 m thick, 266° round by the east to
  122° (drum centre), found on every degree. From Level 2's floor to the underside of the Level 3
  floor over it (cut on pp.36–37, not on p.38; its top is a reading).
- **Bank north** (`build_data.py`, `NORTH_BANK`, `NE_BANK`): p.37's hatched bank north of the
  west band (68–121°, 143 m²) and past the north core (33–63°, 35 m²), in 1° strips. Levels as
  the west bank, +11.84 foot / +14.33 head (no section cuts it: a reading).
- **South stair** (`race_hall.py`): two flights read as chains of tread lines on p.37 (pp.37–38
  agree): 10 lines +11.34 → landing +13.22 (p.38), 11 lines → +15.12. In the manner of p.477:
  solid steps, 0.2 m side walls 1.0 m high, no rails. The +13.32 cell is gone.
- **Legend ramp** (`tools/legend_ramp.py`): one helix through the 14 marks of pp.39–43, plus p.56's
  Legend 2 landing (Podest OKRFB +39.04 → +39.13 finished, at 510°), on to the end of Legend 2 (553°) at
  the slope it keeps inside a span (a reading). Straight between mark groups (a reading); from −11° at the
  Legend 6 floor. Its cross-section is p.56's: a landing 3.5 m from the facade at the ramp's level, then a
  slab down to the room floor 6.2 m in. Where the storey's lower floor showed just inside the foot, the
  Legend floor is carried on, as on p.56. Checked on p.56 at 150°: landing +25.00 / +39.04 (OKRFB) against
  +24.96 / +39.13 in the model; it lies on the section at both storeys. Within 0.03 m of every mark. The
  storey above is open over the first 4.65 m (the wall line on the plans). The page's Legend wall stands on it.
- **Fewer points** (`tools/fair_edges.py`, last step): each flat part's edge thinned to 3 cm between
  held points (on another part's edge, or a corner over 30°). 11,000 → 7,000 points; largest move
  0.03 m. Two parts (one on Level 5, one on Level 7) are left as they were, because thinning moved
  them by 0.5–1.9 m.
- **Not built**:
  - **Twist**: no levels at its two ends can be read from the plans; p.85 only gives its wall,
    +20.51 to +27.63.
  - **West stair (~176°)** and **wide steps (line 1)**: no evenly spaced tread lines found on
    pp.36–38.

## Round of 2026-12-15 (2): fewer points everywhere, a p.58 view, and what the book does not settle

Built:
- **Fewer points on the two big floors** (Levels 5 and 7, `tools/fair_edges.py`): thinning had made
  one of their rings cross itself, so both were left as they were. A ring now also holds its points
  near the part's own other rings, and a ring whose thinned copy would cross itself is kept whole.
  All floors are now thinned (3 cm). Level 3 has one 0.11 m² sliver where a thinned flat edge meets
  the tribune's slope.
- **Blender view `P58`** (`tools/blender_build.py`): Levels 4 and 5 cut at +28.6, with only the cores
  and the Legend walls, the camera high from the south-west, as the study model on p.58 (upper).
  A view's `only` list hides the other parts; every other view shows them again.

Studied, not built (the book does not settle them):
- **Ramp between the mark groups.** The plans carry no more marks. p.57 is the far end of p.56's
  section, at about 330 deg (inside the 292-371 gap). At the facade it cuts no slab between Mythos
  4's floor (+27.72) and E8_028 (+41.49/41.58), and the model's floors there differ from it on
  several storeys. Where exactly that cut lies needs the key plan's section line first.
- **p.81 (orange Mythos ramp, green Twist).** The model's ramp is one helix of two turns, Levels
  3-8: the element repeated through the building. No Twist.
- **The walkway behind the race hall's bank.** Its marks (+13.50 to 184 deg, '+13.?05' at 207,
  '+14.?1' at 229, +14.715 at 246) all sit 0.9 m under the bank's head. The way down to the hall
  is the south stair from its +15.12 head. The model still has the +11.34 floor there; the
  walkway's width is not yet read off p.37.
- **Twist.** p.57 cuts it at about 330 deg: a lens-shaped slab under Mythos 4 (+27.72), with a
  stair in it from about +23.4 at the facade side. This is one section, not its two ends.
- **West stair (~176 deg).** A search of pp.36-38 for evenly spaced lines (every pen, 150-200 deg)
  found only the shading of p.36's grey band.

## Round of 2026-12-15 (3): the three shafts (p.81's yellow boxes)

`tools/struct_walls.py`. p.81's upper picture draws three yellow upright boxes the full height;
its lower plan draws them as small walled boxes between the cores and the facade (p.56 names one
'satellite G'). On pp.35-43 each is a U of grey cut walls round a lift, in the same place on every
storey: north 66.3 deg / 28.5 m (4.5 x 4.8 m), west 186.8 / 28.5 (5.8 x 4.9), south 307.1 / 28.8
(3.9 x 5.3). Footprints come from the plans where a shaft stands alone (3-4 plans each, within
0.1-0.2 m of each other; Level 1's west shaft sits 0.5 m off the others). On every plan the grey
walls inside the footprint (grown 0.4 m) are kept, from the storey's floor to the next. Below Level
1 they are carried down to the ground (a reading). Data `shafts`; drawn on the page and in Blender
('Shaft north/west/south' with the cores).

## Current L2–L3 review

See [L2-L3-review.md](L2-L3-review.md). The live scene was backed up and a separate two-storey review view rendered. The Legend ramp already exists for L3–L8; older statements above saying it is wholly absent are superseded. A continuous L2-to-L3 circulation route is not yet verified. Do not equate the race-car steep bank with that route. This review changes visibility and camera only, not building geometry.

## Twist section prototype

See [TWIST-PROTOTYPE.md](TWIST-PROTOTYPE.md) for the separate PDF 85 Front/Back Schott studies, openings, validation, and remaining global registration. These are not a complete Twist shell and do not change the building floors.
