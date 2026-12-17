(()=>{
const T=THREE, V=(...a)=>new T.Vector3(...a), el=id=>document.getElementById(id);
const canvas=el('view');
let renderer;
try {renderer=new T.WebGLRenderer({canvas,antialias:true})}
catch(error) {renderer=canvasRenderer(T,canvas)}
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
const scene=new T.Scene(), {root,layers,path,stops,materials,pen,thin,makeCoast}=leca(T);
scene.background=new T.Color(0xffffff);scene.add(root);
function batch(g){
 const batches=new Map(),normals=new Map(),details=[];g.updateMatrixWorld(true);
 g.traverse(o=>{
  if(!o.geometry)return;
  if(o.userData.joints){details.push(o);return}
  if(!batches.has(o.material))batches.set(o.material,[]);
  const positions=batches.get(o.material),geom=o.geometry,index=geom.index,attr=geom.attributes.position,v=V();
  for(let i=0;i<(index?index.count:attr.count);i++){
   v.fromBufferAttribute(attr,index?index.getX(i):i).applyMatrix4(o.matrixWorld);positions.push(v.x,v.y,v.z);
  }
  if(geom.attributes.normal)normals.set(o.material,geom);
  // Source geometries never reach the GPU and can be shared between batches.
 });
 g.clear();g.position.set(0,0,0);
 for(const o of details)g.add(o);
 for(const [mat,pos] of batches){
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));

  if(!mat.isLineBasicMaterial&&mat!==materials.get(0x111111)){
   const colors=new Float32Array(pos.length),a=V(),b=V(),n=V(),sun=V(.57,1,.78).normalize();
   const smooth=normals.get(mat);
   if(smooth){
    for(let i=0;i<smooth.index.count;i++){
     n.fromBufferAttribute(smooth.attributes.normal,smooth.index.getX(i));
     if(n.y<0)n.negate();
     colors.fill(.74+.38*n.dot(sun),3*i,3*i+3)
    }
   }else for(let i=0;i<pos.length;i+=9){
    a.fromArray(pos,i);b.fromArray(pos,i+3).sub(a);n.fromArray(pos,i+6).sub(a).crossVectors(b,n).normalize();
    if(n.y<-.01&&g.name==="Coast")n.negate();
    colors.fill(.81+.275*n.dot(sun),i,i+9);
   }
   geom.setAttribute('color',new T.BufferAttribute(colors,3));mat.vertexColors=true;
  }
  g.add(mat.isLineBasicMaterial?new T.LineSegments(geom,mat):new T.Mesh(geom,mat));
 }
}
Object.values(layers).forEach(batch);
scene.lightStudy=studyLight(T,root);
// Retain the neutral vertex shading if a GPU cannot link the shadow shader.
if(renderer.debug)renderer.debug.onShaderError=(gl,program)=>{
 console.warn('Shadow program unavailable',gl.getProgramInfoLog(program));
 renderer.debug.onShaderError=null;
 for(const mat of materials.values()){
  mat.onBeforeCompile=T.Material.prototype.onBeforeCompile;
  mat.needsUpdate=true;
 }
 dirty=true;
};
// Overlay the actual indexed terrain, without exposing triangulation on buildings.
let polygons=false,plan=false;
let rockStyle='fractured';
el('rockStyle').value=rockStyle;
const terrainLines=new T.Group();
layers.Coast.add(terrainLines);
function displayFabric(){
 layers.Coast.visible=layers.Sea.visible=existing;
 if(polygons&&!terrainLines.children.length){
  for(const m of layers.Coast.children)if(m.isMesh){
   const rock=m.material===materials.get(0xa9aaab);
   const line=new T.LineSegments(new T.WireframeGeometry(m.geometry),
    new T.LineBasicMaterial({color:rock?0x828689:0xcbcdcc,depthWrite:false}));
   m.material.polygonOffset=true;m.material.polygonOffsetFactor=1;m.material.polygonOffsetUnits=1;
   terrainLines.add(line)
  }
 }
 terrainLines.visible=polygons;
 layers.Roof.visible=layers.Timber.visible=!plan;
}
const axo=new T.OrthographicCamera(-1,1,1,-1,.05,1000),eye=new T.PerspectiveCamera(57,1,.035,600);
const horizon=new T.Mesh(new T.PlaneGeometry(1300,570),materials.get(0xeeeeee).clone());
horizon.material.vertexColors=false;horizon.rotation.x=-Math.PI/2;horizon.position.set(0,-2.56,320);scene.add(horizon);
const orbit=new OrbitControls(axo,canvas);
orbit.enableDamping=true;orbit.minZoom=.25;orbit.maxZoom=50;
let dirty=true;
orbit.addEventListener('change',()=>{dirty=true});
let existing=true;
let mode='solid',step=-1,show=false,white=false,animation=null;
const red=0xe02a1f, route=new T.Group();
scene.add(route);
const ink=new T.MeshBasicMaterial({side:T.DoubleSide,color:red});
// One 1px trace in overview. Use a 50 mm mitred strip at eye level.
const guide=new T.LineBasicMaterial({color:red,depthWrite:false,depthTest:false,transparent:true,opacity:1});
const centre=new T.LineSegments(new T.BufferGeometry(),guide);
centre.renderOrder=6;
const liftAt=node=>node.p.clone().add(V(0,.012+(mode==='explode'?node.lift*15:0),0));
const line=[],verts=[],idx=[],halfWidth=.025;
function side(i){
 const a=path[i].p,b=path[i+1].p;
 return V(b.z-a.z,0,a.x-b.x).normalize()
}
function edge(point,r){
 const n=verts.length;
 if(n)idx.push(n-2,n-1,n,n,n-1,n+1);
 verts.push(point.clone().add(r),point.clone().sub(r));
}
for(let i=0;i<path.length;i++){
 const a=side(Math.max(i-1,0)),b=side(Math.min(i,path.length-2));
 const r=a.clone().add(b).multiplyScalar(halfWidth/(1+a.dot(b)));
 const p=liftAt(path[i]);
 if(i){
  const prev=liftAt(path[i-1]);
  if(Math.abs(prev.y-p.y)>.06){
   const corner=p.clone();corner.y=prev.y;
   line.push(prev,corner,corner,p);edge(corner,r)
  }else line.push(prev,p)
 }
 edge(p,r)
}
centre.geometry.setFromPoints(line);
const ribbon=new T.BufferGeometry().setFromPoints(verts);ribbon.setIndex(idx);
const strip=new T.Mesh(ribbon,ink);route.add(centre,strip);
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
function eyeAt(d){
 const p=locationAt(d);
 p.y=(locationAt(d-.24).y+2*p.y+locationAt(d+.24).y)/4+1.60;
 return p
}
const turn=(pos,target)=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(pos,target,V(0,1,0)));
let travelled=0;
const dots=stops.map((s,i)=>{
  const b=document.createElement('div');b.tabIndex=0;b.setAttribute('role','button');
  b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();b.click()}});
  b.className='stn';b.textContent=i+1;b.title=(i+1)+'. '+s.name;b.setAttribute('aria-label',b.title);
  b.onclick=()=>go(i);el('stations').append(b);return b;
});
function fit(){
 const dir=plan?V(0,1,.000001):V(.43,1.12,1).normalize(),right=V(0,1,0).cross(dir).normalize(),up=dir.clone().cross(right);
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
 orbit.enabled=!detail;orbit.enableRotate=!plan;
 for(const [id,state] of [['tPlan',plan],['tPolygon',polygons],['tExisting',existing]]){
  el(id).classList.toggle('active',state);el(id).setAttribute('aria-pressed',String(state));
 }
 for(const g of Object.values(layers))g.position.y=exploded?g.userData.lift*15:0;
 renderer.clippingPlanes=[];
 route.position.y=exploded?layers.Deck.userData.lift*15:0;
 scene.lightStudy.enabled.value=white||exploded||!existing?0:1;
 route.visible=show;
 centre.visible=!detail&&!renderer.isWebGLRenderer;strip.visible=detail;
 el('stations').hidden=!show;
 el('tRoute').classList.toggle('active',show);el('tRoute').setAttribute('aria-pressed',show);
 el('prev').disabled=!detail;el('next').disabled=!show&&!detail;
 el('tAxo').hidden=!detail&&!plan;el('stnName').hidden=!detail;
 if(detail)el('stnName').textContent=(step+1)+'. '+stops[step].name;
 for(const b of document.querySelectorAll('[data-l]')){
  b.classList.toggle('active',b.dataset.l===mode);b.setAttribute('aria-pressed',b.dataset.l===mode);
 }
}
function overview(m=mode,top=false){plan=top;manualView=false;step=-1;animation=null;mode=m;refresh();fit()}
function go(i){
  if(i<0||i>=stops.length)return overview();

  plan=false;const dst=stops[i],end=eyeAt(dst.d),target=dst.target.clone();

 if(mode==="explode")target.y+=dst.lift*15;
 const q=turn(end,target);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const dist=Math.abs(dst.d-travelled);
 if(step<0||dist<.001||reduced){
  animation=null;travelled=dst.d;eye.position.copy(end);eye.quaternion.copy(q);
 }else{
  // Ease only at departure and arrival, with steady stride through bends.
  animation={start:performance.now(),duration:Math.min(30000,650+dist*650),
    from:travelled,to:dst.d,origin:eye.quaternion.clone(),target:q};
 }
 if(step<0)show=true;step=i;eye.fov=[1,3,4,5,6,7,8].includes(i)?65:56;eye.updateProjectionMatrix();refresh();
}
el('prev').onclick=()=>go(step-1);el('next').onclick=()=>go(step+1);
el('tAxo').onclick=()=>overview();
el('tPlan').onclick=()=>{if(!plan)show=true;overview('solid',!plan)};
el('rockStyle').onchange=event=>{
 const style=event.target.value;
 if(style!==rockStyle){
  const coast=layers.Coast;
  for(const line of terrainLines.children){line.geometry.dispose();line.material.dispose()}
  terrainLines.clear();
  for(const m of coast.children)if(m.isMesh)m.geometry.dispose();
  coast.clear();coast.add(...makeCoast(style));batch(coast);coast.add(terrainLines);
  // Keep the shadow field in assembled coordinates, even when changing an exploded view.
  for(const group of root.children)group.position.y=0;
  scene.lightStudy=studyLight(T,root,scene.lightStudy);
  rockStyle=style;previous='';
 }
 existing=true;refresh()
};
el('tPolygon').onclick=()=>{
 polygons=!polygons;
 const reveal=polygons&&!existing;
 if(reveal)existing=true;
 refresh();if(reveal&&step<0&&!manualView)fit();
};
el('tRoute').onclick=()=>{show=!show;refresh()};

let manualView=false;
orbit.addEventListener('start',()=>{manualView=true});
el('tExisting').onclick=()=>{
 existing=!existing;if(!existing)polygons=false;
 refresh();
 if(step<0&&!manualView)fit();
};
el('tLine').onclick=()=>{
 white=!white;
 materials.get(0x111111).color.setHex(white?0xffffff:0x111111);
 pen.color.setHex(white?0x7d8285:0xe8e8e8);
 thin.color.setHex(white?0x969996:0xa7a7a7);
 el('tLine').classList.toggle('active',white);el('tLine').setAttribute('aria-pressed',white);refresh();
};
for(const b of document.querySelectorAll('[data-l]'))b.onclick=()=>{
 const next=b.dataset.l;
 if(plan&&next==='solid')return;
 if(mode===next)return;
 if(step<0)return overview(next);
 mode=next;
 if(animation){animation=null;travelled=stops[step].d;go(step)}
 else{eye.position.copy(eyeAt(travelled));refresh()}

};
addEventListener('keydown',e=>{
  if(e.target===el('rockStyle'))return;
  if((step>=0||plan)&&e.key==='Escape')overview();
  if((show||step>=0)&&e.key==='ArrowRight')go(step+1);
  if(step>=0&&e.key==='ArrowLeft')go(step-1);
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
  if(w===viewWidth&&h===viewHeight)return;
  viewWidth=w;viewHeight=h;renderer.setSize(w,h,false);eye.aspect=w/h;eye.updateProjectionMatrix();fit();
}
let viewWidth=0,viewHeight=0;
new ResizeObserver(resize).observe(canvas);refresh();resize();
// Screen-space leaders separate vertically stacked stations at any zoom.
const links=document.createElementNS('http://www.w3.org/2000/svg','svg');
links.classList.add('leaders');el('stations').append(links);
// Fixed CSS width at all device pixel ratios. Use the same tangent samples as the moving eye.
const trace=document.createElementNS('http://www.w3.org/2000/svg','polyline');
trace.setAttribute('fill','none');trace.setAttribute('stroke-width','1.5');
trace.setAttribute('stroke-linejoin','round');links.append(trace);
const corners=line.filter((v,i)=>{
 if(i===0||i===line.length-1)return true;
 if(i%2===0)return false;
 const a=v.clone().sub(line[i-1]).normalize(),b=line[i+2].clone().sub(v).normalize();
 return a.dot(b)<.99999999
});
const guides=dots.map(()=>{
 const line=document.createElementNS('http://www.w3.org/2000/svg','line');
 links.append(line);return line;
});
let previous='';const ray=new T.Raycaster();
function placeDots(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 const cam=step<0?axo:eye;
 const key=[...cam.matrixWorld.elements,cam.zoom,cam.fov,w,h,mode,existing,plan,step,!!animation].join('/');
 if(previous===key)return;previous=key;
 trace.style.display=step<0&&renderer.isWebGLRenderer?'':'none';
 if(step<0&&renderer.isWebGLRenderer)trace.setAttribute('points',corners.map(v=>{
  const p=v.clone().add(route.position).project(cam);return [(p.x+1)*w/2,(1-p.y)*h/2].join(',')
 }).join(' '));
 const occupied=[[w-58,17],[w-102,17],[w-18,17]];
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
    if(xx<14||xx>w-14||yy<14||yy>h-(step>=0?49:14)||occupied.some(([a,b])=>Math.hypot(xx-a,yy-b)<25))continue;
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
    const smooth=u=>T.MathUtils.smoothstep(u,0,1);
    const e=Math.min(.28,650/duration);
    const k=(t<e?t*t/(2*e):t>1-e?1-e-(1-t)*(1-t)/(2*e):t-e/2)/(1-e);
    travelled=from+(to-from)*k;
    eye.position.copy(eyeAt(travelled));
    const sign=Math.sign(to-from);
    const ahead=eyeAt(travelled+sign*1.05),behind=eyeAt(travelled-sign*.4);
    const q=turn(behind,ahead);
    eye.quaternion.copy(origin).slerp(q,smooth(t/(1.5*e))).slerp(target,smooth(1-(1-t)/(1.7*e)));
    if(t===1)animation=null;
  }
  if(step<0)orbit.update();
  if(!dirty)return;
  dirty=false;const cam=step<0?axo:eye;horizon.visible=existing&&step>=0&&mode==="solid";renderer.render(scene,cam);
  el('poster').hidden=true;
  if(show)placeDots();
});
})();
