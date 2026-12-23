import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=name=>readFileSync(new URL('../works/'+name,import.meta.url),'utf8')
const src=read('core-v2/board.js').replace('// VIEWER INSERT',()=>read('core-v2/viewer.js'))
assert.ok(read('structural-core-generation-v2.html').includes(src))
const tiles=Array.from({length:6},()=>({parentElement:{setAttribute(k,v){this[k]=v}}})),nodes={},events={}
const root={append(){},querySelectorAll(){return tiles},querySelector(k){
 return nodes[k]??={style:{},offsetWidth:240,offsetHeight:85,getBoundingClientRect:()=>({left:0,top:0,width:840,height:640}),setAttribute(k,v){this[k]=v},classList:{add(){},remove(){},toggle(){}},setPointerCapture(){},getScreenCTM(){return {inverse(){return {}}}},showModal(){this.open=true},close(){this.open=false}}
},addEventListener(k,fn){events[k]=fn}}
const document={getElementById:()=>({attachShadow:()=>root,content:{cloneNode(){}}})}
class Point{constructor(x,y){this.x=x;this.y=y}matrixTransform(){return this}}
let frame
Function('document','DOMPoint','requestAnimationFrame',src)(document,Point,fn=>frame=fn)
const stage=nodes['#stage'],click=act=>events.click({target:{closest:()=>({dataset:{act}})}})
const views=()=>tiles.map(t=>t.innerHTML)
const check=()=>{for(const svg of [stage.innerHTML,...views()])assert.ok(svg.length>100&&!/NaN|Infinity|undefined/.test(svg))}
const start=views()
assert.equal(nodes['#viewerButtons'].innerHTML.match(/<button/g).length,1)
assert.doesNotMatch(nodes['aside'].innerHTML,/↗/)
check()
if(process.env.WALL_PREVIEW){
 const fs=await import('node:fs')
 fs.writeFileSync('/tmp/one-check.svg','<svg xmlns="http://www.w3.org/2000/svg" width="1320" height="800"><rect width="1320" height="800" fill="white"/><svg width="770" height="800" viewBox="'+stage.viewBox+'">'+stage.innerHTML+'</svg>'+views().map((s,i)=>'<svg x="'+(770+270*(i%2))+'" y="'+(200*Math.floor(i/2))+'" width="270" height="194" viewBox="-32 -71 264 142">'+s+'</svg>').join('')+'</svg>')
}
function drag(h,x,y){
 const before=stage.innerHTML
 stage.onpointerdown({target:{closest:()=>({dataset:{h}})},button:0,pointerId:8,clientX:0,clientY:0,preventDefault(){}})
 stage.onpointermove({pointerId:8,clientX:x,clientY:y})
 frame();check()
 assert.notEqual(stage.innerHTML,before)
}
const up=()=>stage.onpointerup({pointerId:8})
const still=stage.innerHTML
stage.onpointerdown({target:{closest:()=>null},button:0,pointerId:1,clientX:0,clientY:0,preventDefault(){}})
stage.onpointermove({pointerId:1,clientX:100,clientY:60});frame();stage.onpointerup({pointerId:1})
assert.notEqual(stage.innerHTML,still)
click('explode');assert.doesNotMatch(stage.innerHTML,/data-h=/);click('mode:Wall');drag('1',-7,2)
for(const [i,value] of views().entries())assert.notEqual(value,start[i],'view '+(i+1)+' should refresh while dragging')
assert.equal(tiles[0].parentElement['data-changed'],'true')
assert.equal(tiles[3].parentElement['data-changed'],'true')
up()
assert.ok(tiles.every(t=>t.parentElement['data-changed']==='false'))
click('undo');assert.deepEqual(views(),start)
for(let i=0;i<6;i++){click('zoom:'+i);assert.equal(tiles[i].parentElement['aria-pressed'],'true');assert.ok(stage.innerHTML.includes('data-h'));click('close')}
click('plan')
for(const [mode,h] of [['Wall','2'],['Slab','5'],['Stair','move1'],['Stair','from0'],['Stair','to1'],['Services','1'],['View','0']]){
 click('mode:'+mode);drag(h,3,4);up()
}
for(const act of ['mode:Stair','wide','thin','reverse','mode:Services','mode:Wall','add','remove','less','less','less','reset']){click(act);check()}
assert.deepEqual(views(),start)
console.log('Board: linked views before pointerup, zoom, undo, 5 tools, floors and reset passed.')

// Use the local Three implementation for projection, meshes and ray intersections.
// Only the WebGL drawing surface and browser events are simulated.
import THREE from '../works/three-r160.min.js'
const host=nodes['#webgl'],listeners={},bindings={}
const canvas={style:{},addEventListener(n,f){if(n==="pointerdown")listeners[n]=f},getBoundingClientRect:()=>({left:0,top:0,width:840,height:640})}
Object.assign(host,{clientWidth:840,clientHeight:640,style:{},append(){},removeEventListener(name,fn){bindings[name]?.delete(fn)},releasePointerCapture(){},
 getBoundingClientRect:canvas.getBoundingClientRect,addEventListener(name,fn){(bindings[name]??=new Set()).add(fn);listeners[name]??=fn}})
let scene,camera,ready
class Renderer {
 shadowMap={}
 domElement=canvas
 setSize(){} setPixelRatio(){}
 render(s,c){scene=s;camera=c;camera.updateMatrixWorld(true)}
}
const env={devicePixelRatio:1}
Function('THREE','window',read('orbit-controls-r160.js'))(THREE,env)
const Controls=env.OrbitControls
class Observer {observe(){}}
const frames=[]
function flush(){let n=0;while(frames.length){assert(++n<500);frames.shift()()}}
const win={THREE:{...THREE,WebGLRenderer:Renderer},OrbitControls:Controls,addEventListener(k,cb){ready=cb}}
const rawSolver=JSON.parse(read('structural-core-generation-v2.html').split('new Blob([')[1].split("],{type:'text/javascript'}")[0])
const solver={},cases=[]
let result
Function('self','postMessage',rawSolver)(solver,d=>result=d)
class TestWorker {
 terminate(){}
 postMessage(data){
  solver.onmessage({data})
  assert.ok(result?.floors||result?.surfaces,result?.error)
  if(data.lc==='service'){
   for(const [n,surface] of result.surfaces.entries()){
    const forces=result.joints[n].reduce((sum,p)=>sum+p[2],0)
    let area=0
    for(let k=0;k<surface.length;k+=3){
     const [a,b,c]=surface.slice(k,k+3)
     area+=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2
    }
    assert.ok(Math.abs(forces+area*(25*data.model.t+3.5))<.001,'vertical joint equilibrium')
    assert.ok(surface.every(p=>p.every(Number.isFinite)))
    assert.ok(surface.some(p=>Math.abs(p[2]-p[3])>1e-9),'support movement removed')
    assert.ok(surface.some(p=>Math.abs(p[2])<1e-10),'zero at support')
   }
  }
  cases.push(data.lc)
  this.onmessage({data:result})
 }
}
Function('Worker','setTimeout','clearTimeout','document','window','devicePixelRatio' ,'ResizeObserver','requestAnimationFrame','DOMPoint',src)(TestWorker,cb=>frames.push(cb),()=>{},document,win,1,Observer,cb=>frames.push(cb),Point)
ready();flush()
assert.ok(camera.isPerspectiveCamera)
assert.ok(camera.getFocalLength()>75&&camera.getFocalLength()<120)
const orbitDrag=()=>{
 const old=camera.position.clone()
 for(const [name,x] of [['pointerdown',12],['pointermove',138],['pointerup',138]]){
  for(const f of bindings[name])f({pointerId:85,pointerType:'mouse',button:0,clientX:x,clientY:x/3,pageX:x,pageY:x/3,preventDefault(){}})
  flush()
 }
 assert.ok(camera.position.distanceTo(old)>1,'OrbitControls must rotate on pointer drag')
}
orbitDrag();click('fit');flush()

const meshes=()=>scene.children.find(c=>c.isGroup).children
const knobs=()=>meshes().filter(c=>c.geometry.type==='SphereGeometry')
assert.equal(knobs().length,0)
const parts=kind=>meshes().filter(m=>m.isMesh&&m.userData.part?.kind===kind)
assert.equal(parts('Wall').length,3)
assert.ok(parts('Wall').every(m=>m.material.color.getHex()===0xffdb87))
assert.equal(meshes().filter(m=>m.isLineSegments).length,0)
assert.equal(parts('Floor').length,3)
const studio=scene.children.find(o=>o.children.some(m=>m.material?.isShaderMaterial))
assert.equal(studio.children.length,3)
assert.ok(studio.children.every(m=>camera.layers.test(m.layers)))
assert.ok(camera.position.y>96&&camera.getWorldDirection(new THREE.Vector3()).y<-.25,'top handles must be visible from above')
for(const m of parts('Wall')){
 const shader={uniforms:{},...THREE.ShaderLib.lambert}
 m.material.onBeforeCompile(shader)
 assert.equal(shader.uniforms.spans.value.length,11)
 assert.equal(shader.uniforms.flights.value.length,2)
 assert.equal(shader.uniforms.widths.value.x===0,m.userData.part.level===2)
 assert.ok(shader.fragmentShader.includes('wallGap'))
}
for(const floor of parts('Floor')){
 const wall=parts('Wall').find(m=>m.userData.part.level===floor.userData.part.level)
 floor.geometry.computeBoundingBox();wall.geometry.computeBoundingBox()
 const {min,max}=floor.geometry.boundingBox
 assert.ok(Math.abs((max.y-min.y)*18.45/200-.30)<1e-6)
 assert.ok(Math.abs(min.y-wall.geometry.boundingBox.max.y)<1e-5)
 // A closed solid has exactly two triangles at each welded edge.
 const counts=new Map(),pos=wall.geometry.attributes.position
 const key=i=>[pos.getX(i),pos.getY(i),pos.getZ(i)].map(x=>Math.round(x*1e4)).join(',')
 for(let i=0;i<pos.count;i+=3)for(let j=0;j<3;j++){
  const pair=[key(i+j),key(i+(j+1)%3)].sort().join('|')
  counts.set(pair,(counts.get(pair)||0)+1)
 }
 assert.ok([...counts.values()].every(n=>n===2),'open or duplicated wall edge')
}
console.log('Three sealed wall meshes, 300 mm slabs and aligned soffits passed')
const envelopes=()=>meshes().filter(m=>m.name==='stair-clearance')
assert.equal(envelopes().length,0)
click('forces');flush()
assert.equal(envelopes().length,0)
click('concrete');flush()
assert.equal(envelopes().length,0)
click('explode');flush();orbitDrag();click('fit');flush()
assert.equal(envelopes().length,0)
const solids=()=>meshes().filter(m=>m.isMesh&&m.geometry.type==='ExtrudeGeometry'&&!m.name)
assert.ok(solids().every(m=>m.material.transparent&&m.material.opacity<1))
click('forces');flush();assert.equal(envelopes().length,0)
click('concrete');flush()
click('explode');flush()
assert.equal(envelopes().length,0)
assert.ok(solids().every(m=>!m.material.transparent))
click('explode');flush()
assert.equal(knobs().length,0)
selectAt(new THREE.Vector3(5,90+14,0))
assert.equal(knobs().length,7)
function screen(p){const u=p.clone().project(camera);return {clientX:(1+u.x)*420,clientY:(1-u.y)*320,pointerId:2}}
const pos=knobs()[1].position.clone()
listeners.pointerdown({...screen(pos),button:0,stopPropagation(){},preventDefault(){}})
listeners.pointermove(screen(pos.clone().add(new THREE.Vector3(-5,0,8))));flush()
assert.ok(knobs()[1].position.distanceTo(pos.clone().add(new THREE.Vector3(-5,0,8)))<1e-6)
views().forEach((v,i)=>assert.notEqual(v,start[i]))
listeners.pointerup({pointerId:2});flush()
for(const act of ['undo','concrete','mode:Slab','mode:Stair','mode:Services','mode:View','forces','fit','less','plan','plan','reset']){
 click(act);flush()
 for(const obj of meshes())assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite))
}
assert.deepEqual(views(),start)
console.log('Studio viewer: perspective drag on the selected wall updated affected diagrams, modes and mesh positions verified.')

assert.ok(nodes['#context'].hidden)
assert.doesNotMatch(nodes['#viewerButtons'].innerHTML,/concrete|forces/i)
assert.equal(parts('Stair').length,4)
assert.equal(meshes().filter(m=>m.name==='landing-guard').length,4)
for(const guard of meshes().filter(m=>m.name==='landing-guard')){
 assert.equal(guard.material.transparent,false)
 assert.equal(guard.material.color.getHex(),parts('Wall')[0].material.color.getHex())
 assert.equal(guard.material.onBeforeCompile,parts('Wall')[0].material.onBeforeCompile)
 const shader={uniforms:{},...THREE.ShaderLib.lambert}
 guard.material.onBeforeCompile(shader)
 assert.ok(shader.fragmentShader.includes('wallGap'))
 assert.equal(guard.geometry.type,'ExtrudeGeometry')
 assert.ok(guard.geometry.attributes.position.count>=36)
}
for(const flight of parts('Stair')){
 assert.equal(flight.material.color.getHex(),0xc8c8c8)
 const pos=flight.geometry.attributes.position
 // 17 separate horizontal treads, with open risers.
 for(let j=0;j<17;j++){
  const heights=Array.from({length:36},(_,i)=>pos.getY(j*36+i))
  assert.ok(Math.abs(Math.max(...heights)-Math.min(...heights)-.045*200/18.45)<1e-5)
  assert.ok(Math.abs(Math.max(...heights)-flight.userData.part.level*32-(j+1)*32/18)<1e-5)
 }
}
const basePlate=()=>parts('Base')[0]
assert.equal(parts('Base').length,1)
basePlate().geometry.computeBoundingBox()
assert.ok(Math.abs(basePlate().geometry.boundingBox.max.y)<1e-5)
assert.ok(Math.abs(basePlate().geometry.boundingBox.min.y+.3*200/18.45)<1e-5)
click('explode');flush()
assert.equal(basePlate().position.y,0)
assert.ok(!meshes().some(m=>m.name==='landing-guard'))
for(const m of parts('Stair'))if(!m.userData.target&&m.geometry.attributes.position.count>24)assert.equal(m.geometry.attributes.position.count,36)
const context=nodes['#context']
function selectAt(p){
 const event={...screen(p),button:0,stopPropagation(){},preventDefault(){}}
 listeners.pointerdown(event)
 listeners.pointerup({...event,type:'pointerup'})
 flush()
}
selectAt(new THREE.Vector3(-62,32,22))
assert.ok(context.hidden)
assert.deepEqual(knobs().map(m=>m.userData.handle),['edge1','edge2','edge5','edge6'])
assert.ok(knobs().every(m=>m.position.y===32))
assert.doesNotMatch(src,/floors\.(pop|push)\(|btn\('(more|less)'/)
assert.doesNotMatch(context.innerHTML,/\+ Floor|data-act="more"/)
const openings=meshes().filter(m=>m.name==='stair-opening')
assert.equal(openings.length,4)
const cut=openings.find(m=>m.userData.part.level===1&&m.userData.part.index===1)
cut.geometry.computeBoundingBox()
selectAt(cut.localToWorld(cut.geometry.boundingBox.getCenter(new THREE.Vector3())))
assert.match(context.innerHTML,/Auto-place/)
assert.match(context.innerHTML,/Stair · Floor 2/)
for(const id of ['from1','move1','to1']){
 const grip=meshes().find(m=>m.userData.handle===id).position
 const {min,max}=cut.geometry.boundingBox
 assert.ok(Math.abs(grip.y-(min.y+cut.position.y))<.05)
 assert.ok(Math.min(Math.abs(grip.x-min.x),Math.abs(grip.x-max.x),Math.abs(grip.z-min.z),Math.abs(grip.z-max.z))<.001)
}
click('wide');flush()
assert.match(nodes['#viewerButtons'].innerHTML,/Undo/)
assert.doesNotMatch(context.innerHTML,/Undo/)
const blank={clientX:12,clientY:16,button:0,pointerId:1}
listeners.pointerdown(blank);listeners.pointerup({...blank,type:'pointerup'});flush()
assert.match(context.innerHTML,/Reset/)
assert.equal(context.hidden,false)
click('undo');flush()
selectAt(new THREE.Vector3(5,90+14,0))
assert.match(context.innerHTML,/Auto-Fold Floor/)
assert.ok(knobs().every(m=>!m.userData.handle.startsWith('edge')))
assert.doesNotMatch(context.innerHTML,/Auto-Fold All/)
const floors=()=>[0,1,2].map(i=>{click('level:'+i);flush();return views()[1].split('<path fill-rule')[i+1].split('stroke-width="1.5"')[0].split('<path d=').at(-1)})
const original=floors()
click('level:1');click('auto');flush()
const one=floors()
assert.equal(one[0],original[0]);assert.notEqual(one[1],original[1]);assert.equal(one[2],original[2])
click('undo');flush();assert.deepEqual(floors(),original)
click('reset');flush();assert.ok(context.hidden)
console.log('3D picking and context menus passed')
const baseCamera=camera.position.clone(),baseDirection=camera.getWorldDirection(new THREE.Vector3())
function dragMass(id,x,z){
 const mesh=meshes().find(m=>m.userData.handle===id)
 assert.ok(mesh,'missing mass handle '+id)
 const point=mesh.position.clone()
 listeners.pointerdown({...screen(point),button:0,stopPropagation(){},preventDefault(){}})
 listeners.pointermove(screen(point.add(new THREE.Vector3(x,0,z))));flush()
 listeners.pointerup({type:'pointerup',pointerId:2});flush()
}
for(let i=0;i<6;i++){
 const el=tiles[i].parentElement
 click('zoom:'+i);flush()
 assert.equal(el['aria-pressed'],'true')
 assert.equal(stage.hidden,'')
 assert.ok(camera.isPerspectiveCamera)
 assert.ok(camera.position.distanceTo(baseCamera)<.001)
 assert.equal(parts('Wall').length,3)
 assert.ok(nodes['#viewerButtons'].innerHTML.includes('Explode'))
 assert.match(nodes['#viewerButtons'].innerHTML,/data-act="close"[^>]*>← Model/)
 assert.doesNotMatch(nodes['#layerTools'].innerHTML,/level:|Undo|Align below|method|[?]/)
 if(i>0)assert.equal(nodes['#layerTools'].innerHTML,'')
 assert.equal(el.onpointerenter,undefined)
 if(i<2)assert.ok(parts('Wall').every(m=>!m.material.transparent))
 assert.ok(parts('Wall').every(m=>m.userData.body&&m.receiveShadow))
 assert.ok(parts('Wall').some(m=>m.material.color.getHex()===0xffdb87))
 if(i>=3){
  assert.ok(parts('Wall').every(m=>m.material.transparent))
  assert.equal(parts('Wall').filter(m=>m.material.opacity>.4).length,1)
 }
 if(i>=4)assert.equal(meshes().filter(m=>m.name===(i===4?'isovist':'clear-view')&&m.renderOrder>0).length,2)
 if(i>=4){
  assert.equal(knobs().filter(m=>m.userData.handle!=null).length,2)
  assert.equal(meshes().filter(m=>m.name==='ink-perimeter').length,2)
  assert.ok(parts('Floor').some(m=>m.material.opacity<.1))
  assert.ok(!meshes().some(m=>m.name==='outlook-rays'))
 }
 const prev=views()
 const id=['1','edge5','1','1','1','1'][i]
 dragMass(id,i===2?2:1,i===2?0:2)
 assert.notEqual(views()[i],prev[i],'no status update '+i)
 if(i>=4){
  assert.notEqual(views()[9-i],prev[9-i])
  assert.deepEqual(views().slice(0,4),prev.slice(0,4))
  const moved=views()
  click('zoom:'+(9-i));flush();assert.deepEqual(views(),moved)
  click('zoom:'+i);flush()
 }
 click('undo');flush();assert.deepEqual(views(),prev)
 if(i===2){
  assert.equal(parts('Services').length,6)
  assert.ok(parts('Services').every(m=>!m.material.transparent))
  assert.ok(parts('Stair').every(m=>!m.visible))
  const spaces=envelopes()
  assert.equal(spaces.length,4)
  for(const m of spaces){
   m.geometry.computeBoundingBox()
   assert.ok(Math.abs(m.geometry.boundingBox.max.y-m.geometry.boundingBox.min.y-54)<.00001)
   assert.ok(m.material.transparent)
   const path=m.geometry.parameters.shapes.getPoints()
   assert.ok(path[0].x<0&&path[0].y===path[1].y)
   assert.ok(path[3].x>path[2].x&&path[3].y===path[2].y)
  }
  assert.ok(parts('Services').every(m=>m.material.color.getHex()===0x59baff))
  const shafts=j=>parts('Services').filter(m=>m.userData.part.index===j).map(m=>[m.position.x,m.position.z])
  const tops=knobs().filter(m=>m.userData.handle!=null)
  assert.equal(tops.length,2)
  assert.ok(tops.every(m=>m.position.y>96))
  assert.ok(parts('Services').every(m=>m.geometry.type==='BoxGeometry'))
  const initial=[shafts(0),shafts(1)]
  for(const j of [0,1]){
   dragMass(String(j),j?12:-6,0)
   assert.notDeepEqual(shafts(j),initial[j])
   assert.deepEqual(shafts(1-j),initial[1-j])
   assert.ok(shafts(j).every(([x,z])=>x===shafts(j)[0][0]&&z===shafts(j)[0][1]))
   click('undo');flush()
   assert.deepEqual(shafts(j),initial[j])
   assert.equal(views()[2],prev[2])
  }
 }
 for(const obj of meshes())assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite))
 if(i%2)events.keydown({key:'Escape'})
 else click('close')
 flush()
 assert.doesNotMatch(nodes['#viewerButtons'].innerHTML,/← Model/)
 assert.equal(el['aria-pressed'],'false')
 assert.ok(camera.position.distanceTo(baseCamera)<.001)
}
win.document=document
const stepFrame=now=>frames.splice(0).forEach(fn=>fn(now))
click('explode');stepFrame(1);stepFrame(271)
let wall=parts('Wall')[2]
assert.ok(Math.abs(wall.position.y-58)<.001)
assert.ok(wall.material.opacity<1&&wall.material.opacity>.34)
assert.ok(camera.getWorldDirection(new THREE.Vector3()).distanceTo(baseDirection)<.00001)
click('explode');stepFrame(272);stepFrame(410)
assert.ok(parts('Wall')[2].position.y<58&&parts('Wall')[2].position.y>0)
stepFrame(900);flush()
assert.equal(parts('Wall')[2].position.y,0)
click('zoom:3');flush();click('explode');stepFrame(910);stepFrame(1450);flush()
assert.equal(parts('Wall')[2].position.y,116)
assert.equal(tiles[3].parentElement['aria-pressed'],'true')
click('zoom:5');flush()
assert.equal(parts('Wall')[2].position.y,116)
assert.equal(tiles[5].parentElement['aria-pressed'],'true')
click('zoom:5');flush();assert.equal(parts('Wall')[2].position.y,116)
click('explode');stepFrame(1460);stepFrame(2000);flush()
delete win.document

win.oneWallWorkerURL='memory'
click('zoom:0');flush()
for(const c of ['X','T','Z']){click('load:'+c);flush()}
assert.deepEqual(cases,['Z','service','X','T'])
assert.match(nodes['#studyNote'].textContent,/rigid/)
if(process.env.WALL_PREVIEW){
 const fs=await import('node:fs')
 fs.writeFileSync('/tmp/solved-views.svg','<svg xmlns="http://www.w3.org/2000/svg" width="540" height="760"><rect width="540" height="760" fill="white"/>'+views().map((s,i)=>'<svg x="'+270*(i%2)+'" y="'+190*Math.floor(i/2)+'" width="270" height="190" viewBox="-32 -71 264 142">'+s+'</svg>').join('')+'</svg>')
}
click('zoom:1');flush()
assert.match(nodes['#navigation'].textContent,/Relative movement/);assert.equal(meshes().filter(m=>m.name==='gravity-slab').length,3)
for(const m of meshes().filter(m=>m.name==='gravity-slab')){
 assert.equal(m.geometry.attributes.normal.count,m.geometry.attributes.color.count)
 assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite))
 assert.ok(m.geometry.attributes.normal.array.some((v,i)=>i%3===1&&Math.abs(v)<.01))
}
click('close');flush()
win.document=document
for(const i of [0]){
 click('zoom:'+i);click('play')
 const tick=now=>frames.splice(0).forEach(fn=>fn(now))
 const sample=()=>i===0?parts('Floor')[2].geometry.attributes.position.array.join():meshes()[0].position.z
 tick(10);const before=sample();tick(45)
 assert.notEqual(sample(),before)
 click('play');flush()
 const paused=sample()
 tick(100);assert.equal(sample(),paused)
 click('play');tick(160);tick(190)
 assert.notEqual(sample(),paused)
 events.keydown({key:'Escape'});flush()
 assert.equal(frames.length,0)
}
console.log('6 single-mass overlays, 3D drag, undo, reversible explode, play/pause and Escape passed')

// Move a wall across a flight, then verify both the displacement and the clearance.
const probe=src.replace('// Studio perspective viewer.',readFileSync(new URL('./core-v2-occupancy.js',import.meta.url),'utf8')+`
 for(const id of [1,2,5,6]){
  const before=structuredClone(state),limits=plateLimits()
  editPlate(id,[2,1],before)
  if(P.some((p,j)=>len(sub(p,j===id?add(before.plate[j],[2,1]):before.plate[j]))>1e-6))throw Error('Corner '+id+' '+$('#notice').textContent)
  editPlate(id,[500,500],before)
  if(checkPlate(P,limits)||!$('#notice').textContent)throw Error('Plate limit')
  state=before;sync()
 }
 const props=foldInfo()
 if(!props.some(q=>q.bend==='Concave')||!props.some(q=>q.bend==='Convex')||!props.every(q=>q.width>0))throw Error('Shared fold')
 const box=[[0,0],[10,0],[10,10],[0,10]]
 const v=isovist([5,5],box,[])
 const clippedFloor=visibleFloor(v,[[[1,2],[3,2],[3,4],[1,4]],[[7,8],[8,7],[9,8],[8,9]]])
 if(Math.abs(clippedFloor.floorArea-94*metre**2)>1e-7)throw Error('Colour crossed a stair opening')
 if(Math.abs(v.area-100*metre**2)>1e-7||Math.abs(v.degrees-360)>1e-6)throw Error('Open isovist')
 const clipped=isovist([5,5],box,[[[7,3],[8,3],[8,7],[7,7]]])
 if(Math.abs(clipped.degrees-270)>1e-5||Math.abs(clipped.area-79*metre**2)>1e-6)throw Error('Occluded fan')
 for(const wall of W)if(Math.abs(homes(wall).reduce((a,p)=>a+area2D(p),0)+area2D(wallOutline(wall))-area2D(P))>.0001)throw Error('Area balance')
 updateSpace()
 if(routes.some(r=>r.miss.length)||routes.length!==2*W.length)throw Error('Initial landing access')
 for(const space of spaces){
  const m2=space.runs.reduce((sum,run)=>sum+2*run[2]*metre*metre,0)
  if(Math.abs(m2-space.totals[0]-space.totals[1])>1e-6)throw Error('Zone area balance')
 }
 if(axisProjection([0,0],[200,0],'T')!==0||axisProjection([0,0],[200,0],'Z')!==0||axisProjection([0,0],[200,0],'X')!==1)throw Error('Axis projection')
 if(routes.some(r=>!!r.entry!==(r.n===0)))throw Error('Cellar arrival')
 const originalShafts=state.floors.map(fl=>fl.shafts[0])
 state.floors.forEach((fl,i)=>fl.shafts[0]=[80+i*3,-28])
 if(shaftBreak()!==2)throw Error('Pairwise overlap is insufficient')
 state.floors.forEach((fl,i)=>fl.shafts[0]=originalShafts[i])
 const studyCheck=studyModel()
 for(let i=0;i<W.length-1;i++)for(const [j,r] of state.floors[i].stairs.entries()){
  const open=slabOpening(r),ratio=1-len(sub(open[0],open[1]))/len(sub(r.from,r.to))
  const rises=Math.round(ratio*treads)
  if(wallHeight-rises*32/stairSteps<clearance||wallHeight-(rises+1)*32/stairSteps>=clearance)throw Error('Opening limits')
  if(Math.abs(studyCheck.floors[i].holes[j][0][0]-(open[0][0]-100)*metre)>1e-7)throw Error('FE opening mismatch')
 }
 const savedShaft=L.shafts[1]
 L.shafts[1]=[127,9];updateSpace()
 if(!serviceClash(level,L.shafts[1]))throw Error('Shaft across a landing went undetected')
 if(shaftBox([0,0]).some(p=>p.some(x=>Math.abs(x)!==2.5)))throw Error('Shaft not centred')
 if(!routes.some(r=>r.miss.length))throw Error('Blocked landing went undetected')
 L.shafts[1]=savedShaft;updateSpace()
 const tipEnd=F[0],original=tipEnd[1],share=frontage(F)[0][1]
 tipEnd[1]+=1
 if(frontage(F)[0][1]!==share+1||frontage(F)[1][0]!==share+1)throw Error('Frontage division')
 tipEnd[1]=original
 if(state.floors.some((fl,i)=>fl.shafts.some(p=>serviceClash(i,p))))throw Error('Default shaft clash')
 if(!restraint([[0,0],[80,0],[200,0]]).parallel||!restraint([[0,0],[80,20],[200,0]]).concurrent||restraint([[0,0],[80,0],[80,25],[200,25]]).concurrent)throw Error('Plan restraints')
 for(let i=0;i<2;i++)for(let j=0;j<2;j++){
  const r=state.floors[i].stairs[j]
  if(!stairTest(i,j,r)(0,0))throw Error('Unexpected clash at rest')
  for(const key of ['from','to','move']){
   const q=moveFlight(r,key,[2,j?3:-3])
   if(Math.abs(len(sub(q.from,q.to))-len(sub(r.from,r.to)))>1e-8)throw Error('Tread depth changed')
   for(const k of ['from','to']){
    const expected=key==='move'?add(r[k],[2,j?3:-3]):r[k]
    if(k!==key&&len(sub(q[k],expected))>1e-8)throw Error('Pivot or centre drift')
   }
  }
 }
 for(const j of [0,1]){
  const a=state.floors[0].stairs[j],b=state.floors[1].stairs[j]
  if(!sharedFloorClear(0,a,b))throw Error('Shared landing rejected')
  const shift=(r,x,y=0)=>moveFlight(r,'move',[x,y])
  if(sharedFloorClear(0,shift(a,1),b))throw Error('Landing shortened')
  if(sharedFloorClear(0,a,shift(b,-15)))throw Error('Upper flight across opening')
  if(stairTest(0,j,a)(15,0)||stairTest(1,j,b)(-15,0))throw Error('Translation through stair access')
  if(!sharedFloorClear(0,a,shift(b,2)))throw Error('Clear landing rejected')
  if(sharedFloorClear(0,shift(a,18),{...b,to:add(b.to,[0,10])}))throw Error('Angled crossing accepted')
  if(!overlaps(stairBox(a),stairBox({...a,width:a.width/2})))throw Error('Containment missed')
 }
 console.log('Shared landing, both travel directions, shifted and rotated flights passed')
 const flight=state.floors[1].stairs[1]
 const old=flight.from.slice()
 F.splice(4,0,[153,12])
 sync()
 if(stairTest(1,1,flight)(0,0))throw Error('Expected a collision')
 if(!avoidWalls()||!stairTest(1,1,flight)(0,0))throw Error('Flight not clear')
 if(len(sub(old,flight.from))===0)throw Error('Flight not moved')
 // Studio perspective viewer.`)
Function('document','DOMPoint','requestAnimationFrame',probe)(document,Point,fn=>frame=fn)
console.log('Stair moved clear of the edited wall')

// Exercise the WebGL thumbnail path as well as the SVG fallback above.
const copies=[],renders=[],drawn=[],mainFrames=[]
let contexts=0
class SharedRenderer extends Renderer{
 constructor(){super();contexts++}
 getPixelRatio(){return 2}
 getViewport(v){return v}
 setViewport(){}
 setScissor(){}
 setScissorTest(flag){this.preview=flag}
 render(s,c){
  const groups=s.children.filter(o=>o.isGroup)
  assert.equal(groups.filter(o=>o.visible).length,1)
  if(!this.preview){super.render(s,c);mainFrames.push(c);return}
  assert.ok(mainFrames.length,'primary view must paint first')
  assert.ok(c.isOrthographicCamera&&!studio.children.some(m=>c.layers.test(m.layers)))
  const parts=groups.find(o=>o.visible).children
  assert.ok(!parts.some(m=>m.material.isShadowMaterial))
  renders.push(parts.some(o=>o.userData.borrowed&&o.material.isMeshLambertMaterial&&groups[0].children.some(m=>m.geometry===o.geometry)))
  if(parts.some(o=>['isovist','clear-view'].includes(o.name))){
   for(const surface of parts.filter(o=>o.name==='isovist')){
    surface.geometry.computeBoundingBox()
    assert.ok(Math.abs(surface.geometry.boundingBox.min.y-32.055)<1e-4)
    assert.equal(surface.geometry.boundingBox.min.y,surface.geometry.boundingBox.max.y)
   }
   const floors=groups[0].children.filter(o=>o.userData.body&&o.userData.part.kind==='Floor')
   assert.equal(floors.length,3)
   assert.equal(floors.filter(o=>parts.some(p=>p.geometry===o.geometry)).length,1)
   const stairs=groups[0].children.filter(o=>o.userData.body&&o.userData.part.kind==='Stair')
   assert.equal(stairs.length,4)
   for(const stair of stairs){
    assert.ok(parts.some(p=>p.geometry===stair.geometry))
    stair.geometry.computeBoundingBox()
    assert.equal(stair.geometry.boundingBox.min.y,32*stair.userData.part.level)
   }
   assert.equal(c.position.x,0);assert.equal(c.position.z,0);assert.equal(c.up.z,-1)
   assert.ok(c.position.y>48+300)
  }
  if(parts.some(m=>m.name==='support-trace'))assert.equal(parts.filter(m=>m.name==='stair-clearance').length,4)
  drawn.push(parts.map(o=>o.name))
 }
}
Object.assign(canvas,{width:1680,height:1280})
for(const k of Object.keys(listeners))delete listeners[k]
for(const k of Object.keys(bindings))delete bindings[k]
tiles.forEach(({parentElement},i)=>Object.assign(parentElement,{
 classList:{add(){},remove(){}},append(el){el.slot=i}
}))
document.createElement=()=>({style:{},remove(){},setAttribute(){},offsetWidth:80,clientWidth:240,clientHeight:180,
 getContext(){return {clearRect(){},drawImage:()=>copies.push(this.slot)}}})
win.THREE.WebGLRenderer=SharedRenderer
Function('Worker','setTimeout','clearTimeout','document','window','devicePixelRatio','ResizeObserver','requestAnimationFrame','DOMPoint',src)(TestWorker,cb=>frames.push(cb),()=>{},document,win,2,Observer,cb=>frames.push(cb),Point)
ready();flush()
assert.equal(contexts,1)
assert.deepEqual([...new Set(copies)].sort(),[0,1,2,3,4,5])
assert.ok(drawn.some(a=>a.includes('gravity-slab')))
assert.ok(drawn.some(a=>a.includes('isovist')))
assert.ok(drawn.some(a=>a.includes('clear-view')))
assert.ok(renders.filter(Boolean).length>=5)
copies.length=0
orbitDrag();click('fit');flush()
assert.deepEqual(copies,[])
click('zoom:5');flush();dragMass('1',1,2)
assert.deepEqual([...new Set(copies)].sort(),[4,5])
assert.equal(contexts,1)
console.log('One renderer, shared geometry, first paint, solved layers, cached orbit and selective eye redraw passed')

// Send several events between paints. One frame must reflect the final sample,
// retain unaffected solids, and never repaint the entire side panel at once.
click('reset');flush();click('explode');flush()
for(const [tool,id] of [['Wall','1'],['Stair','move1']]){
 click('mode:'+tool);flush()
 const knob=()=>meshes().find(m=>m.userData.handle===id).position.clone()
 const origin=knob(),base=meshes().find(m=>m.name==='base-plate')
 listeners.pointerdown({...screen(origin),button:0,stopPropagation(){},preventDefault(){}});flush()
 const before=mainFrames.length
 copies.length=0
 for(let i=1;i<=5;i++)listeners.pointermove(screen(origin.clone().add(new THREE.Vector3(i/5,0,0))))
 assert.equal(frames.length,1)
 frames.shift()()
 assert.equal(mainFrames.length,before+1)
 assert.equal(copies.length,1)
 assert.ok(meshes().includes(base))
 assert.ok(Math.abs(knob().x-origin.x-1)<.001)
 flush()
 assert.deepEqual([...new Set(copies)].sort(),[0,1,2,3,4,5])
 listeners.pointermove(screen(origin.clone().add(new THREE.Vector3(1.2,0,0))))
 listeners.pointerup({type:'pointerup',pointerId:2});flush()
 assert.ok(Math.abs(knob().x-origin.x-1.2)<.001)
 click('undo');flush()
}
console.log('Coalesced drags, one preview per drag frame, retained base and final pointer sample passed')
