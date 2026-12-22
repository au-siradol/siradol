import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {referenceModel,analyse} from '../works/core-v2/study.mjs';
import {solve} from '../works/core-v2/shell.mjs';
const html=readFileSync(new URL('../works/structural-core-generation-v2.html',import.meta.url),'utf8');
const props={H:3.55,t:.5,w:.43};
const peak=r=>Math.min(...r.u.filter((_,i)=>i%6===1))*1000;
const near=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<tol, a+' vs '+b);
// Uniform straight tendon action on a unit-width 4 m strip clamped at X=0.
// nu=0. Shortening is -PL/EA. Constant curvature is Pe/EI.
for(const e of [-.025,0,.025]){
 const E=33e6,t=.1,P=300,L=4;
 const g={points:[[0,0,0],[L,0,0],[0,0,1],[L,0,1]],fixed:[0,2],
  elements:[[0,1,2],[2,1,3]].map(ids=>({ids,t,P,e}))};
 const r=solve(g,E,0,()=>[0,0,0]);
 for(const i of [1,3]){
  near(r.u[6*i],-P*L/(E*t),1e-10);
  near(r.u[6*i+1],P*e*L**2/(2*E*t**3/12),1e-10);
 }
}
const ref=referenceModel(props,true,true);
const coarse=(lc,p={})=>analyse({...ref,...p},1.5,lc);
const pt=coarse('pt',{P:400,ecc:.25}),regular=coarse('service'),combined=coarse('service',{P:400,ecc:.25});
const creep=coarse('service',{phi:2}),live=coarse('live');
near(pt.reaction[1],0,.0001);
for(let i=0;i<regular.u.length;i++){
 near(combined.u[i],regular.u[i]+pt.u[i],1e-8);
 near(creep.u[i],regular.u[i]*3-live.u[i]*2,1e-8);
}
assert(peak(coarse('service',{beta:.35}))<peak(regular));
// Check incidence at wall/slab seams including interrupted basement wall.
for(const [k,e] of regular.g.elements.entries()){
 if(e.slab)continue;
 const q=e.ids.map(id=>regular.g.points[id]);
 if(e.floor===0){
  const c=[0,1,2].map(d=>q.reduce((s,p)=>s+p[d]/3,0));
  assert(!(Math.abs(c[0])<1e-8&&c[2]>14&&c[2]<15.2&&c[1]<2.1));
 }
}
const seam=(g)=>{
 const edges=new Set();
 for(const el of g.elements.filter(e=>e.slab))el.ids.forEach((a,k)=>{
  const b=el.ids[(k+1)%3];edges.add([a,b].sort().join(','));
 });
 for(const e of g.elements.filter(e=>!e.slab))e.ids.forEach((a,k)=>{
  const b=e.ids[(k+1)%3],y=g.points[a][1];
  if(Math.abs(y-g.points[b][1])>1e-7||!y)return;
  if(Math.abs((y+props.t/2)/props.H-Math.round((y+props.t/2)/props.H))<1e-7)
    assert(edges.has([a,b].sort().join(',')),'unshared wall/plate edge');
 });
};
for(const [cellar,box] of [[false,false],[true,false],[true,true]]){
 const model=referenceModel({...props,P:400,ecc:.25},cellar,box);
 let prev;
 for(const h of [1.5,1,.7,.5]){
  const r=analyse(model,h,'service');seam(r.g);
  console.log({cellar,box,h,minYmm:peak(r),residual:r.residual});
  if(prev&&h<=.7)assert(Math.abs(peak(r)/prev-1)<.05);
  prev=peak(r);
 }
}
const code=JSON.parse(html.split('new Blob([')[1].split("],{type:'text/javascript'}")[0]);
const self={};let answer;
Function('self','postMessage',code)(self,r=>answer=r);
self.onmessage({data:{model:{...ref,P:400,ecc:.25},h:1.5,lc:'service'}});
assert.deepEqual(answer.u,combined.u);
console.log('Prestress, creep, seams, reference mesh refinement and embedded worker passed.');
