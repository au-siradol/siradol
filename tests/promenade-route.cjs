// Run from the repository root with Playwright, Chrome and THREE_ROOT pointing
// at the local three@0.160.0 package. SHOTS optionally saves the rendered views.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const errors=[];
try {
const p=await browser.newPage({viewport:{width:960,height:700}});
p.setDefaultTimeout(30000);
p.on('pageerror',e=>errors.push(e.message));
await p.route('**/*',async r=>{
 const url=new URL(r.request().url());
 if(!['cdn.jsdelivr.net','localhost'].includes(url.hostname))return r.abort();
 const file=url.hostname==='cdn.jsdelivr.net'?path.join(process.env.THREE_ROOT,url.pathname.split('0.160.0/')[1]):path.join(process.cwd(),url.pathname);
 if(!fs.existsSync(file))return r.fulfill({status:404});
 return r.fulfill({path:file,headers:{'Access-Control-Allow-Origin':'*'}})
});
for(const f of ['carpenter-center','villa-savoye','villa-la-roche','villa-vpro']){
 await p.setViewportSize({width:960,height:700});
 await p.goto('http://localhost/works/'+f+'.html');
 await p.waitForFunction(()=>window.lc?.ready&&lc.line);
 await p.click('#tRoute');await p.click('#tLine');
 const checks=await p.evaluate(async f=>{
   const T=await import('three'),{GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
   const gl=(await new GLTFLoader().loadAsync('corbusier/'+f+'.glb')).scene;
   const ray=new T.Raycaster(),up=new T.Vector3(0,1,0),dn=up.clone().negate(),meshes=[],hits=[],line=lc.line;
   gl.updateMatrixWorld(true);
   gl.traverse(o=>{if(o.isMesh){o.material.side=T.DoubleSide;meshes.push(o)}});
   for(let i=0;i<line.segs;i++){
     const q=line.curve.getPointAt(i/line.segs),d=line.curve.getPointAt((i+1)/line.segs).sub(q);
     ray.far=d.length();ray.set(q,d.normalize());
     for(const h of ray.intersectObjects(meshes,false))hits.push([h.object.name,...h.point.toArray().map(n=>+n.toFixed(2))]);
     ray.set(q,dn);ray.far=.62;
     if(!ray.intersectObjects(lc.pickable,false).length)hits.push(['floor',q.x,q.y,q.z]);
     ray.set(q,up);ray.far=1.3;
     const h=ray.intersectObjects(meshes,false)[0];
     if(h)hits.push(['head '+h.object.name,q.x,q.y,q.z]);
   }
   return {hits:hits.slice(0,6),n:line.segs,stops:lc.stations.map(s=>+s.p.y.toFixed(2))}
 },f);
 console.log(f,JSON.stringify(checks));if(checks.hits.length)errors.push(f+' collisions');
 if(f==='carpenter-center')assert.ok(Math.abs(checks.stops[3]-8)<0.01);
 if(f==='villa-vpro'){
   await p.click('#garden');
   assert.equal(await p.getAttribute('#garden','aria-pressed'),'true');
 }
 for(const [w,h,mode] of [[960,700,'desktop'],[390,844,'phone'],[320,640,'small'],[390,844,'exploded']]){
   await p.setViewportSize({width:w,height:h});
   if(mode==='exploded'){await p.click('[data-l="explode"]');await p.waitForFunction(()=>lc.getEx()===1)}
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const pairs=await p.evaluate(()=>{
     const dots=[...document.querySelectorAll('.stn:not([hidden])')].map(x=>x.getBoundingClientRect()),pairs=[];
     dots.forEach((a,i)=>dots.slice(i+1).forEach((b,j)=>{if(Math.hypot(a.x-b.x,a.y-b.y)<20)pairs.push([i+1,i+j+2])}));
     return pairs;
   });
   assert.ok(await p.locator('.stn:not([hidden])').count());
   if(pairs.length)errors.push([f,mode,pairs]);
   if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,f+'-'+mode+'.png')});
 }
}
assert.deepEqual(errors,[]);
}finally{await browser.close()}
})()
