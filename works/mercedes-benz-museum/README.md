# Mercedes-Benz Museum · The Two Promenades

The Index links to `works/mercedes-benz-museum.html`. The 3D Model link opens `mercedes-benz-museum/model.html` with the full 87-piece `../mercedes-model/scale-slopes/museum-4360.glb` study, independent layer controls and nine slope checks. Coordinates in `slopes.json` are registered metres, Z up. The three red marks compare measured slopes with sections on PDF pp. 56–57. The six gold marks show unresolved readings. The full study uses the local Three.js build and carries no book images.

The promenade export and both walks use the same 4.316 / 4.360 horizontal factor as the full model. It is baked into the packed positions and applied to route coordinates on import. Elevations are unchanged. The contact checker transforms the packed positions back to the original fixture coordinates.

The promenade page shares the promenade stylesheet and viewer in `works/corbusier/` and uses Three.js 0.160.0 from jsDelivr. Serve the repository over HTTP. The browser needs WebGL and network access to the CDN.

## Scope

The source is scene 01 of `Museum-E0-Roof.blend`. The GLB uses metres, with Blender (x, y, z) mapped to (x, z, −y). E0 and Z0 are included. The four separate passage, service, tunnel and ventilation extensions (89–92) are outside the study. Walls reveals the curved walls, roof and atrium light. The exhibition installations and a complete glazed facade are outside the model.

Each of the 18 nodes carries a storey and layer, with indexed triangles and edge pairs sharing their positions. Six solid cores are divided at the storey elevations for the exploded view. Each ramp, Twist and stair travels as a unit. The 9 m exploded spacing is a display setting.

The web copy omits the curved entrance glazing fused to the E1 deck. The two side returns remain. PDF p. 35 shows the revolving doors. Sections on pp. 44 and 47 and the exterior view on p. 501 support treating this as a glazed enclosure. The path passes through the southern door centre and bends to clear the core before the lift. On E8 it passes north of the east core, following the opening on p. 43.

## Selective edges

The exporter checks candidate edges across adjacent deck faces, including the ramp returns and soffits. Small construction seams and buried ends are suppressed during export. Core blocks, walls and stair flights retain their own profiles. The web copy trims the E2–E7 deck ends to the three E1 atrium cores (plans 35–42, section 46 and interior photo 383). The short east return interpolates from the core corner to the E4 rim tangent. This is a graphical simplification for the solid cores. The Blender master is unchanged.

The exporter splits lines at the six core outlines. Wall contacts come from top and soffit triangles sampled 3 mm outside each core and projected back onto its face. This preserves slopes and excludes the storey splits in the void. The last `explodedPairs` pairs of each line index buffer describe contacts between storeys. The viewer draws this subset only when the levels separate. The ink palette and the manual Line toggle are unchanged.

## Reading the routes

The book `Buy_me.pdf` gives the circulation diagrams on PDF pages 8–11, the floor plans on 35–43, the sections on 44–49 and 56–57, the structural diagrams on 54–58 and 81–83 and the exhibition sequence from 240 onward, including 241, 250–252 and 258–259.

The walks follow the room sequence. Their centre lines and viewing positions are interpretations. The two routes share the E1 entrance, schematic lift to E8, Preshow, first descent and E2 finish. Mythos follows the descending ramp guides. Collection branches at Mythos 2 and follows the Collection rooms and the four stair flights between consecutive rooms. Dashes mark the lift and a 1.08 m change between Collection 5 and Mythos 6 where the connecting detail remains unverified. No stair was added to fill that gap.

The floor graph uses a 0.16 m grid. The generator checks the solid parts of the walks against samples of the mesh at intervals of at most 0.15 m. This validates proximity to the digital surfaces only. Intermediate points are interpolated and the browser smooths the eye path. The tube is 50 mm wide at 0.30 m above the guide, with a minimum-width line in the overview.

## Local rebuild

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
