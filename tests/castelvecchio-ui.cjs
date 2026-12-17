// Exercise the built page with a small software canvas and no network.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('works/castelvecchio.html','utf8');
assert.match(html,/href="corbusier\/promenade.css\?v=20261216b"/);
assert.deepEqual([...html.matchAll(/<button [^>]*?(?:id|data-l)="([^"]+)"/g)].map(m=>m[1]),
 ['tRoute','prev','next','tAxo','tExisting','solid','explode','tLine']);
assert.equal(html.match(/class="pro"/g).length,2);
const a={},buttons=[],listeners={};
function element(){
 return {style:{},clientWidth:320,clientHeight:400,dataset:{},
  append(o){if(o.className==='stn')buttons.push(o)},addEventListener(){},
  setAttribute(k,v){this[k]=String(v)},classList:{add(){},toggle(){}}};
}
const looks=['solid','explode'].map(l=>({...element(),dataset:{l}}));
global.window=global;
global.document={getElementById:id=>a[id]??=element(),createElementNS:element,createElement:element,querySelectorAll:q=>q==='[data-l]'?looks:[]};
global.addEventListener=(k,fn)=>listeners[k]=fn;
global.matchMedia=()=>({matches:true});global.devicePixelRatio=1;global.ResizeObserver=class{observe(){}};
let tick;
global.requestAnimationFrame=f=>tick=f;
a.view=element();
a.view.getContext=t=>t!=='2d'?null:{createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};
for(const m of html.matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g))
 vm.runInThisContext(m[1]?fs.readFileSync('works/'+m[1],'utf8'):m[2]);
tick(1);
assert.equal(a.poster.hidden,true);
assert.ok(a.prev.disabled&&a.next.disabled&&a.tAxo.hidden);
a.tRoute.onclick();tick(2);
assert.equal(buttons.length,23);
for(let i=0;i<23;i++){
 a.next.onclick();
 assert.ok(a.stnName.textContent.startsWith((i+1)+'. '));
 assert.equal(a.tAxo.hidden,false);
 if(i===14){
  const label=a.stnName.textContent;
  for(const b of [looks[1],a.tExisting,a.tLine,looks[0],a.tLine,a.tExisting]){
   b.onclick();tick(3);
   assert.equal(a.stnName.textContent,label);
   assert.equal(a.stnName.hidden,false);
  }
 }
}
a.next.onclick();assert.ok(a.tAxo.hidden);
buttons[0].onclick();a.prev.onclick();assert.ok(a.tAxo.hidden);
buttons[8].onclick();listeners.keydown({key:'Escape'});assert.ok(a.tAxo.hidden);
buttons[5].onclick();a.tAxo.onclick();a.tRoute.onclick();
assert.ok(a.stations.hidden&&a.next.disabled);
console.log('Promenade UI passed: 23 stations, both looks, visibility switches, overview and Escape');
