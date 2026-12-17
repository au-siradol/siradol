const T=require('../three-r160.min.js'),fs=require('fs');
const {root,layers,path,stops,items,surfaces,obstacles,support}=new Function(fs.readFileSync(__dirname+'/shell.js','utf8')+fs.readFileSync(__dirname+'/model.js','utf8')+';return leca(arguments[0])')(T);
// Shared boundaries are legal. Require a positive overlap on every separating axis.
function overlap(a,b){
 for(const tri of [a,b])for(let i=0;i<3;i++){
  const [x,y]=tri[i],[u,v]=tri[(i+1)%3],dx=u-x,dy=v-y;
  const project=([s,t])=>s*dy-t*dx;
  const A=a.map(project),B=b.map(project);
  if(Math.min(Math.max(...A),Math.max(...B))-Math.max(Math.min(...A),Math.min(...B))<=1e-5*Math.hypot(dx,dy))return false
 }
 return true
}
for(const [name,group] of Object.entries(layers)){
 if(['Sea','Coast'].includes(name))continue;
 const planes=new Map(),lines=new Set();
 let duplicates=0,hits=0,count=0;
 group.traverse(m=>{
  if(!m.geometry)return;
  const g=m.geometry,p=g.attributes.position;
  if(m.isLineSegments){
   for(let i=0;i<p.count;i+=2){
    const k=[i,i+1].map(j=>new T.Vector3().fromBufferAttribute(p,j).toArray().map(t=>Math.round(t*1e5)).join(',')).sort().join('/');
    if(lines.has(k))duplicates++;lines.add(k)
   }
   return
  }
  const idx=g.index.array;
  for(let i=0;i<idx.length;i+=3){
   const pts=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,idx[i+j]));
   const n=new T.Triangle(...pts).getNormal(new T.Vector3()),v=n.toArray(),axis=v.map(Math.abs).indexOf(Math.max(...v.map(Math.abs)));
   if(v[axis]<0)n.negate();
   const key=[...n.toArray(),n.dot(pts[0])].map(t=>Math.round(t*1e4)).join('/');
   const tri=pts.map(p=>p.toArray().filter((_,j)=>j!==axis)),xs=tri.map(p=>p[0]);
   if(!planes.has(key))planes.set(key,[]);
   planes.get(key).push({tri,min:Math.min(...xs),max:Math.max(...xs)});count++
  }
 });
 for(const list of planes.values()){
  list.sort((a,b)=>a.min-b.min);
  list.forEach((a,i)=>{
   for(let j=i+1;j<list.length&&list[j].min<a.max-1e-5;j++)if(overlap(a.tri,list[j].tri))hits++;
  })
 }
 console.log(name,count,lines.size,hits,duplicates);
 if(hits||duplicates)process.exitCode=1;
}
// Test finished levels independently of the mesh ray used to construct the route.
const assert=require('assert/strict');
let risers=0,maxTurn=0;
for(const [i,{x,z,p}] of path.entries()){
 const expected=z<158?Math.min(2.55,Math.max(0,(x-667)*2.55/90)):
  z<209?0:z<216.25?-.15*(1+Math.floor((z-209)/1.45+1e-6)):
  x>793.5||z<291?-.75:-.75-.125*Math.max(0,Math.min(8,1+Math.floor((793.5-x)/2+1e-6)));
 assert(Math.abs(expected-p.y)<1e-5,'Floor level '+[i,x,z,expected,p.y]);
 if(!i)continue;
 const a=path[i-1].p,b=path[i+1]?.p;
 if(Math.abs(a.y-p.y)>.06)risers++;
 if(!b)continue;
 const u=new T.Vector2(p.x-a.x,p.z-a.z).normalize(),v=new T.Vector2(b.x-p.x,b.z-p.z).normalize();
 maxTurn=Math.max(maxTurn,Math.acos(Math.max(-1,Math.min(1,u.dot(v))))*180/Math.PI);
}
assert.equal(risers,13);assert(maxTurn<4,'Abrupt bend '+maxTurn);
for(const name of ['Roof','Timber','Walls','Joinery']){
 for(const m of layers[name].children)if(m.isMesh)assert.equal(m.material.color.getHex(),0x111111);
}
for(const x of [351.01,784,1079.99])assert(Math.abs(support(x,144).y-2.55)<.0001);
console.log({maxTurn,risers,samples:path.length});
