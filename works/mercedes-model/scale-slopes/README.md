# Mercedes-Benz Museum · registered XY model

The 87 components of the detailed local five-final study are included in museum-4360.glb. Elevations are metres. Each glTF node has a scale of [4.316/4.360, 1, 4.316/4.360] with Y up. A reader must honour node transforms. Setting scales to unity recovers the baseline comparison after removal of eight duplicate or degenerate faces. Keep the legacy plan viewer and the public promenade model separate.

Source: Buy_me.pdf only. The plan calibration applies after registration into p.35. The matrices and separate section scales appear in calibration.json. The horizontal correction shortens all assembled plan dimensions by 1.009%, including widths. It does not independently recalibrate each local part. The 33 probes in anchors.csv reuse reference points from the study and include three projected section stations on p.57. For the bank on p.56, the reference line is 20.200% while the adjusted section is 19.710%. A single section does not resolve the transverse extents.

slopes.csv lists horizontal chainage and forward grades for 1,197 stations along nine midpoint paths, including landings. mesh.json records per-part topology. All 275 vertex-to-surface contacts within 1 mm remain. Triangle tests find the same 310 contacting pairs, with 232 potential overlaps. These tests are insufficient to establish walkability. Tunnel 91 is separate. The lateral extent of the 820 mm slab, the intermediate tribune profile, the E6 landing transition and the low roof clearance remain open.

The offline Thai report, Blender file and evidence package are local in outputs/mbm-ref/scale-slopes. Book images remain outside version control.
