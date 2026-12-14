# Mercedes-Benz Museum: the white model

The page `works/mercedes-model.html` is built only from the book *Buy me a Mercedes-Benz*.
Page numbers here are pages of the Desktop PDF; the printed page number is 64 higher.

## Facts read from the book

| What | Value | Where |
|---|---|---|
| Levels | E0 ±0.00, Z0 +2.88, E1 +5.62, E2 +11.34, Z2 +14.22, E3 +17.28, E4 +21.96, E5 +26.64, E6 +31.32, E7 +36.00, E8 +40.68 | p. 56, level marks |
| Roof | +45.26 underside to +46.51 top (the 1250 dimension) | p. 56 top strip |
| Section scale | 37.31 pt for each 5.50 m bay (6.7836 pt/m), measured from "projektion Nullpunkt" | p. 56 top strip, axes 16 to 10 |
| Plan scale | 4.316 pt/m, with the zero point at the centre of the plan outline (240.8, 304.3 pt) | fitted: section line at 140° against the facade (45.49 m) and both walls of core A (11.05 m, 16.30 m); misfit up to 0.33 m |
| Floors, atrium, voids | flood-filled on the vector plans | pp. 35–43, Levels 1–8 |
| Legend facades | where each "void above legend" room meets the outline; they turn exactly 120° per level | pp. 38–43 |
| Fascination of Technology drum | circle, r = 8.75 m | p. 35 |
| Facade profile | closed wall 0.5 m; sloped edge 6 m in and 2.3 m up at each Legend floor; columns lean in 1.1 m | p. 56 top strip, lobe A |
| Section views | a 120° wedge between lines A (150°), B (30°) and C (270°) is taken away | key plans on pp. 45, 47, 49 |

Page 56 is a collage of three strips at two scales. Only the top strip, which carries both the axes and the zero point, was measured.

## Readings (not stated in the book)

- The cores are the smallest rectangles round the cut walls on Level 6, run from Level 0 to the roof.
- The outline is the outermost line of the plans. It is the same on every plan, so every floor uses it.
- Column pairs are about 7 m apart, and each V opens 1.6 m to each side. The column marks on plan L6 sit 6–7.5 m apart.
- Floor slabs are 0.7 m thick.
- There is no glass, as in the study model on p. 2.

## Not in the model

The Z2 mezzanine (offices), the ramps, the twist girders and the curved Legend soffits.

## Rebuild

```
python tools/build_data.py
```

This needs pymupdf, numpy, scipy, scikit-image, shapely and pillow. It reads `~/Desktop/Buy_me.pdf`, or the path in `MBM_PDF`. It writes `mbm-data.js`.
