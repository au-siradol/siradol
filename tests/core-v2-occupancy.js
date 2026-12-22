// Legacy route and landing checks. Loaded only by the board test.
// A shared occupancy grid for area estimates and pedestrian paths.
// Each cell spans two drawing units. Landings are walkable but reserved.
const gridW=102,cellPoint=i=>[2*(i%gridW)-1,2*Math.floor(i/gridW)-65]
const steps=[1,-1,gridW,-gridW],spaceCache=[]
let spaces=[],routes=[]
function spatialFloor(n){
 const fl=state.floors[n],wall=fl.wall,below=state.floors[n-1]?.stairs||[],above=n<W.length-1?fl.stairs:[]
 const key=JSON.stringify([H,wall,below,above,fl.shafts])
 if(spaceCache[n]?.key===key)return spaceCache[n]
 const reserved=[...below.map(r=>landing(n-1,r,true)),...above.map(r=>landing(n,r,false))].map(loop)
 const excluded=[wallOutline(wall),...below.map(slabOpening),...above.map(stairBox),...fl.shafts.map(shaftBox)].map(loop)
 const homes=split(wall).map(loop),size=gridW*66,owner=new Int8Array(size),zone=new Int16Array(size),radius=new Float32Array(size)
 const cells=[],queue=new Int32Array(size),zones=[],totals=[0,0]
 for(let row=1;row<=64;row++)for(let col=1;col<=100;col++){
  const i=row*gridW+col,p=cellPoint(i)
  if(Math.abs(p[1])>=bound(p[0])||excluded.some(e=>inside(p,e)))continue
  owner[i]=inside(p,homes[0])?1:2
  if(reserved.some(e=>inside(p,e)))zone[i]=-1
  cells.push(i);radius[i]=100
 }
 // Two-pass chamfer distance. A wall always separates the two homes.
 for(const sign of [1,-1])for(let j=0;j<cells.length;j++){
  const i=cells[sign===1?j:cells.length-1-j]
  for(const step of [1,gridW,gridW+1,gridW-1]){
   const u=i-sign*step
   radius[i]=Math.min(radius[i],owner[u]===owner[i]?radius[u]+(step===1||step===gridW?1:Math.SQRT2):.5)
  }
 }
 // Keep the walking field intact. A landing cannot contribute to room width.
 const room=radius.slice()
 for(const i of cells)if(zone[i]<0)room[i]=0
 for(const sign of [1,-1])for(let j=0;j<cells.length;j++){
  const i=cells[sign===1?j:cells.length-1-j]
  for(const step of [1,gridW,gridW+1,gridW-1]){
   const u=i-sign*step
   if(owner[u]===owner[i])room[i]=Math.min(room[i],zone[u]<0?.5:room[u]+(step===1||step===gridW?1:Math.SQRT2))
  }
 }
 const candidates=cells.filter(i=>zone[i]===0).sort((a,b)=>room[b]-room[a])
 let tail=0
 function seed(i){
  zones.push({i,j:owner[i]-1,area:0,width:room[i]*4*metre})
  zone[i]=zones.length;queue[tail++]=i
 }
 function grow(){
  for(let head=0;head<tail;head++){
   const i=queue[head]
   for(const d of steps){
    const u=i+d
    if(owner[u]===owner[i]&&!zone[u]){zone[u]=zone[i];queue[tail++]=u}
   }
  }
 }
 // Geodesic Voronoi cells seeded in wide pockets. Preserve disconnected pieces.
 for(const i of candidates){
  if(room[i]<5)break
  if(steps.some(d=>room[i+d]>room[i]))continue
  const p=cellPoint(i)
  // Distinct broad pockets must have a neck or an obstacle between them.
  if(zones.every(z=>{
   if(z.j!==owner[i]-1)return true
   const q=cellPoint(z.i),distance=len(sub(p,q))
   if(distance<32)return false
   for(let t=2;t<distance;t+=2){
    const [x,y]=mix(p,q,t/distance),u=(Math.floor(y/2)+33)*gridW+Math.floor(x/2)+1
    if(owner[u]!==owner[i]||room[u]<.66*room[i])return true
   }
   return false
  }))seed(i)
 }
 grow()
 for(const i of candidates)if(!zone[i]){tail=0;seed(i);grow()}
 // Keep adjacent pockets of one home visually distinct.
 const neighbours=zones.map(()=>new Set())
 for(const i of candidates)for(const d of [1,gridW]){
  const a=zone[i]-1,b=zone[i+d]-1
  if(b>=0&&a!==b){neighbours[a].add(b);neighbours[b].add(a)}
 }
 zones.forEach((z,i)=>{
  const taken=[...neighbours[i]].map(b=>zones[b].tone)
  z.tone=[0,1,2,3].find(t=>!taken.includes(t))??i%4
 })
 const runs=[]
 for(const i of candidates){
  const z=zones[zone[i]-1]
  z.area+=4*metre*metre;totals[z.j]+=4*metre*metre
 }
 for(const i of cells)if(zone[i]>0&&zone[i-1]!==zone[i]){
  let u=i+1
  while(zone[u]===zone[i])u++
  const [x,y]=cellPoint(i)
  runs.push([x-1,y-1,(u-i)*2,zone[i]-1])
 }
 return spaceCache[n]={key,cells,owner,radius,zones,runs,totals}
}
// Round a bend only when its sampled arc preserves walking clearance.
function roundWalk(line,owner,radius,j){
 const points=line.filter((p,i)=>!i||len(sub(p,line[i-1]))>.01)
 if(points.length<3)return points
 const out=[points[0]]
 for(let i=1;i<points.length-1;i++){
  const p=points[i],a=points[i-1],b=points[i+1]
  const u=mix(p,a,Math.min(.4,5/len(sub(p,a)))),v=mix(p,b,Math.min(.4,5/len(sub(p,b))))
  const arc=Array.from({length:11},(_,k)=>mix(mix(u,p,k/10),mix(p,v,k/10),k/10))
  if(arc.every(([x,y])=>{
   const idx=(Math.floor(y/2)+33)*gridW+Math.floor(x/2)+1
   return owner[idx]===j+1&&radius[idx]>=1.5
  }))out.push(...arc)
  else out.push(p)
 }
 out.push(points.at(-1))
 return out
}
function walkFloor(n,j,start,arrival){
 const {cells,owner,radius,zones}=spaces[n],fl=state.floors[n]
 const ids=cells.filter(i=>owner[i]===j+1&&radius[i]>=1.5)
 const prev=new Int32Array(owner.length),paths=[],miss=[],tight=[],links=[]
 function closest(p,box){
  let best=Infinity,idx=0
  for(const i of ids){
   const q=cellPoint(i),d=len(sub(q,p))+(radius[i]<2.5?10:0)
   if(d<best&&(!box||inside(q,box))){best=d;idx=i}
  }
  return idx
 }
 const entry=[6/metre,(j?1:-1)*.85/metre]
 const approach=start===null?closest(entry):0
 const root=start===null?(approach&&len(sub(cellPoint(approach),entry))<7?approach:0):start?closest(mix(start[0],start[2],.5),loop(start)):0
 if(start===null&&!root)miss.push(entry)
 const queue=root?[root]:[]
 if(root)prev[root]=-1
 for(const limit of [2.5,1.5])for(let h=0;h<queue.length;h++){
  const i=queue[h]
  for(const d of steps){
   const u=i+d
   if(!prev[u]&&owner[u]===j+1&&radius[u]>=limit){prev[u]=i;queue.push(u)}
  }
 }
 function traceTo(i,p){
  if(!i||!prev[i]){miss.push(p);return false}
  const line=[p]
  let narrow=0,last=0
  while(i>0){
   if(radius[i]*4*metre<.9&&(!narrow||radius[i]<radius[narrow]))narrow=i
   if(i-prev[i]!==last||i===root)line.push(cellPoint(i))
   last=i-prev[i];i=prev[i]
  }
  if(start)line.push(mix(start[0],start[2],.5))
  if(narrow)tight.push(cellPoint(narrow))
  paths.push(roundWalk(line,owner,radius,j));return true
 }
 for(const z of zones)if(z.j===j&&z.area>=1)traceTo(z.i,cellPoint(z.i))
 for(const dir of [-1,1]){
  const k=dir>0?n:n-1
  if(k<0||k>=W.length-1||dir===arrival)continue
  const r=state.floors[k].stairs[j],box=landing(k,r,dir<0),p=mix(box[0],box[2],.5)
  const ok=traceTo(closest(p,loop(box)),p)
  links.push({k,dir,r,ok,next:ok?landing(k,r,dir>0):false})
 }
 return {n,j,entry:start===null&&root?cellPoint(root):null,paths,miss,tight,links}
}
function updateSpace(){
 const next=W.map((_,n)=>spatialFloor(n))
 if(next.length===spaces.length&&next.every((v,i)=>spaces[i]===v))return
 spaces=next;routes=[]
 const ground=0
 for(const j of [0,1]){
  const base=walkFloor(ground,j,null,0)
  routes.push(base)
  for(let link of base.links){
   let n=ground
   while(link){
    n+=link.dir
    const floor=walkFloor(n,j,link.next,-link.dir)
    routes.push(floor);link=floor.links[0]
   }
  }
 }
}
