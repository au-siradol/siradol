import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spans,openArea,measures,mountDrawings} from '../works/core-v2/drawings.mjs';
import {geometry,referenceModel,analyse} from '../works/core-v2/study.mjs';
const box=(x,z,w,h)=>[[x,z],[x+w,z],[x+w,z+h],[x,z+h]];
const outline=box(-4,0,8,12),wall=[[0,0],[0,12]],solids=[box(-.2,0,.4,12)],holes=[box(-3,2,1,4)];
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' vs '+b);
const f={outline,wall,solids,holes};
const a=measures(f);close(a.areas[0],41.6);close(a.areas[1],45.6);close(a.net,87.2);
close(openArea(outline,[...holes,...holes]),92);
close(openArea(outline,[box(-5,-1,2,2)]),95);
assert.deepEqual(spans(outline,holes,1,3),[[-4,-3],[-2,4]]);
assert.deepEqual(spans(outline,holes,0,-2.5),[[0,2],[6,12]]);
const html=readFileSync(new URL('../works/structural-core-generation-v2.html',import.meta.url),'utf8');
const controls={},listeners={},tabs=['model','plan','overlay','section','compare'].map(view=>({dataset:{view},setAttribute(){}}));
const get=id=>controls[id]??=( {dataset:{},value:'0',classList:{toggle(){}},querySelectorAll:()=>tabs,
 addEventListener:(type,fn)=>listeners[type]=fn,createSVGPoint:()=>({matrixTransform(){return this}}),getScreenCTM:()=>({inverse(){}}),setPointerCapture(){}});
globalThis.document={getElementById:get,body:{classList:{toggle(){}}}};
for(const id of ['floorH','coreT','slabT'])get(id).value=html.split('id="'+id+'"')[1].match(/value="(.*?)"/)[1];
get('coreT').max='1.5';get('slabAuto').checked=true;get('uniformPlate').checked=true;
const src=html.slice(html.indexOf('let numFloors ='),html.indexOf('const simContainer =')).replace(/function refresh\(\) \{[^]*?\n        }/,'function refresh(){drawingState=computeState();document.getElementById("slabT").value=drawingState.slabT.toFixed(2)}');
const bridge=html.slice(html.indexOf('let drawingState;'),html.indexOf('const showStudy = studyView'));
const {api,read}=Function('document',src+bridge+';resolveAll(false);return {api:drawingAPI,read:()=>drawingState}')(document);
api.shell=()=>{};api.arm=()=>{};
const ui=mountDrawings(api);
const scene=(model,ref=false,result=null)=>ui(model,ref,true,result,{settings:'default',load:'G+Q'});
const model=geometry(read());
scene(model,false,analyse(model,1,'service'));
tabs[1].onclick();
const svg=get('archSvg');
assert(svg.innerHTML.includes('data-kind="fold"'));
const saved=svg.innerHTML;
get('saveBefore').onclick();
const folds=api.handles(0).filter(h=>h.kind==='fold');
const evt={pointerId:1,button:0,clientX:300,clientY:200,target:{closest:()=>({dataset:{kind:'fold',index:'0'}})},preventDefault(){}};
listeners.pointerdown(evt);
listeners.pointermove({...evt,clientY:215});
listeners.pointerup(evt);
const edited=geometry(read());
assert.notDeepEqual(edited.floors[0].wall,model.floors[0].wall);
scene(edited,false,analyse(edited,1,'service'));
assert.notEqual(svg.innerHTML,saved);
tabs[4].onclick();
assert(svg.innerHTML.includes('BEFORE')&&svg.innerHTML.includes('AFTER'));
assert(svg.innerHTML.includes('Min plate Y'));
console.log(svg.innerHTML.match(/A  .*?m²     B  .*?m²/g));
for(const [j,m] of [edited,referenceModel(model),referenceModel(model,true,true)].entries()){
 scene(m,j!==0);
 for(const [i,f] of m.floors.entries()){
  const metrics=measures({...f,...api.solids(f,i,m.w,j!==0)});
  assert(metrics.areas);close(metrics.net,metrics.areas[0]+metrics.areas[1]);
  console.log(j,i,metrics.areas.map(v=>v.toFixed(2)),metrics.net.toFixed(2));
 }
 tabs[1].onclick();assert.equal(svg.innerHTML.includes('data-kind="fold"'),!j);
 tabs[2].onclick();assert(svg.innerHTML.includes('polyline'));
 tabs[3].onclick();
 for(const axis of [0,1]){
  get('archAxis').onchange({target:{value:axis}});
  for(const v of [100,500,900]){
   get('archCut').oninput({target:{value:v}});
   assert(svg.innerHTML.includes('S—S')&&!/NaN|undefined/.test(svg.innerHTML));
  }
 }
}
console.log('Architectural drawings passed');
scene(referenceModel(model),true);get('saveBefore').onclick();
scene(referenceModel(model,true,true),true);
tabs[4].onclick();
assert(svg.innerHTML.includes('no matching level'));
get('archLevel').value='1';get('archLevel').onchange();
assert(svg.innerHTML.includes('BEFORE    /    Lower')&&svg.innerHTML.includes('AFTER    /    Lower'));
console.log('Matched lower level across cellar variants');
