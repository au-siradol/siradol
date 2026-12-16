# Twist / Schott reference prototype — PDF 85

Created 2026-12-15 in a separate Blender scene, `Twist - PDF85 section study`.

## What is built

Two independent section extrusions, Front and Back, using the existing measured outer curves and newly traced openings from the native 655 × 776 raster on PDF page 85. Both have the printed Schott thickness of 1.00 m. The section baseline is +20.51 and the top datum +27.63, displayed locally as z=0 to 7.12 m. Front section calibration length is 11.940 m; Back calibration length is 11.799 m. Back includes the right post beyond that calibration length (approximately 0.325 m) and horizontal ties visible in the drawing. Supports below +20.51 are excluded.

Front has one traced opening; Back has two. Display spacing is arbitrary and is not building placement. These are studies of section material, not two registered skins of a complete Twist. No loft between them has been invented.

## Validation

- Both meshes have zero non-manifold edges.
- Mesh volume equals section area × 1.00 m within 0.00001 m³.
- Front volume: 29.2533 m³; Back volume: 48.8011 m³. These are prototype volumes, not quantities for construction.
- Render inspected after creation.
- Opening outlines use manually read raster vertices joined by straight segments. The earlier 0.10 m reading tolerance is a target, not a verified accuracy claim.
- Printed height endpoints calibrate the section and are not independent validation checkpoints.

## Files

- `tools/twist_prototype.py`: reproducible builder for a new study scene; refuses to replace an existing study scene.
- `../../outputs/mbm-ref/twist-prototype/twist-sections-study.blend`: standalone study scene.
- `../../outputs/mbm-ref/twist-prototype/sections.png`: rendered comparison.
- `../../outputs/mbm-ref/twist-prototype/validation.json`: measured topology/volume checks.

The original museum scene remains in the open Blender file. A timestamped backup was saved before adding the study. The active original file was not overwritten. No museum floor geometry or generated model data was changed.

## Remaining before installation in the museum

Register the section origins and direction against the plan/grid, identify the relevant Twist instance using PDF 81 and 104–105, then reconstruct the other section stations and outer skins using PDF 78, 82–83 and 86. PDF 86 is developed formwork; its page coordinates cannot be treated directly as global XYZ. Compare the assembled upper/lower surfaces with the mock-up and construction photographs in PDF 84 and 87–89. Floor openings must be checked against the actual plans separately; the Schott openings are not floor openings.
