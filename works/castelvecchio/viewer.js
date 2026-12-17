(()=>{
const T=THREE, V=(...a)=>new T.Vector3(...a), el=id=>document.getElementById(id);
const canvas=el('view');
let renderer;
try {renderer=new T.WebGLRenderer({canvas,antialias:true})}
catch(error) {renderer=canvasRenderer(T,canvas)}
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
const scene=new T.Scene(), {root,wires,layers,path,stops,paper,pen,site,old}=castelvecchio(T,survey,true);
scene.background=new T.Color(0xffffff); scene.add(root);
// Batch by level and material, preserving the intervention colour switch.
function batch(g){
 const batches=new Map(),details=[];g.updateMatrixWorld(true);
 g.traverse(o=>{
  if(!o.geometry)return;
  if(o.userData.joints){details.push(o);return}
  if(!batches.has(o.material))batches.set(o.material,[]);
  const positions=batches.get(o.material),geom=o.geometry,index=geom.index,attr=geom.attributes.position,v=V();
  for(let i=0;i<(index?index.count:attr.count);i++){
   v.fromBufferAttribute(attr,index?index.getX(i):i).applyMatrix4(o.matrixWorld);positions.push(v.x,v.y,v.z);
  }
  // Source geometries never reach the GPU and can be shared between batches.
 });
 g.clear();g.position.set(0,0,0);
 for(const o of details)g.add(o);
 for(const [mat,pos] of batches){
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  // Use a fixed grey range for masonry so Line cannot change it.
  if(mat===old[0]){
   const a=V(),b=V(),n=V(),colors=new Float32Array(pos.length);
   const sun=V(-.54,.82,.19).normalize();
   // Weld lighting only across shallow angles of the indexed historic shell.
   // Retain hard corners at jambs, roof edges and reveals.
   const index=g.userData.surfaceIndices,groups=[],refs=[];
   for(let i=0;i<pos.length;i+=9){
    a.fromArray(pos,i);b.fromArray(pos,i+3).sub(a);n.fromArray(pos,i+6).sub(a).crossVectors(b,n).normalize();
    if(!index){colors.fill(.81+.275*n.dot(sun),i,i+9);continue}
    for(let j=i/3;j<i/3+3;j++){
     const bins=groups[index[j]]??=[];
     let bin=bins.find(k=>k.axis.dot(n)>.978);
     if(!bin){bin={axis:n.clone(),sum:V()};bins.push(bin)}
     bin.sum.add(n);refs[j]=bin;
    }
   }
   for(let j=0;j<refs.length;j++){
    const bin=refs[j];
    bin.light??=.81+.275*bin.sum.normalize().dot(sun);
    colors.fill(bin.light,j*3,j*3+3);
   }
   delete g.userData.surfaceIndices;
   geom.setAttribute('color',new T.BufferAttribute(colors,3));mat.vertexColors=true;
  }
  g.add(mat.isLineBasicMaterial?new T.LineSegments(geom,mat):new T.Mesh(geom,mat));
 }
}
// Preserve local transforms and keep wirework independent of the Existing switch.
root.updateMatrixWorld(true);
for(const w of wires){
 root.attach(w.proxy);
 w.proxy.geometry.computeBoundingSphere();
 w.center=w.proxy.geometry.boundingSphere.center.clone().applyMatrix4(w.proxy.matrixWorld);
}
Object.values(layers).forEach(batch);
function wireDetail(cam){
 const pixels=canvas.clientHeight*cam.projectionMatrix.elements[5];
 for(const w of wires){
  const distance=cam===axo?1:Math.max(.1,w.center.distanceTo(cam.position));
  const near=pixels*w.radius/distance>1;
  if(near&&!w.mesh){
   w.mesh=w.tube();w.mesh.applyMatrix4(w.proxy.matrix);root.add(w.mesh);
  }
  if(w.mesh)w.mesh.visible=near;
  w.proxy.visible=!near;
 }
}
// The full shell is unioned across floors. Decode storey shells only on demand.
const shells=[];
function shell(i){
 if(shells[i])return shells[i];
 const bytes=atob(masonry[i]);let cursor=0;
 function read(){
  let x=0,shift=0,b;
  do{b=bytes.charCodeAt(cursor++);x|=(b&127)<<shift;shift+=7}while(b&128);
  return (x>>>1)^-(x&1);
 }
 const pos=new Float32Array(read()*3),last=[0,0,0],idx=[];
 for(let j=0;j<pos.length;j++)pos[j]=(last[j%3]+=read())/10000;
 let id=0;while(cursor<bytes.length)idx.push(id+=read());
 const geom=new T.BufferGeometry();
 geom.setAttribute('position',new T.BufferAttribute(pos,3));geom.setIndex(idx);
 const g=new T.Group();
 g.add(new T.Mesh(geom,old[0]),new T.LineSegments(new T.EdgesGeometry(geom,24),old[1]));
 g.userData.surfaceIndices=idx;batch(g);g.position.y=Math.max(0,i-1)*15;root.add(g);
 return shells[i]=g;
}
function displayFabric(exploded){
 for(const g of shells)if(g)g.visible=false;
 if(!existing)return;
 if(exploded){for(let i=1;i<=4;i++)shell(i).visible=true}
 else shell(0).visible=true;
}
const axo=new T.OrthographicCamera(-1,1,1,-1,.05,1000),eye=new T.PerspectiveCamera(57,1,.035,600);
const orbit=new OrbitControls(axo,canvas);
orbit.enableDamping=true;orbit.minZoom=.25;orbit.maxZoom=50;
let dirty=true;
orbit.addEventListener('change',()=>{dirty=true});
let existing=true;
let mode='solid',step=-1,show=false,white=false,animation=null;
const red=0xe02a1f, route=new T.Group();
scene.add(route);
const ink=new T.MeshBasicMaterial({side:T.DoubleSide,color:red});
const ghost=new T.MeshBasicMaterial({side:T.DoubleSide,color:red,depthWrite:false,depthTest:false,transparent:true,opacity:.28});
// Match the shared promenade viewer: 50 mm tube, single-pixel overview guide.
const radius=.025,guide=new T.LineBasicMaterial({color:red,linewidth:1,depthTest:false,depthWrite:false,transparent:true,opacity:.84});
const centre=new T.LineSegments(new T.BufferGeometry(),guide);
centre.renderOrder=6;
let tube,hiddenRoute;
route.add(centre);
let explodedPath=false;
const liftAt=node=>node.p.clone().add(V(0,.3+(explodedPath?node.lift*15:0),0));
function drawRoute(exploded){
 explodedPath=exploded;
 // Keep each bend as an explicit vertex, even on a short landing.
 const positions=[],indices=[],up=V(0,1,0);
 const points=path.map(liftAt);
 points.forEach((point,i)=>{
  const dir=point.clone().sub(points[i-1]||point).normalize()
   .add((points[i+1]||point).clone().sub(point).normalize()).normalize();
  const right=dir.clone().cross(up).normalize(),normal=right.clone().cross(dir);
  for(let j=0;j<8;j++){
   const a=Math.PI*j/4;
   positions.push(...point.clone().addScaledVector(right,radius*Math.cos(a)).addScaledVector(normal,radius*Math.sin(a)).toArray());
   const u=i*8+j,v=i*8+(j+1)%8;
   if(i)indices.push(u-8,v-8,v,v,u,u-8);
  }
 });
 if(tube){tube.geometry.dispose();route.remove(tube)}
 centre.geometry.dispose();
 centre.geometry=new T.BufferGeometry().setFromPoints(points);
 const pairs=[];
 for(let i=1;i<points.length;i++)pairs.push(i-1,i);
 centre.geometry.setIndex(pairs);
 const geom=new T.BufferGeometry();
 geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));geom.setIndex(indices);
 tube=new T.Mesh(geom,ink);
 hiddenRoute=new T.Mesh(geom,ghost);hiddenRoute.renderOrder=5;
 tube.add(hiddenRoute);route.add(tube);
}
drawRoute(false);
const endDistance=path.at(-1).d;
function locationAt(d){
 d=Math.max(0,Math.min(endDistance,d));
 let i=1;while(i<path.length-1&&d>path[i].d)i++;
 const a=path[i-1],b=path[i];
 const t=(d-a.d)/(b.d-a.d);
 const p=a.p.clone().lerp(b.p,t);
 if(mode==='explode')p.y+=15*T.MathUtils.lerp(a.lift,b.lift,t);
 return p;
}
const eyeAt=d=>locationAt(d).add(V(0,1.6,0));
const turn=(pos,target)=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(pos,target,V(0,1,0)));
let travelled=0;
const dots=stops.map((s,i)=>{
  const b=document.createElement('div');b.tabIndex=0;b.setAttribute('role','button');
  b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();b.click()}});
  b.className='stn';b.textContent=i+1;b.title=(i+1)+'. '+s.name;b.setAttribute('aria-label',b.title);
  b.onclick=()=>go(i);el('stations').append(b);return b;
});
function fit(){
 const dir=V(.48,.83,1).normalize(),right=V(0,1,0).cross(dir).normalize(),up=dir.clone().cross(right);
 const bounds=new T.Box3(),p=V(),q=V();
 root.updateMatrixWorld(true);
 root.traverseVisible(o=>{
  if(!o.isMesh)return;
  const a=o.geometry.attributes.position;
  for(let i=0;i<a.count;i++){
   p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);
   bounds.expandByPoint(q.set(p.dot(right),p.dot(up),p.dot(dir)));
  }
 });
 if(show)path.forEach(n=>bounds.expandByPoint(q.set(liftAt(n).dot(right),liftAt(n).dot(up),liftAt(n).dot(dir))));
 const mid=bounds.getCenter(V()),size=bounds.getSize(V());
 const center=right.multiplyScalar(mid.x).addScaledVector(up,mid.y).addScaledVector(dir,mid.z);
 axo.position.copy(center).addScaledVector(dir,400);orbit.target.copy(center);
 axo.zoom=1;orbit.update();
 const half=Math.max(size.y,size.x/eye.aspect)*.57;
 axo.top=half;axo.bottom=-half;axo.left=-half*eye.aspect;axo.right=-axo.left;axo.updateProjectionMatrix();
}
function refresh(){
 dirty=true;
 const detail=step>=0,exploded=mode==='explode';
 displayFabric(exploded);
 orbit.enabled=!detail;
 for(const g of Object.values(layers))g.position.y=exploded?g.userData.lift*15:0;
 renderer.clippingPlanes=[];
 if(explodedPath!==exploded)drawRoute(exploded);
 route.visible=show;
 centre.visible=hiddenRoute.visible=!detail;
 el('stations').hidden=!show;
 el('tRoute').classList.toggle('active',show);el('tRoute').setAttribute('aria-pressed',show);
 el('prev').disabled=!show||!detail;el('next').disabled=!show;
 el('tAxo').hidden=!detail;el('stnName').hidden=!detail;
 if(detail)el('stnName').textContent=(step+1)+'. '+stops[step].name;
 for(const b of document.querySelectorAll('[data-l]')){
  b.classList.toggle('active',b.dataset.l===mode);b.setAttribute('aria-pressed',b.dataset.l===mode);
 }
}
function overview(m=mode){manualView=false;step=-1;animation=null;mode=m;refresh();fit()}
function go(i){
  if(i<0||i>=stops.length)return overview();
  const dst=stops[i],end=eyeAt(dst.d),target=dst.target.clone();
 if(mode==='explode')target.y+=dst.lift*15;
 const q=turn(end,target);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const dist=Math.abs(dst.d-travelled);
 if(step<0||dist<.001||reduced){
  animation=null;travelled=dst.d;eye.position.copy(end);eye.quaternion.copy(q);
 }else{
  animation={start:performance.now(),duration:Math.min(11000,1000+dist*245),
    from:travelled,to:dst.d,origin:eye.quaternion.clone(),target:q};
 }
 step=i;show=true;eye.fov=dst.name==='Painting gallery'?42:dst.name==='Cangrande from below'?39:57;eye.updateProjectionMatrix();refresh();
}
el('prev').onclick=()=>go(step-1);el('next').onclick=()=>go(step+1);
el('tAxo').onclick=()=>overview();
el('tRoute').onclick=()=>{show=!show;refresh()};
// Batching splits the historic wall from the inserted frames in the same group.
let manualView=false;
orbit.addEventListener('start',()=>{manualView=true});
const context=[layers.Courts];
for(const g of Object.values(layers)){
 for(const part of g.children){
  if(g.name!=='Cangrande figure'&&old.includes(part.material))context.push(part);
 }
}
el('tExisting').onclick=()=>{
 existing=!existing;
 for(const part of context)part.visible=existing;
 el('tExisting').classList.toggle('active',existing);
 el('tExisting').setAttribute('aria-pressed',String(existing));
 refresh();
 if(step<0&&!manualView)fit();
};
el('tLine').onclick=()=>{
  white=!white;paper.color.setHex(white?0xffffff:0x111111);pen.color.setHex(white?0x7d8285:0xe8e8e8);
  site[0].color.setHex(white?0xc9cbcc:0xdcdedf);
  el('tLine').classList.toggle('active',white);el('tLine').setAttribute('aria-pressed',white);refresh();
};
for(const b of document.querySelectorAll('[data-l]'))b.onclick=()=>{
 const next=b.dataset.l;
 if(mode===next)return;
 if(step<0)return overview(next);
 mode=next;animation=null;travelled=stops[step].d;
 eye.position.copy(eyeAt(travelled));refresh();
};
addEventListener('keydown',e=>{
  if(step>=0&&e.key==='Escape')overview();
  if(show&&e.key==='ArrowRight')go(step+1);
  if(show&&e.key==='ArrowLeft'&&step>=0)go(step-1);
});
let drag;
canvas.addEventListener('pointerdown',e=>{
  if(step<0||animation)return;
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,angle:new T.Euler().setFromQuaternion(eye.quaternion,'YXZ')};
});
canvas.addEventListener('lostpointercapture',()=>drag=null);
canvas.addEventListener('pointermove',e=>{
  if(!drag||step<0||animation)return;
  dirty=true;eye.rotation.set(T.MathUtils.clamp(drag.angle.x+(e.clientY-drag.y)*.005,-1.54,1.54),drag.angle.y+(e.clientX-drag.x)*.005,0,'YXZ');
});
canvas.addEventListener('wheel',e=>{
  if(step<0)return;dirty=true;e.preventDefault();eye.fov=T.MathUtils.clamp(eye.fov+e.deltaY*.04,23,85);eye.updateProjectionMatrix();
},{passive:false});
function resize(){
  dirty=true;
  const w=canvas.clientWidth||1,h=canvas.clientHeight||1;
  renderer.setSize(w,h,false);eye.aspect=w/h;eye.updateProjectionMatrix();fit();
}
displayFabric(false);new ResizeObserver(resize).observe(canvas);resize();overview();
// Screen-space leaders separate vertically stacked stations at any zoom.
const links=document.createElementNS('http://www.w3.org/2000/svg','svg');
links.classList.add('leaders');el('stations').append(links);
const guides=dots.map(()=>{
 const line=document.createElementNS('http://www.w3.org/2000/svg','line');
 links.append(line);return line;
});
let previous='';const ray=new T.Raycaster();
function placeDots(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 const cam=step<0?axo:eye;
 const key=[...cam.matrixWorld.elements,cam.zoom,cam.fov,w,h,mode,existing,step,!!animation].join('/');
 if(previous===key)return;previous=key;
 const occupied=[];
 dots.forEach((button,i)=>{
  const point=liftAt(stops[i]),p=point.clone().project(cam);
  const x=(1+p.x)*w/2,y=(1-p.y)*h/2,line=guides[i];
  button.hidden=i===step||!!animation||Math.abs(p.z)>1||x<0||x>w||y<0||y>h;
  if(!button.hidden&&step>=0){
   const dir=point.sub(eye.position);ray.far=dir.length()-.3;ray.set(eye.position,dir.normalize());
   root.traverseVisible(o=>{if(!button.hidden&&o.isMesh&&ray.intersectObject(o,false).length)button.hidden=true});
  }
  line.style.display=button.hidden?'none':'';
  if(button.hidden)return;
  let best=Infinity,u=x,v=y;
  for(let r=0;r<180;r+=8){
   for(let j=0;j<18;j++){
    const a=Math.PI*j/9,dx=Math.sin(a)*r,dy=-Math.cos(a)*r;
    const xx=x+dx,yy=y+dy;
    if(xx<12||xx>w-12||yy<13||yy>h-14||occupied.some(([a,b])=>Math.hypot(xx-a,yy-b)<25))continue;
    const cost=r+Math.abs(dx)*.2;
    if(cost<best){best=cost;u=xx;v=yy}
   }
   if(best<Infinity)break;
  }
  occupied.push([u,v]);button.style.transform='translate('+u+'px,'+v+'px)';
  for(const [attr,val] of Object.entries({x1:x,y1:y,x2:u,y2:v}))line.setAttribute(attr,val);
 });
}
renderer.setAnimationLoop(now=>{
  if(animation){
    dirty=true;
    const {start,duration,from,to,origin,target}=animation;
    const t=T.MathUtils.clamp((now-start)/duration,0,1);
    const smooth=u=>T.MathUtils.smoothstep(u,0,1),k=smooth(t);
    travelled=from+(to-from)*k;
    eye.position.copy(eyeAt(travelled));
    const sign=Math.sign(to-from);
    const ahead=eyeAt(travelled+sign*1.45),behind=eyeAt(travelled-sign*.55);
    const q=turn(behind,ahead);
    eye.quaternion.copy(origin).slerp(q,smooth(t/.26)).slerp(target,smooth((t-.68)/.32));
    if(t===1)animation=null;
  }
  if(step<0)orbit.update();
  if(!dirty)return;
  dirty=false;const cam=step<0?axo:eye;wireDetail(cam);renderer.render(scene,cam);
  el('poster').hidden=true;
  if(show)placeDots();
});
})();
