"""Check the web model against the plan opening locations. Generate review overlays locally."""
from pathlib import Path
import json,os
import pymupdf
from shapely.geometry import Polygon, Point
from shapely.ops import unary_union
model=Path(__file__).resolve().parents[1]
out=model.parents[1]/'outputs/mbm-ref/web'
out.mkdir(parents=True,exist_ok=True)
raw=(model/'mbm-data.js').read_text()
data=json.loads(raw[raw.index('{'):raw.rindex('}')+1])
doc=pymupdf.open(os.environ.get('MBM_PDF',Path.home()/'Desktop/Buy_me.pdf'))
def poly(p):
    return Polygon(p['outer'],p.get('holes',[])).buffer(0)
def pt(x,y):return 240.8+4.316*x,304.3-4.316*y
def mark(page,g,color):
    page.draw_polyline([pt(x,y) for x,y in g.exterior.coords],color=color,width=.45,fill=color,fill_opacity=.22)
cores=data['core_levels']
assert len(cores)==3 and all(not c['holes'] and c['z0']==0 and c['z1']==data['roof']['top'] for c in cores)
parts=data['l2l']['parts']
banks=[p for p in parts if 'zs' in p]
assert banks and all(p['base']==10.04 and min(p['zs'])>p['base'] for p in banks)
offices=unary_union([poly(q) for q in parts if q.get('z')==10.62])
# E2_019 office entrance and E2_021 office on p.36.
for x,y in [(335,324),(359,332)]:
    assert offices.contains(Point((x-240.8)/4.316,(304.3-y)/4.316))
l3=data['floors']['L3']
missing=Polygon(data['envelope']).difference(unary_union([poly(p) for p in l3['parts']]))
voids=sorted(missing.geoms,key=lambda g:-g.area)
assert voids[2].area<.15
for name,g in zip(['void','atrium'],voids[:2]):
    ref=Polygon(l3['rooms'][name]).buffer(0)
    assert g.intersection(ref).area/ref.area>.985
    print(name,round(g.area,2),'m2')
print('Largest residual outside the two main openings',round(voids[2].area,3),'m2')
for n in (35,36,38):
    page=doc[n-1]
    if n==35:
        for c in cores:mark(page,poly(c),(0,.42,.35))
    if n==36:
        mark(page,offices,(.04,.36,.83))
        for g in unary_union([poly(p) for p in banks]).geoms:mark(page,g,(0,.42,.35))
    if n==38:
        for g in voids[:2]:mark(page,g,(.85,.25,.03))
    page.get_pixmap(matrix=pymupdf.Matrix(4,4),clip=pymupdf.Rect(40,129,441,524)).save(out/f'PDF-{n}.png')
