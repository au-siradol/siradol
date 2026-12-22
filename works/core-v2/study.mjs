import {mesh} from './mesh.mjs';
import {solve} from './shell.mjs';
export function geometry(st){
 const xy=p=>[p.x,p.z];
 return {H:st.P.floorH,t:st.slabT,w:st.P.coreT,floors:st.floors.map(f=>({
   outline:f.verts.map(xy),wall:f.nodes.map(xy),holes:f.slots.map(s=>s.poly.map(xy))
 }))};
}
// Reference interpretation in metres. HIC drawings credited to Christian Kerez,
// 0439_HWOW_5_102_{Basement,Ground,First}_200.jpg, published 2023-02-04.
// Long axis mapped to Z. The raster coordinates below trace major wall turns,
// omitting short returns. Neither the scale nor stair clearances are surveyed.
export function referenceModel(base,cellar=false,box=false){
 const outline=[[-2.61,0],[2.61,0],[4.59,7.38],[4.59,11.07],[2.61,18.45],[-2.61,18.45],[-4.59,11.07],[-4.59,7.38]];
 const line=(x0,y0,pts)=>pts.map(([x,y])=>[+(9.18*(y-y0)/235).toFixed(3),+(18.45*(x-x0)/504).toFixed(3)]);
 const slot=(x,z,l)=>[[x,z],[x+1,z],[x+1,z+l],[x,z+l]];
 const floors=[
  {name:'Lower',outline,wall:line(172,190,[[172,190],[353,190],[490,190],[558,172],[676,190]]),
   holes:[slot(-1.35,7.2,4.1),slot(.35,7.2,4.1)]},
  {name:'Ground',outline,wall:line(166,189,[[166,182],[289,216],[270,158],[363,189],[490,189],[634,189],[670,189]]),
   holes:[slot(-1.35,12.2,4.55),slot(.35,12.2,4.55)]},
  {name:'First',outline,wall:line(168,192,[[168,192],[226,174],[306,214],[355,164],[417,164],[464,192],[632,192],[672,192]]),holes:[]}
 ];
 if(cellar)floors.unshift({name:'Cellar',cellar:true,box,outline,
  wall:[[0,0],[0,14],[0,15.2],[0,18.45]],doorSegment:1,
  holes:[slot(-1.35,1.05,4.95),slot(.35,1.05,4.95)]});
 return {...base,floors};
}
// Integrate linear shape functions on the loaded side of X=0 using
// barycentric coordinates. This preserves both resultant and first moment.
function halfWeights(p,sign){
 const v=[[1,0,0],[0,1,0],[0,0,1]],poly=[],w=[0,0,0];
 for(let i=0;i<3;i++){
  const j=(i+1)%3,a=sign*p[i][0],b=sign*p[j][0];
  if(a>=0)poly.push(v[i]);
  if(a*b<0)poly.push(v[i].map((r,k)=>r+(v[j][k]-r)*a/(a-b)));
 }
 for(let i=2;i<poly.length;i++){
  const [a,b,c]=[poly[0],poly[i-1],poly[i]];
  const fraction=Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]));
  for(let j=0;j<3;j++)w[j]+=fraction*(a[j]+b[j]+c[j]);
 }
 return w;
}
export function analyse(model,h,lc){
 const g=mesh(model,h);
 const {P=0,ecc=0,beta=1,phi=0}=model;
 if(!(P>=0&&P<=2000&&Math.abs(ecc)<=.4&&beta>=.1&&beta<=1&&phi>=0&&phi<=4))throw Error('Invalid study parameters');
 if(lc==='pt'&&!P)throw Error('Select a nonzero effective prestress');
 for(const el of g.elements)if(el.slab){
  el.beta=beta;
  if((lc==='service'||lc==='pt')&&!model.floors[el.floor].cellar){el.P=P;el.e=ecc*model.t}
 }
 // Effective modulus for sustained actions. The instantaneous live part
 // is superposed below with the original stiffness. No time stepping.
 const sustained=['service','self','dead','pt'].includes(lc);
 const E=1e7*Math.cbrt(38)/(1+(sustained?phi:0)),nu=.2;
 // Intensity in kN/m² of midsurface. The torsion case applies equal and
 // opposite horizontal forces at the extreme roof nodes as a 100 kNm couple.
 const roof=g.points.map((p,i)=>[i,p]).filter(([,p])=>Math.abs(p[1]-model.H*model.floors.length+model.t/2)<1e-6).sort((a,b)=>a[1][2]-b[1][2]);
 const [i,a]=roof[0],[j,b]=roof.at(-1),fx=100/(b[2]-a[2]);
 const r=solve(g,E,nu,(e,p)=>{
  if(e.slab&&(lc==='left'||lc==='right'))return halfWeights(p,lc==='left'?-1:1).map(w=>[0,-2*w,0]);
  const intensity={pt:0,self:25*e.t,dead:1.5,live:2,left:0,right:0,service:25*e.t+(e.slab?3.5:0),X:0,Z:0,T:0}[lc];
  const active=e.slab||lc==='self'||lc==='service';
  return [e.slab&&lc==='X'?1:0,active?-intensity:0,e.slab&&lc==='Z'?1:0];
 },lc==='T'?[[i,0,-fx],[j,0,fx]]:[]);
 if(lc==='service'&&phi){
  // With uniform modulus scaling the stress and reaction fields are
  // invariant. Subtract only the excess live-load displacements.
  const live=solve({...g,elements:g.elements.map(el=>({...el,P:0}))},E*(1+phi),nu,e=>[0,e.slab?-2:0,0]);
  for(let k=0;k<r.u.length;k++)r.u[k]-=phi*live.u[k];
  r.residual=Math.max(r.residual,live.residual);
 }
 const drift=(r.u[6*j]-r.u[6*i])/(b[2]-a[2]);
 return {g,...r,drift};
}
