import {referenceModel,analyse} from './study.mjs';
import {floorMotion} from './fields.mjs';
const labBase={H:3.55,t:.50,w:.43};
const straight=[[0,0],[0,18.45]];
const bent=d=>[[0,0],[d,4.25],[0,9.225],[-d,14.2],[0,18.45]];
function prototype(wall,voids=false){
 const floors=referenceModel(labBase).floors.map((f,i)=>({
  name:f.name,outline:f.outline,wall:structuredClone(wall),holes:voids?f.holes:[]
 }));
 return {...labBase,floors};
}
export const trials=[
 ['Straight wall','X','How much lateral movement does one bend prevent?','Straight','One bend'],
 ['Single fold','T','Keep one bend and shift its position along the wall.','Centred','Off centre'],
 ['Multiple folds','X','Keep peak offset fixed. Compare two and four turns.','Two turns','Four turns'],
 ['Shallow vs deep','T','How does depth affect rotation under the same roof couple?','0.6 m','2.0 m'],
 ['Aligned walls','service','What changes when the middle wall is aligned with its neighbours?','Alternating','Aligned'],
 ['Offset walls','service','Shift only the middle wall. Compare plate deflection and joint forces.','In line','Offset 0.8 m'],
 ['Asymmetric plate','service','Shift the perimeter while keeping gross area constant.','Centred','Shifted 0.8 m'],
 ['Stair openings','service','Remove the same two pairs of openings from an otherwise identical stack.','Solid','Openings'],
 ['Kerez plan study','service','Compare a repeated centreline with the interpreted wall on each published plan.','Straight','Interpreted']
];
export function experiment(index){
 const one=[[0,0],[1.6,9.225],[0,18.45]],zig=bent(1.35);
 let a,b;
 switch(index){
  case 0:a=prototype(straight);b=prototype(one);break;
  case 1:a=prototype(one);b=prototype([[0,0],[1.6,5],[0,18.45]]);break;
  case 2:a=prototype([[0,0],[1.35,4.25],[-1.35,14.2],[0,18.45]]);
   b=prototype([[0,0],[1.35,3],[-1.35,7],[1.35,11.45],[-1.35,15.45],[0,18.45]]);break;
  case 3:a=prototype(bent(.6));b=prototype(bent(2));break;
  case 4:a=prototype(zig);a.floors[1].wall=bent(-1.35);b=prototype(zig);break;
  case 5:a=prototype(zig);b=prototype(zig);b.floors[1].wall=zig.map(([x,z])=>[x+.8,z]);break;
  case 6:a=prototype(zig);b=prototype(zig);for(const f of b.floors)f.outline=f.outline.map(([x,z])=>[x+.8,z]);break;
  case 7:a=prototype(straight);b=prototype(straight,true);break;
  case 8:a=prototype(straight,true);b=referenceModel(labBase);break;
  default:throw Error('Unknown experiment');
 }
 return [a,b];
}
// Two independent folds outside a protected straight run. Keep stair slots,
// wall and slab thicknesses, plate boundaries and floor heights fixed.
export function variants(){
 const out=[];
 for(const depth of [.45,1.15,1.85])for(const ratio of [-1.05,-.5,.5])for(const flip of [false,true]){
  const m=prototype(straight,true);
  m.floors.forEach((f,k)=>{
   const d=depth*(flip&&k===1?-1:1);
   f.wall=[[0,0],[d,2.1],[ratio*d,4.8],[0,6.65],[0,18.45]];
  });
  out.push({id:out.length+1,model:m,depth,ratio,flip});
 }
 return out;
}
export function response(r){
 const theta=Math.max(...floorMotion(r).map(m=>Math.abs(m.theta)))*1000;
 let max=0,vertical=0,force=0;
 for(let i=0;i<r.g.points.length;i++){
  max=Math.max(max,Math.hypot(...r.u.subarray(i*6,i*6+3))*1000);
  vertical=Math.max(vertical,Math.abs(r.u[i*6+1])*1000);
  force=Math.max(force,Math.hypot(...r.transfer.subarray(i*6,i*6+3)));
 }
 return {theta,max,vertical,force};
}
// For ranking only, distribute vertical nodal actions over a fixed length
// in Z. Sample the same 0.1 m stations on every mesh. Normalised Gaussian
// kernel (sigma 1.5 m) gives a comparison in kN/m, not a local design stress.
export function transferEnvelope(r){
 const sigma=1.5,den=sigma*Math.sqrt(2*Math.PI);
 let high=0;
 for(const {ids} of floorMotion(r)){
  const points=ids.filter(i=>Math.abs(r.transfer[i*6+1])>1e-5);
  for(let k=0;k<=185;k++){
   let q=0;
   for(const i of points){
    const s=(r.g.points[i][2]-.1*k)/sigma;
    q+=r.transfer[6*i+1]*Math.exp(-.5*s*s)/den;
   }
   high=Math.max(high,Math.abs(q));
  }
 }
 return high;
}
export function evaluateLab(model,h){
 const g=analyse(model,h,'service'),gravity=response(g),torque=response(analyse(model,h,'T'));
 return {mm:gravity.vertical,rotation:torque.theta,joint:transferEnvelope(g),
  volume:(-g.load[1]-3.5*g.g.areas.reduce((s,v)=>s+v,0))/25};
}
// All five objectives are minimised. Retain non-dominated rows and select
// distinct representatives with normalised, explicit design priorities.
export function rankLab(rows){
 if(rows.length<3)throw Error('Too few feasible solutions');
 const keys=['mm','rotation','joint','volume','imbalance'];
 
 const front=rows.filter(a=>!rows.some(b=>keys.every(k=>b[k]<=a[k])&&keys.some(k=>b[k]<a[k])));
 const span=keys.map(k=>{const a=front.map(r=>r[k]);return [Math.min(...a),Math.max(...a)]});
 const weights=[[.38,.36,.21,.025,.025],[.08,.08,.04,.76,.04],[.08,.08,.04,.04,.76]];
 const chosen=[];
 for(const w of weights){
  const score=r=>keys.reduce((s,k,i)=>s+w[i]*(r[k]-span[i][0])/(span[i][1]-span[i][0]||1),0);
  const pool=front.filter(r=>!chosen.includes(r));
  if(!pool.length)break;
  chosen.push(pool.sort((a,b)=>score(a)-score(b)||a.id-b.id)[0]);
 }
 return {front,chosen};
}
