"""Pixel registrations of A1 studies with the native small book figures.
Run after the v1 and v2 scientific Python steps, before the v2 Blender step.
These are in-sample visual residuals. Camera landmarks include interpreted heights.
"""
import numpy as np,json,pymupdf as f
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
root=Path(__file__).resolve().parents[3]/'outputs/mbm-ref/blender'
out=root/'twist-a1-v2'
d=f.open(Path.home()/'Desktop/Buy_me.pdf')
loft=json.loads((root/'twist-a1/loft.json').read_text());V=np.array(loft['vertices']); g=V[:-2].reshape(loft['rows'],loft['cols']+1,2,3)
np.set_printoptions(suppress=True,precision=2)
from scipy.optimize import least_squares
## The spread uses a level lens with vertical shift, preserving the page verticals.
def pr(P,a):
 x,y,z=np.moveaxis(np.asarray(P),-1,0);z=z-22.95
 az,el,scale,dx,dy,persp=a
 ca,sa,ce,se=np.cos(az),np.sin(az),np.cos(el),np.sin(el)
 h=x*ca+y*sa
 return np.stack([-sa*x+ca*y,h*se-z*(ce if az<3 else 1)],axis=-1)*(scale/(1-persp*(ce*h+(z*se if az<3 else 0))))[...,None]+[dx,dy]
def anchors(g,V):
 return np.array([g[0,0,0],g[0,-1,0],g[48,0,0],g[88,0,0],g[68,-1,0],V[-2]])
P=anchors(g,V)
points={
'58':[[157,138],[149,154],[229,148],[257,148],[252,221],[359,126]],
'81':[[264,53],[265,44],[199,53],[182,54],[184,37],[98,83]],
'82-83':[[563,308],[519,325],[0,0],[0,0],[634,454],[1116,376]]}
init={'58':[2.85,.55,4.65,173,116,0],'81':[-.32,.45,3.75,249,71,0],'82-83':[2.81,.3,12,618,271,0]}
def fit(k,holdout=False):
 targets=np.array(points[k]); keep=targets[:,0]>0
 q=P.copy();q[:,2]=22.95
 if k!='82-83': q[-2:,2]=17.4,21.96
 def diff(a):
  errs=(pr(q,a)-targets)[keep]
  if holdout:return np.r_[errs[:-2].flatten(),errs[-2:,0],a[5]*800]
  return np.r_[errs.flatten(),a[5]*800]
 a=least_squares(diff,init[k]).x
 return a,pr(q,a)-targets
def wire(holdout=False):
 q=P.copy();q[-1,2]=21.96
 def diff(b):
  a=b[:6];q0=q.copy();q0[:,2]=b[6]
  return np.r_[(pr(q0,a)[[0,1,4,5]]-np.array(points['82-83'])[[0,1,4,5]]).flatten(),(pr(q,a)[[0,1,5]]-[[560,49],[512,58],[1116,105]])[:2 if holdout else 3].flatten(),a[5]*350]
 b=least_squares(diff,init['82-83']+[0.]).x
 return b[:6],b[6]
D=json.loads((root/'twist-a1-v2/loft.json').read_text())
V2=np.array(D['vertices']);g2=V2[:-2].reshape(g.shape)
cam={k:fit(k)[0] for k in ('58','81')}
cam['82-83'],plane=wire()

# Traces in the native XObject pixels. On 82-83, x=673 is the join and y starts 280 px down.
traces={
'58': [('Crown',0,0,0,[(161,140),(176,143),(192,145),(210,147),(225,148),(242,148),(258,148),(280,147),(301,144),(316,141),(330,138),(341,134)])],
'81': [('Crown',0,0,0,[(108,80),(124,72),(139,66),(155,61),(170,58),(184,55),(196,54),(211,53),(225,53),(240,53),(259,54)]),
       ('Soffit',0,1,0,[(109,85),(126,75),(142,70),(158,66),(174,63),(189,62),(201,62),(212,63),(225,67),(237,71),(250,75),(260,77)]),
       ('Wing',-1,0,68,[(102,76),(115,68),(127,61),(138,55),(150,49),(161,45),(176,39)])],
'82-83': [('Crown',0,0,0,[(573,52),(610,58),(647,64),(687,71),(725,75),(763,78),(810,82),(856,86),(897,89),(946,91),(990,92),(1040,93),(1081,95),(1109,102)]),
          ('Soffit',-1,1,68,[(644,232),(688,226),(732,218),(777,208),(825,197),(874,185),(920,174),(964,162),(1007,151),(1053,138),(1095,126)])]}
def source(i):
 p=f.Pixmap(d,i)
 return Image.frombytes('RGB',(p.width,p.height),p.samples)
sp=Image.new('RGB',(1346,600))
for i,x in enumerate((1877,1885)):sp.paste(source(x),(673*i,-280))
pages={'58':source(1232),'81':source(1808),'82-83':sp}
crops={'58':(131,95,378,192),'81':(85,28,278,104),'82-83':(477,18,1155,284)}
assert np.array_equal(g[:,[0,-1],:,:2],g2[:,[0,-1],:,:2])
assert np.array_equal(V[-2:,:2],V2[-2:,:2])
report={}
def paths(k):
 for name,j,z,i,trace in traces[k]:
  refs=np.array(trace)
  curves=[pr(np.vstack((a[i:,j,z],b[-2+z])),cam[k]) for a,b in [(g,V),(g2,V2)]]
  def difference(p):
   x,y=p[np.argsort(p[:,0])].T
   return np.abs(np.interp(refs[:,0],x,y)-refs[:,1])
  yield name,refs,curves,np.array([difference(p) for p in curves])
for k in cam:
 parts=list(paths(k))
 errors=np.concatenate([e for _,_,_,e in parts],axis=1)
 report[k]=dict(camera=cam[k].tolist(),crop=(126,92,383,247) if k=='58' else crops[k],count=errors.shape[1],mean_abs_y_px=errors.mean(1).tolist(),
   lines={name:dict(trace=refs.tolist(),mean_abs_y_px=e.mean(1).tolist(),max_abs_y_px=e.max(1).tolist()) for name,refs,_,e in parts})
 original=cam[k]
 cam[k]=wire(True)[0] if k=='82-83' else fit(k,True)[0]
 report[k]['without_wing_height_anchors_px']=np.concatenate([e for _,_,_,e in paths(k)],axis=1).mean(1).tolist()
 cam[k]=original
 print(k,errors.mean(1),[(n,e.mean(1)) for n,_,_,e in parts])
(out/'registration.json').write_text(json.dumps(report,indent=2))

navy='#112b40';teal='#008859';pink='#d04352';blue='#1f5ed3';gray='#446075'
sheet=Image.new('RGB',(1920,1680),'#edf2f5')
dr=ImageDraw.Draw(sheet)
def text(x,y,s,size,color=navy,b=False):
 font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial'+(' Bold' if b else '')+'.ttf',size)
 dr.text((x,y),s,font=font,fill=color,anchor='lt')
dr.rectangle((0,0,1920,146),fill=navy)
text(42,24,'TWIST    /    A1      +      PROJECTION STUDY                                      02     /     ONE SOLID',21,'#82e5cb',True)
text(40,67,'Where the outer wing meets the floor',48,'white',True)
text(45,178,'BOOK    /    hand-traced points',25,navy,True)
text(986,178,'TRACE',24,blue,True);text(1140,178,'V1    - - -',24,pink,True);text(1295,178,'V2    solid',24,teal,True)
text(1538,180,'Mean vertical gap in pixels',22,gray)
for row,k in enumerate(cam):
 y=227+row*444;bb=crops[k];w=900;h=round(w*(bb[3]-bb[1])/(bb[2]-bb[0]));scale=w/(bb[2]-bb[0])
 a,b=report[k]['mean_abs_y_px'];count=report[k]['count']
 title=['Atrium edge  /  upper figure','Green girder  /  upper left','Working model  /  joined spread'][row]
 text(45,y,'p. '+k+'     '+title,24,navy,True)
 text(985,y,['Crown','Crown, underside and wing','Crown and underside'][row],23,gray)
 text(1540,y,f'{count} pts     {a:.2f}    to    {b:.2f} px',23,navy,True)
 for col,x in enumerate((45,980)):
  im=pages[k].crop(bb).resize((w,h),Image.Resampling.LANCZOS)
  if col:im=Image.blend(im,Image.new('RGB',im.size,'white'),.82)
  pen=ImageDraw.Draw(im)
  for name,refs,curves,e in paths(k):
   def coords(p):return [tuple(q) for q in ((p-bb[:2])*scale)]
   rp=coords(refs)
   pen.line(rp,fill='white',width=6,joint='curve');pen.line(rp,fill=blue,width=3,joint='curve')
   for u,v in rp:pen.ellipse((u-5,v-5,u+5,v+5),fill=blue,outline='white',width=2)
   if col:
    for no,p in enumerate(curves):
     if not no:
      ab=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]*scale
      for t in np.arange(0,ab[-1],21):
       pen.line(coords(np.column_stack([np.interp([t,t+12],ab,r) for r in p.T])),fill=pink,width=4)
     else:pen.line(coords(p),fill=teal,width=4,joint='curve')
  sheet.paste(im,(x,y+41))
text(43,1569,'Same camera for both meshes in each row. The joined spread uses a shifted lens and the lower plan projection.',23,navy,True)
text(43,1611,'Manual registration uses inferred wing heights. Gaps describe the selected lines in native image pixels, not dimensional accuracy.',22,gray)
sheet.save(out/'Comparison.png')
