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
| Facade profile | closed wall 0.5 m. Legend floor edge (Legend 2, floor +37.08): top flat at +38.66 to 3.5 m in, then down to the floor 6.2 m in; underside +37.78 at the facade | p. 56 top strip, lobe A |
| Section views | a 120° wedge between lines A (150°), B (30°) and C (270°) is taken away | key plans on pp. 45, 47, 49 |

Page 56 is a collage of three strips at two scales. Only the top strip, which carries both the axes and the zero point, was measured.

## Readings (not stated in the book)

- The cores are the smallest rectangles round the cut walls on Level 6, run from Level 0 to the roof.
- The outline is the outermost line of the plans. It is the same on every plan, so every floor uses it.
- Floor slabs are 0.7 m thick.
- There is no glass, as in the study model on p. 2.

## Not in the model

The facade columns, the Z2 mezzanine (offices), the ramps, the twist girders and the curved Legend soffits.

## Plan levels not followed

Of 49 level marks on the plans (Levels 1–8), 33 match the model. The rest:

- Level 1: the stair down to Level 0 (±0.00), the stepped hall at +2.72 / ±0.00 and a WC at +5.48 lie inside the plinth.
- Level 1: the ground outside is at +5.62 on three sides and ±0.00 on the east. The model has no ground.
- Level 2: the race hall's banked curve (+10.24) and the slot outside it, open to Level 1 (+5.62).
- Level 2: the floors at +10.62 and +11.52 on the east side.
- Level 3: the racing tribune, stepped from +16.20 to +17.64.

## Rebuild

```
python tools/build_data.py
```

This needs pymupdf, numpy, scipy, scikit-image, shapely and pillow. It reads `~/Desktop/Buy_me.pdf`, or the path in `MBM_PDF`. It writes `mbm-data.js`.
