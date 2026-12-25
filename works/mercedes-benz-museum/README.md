# Mercedes-Benz Museum · The Two Promenades

The Index links to `works/mercedes-benz-museum.html`. The promenade and standalone model viewer both open `museum-smooth.glb`. The separate slope review uses the original `../mercedes-model/scale-slopes/museum-4360.glb` study and its nine checks. The three red marks compare measured slopes with sections on PDF pp. 56–57. Six gold marks show unresolved readings.

Serve the repository over HTTP in a WebGL browser. The promenade loads Three.js and its six add-ons locally from `works/vendor/three-0.160.0/` (npm package `three@0.160.0`, MIT license included). The first view streams `museum-smooth-web.glb.gz` (2.8 MB) and the E1 opening. This packed copy keeps every triangle; positions sit on a 1.6 mm grid (at most 0.8 mm off per axis) and `smooth.js` turns them back into metres. `museum-smooth.glb` stays the full-precision model. `museum-smooth.glb.gz` is its lossless copy, kept for browsers that still hold an earlier page: when a file's format changes, give it a new name. If streaming decompression is unavailable, the original GLB is used. The museum uses its own copy of `viewer.js` from the mercedes-model branch so the other promenade pages retain their existing camera and edge controls.

## Display model

The source is scene 01 of `Museum-E0-Roof.blend`. World coordinates in metres are (east, elevation, south). The browser applies the horizontal registration 4.316 / 4.360 once via the Smooth node matrices. The routes apply it once on import. Both supplements already use registered metres and identify the exact Smooth source by SHA-256.

The promenade includes E0 and Z0. It omits the same four extensions (89–92) hidden in the opening Smooth view. Walls controls the outer walls, roof and atrium light. The exhibition installations and a complete glazed facade are outside the model. Six constant-section cores and shafts separate at the storey elevations. Each ramp, Twist and stair moves as a unit. The 9 m spacing in Exploded is a display setting.

The web copy omits the curved entrance glazing fused to the E1 deck, and its two side returns, which stood on as loose panels (glass on p. 35, no wall in the photograph on p. 501). The two pits of about 0.4 m² at the ends of that glazing are filled; the floor is whole there on p. 35. PDF p. 35 shows the revolving doors. Sections on pp. 44 and 47 and the exterior view on p. 501 support treating this as a glazed enclosure. The path passes through the southern door centre and bends to clear the core before the lift. On E8 it passes north of the east core, following the opening on p. 43.

## Selective edges

The page loads the opened E1 mesh from `smooth-entrance.glb` at startup and requests `smooth-detail.glb` only on the first selection of Ink. The generator welds the Smooth normal fans by position, extracts creases at 20°, tests adjoining top faces and soffits for continuous joins, clips lines inside the cores and intersects the floor triangles with the core profiles. Exposed storey cuts appear only when the levels separate. Ink also traces visible silhouettes as the camera moves. The older `mercedes-benz-museum.glb` is retained for regression checks only.

The top floor is two decks at one level. `buried` in `build_smooth_detail.py` leaves out edges inside such joints in Solid: upright ones with level decks all round both ends, and horizontal ones with a level deck on both sides and no face standing on them. The facet normals are not used, because slivers along the joint make them unreliable. A few single-pixel dots remain in Ink. They come from the outlines traced as the camera moves, not from this file.

## Light on the walk

One texel of the Smooth shadow maps is about 14 cm. That reads as a soft shadow from outside, but as blocks on the floor and walls at eye level. While a station is selected, `smooth.js` fades the three shadowed lamps out and three plain ones in, with a stronger, lighter sky. The overview keeps its original lamps and shadows. The walk therefore has no cast shadows.

## Reading the routes

The book `Buy_me.pdf` gives the circulation diagrams on PDF pages 8–11, the floor plans on 35–43, the sections on 44–49 and 56–57, the structural diagrams on 54–58 and 81–83 and the exhibition sequence from 240 onward, including 241, 250–252 and 258–259.

The walks follow the room sequence. Their centre lines and viewing positions are interpretations. The two routes share the E1 entrance, schematic lift to E8, Preshow, first descent and E2 finish. Mythos follows the descending ramp guides. Collection branches at Mythos 2 and follows the Collection rooms and the four stair flights between consecutive rooms. Dashes mark the lift and a 1.08 m change between Collection 5 and Mythos 6 where the connecting detail remains unverified. No stair was added to fill that gap.

The original floor graph uses a 0.16 m grid. On the first selection of Promenade, the viewer indexes the actual upward-facing triangles and resolves the supporting storey again at each tube ring and station. A 40 mm vertical tolerance allows local adjustment to a finish. Larger differences on stairs retain the continuous stair guide. The tube is 50 mm wide at 0.30 m above that guide. The overview uses the same segments and dash mask. Both are lifted with the supporting mesh. The camera follows the separated path by its own length in Exploded.

Collection is assembled from separate legs (rooms, landings, stairs), so `ease` in `museum_routes.py` replaces each corner where legs meet by one curve tangent to both sides, with heights read again from the walking surface. The sharpest bend, measured as the change of heading over 0.5 m either side, went from 117° to 39°, the same as on Mythos. Stations keep their places. The grid search can choose between equal paths differently from one NumPy or SciPy version to the next: rebuilding moved ten points of the shared finish by up to 38 mm, so the published finish was kept and only the Collection block changed.

Later the same day the shared finish and Mythos were eased too. One curve through each of Mythos 2–5 takes the station and the end of the landing after it (37–40° to under 20° over 0.5 m either side), and two curves straighten the waver on the south stair. `soften` rounds breaks in height where a flat meets a stair or a step. All stations keep their places. The published finish is stored in `museum_finish.json` as the source for that leg, so a rebuild no longer depends on the library version. The viewer keeps the route's own heights: it used to move each point within 4 cm of the floor onto it, which rippled on the treads. The line stays within 17 cm of the floor (tested).

## Local rebuild on the mercedes-model branch

After rebuilding Smooth, regenerate the compressed copy and both supplements with Python, NumPy, SciPy, Shapely 2.1+ and manifold3d 4. The Node checks check that the packed copy matches the original piece by piece to under 0.85 mm, verify both supplements and sample both solid routes at intervals of at most 40 mm. These tests measure digital surfaces only.

```sh
python3 works/mercedes-model/tools/build_smooth_detail.py
node --test tests/mercedes-promenade.mjs
python3 -m http.server 8801 --bind 127.0.0.1
```

### Rebuilding the original route guides and legacy fixtures

Keep the Blender master, its matching `Geometry/five-final.npz` and `Geometry/five-final.json` triangle export, and the matching `data/geometry.json` guides together under `outputs/mbm-ref/blender/master/`. These local working files are excluded from Git. Refresh the triangle export and guides if the underlying model changes.

Run from the repository root with Blender 5.2 and Python with NumPy, SciPy, Shapely 2.1+, scikit-image and manifold3d 4. Prepare the deck joints first. The sampler then builds the web lobby and navigation grid. The GLB check probes the core contacts and curved wall bases at intervals of up to 120 mm, with a 12 mm tolerance for line proximity.

```sh
python3 works/mercedes-model/tools/museum_core_joints.py
python3 works/mercedes-model/tools/museum_samples.py
blender -b outputs/mbm-ref/blender/master/Geometry/Museum-E0-Roof.blend --python-exit-code 1 -P works/mercedes-model/tools/export_museum.py
python3 works/mercedes-model/tools/museum_routes.py
python3 works/mercedes-model/tools/check_museum_contacts.py
node --test tests/mercedes-promenade.mjs
python3 -m http.server 8765 --bind 127.0.0.1
```

The earlier page, model and generator are archived locally under `outputs/mbm-ref/archive/website-before-E0-Roof/`. The separate modelling and plan review pages stay in place.

## Closed facade walls

`facade_walls.py` redraws the closed walls of E1–E8 (pieces 95, 13, 23, 31, 42, 53, 65 and 73) from the unfolded elevation on PDF pp. 126–127, and `build_museum_smooth.py` puts them in place of the traced ones. The table holds each wall as (degree, elevation): slanted ends, a lower edge that climbs with the ramp, the sloping strip from E5's wall to E6's, and the belt under E8's floor. The page is an image, so a reading is good to about 0.2 m in height and 0.3°. The storey lines from +5.62 to +41.58 set the scale. All four sloping strips are now drawn as part of the wall they start from.

E1's wall over lobe B had no piece in the study, so it is piece 95, last in `museum-smooth.glb`; `model.html` shows it in Smooth only. E2 is one long wall from lobe A past lobe C. Its foot at lobe A follows section 56 (+13.45; the elevation reads +13.2). E8 is closed on the facade at lobes B and A. Between them its wall stands under the edge of the high roof, from the plan on p. 43 and the section on p. 57; the door to the roof terrace is not cut. Between lobes A and C the high roof sweeps down to the terrace (`slope`): the height along the facade comes from the elevation (p. 126), the terrace's edge from the plan (p. 43), and the surface between them is ruled. On the lobe B side section 57 cuts an upright wall, so there is no sweep.

Towards its ends a wall leaves the facade (`inset`), up to about 2 m at the right end and more at the left, as plans pp. 38–42 draw it. One profile, read on pp. 40–42, serves E3–E7; the right end leans in with the height, and that lean between the two plan cuts is a reading. Where a wall stands back it ends under the slab above. The sloping strips stay on the facade and pass in front of the wall ends.

Each wall is one unbroken skin, 0.5 m thick. Slab, twist and ramp edges are cut back behind it (`trim`), so no floor line crosses a wall. Not modelled: E1's louvres, E1's own columns and the facade glass. The Blender master and `museum-4360.glb` keep the earlier walls.

## Soffits; facade supports left out

`facade_soffits.py` adds the sloping undersides. On E3–E7 the soffit runs from the foot of the wall to the ceiling of the Collection floor, 6.46 m in and 1.30 m under the Legend floor (section PDF p. 56, lobe A; the same section is used at every lobe). On E2 it runs from lobe A round to lobe C, 80–299°. Its inner edge is the thin dashed line on plan p. 35, about 14 m in at lobe A and 8 m at lobe C (render p. 45), at +10.04. Whatever hung below that slope is cut from the E2 floor and the two display banks; the tops of the banks are unchanged, and the test checks them. The underside of the E2 floor is +10.04.

The leaning supports of E2–E7 are left out on purpose: the user asked for it on 2026-12-22, and the physical model does not show them on the upper storeys. The plans (pp. 36, 38–42) do draw them. `facade_supports.py` and `facade_supports.json` still hold their positions, but nothing calls them. To bring them back, add `facade_supports.build` and its `NODES` to `build_museum_smooth.py`, and adjust the piece count and size limit in the test.

## Closed surfaces behind the slanted openings

`facade_closures.py` adds two kinds of wall, checked against the section on PDF p. 57 (lobes B–C). Both are part of the wall pieces, so the Walls button hides them.

- **Leaning walls.** On plans pp. 37–42 a closed wall does not stop at its slanted end: it turns in behind the glass to the corner of the toilet block, about 8 m from the facade. Section 57 gives the lean, 0.3 m per metre, under E6; the plans repeat the wall on every storey. A return wall closes the block on E3–E7. The lean on the other sides, and the hand-over from the soffit, are readings.
- **Ramp box of E7, lobes C–B.** A wall 2–3 m behind the facade from the sloping strip up to E8, with a floor out to the strip (plan p. 42). Its left end is slanted as on the physical model; the plan fixes one point of it. In the physical model this surface looks flush with the facade; the drawings set it back, and they were followed.

The floors of E3–E7 now end at the leaning walls, and E7's floor ends at the box. The flat slabs the study had in these openings are cut (next section).

## Openings in the Collection floors

The study filled the floors of E3–E7 out to the facade beside the facade stair. `floor_voids.py` takes out what the plans (PDF pp. 38–42) leave open: the triangle marked "Luftraum" between the stair and the Legend rooms, and the strip along the facade where the columns of the storey below lean through. That is 94–132 m² a floor. One outline, read on p. 41 and turned 120° a storey, lies within about 0.2 m of the lines on all five plans. The slanted end of the floor meets the facade at 122° on E6, where the sloping strip of the elevation (pp. 126–127) reaches that floor. The stairs now land on the ramp's links and landings only.

The edge pieces beside the Legend ramp (22, 30, 41, 52, 64) had the same fault. `cut_ramps` takes away the floor between the ramp's edge and the facade, where the plans show the stair and the supports. The Blender master and `museum-4360.glb` keep the earlier floors. `build_museum_smooth.py` now needs manifold3d as well.

### The slanted openings between the lobes

`OPENINGS` in `floor_voids.py` removes the flat slabs that section PDF p. 57 does not show. The same outline serves each storey, turned by 120 degrees.

- **E7, lobes C–B:** the space marked "Luftraum" on p. 42, down to E6.
- **E3–E6, under the twist:** pp. 38–41 draw the twist there and no floor. The cut line lies inside the solid twist, about where p. 39 has its dashed edge. The slab stays under the foot of the facade stair, where the Collection walk steps off. On E3 this is at lobes B–A.
- **E3, lobes C–B:** the floor ends at the edge of the Legend ramp (p. 38). Section 57 shows a thin lip of about 1 m beyond that edge; it is not modelled.
- **Repairs:** the twists of E4–E6 had a 0.7 m notch where an earlier floor cut had opened the storey above; it is filled from E3's twist. E3's twist is trimmed flush with the closed wall.

## Land

The building stands on a close rectangular base, like the physical model's. `works/mercedes-model/tools/build_ground.py` makes it; it travels in `smooth-entrance.glb` as the node `Ground` (98 KB), so the page asks for no further file. `smooth.js` places it beside the storeys: it is no floor of the walk, it stays put in Exploded, and Walls does not hide it.

Read from the book, in model metres:

- **Registration:** the site plan (p. 214) and the staircase drawing (p. 215) are laid on the museum's outline together. The outline points miss by 0.3 m on average, 0.7 m at most.
- **Plateau:** +5.62 on the south and west (p. 35). It falls gently north-west along the 0.25 m contours of p. 214; the +5.50 line meets the +5.48 mark at the entrance.
- **Grand staircase:** the 45 risers of p. 215, traced line by line (0.08 m rms). Its section gives 58.50 m in treads of about 1.30 m; 45 risers of 0.125 m take +5.62 to ±0.00. The label at its foot is blurred; the count, the +0.00 mark on the street side (p. 35) and the elevation (p. 129) give ±0.00.
- **Retaining wall:** the line beside the ramp on p. 35, then south along the edge of the planting on p. 214. The two pages differ by about 1.5 m there; p. 35 is the vector drawing and is followed.

Chosen, not read: the size of the base (104 × 100 m), its depth and square edge, the line where the plateau begins to fall in the west, and level treads (the drawn ones fall 2.2 %). Left out: trees and their islands, the arena, the delivery ramp, roads and paving.

The land takes a soft outline shadow of the building in place of the three lamps' large cast shadows. The opening view gives up at most an eighth of the building's size to bring the base in; on a phone its corners run off the edges.

## Light

The lamps' shadows have one texel for about 7 cm, which shows as blocks close up. `smooth.js` fades them to plain lamps on the walk, and in the overview as the view narrows from 60 m to 32 m high.

## White model

The model page opens the separate museum-smooth.glb. The low and high camera presets, warm matte material, soft illumination, transparent skylight and grey backdrop are presentation choices based on the supplied photographs. The GLB contains the study's 87 objects and E1's wall. The initial studio view hides extensions 89–92, which can be enabled in the layer drawer. The slope review uses the unchanged museum-4360.glb and its registered coordinates.

Rebuild with `python3 works/mercedes-model/tools/build_museum_smooth.py` using the original local master/data/geometry.json from the source study. The generator interpolates the registered perimeter with a periodic cubic spline, refines selected rim triangles and protects potential contacts using expanded bounds. It leaves the vertical coordinates unchanged and separates normal fans at hard edges. Measurements belong to the review model. The presentation file is not a new survey or a manufacturing solid.
