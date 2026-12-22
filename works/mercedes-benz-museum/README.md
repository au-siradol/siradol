# Mercedes-Benz Museum · The Two Promenades

The Index links to `works/mercedes-benz-museum.html`. The promenade and standalone model viewer both open `museum-smooth.glb`. The separate slope review uses the original `../mercedes-model/scale-slopes/museum-4360.glb` study and its nine checks. The three red marks compare measured slopes with sections on PDF pp. 56–57. Six gold marks show unresolved readings.

Serve the repository over HTTP in a WebGL browser. The promenade loads Three.js and its six add-ons locally from `works/vendor/three-0.160.0/` (npm package `three@0.160.0`, MIT license included). The first view streams the lossless `museum-smooth.glb.gz` and the E1 opening. If streaming decompression is unavailable, the original GLB is used. The museum uses its own copy of `viewer.js` from the mercedes-model release 5b0250d so the other promenade pages retain their existing camera and edge controls.

## Display model

The source is scene 01 of `Museum-E0-Roof.blend`. World coordinates in metres are (east, elevation, south). The browser applies the horizontal registration 4.316 / 4.360 once via the Smooth node matrices. The routes apply it once on import. Both supplements already use registered metres and identify the exact Smooth source by SHA-256.

The promenade includes E0 and Z0. It omits the same four extensions (89–92) hidden in the opening Smooth view. Walls controls the outer walls, roof and atrium light. The exhibition installations and a complete glazed facade are outside the model. Six constant-section cores and shafts separate at the storey elevations. Each ramp, Twist and stair moves as a unit. The 9 m spacing in Exploded is a display setting.

The web copy omits the curved entrance glazing fused to the E1 deck. The two side returns remain. PDF p. 35 shows the revolving doors. Sections on pp. 44 and 47 and the exterior view on p. 501 support treating this as a glazed enclosure. The path passes through the southern door centre and bends to clear the core before the lift. On E8 it passes north of the east core, following the opening on p. 43.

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

## Local rebuild on the mercedes-model branch

After rebuilding Smooth, regenerate the compressed copy and both supplements with Python, NumPy, SciPy, Shapely 2.1+ and manifold3d 4. The Node checks compare the compressed and original bytes, verify both supplements and sample both solid routes at intervals of at most 40 mm. These tests measure digital surfaces only.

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

## White model

The model page opens the separate museum-smooth.glb. The low and high camera presets, warm matte material, soft illumination, transparent skylight and grey backdrop are presentation choices based on the supplied photographs. The GLB contains all 87 objects. The initial studio view hides extensions 89–92, which can be enabled in the layer drawer. The slope review uses the unchanged museum-4360.glb and its registered coordinates.

Rebuild with `python3 works/mercedes-model/tools/build_museum_smooth.py` using the original local master/data/geometry.json from the source study. The generator interpolates the registered perimeter with a periodic cubic spline, refines selected rim triangles and protects potential contacts using expanded bounds. It leaves the vertical coordinates unchanged and separates normal fans at hard edges. Measurements belong to the review model. The presentation file is not a new survey or a manufacturing solid.
