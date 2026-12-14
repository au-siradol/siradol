"""Plan tracer for 'Buy me a Mercedes-Benz' (Desktop PDF page numbers).
The plans are vector drawings: every stroke at or above a line weight becomes a
barrier on a 4 px/pt raster, and a room is the area a flood fill reaches from a
seed point (closed by `close` px so door gaps and dashes do not leak)."""
import pymupdf, sys, json, math, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
doc = pymupdf.open(os.environ.get('MBM_PDF', os.path.expanduser('~/Desktop/Buy_me.pdf')))
S=4
def flat(d):
    polys=[];cur=[]
    for it in d['items']:
        if it[0]=='l': seg=[(it[1].x,it[1].y),(it[2].x,it[2].y)]
        elif it[0]=='c':
            P=[it[1],it[2],it[3],it[4]]; ts=np.linspace(0,1,10)
            seg=[((1-t)**3*P[0].x+3*(1-t)**2*t*P[1].x+3*(1-t)*t*t*P[2].x+t**3*P[3].x,(1-t)**3*P[0].y+3*(1-t)**2*t*P[1].y+3*(1-t)*t*t*P[2].y+t**3*P[3].y) for t in ts]
        elif it[0]=='re':
            r=it[1]; seg=[(r.x0,r.y0),(r.x1,r.y0),(r.x1,r.y1),(r.x0,r.y1),(r.x0,r.y0)]
        else: continue
        if cur and math.dist(cur[-1],seg[0])<0.05: cur+=seg[1:]
        else:
            if cur: polys.append(cur)
            cur=list(seg)
    if cur: polys.append(cur)
    return polys
def barrier(p, minw=0.3, lw=1.0, minlen=0):
    pg=doc[p-1]
    img=Image.new('L',(482*S,680*S),0); dr=ImageDraw.Draw(img)
    for d in pg.get_drawings():
        if d['type']=='f': continue
        w=round(d.get('width') or 0,2)
        if w<minw: continue
        for poly in flat(d):
            L=sum(math.dist(a,b) for a,b in zip(poly,poly[1:]))
            if L<minlen: continue
            dr.line([(x*S,y*S) for x,y in poly],fill=255,width=max(1,int(lw*S)))
    return np.array(img)>0
def region(bar, seed, close=0):
    b=bar
    if close: b=ndimage.binary_dilation(b, iterations=close)
    lab,n=ndimage.label(~b)
    sx,sy=int(seed[0]*S),int(seed[1]*S)
    m=lab==lab[sy,sx]
    if close: m=ndimage.binary_dilation(m, iterations=close)&~bar
    return m
if __name__=='__main__':
    p=int(sys.argv[1]); seed=(float(sys.argv[2]),float(sys.argv[3])); close=int(sys.argv[4]); out=sys.argv[5]
    bar=barrier(p)
    m=region(bar,seed,close)
    rgb=np.stack([~bar*255]*3,-1).astype(np.uint8)
    rgb[m]=[255,150,150]
    Image.fromarray(rgb).crop((40*S,140*S,440*S,520*S)).resize((800,760)).save(out)
    print(m.sum()/S/S)
