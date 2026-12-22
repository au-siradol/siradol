import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import THREE from '../works/three-r160.min.js';
import {referenceModel,analyse} from '../works/core-v2/study.mjs';
import {trajectories,vectors,stressAxes,floorMotion} from '../works/core-v2/fields.mjs';
const close=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<tol,a+' vs '+b);
const m=referenceModel({H:3.55,t:.5,w:.43,P:400,ecc:.25,phi:1},true,true);
const r=analyse(m,1,'service'),g=r.g;
const synthetic=new Float64Array(r.u.length);
g.points.forEach(([x,y,z],i)=>{
 synthetic[6*i]=.08+.002*z;synthetic[6*i+2]=-.03-.002*x;
});
for(const fit of floorMotion({g,u:synthetic}))close(fit.theta,.002);
const axes=stressAxes({t:.5},{N:[0,0,500],x:[1,0,0],y:[0,0,1]});
close(axes[0].value,1);close(axes[1].value,-1);
close(axes[0].dir[2],Math.SQRT1_2);
const tracks=trajectories(r,2);
assert(tracks.length>100);
for(const {k,p,end,floor} of tracks){
 assert.equal(floor,2);
 const t=new THREE.Triangle(...g.elements[k].ids.map(i=>new THREE.Vector3(...g.points[i])));
 for(const a of [p,end]){
  const v=new THREE.Vector3(...a);
  assert(t.closestPointToPoint(v,new THREE.Vector3()).distanceTo(v)<1e-6);
 }
}
for(const [lc,q,d] of [['service',-16,1],['X',1,0],['Z',1,2],['live',-2,1],['pt',0,1]]){
 const data=lc==='service'?r:analyse(m,1,lc);
 const joints=vectors(data,'transfer'),base=vectors(data,'base');
 g.areas.forEach((A,k)=>close(joints.filter(v=>v.floor===k).reduce((s,v)=>s+v.v[d],0),A*q,1e-4));
 for(let i=0;i<3;i++)close(base.reduce((s,b)=>s+b.v[i],0),data.reaction[i],1e-6);
}
// Test the bundled view against real Three geometry and raycasting without WebGL.
const html=readFileSync(new URL('../works/structural-core-generation-v2.html',import.meta.url),'utf8');
const bindings={},listeners={},canvas={addEventListener:(n,f)=>listeners[n]=f,getBoundingClientRect:()=>({width:800,height:500,top:0,left:0})};
function get(id){
 if(!bindings[id])bindings[id]={value:'',style:{},dataset:{},parentElement:{},querySelector:s=>s==='canvas'?canvas:get(id+s)};
 return bindings[id];
}
const document={getElementById:get,body:{classList:{toggle(){}}}};
for(const [id,v] of Object.entries({Source:'box',Floor:'-1',Load:'service',Size:'1',P:'400',Ecc:'.25',Beta:'1',Phi:'1',Scale:'100',Family:'all',Field:'u'}))get('fem'+id).value=v;
class Worker{postMessage(){this.onmessage({data:r})}terminate(){}}
const src=html.split('// BEGIN GENERATED CORE V2')[1].split('// END GENERATED CORE V2')[0];
const mount=Function('THREE','document','Worker','setTimeout',src+';return studyView')(THREE,document,Worker,fn=>fn());
const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-16,16,10,-10,.01,100);
camera.position.set(0,50,9);camera.up.set(0,0,-1);camera.lookAt(0,0,9);camera.updateMatrixWorld();
const update=mount(scene,{},group=>group.clear(),()=>1,()=>{},camera);
update({P:{floorH:3.55,coreT:.43},slabT:.5,floors:[]},'shell',false);
for(const mode of ['mesh','N','M','u','paths','twist','transfer','base']){
 const f=get('femField');f.value=mode;f.onchange();
 assert(get('femReport').textContent.includes('visible shells'));
 scene.updateMatrixWorld();
 scene.traverse(obj=>{
  if(obj.geometry)for(const attr of Object.values(obj.geometry.attributes))assert(attr.array.every(Number.isFinite));
 });
 const point=mode==='base'?g.points[g.fixed[0]]:mode==='transfer'?g.points[vectors(r,'transfer')[0].i]:[0,14,9];
 const pos=new THREE.Vector3(...point).project(camera);
 const ev={clientX:(1+pos.x)*400,clientY:(1-pos.y)*250};
 listeners.pointerdown(ev);listeners.pointerup(ev);
 assert(get('femProbe').textContent.includes('node'),mode);
}
console.log('Passed: force balance, rotation fit, stress traces, eight Three.js views and probes');
// Full embedded UI integration using the real worker body and local Three.js.
const tabs=['model','plan','overlay','section','compare'].map(view=>({dataset:{view},setAttribute(){},click(){this.onclick()}}));
get('archTabs').querySelectorAll=()=>tabs;
get('archSvg').addEventListener=()=>{};
get('labRows').querySelectorAll=()=>[];
get('femLoad').selectedOptions=[{textContent:'service'}];
get('saveBefore').click=()=>get('saveBefore').onclick();
get('compareTab').click=()=>tabs[4].click();
const solver=JSON.parse(html.split('new Blob([')[1].split("],{type:'text/javascript'}")[0]);
class InlineWorker{
 constructor(){this.self={};Function('self','postMessage',solver)(this.self,data=>this.onmessage({data}))}
 postMessage(data){this.self.onmessage({data:structuredClone(data)})}
 terminate(){}
}
const app=Function('THREE','document','Worker','setTimeout',src+';return studyView')(THREE,document,InlineWorker,fn=>fn());
const api=Function(html.slice(html.indexOf('let numFloors ='),html.indexOf('const simContainer ='))+
 html.slice(html.indexOf('let drawingState;'),html.indexOf('const showStudy = studyView'))+';return drawingAPI')();
api.arm=()=>{};api.shell=()=>{};api.index=()=>0;
const refresh=app(scene,{},group=>group.clear(),()=>1,()=>{},camera,api);
get('femField').value='u';get('femFloor').value='-1';get('femSize').value='1.5';
refresh({P:{floorH:3.55,coreT:.43},slabT:.5,floors:[]},'shell',false);
get('labMenu').value='3';get('labMenu').onchange();
assert(get('labRows').innerHTML.includes('2.0 m'));
get('labCompare').onclick();
assert(get('archSvg').innerHTML.includes('BEFORE')&&get('archSvg').innerHTML.includes('AFTER'));
assert(!get('archSvg').innerHTML.includes('Min plate Y    —'));
get('labMenu').value='';get('labMenu').onchange();
assert.equal(get('femSource').value,'box');
assert(!get('femLoad').disabled);
console.log('Integrated experiment, comparison and restore passed');
