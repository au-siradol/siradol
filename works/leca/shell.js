// Surface union of extruded, possibly concave, footprints. Keep separate
// storeys for Exploded, and retain surface labels for walkability tests.
function cleanShell(T,parts,pen,thin){
 const eps=1e-7,V=(...a)=>new T.Vector3(...a);
 const bounds=points=>new T.Box3().setFromPoints(points).expandByScalar(eps);
 const plane=(a,b,c)=>new T.Plane().setFromCoplanarPoints(a,b,c);
 function prepare(s){
  const {points:p,n,tri}=s;
  s.bounds=bounds(p);
  const side=(i,j)=>plane(p[i],p[i+n],p[j+n]);
  const loop=Array.from({length:n},(_,i)=>i);
  const walls=loop.map(i=>side(i,(i+1)%n));
  const convex=walls.every(w=>p.every(a=>w.distanceToPoint(a)<eps));
  const [a,b,c]=tri[0],low=plane(p[a],p[b],p[c]),high=plane(p[c+n],p[b+n],p[a+n]);
  s.cells=convex?[[low,high,...walls]]:tri.map(([i,j,k])=>[low,high,side(i,j),side(j,k),side(k,i)]);
  s.faces=[];
  for(const [i,j,k] of tri)s.faces.push([p[i],p[j],p[k]],[p[k+n],p[j+n],p[i+n]]);
  for(let i=0;i<n;i++){const j=(i+1)%n;s.faces.push([p[i],p[i+n],p[j+n],p[j]])}
 }
 // Split only when the intersection has positive area. Co-oriented boundary
 // patches are owned by the first part, opposite interfaces disappear.
 function outside(poly,cell,normal,keep){
  let inner=poly,outer=[];
  for(const h of cell){
   const d=inner.map(q=>h.distanceToPoint(q)),lo=Math.min(...d),hi=Math.max(...d);
   if(lo>=-eps){
    if(hi>eps||keep&&normal.dot(h.normal)>.999999)return [poly];
    continue;
   }
   if(hi<=eps)continue;
   const left=[],right=[];
   for(let i=0;i<inner.length;i++){
    const j=(i+1)%inner.length;
    if(d[i]<=eps)left.push(inner[i]);
    if(d[i]>=-eps)right.push(inner[i]);
    if(d[i]<-eps&&d[j]>eps||d[i]>eps&&d[j]<-eps){
     const t=inner[i].clone().lerp(inner[j],d[i]/(d[i]-d[j]));
     left.push(t);right.push(t)
    }
   }
   if(left.length<3)return [poly];
   if(right.length>=3)outer.push(right);
   inner=left
  }
  return outer
 }
 // Group collinear spans so partial seams and T junctions cancel even if
 // opposite faces use different triangulations.
 const runs=new Map();
 function edge(a,b,normal,style){
  const dir=b.clone().sub(a);
  if(dir.lengthSq()<1e-12)return;
  dir.normalize();
  if((Math.abs(dir.x)>eps?dir.x:Math.abs(dir.y)>eps?dir.y:dir.z)<0)dir.negate();
  const t=a.dot(dir),u=b.dot(dir),o=a.clone().addScaledVector(dir,-t);
  const key=Math.round(dir.x*1e5)+','+Math.round(dir.y*1e5)+','+Math.round(dir.z*1e5)+','+
   Math.round(o.x*1e5)+','+Math.round(o.y*1e5)+','+Math.round(o.z*1e5);
  if(!runs.has(key))runs.set(key,{dir,o,spans:[]});
  runs.get(key).spans.push({a:Math.min(t,u),b:Math.max(t,u),normal,style})
 }
 parts.forEach(prepare);
 // Sweep by x, then restore source order for deterministic clipping.
 const active=[];
 for(const s of [...parts].sort((a,b)=>a.bounds.min.x-b.bounds.min.x)){
  s.near=[];
  for(let j=active.length-1;j>=0;j--){
   const v=active[j];
   if(v.bounds.max.x<s.bounds.min.x){active.splice(j,1);continue}
   if(s.bounds.intersectsBox(v.bounds)){s.near.push(v);v.near.push(s)}
  }
  active.push(s)
 }
 for(const s of parts){
  const near=s.near.sort((a,b)=>a.id-b.id);
  const xyz=[],indices=[];
  for(const face of s.faces){
   const h=plane(face[0],face[1],face[2]),box=bounds(face);
   let pieces=[face];
   for(const other of near){
    if(!other.bounds.intersectsBox(box))continue;
    for(const cell of other.cells){
     if(pieces.length===1)pieces=outside(pieces[0],cell,h.normal,s.id<other.id);
     else pieces=pieces.flatMap(q=>outside(q,cell,h.normal,s.id<other.id));
     if(!pieces.length)break
    }
    if(!pieces.length)break
   }
   for(const q of pieces){
    const offset=xyz.length/3;
    q.forEach((v,i)=>{xyz.push(...v.toArray());edge(v,q[(i+1)%q.length],h.normal,s.edges)});
    for(let j=1;j<q.length-1;j++){
     if(new T.Triangle(q[0],q[j],q[j+1]).getArea()>1e-10)indices.push(offset,offset+j,offset+j+1)
    }
   }
  }
  const g=s.mesh.geometry;
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(indices);
  if(!indices.length)s.mesh.removeFromParent()
 }
 const lines=[[],[]];
 for(const {dir,o,spans} of runs.values()){
  const knots=[...new Set(spans.flatMap(e=>[e.a,e.b]))].sort((a,b)=>a-b);
  for(let i=1;i<knots.length;i++){
   const a=knots[i-1],b=knots[i];if(b-a<1e-5)continue;
   const m=(a+b)/2,active=spans.filter(e=>e.a<m&&e.b>m);
   if(!active.some(e=>e.style)||active.length>1&&active.every(e=>e.normal.dot(active[0].normal)>.9135))continue;
   lines[active.some(e=>e.style===2)?1:0].push(o.clone().addScaledVector(dir,a),o.clone().addScaledVector(dir,b))
  }
 }
 lines.forEach((pts,i)=>{if(pts.length)parts[0].group.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts),i?thin:pen))})
}
