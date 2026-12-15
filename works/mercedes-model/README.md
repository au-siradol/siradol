# Mercedes-Benz Museum: the white model

The page `works/mercedes-model.html` is built only from the book *Buy me a Mercedes-Benz*.
Page numbers here are pages of the Desktop PDF; the printed page number is 64 higher.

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
| Level 2 race hall band (121–184°) | rays from the centre across the grey cut walls: hall wall at 27.9–28.4 m, a trough at +10.24 out to a middle wall at 31.05–31.86 m, an outer wall, then a slot open to Level 1 | p. 36; marks +10.24 and +5.62 |
| Level 2 control gallery | 'Regiegang +13.50' at the outer wall of the band | p. 37 (mezzanine) |
| Level 2 offices, stair landing | +10.62 (the 'Offices' crescent round the drum) and +11.52 | p. 36 |
| Level 3 racing tribune | from +17.64 by the core to +16.20 at the stair down | p. 38 |
| Facade profile | closed wall 0.5 m. Legend floor edge (Legend 2, floor +37.08): top flat at +38.66 to 3.5 m in, then down to the floor 6.2 m in; underside +37.78 at the facade | p. 56 top strip, lobe A |
| Section views | a 120° wedge between lines A (150°), B (30°) and C (270°) is taken away | key plans on pp. 45, 47, 49 |

Page 56 is a collage of three strips at two scales. Only the top strip, which carries both the axes and the zero point, was measured.

## Readings (not stated in the book)

- The cores are the smallest rectangles round the cut walls on Level 6, run from Level 0 to the roof.
- The glass lifts' U is cut out of Levels 2–8, but the floor edge at the atrium runs smoothly past each lift: no thin lip round the U, and no notch where its base meets the edge (Levels 2–7). Photos looking up the atrium show smooth edges there. On Level 8 the U stays a hole in the floor.
- The outline is the outermost line of the plans. It is the same on every plan, so every floor uses it. It is read from p.40's own vector lines: for every 0.1° from the centre, the outermost line within 0.6 m of the flood-filled outline. The filled outline is used only to find those lines; its raster staircase (about 320 turns of more than 10°) is gone. The outline is now smooth, and lies up to 0.2 m inside the old fill (about 30 m² less).
- The edges inside the outline (the central opening, the voids and Legend rooms, the terrace, the offices, the stair landing, the tribune, the mezzanine, Level 1's voids and seats) are filled on the raster first, then put on the plan's own lines (`snap_to_lines`): every 0.15 m a short ray goes out square to the traced edge, and the point moves to the first drawn line it meets within 0.35 m that runs with the edge (within 25°), of the pen widths that stopped the fill. 76-99% of each edge meets a line; where none does (a corner, a doorway) the move is taken over from either side. Thin slivers of the fill (under 0.3 m wide) go. The edges sit on the lines' middle, about 0.2 m out from the old fill. Turns of more than 10° on Levels 4-7 went from 505-712 to 92-127, and the left-right zigzag from 576-716 to 48-95.
- Floor slabs are 0.7 m thick.
- There is no glass, as in the study model on p. 2.
- The Level 2 bank rises outward in a straight slope from +10.24 at the middle wall to +13.50 at the outer wall. Over the mezzanine plan (p. 37) the bank is still floor and the trough is seen below it; the render on p. 44 shows the curve rising toward the facade. The two levels are marks; the straight slope between them is a reading.
- The Level 3 tribune is a smooth slope (not steps) by angle round the race hall void, from the +17.64 mark to the +16.20 mark. Past the +16.20 mark the strip along the facade stays at +16.20.

## Not in the model

The facade columns, connecting ramps, twist girders and curved Legend soffits remain absent. Z2 office mezzanine is now traced from p.37 at +14.22.

## Plan levels not followed

Of 49 level marks on the plans (Levels 1–8), 39 match the model (sloped parts within 3 cm). The rest:

- Level 1: the stair down to Level 0 (±0.00), the stepped hall at +2.72 / ±0.00 and a WC at +5.48 remain unmodelled; the fictitious solid plinth has been removed.
- Level 1: the ground outside is at +5.62 on three sides and ±0.00 on the east. The model has no ground.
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
- **Level 2** is flat at +11.34 (the user's choice). Its own levels (trough +10.24, bank to +13.50,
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

