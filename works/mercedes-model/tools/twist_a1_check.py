"""Draw the PDF 38 overlay and compare Blender ray heights with the transferred PDF 57 template."""
from pathlib import Path
import pymupdf as f, json, numpy as np
from PIL import Image,ImageFont,ImageDraw
out=Path(__file__).resolve().parents[3]/'outputs/mbm-ref/blender/twist-a1'
loft=json.loads((out/'loft.json').read_text())
metrics=json.loads((out/'mesh-check.json').read_text())
checks=json.loads((out/'sections.json').read_text())
d=f.open(Path.home()/'Desktop/Buy_me.pdf')
me=np.array(loft['vertices'])
vertices=me[:-2].reshape(loft['rows'],loft['cols']+1,2,3)
arc=vertices[:,0,0]
rim=vertices[:,-1,0]
def pt(p):return np.array(p)[...,:2]*[4.316,-4.316]+[240.8,304.3]
base='/System/Library/Fonts/Supplemental/Arial'
def font(n,bold=False):return ImageFont.truetype(base+(' Bold' if bold else '')+'.ttf',n)
navy='#112945';blue='#2255be';teal='#00786a';orange='#cf4900';grey='#456079';mag='#ae1459';white='#ffffff'
def txt(im,pos,s,n=24,c=navy,bold=False,anchor='lt'):
 ImageDraw.Draw(im).text(pos,s,font=font(n,bold),fill=c,anchor=anchor)
def head(id,title,note,height):
 im=Image.new('RGB',(1800,height),'#eff3f7');dr=ImageDraw.Draw(im)
 dr.rectangle((0,0,1800,142),navy)
 txt(im,(38,23),id,20,'#9af0d4',True)
 txt(im,(38,60),title,40,white,True)
 txt(im,(38,109),note,21,'#e1eefb')
 return im

sheet=head('A1     /     WEST TWIST                                        STUDY  01                                      DIMENSIONS IN METRES','Plan fit and transferred section','Green = Blender mesh      /      Blue = original plan XY      /      Pink = section from another sector      /      Orange = largest vertical difference',1340)
page=d[37]
loop=pt(np.vstack((arc,me[-2],rim[::-1])))
page.draw_polyline(loop.tolist(),closePath=True,color=(0,.43,.31),width=.50,fill=(.05,.71,.44),fill_opacity=.28)
for line in loft['guides']['plan']:
    page.draw_polyline(pt(line).tolist(),color=(.10,.32,.88),width=.32,dashes='[1.2 1] 0')
for j in (0,2,4):
    p=pt(loft['guides']['analogue'][j])
    page.draw_line(p[0].tolist(),p[-1].tolist(),width=.50,color=(.75,.06,.31))
def crop2(pg,b,w):
 z=w/(b[2]-b[0]);pm=pg.get_pixmap(matrix=f.Matrix(z,z),clip=f.Rect(b))
 return Image.frombytes('RGB',(pm.width,pm.height),pm.samples)
sheet.paste(crop2(page,(62,204,261,490),747),(34,195))
txt(sheet,(34,160),'01    PLAN 38    /    A1, TL to B',23,navy,True)
txt(sheet,(825,160),'02    SECTION 57    /    rotated, with a vertical shift of -4.68 m',23,navy,True)
sheet.paste(crop2(d[56],(208,438,382,506),937),(825,195))
txt(sheet,(825,590),'03    BLENDER PROFILE    /    ray samples at the transferred cut',23,navy,True)
dr=ImageDraw.Draw(sheet)
dr.rectangle((825,627,1762,1100),fill=white)
def screen(x,z):return (913+48*x,1030-48*(z-15))
for h in range(16,24):
 x,y=screen(0,h)
 dr.line((x,y,1727,y),fill='#d9e1e6',width=2)
 txt(sheet,(x-12,y),'+'+str(h),18,grey,False,'rm')
for k in (0,4,8,12,16):
 x,y=screen(k,15)
 dr.line((x,y,x,642),fill='#e7edf1',width=1)
 txt(sheet,(x,1051),str(k)+' m',18,grey,False,'mt')
samp=[np.asarray(c,float) for c in checks[:2]]
ref=samp[0][0,:2]
def trace(c,j):return [screen(np.linalg.norm(a[:2]-ref),a[j]) for a in c]
dr.polygon(trace(samp[0],3)+trace(samp[1],3)[::-1],fill='#dff6eb')
for c in samp:
 dr.line(trace(c,3),fill=teal,width=7,joint='curve')
 dr.line(trace(c,2),fill=mag,width=3,joint='curve')
 for x,y in trace(c,2)[::6]:dr.ellipse((x-3,y-3,x+3,y+3),fill=mag)
x,y=trace(samp[1],2)[0];dr.ellipse((x-12,y-9,x+12,y+24),outline=orange,width=4)
dr.line((x+10,y+18,x+34,y+117,x+95,y+117),fill=orange,width=3)
txt(sheet,(x+37,y+130),'0.30 m',21,orange,True)
txt(sheet,(825,1126),'Mean absolute difference     /     top 0.009 m    /    soffit 0.043 m',24,navy,True)
txt(sheet,(825,1174),'The largest soffit difference is at the core. The shifted cut is a shape reference.',21,grey)
txt(sheet,(825,1211),'The mesh uses the L1 contacts. The p38 inner arc departs by up to 0.155 m.',21,grey)
txt(sheet,(825,1248),'Profiles are fitted inputs. These figures do not establish as-built accuracy.',21,grey)
sheet.save(out/'Plan-section.png')
