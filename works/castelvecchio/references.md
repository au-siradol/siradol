# Castelvecchio | Full complex study

## Basis

[Archivio Carlo Scarpa, Museo di Castelvecchio](https://archiviocarloscarpa.it/en/digital-archives/rilievo-di-castelvecchio/) • architectural survey by Alberto Torsello and SAT Survey, May 2007. The model uses a courtyard-relative vertical datum. It does not reconstruct an exact date in 1964.

The local study folder holds the original 25 sheets and the registration comparison. Running register.py there with Poppler, numpy, Pillow and reportlab regenerates survey.js and the comparison PDF. Run python3 works/castelvecchio/build.py to refresh the web page and studies/Castelvecchio/Castelvecchio-Offline.html. Keep the adjacent Three.js, OrbitControls, shared corbusier/promenade.css, site stylesheet and preview with the web page. The embedded fallback still is preview.png. Re-render it when changing geometry.

## Scale and registration

- RI.LA.01 to RI.LE.05. At 4,000 pixels across, 558 intervals of 0.4 m cover 2,976 px in A, B, D and E, and 2,975 px in C. The surveyed plans therefore use about 13.33 pixels per metre at that rendering size. The original plotted scale is 1:200.
- C was rotated 90 degrees counterclockwise. Its top rule falls at row 133 versus 118 in A. The raster overlay moves up 15 pixels. Coordinates for vector extraction shift by approximately 15 PDF points after rotation. A 1,100-unit reference width represents about 300 m. The PDF overlay is resized for reading.
- RI.SZ.02 and RI.SZ.03. The title field says 1:200 while notes also say 1:50. The ruler spans 440 intervals over about 2,933 and 2,961 pixels respectively at 4,000 pixels across. This gives 16.66 and 16.82 pixels per metre for original widths of 3,402 and 3,370 points, consistent with 1:200. Use the section ruler, not the plan's pixel conversion.
- A rough C1 reading on the 1,100-wide image gives about 41 m from the court to the highest merlon, and about 15.5 m to the gallery roof. The model uses 40.95 and 15.85 m. These are visual section checks with a tolerance of several decimetres. Cross-checks include SZ.08b, SZ.09b, SZ.12b, SZ.13a, SZ.13b and the photographic section SZ.16, plus elevation PR.17.

## Sources and interpretation

- Grey includes retained fabric, the historic sculpture and context of uncertain attribution. [Museum account of the facade and Sacello](https://museodicastelvecchio.comune.verona.it/nqcontent.cfm?a_id=43071). The historic facade is modelled separately from the inserted glazing.
- Black indicates the selected Scarpa works and their schematic connections. [Gallery floor and crossed members](https://catalogo.beniculturali.it/detail/HistoricOrArtisticProperty/0500322186A), [upper bridge and balcony](https://archive.comune.verona.it/nqcontent.cfm?a_id=9561&id_com=35593), PA.01 and PA.07. The roof outline and main walls remain grey where dating is uncertain. Line changes the black pair of materials only.
- RI.LE.05 guides the Reggia ridge, the stepped roof at Torre 02, the two valleys joining the gallery to the east wing and the west infill. Heights and pitches are approximate. The shallow fall over the middle west strip is interpretive. The closed volumes above the ceilings simplify the attic interiors.
- For the detailed trace, grey cut fills of A and B and the Reggia on C were isolated from the survey, rasterised at one sample per PDF point and simplified into wall outlines. This is a lossy trace. Bounded zones exclude roads, courtyard patches and most tower masses. D and E inform the manually drawn roof and high-level outlines. The simplified roof panels, wall tops, tower openings, vaults, stair flights, garden edges, cross beams, railings, gates and statue are interpretive. Some slabs run across stair openings. The model is unsuitable for setting out or construction quantities.
- The [river bridge](https://turismo.comune.verona.it/nqcontent.cfm?a_id=35977) continues outside the site sheets. Three unequal spans are represented for context. The pier geometry, slope and axis beyond the survey are approximate.
- Promenade is a proposed reading of the museum in 23 views. The [museum account](https://museodicastelvecchio.comune.verona.it/nqcontent.cfm?a_id=43074&lang=en) describes the stacked connections. The exact walks, landings, heights and internal openings are schematic. This is not a visitor navigation guide.

## Checks

Run node tests/castelvecchio.cjs for layer assignments, bounds, finite coordinates, floor contact, shoulder clearance at ±24 cm, headroom and three unobstructed views of Cangrande in the simplified geometry. No exhaustive photographic or millimetric validation has been performed.

## Simplified existing fabric

The viewer uses simplified walls around the Reggia route and level masses for the west, south and east wings. The Galleria retains its wall trace. Towers, bridge, parapets and window groups are reduced to their main forms. Existing hides the castle, bridge and ground plane while retaining the sculpture and Scarpa additions. Manually adjusted views stay fixed during comparison.


## Reading the walk

- 1–6. The low water basins lead to the Sacello. View 4 frames its projecting skin and view 6 turns back towards its interior through the gallery opening.
- 7–10. The aligned openings frame the approach. A turn past the grille exposes the underside of the cantilever. From below, the pedestal hides part of the horse.
- 11–17. The lower crossing leads to the Reggia. The upper circuit returns beside the stair void, avoiding the earlier retracing of the same rooms. The covered crossing uses PA.07 for its framing rhythm.
- 18–19. The rider reappears across the void and comes into profile as the walkway bends.
- 20–23. The [museum description of the painting gallery](https://museodicastelvecchio.comune.verona.it/nqcontent.cfm?a_id=43076) and LB.02 inform the bevelled partitions and lateral passage. The camera leaves the passage to see a bay, then descends to the court. The optional Adige wall walk is omitted. The Mastio stair is represented by a simplified flight.


## Stair and floor junctions

- Exit stair geometry follows RI.LA.01 and RI.LB.02 in plan. [Figure 14, SAJAH](https://sajournalofarthistory.org.za/wp-content/uploads/2018/10/SAJAH_31_2.pdf#page=169) describes the contrasting nosings and wall handrails. The [Italian catalogue](https://catalogo.beniculturali.it/detail/HistoricOrArtisticProperty/0500321733) records Scarpa’s concrete soffit study. Handrail returns, waist thickness and tread dimensions remain schematic.
- The lower bridge and court landing meet the rotated Mastio footprint at cut edges. The ground-floor piers stop below the gallery slab. The Cangrande stair has an independent sloping soffit and an inset landing.


## Continuous profiles and exhibits

Each framed ground-floor window is a single extrusion with glazing apertures. The approach has one horizontal footprint and a pitched gate ramp. Two lateral strips terminate at the footprint boundary. Station 6 looks into the open Sacello. The suspended case and vessels are schematic. Eight contour groups interpret works described by the Museo di Castelvecchio room guides, including the sarcophagus, saints and Martin on horseback. Poses, dimensions and positions are approximate. Station 15 frames the next Reggia room using two freestanding supports to indicate depth. The thirty painting panels use one suspension stroke each. A single flush outline represents the stone band around each bay. The circular grip, brackets and returns are interpretive details, pending measured sections.

To regenerate the historic shells after edits to the masonry, run `python3 works/castelvecchio/fabric.py` with Node on PATH, NumPy and manifold3d 4.0. Then run build.py. The web page requires fabric.js beside model.js. It stores a union for Solid and separate unions for each Exploded level. The sculpture of Cangrande is independent of the Existing toggle.

## Spatial loops
Cangrande uses the third drawing from Sculpture-Wire.html. The eight gallery studies use the same round wire on individual supports. The outside diameter is interpreted as 3/8 inch (9.525 mm). The viewer uses centre lines at subpixel widths and generates indexed tubes on approach. The wire is a graphic interpretation, independent of the masonry toggle.
