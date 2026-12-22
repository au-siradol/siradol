import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {mountLab} from '../works/core-v2/lab-ui.mjs';
import {experiment,trials,rankLab} from '../works/core-v2/lab.mjs';
import {analyse} from '../works/core-v2/study.mjs';
const html=readFileSync(new URL('../works/structural-core-generation-v2.html',import.meta.url),'utf8');
const src=html.slice(html.indexOf('let numFloors ='),html.indexOf('const simContainer ='));
const bridge=html.slice(html.indexOf('let drawingState;'),html.indexOf('const showStudy = studyView'));
const api=Function(src+bridge+';return drawingAPI')();
const bundled=JSON.parse(html.split('new Blob([')[1].split("],{type:'text/javascript'}")[0]);
const bindings={},statuses=[],selections=[];
const el=id=>bindings[id]??={selectedOptions:[{textContent:'load'}],value:'',set textContent(s){this.text=s;if(id==='labStatus')statuses.push(s)},querySelectorAll(){return []}};
Object.entries({Size:'1',Load:'live',P:'200',Beta:'1',Ecc:'.25',Phi:'0',Source:'design'}).forEach(([k,v])=>el('fem'+k).value=v);
let screens=0;
const run=()=>({
 terminate(){},
 postMessage(data){
  const self={};
  Function('self','postMessage',bundled)(self,r=>{
   if(r.error)throw Error(r.error);
   if(data.screen)screens++;
   this.onmessage({data:r});
  });
  self.onmessage({data});
 }
});
const lab=mountLab({api,el,run,show:(m,data,waiting)=>{if(m&&!waiting)selections.push({m,data})}});
for(const [i,t] of trials.entries()){
 const [a,b]=experiment(i);
 assert.equal(a.t,b.t);assert.equal(a.w,b.w);assert.equal(a.H,b.H);
 assert.notDeepEqual(a.floors,b.floors);
 el('labMenu').value=String(i);el('labMenu').onchange();
 assert.equal(el('femLoad').value,t[1]);assert(el('labRows').innerHTML.includes('data-pick="1"'),statuses.at(-1));
 const selected=selections.at(-1);
 assert.deepEqual(selected.m,b);assert(selected.data.residual<1e-5);
 console.log('Pair',i+1,t[0],selected.data.g.points.length);
}
el('labMenu').value='search';el('labMenu').onchange();
console.log(screens,statuses.at(-1),el('labRows').innerHTML);
assert.equal(screens,25);
assert.equal((el('labRows').innerHTML.match(/data-pick/g)||[]).length,3);
assert.equal(lab.locked(),true);
lab.reset();
assert.equal(el('femSource').value,'design');assert.equal(el('femLoad').value,'live');assert.equal(el('femP').value,'200');
assert(!lab.locked());
console.log('Lab passed');
// Check the three finalists selected by the implementation on a finer mesh.
const {variants,evaluateLab}=await import('../works/core-v2/lab.mjs');
const finalists=[...el('labRows').innerHTML.matchAll(/ · (\d+)<\/button>/g)].map(x=>+x[1]);
for(const id of finalists){
 const row=variants().find(r=>r.id===id);
 const a=evaluateLab(row.model,1),b=evaluateLab(row.model,.7);
 const drift=['mm','rotation','joint'].map(k=>Math.abs(b[k]/a[k]-1));
 console.log(id,'refinement %',drift.map(x=>(x*100).toFixed(2)));
 assert(drift.every(x=>x<.05));
}
