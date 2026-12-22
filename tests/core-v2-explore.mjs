import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {foldModel,foldArt,sampleFold} from '../works/core-v2/explore.mjs';
import {analyse} from '../works/core-v2/study.mjs';
const html=readFileSync(new URL('../works/structural-core-generation-v2.html',import.meta.url),'utf8');
const bundle=html.split('// BEGIN GENERATED CORE V2')[1].split('// END GENERATED CORE V2')[0];
const samples=JSON.parse(bundle.split('studyView.explore=enter=>startExplore(')[1].split(',enter);')[0]);
let max=0;
for(const count of [1,2])for(let step=-16;step<=16;step++){
 const m=foldModel(step,count),s=samples[count][step+16];
 if(step%8===0)assert.equal(JSON.stringify(s),JSON.stringify(sampleFold(m,analyse(m,1.5,'X'))));
 assert(s.roof>0&&s.roof<=samples[1][16].roof);
 for(const push of [0,1]){
  const {flat,axon}=foldArt(m,s,push);
  for(const svg of [flat,axon]){
   assert(!/NaN|Infinity|undefined/.test(svg));
   for(const [,line] of svg.matchAll(/points="([^"]+)"/g))for(const coords of line.split(' ')){
    const [x,y]=coords.split(',').map(Number);
    assert(x>=0&&x<=440&&y>=0&&y<=328,coords);
   }
  }
 }
 max++;
}
const els={},get=id=>els[id]??={setAttribute(k,v){this[k]=v},style:{},focus(){},setPointerCapture(){},createSVGPoint(){return {matrixTransform(){return this}}},getScreenCTM(){return {inverse(){}}}};
const document={body:{classList:{toggle(){}}},getElementById:get};
const enter=Function('document',bundle+';return studyView.explore')(document);
let selected;
enter(m=>{selected=m});
const drag=get('foldDrag'),initial=get('foldPlan').innerHTML;
drag.onpointerdown({button:0,pointerId:1,clientX:200,clientY:195.5});
drag.onpointerup();
assert.notEqual(initial,get('foldPlan').innerHTML);
get('detailLink').onclick();assert.deepEqual(selected,foldModel(10,1));
get('detailLink').onclick();get('moreFold').onclick();get('detailLink').onclick();
assert.deepEqual(selected,foldModel(10,2));
get('detailLink').onclick();get('pushWall').onclick();
assert.equal(get('foldBar').style.width,'0%');
get('foldReset').onclick();assert.equal(get('foldPlan').innerHTML,initial);
drag.onkeydown({key:'ArrowUp',preventDefault(){}});assert.equal(drag['aria-valuenow'],-1);
console.log(max,'load states, projection bounds, drag, keyboard, release, reset and analysis handoff passed');
