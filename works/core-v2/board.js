(()=>{
const root=document.getElementById('oneWall').attachShadow({mode:'open'})
root.append(document.getElementById('boardMarkup').content.cloneNode(true))
const $=q=>root.querySelector(q),stage=$('#stage')
let s='',g='#333333',k='#363533',m='#888888',l='#ccd9d2',a='#c2d2d9',b='#e2d4c3',o='#aa633b',w='white'
function path(p,f='none',c=k,t=1,d='',op=1,close=false){s+='<path d="M'+p.map(x=>x.join(',')).join(' L')+(close?' Z':'')+'" fill="'+f+'" stroke="'+c+'" stroke-width="'+t+'" stroke-dasharray="'+(d||'none')+'" opacity="'+op+'"/>'}
const poly=(p,f,c,t,op)=>path(p,f,c,t,'',op,true),line=(x,y,X,Y,c=l,t=1,d)=>path([[x,y],[X,Y]],'none',c,t,d),rect=(x,y,u,v,f,c='none',t)=>poly([[x,y],[x+u,y],[x+u,y+v],[x,y+v]],f,c,t)
function dot(x,y,r,f,c='none',t=1){s+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+f+'" stroke="'+c+'" stroke-width="'+t+'"/>'}
function txt(x,y,v,z=16,c=k,bold=400,anchor='start'){s+='<text x="'+x+'" y="'+y+'" font-family="Helvetica Neue, Arial, sans-serif" font-weight="'+bold+'" font-size="'+z+'" fill="'+c+'" text-anchor="'+anchor+'">'+v+'</text>'}
const group=(x,y,r=1)=>s+='<g transform="translate('+x+' '+y+') scale('+r+')">',end=()=>s+='</g>'
// Drawing units are schematic. The two ends of the wall stay on the short facades.
// Major turns traced from the published plans, as in study.mjs.
// The two flights use the opening extents from that interpretation.
// Step count and overhead clearance are illustrative, not surveyed.
const metre=18.45/200,endRatio=5.22/9.18,baseWidth=4.59/metre
const trace=(x0,y0,pts)=>pts.map(([x,y])=>[(x-x0)*200/504,(y-y0)*2*baseWidth/235])
const baseline=[
 trace(172,190,[[172,190],[353,190],[490,190],[558,172],[676,190]]),
 trace(166,189,[[166,182],[289,216],[270,158],[363,189],[490,189],[634,189],[670,189]]),
 trace(168,192,[[168,192],[226,174],[306,214],[355,164],[417,164],[464,192],[632,192],[672,192]])
]
// The manual V1 slab depth is a study assumption. The plate spans 18.45 m.
const slabDepth=.30*200/18.45, wallHeight=32-slabDepth, halfWall=1.65
const stairSteps=18,clearance=22
// The upper slab is the landing after the last rise.
const treads=stairSteps-1,riseHeight=32/stairSteps,pitchRise=32-riseHeight
// Open steel treads with a central stringer, in the model's 1:metre units.
const treadDepth=.045/metre,runnerDepth=.085/metre
const flightDrop=run=>runnerDepth*Math.hypot(run,pitchRise)/run+treadDepth
function referencePlate(){
 const e=endRatio*baseWidth
 return [[0,-e],[80,-baseWidth],[120,-baseWidth],[200,-e],[200,e],[120,baseWidth],[80,baseWidth],[0,e]]
}
function fresh(){
 return {level:1,plate:referencePlate(),width:baseWidth,floors:baseline.map((wall,i)=>{
 const [foot,head]=i===1?[12.2,16.75]:[7.2,11.3]
 return {wall:structuredClone(wall),stairs:[-1,1].map(d=>({
  from:[foot*200/18.45,d*.85/metre],to:[head*200/18.45,d*.85/metre],width:1/metre
 })),shafts:[[89.5,-19.5],[113.5,19.5]],eyes:[[67,-27],[67,27]]}
 })}
}
let pitch=.55,spin=null
let state=fresh(),mode='Wall',flat=false,explode=false,viewer=null,concrete=true,angle=-Math.PI/4,side=1,joint=1,drag=null,queued=false
const history=[],modes=['Wall','Slab','Stair','Services','View'],names=['Lower','Ground','Upper','Roof level']
const clamp=(v,u,h)=>Math.min(h,Math.max(u,v)),sub=([x,y],[u,v])=>[x-u,y-v],add=([x,y],[u,v])=>[x+u,y+v],mul=([x,y],v)=>[x*v,y*v],len=p=>Math.hypot(...p),cross=([x,y],[u,v])=>x*v-y*u
const mix=(p,q,t)=>add(p,mul(sub(q,p),t))
function dist(p,u,v){
 const d=sub(v,u),a=sub(p,u)
 return len(sub(p,mix(u,v,clamp((a[0]*d[0]+a[1]*d[1])/(len(d)**2||1),0,1))))
}
function edges(p){return p.slice(1).map((v,i)=>[p[i],v])}
function loop(p){return edges([...p,p[0]])}
function hit(p,q,u,v){
 const r=sub(q,p),d=sub(v,u),h=cross(r,d)
 if(Math.abs(h)<1e-7)return Infinity
 const t=cross(sub(u,p),d)/h,f=cross(sub(u,p),r)/h
 return t>=0&&t<=1&&f>=0&&f<=1?t:Infinity
}
function inside(p,bounds){
 let value=false
 for(let [[x,y],[u,v]] of bounds)if((y>p[1])!=(v>p[1])&&p[0]<x+(u-x)*(p[1]-y)/(v-y))value=!value
 return value
}
function clash(box,wall){
 const bounds=loop(box)
 return wall.some(p=>inside(p,bounds))||edges(wall).some(([u,v])=>bounds.some(([x,y])=>hit(u,v,x,y)<Infinity))
}
// Both faces of the wall meet on the bisector. Extruding the entire
// perimeter once avoids the internal end caps of independent wall panels.
function wallOutline(p){
 const normals=edges(p).map(([u,v])=>{
  const d=sub(v,u)
  return mul([-d[1],d[0]],1/len(d))
 })
 const offsets=p.map((q,i)=>{
  const a=normals[Math.max(0,i-1)],b=normals[Math.min(i,normals.length-1)]
  if(i===0||i===p.length-1)return [0,halfWall/a[1]]
  const sum=add(a,b)
  return mul(sum,2*halfWall/(len(sum)**2||1e-16))
 })
 const left=p.map((q,i)=>add(q,offsets[i])),right=p.map((q,i)=>sub(q,offsets[i]))
 return left.concat(right.reverse())
}
function valid(p){
 const e=edges(p)
 if(e.some(([u,v],i)=>len(sub(u,v))<4||e.slice(i+2).some(([x,y])=>hit(u,v,x,y)<Infinity)))return false
 const outline=wallOutline(p),sides=loop(outline)
 if(outline.some(([x,y])=>!Number.isFinite(x+y)||outside(x,y)))return false
 for(let i=0;i<e.length;i++){
  const [u,v]=e[i],d=sub(v,u)
  for(const j of [i,outline.length-2-i]){
   const [a,b]=sides[j],step=mul(sub(b,a),i===j?1:-1)
   if(step[0]*d[0]+step[1]*d[1]<.001)return false
  }
 }
 return !sides.some(([u,v],i)=>sides.some(([x,y],j)=>j>i+1&&!(i===0&&j===sides.length-1)&&hit(u,v,x,y)<Infinity))
}
function moveFlight(r,key,delta){
 if(key==='move')return {...r,from:add(r.from,delta),to:add(r.to,delta)}
 const pivot=r[key==='from'?'to':'from'],target=sub(add(r[key],delta),pivot)
 if(len(target)<.001)return r
 const run=len(sub(r.from,r.to))
 return {...r,[key]:add(pivot,mul(target,run/len(target)))}
}
// First tread whose walking surface leaves less than the study headroom.
const openingStart=Math.max(0,Math.min(treads-1,Math.floor((wallHeight-clearance)*stairSteps/32)))/treads
function slabOpening(r){
 return stairBox({...r,from:mix(r.from,r.to,openingStart)})
}
// Leave the arrival edge open and omit sides already enclosed by a wall.
function guardProfile(r,i){
 const [a,b,c,d]=slabOpening(r),wall=edges(W[i+1])
 const exposed=(u,v)=>[u,mix(u,v,.5),v].some(p=>
  wall.every(([x,y])=>dist(p,x,y)>halfWall+.22/metre))
 const left=exposed(a,b),right=exposed(d,c),back=exposed(a,d)
 const offset=(u,v)=>mul(sub(v,u),.06/metre/len(sub(v,u)))
 const n=offset(a,d),t=offset(a,b)
 const l=sub(a,n),h=add(d,n)
 if(!back)return [...(left?[[a,b,sub(b,n),l]]:[]),...(right?[[d,c,add(c,n),h]]:[])]
 // One continuous L or U with square returns on the solid side of the opening.
 return [[...(left?[sub(b,n),b]:[]),a,d,...(right?[c,add(c,n)]:[]),
  sub(right?h:d,t),sub(left?l:a,t)]]
}
function openingHandles(r,j){
 const [a,b,c,d]=slabOpening(r)
 // Put the translation grip on the outer long edge, away from the other flight.
 const left=mix(a,b,.5),right=mix(d,c,.5)
 const outer=(j?1:-1)*(left[1]-right[1])>=0?left:right
 return {from:mix(a,d,.5),move:outer,to:mix(b,c,.5)}
}
function clearanceDrawing(r,h){
 const [p0,,,p3]=stairBox(r),{profile,axis}=stairSpace(r)
 const ends=[p0,p3].map(p=>profile.map(([x,y])=>ax(...add(p,mul(axis,x)),h+y)))
 for(const q of ends)poly(q,'#75b4c6','#3e849a',.4,.24)
 for(let j=0;j<8;j++)line(...ends[0][j],...ends[1][j],'#3e849a',.28)
}
function stairBox({from:p,to:q,width}){
 const d=sub(q,p),n=mul([-d[1],d[0]],width/(2*len(d)))
 return [sub(p,n),sub(q,n),add(q,n),add(p,n)]
}
// Landing areas sit on the floor, outside the slab cutout. Aligned flights
// on consecutive levels share the intervening floor strip.
// The reference flights share 0.9 m of floor. Never shrink a landing in
// response to dragging another flight into it.
const sharedDepth=.9*200/18.45
function landingDepth(i,r,end){
 const shared=end?i<W.length-2:i>0
 return shared?Math.min(r.width,sharedDepth):r.width
}
function landing(i,r,end){
 const direction=mul(sub(r.to,r.from),landingDepth(i,r,end)/len(sub(r.to,r.from)))
 return stairBox(end?{...r,from:r.to,to:add(r.to,direction)}:{...r,to:r.from,from:sub(r.from,direction)})
}
// Separating axes of two rotated rectangles. Touching edges are allowed.
function overlaps(a,b){
 for(const box of [a,b])for(const index of [1,3]){
  const d=sub(box[index],box[0]),n=mul(d,1/len(d))
  const project=p=>p[0]*n[0]+p[1]*n[1],u=a.map(project),v=b.map(project)
  if(Math.min(...u)>=Math.max(...v)-1e-6||Math.min(...v)>=Math.max(...u)-1e-6)return false
 }
 return true
}
function sharedFloorClear(i,lower,upper){
 const down=stairBox(lower),up=stairBox(upper)
 if(overlaps(down,landing(i+1,upper,false))||overlaps(up,landing(i,lower,true)))return false
 // A flight above another can be fine. Check actual vertical separation
 // over the overlap polygon against the inclined upper soffit.
 if(!overlaps(down,up))return true
 const points=down.filter(q=>inside(q,loop(up))).concat(up.filter(q=>inside(q,loop(down))))
 for(const [a,b] of loop(down))for(const [c,d] of loop(up)){
  const t=hit(a,b,c,d)
  if(Number.isFinite(t))points.push(mix(a,b,t))
 }
 function rise(r,p){
  const d=sub(r.to,r.from),q=sub(p,r.from)
  return 32*(q[0]*d[0]+q[1]*d[1])/(len(d)**2)
 }
 const run=len(sub(upper.to,upper.from)),soffit=flightDrop(run)
 return points.every(p=>32+(rise(upper,p)-rise(lower,p))*pitchRise/32-soffit-riseHeight>=clearance-1e-6)
}
function routeClear(i,j,r){
 const peers=state.floors[i].stairs
 const other=peers[1-j]
 if(overlaps(stairBox(r),stairBox(other)))return false
 for(const end of [false,true]){
  const a=landing(i,r,end),b=landing(i,other,end)
  if(overlaps(a,b)||overlaps(a,stairBox(other))||overlaps(b,stairBox(r)))return false
 }
 if(i>0&&state.floors[i-1].stairs.some(q=>!sharedFloorClear(i-1,q,r)))return false
 if(i<W.length-2&&state.floors[i+1].stairs.some(q=>!sharedFloorClear(i,r,q)))return false
 return true
}
function stairSpace(r,i=state.floors.findIndex(f=>f.stairs.includes(r))){
 const run=len(sub(r.to,r.from)),axis=mul(sub(r.to,r.from),1/run)
 const start=landingDepth(i,r,false),finish=landingDepth(i,r,true)
 const base=[[-start,0],[0,0],[run,32],[run+finish,32]]
 const profile=base.concat(base.slice().reverse().map(([x,y])=>[x,y+clearance]))
 const footprint=stairBox({...r,from:sub(r.from,mul(axis,start)),to:add(r.to,mul(axis,finish))})
 return {base,profile,footprint,axis}
}
function drawStairPlan(r,selected){
 const {footprint}=stairSpace(r)
 const c=conflicts(footprint)?o:g
 poly(footprint,selected?'#d6e8ee':w,c,1.2)
 poly(stairBox(r),selected?b:w,c,1)
 poly(slabOpening(r),'none','#22799a',1.4)
}
// Each point is the actual centre of a 5-unit service shaft.
const shaftBox=([x,y])=>[[x-2.5,y-2.5],[x+2.5,y-2.5],[x+2.5,y+2.5],[x-2.5,y+2.5]]
let P,W,F,L,level,H,halves,small=false
function sync(){
 level=state.level;L=state.floors[level];W=state.floors.map(f=>f.wall);F=L.wall;H=state.width
 P=state.plate
 halves=split(F);joint=clamp(joint,0,F.length-1)
}
function split(q){return [q.concat(P.slice(0,4).reverse()),q.concat(P.slice(4))]}
function boundary(x,positive,plate=P){
 const a=positive?[7,6,5,4]:[0,1,2,3]
 const j=x<plate[a[1]][0]?0:x<plate[a[2]][0]?1:2
 const u=plate[a[j]],v=plate[a[j+1]]
 return u[1]+(v[1]-u[1])*clamp((x-u[0])/(v[0]-u[0]),0,1)
}
function bound(x){return Math.min(-boundary(x,false),boundary(x,true))}
function outside(x,y,margin=0){
 return x<margin||x>200-margin||y<boundary(x,false)+margin-1e-6||y>boundary(x,true)-margin+1e-6
}
// A comparison with the starting study, not a code span limit.
function sampledReach(plate,wall){
 const spans=edges(wall)
 let max=0
 for(const [a,b] of loop(plate))for(let i=0;i<12;i++){
  const p=mix(a,b,i/12)
  let best=Infinity
  for(const [u,v] of spans){
   const x=v[0]-u[0],y=v[1]-u[1],dx=p[0]-u[0],dy=p[1]-u[1]
   const t=clamp((dx*x+dy*y)/(x*x+y*y||1),0,1)
   best=Math.min(best,(dx-t*x)**2+(dy-t*y)**2)
  }
  max=Math.max(max,best)
 }
 return Math.sqrt(max)
}
const referenceReach=baseline.map(wall=>sampledReach(referencePlate(),wall))
function plateLimits(){
 return W.map((wall,i)=>Math.max(referenceReach[i]*1.1,sampledReach(P,wall)))
}
function checkPlate(q,limits){
 for(const [i,j] of [[1,2],[6,5]]){
  if(q[i][0]<12||q[j][0]>188||q[j][0]-q[i][0]<12)return 'Keep corners in order'
 }
 const sides=loop(q)
 for(const [i,[a,b]] of sides.entries()){
  if(cross(sub(b,a),sub(q[(i+2)%8],b))<1)return 'Keep a convex perimeter'
 }
 for(const [i,fl] of state.floors.entries()){
  const name='L'+(i+1)+' · '
  if(wallOutline(fl.wall).some(([x,y])=>y<boundary(x,false,q)-1e-6||y>boundary(x,true,q)+1e-6))return name+'wall outside slab'
  const footprints=fl.shafts.map(shaftBox)
  if(i<W.length-1)for(const r of fl.stairs)footprints.push(stairSpace(r,i).footprint)
  for(const poly of footprints)for(const pt of poly)for(const [a,b] of sides){
   const d=sub(b,a)
   if(cross(d,sub(pt,a))<.5*len(d))return name+'keep stairs, landings and shafts inside'
  }
  if(sampledReach(q,fl.wall)>limits[i]+1e-6)return name+'wall reach limit · study only'
 }
 return ''
}
function editPlate(i,delta,start){
 if(![1,2,5,6].includes(i))return
 const origin=P[i],goal=add(start.plate[i],delta)
 const limits=drag?(drag.reachLimits??=plateLimits()):plateLimits()
 function attempt(t){
  const trial=P.slice()
  trial[i]=mix(origin,goal,t)
  return [trial,checkPlate(trial,limits)]
 }
 let [next,reason]=attempt(1)
 if(reason){
  let lo=0,hi=1
  next=P
  for(let j=0;j<12;j++){
   const t=(lo+hi)/2,[q,blocked]=attempt(t)
   if(blocked)hi=t
   else{lo=t;next=q}
  }
 }
 state.plate=next;sync()
 clearTimeout(resolveEdit.timer)
 $('#notice').textContent=reason
 if(reason)resolveEdit.timer=setTimeout(()=>$('#notice').textContent='',1800)
}
function ax(x,y,z=0){
 if(small)return [x+y,-.34*x+.34*y-z]
 if(flat)return [x,y]
 const c=Math.cos(angle),t=Math.sin(angle),u=x-100
 return [100+c*u-t*y,Math.sin(pitch)*(t*u+c*y)-z*Math.cos(pitch)]
}
const proj=(p,z)=>p.map(([x,y])=>ax(x,y,z))
function face(p,z,h,colors,c=k,t=.32,opacity=1){
for(let i=1;i<p.length;i++){let q=p.slice(i-1,i+1);poly([...proj(q,z),...proj(q,z+h).reverse()],colors[(q[1][1]-q[0][1])/(q[1][0]-q[0][0])>.15?1:0],c,t,opacity)}}
function wall(p,z,h,active=false){
face(p,z,h,active?['#aba9a3','#827f79']:['#c4c2bd','#95928d'],k,.35)
path(proj(p,z+h),'none',active?g:k,1.65)
}
function nearestSupport(p){
 let best=Infinity,q
 for(const [a,b] of edges(F)){
  const d=sub(b,a),v=sub(p,a),t=clamp((v[0]*d[0]+v[1]*d[1])/len(d)**2,0,1)
  const h=mix(a,b,t),r=len(sub(h,p))
  if(r<best){best=r;q=h}
 }
 return {p,q,r:best}
}
function longestReach(){
 let best={r:-1}
 for(const [a,b] of loop(P))for(let i=0;i<36;i++){
  const result=nearestSupport(mix(a,b,i/36))
  if(result.r>best.r)best=result
 }
 return best
}
// Partition the outline into convex mitered panels before intersecting. Both
// wall footprints may be concave, so clipping them as convex is incorrect.
function overlapAreas(p,q){
 if(!p||!q)return []
 const triangles=line=>{
  const v=wallOutline(line)
  return edges(line).map((_,i)=>[v[i],v[i+1],v[v.length-2-i],v[v.length-1-i]])
 }
 const out=[],upper=triangles(q)
 for(const a of triangles(p))for(const b of upper){
  let clipped=a
  const sign=Math.sign(cross(sub(b[1],b[0]),sub(b[2],b[0])))
  for(const [u,v] of loop(b)){
   const d=sub(v,u),next=[]
   if(!clipped.length)break
   for(const [x,y] of loop(clipped)){
    const a=sign*cross(d,sub(x,u)),b=sign*cross(d,sub(y,u))
    if(a>=0)next.push(x)
    if((a>=0)!==(b>=0))next.push(mix(x,y,a/(a-b)))
   }
   clipped=next
  }
  if(clipped.length>2&&Math.abs(loop(clipped).reduce((n,[x,y])=>n+cross(x,y),0))>.001)out.push(clipped)
 }
 return out
}
// The quick plan check assumes rigid in-plane floors and in-plane wall action.
// The shell analysis is independent of this idealisation.
function restraint(p){
 const lines=edges(p).map(([a,b])=>{
  const d=mul(sub(b,a),1/len(sub(b,a)))
  return {a,d}
 })
 const points=[]
 let maxSin=0,pivot=null
 for(const [i,u] of lines.entries())for(const v of lines.slice(i+1)){
  const det=cross(u.d,v.d)
  if(Math.abs(det)<1e-8)continue
  const q=add(u.a,mul(u.d,cross(sub(v.a,u.a),v.d)/det))
  if(Math.abs(det)>maxSin){pivot=q;maxSin=Math.abs(det)}
  if(!points.some(x=>len(sub(x,q))<.01))points.push(q)
 }
 const parallel=!pivot
 const collinear=parallel&&lines.every(({a})=>Math.abs(cross(sub(a,lines[0].a),lines[0].d))<1e-5)
 const concurrent=!parallel&&lines.every(({a,d})=>Math.abs(cross(sub(pivot,a),d))<1e-5)
 const chord=sub(p.at(-1),p[0]),ds=p.map(q=>cross(chord,sub(q,p[0]))/len(chord))
 const depth=Math.max(...ds)-Math.min(...ds)
 return {points,lines,parallel,collinear,concurrent,pivot,depth}
}
// Projection of a unit rigid-floor motion on each wall axis. This
// describes geometry only. The force in a wall depends on stiffness.
function axisProjection(a,b,lc){
 const d=mul(sub(b,a),1/len(sub(b,a)))
 if(lc==='T')return Math.abs(cross(sub(a,[100,0]),d))/100
 return Math.abs(d[lc==='X'?0:1])
}
function showAxes(){
 for(const [a,b] of edges(F)){
  const d=axisProjection(a,b,loadCase)
  path([a,b],'none','#272726',.5+2.5*d,'',.14+.86*d)
 }
}
function restraintPlan(){
 const {points,lines,parallel,concurrent,pivot}=restraint(F)
 for(const {a,d} of lines){
  const q=add(a,mul(d,-500)),r=add(a,mul(d,500))
  const ts=loop([[-17,-64],[217,-64],[217,64],[-17,64]]).map(e=>hit(q,r,...e)).filter(Number.isFinite)
  if(ts.length>1)path([mix(q,r,Math.min(...ts)),mix(q,r,Math.max(...ts))],'none','#657e8f',.65,'3 2')
 }
 for(const q of points)if(q[0]>-18&&q[0]<218&&Math.abs(q[1])<64)dot(...q,3.8,'none',concurrent?o:'#3984b3',.9)
 if(parallel){
  const {d}=lines[0],n=[-d[1],d[0]],c=mix(F[0],F.at(-1),.5)
  path([sub(c,mul(n,28)),add(c,mul(n,28))],'none',o,1.5,'4 2')
 }
 if(concurrent&&len(sub(pivot,[100,0]))<70)dot(...pivot,9,'none',o,1)
 line(-12,45,3,45,k,.8);line(-12,45,-12,60,k,.8)
 txt(5,47,'X',5);txt(-14,66,'Y',5)
}
let loadCase='Z',analysisKey='',analysisPhase='plan',results={},pendingSolver=null,solveTimer=null
function studyModel(){
 const xy=([x,y])=>[(x-100)*metre,y*metre]
 return {H:32*metre,t:slabDepth*metre,w:2*halfWall*metre,P:0,phi:0,
  floors:W.map((wall,i)=>({outline:P.map(xy),wall:wall.map(xy),holes:i<W.length-1?state.floors[i].stairs.map(r=>slabOpening(r).map(xy)):[]}))}
}
function requestResponse(){
 if(typeof window==='undefined'||!window.oneWallWorkerURL||typeof Worker==='undefined')return
 const model=studyModel(),key=JSON.stringify(model)
 if(key!==analysisKey){
  analysisKey=key;results={};analysisPhase='plan'
  pendingSolver?.terminate();pendingSolver=null
  clearTimeout(solveTimer);solveTimer=null
 }
 if(drag||pendingSolver||solveTimer)return
 const next=[loadCase,'service'].find(c=>!(c in results))
 if(!next)return
 analysisPhase='waiting'
 solveTimer=setTimeout(()=>{
  solveTimer=null
  if(drag||analysisKey!==key)return
  let worker
  const finish=value=>{
   if(analysisKey!==key||pendingSolver!==worker)return
   worker?.terminate();pendingSolver=null
   results[next]=value?.error?null:value
   analysisPhase='ready'
   // Only the two structural layers draw solver results in the main scene.
   if(viewer&&active!==0&&active!==1)diagrams(true)
   else schedule()
  }
  try{
   worker=new Worker(window.oneWallWorkerURL);pendingSolver=worker
   worker.onmessage=e=>finish(e.data)
   worker.onerror=()=>finish(null)
   worker.postMessage({model,h:1.55,lc:next,board:true})
  }catch{pendingSolver=worker;finish(null)}
 },180)
}
function floorShift(j,p){
 const r=results[loadCase]?.floors?.[j]
 if(!r)return [0,0]
 return [(r.dx+r.theta*(p[1]*metre-r.centre[2]))/metre,
         (r.dz-r.theta*((p[0]-100)*metre-r.centre[0]))/metre]
}
function storyResponse(){
 if(!results[loadCase]?.floors)return null
 const drifts=W.map((_,i)=>Math.max(...P.map(p=>len(sub(floorShift(i,p),floorShift(i-1,p))))))
 const peak=Math.max(...W.flatMap((_,i)=>P.map(p=>len(floorShift(i,p)))))
 if(!Number.isFinite(peak)||peak<1e-10)return null
 return {scale:Math.min(loadCase==='T'?1500:60,14/peak),worst:drifts.indexOf(Math.max(...drifts))}
}
function planIssue(){
 const all=W.map(restraint),order=[level,...W.map((_,i)=>i).filter(i=>i!==level)]
 for(const i of order){
  if(all[i].collinear)return 'L'+(i+1)+' · One axis · free transverse slide and rotation in plan'
  if(all[i].parallel)return 'L'+(i+1)+' · Parallel axes — transverse restraint absent in plan model'
  if(all[i].concurrent)return 'L'+(i+1)+' · Concurrent axes — rotation free in plan model'
 }
 return ''
}
function lateralDrawing(){
 const result=storyResponse(),bad=planIssue(),top=W.length*32
 const warped=(p,j)=>add(p,mul(floorShift(j,p),result?.scale||0))
 const q=(p,j)=>ax(...warped(p,j),(j+1)*32)
 fitPrint([...proj(P,0),...proj(P,top),...P.map(p=>q(p,W.length-1))])
 W.forEach((wall,n)=>{
  const accent=bad?bad.startsWith('L'+(n+1)+' '):result?.worst===n
  for(const [u,v] of edges(wall))poly([q(u,n-1),q(v,n-1),q(v,n),q(u,n)],accent?(bad?restraintColour:peakColour):'#e2b866',k,.83,1)
  const pts=P.map(p=>q(p,n))
  poly(pts,'#ffe7aa',accent?o:k,1,.93)
  if(result)path(proj([...P,P[0]],(n+1)*32),'none','#707070',.8,'3 2')
 })
 end()
}
const factor=n=>n>=10?String(Math.round(n)):n.toPrecision(2)
function gravityPeak(){
 let peak=0
 for(const floor of results.service.surfaces)for(const p of floor)peak=Math.max(peak,Math.abs(p[2]))
 return peak||1
}
function gravityScale(){return Math.min(60,17*metre/gravityPeak())}
function gravityDrawing(){
 const step=studyStep,amp=results.service?gravityPeak():1,scale=results.service?gravityScale()/metre:0
 fitPrint([...proj(P,-wallHeight-15),...proj(P,(W.length-1)*step)])
 W.forEach((wall,n)=>{
  const h=n*step,pts=results.service?.surfaces[n]
  face(wall,h-wallHeight,wallHeight,['#f3cc7d','#d7a551'],g,.65,.72)
  if(!pts){slabPrint(n+1===W.length?0:n+1,h,.52);path(proj(wall,h),'none',k,1.5);return}
  const nodes=pts.map(([x,y,d])=>ax(x/metre+100,y/metre,h+d*scale))
  let peak=0
  for(let j=0;j<nodes.length;j+=3){
   let t=0
   for(let u=j;u<j+3;u++){
    t+=Math.abs(pts[u][2])/(3*amp)
    if(Math.abs(pts[u][2])>Math.abs(pts[peak][2]))peak=u
   }
   const color='hsl('+(42-27*t)+',82%,'+(79-32*t)+'%)'
   poly(nodes.slice(j,j+3),color,color,.6)
  }
  path(proj([...P,P[0]],h),'none',k,.86,'4 3')
  dot(...nodes[peak],2.6,o)
 })
 end()
}
const tileData=[],alerts=[]
const shortTitles=['Stability','Cantilever','Vertical Shafts','Two Houses','Spatial Continuity','Field of View']
const studyStep=48
function caption(i,msg,warning=false){
 const tile=tiles[i].parentElement
 const note=tile.querySelector?.('small')
 if(note)note.textContent=warning?msg:''
 tile.setAttribute('aria-label',views[i][0]+' · '+msg)
 alerts[i]=msg
}
// Compare the study subject with its pre-drag state, ignoring shared outlines,
// camera position and changes in solver readiness.
function impactKeys(){
 const flights=state.floors.slice(0,-1).map(f=>f.stairs)
 const shafts=state.floors.map(f=>f.shafts)
 return [W,[W,flights],[W,flights,shafts,stairProblem],W,
  sight.map(v=>v&&[v.eye,v.floorArea,v.far]),sight.map(v=>v&&[v.eye,v.degrees])
 ].map(value=>JSON.stringify(value))
}
function showImpact(){
 const current=drag?.changed&&drag.before?impactKeys():null
 tiles.forEach((tile,i)=>{
  const changed=!!current&&current[i]!==drag.before[i]
  if(tile.changed!==changed){
   tile.changed=changed
   tile.parentElement.setAttribute('data-changed',String(changed))
  }
 })
}
const peakColour='#cd620d',restraintColour='#bc1842'
function wallStatus(){
 const issue=planIssue(),response=storyResponse()
 if(issue)return 'Red · '+issue
 if(response)return caseName()+' · orange = peak drift at L'+(response.worst+1)+' · ×'+factor(response.scale)
 if(results[loadCase]===null)return 'Solver unavailable · showing geometry'
 return 'Plan · three independent restraints'+(analysisPhase==='waiting'?' · computing…':'')
}
const caseName=()=>loadCase==='T'?'Torsion':loadCase==='Z'?'Y':'X'
function shaftDrawing(){
 const step=48
 fitPrint([...proj(P,0),...proj(P,(W.length-1)*step),...state.floors.at(-1).shafts.flatMap(p=>proj(shaftBox(p),W.length*step))],198)
 state.floors.forEach((fl,i)=>{
  const h=i*step
  poly(proj(P,h),'#ffe4a1',i===level?'#777a77':'#b7bab6',i===level?1.5:.96,.48)
  path(proj(fl.wall,h),'none','#302e2a',2)
  if(i<W.length-1)fl.stairs.forEach(r=>clearanceDrawing(r,h))
  if(i)for(const r of state.floors[i-1].stairs)poly(proj(slabOpening(r),h),'none','#211e1c',1.4)
 })
 poly(proj(P,W.length*step),'#ffe5ad','#b99a62',.9,.25)
 state.floors.forEach((fl,i)=>{
  const h=i*step
  fl.shafts.forEach((p,j)=>{
   const q=shaftBox(p),bad=shaftIssue(i,j),c=bad?'#c75625':'#3999d9'
   face([...q,q[0]],h,step,[c,c],c,.65)
   poly(proj(q,h+step),'#90d1fa',c,1)
   if(shaftOffset(i,j)){
    const prev=state.floors[i-1].shafts[j]
    line(...ax(...prev,h),...ax(...p,h),c,2,'3 2')
   }
   if(bad||i===level)dot(...ax(...p,h+step/2),bad?5:3.6,c,w,1.4)
  })
 })
 end()
}
function serviceClash(i,p){
 const q=shaftBox(p)
 const fl=state.floors[i],outline=wallOutline(fl.wall)
 const j=fl.shafts.findIndex(q=>q[0]===p[0]&&q[1]===p[1])
 if(j>=0&&!inside(p,loop(split(fl.wall)[j])))return true
 return clash(q,[...outline,outline[0]])||inside(p,loop(outline))||
  overlaps(shaftBox(fl.shafts[0]),shaftBox(fl.shafts[1]))||q.some(([x,y])=>outside(x,y))||
  (i>0&&state.floors[i-1].stairs.some(r=>overlaps(q,slabOpening(r))||overlaps(q,landing(i-1,r,true))))||
  (i<W.length-1&&state.floors[i].stairs.some(r=>overlaps(q,stairSpace(r).footprint)))
}
const homeColors=['#272726','#bf301b']
// Two faces of the same wall. Areas end at the finished faces and include
// stairs and fittings. The cut is parallel to the short sides of the house.
const homeTints=['#ffdf47','#fff9e1'],eyeHeight=1.55/metre
const area2D=p=>Math.abs(loop(p).reduce((a,[u,v])=>a+cross(u,v),0))/2
function homes(wall){
 const outline=wallOutline(wall),n=wall.length
 return [outline.slice(n).reverse().concat(P.slice(0,4).reverse()),outline.slice(0,n).concat(P.slice(4))]
}
function cutAt(wall,index){
 const x=clamp(wall[index][0],.001,199.999)
 const cuts=loop(wallOutline(wall)).flatMap(([a,b])=>{
  if((a[0]>x)===(b[0]>x))return []
  return [mix(a,b,(x-a[0])/(b[0]-a[0]))[1]]
 })
 return [[boundary(x,false),Math.min(...cuts)],[boundary(x,true),Math.max(...cuts)]].map(([a,b])=>[[x,a],[x,b]])
}
function foldInfo(){
 const p=F[joint],turn=joint&&joint<F.length-1?cross(sub(p,F[joint-1]),sub(F[joint+1],p)):0
 const cut=cutAt(F,joint)
 return homes(F).map((q,j)=>{
  const before=drag?.start.floors[level].wall
  const diff=before?(area2D(q)-area2D(homes(before)[j]))*metre**2:0
  const bend=Math.abs(turn)<.001?'':(turn<0)===(j===0)?'Concave':'Convex'
  return {bend,cut:cut[j],width:len(sub(...cut[j]))*metre,delta:Math.abs(diff)<.05?'':(diff>0?'+':'')+diff.toFixed(1)+' m²'}
 })
}
function houseDrawing(){
 const step=138/W.length,scale=Math.min(.73,(step-5)/(2*H))
 W.forEach((wall,n)=>{
  const y=step*((W.length-1)/2-n)
  txt(-26,y+4,'L'+(n+1),12,n===level?k:m,500)
  group((146-200*scale)/2,y,scale)
  s+='<g transform="matrix(1 -.065 .28 .72 0 6)">'
  poly(P.map(([x,y])=>[x,y+6]),'#e4ac52','#b3894f',.9)
  homes(wall).forEach((q,j)=>poly(q,homeTints[j],homeColors[j],.9))
  poly(wallOutline(wall),'#b7802e','#79551f',.6)
  poly(wallOutline(wall).map(([x,y])=>[x,y-5]),'#ffe3a2','#916629',.8)
  if(n===level){
   for(const [a,b] of cutAt(F,joint))line(...a,...b,k,1.35,'3 2')
   dot(...F[joint],3.8,'#216bc2',w,1.1)
  }
  end();end()
  homes(wall).forEach((q,j)=>txt(153,y+(j?12:-3),(j?'B ':'A ')+(area2D(q)*metre**2).toFixed(1)+' m²',Math.min(13.5,.38*step),homeColors[j],500))
 })
}
// Model horizontal visibility at eye height. Each interval between vertex
// directions sees one nearest segment. Split at intersections too, so moving
// a shaft through a wall cannot hide a change in the visible boundary.
// Split a convex cell at successive edges of a CCW stair opening.
// Keep the outside fragments and discard only the common inside.
function minusOpening(cell,planes){
 // Most sight triangles never touch this opening.
 for(const side of planes)if(cell.every(p=>side(p)<=0))return [cell]
 const out=[]
 for(const side of planes){
  const keep=[],rest=[]
  for(let i=0;i<cell.length;i++){
   const p=cell[i],q=cell[(i+1)%cell.length]
   const u=side(p),v=side(q)
   ;(u>=0?rest:keep).push(p)
   if((u>=0)!==(v>=0)){
    const x=mix(p,q,u/(u-v))
    rest.push(x);keep.push(x)
   }
  }
  if(keep.length>=3&&area2D(keep)>1e-8)out.push(keep)
  if(rest.length<3)break
  cell=rest
 }
 return out
}
function visibleFloor(v,holes){
 let cells=v.fan.map(({p,r})=>[v.eye,p,r])
 for(const hole of holes){
  const planes=loop(hole).map(([a,b])=>{
   const [dx,dy]=sub(b,a)
   return p=>dx*(p[1]-a[1])-dy*(p[0]-a[0])
  })
  cells=cells.flatMap(cell=>minusOpening(cell,planes))
 }
 v.cells=cells
 v.floorArea=cells.reduce((sum,q)=>sum+area2D(q),0)*metre**2
 return v
}
function stairSlice(r){
 const run=len(sub(r.to,r.from)),drop=flightDrop(run)
 return stairBox({...r,from:mix(r.from,r.to,Math.floor(eyeHeight/riseHeight)/treads),to:mix(r.from,r.to,(eyeHeight+drop)/pitchRise)})
}
function eyeSpace(n){
 const fl=state.floors[n],runs=n<W.length-1?fl.stairs:[]
 const obstacles=[wallOutline(fl.wall),...fl.shafts.map(shaftBox)]
 const exclusions=[...obstacles,...runs.map(stairBox),...(n?state.floors[n-1].stairs.map(slabOpening):[])].map(loop)
 const sides=split(fl.wall).map(loop)
 return {barriers:[...obstacles,...runs.map(stairSlice)],valid:(p,j)=>inside(p,sides[j])&&!exclusions.some(e=>inside(p,e)||e.some(([a,b])=>dist(p,a,b)<.05))}
}
function isovist(eye,outline,blocks){
 const glass=loop(outline),segs=[...glass,...blocks.flatMap(loop)]
 const theta=p=>Math.atan2(p[1]-eye[1],p[0]-eye[0])
 const angles=[-Math.PI,Math.PI,...segs.map(([a])=>theta(a))]
 segs.forEach(([a,b],i)=>{
  for(let j=0;j<i;j++){
   const t=hit(a,b,...segs[j])
   if(t>0&&t<1)angles.push(theta(mix(a,b,t)))
  }
 })
 angles.sort((a,b)=>a-b)
 const vector=t=>[Math.cos(t),Math.sin(t)]
 let degrees=0,area=0,far=eye
 const fan=[]
 for(let i=1;i<angles.length;i++){
  const a=angles[i-1],b=angles[i]
  if(b-a<1e-9)continue
  const q=add(eye,mul(vector((a+b)/2),500))
  let min=Infinity,index=-1
  segs.forEach(([u,v],j)=>{const t=hit(eye,q,u,v);if(t<min){min=t;index=j}})
  if(index<0)continue
  const [u,v]=segs[index],edge=sub(v,u)
  const at=t=>{
   const d=vector(t),den=cross(d,edge)
   return mix(u,v,clamp(Math.abs(den)<1e-11?0:cross(sub(u,eye),d)/den,0,1))
  }
  const p=at(a),r=at(b),open=index<glass.length
  if(open)degrees+=(b-a)*180/Math.PI
  area+=Math.abs(cross(sub(p,eye),sub(r,eye)))/2
  for(const x of [p,r])if(len(sub(x,eye))>len(sub(far,eye)))far=x
  fan.push({p,r,open,a,b})
 }
 return {eye,fan,area:area*metre**2,degrees,far}
}
let sight=[],sightKey=''
function updateSight(){
 const key=JSON.stringify([level,P,L,state.floors[level-1]?.stairs,W.length])
 if(key===sightKey)return
 const space=eyeSpace(level)
 const holes=level?state.floors[level-1].stairs.map(slabOpening):[]
 sight=L.eyes.map((p,j)=>{
  if(!space.valid(p,j)){
   let closest=null,best=Infinity
   for(let x=2;x<200;x+=3)for(let y=boundary(x,false)+2;y<boundary(x,true);y+=3){
    const d=len(sub([x,y],p))
    if(d<best&&space.valid([x,y],j)){closest=[x,y];best=d}
   }
   if(!closest)return null
   p=L.eyes[j]=closest
  }
  return visibleFloor(isovist(p,P,space.barriers),holes)
 })
 sightKey=JSON.stringify([level,P,L,state.floors[level-1]?.stairs,W.length])
}
function sightText(v,external){
 return !v?'—':external?Math.round(v.degrees)+'°':v.floorArea.toFixed(1)+' m²'
}
function sightPlan(external,mini){
 if(mini){
  s+='<g transform="translate(0 0)">'
  poly(P,'#ffedbf','#b98b3c',.8)
 }else plan()
 slots()
 sight.forEach((v,j)=>{
  if(!v)return
  const {eye,fan}=v,c=homeColors[j]
  const triangles=fan.filter(q=>!external||q.open)
  const d=(external?triangles.map(({p,r})=>[eye,p,r]):v.cells).map(poly=>'M'+poly.join(' L')+'Z').join('')
  s+='<path d="'+d+'" fill="'+homeTints[j]+'" fill-opacity="'+(external?.18:.85)+'"/>'
  if(external)for(const {p,r} of triangles)line(...p,...r,c,2.3)
  dot(...eye,3.8,c,w,1.1)
 })
 if(mini){
  poly(wallOutline(F),'#ffeaab','#996c29',.6)
 }else fold()
 for(const q of eyeSpace(level).barriers.slice(1))poly(q,'#b58b54',k,.55)
 if(mini){
  end()
  txt(-22,68,'L'+(level+1),12,k,500)
  sight.forEach((v,j)=>txt(50+107*j,68,(j?'B  ':'A  ')+sightText(v,external),14,homeColors[j],500,'middle'))
 }
}
function flightLine(n,r,step){
 const {base,axis}=stairSpace(r,n)
 return base.map(([x,y])=>ax(...add(r.from,mul(axis,x)),step*(n+y/32)))
}
function slabPrint(n,h,opacity=.7){
 const holes=n?state.floors[n-1].stairs.map(r=>proj(slabOpening(r),h)):[]
 const contour=p=>'M'+p.join(' L')+' Z'
 s+='<path fill-rule="evenodd" d="'+[proj(P,h),...holes].map(contour).join(' ')+'" fill="#ffe6a7" fill-opacity="'+opacity+'" stroke="#837f7b" stroke-width=".85"/>'
 holes.forEach(q=>poly(q,'none','#286e88',1.6))
}
function frontage(wall){
 const half=endRatio*H,cut=clamp(wall[0][1],-half,half)
 return [[-half,cut],[cut,half]]
}
function shaftBreak(){
 const bands=[null,null]
 for(const [n,fl] of state.floors.entries())for(const [j,p] of fl.shafts.entries()){
  const [a,,b]=shaftBox(p),last=bands[j]
  const lo=last?a.map((x,i)=>Math.max(x,last[0][i])):a
  const hi=last?b.map((x,i)=>Math.min(x,last[1][i])):b
  if(lo.some((x,i)=>x>=hi[i]))return n
  bands[j]=[lo,hi]
 }
 return -1
}
function shaftOffset(i,j){
 return i>0&&len(sub(state.floors[i].shafts[j],state.floors[i-1].shafts[j]))>.001
}
function shaftIssue(i,j){
 return serviceClash(i,state.floors[i].shafts[j])||shaftOffset(i,j)
}
const views=[
 ['Lateral Stability & Stiffness','Wall axes · X / Y / rotation','Red arrows show the applied load. Orange marks the largest relative movement between floors. Red marks a potential lack of restraint in the plan check. Neither colour rates structural capacity. In plan, dashed lines extend wall axes. Line weight indicates alignment with X or Y, or lever arm about the plan centre for Twist. It is a geometric cue only. The plan check assumes a rigid floor and in-plane walls. Parallel axes leave transverse sliding free. Axes meeting at one point leave rotation about it free. Above, a separate linear shell model with fixed base shows fitted floor shifts and twist. X and Y apply 1 kN/m² horizontally to each slab. Twist applies 100 kN·m at the roof. Edge drift compares adjacent levels at slab corners. The animation scales a static result. Strength and safety require separate checks.'],
 ['Cantilever','Distance to the wall','Darker red marks greater relative movement. All suspended slabs share one scale and magnification. The base plate is a fixed reference outside this calculation. The plan measures distance to the closest wall axis. The dot marks the longest sampled reach. After calculation, the upper view shows vertical movement relative to the nearest point on the wall below, interpolated along its top edge, under self-weight plus 3.5 kN/m² on the slabs. This relative measure includes support rotation. The shell model assumes a fixed base, uncracked concrete and no prestress.'],
 ['Vertical Shafts','','Drag the blue top handle to move one shaft through all floors. Orange marks a clash on that storey. The blue foam represents an assumed 0.46 × 0.46 m continuous service zone. The published plans do not locate individual pipes. Fixtures may connect by branches. Black outlines mark stair openings. Translucent blue volumes show stair headroom and landings.'],
 ['Two Houses','','A and B use opposite wall faces. Each area extends to the perimeter and includes stairs, openings and fittings. At the selected joint, the dashed cut measures inwards from each façade to the first wall face. Concave means a recess in the wall as seen from that home. Changes compare the same level before and during the drag.'],
 ['Spatial Continuity','','Move either eye. The sight lines at 1.55 m are projected onto the selected floor. Colour and square metres exclude stair openings. A view can continue across an opening.'],
 ['Field of View','','Drag either dot to move the eye point shared with Spatial Continuity. The outlined sectors show unobstructed directions. Degrees sum all clear horizontal sectors through glass around each eye at 1.55 m. Wall faces, shafts and the stair section block rays. Furniture, terrain and nearby buildings are omitted. This measures openness, not the specific view of the lake.']
]
$('aside').innerHTML=views.map(([title],i)=>'<button class="tile" aria-label="'+title+'" data-act="zoom:'+i+'"><strong><i>0'+(i+1)+'</i>'+shortTitles[i]+'</strong><svg viewBox="'+(i===2?'-6 -75 212 150':'-32 -71 264 142')+'" aria-hidden="true"></svg><small></small></button>').join('')
const tiles=[...root.querySelectorAll('.tile svg')]
const plan=()=>poly(P,'#f7f7f5',m,.8),fold=()=>poly(wallOutline(F),g,g,.25)
function slots(){
 if(!level)return
 for(const r of state.floors[level-1].stairs)poly(slabOpening(r),w,'#898b89',.68,.92)
}
function conflicts(q){return clash(q,F)||q.some(([x,y])=>outside(x,y))}
function drawShaft(p,j){
 const c=shaftIssue(level,j)?'#c75625':'#3999d9'
 if(level)poly(shaftBox(state.floors[level-1].shafts[j]),'none',m,.8)
 poly(shaftBox(p),c,k,.55)
}
function fitPrint(points,maxWidth=239){
 const xs=points.map(q=>q[0]),ys=points.map(q=>q[1])
 const width=Math.max(...xs)-Math.min(...xs),height=Math.max(...ys)-Math.min(...ys)
 const scale=Math.min(maxWidth/width,130/height)
 group(100-(Math.min(...xs)+width/2)*scale,-(Math.min(...ys)+height/2)*scale,scale)
}
function diagrams(structureOnly=false){
 requestResponse();updateSight();small=true
 const live=viewer?.refresh()
 function send(i){
 if(!live&&tiles[i].lastDrawing!==s){tiles[i].innerHTML=s;tiles[i].lastDrawing=s}
 s=''
 }
 s=''
 if(!live)lateralDrawing()
 caption(0,wallStatus(),planIssue()?o:'')
 send(0)
 if(!live){
 s+='<clipPath id="wallClip"><polygon points="'+P.join(' ')+'"/></clipPath><g clip-path="url(#wallClip)" stroke-linecap="round" stroke-linejoin="round">'
 rect(0,-70,200,140,'#f39c67')
 for(let i=10;i>=1;i--)path(F,'none','hsl(30,90%,'+(100-i*2.8)+'%)',i*10)
 end();poly(P,'none',k,.8)
 if(level<W.length-1)L.stairs.forEach(r=>poly(slabOpening(r),w,m,.8))
 fold()
 const far=longestReach();line(...far.q,...far.p,o,1,'3 2');dot(...far.p,2.75,o,w,.65)
 tileData[1]=s
 s=''
 gravityDrawing()
 }
 caption(1,results.service?'Relative movement ×'+factor(gravityScale()):'Suspended slabs · support geometry')
 send(1)
 if(structureOnly){small=false;return}
 if(!live)shaftDrawing()
 const clashLevel=state.floors.findIndex((fl,i)=>fl.shafts.some(p=>serviceClash(i,p)))
 const lost=shaftBreak(),offset=state.floors.findIndex((fl,i)=>fl.shafts.some((p,j)=>shaftOffset(i,j)))
 const warning=clashLevel>=0?'Shaft clash · L'+(clashLevel+1):lost>=0?'No shared opening · L'+(lost+1):offset>=0?'Offset · L'+(offset+1):''
 caption(2,warning||'Shaft alignment',!!warning)
 send(2)
 if(!live)houseDrawing()
 caption(3,'A / B · '+homes(F).map(q=>(area2D(q)*metre**2).toFixed(1)+' m²').join(' / '));send(3)
 for(const i of [4,5]){
  if(!live)sightPlan(i===5,true)
  caption(i,sight.includes(null)?'No standing point':'A / B · '+sight.map(v=>sightText(v,i===5)).join(' / '),sight.includes(null))
  send(i)
 }
 small=false;showImpact()
}
function handle(p,z,id,label,selected=false){
 const [x,y]=ax(...p,z)
 s+='<g data-h="'+id+'" tabindex="0" role="button" aria-label="'+label+'" transform="translate('+x+' '+y+')">'
 dot(0,0,6,'transparent')
 if(selected)dot(0,0,3.6,'none','#216bc2',.56)
 dot(0,0,2,'#216bc2',w,.55)
 end()
}
function model(){
 const use3D=!!viewer&&!flat
 $('#webgl').hidden=!use3D
 if(use3D){stage.setAttribute('hidden','');viewer.rebuild();return}
 if(stage.removeAttribute)stage.removeAttribute('hidden')
 s=''
 const step=explode?storeySpacing:32,top=(W.length-1)*step+32,z=level*step
 if(!drag){
 const bounds=flat?[[0,-H],[200,H]]:[...proj(P,0),...proj(P,top)]
 const xs=bounds.map(p=>p[0]),ys=bounds.map(p=>p[1])
 const x=Math.min(...xs)-12,y=Math.min(...ys)-10
 stage.setAttribute('viewBox',[x,y,Math.max(...xs)-x+12,Math.max(...ys)-y+10].join(' '))
 }
 if(flat){plan();if(mode==='View')sightPlan(true,false);else fold()}
 else{
 if(explode)s+='<g data-part="Base:0:0">'
 face([...P,P[0]],-slabDepth,slabDepth,['#ebbb66','#c88b38'],k,.28)
 poly(proj(P,0),'#ffdf94',k,.3)
 if(explode)end()
 if(explode)for(let i of [0,2,4,6])path([ax(...P[i],0),ax(...P[i],top-32)],'none','#9eb4a9',.32,'2 2')
 W.forEach((p,i)=>{
 const h=i*step,active=i===level,fl=state.floors[i]
 const frontSide=Math.cos(angle)>=0?1:0
 if(!active&&!concrete)s+='<g opacity="'+(i>level?.48:.72)+'">'

 function drawRamp(r){
 const [p0,p1,p2,p3]=stairBox(r)
 if(explode){
  poly([ax(...p0,h),ax(...p1,h+32),ax(...p2,h+32),ax(...p3,h)],'#c8c8c8',k,.45)
  return
 }
 const steel='#c8c8c8'
 for(const fraction of [.5]){
  const start=mix(p0,p3,fraction),end=mix(p1,p2,fraction)
  path([ax(...start,h),ax(...end,h+pitchRise)],'none',steel,1.5)
 }
 for(let j=0;j<treads;j++){
  const a=mix(p0,p1,j/treads),b=mix(p3,p2,j/treads),y=h+riseHeight*(j+1)
  face([a,b],y-treadDepth,treadDepth,['#a6a6a6','#b7b7b7'])
  const tread=[a,b,mix(p3,p2,(j+1)/treads),mix(p0,p1,(j+1)/treads)]
  poly(proj(tread,y),steel,k,.18)
 }
 }
 function part(kind,index,draw){
  if(explode)s+='<g data-part="'+kind+':'+i+':'+index+'">'
  draw()
  if(explode)end()
 }
 if(i<W.length-1)drawRamp(fl.stairs[1-frontSide])
 const outline=wallOutline(p)
 loop(outline).forEach((segment,j)=>part('Wall',clamp(Math.min(j,outline.length-2-j),0,p.length-2),()=>{
  face(segment,h,wallHeight,concrete?['#ebc479','#d8a657']:['#c4c2bd','#95928d'],'#55534e',.3,explode?(active?.62:.38):1)
 }))
 poly(proj(outline,h+wallHeight),'#ffe4a7',k,.25,.6)
 if(explode&&active&&mode==='Wall')path(proj(p,h+wallHeight),'none','#216bc2',.85)
 if(i<W.length-1)drawRamp(fl.stairs[frontSide])
 const holes=i<W.length-1?fl.stairs.map(r=>proj(slabOpening(r),h+32)):[]
 part('Floor',0,()=>{
 face([...P,P[0]],h+wallHeight,slabDepth,concrete?['#ebbb66','#c88b38']:['#ddd','#ccc'],k,.28,explode?.3:1)
 const plate=proj(P,h+32)
 s+='<path d="'+[plate,...holes].map(q=>'M'+q.join(' L')+' Z').join(' ')+'" fill-rule="evenodd" fill="'+(concrete?'#ffe29c':'#fafafa')+'" fill-opacity="'+(explode?.18:concrete?1:.45)+'" stroke="#55534e" stroke-width=".3"/>'
 })
 if(!explode&&i<W.length-1)for(const r of fl.stairs)for(const q of guardProfile(r,i)){
  const z=h+32
  face([...q,q[0]],z,1/metre,['#ebc479','#d8a657'],'none',0)
  poly(proj(q,z+1/metre),'#ffe4a7','none',0)
 }
 if(explode)holes.forEach((q,j)=>part('Stair',j,()=>poly(q,'transparent','#493a28',.8)))
 if(!active&&!concrete)end()
 })
 }
 if(!explode){stage.innerHTML=s;return}
 if(mode==='Wall'){
 path(proj(F,z+wallHeight),'none',g,flat?2:1.2)
 F.forEach((p,i)=>handle(p,z+wallHeight,i,'Wall joint '+(i+1),i===joint))
 }else if(mode==='Slab'){
 const slabZ=baseSelected?0:z+32
 path(proj([...P,P[0]],slabZ),'none','#216bc2',1)
 ;[1,2,5,6].forEach(i=>handle(P[i],slabZ,i,'Slab corner X/Y'))
 }else if(mode==='Stair'&&level<W.length-1){
 L.stairs.forEach((r,i)=>{
 if(flat)drawStairPlan(r,i===side)
 poly(proj(slabOpening(r),z+32),'none','#216bc2',1)
 for(const [key,p] of Object.entries(openingHandles(r,i)))handle(p,z+32,key+i,key==='move'?'Move stair opening':'Turn stair opening',i===side)
 })
 }else if(mode==='Services'){
 L.shafts.forEach((p,i)=>{
 if(flat)drawShaft(p,i)
 else{const q=shaftBox(p);face([...q,q[0]],z,32,[a,g]);poly(proj(q,z+32),w,conflicts(q)?o:g,.7)}
 handle(p,z+32,i,'Shaft '+(i+1))
 })
 }else if(mode==='View')L.eyes.forEach((p,i)=>handle(p,z+14,i,'Eye point '+(i+1)))
 const focus=root.activeElement?.dataset?.h
 stage.innerHTML=s
 if(focus!=null&&!drag)stage.querySelector('[data-h="'+focus+'"]')?.focus({preventScroll:true})
}
function render(){
 queued=false
 if(active===2)mode='Services'
 sync();diagrams()
 if(active>=0&&!viewer){
  stage.removeAttribute?.('hidden');linkedPlan()
 }else model()
 if(active>=0){
  const detail=active<2?alerts[active]:''
  $('#navigation').textContent=active===2?(alerts[2]||'All floors'):'L'+(level+1)+(detail?' · '+detail:'')
  $('#key').textContent=mode==='Stair'?'Opening · middle to move · ends to turn':mode==='Services'?'Drag a blue top handle · all floors':mode==='Slab'?'Drag any corner in X and Y':mode==='View'?'Drag an eye point':active===1?'Drag a wall or edge':'Drag a wall joint'
 }
}
function schedule(){if(!queued){queued=true;requestAnimationFrame(render)}}
function btn(action,title,on=false,disabled=false){return '<button data-act="'+action+'" '+(on?'class="on" aria-pressed="true"':'')+(disabled?' disabled':'')+'>'+title+'</button>'}
const storeySpacing=90
let menu=null,baseSelected=false
function dismiss(){
 menu=null
 $('#context').hidden=true
}
function showMenu(){
 const box=$('#context')
 if(!menu)return dismiss()
 const {kind,x,y}=menu
 let actions
 if(kind==='Canvas'){
  actions=btn('reset','Reset')
 }else if(kind==='Services'){
  return dismiss()
 }else if(kind==='Stair'){
  actions=btn('place','Auto-place')+btn('side:0','A',!side)+btn('side:1','B',!!side)+btn('reverse','Reverse')+
   btn('thin','Narrow',false,L.stairs[side].width<=6)+btn('wide','Widen',false,L.stairs[side].width>=22)
 }else if(kind==='Wall'){
  actions=btn('add','+ Fold',false,F.length>=12)+btn('remove','− Fold',false,F.length<=2)+
   btn('stairs','Stairs',false,level===W.length-1)+btn('auto','Auto-Fold Floor')
 }else return dismiss()
 if(!actions)return dismiss()
 const title=kind==='Canvas'?'':'<small>'+(kind==='Services'?'Shaft '+(side?'B':'A'):kind)+' · Floor '+(level+1)+'</small>'
 box.innerHTML=title+'<div>'+actions+'</div>'
 box.hidden=false
 const frame=$('#sceneFrame').getBoundingClientRect()
 const left=x-frame.left,top=y-frame.top
 box.style.left=clamp(left+9,6,frame.width-box.offsetWidth-6)+'px'
 box.style.top=clamp(top+box.offsetHeight+14<frame.height?top+9:top-box.offsetHeight-9,6,frame.height-box.offsetHeight-6)+'px'
}
function choosePart(part,e){
 if(active===2&&part&&part.kind!=='Floor')return dismiss()
 if(!part&&active<0&&explode){mode='Idle';dismiss();controls();render()}
 if(!part&&history.length){
  menu={kind:'Canvas',x:e.clientX,y:e.clientY};return showMenu()
 }
 if(!part||!explode&&active<0)return dismiss()
 baseSelected=!!part.base
 state.level=part.level
 sync()
 mode=part.kind==='Floor'?(active>=0&&active!==1?preferredTool():'Slab'):part.kind
 if(part.kind==='Stair'||part.kind==='Services')side=part.index
 if(part.kind==='View'){dismiss();controls();render();return}
 if(part.kind==='Wall')joint=clamp(part.index+1,1,Math.max(1,F.length-2))
 menu={kind:part.kind,x:e.clientX,y:e.clientY,segment:part.index}
 controls();render()
}
function controls(){
 stairProblem=false;sync()
 toolbar()
 const back=active>=0?btn('close','← Model'):''
 $('#viewerButtons').innerHTML=back+(history.length?btn('undo','↶ Undo'):'')+'<span class="push"></span>'+btn('explode',explode?'Assemble':'Explode',explode)
 if(active>=0){showMenu();return}
 $('#key').textContent=explode&&mode!=='Idle'?(mode==='Slab'&&baseSelected?'Base':'L'+(level+1)):''
 navigationHint()
 showMenu()
}
root.addEventListener('pointerdown',e=>{
 if(!e.target.closest('#context'))dismiss()
 if(!e.target.closest('#basis'))$('#basis').open=false
},true)
root.addEventListener('keydown',e=>{
 if(e.key!=='Escape')return
 e.stopPropagation?.()
 if($('#basis').open){$('#basis').open=false;return}
 if(menu)return dismiss()
 dismiss()
 if(active>=0&&!drag)leaveStudy()

})
if(typeof window!=='undefined'&&window.document){
 window.addEventListener('resize',dismiss)
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){dismiss();if(active>=0&&!drag)leaveStudy();}
  if(history.length&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();actionHandler('undo')}
 })
}
// Test a translated stair and both landings against the wall thickness on
// its departure and arrival levels. Keep each flight on its original side.
function stairTest(i,j,r){
 const axis=mul(sub(r.to,r.from),1/len(sub(r.to,r.from)))
 const margin=halfWall+.15
 const footprint=stairSpace(r,i).footprint
 const layers=[i,i+1].map(idx=>{
  const entry=idx===i?sub(r.from,mul(axis,r.width)):mix(r.from,r.to,(32-clearance)/32)
  const exit=idx===i?mix(r.from,r.to,wallHeight/32):add(r.to,mul(axis,r.width))
  const box=stairBox({from:sub(entry,mul(axis,margin)),to:add(exit,mul(axis,margin)),width:r.width+2*margin})
  return {wall:W[idx],space:loop(split(W[idx])[j]),box}
 })
 return (dx,dy)=>{
  for(const [x,y] of footprint)if(outside(x+dx,y+dy))return false
  const candidate=dx||dy?{...r,from:add(r.from,[dx,dy]),to:add(r.to,[dx,dy])}:r
  return layers.every(layer=>{
   const box=layer.box.map(([x,y])=>[x+dx,y+dy])
   return inside(mix(box[0],box[2],.5),layer.space)&&!clash(box,layer.wall)
  })&&routeClear(i,j,candidate)
 }
}
const shifts=[]
for(let dx=-80;dx<=80;dx+=4)for(let dy=-64;dy<=64;dy+=2)shifts.push([dx,dy])
shifts.sort(([x,y],[u,v])=>2*(x*x-u*u)+y*y-v*v)
function avoidWalls(manual=false,changedLevel=-1){
 sync()
 for(let i=0;i<W.length-1;i++)for(let j=0;j<2;j++){
  // A fold intersects flights immediately above and below it. Once a
  // stair moves, check all subsequent shared landings in the usual order.
  if(changedLevel>=0&&i!==changedLevel&&i+1!==changedLevel)continue
  if(manual&&(i!==level||j!==side))continue
  const r=state.floors[i].stairs[j],clear=stairTest(i,j,r)
  if(!manual&&clear(0,0))continue
  const target=manual?[0,(j?1:-1)*(r.width/2+3)-(r.from[1]+r.to[1])/2]:[0,0]
  const delta=shifts.find(([x,y])=>clear(x,y+target[1]))
  if(!delta)return false
  changedLevel=-1
  const d=add(delta,target)
  r.from=add(r.from,d);r.to=add(r.to,d)
 }
 return true
}
function resolveEdit(previous,manual=false){
 if(state.floors.every(fl=>valid(fl.wall))){
  const before=state.floors.map(fl=>fl.stairs.map(r=>r.from))
  if(avoidWalls(manual,drag&&mode==="Wall"&&previous.width===state.width&&!String(drag.id).startsWith("edge")?level:-1)){
   if(!manual)for(let i=0;i<W.length-1;i++)for(let j=0;j<2;j++){
    if(len(sub(before[i][j],state.floors[i].stairs[j].from))>.01){
     $('#notice').textContent='Stair '+(j?'B':'A')+' · L'+(i+1)+' shifted to keep the route clear'
     clearTimeout(resolveEdit.timer)
     resolveEdit.timer=setTimeout(()=>$('#notice').textContent='',1800)
     return
    }
   }
   return
  }
 }
 state=structuredClone(previous);sync()
 $('#notice').textContent='Wall or stair conflict. Previous layout restored.'
 clearTimeout(resolveEdit.timer)
 resolveEdit.timer=setTimeout(()=>$('#notice').textContent='',2500)
}
// Search alternate fold positions while keeping the two façade anchors fixed.
// Prefer clear stair and shaft footprints, short reaches and few bends.
function autoFold(i){
 const floor=state.floors[i],p=floor.wall,first=p[0],last=p.at(-1)
 const obstacles=floor.shafts.map(shaftBox)
 if(i<W.length-1)obstacles.push(...floor.stairs.map(r=>stairSpace(r).footprint))
 if(i>0)obstacles.push(...state.floors[i-1].stairs.map(r=>stairSpace(r).footprint))
 const samples=loop(P).flatMap(([p,q])=>[p,mix(p,q,.5)])
 let result=p,best=Infinity
 for(const n of [2,3,4,5,6])for(const sign of [1,-1])for(const depth of [.16,.25,.34])for(const shift of [-12,0,12]){
  const q=[first]
  for(let j=1;j<=n;j++){
   const x=200*j/(n+1)+shift
   q.push([x,sign*(j%2?1:-1)*depth*H])
  }
  // A straight central strip lets stairs run alongside the wall.
  for(const [u,v] of [[0,0],[66,182],[75,145],[84,195],[20,110]]){
   const candidate=[...q.filter(([x])=>!v||x<u-6||x>v+6),last]
   if(v)candidate.push([u,0],[v,0])
   candidate.sort((p,q)=>p[0]-q[0])
   if(!valid(candidate)||candidate.length<4)continue
   const segments=edges(candidate)
   const reach=Math.max(...samples.map(t=>Math.min(...segments.map(e=>dist(t,...e)))))
   const clashes=obstacles.filter(box=>clash(box,candidate)).length
   const depthRange=Math.max(...candidate.map(t=>t[1]))-Math.min(...candidate.map(t=>t[1]))
   const score=clashes*10000+reach+.6*candidate.length-.45*depthRange
   if(score<best){best=score;result=candidate}
  }
 }
 floor.wall=result
}
function remember(previous=state){history.push(structuredClone(previous));if(history.length>60)history.shift()}
function finishDrag(){
 if(drag.changed&&JSON.stringify(drag.start)!==JSON.stringify(state))remember(drag.start)
 drag=null
}
// A tile selects a display layer on the editable mass.
let active=-1,playing=false,motion=.75,chain=0
function preferredTool(){
 return active<0&&explode?'Idle':active===2?'Services':active>=4?'View':'Wall'
}
function toolbar(){
 const i=active
 tiles.forEach((t,n)=>t.parentElement?.setAttribute('aria-pressed',String(n===i)))
 const note=$('#studyNote')
 note.hidden=i<0
 note.textContent=i<0?'':views[i][2]
 const bar=$('#layerTools')
 if(i<0){bar.innerHTML='';return}
 let extras=''
 if(i===0)extras=['X','Z','T'].map(c=>btn('load:'+c,c==='Z'?'Y':c==='T'?'Twist':'X',loadCase===c)).join('')+btn('play',playing?'Pause':'Play')
 if(!viewer&&W.length>1)extras=btn('cycle','L'+(level+1)+' ›')+extras
 bar.innerHTML=extras?'<div class="controls">'+extras+'</div>':''
}
function animateStudy(){
 const ticket=++chain
 if(!playing||typeof window==='undefined'||!window.document)return
 let last=0,t=Math.acos(1-2*motion)
 function tick(now){
  if(ticket!==chain||!playing)return
  if(last)t+=Math.min(now-last,60)*.00165
  last=now;motion=(1-Math.cos(t))/2
  
  animateParts();requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
}
function animateParts(){
 if(active===0&&!drag)viewer?.motion(motion)
}
let navigated=false
function usedNavigation(){
 navigated=true
 if(active<0)$('#navigation').textContent=''
}
function navigationHint(){
 if(navigated){$('#navigation').textContent='';return}
 $('#navigation').textContent=flat?'Drag points to edit':explode?'Select a floor, wall or stair':viewer?'Drag to rotate · Scroll to zoom':'Drag to rotate'
}
function selectLayer(i){
 dismiss()
 active=i;flat=false
 sync();mode=preferredTool()
 playing=false;motion=1;chain++
 controls();render()
 if(i>=0&&typeof window!=='undefined'&&window.innerWidth<=900)$('#viewport').scrollIntoView({block:'start',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
function leaveStudy(){selectLayer(-1)}
function linkedPlan(){
 const i=active
 stage.setAttribute('viewBox','-28 -70 264 140')
 s=''
 if(i===1)s=tileData[1].replaceAll('wallClip','editorClip')
 else if(i>=4)sightPlan(i===5,false)
 else{
  plan();slots()
  if(i===0){restraintPlan();showAxes()}
  if(i===2)L.shafts.forEach(drawShaft)
  if(i===3){
   homes(F).forEach((q,j)=>poly(q,homeTints[j],homeColors[j],.6))
   foldInfo().forEach(({bend,cut,width,delta},j)=>{
    line(...cut[0],...cut[1],k,1,'2 2')
    txt(100,j?67:-61,[j?'B':'A',bend,width.toFixed(2)+' m',delta].filter(Boolean).join(' · '),7,k,500,'middle')
   })
  }
  fold()
 }
 if(mode==='Stair'&&level<W.length-1)L.stairs.forEach((r,j)=>{
  poly(slabOpening(r),'none','#216bc2',1)
  for(const [key,p] of Object.entries(openingHandles(r,j)))handlePlan(p,key+j,j===side)
 })
 else if(mode==='Services')L.shafts.forEach((p,j)=>handlePlan(p,j))
 else if(mode==='View')sight.forEach((v,j)=>{if(v)handlePlan(v.eye,j,j===side)})
 else{
  F.forEach((p,j)=>handlePlan(p,j,j===joint))
  if(i===1)for(const n of [1,2,5,6])handlePlan(P[n],'edge'+n)
 }
 const focus=root.activeElement?.dataset?.h
 stage.innerHTML=s
 if(focus!=null&&!drag)stage.querySelector('[data-h="'+focus+'"]')?.focus({preventScroll:true})
}
function handlePlan(p,id,selected){
 s+='<g data-h="'+id+'" tabindex="0" role="button" aria-label="Drag '+mode+' '+id+'" transform="translate('+p.join(' ')+')">'
 dot(0,0,6,'transparent');dot(0,0,2.35,selected?'#216bc2':w,selected?w:'#216bc2',.8);end()
}
function studyMotion(){return motion}
root.addEventListener('click',e=>{
 const action=e.target.closest('[data-act]')?.dataset.act
 actionHandler(action)
})
function actionHandler(action){
 if(!action||drag)return
 sync()
 const [act,arg]=action.split(':')
 if(active<0&&!explode&&!['zoom','prev','next','close','explode','forces','concrete','fit','undo','reset'].includes(act))return
 if(act==='zoom')return selectLayer(active===+arg?-1:+arg)
 if(act==='close')return leaveStudy()
 if(act==='cycle')return actionHandler('level:'+((level+1)%W.length))
 if(act==='play'){playing=!playing;toolbar();animateStudy();return}
 if(act==='load')loadCase=arg
 if(['concrete','forces','reset'].includes(act)&&active>=0){
  active=-1;playing=false;chain++;mode='Wall'
 }
 if(act==='mode'){mode=arg;explode=true;if(!viewer&&['Services','View'].includes(mode))flat=true}
 if(act==='fit')viewer.fit(true)
 if(act==='concrete'||act==='forces')concrete=act==='concrete'
 if(act==='plan'){flat=!flat;if(!flat)mode='Wall'}
 if(act==='explode'){explode=!explode;if(active<0)mode=explode?'Idle':'Wall'}
 if(act==='place')remember()
 if(act==='stairs'&&level<W.length-1){mode='Stair';if(menu)menu.kind='Stair'}
 if(act==='auto'){remember();autoFold(level);mode='Wall';joint=1}
 if(act==='level'){state.level=+arg;sync();joint=1;mode=preferredTool()}
 if(act==='side')side=+arg
 if(act==='undo'&&history.length){
  const keep=state.level;state=history.pop()
  if(active>=0){state.level=Math.min(keep,state.floors.length-1);sync();mode=preferredTool()}
 }
 if(['reset','reverse','thin','wide','add','remove'].includes(act)){
 remember()
 const r=L.stairs[side]
 if(act==='reset'){state=fresh();mode='Wall';joint=side=1;flat=false;explode=false;concrete=true;angle=-Math.PI/4;pitch=.55;if(viewer)viewer.fit(true)}
 if(act==='reverse')[r.from,r.to]=[r.to,r.from]
 if(act==='thin'||act==='wide')r.width=clamp(r.width+(act==='wide'?2:-2),6,22)

 if(["add","remove"].includes(act))mode="Wall"
 if(act==='add'){
 const sizes=edges(F).map(([p,q])=>len(sub(p,q)))
 joint=1+(menu?.kind==="Wall"&&sizes[menu.segment]>=8?menu.segment:sizes.indexOf(Math.max(...sizes)))
 let p=mix(F[joint-1],F[joint],.5)
 let q=structuredClone(F);q.splice(joint,0,[p[0],p[1]+(p[1]>0?-10:10)])
 F.splice(joint,0,valid(q)?q[joint]:p)
 }
 if(act==='remove'&&F.length>2){joint=clamp(joint,1,F.length-2);let q=structuredClone(F);q.splice(joint,1);if(valid(q))L.wall=q}
 }
 if(['auto','add','remove','thin','wide','reverse','place'].includes(act))resolveEdit(history.at(-1),act==='place')
 if(!['place','side','thin','wide','reverse','stairs'].includes(act))dismiss()
 controls();render()
}
let stairProblem=false
function move(id,delta,start,queue=true){
 const edge=id.startsWith('edge'),f=start.floors[level],i=edge?+id.slice(4):+id
 const bounded=([x,y],pad=2)=>{x=clamp(x,pad,200-pad);return [x,clamp(y,boundary(x,false)+pad,boundary(x,true)-pad)]}
 if(mode==='Wall'&&!edge){
 const q=f.wall.map(p=>p.slice())
 let p=add(q[i],delta)
 if(!i||i===q.length-1)p=[q[i][0],clamp(p[1],-endRatio*H+1,endRatio*H-1)]
 else p=bounded(p)
 q[i]=p
 if(valid(q))L.wall=q
 }else if(mode==='Slab'||edge){
 editPlate(i,delta,start)
 }else if(mode==='Stair'){
 const original=f.stairs[side],key=id.slice(0,-1)
 // For a manual edit the opposite end stays fixed. Stop at the last
 // clear position instead of letting the automatic solver shift the pivot.
 // The lower lip is closer to the upper pivot than the stair foot.
 const next=moveFlight(original,key,key==='from'?mul(delta,1/(1-openingStart)):delta)
 // Sample the drag from the last valid position, including coarse pointer events.
 const previous=L.stairs[side]
 const distance=Math.max(len(sub(next.to,previous.to)),len(sub(next.from,previous.from)))
 const count=Math.max(1,Math.ceil(distance/2))
 const deltaStep=key==='move'?sub(next.from,previous.from):sub(next[key],previous[key])
 let accepted=previous
 for(let n=1;n<=count;n++){
  const test=n===count?next:moveFlight(previous,key,mul(deltaStep,n/count))
  if(!stairTest(level,side,test)(0,0))break
  accepted=test
 }
 L.stairs[side]=accepted
 stairProblem=accepted!==next
 if(accepted===next){
  $('#notice').textContent=''
 }else{
  $('#notice').textContent=routeClear(level,side,next)?'Keep the flight clear of walls and edges':'Keep the landing and stair entrance clear'
  clearTimeout(resolveEdit.timer)
  resolveEdit.timer=setTimeout(()=>$('#notice').textContent='',1400)
 }
 }else if(mode==='Services'){
  const pos=bounded(add(f.shafts[i],delta),2.5)
  for(const floor of state.floors)floor.shafts[i]=pos.slice()
 }else{
  const p=bounded(add(f.eyes[i],delta))
  if(eyeSpace(level).valid(p,i))L.eyes[i]=p
 }
 if(!edge&&mode==='Wall')resolveEdit(start)
 if(queue)schedule()
}
stage.onpointerdown=e=>{
 sync()
 if(active<0&&!flat&&!viewer&&!drag&&!spin&&e.button===0&&(!explode||!e.target.closest('[data-h]'))){
  stage.setPointerCapture(e.pointerId)
  const part=e.target.closest('[data-part]')?.dataset.part
  spin={id:e.pointerId,x:e.clientX,y:e.clientY,a:angle,p:pitch,part}
  e.preventDefault();return
 }
 const id=e.target.closest('[data-h]')?.dataset.h
 if(id==null||drag||e.button!==0)return
 e.preventDefault();stage.setPointerCapture(e.pointerId)
 if(mode==='Wall'&&!id.startsWith('edge'))joint=+id
 if(mode==='View')side=+id
 if(mode==='Stair')side=+id.at(-1)
 if(mode==='Services')side=+id
 const matrix=stage.getScreenCTM().inverse()
 drag={id,pointer:e.pointerId,before:impactKeys(),start:structuredClone(state),matrix,point:new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix)}
 stage.classList.add('dragging');schedule()
}
stage.onpointermove=e=>{
 if(spin&&spin.id===e.pointerId){
  if(!spin.moved&&Math.hypot(e.clientX-spin.x,e.clientY-spin.y)<5)return
  spin.moved=true;usedNavigation()
  angle=spin.a+(e.clientX-spin.x)*.009
  pitch=clamp(spin.p+(e.clientY-spin.y)*.009,.035,Math.PI/2)
  schedule();return
 }
 if(!drag||e.pointerId!==drag.pointer)return
 const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(drag.matrix)
 const d=[p.x-drag.point.x,p.y-drag.point.y]
 if(!drag.changed&&len(d)<.3)return
 if(!drag.changed)drag.changed=true
 if(active>=0){move(drag.id,d,drag.start);return}
 const base=ax(0,0),u=sub(ax(1,0),base),v=sub(ax(0,1),base),det=cross(u,v)
 move(drag.id,[cross(d,v)/det,cross(u,d)/det],drag.start)
}
stage.onpointerup=stage.onlostpointercapture=stage.onpointercancel=e=>{
 if(spin?.id===e.pointerId){
  const {part,moved}=spin;spin=null
  if(!moved&&e.type==='pointerup'){
   if(!part)return choosePart(null,e)
   const [kind,f,j]=part.split(':')
   choosePart({kind:kind==='Base'?'Floor':kind,base:kind==='Base',level:+f,index:+j},e)
  }
  return
 }
 if(!drag||e.pointerId!==drag.pointer)return
 const dragId=drag.id,click=!drag.changed&&e.type==='pointerup'
 finishDrag();stage.classList.remove('dragging')
 if(click)choosePart({kind:mode==='Slab'||dragId.startsWith('edge')?'Floor':mode,base:baseSelected,level,index:mode==='Wall'?Math.max(0,joint-1):side},e)
 else{controls();render()}
}
stage.onkeydown=e=>{
 const id=e.target.dataset.h,d={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
 if(!d||id==null)return
 e.preventDefault();if(mode==='Stair')side=+id.at(-1)
 if(mode==='Wall'&&!id.startsWith('edge'))joint=+id
 if(mode==='View')side=+id
 remember();move(id,mul(d,e.shiftKey?5:1),history.at(-1));controls()
}
// With WebGL available, build the model once instead of first painting the SVG copy.
if(typeof window==='undefined'||!window.THREE){controls();render()}
if(typeof window!=='undefined')window.addEventListener('DOMContentLoaded',()=>{
 try{
  viewer=createViewer(window.THREE,window.OrbitControls,$('#webgl'))
  controls();render()
 }catch(error){
  console.warn('Using the SVG model',error)
  viewer=null;explode=false;controls();render()
  $('#navigation').textContent='Drag to rotate · SVG'
 }
})
// VIEWER INSERT
})()
