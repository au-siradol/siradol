const T=require('../three-r160.min.js'),fs=require('fs');
const {root,layers,path,stops,items,surfaces,obstacles,support}=new Function(fs.readFileSync(__dirname+'/shell.js','utf8')+fs.readFileSync(__dirname+'/model.js','utf8')+';return leca(arguments[0],arguments[1])')(T,process.env.LECA_ROCK);
const V=(...a)=>new T.Vector3(...a);
const spatial=new Map(),horizon=[],failures={},profile=[];
const key=(x,z)=>Math.floor(x/3)*1000+Math.floor(z/3);
for(const mesh of [...obstacles,...surfaces]){
 if(mesh.userData.surface==='joint')continue;const geom=mesh.geometry,idx=geom.index.array,attr=geom.attributes.position,kind=mesh.userData.surface;
 for(let i=0;i<idx.length;i+=3){
  const pts=[0,1,2].map(j=>V().fromBufferAttribute(attr,idx[i+j]));
  const bounds=new T.Box3().setFromPoints(pts),{min,max}=bounds;
  if(max.y< -1.91)continue;
  const tri=new T.Triangle(...pts),rec={kind,tri,bounds,pts};
  if(max.y>=-.16&&min.y<=4.16)horizon.push(rec);
  for(let x=Math.floor((min.x-.31)/3);x<=Math.floor((max.x+.31)/3);x++)
   for(let z=Math.floor((min.z-.31)/3);z<=Math.floor((max.z+.31)/3);z++){
    const id=x*1000+z;if(!spatial.has(id))spatial.set(id,[]);spatial.get(id).push(rec)
   }
 }
}
const slices=new Map();
function slice(y){
 if(slices.has(y))return slices.get(y);
 const cut=[];
 for(const {pts,bounds:{min,max}} of horizon){
  if(min.y>y||max.y<=y)continue;
  let pair=[];
  for(let j=0;j<3;j++){
   const u=pts[j],v=pts[(j+1)%3];
   if((u.y>y)!=(v.y>y))pair.push(u.clone().lerp(v,(y-u.y)/(v.y-u.y)))
  }
  if(pair.length===2)cut.push(pair)
 }
 if(slices.size<30)slices.set(y,cut);
 return cut
}
// Fixed seaward fan sampled every degree so turning the camera cannot simulate a reveal.
function visible(p){
 const rays=new Uint8Array(61);
 for(const [a,b] of slice(p.y+1.6)){
  let x=a.x-p.x,z=a.z-p.z,u=b.x-p.x,v=b.z-p.z;
  if(Math.max(z,v)<=0||Math.min(x,u)>.578*Math.max(z,v)||Math.max(x,u)<-.578*Math.max(z,v))continue;
  if(z<=0){x+=(u-x)*(-z)/(v-z);z=1e-8}
  if(v<=0){u+=(x-u)*(-v)/(z-v);v=1e-8}
  const A=Math.atan2(x,z)*180/Math.PI,B=Math.atan2(u,v)*180/Math.PI;
  const lo=Math.max(0,Math.ceil(30+Math.min(A,B))),hi=Math.min(60,Math.floor(30+Math.max(A,B)));
  if(lo<=hi)rays.fill(1,lo,hi+1)
 }
 return rays.reduce((n,a)=>n+1-a,0)
}
const body=new T.Box3(),foot=new T.Box3();
for(const [i,q] of path.entries()){
 const {p,x,z}=q;
 const bad=k=>{(failures[k]??=[]).push([i,x.toFixed(2),z.toFixed(2)])};
 body.min.set(p.x-.28,p.y+.015,p.z-.28);body.max.set(p.x+.28,p.y+1.80,p.z+.28);
 foot.min.set(p.x-.28,p.y-.16,p.z-.28);foot.max.set(p.x+.28,p.y+.01,p.z+.28);
 for(const {kind,tri,bounds} of spatial.get(key(p.x,p.z))||[]){
  if(['paving','ramp','stair','bridge'].includes(kind)){
   if(bounds.max.y>p.y+.171&&new T.Box3(V(p.x-.28,p.y+.171,p.z-.28),body.max).intersectsTriangle(tri))bad('step');
   continue
  }
  if(body.intersectsBox(bounds)&&body.intersectsTriangle(tri))bad(kind);
  if(['Sea','footbath','pool'].includes(kind)&&foot.intersectsBox(bounds)&&foot.intersectsTriangle(tri))bad('wet feet');
 }
 for(const dx of [-.28,.28])for(const dz of [-.28,.28]){
  const hit=support(x+dx*4.04,z+dz*4.04);
  if(!hit||Math.abs(hit.y-p.y)>.17)bad('edge')
 }
 if(i%4===0||stops.some(s=>s.index===i)||i===path.length-1)profile.push({i,d:q.d,x,z,clear:visible(p)})
}
for(const [k,arr] of Object.entries(failures))console.log(k,arr.length,arr[0],arr.at(-1));
if(Object.keys(failures).length)process.exitCode=1;
for(const [i,q] of profile.entries())if(!i||!!q.clear!==!!profile[i-1].clear||q.clear===61&&profile[i-1].clear!==61)console.log(q)
if(stops.length!==14||stops.some((s,i)=>i&&s.d<=stops[i-1].d))throw Error('Station order');
const counts=stops.map(s=>profile.find(q=>q.i===s.index).clear);
if(counts[0]!==61||counts[2]||counts[8]||!counts[10]||counts[10]>=61||counts[11]!==61)throw Error('Horizon regression');
console.log(stops.map(s=>profile.find(q=>q.i===s.index).clear))
if(process.env.LECA_ROCK){console.log(process.env.LECA_ROCK, path.length, Object.keys(failures));return}
fs.writeFileSync('/tmp/lecadata.json',JSON.stringify({items,path,stops,profile,failures}));
// Editable OBJ in metres, Y up. Keep finish groups separate.
let obj='# Leca | approximate metric study | Y up\nmtllib Leca.mtl\n',mtl='',offset=1,seen=new Set();
for(const g of Object.values(layers)){
 obj+='o '+g.name+'\n'
 for(const m of g.children)if(m.isMesh){
  const hex=m.material.color.getHexString();
  if(!seen.has(hex)){seen.add(hex);mtl+='newmtl finish_'+hex+'\nKd '+hex.match(/../g).map(v=>(parseInt(v,16)/255).toFixed(4)).join(' ')+'\n'}
  obj+='usemtl finish_'+hex+'\n';
  const a=m.geometry.attributes.position,ix=m.geometry.index?.array||Array.from({length:a.count},(_,i)=>i);
  for(let i=0;i<a.count;i++)obj+='v '+new T.Vector3().fromBufferAttribute(a,i).toArray().map(v=>v.toFixed(5)).join(' ')+'\n';
  for(let i=0;i<ix.length;i+=3)obj+='f '+[ix[i],ix[i+1],ix[i+2]].map(v=>v+offset).join(' ')+'\n';
  offset+=a.count;
 }
}
let out=__dirname+'/../../studies/Leca/';
fs.writeFileSync(out+'Leca.obj',obj);fs.writeFileSync(out+'Leca.mtl',mtl);
// Section through the selected changing bay
let sections=[];
for(const g of [layers.Joinery,layers.Timber,layers.Roof,layers.Walls,layers.Deck]){
 for(const m of g.children)if(m.isMesh){
 const a=m.geometry.attributes.position,ix=m.geometry.index?.array||Array.from({length:a.count},(_,i)=>i);
 for(let i=0;i<ix.length;i+=3){
 let line=[];
 for(let j=0;j<3;j++){
 let u=new T.Vector3().fromBufferAttribute(a,ix[i+j]),v=new T.Vector3().fromBufferAttribute(a,ix[i+(j+1)%3]);
 const X=(729-725)/4.04;
 if((u.x<X)!=(v.x<X)){u.lerp(v,(X-u.x)/(v.x-u.x));line.push([u.z*4.04+250,u.y])}
 }
 if(line.length===2)sections.push(line);
 }}
}
fs.writeFileSync('/tmp/lesection.json',JSON.stringify(sections))
