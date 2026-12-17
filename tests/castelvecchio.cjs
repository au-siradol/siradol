const T=require('../works/three-r160.min.js'), assert=require('node:assert/strict');
const {root,wires,path,stops,layers,old,modern,S}=require('../works/castelvecchio/model.js')(T);
root.updateMatrixWorld(true);
const meshes=[];
root.traverse(o=>{if(o.isMesh)meshes.push(o)});
function hits(p,d,max){
  const ray=new T.Raycaster(p,d,0,max);
  return meshes.flatMap(o=>ray.intersectObject(o,false)).sort((a,b)=>a.distance-b.distance);
}
assert.equal(stops.length,23);
assert.ok(Math.abs(S*1100-300)<.01);
for(const name of ['Mastio','Torre 02','Torre 03','Torre 04','Torre 05','Torre 06','Torre 07','Gallery A','Gallery B','Reggia C','Ponte Scaligero']){
 assert.ok(layers[name].children.length,name);
 assert.equal(layers[name].children[0].material,old[0]);
}
for(const name of ['Sacello','Covered link','Passerella','Gallery slabs','Cangrande canopy']){
 assert.equal(layers[name].children[0].material,modern[0]);
}
assert.notEqual(old[0],modern[0]);
for(const [name,h] of [['Mastio',41],['Roof structures',17.2],['Gallery slabs',5.95]]){
 assert.ok(Math.abs(new T.Box3().setFromObject(layers[name]).max.y-h)<.2,name);
}
for(const mesh of meshes)assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
const up=new T.Vector3(0,1,0),down=up.clone().negate();
for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],dir=b.p.clone().sub(a.p).normalize(),length=b.d-a.d;
  assert.ok(length>0);
  if(i>1){
    const incoming=a.p.clone().sub(path[i-2].p).setY(0);
    assert.ok(incoming.angleTo(dir.clone().setY(0))<Math.PI/12,'abrupt turn '+i);
  }
  for(const y of [.32,1.6,1.83]){
    assert.equal(hits(a.p.clone().addScaledVector(up,y),dir,length).length,0,'blocked segment '+i);
  }
  const shoulder=new T.Vector3(dir.z,0,-dir.x).normalize();
  for(const offset of [-.24,.24]){
    const origin=a.p.clone().addScaledVector(shoulder,offset).addScaledVector(up,1.2);
    assert.equal(hits(origin,dir,length).length,0,'shoulder clearance '+i);
  }
  // Flat floors have a tighter tolerance than interpolated stair inclines.
  const tolerance=a.p.y===b.p.y?.06:.26;
  const count=Math.ceil(length*4);
  for(let j=0;j<=count;j++){
    const p=a.p.clone().lerp(b.p,j/count);
    assert.ok(hits(p.clone().addScaledVector(up,tolerance),down,tolerance*2+.001).length,'gap '+i);
    assert.equal(hits(p.clone().addScaledVector(up,.29),up,1.57).length,0,'headroom '+i);
  }
}
for(const s of stops){
  assert.equal(path[s.index].d,s.d);
  assert.ok(path[s.index].p.equals(s.p));
  const eye=s.p.clone().addScaledVector(up,1.6);
  if(s.name==='Sacello'||s.name==='Sculpture gallery'){
    assert.equal(hits(eye,s.target.clone().sub(eye).normalize(),15)[0]?.object.parent.name,'Sacello');
  }
  if(['Painting gallery','Enfilade'].includes(s.name)){
    assert.equal(hits(eye,s.target.clone().sub(eye).normalize(),25).length,0,s.name);
  }
  if(/Cangrande|rider/.test(s.name)){
    // A line of sight to the centre may pass straight through the open loops.
    const rider=wires[0].proxy,pts=rider.geometry.attributes.position;
    assert.equal(rider.parent.parent.name,'Cangrande figure');
    let visible=0;
    for(let j=0;j<pts.count;j+=20){
      const d=new T.Vector3().fromBufferAttribute(pts,j).applyMatrix4(rider.matrixWorld).sub(eye);
      const distance=d.length();
      if(d.angleTo(s.target.clone().sub(eye))<.32&&!hits(eye,d.normalize(),distance-.01).length)visible++;
    }
    assert.ok(visible>12,s.name+' visible wire samples '+visible);
  }
}
console.log(stops.length+' stations, '+(path.length-1)+' segments and three Cangrande views passed');
// Check floor ownership beyond the camera centre, including the stair beside the rider.
function floorAt(x,z,y,owner){
 const rayStart=new T.Vector3((x-615)*S,y+.45,(z-320)*S);
 const surfaces=hits(rayStart,down,.46);
 assert.ok(surfaces.length,'no floor at '+[x,z]);
 assert.ok(Math.abs(surfaces[0].distance-.45)<.012,'wrong height at '+[x,z]);
 assert.deepEqual([...new Set(surfaces.map(h=>h.object.parent.name))],[owner],String([x,z]));
}
for(const x of [555,560,564,569,575,578])floorAt(x,285,4.45,'Lower link');
for(const x of [521,530,540,542])floorAt(x,254,4.45,'Lower link');
for(const x of [710,716,749,754])floorAt(x,294,5.95,'Gallery slabs');
for(let i=0;i<9;i++)floorAt(633,293.5-i,4.35+(i+1)*1.6/9,'Passerella');
for(let i=0;i<17;i++)floorAt(860-(i+.5)*19/17,267.5,3.02+(i+1)*2.93/17,'Vertical circulation');
console.log('Floor seams and stair profiles passed');
const frames=layers['Galleria facade A'].children.filter(o=>o.name.startsWith('Arched frame'));
assert.equal(frames.length,9);
for(const frame of frames){
 const shape=frame.geometry.parameters.shapes;
 assert.ok([6,8].includes(shape.holes.length),frame.name);
 assert.equal(frame.children.length,1);
}
assert.equal(layers['Entry walk'].children.length,2);
assert.equal(layers['Sculpture studies'].children.length,8);
assert.equal(layers['Painting studies'].children.length,30);
for(const [x,z] of [[779,407],[827,395],[828,310],[842,310]]){
 floorAt(x,z,.14,'Entry walk');
}
console.log('Frames, approach and exhibition studies passed');
// Sacello courses are single strokes, including at the two returns.
const lines=layers.Sacello.children.find(o=>o.userData.joints).geometry.attributes.position;
const segments=new Set();
for(let i=0;i<lines.count;i+=2){
 const ends=[i,i+1].map(k=>new T.Vector3().fromBufferAttribute(lines,k).toArray().join(','));
 const key=ends.sort().join('/');
 assert.ok(!segments.has(key),'duplicate Sacello stroke');segments.add(key);
}
assert.equal(segments.size,109);
// A roof facet must stay planar, face upward and remain above its base.
const pitches=layers['Roof structures'].children;
for(const mesh of pitches){
 const g=mesh.geometry,p=g.attributes.position,n=p.count/2;
 const at=i=>new T.Vector3().fromBufferAttribute(p,i);
 const plane=new T.Plane().setFromCoplanarPoints(...[0,1,2].map(i=>at(g.index.getX(i))));
 assert.ok(plane.normal.y>0);
 for(let i=0;i<n;i++){
  assert.ok(Math.abs(plane.distanceToPoint(at(i)))<.0001,'folded roof facet');
  assert.ok(at(i).y>at(i+n).y,'inverted roof fascia');
 }
}
for(const [x,z] of [[395,230],[418,283],[470,256],[491,339],[499,476],[536,431],[550,417],[857,267],[873,278],[872,289],[897,349],[855,410]]){
 const ray=new T.Raycaster(new T.Vector3((x-615)*S,0,(z-320)*S),up);
 const faces=ray.intersectObjects(pitches,false).filter(h=>h.face.normal.y>0);
 assert.equal(faces.length,1,'missing or overlapping slope at '+[x,z]);
}
console.log(pitches.length+' planar roof facets and coverage passed');
const roofs=Object.entries(layers).filter(([k])=>/roof|cap|attic/i.test(k)).flatMap(([,g])=>g.children.filter(o=>o.isMesh));
for(const [x0,x1,z0,z1,base,ceiling] of [[405,517,248,299,4.45,13.7],[637,852,269,300,.085,11.7]]){
 for(let x=x0;x<x1;x++)for(let z=z0;z<z1;z++){
  const p=new T.Vector3((x-615)*S,base,(z-320)*S);
  const r=new T.Raycaster(p,up,0,ceiling-base-.001);
  assert.equal(r.intersectObjects(roofs,false).length,0,'roof inside gallery '+[x,z]);
 }
}
console.log('Sacello joints and roof clearances passed');
// Each side is one closed comb-shaped profile. No upright edge may cross the top.
const rails=meshes.filter(m=>m.name==='Stair guard');
assert.equal(rails.length,8);
for(const rail of rails){
 const pts=rail.geometry.parameters.shapes.getPoints(),run=pts[1].x,rise=pts[1].y-.99;
 for(const p of pts.slice(2,-1))assert.ok(p.y<=.94+p.x/run*rise+1e-6,'post projects into handrail');
}
for(const name of ['Stair guard','Continuous grip'])
 assert.equal(layers['Stair rails'].children.filter(m=>m.name===name).length,2);
assert.equal(layers['Exit handrails'].children.filter(m=>m.name==='Continuous grip').length,2);
const hangers=layers['Suspension lines'].children[0].geometry.attributes.position;
assert.equal(hangers.count,60);
layers['Painting studies'].children.forEach((m,i)=>{
 const start=new T.Vector3().fromBufferAttribute(hangers,i*2);
 assert.ok(start.distanceTo(m.position.clone().add(new T.Vector3(0,m.scale.y/2,0)))<.00001);
});
assert.equal(root.getObjectByName('Stone border').geometry.attributes.position.count,40);
assert.equal(layers['Sculpture studies'].children.length,8);
for(const g of layers['Sculpture studies'].children)assert.ok(g.children.some(o=>o.isLineSegments));
console.log('Eight continuous stair guards passed');

assert.equal(wires.length,9);
for(const w of wires){
 const tube=w.tube().geometry,pts=tube.attributes.position;
 assert.ok(pts.array.every(Number.isFinite));
 for(let j=0;j<pts.count;j+=8){
  const a=new T.Vector3().fromBufferAttribute(pts,j),b=new T.Vector3().fromBufferAttribute(pts,j+4);
  assert.ok(Math.abs(a.distanceTo(b)-.009525)<.000001,'tube diameter');
 }
}
console.log('9 spatial wire groups checked at 3/8 inch OD');
