const fs=require('fs'),vm=require('vm'),sharp=require('sharp'),assert=require('assert/strict');
const out=__dirname+'/../../studies/Leca/',web=process.argv.includes("--web"),W=web?390:1440,H=web?844:900;
const a={},buttons=[];
function elem(){return {style:{},clientWidth:W,clientHeight:H,dataset:{},append(o){if(o.className==='stn')buttons.push(o)},addEventListener(){},setAttribute(){},classList:{add(){},toggle(){}}}}
const list=['solid','explode'].map(l=>({...elem(),dataset:{l}}));
global.window=global;global.document={getElementById:id=>a[id]??=elem(),createElementNS:elem,createElement:elem,querySelectorAll:q=>q==='[data-l]'?list:[]};
let tick,frame,reduced=true;
const events={};global.addEventListener=(key,fn)=>events[key]=fn;global.matchMedia=()=>({matches:reduced});global.devicePixelRatio=1;global.ResizeObserver=class{observe(){}};
global.requestAnimationFrame=f=>tick=f;
a.view=elem();
a.view.getContext=type=>type!=='2d'?null:{createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(img){frame=Buffer.from(img.data)}};
function webPage(){
 const index=fs.readFileSync(__dirname+'/../../index.html','utf8');
 const group=index.split('<section aria-labelledby="promenade">')[1].split('</section>')[0];
 assert(group.includes('works/castelvecchio.html')&&group.includes('works/leca.html'));
 assert(index.includes('[aria-labelledby="promenade"] a'));
 const page=fs.readFileSync(__dirname+'/../leca.html','utf8');
 const read=url=>fs.readFileSync(__dirname+'/../'+url.split('?')[0]);
 for(const match of page.matchAll(/(?:href|src)="([^"]+)"/g))assert(read(match[1]).length);
 for(const id of ['prev','next','tLine','tRoute','tAxo','tExisting','tPlan','tPolygon','rockStyle','view','stations','stnName'])assert(page.includes('id="'+id+'"'));
 assert(page.includes('src="leca/preview.webp"'));
 const parts=[...page.matchAll(/<script defer src="([^"]+)"><\/script>/g)];
 assert.equal(parts.length,3);
 assert(parts[2][1].startsWith('leca/runtime.js?v='));
 const source=['shell','model','canvas','light','viewer'].map(n=>read('leca/'+n+'.js').toString());
 assert(source.every(s=>read(parts[2][1]).includes(s)));
 return page.replace(/<script defer src="([^"]+)"><\/script>/g,(_,src)=>'<script>'+read(src)+'</script>');
}
let html=(web?webPage():fs.readFileSync(out+'Leca-Offline.html','utf8')).replace('1000/Math.max','2400/Math.max');
const compare=process.argv.includes('--rocks');
if(compare)html=html.replace('const half=Math.max(size.y,size.x/eye.aspect)*.57;', 'const half=12;orbit.target.set(-1,0,-1);axo.position.copy(orbit.target).addScaledVector(dir,400);orbit.update();');
if(process.argv.includes('--photos'))html=html.replace('renderer.setAnimationLoop(now=>{',`globalThis.photo=(x,y,z,u,h,v,f)=>{
  go(11);show=false;refresh();eye.position.set((x-725)/4.04,y,(z-250)/4.04);
  eye.lookAt((u-725)/4.04,h,(v-250)/4.04);eye.fov=f;eye.updateProjectionMatrix();
 };renderer.setAnimationLoop(now=>{`);
assert(!html.includes('<script src='));
for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInThisContext(m[1]);
function save(name){tick(1e6);assert(frame);if(web)return;return sharp(frame,{raw:{width:W,height:H,channels:4}}).png().toFile(name)}
(async()=>{
 if(process.argv.includes('--photos')){
  for(const c of [[958,3.2,246,853,-1.2,292,51],[932,3,258,857,-1.25,283,51],[863,2.4,243,780,-1.4,335,45],[819,1.3,208,804,-.54,245,53],[941,3,235,846,-1.4,289,42],[946,2.4,274,850,-1.25,292,48],[888,2.2,234,776,-1.45,342,42],[923,2.7,243,844,-1.1,289,54]]){
   global.photo(...c);await save('/tmp/lev8/cam'+c[0]+'.png')
  }
  return
 }
 if(compare){
  for(const value of ['faceted','fractured','rounded','layered']){
   a.rockStyle.onchange({target:{value}});await save('/tmp/lev7/rock-'+value+'.png')
  }
  return
 }
 await save(out+'Axonometric.png');assert.equal(buttons.length,14);assert(a.poster.hidden);
 for(const [i,b] of buttons.entries()){
  b.onclick();await save('/tmp/le'+(i+2)+'.png');assert(a.stnName.textContent.startsWith((i+1)+'.'));
 }
 assert.equal(a.rockStyle.value,'fractured');const rocks=new Set();
 buttons[11].onclick();
 for(const value of ['fractured','faceted','rounded','layered','fractured']){
  a.rockStyle.onchange({target:{value}});await save('/tmp/lev7/'+value+'.png');
  assert(a.stnName.textContent.startsWith('12.'));
  rocks.add(require('crypto').createHash('sha256').update(frame).digest('hex'));
 }
 assert.equal(rocks.size,4);
 buttons[13].onclick();
 a.tRoute.onclick();assert(a.stations.hidden&&!a.prev.disabled&&!a.next.disabled);
 a.prev.onclick();tick(1e6);assert(a.stations.hidden&&a.stnName.textContent.startsWith('13.'));
 a.tRoute.onclick();a.next.onclick();tick(1e6);
 list[1].onclick();tick(1e6);assert(!a.tAxo.hidden&&a.stnName.textContent.startsWith('14.'));
 list[0].onclick();events.keydown({key:'Escape'});assert(a.tAxo.hidden);
 a.tRoute.onclick();assert(a.stations.hidden);a.tRoute.onclick();assert(!a.stations.hidden);
 buttons[0].onclick();a.tAxo.onclick();await save(out+'Route.png');
 const pos=buttons.map(b=>b.style.transform.match(/[-.0-9]+/g).map(Number));
 pos.forEach(([x,y],i)=>{
  assert(!buttons[i].hidden&&x>=10&&x<=W-10&&y>=10&&y<=H-10);
  for(const [u,v] of pos.slice(0,i))assert(Math.hypot(x-u,y-v)>=24);
 });
 a.tPlan.onclick();await save(out+'Plan.png');assert(!a.tAxo.hidden);
 a.tPlan.onclick();assert(a.tAxo.hidden);
 a.tPolygon.onclick();await save(out+'Polygon.png');const poly=frame;
 a.tPolygon.onclick();tick(1e6);assert(!poly.equals(frame));
 a.tExisting.onclick();a.tPolygon.onclick();tick(1e6);assert(poly.equals(frame));
 a.tPolygon.onclick();tick(1e6);
 list[1].onclick();await save(out+'Exploded.png');
 a.tLine.onclick();await save(out+"Line.png");a.tExisting.onclick();tick(1e6);
 a.tExisting.onclick();a.tLine.onclick();list[0].onclick();reduced=false;
 buttons[0].onclick();tick(0);a.next.onclick();tick(performance.now()+650);tick(1e6);
 assert(a.stnName.textContent.includes('Entrance ramp'));a.prev.onclick();tick(1e6);assert(a.stnName.textContent.includes('Coastal pavement'));console.log('Fourteen views, mode switches and animated navigation passed')
})();
