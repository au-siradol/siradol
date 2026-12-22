import assert from 'node:assert/strict';
import {shell,solve} from '../works/core-v2/shell.mjs';
import {mesh} from '../works/core-v2/mesh.mjs';
const E=33e6,zero=()=>[0,0,0];
function check(name,a,b,tol=.05){
 const e=Math.abs(a-b)/Math.max(Math.abs(b),1e-12);
 console.log(name,a,b,'error %',100*e);
 assert(e<tol);
}
const p=[[0,0,0],[2,0,0],[.4,1,0]],S=shell(p,.2,E,.2);
const energy=u=>S.K.reduce((s,r,i)=>s+u[i]*r.reduce((v,k,j)=>v+k*u[j],0),0);
assert(Math.abs(energy(p.flatMap(([x,y])=>[1-3*y,2+3*x,5+y-2*x,1,2,3])))<1e-6);
check('constant curvature',energy(p.flatMap(([x])=>[0,0,x*x/2,0,-x,0])),E*.2**3/(12*.96),1e-8);
function beam(n,load){
 const g={points:[],elements:[],fixed:[]},m=n/4,id=(i,j)=>i*(m+1)+j;
 for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
  g.points.push([4*i/n,j/m,0]);if(!i)g.fixed.push(id(i,j));
  if(i&&j){
   const a=id(i-1,j-1),b=id(i,j-1),c=id(i,j),d=id(i-1,j);
   for(const ids of [[a,b,c],[a,c,d]])g.elements.push({ids,t:.1});
  }
 }
 const F=Array.from({length:m+1},(_,j)=>[id(n,j),load,(j===0||j===m?.5:1)/m]);
 const r=solve(g,E,0,zero,F);
 return F.reduce((s,[i,d,v])=>s+r.u[6*i+d]*v,0);
}
check('membrane',beam(8,0),4/(E*.1),1e-6);
for(const n of [8,16,32])check('cantilever '+n,beam(n,2),4**3/(3*E*.1**3/12));
const box=(x,z,w,l)=>[[x,z],[x+w,z],[x+w,z+l],[x,z+l]];
const make=(wall,holes=[])=>({outline:box(-4,0,8,12),wall,holes});
const building={H:3.55,t:.4,w:.32,floors:[make([[0,0],[1,6],[0,12]],[box(-2,3,1,4)]),make([[0,0],[-.5,4],[1,9],[0,12]])]};
for(const h of [2,1,.7]){
 const g=mesh(building,h);
 const r=solve(g,E,.2,e=>[0,e.slab?-1:0,0]);
 check('net slab load',r.reaction[1],188,1e-6);
 console.log(g.points.length,r.residual,Math.min(...r.u.filter((_,i)=>i%6===1)));
}
import {readFileSync} from 'node:fs';
import {geometry,analyse} from '../works/core-v2/study.mjs';
// Exercise the actual parametric generator without a WebGL context.
const html=readFileSync(new URL('../works/structural-core-generation-v2.html',import.meta.url),'utf8');
const params=Object.fromEntries(['floorH','coreT','slabT'].map(id=>[id,{value:html.split('id="'+id+'"')[1].match(/value="(.*?)"/)[1]}]));
params.slabAuto={checked:true};
const model=geometry(Function('document',html.slice(html.indexOf('let numFloors ='),html.indexOf('const simContainer =')).replace(/function refresh\(\) \{[^]*?\n        }/,'function refresh(){document.getElementById("slabT").value=computeState().slabT.toFixed(2)}')+';resolveAll(false);return computeState()')({getElementById:id=>params[id]}));
console.log(model.H,model.w,model.t);
let previous;
for(const h of [1.5,1,.7,.5]){
 console.time('default');
 const r=analyse(model,h,'service');
 console.timeEnd('default');
 const tip=Math.min(...r.u.filter((_,i)=>i%6===1));
 if(previous)check('mesh refinement',tip,previous);
 previous=tip;
 assert(r.residual<1e-6);
 console.log(h,r.g.points.length,r.g.areas,r.residual,Math.min(...r.u.filter((_,i)=>i%6===1)));
}
const cases={};
for(const lc of ['X','Z','T','self','dead','live','left','right','service']){
 const r=analyse(model,1,lc);cases[lc]=r;
 assert(r.residual<1e-6);
 assert(r.result.every(s=>[...s.N,...s.M].every(Number.isFinite)));
}
check('roof torque',cases.T.reaction[4],-100,1e-6);
for(const [a,b] of [['live',['left','right']],['service',['self','dead','live']]]){
 const combined=cases[a].u;
 const diff=combined.map((v,i)=>Math.abs(v-b.reduce((s,k)=>s+cases[k].u[i],0)));
 assert(Math.max(...diff)/Math.max(...combined.map(Math.abs))<1e-6);
}
const straight=[[0,0],[0,12]],L=[[0,0],[0,6],[3,6]],Z=[[-1,0],[-1,4],[1,8],[1,12]];
for(const wall of [straight,L,Z]){
 const single={...building,floors:[make(wall)]};
 const r=analyse(single,1,'X');
 assert(r.residual<1e-6);
 const mirror=structuredClone(r.g);
 for(const p of mirror.points)p[0]*=-1;
 const reflected=solve(mirror,1e7*Math.cbrt(38),.2,e=>[e.slab?-1:0,0,0]);
 assert(Math.max(...r.u.map((v,i)=>Math.abs(v*[-1,1,1,1,-1,-1][i%6]-reflected.u[i])))<1e-8);
}
assert.throws(()=>mesh({...building,floors:[make([[0,0],[0,12]],[box(-1,4,2,2)])]},1),/Cannot connect/);
// Clamped square, uniform unit pressure. ADINA Verification Manual A.25.
// Here use the classical clamped central deflection coefficient 0.00126.
function square(n){
 const g={points:[],fixed:[],elements:[]},id=(i,j)=>i*(n+1)+j;
 for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
  g.points.push([i/n,j/n,0]);
  if(!i||!j||i===n||j===n)g.fixed.push(id(i,j));
  if(i&&j){
   const a=id(i-1,j-1),b=id(i,j-1),c=id(i,j),d=id(i-1,j);
   for(const ids of [[a,b,c],[a,c,d]])g.elements.push({ids,t:.01});
  }
 }
 return solve(g,E,.2,()=>[0,0,1]).u[id(n/2,n/2)*6+2]*E*.01**3/(12*.96);
}
check('clamped square',square(20),.00126);
const bundled=JSON.parse(html.split('new Blob([')[1].split("],{type:'text/javascript'}")[0]);
const self={};
let answer;
Function('self','postMessage',bundled)(self,r=>{answer=r});
self.onmessage({data:{model,h:1,lc:'service'}});
assert.deepEqual(answer.u,cases.service.u);
console.log('Bundled worker matches source');
