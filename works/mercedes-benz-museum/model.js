const $=id=>document.getElementById(id);
const layers=[
 ['roof','หลังคา',11],['8','ชั้น 8',10],['7','ชั้น 7',9],['6','ชั้น 6',8],['5','ชั้น 5',7],['4','ชั้น 4',6],['3','ชั้น 3',5],['z2','ชั้นลอย 2',4],['2','ชั้น 2',3],['1','ชั้น 1',2],['z0','ชั้นลอย 0',1],['0','ชั้น 0',0],['core','แกนอาคาร',0]
].map(([key,title,tier])=>({key,title,tier,on:true,objects:[]}));
const layer=k=>layers.find(l=>l.key===k);
function group({piece,level,role}){
 if(['core','shaft'].includes(role))return 'core';
 if(['roof','glass'].includes(role))return 'roof';
 if([4,12,85,86,87].includes(piece))return 'z2';
 if([88,91,92].includes(piece))return 'z0';
 return String(level)
}
const mobile=()=>matchMedia('(max-width:850px)').matches;
function drawer(open){document.body.classList.toggle('drawer',open);if(open)$('panel').scrollTop=0}
$('open').onclick=()=>drawer(true);$('close').onclick=$('shade').onclick=()=>drawer(false);
try{
// The 4.360 study has one indexed float32 mesh per node, with uint32 indices.
async function load(path, type) {
  const response = await fetch(path);
  if (!response.ok) throw Error(path + ' ' + response.status);
  return response[type]();
}
const [ab, pts] = await Promise.all([
  load('../mercedes-model/scale-slopes/museum-4360.glb', 'arrayBuffer'),
  load('./slopes.json', 'json')
]);
const end=20+new DataView(ab).getUint32(12,true),g=JSON.parse(new TextDecoder().decode(new Uint8Array(ab,20,end-20)));
function arr(i){let a=g.accessors[i];return new (a.componentType===5126?Float32Array:Uint32Array)(ab,end+8+g.bufferViews[a.bufferView].byteOffset,a.count*(a.type==='VEC3'?3:1))}
const cv=$('model'),renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true}),cam=new THREE.OrthographicCamera(-60,60,60,-60,.1,500),scene=new THREE.Scene();
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
const white=new THREE.MeshStandardMaterial({color:0xf0f0e9,roughness:.9,side:THREE.DoubleSide});
// Shade across shallow bends only. Keep positions, topology and hard slab edges.
function shade(g){
 const indices=g.index.array, list=Array.from({length:g.attributes.position.count},()=>[]);
 const tri=g.toNonIndexed();tri.computeVertexNormals();const normals=tri.attributes.normal, dst=normals.clone();
 for(let i=0;i<indices.length;i+=3){
  const n=new THREE.Vector3().fromBufferAttribute(normals,i);
  for(let j=i;j<i+3;j++)list[indices[j]].push(n);
 }
 const a=new THREE.Vector3(),sum=new THREE.Vector3();
 for(let j=0;j<indices.length;j++){
  a.fromBufferAttribute(normals,j);sum.set(0,0,0);
  for(let n of list[indices[j]])if(n.dot(a)>.91)sum.add(n);
  sum.normalize();dst.setXYZ(j,sum.x,sum.y,sum.z)
 }
 tri.setAttribute('normal',dst);return tri
}

const meshes = g.nodes.map(node => {
  const primitive = g.meshes[node.mesh].primitives[0];
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(arr(primitive.attributes.POSITION), 3);
  geometry.setAttribute('position', positions);
  geometry.setIndex(new THREE.BufferAttribute(arr(primitive.indices), 1));
  const mesh = new THREE.Mesh(shade(geometry), white);
  mesh.userData = node.extras;
  mesh.scale.fromArray(node.scale);
  // Fit the actual vertices after registration, including the outlying lower passages.
  mesh.samples = Array.from({length: positions.count}, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(positions, i).multiply(mesh.scale));
  scene.add(mesh);
  return mesh;
});
const V=THREE.Vector3, marks=[], ctr=new V(),delta=new V(),enabled=[true,false];
let yaw=-.61,pitch=.31,zoom=1,half=70,view='iso',active=-1,saved=null,solo=null,lift=0,mode='all',raf;
renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
white.color.set(0xf1f1ee);white.shadowSide=THREE.BackSide;
scene.add(new THREE.HemisphereLight(0xfdfdff,0x788291,1.16));
const sun=new THREE.DirectionalLight(0xfff8ef,1.82);sun.position.set(-54,129,94);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-122,right:122,top:124,bottom:-122,near:.1,far:430});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.055;sun.shadow.bias=-.00017;scene.add(sun);
const rim=new THREE.DirectionalLight(0xdce8ff,.82);rim.position.set(99,43,-47);scene.add(rim);
const byId=new Map();
for(const m of meshes){
 m.castShadow=m.receiveShadow=true;
 const l=layer(group(m.userData));l.objects.push(m);m.userData.layerKey=l.key;byId.set(m.userData.piece,m);
}
if(byId.size!==87||layers.some(l=>!l.objects.length))throw Error('missing parts');
const svgNS='http://www.w3.org/2000/svg';
function shape(k,attr){let e=document.createElementNS(svgNS,k);for(let a in attr)e.setAttribute(a,attr[a]);$('overlay').append(e);return e}
function btn(cls,title){let e=document.createElement('button');e.className=cls;e.setAttribute('aria-label',title);$('pins').append(e);return e}
for(let [i,p] of pts.entries()){
 const amber=p.pdf===undefined,col=amber?'#ffbd40':'#ff5049',l=layer(byId.get(p.part).userData.layerKey),to3=([x,y,z])=>new V(x,z,-y);
 const path=p.line.map(to3),ref=(p.reference||[]).map(to3),pin=btn('pin'+(amber?' amber':''),p.tag+' '+p.title),tag=btn('tag','ดู '+p.tag+' '+p.title);
 const hit=path[Math.floor((path.length-1)/2)].clone();
 const link=shape('path',{fill:'none',stroke:col,'stroke-width':1.5}),trace=shape('polyline',{fill:'none',stroke:col,'stroke-width':2.7,'stroke-linecap':'round','stroke-linejoin':'round'}),compare=shape('polyline',{fill:'none',stroke:'#00b793','stroke-width':2.7,'stroke-dasharray':'5 4'});
 tag.innerHTML='<b>'+(amber?'?':'0'+(i+1))+'</b> '+(p.part===62?p.title.replace('ชานพัก ',''):p.tag)+(amber?'':' · '+p.actual.toFixed(3)+'%');
 for(let e of [pin,tag]){e.style.setProperty('--c',col);e.onclick=()=>inspect(i);e.title=p.title+' · หน้า '+p.page}
 const mark={p,i,col,amber,l,path,ref,hit,pin,tag,link,trace,compare};marks.push(mark);
 let item=document.createElement('button');item.innerHTML='<i class="'+(amber?'gold':'red')+'"></i>'+p.tag+' · '+(amber?(p.part===62?p.title.replace('ชานพัก ',''):p.part===28?'6.31%':'แนวตัด'):p.actual.toFixed(3)+'%')+'<span>'+p.page+'</span>';item.onclick=()=>inspect(i);item.title=p.title;$('list').append(item);
}
function controls(){
 for(let l of layers){
  let el=document.createElement('div');el.className='row';let loc=marks.filter(m=>m.l===l);
  el.innerHTML='<label><input type="checkbox" checked>'+l.title+(loc.length?'<i class="'+(loc.some(m=>!m.amber)?'red':'gold')+'"></i>':'')+'<small>'+l.objects.length+' ชิ้น</small></label><button aria-label="ดูเฉพาะ'+l.title+'">เดี่ยว</button>';
  l.input=el.querySelector('input');l.button=el.querySelector('button');$('layers').append(el);
  l.input.onchange=()=>{let checked=l.input.checked;clearDetail();solo=null;mode='custom';l.on=checked;sync()};
  l.button.onclick=()=>{clearDetail();if(solo?.key===l.key){apply(solo.prev);solo=null}else{solo={key:l.key,prev:solo?.prev||snapshot()};for(let x of layers)x.on=x===l;mode='custom';pitch=.86;view='iso';sync()}drawer(false)}
 }
 for(let e of ['show','hide','floors'])$(e).onclick=()=>{clearDetail();solo=null;mode=e==='show'?'all':e;for(let l of layers)l.on=e==='show'||(e==='floors'&&!['roof','core'].includes(l.key));sync()};
 for(let [i,k]of ['red','gold'].entries())$(k).onclick=()=>{if(active>=0&&marks[active].amber===!!i)leave();enabled[i]=!enabled[i];refresh()};
 $('lift').oninput=()=>{lift=+$('lift').value;sync()};
 $('restore').onclick=leave;
 for(let v of ['iso','top','front'])$(v).onclick=()=>{view=v;yaw=v==='iso'?-.61:0;pitch=v==='top'?Math.PI/2-1e-5:v==='front'?0:.31;fit()};
 $('reset').onclick=()=>{clearDetail();solo=null;mode='all';layers.forEach(l=>l.on=true);yaw=-.61;pitch=.31;view='iso';lift=0;enabled[0]=true;enabled[1]=false;sync()};
 $('plus').onclick=()=>magnify(1.25);$('minus').onclick=()=>magnify(.8)
}
function snapshot(){return {on:layers.map(l=>l.on),yaw,pitch,zoom,half,view,lift,mode,enabled:[...enabled],ctr:ctr.clone()}}
function apply(a){layers.forEach((l,i)=>l.on=a.on[i]);({yaw,pitch,zoom,half,view,lift,mode}=a);ctr.copy(a.ctr);enabled.splice(0,2,...a.enabled);sync(false)}
function clearDetail(){active=-1;saved=null;$('details').hidden=$('restore').hidden=true;$('details').replaceChildren()}
function leave(){if(!saved)return;let a=saved;clearDetail();solo=a.priorSolo;apply(a);$('panel').scrollTop=0;drawer(false)}
function inspect(i){
 if(i===active){leave();return}
 if(!saved)saved={...snapshot(),priorSolo:solo};
 let {p,amber,l,hit}=marks[i];active=i;enabled[+amber]=true;solo=null;mode='custom';lift=0;
 layers.forEach(x=>x.on=x===l);view='iso';yaw=p.part===8?-.52:p.part===11?.12:.5;pitch=.87;
 $('details').hidden=$('restore').hidden=false;
 $('details').innerHTML='<div class="mono">'+p.tag+' &nbsp; / &nbsp; PDF '+p.page+' &nbsp;·&nbsp; ID '+p.part+'</div><strong>'+p.title+'</strong>'+
 (amber?'<p style="color:#956306">ยังยืนยันขอบเขตหรือระดับไม่ได้</p>':'<div class="vals"><div>PDF<b>'+p.pdf.toFixed(3)+'%</b></div><div>โมเดล<b>'+p.actual.toFixed(3)+'%</b></div></div><p>ต่าง '+Math.abs(p.actual-p.pdf).toFixed(3)+' จุดเปอร์เซ็นต์</p>')+
 '<p>'+p.note+'</p><button id="return">กลับมุมเดิม</button>';
 $('return').onclick=leave;
 $('panel').scrollTop=0;sync();ctr.copy(hit);half=(p.part===8||p.part===11?11.3:8.8)*Math.max(1,1.22/aspect());zoom=1;refresh();drawer(false);
}
function sync(auto=true){
 let count=0,n=0;
 for(let l of layers){
  l.input.checked=l.on;n+=+l.on;l.button.classList.toggle('on',solo?.key===l.key);l.button.textContent=solo?.key===l.key?'กลับ':'เดี่ยว';
  for(let m of l.objects){
   m.visible=l.on&&(mode!=='floors'||m.userData.role!=='wall');
   if(m.visible)count++;
   m.position.y=l.tier*lift*.086;
  }
 }
 $('layerCount').textContent=n+' / '+layers.length;$('num').textContent=count+' / 87 ชิ้น';$('lift').value=lift;$('space').textContent=lift+'%';
 $('msg').hidden=!!count;$('msg').textContent='เลือกชั้นที่ต้องการดู หรือกดเปิดทั้งหมด';
 $('note').textContent=lift?'การแยกชั้นใช้เพื่อดูตำแหน่งเท่านั้น ค่าความลาดวัดก่อนแยกชั้น':'ติ๊กเพื่อเปิด–ปิดอิสระ กด “เดี่ยว” เพื่อดูชั้นเดียว วงแสดงทะลุชั้นที่บังตำแหน่ง';
 for(let [key,id]of [['all','show'],['hide','hide'],['floors','floors']])$(id).classList.toggle('on',mode===key);
 renderer.shadowMap.needsUpdate=true;if(auto)fit();else refresh()
}
function aspect(){return cv.clientWidth/Math.max(1,cv.clientHeight)}
function dir(){return new V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))}
function fit(){
 let normal=dir(),x=new V(Math.cos(yaw),0,-Math.sin(yaw)),y=normal.clone().cross(x),lo=new V(1e6,1e6,1e6),hi=lo.clone().negate(),q=new V();
 for(let m of meshes)if(m.visible)for(let p of m.samples){
  q.set(p.dot(x),p.dot(y)+m.position.y*y.y,p.dot(normal)+m.position.y*normal.y);
  lo.min(q);hi.max(q)
 }
 if(lo.x<hi.x){
  q.addVectors(lo,hi).multiplyScalar(.5);ctr.copy(x).multiplyScalar(q.x).addScaledVector(y,q.y).addScaledVector(normal,q.z);
  half=Math.max((hi.x-lo.x)/(aspect()*(cv.clientWidth>700?.73:.82)),(hi.y-lo.y)/Math.max(.39,1-170/cv.clientHeight))*.5;
  ctr.addScaledVector(y,-half*12/cv.clientHeight)
 }
 zoom=1;refresh()
}
function refresh(){
 for(let v of ['iso','top','front'])$(v).classList.toggle('on',view===v);
 for(let [i,k]of ['red','gold'].entries())$(k).setAttribute('aria-pressed',enabled[i]);
 if(!raf)raf=requestAnimationFrame(draw)
}
function draw(){
 raf=0;const w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return;let r=half/zoom;
 Object.assign(cam,{left:-r*w/h,right:r*w/h,bottom:-r,top:r});cam.position.copy(ctr).addScaledVector(dir(),255);cam.lookAt(ctr);cam.updateProjectionMatrix();renderer.render(scene,cam);
 const slots=[],vis=[];
 for(let m of marks){
  const {p,hit,pin,tag,link,trace,compare,path,ref}=m,mesh=byId.get(p.part);
  function screen(v){let a=v.clone().add(mesh.position).project(cam);return [(a.x+1)*w*.5,(1-a.y)*h*.5]}
  let [x,y]=screen(hit),on=mesh.visible&&enabled[+m.amber]&&(active===-1||m.i===active)&&x>0&&x<w&&y>0&&y<h;
  for(let el of [pin,tag,link,trace,compare])el.style.display=on?'':'none';
  if(!on)continue;
  pin.style.left=x+'px';pin.style.top=y+'px';
  trace.setAttribute('points',path.map(screen).join(' '));compare.setAttribute('points',ref.map(screen).join(' '));
  if(m.amber)trace.setAttribute('stroke-dasharray','4 4');
  vis.push({m,x,y});
 }
 for(let {m,x,y}of vis.sort((a,b)=>a.y-b.y)){
  let {tag,link}=m;const width=tag.offsetWidth;let side=x<w/2?-1:1;
  if(w<520&&active!==-1)side=1;
  let tx=Math.max(width/2+10,Math.min(w-width/2-10,x+side*(width/2+Math.min(92,w*.09))));
  let candidates=[];
  for(let n=0;n<=Math.ceil(h/18);n++)for(let sign of [-1,1]){
   let ty=y-(active>=0?64:24)+n*sign*18;
   if(ty<69||ty>h-105)continue;
   const collide=slots.some(s=>Math.abs(s[0]-tx)<(width+s[2])/2+5&&Math.abs(s[1]-ty)<36);
   const cover=vis.some(v=>Math.abs(v.x-tx)<width/2+18&&Math.abs(v.y-ty)<35);
   if(!collide&&!cover)candidates.push(ty)
  }
  let ty=candidates[0]??Math.min(h-88,Math.max(72,y-55));
  slots.push([tx,ty,width]);tag.style.left=tx+'px';tag.style.top=ty+'px';
  const edge=tx-Math.sign(tx-x)*width/2;
  link.setAttribute('d','M'+x+','+y+' L'+(edge-Math.sign(tx-x)*10)+','+ty+' H'+edge);
 }
 $('status').textContent=active!==-1?(mobile()?'กด “ชั้น / จุดตรวจ” เพื่อดูรายละเอียด':marks[active].amber?'วงทอง · ตำแหน่งที่ต้องยืนยัน':'เส้นเขียวประ · PDF     /     เส้นแดง · โมเดล'):vis.length?'กดวงเพื่อดูเฉพาะชั้น · ลากหมุน · เลื่อนซูม':'ลากหมุน · เลื่อนซูม · ดับเบิลคลิกเพื่อจัดภาพ';
}
function magnify(f){zoom=Math.min(12,Math.max(.13,zoom*f));refresh()}
function rotate(a,b){yaw+=a;pitch=Math.max(-1.56,Math.min(1.57078,pitch+b));view='';refresh()}
let fingers=new Map();
function span(){let [a,b]=[...fingers.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])}
cv.onpointerdown=e=>{fingers.set(e.pointerId,[e.clientX,e.clientY]);cv.setPointerCapture(e.pointerId)};
cv.onpointermove=e=>{
 let a=fingers.get(e.pointerId);if(!a)return;
 let old=fingers.size===2?span():0;fingers.set(e.pointerId,[e.clientX,e.clientY]);
 if(old){magnify(span()/old);return}
 let dx=e.clientX-a[0],dy=e.clientY-a[1];
 if(e.shiftKey||e.buttons===2){let k=2*half/(zoom*cv.clientHeight);ctr.add(new V(-dx*k,dy*k,0).applyQuaternion(cam.quaternion));refresh()}else rotate(-dx*.008,dy*.008)
};
cv.onpointerup=cv.onpointercancel=cv.onlostpointercapture=e=>fingers.delete(e.pointerId);
cv.oncontextmenu=e=>e.preventDefault();cv.ondblclick=fit;
cv.onwheel=e=>{e.preventDefault();magnify(Math.exp(-.0016*e.deltaY))};
cv.onkeydown=e=>{let move={ArrowUp:[0,.09],ArrowDown:[0,-.09],ArrowLeft:[-.09,0],ArrowRight:[.09,0]}[e.key];if(move){rotate(...move);e.preventDefault()}if(e.key==='+'||e.key==='=')magnify(1.2);if(e.key==='-')magnify(1/1.2)};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(document.body.classList.contains('drawer'))drawer(false);else leave()}});
controls();renderer.setSize(cv.clientWidth,cv.clientHeight,false);sync();
new ResizeObserver(()=>{renderer.setSize(cv.clientWidth,cv.clientHeight,false);if(active===-1)fit();else{half=(marks[active].p.part===8||marks[active].p.part===11?11.3:8.8)*Math.max(1,1.22/aspect());refresh()}}).observe(cv);
}catch(e){$('msg').hidden=false;$('msg').textContent='เปิดโมเดล 3D ไม่สำเร็จ ตรวจการเชื่อมต่อและ WebGL แล้วโหลดหน้าใหม่';console.error(e)}
