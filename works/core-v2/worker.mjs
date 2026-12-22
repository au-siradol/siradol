import {analyse} from './study.mjs';
import {evaluateLab} from './lab.mjs';
import {floorMotion} from './fields.mjs';
// Send only floor kinematics and the loaded slab triangles to the board.
function boardResponse(model,h,lc){
 const r=analyse(model,h,lc)
 if(!Number.isFinite(r.residual)||r.residual>1e-4)throw Error('No converged result')
 const {g,u}=r
 const floors=floorMotion(r).map(({dx,dz,theta,centre})=>({dx,dz,theta,centre}))
 if(lc!=='service')return {floors}
 return verticalResponse(r,model)
}
// Vertical motion is referenced to the closest point on the supporting
// wall at the underside of each slab. Interpolate along actual mesh edges.
function verticalResponse(r,model){
 const {g,u,transfer}=r
 const surfaces=model.floors.map(()=>[]),joints=surfaces.map(()=>[]),supports=surfaces.map(()=>[])
 const nodes=surfaces.map(()=>new Set()),wallNodes=new Set()
 for(const e of g.elements)if(!e.slab){
  const h=(e.floor+1)*model.H-model.t/2
  const ids=e.ids.filter(i=>Math.abs(g.points[i][1]-h)<1e-6)
  if(ids.length===2)supports[e.floor].push(ids)
  for(const i of e.ids)wallNodes.add(i)
 }
 for(const e of g.elements)if(e.slab)for(const i of e.ids){
  const [x,,z]=g.points[i],n=e.floor
  let best=Infinity,base=0
  for(const [a,b] of supports[n]){
   const [X,,Z]=g.points[a],dx=g.points[b][0]-X,dz=g.points[b][2]-Z
   const t=Math.max(0,Math.min(1,((x-X)*dx+(z-Z)*dz)/(dx*dx+dz*dz)))
   const d=(x-X-t*dx)**2+(z-Z-t*dz)**2
   if(d<best){best=d;base=(1-t)*u[6*a+1]+t*u[6*b+1]}
  }
  if(!Number.isFinite(best))throw Error('Missing support')
  surfaces[n].push([x,z,u[6*i+1]-base,u[6*i+1]])
  if(wallNodes.has(i)&&!nodes[n].has(i)){
   nodes[n].add(i);joints[n].push([x,z,transfer[6*i+1]])
  }
 }
 return {surfaces,joints}
}

self.onmessage=({data:{model,h,lc,screen,board}})=>{
 try{postMessage(board?boardResponse(model,h,lc):screen?evaluateLab(model,h):analyse(model,h,lc))}
 catch(e){postMessage({error:e.message})}
};
