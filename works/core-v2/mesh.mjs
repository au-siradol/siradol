// Coordinates in metres. Plan arrays [x,z], shell nodes [x,y,z], Y upwards.
const cross=([x,y],[u,v])=>x*v-y*u, sub=(a,b)=>a.map((v,i)=>v-b[i]);
const turn=(a,b,c)=>cross(sub(b,a),sub(c,a));
const length=(a,b)=>Math.hypot(...sub(a,b));
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const key=p=>p.map(v=>Math.round(v*1e7)).join(',');
const edges=p=>p.map((a,i)=>[a,p[(i+1)%p.length]]);
const area=p=>Math.abs(edges(p).reduce((s,[a,b])=>s+cross(a,b),0))/2;
function inside(p,poly){
 let hit=false;
 for(const [a,b] of edges(poly)) if((a[1]>p[1])!==(b[1]>p[1]) && turn(a,b,p)*(b[1]-a[1])>0)hit=!hit;
 return hit;
}
function stations(a,b,h){
 const n=Math.max(1,Math.ceil(length(a,b)/h));
 return Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
}
function onLine(p,a,b){
 const d=length(a,b);
 return Math.abs(turn(a,b,p))<1e-7*d && length(p,a)+length(p,b)<d+1e-7;
}
// Bowyer-Watson triangulation. Recover boundary, hole and bearing edges by
// conforming subdivision. No projected or floating wall connections.
function triangulate(points){
 const n=points.length,p=points.concat([[-5000,-4000],[5000,-4000],[0,5000]]);
 function triangle(i,j,k){
  const a=p[i],b=sub(p[j],a),c=sub(p[k],a),d=2*cross(b,c);
  if(Math.abs(d)<1e-13)return null;
  const B=b[0]**2+b[1]**2,C=c[0]**2+c[1]**2;
  const x=(B*c[1]-C*b[1])/d,y=(C*b[0]-B*c[0])/d;
  return {ids:d>0?[i,j,k]:[j,i,k],x:a[0]+x,y:a[1]+y,r:x*x+y*y};
 }
 let tris=[triangle(n,n+1,n+2)];
 for(let k=0;k<n;k++){
  const [x,y]=p[k],rim=new Map();
  tris=tris.filter(t=>{
   if((x-t.x)**2+(y-t.y)**2>=t.r-1e-13)return true;
   for(const [i,j] of edges(t.ids))if(!rim.delete(j+','+i))rim.set(i+','+j,[i,j]);
   return false;
  });
  for(const [i,j] of rim.values()){const t=triangle(i,j,k);if(t)tris.push(t)}
 }
 return tris.filter(t=>t.ids.every(i=>i<n)).map(t=>t.ids);
}
function plate({outline,holes},lines,h){
 const pts=[],seen=new Map(),segments=[...edges(outline),...holes.flatMap(edges),...lines];
 function add(p){
  if(!seen.has(key(p))){seen.set(key(p),pts.length);pts.push(p)}
 }
 for(const [a,b] of segments){
  if(length(a,b)<1e-6)throw Error('Zero length boundary or wall');
  for(const [c,d] of segments){
   const u=sub(b,a),v=sub(d,c),det=cross(u,v);
   if(Math.abs(det)<1e-10)continue;
   const p=mix(a,b,cross(sub(c,a),v)/det);
   if(onLine(p,a,b)&&onLine(p,c,d))add(p);
  }
  for(const p of stations(a,b,h))add(p);
 }
 const valid=p=>inside(p,outline)&&!holes.some(r=>inside(p,r));
 const xs=outline.map(p=>p[0]),zs=outline.map(p=>p[1]);
 for(let x=Math.min(...xs)+h/2;x<Math.max(...xs);x+=h)
  for(let z=Math.min(...zs)+h/2;z<Math.max(...zs);z+=h){
   const p=[x,z];
   if(valid(p)&&!segments.some(([a,b])=>Math.abs(turn(a,b,p))<.27*h*length(a,b)&&
     length(a,p)+length(b,p)<length(a,b)+h))add(p);
  }
 const chain=([a,b])=>pts.map((_,i)=>i).filter(i=>onLine(pts[i],a,b)).sort((i,j)=>length(pts[i],a)-length(pts[j],a));
 for(let pass=0;pass<12;pass++){
  const faces=triangulate(pts).filter(t=>valid([0,1].map(k=>t.reduce((s,i)=>s+pts[i][k]/3,0))));
  const links=new Set();
  for(const t of faces)for(const [i,j] of edges(t)){links.add(i+','+j);links.add(j+','+i)}
  const missing=[];
  for(const line of segments){
   const ids=chain(line);
   for(let i=1;i<ids.length;i++)if(!links.has(ids[i-1]+','+ids[i]))missing.push(mix(pts[ids[i-1]],pts[ids[i]],.5));
  }
  if(!missing.length){
   const net=area(outline)-holes.reduce((s,r)=>s+area(r),0);
   if(Math.abs(net-faces.reduce((s,t)=>s+area(t.map(i=>pts[i])),0))>1e-6)throw Error('Plate area mismatch');
   return {pts,faces,chain,net};
  }
  if(missing.length>200||pts.length>2400)break;
  missing.forEach(add);
 }
 throw Error('Cannot connect wall to slab. Check the outline, offsets and stair openings.');
}
export function mesh(model,h){
 if(!(h>=.35 && h<=4))throw Error('Invalid mesh spacing');
 const {floors,H,t,w}=model,points=[],ids=new Map(),elements=[],fixed=[],areas=[];
 const paths=floors.map(f=>f.wall.slice(1).map((b,i)=>[f.wall[i],b]));
 floors.forEach((f,i)=>{if(f.box)for(const [a,b] of edges(f.outline)){
   const chain=[a,...f.wall.filter(p=>onLine(p,a,b)&&length(p,a)>1e-7&&length(p,b)>1e-7),b].sort((p,q)=>length(a,p)-length(a,q));
   chain.slice(1).forEach((q,k)=>paths[i].push([chain[k],q]));
 }});
 const node=([x,z],y)=>{
  const p=[x,y,z],k=key(p);
  if(!ids.has(k)){ids.set(k,points.length);if(y===0)fixed.push(points.length);points.push(p)}
  return ids.get(k);
 };
 let prev;
 floors.forEach((f,i)=>{
  const y=(i+1)*H-t/2,y0=i?y-H:0;
  const top=plate(f,paths[i].concat(paths[i+1]||[]),h);
  areas.push(top.net);
  for(const face of top.faces)elements.push({ids:face.map(k=>node(top.pts[k],y)),t,floor:i,slab:true});
  // Shared row elevations give the door jambs and lintel common nodes.
  for(const [seg,line] of paths[i].entries()){
   const [a,b]=line,n=Math.ceil((y-y0)/h);
   const row=m=>m?m.chain(line).map(k=>m.pts[k]):stations(a,b,h);
   const levels=Array.from({length:n},(_,k)=>y0+(y-y0)*(k+1)/n);
   if(f.cellar){
    if(y-y0<=2.15)throw Error('Increase the storey height to leave room for a cellar lintel');
    if(!levels.some(v=>Math.abs(v-2.1)<1e-7))levels.push(2.1);
    levels.sort((a,b)=>a-b);
   }
   let lo=row(prev),base=y0;
   for(let j=1;j<=levels.length;j++){
    const hi=row(j===levels.length?top:null),end=levels[j-1];
    if(seg===f.doorSegment && end<=2.1+1e-7){base=end;lo=hi;continue}
    let l=0,r=0;
    while(l+1<lo.length||r+1<hi.length){
     const u=node(lo[l],base),v=node(hi[r],end);
     const step=r+1===hi.length||(l+1<lo.length&&length(a,lo[l+1])<=length(a,hi[r+1]));
     const tri=step?[u,node(lo[++l],base),v]:[u,node(hi[++r],end),v];
     elements.push({ids:tri,t:w,floor:i,slab:false});
    }
    base=end;lo=hi;
   }
  }
  prev=top;
 });
 return {points,elements,fixed,areas};
}
