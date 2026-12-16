// Run with node tests/firminy-geometry.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const THREE = require('../works/three-r160.min.js');
const context = { THREE };
vm.runInNewContext(fs.readFileSync(require.resolve('../works/firminy-model.js'),'utf8'),context);
const levels = Array.from({length:4},()=>new THREE.Group());
const ground=new THREE.Group();
context.buildFirminy(levels,ground,{ground:new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),solid:new THREE.MeshBasicMaterial({side:THREE.DoubleSide})});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-4, actual+' vs '+expected);
const bounds=levels.map(g=>new THREE.Box3().setFromObject(g,true));
near(bounds[0].max.x-bounds[0].min.x,25.5);
near(bounds[0].max.z-bounds[0].min.z,25.5);
near(bounds[0].min.y,-1.5);
near(bounds[2].max.y,33);
near(new THREE.Box3().setFromObject(levels[3].getObjectByName('Roof surface'),true).max.y,33);
assert.ok(bounds[3].max.y>33,'The sun cannon rises above the concrete rim');
const slabs=levels[3].children.filter(o=>o.geometry.type==='ShapeGeometry');
assert.equal(slabs.length,2);
const angle=33*Math.PI/180;
const elevations=slabs.map(o=>{
  const a=o.geometry.attributes.position;
  const values=Array.from({length:a.count},(_,i)=>a.getY(i)*Math.cos(angle)+a.getZ(i)*Math.sin(angle));
  near(Math.max(...values),Math.min(...values));
  return values[0];
});
near(elevations[0]-elevations[1],.36);
console.log('Firminy geometry OK');

const approach=context.firminyApproach();
for(let i=1;i<approach.length;i++) assert.ok(approach[i].y>approach[i-1].y);
near(approach.at(-1).y,5.4);
near(approach.at(-1).x,-18.05);
near(approach.at(-3).z-approach.at(-1).z,15.15);
for(const name of ['Chapel','Nave']) assert.ok(levels[1].getObjectByName(name).children.length);

const inserts=levels[2].getObjectByName('Orion glazing').geometry.attributes.position;
assert.equal(inserts.count,65*16*3);
for(const name of ['Orion interior','Orion exterior']){
  const surface=levels[2].getObjectByName(name);
  surface.material.side=THREE.DoubleSide;
  const ray=new THREE.Raycaster(new THREE.Vector3(0,11,0),new THREE.Vector3(1,0,0));
  assert.ok(ray.intersectObject(surface).length,'Wall between apertures');
  for(let j=0;j<inserts.count;j+=48){
    ray.ray.origin.set(0,inserts.getY(j),inserts.getZ(j));
    assert.equal(ray.intersectObject(surface).length,0,name+' hole '+j/48);
  }
}
console.log('Approach, seating groups and all 65 Orion openings OK');

// Cast along the three duct axes. Central rays pass through both skins,
// and an offset ray must meet concrete just outside each opening.
function checkBore(names,point,direction,side){
  const surfaces=names.map(name=>levels[3].getObjectByName(name)||levels[2].getObjectByName(name));
  for(const m of surfaces) m.material.side=THREE.DoubleSide;
  const ray=new THREE.Raycaster(point.clone().addScaledVector(direction,-6),direction,0,12);
  assert.equal(ray.intersectObjects(surfaces,false).length,0,names.at(-1));
  ray.ray.origin.add(side);
  for(const m of surfaces.slice(0,2)) assert.ok(ray.intersectObject(m).length,m.name);
}
const V=THREE.Vector3, axis=new V(0,Math.cos(angle),Math.sin(angle));
for(const [name,x,v] of [['Sun',-3.12,-1.04],['Moon',-10.03,3.38]]){
  const center=new V(x,elevations[0]/axis.y-v*axis.z,v*axis.y);
  checkBore(['Roof surface','Roof soffit',name+' lining'],center,axis,new V(1.3,0,0));
}
checkBore(['West interior','West exterior','West lining'],new V(-12.75,14.79,-6.25),
  new V(-1,.364,-.29).normalize(),new V(0,0,1.1));
console.log('All three light cannons open through the shell');

// At each sample, the arch root must be embedded in the rendered wall.
const hood=levels[2].getObjectByName('East hood soffit').geometry.attributes.position;
const east=levels[2].getObjectByName('Orion exterior');
const probe=new THREE.Raycaster(new V(),new V(-1,0,0));
for(let j=0;j<hood.count;j+=6){
  probe.ray.origin.set(18,hood.getY(j),hood.getZ(j));
  const hit=probe.intersectObject(east)[0];
  assert.ok(hit,'Missing facade at arch station '+j/6);
  near(hit.point.x-hood.getX(j),.065);
}
const deck=levels[1].getObjectByName('Ramp deck').geometry.attributes.position;
for(let i=0;i<approach.length;i++){
  const left=new V().fromBufferAttribute(deck,2*i);
  const right=new V().fromBufferAttribute(deck,2*i+1);
  near(left.y,right.y);near(left.distanceTo(right),3.3);
  near(left.lerp(right,.5).distanceTo(approach[i]),0);
  if(i>0&&i+1<approach.length){
    const v=approach[i].clone().sub(approach[i-1]).setY(0);
    const w=approach[i+1].clone().sub(approach[i]).setY(0);
    assert.ok(v.angleTo(w)<.021,'Abrupt bend at '+i);
  }
}
assert.ok(levels[2].children.filter(o=>o.name==='Ribbon web').length>=12*4);
assert.ok(levels[1].getObjectByName('Gallery post'));
console.log('East arch, ramp width and crossfall, supporting elements OK');

// Check the built meshes, not just the numbers used to generate the stairs.
levels[1].updateMatrixWorld(true);
const down=new THREE.Raycaster(new V(),new V(0,-1,0));
for(const [name,count] of [['Gallery stair',14],['North aisle',12]]){
  const stair=levels[1].getObjectByName(name);
  const {shapes,options}=stair.geometry.parameters;
  const profile=shapes.getPoints();
  for(const side of [-.43,0,.43]){
    const at=(x,y)=>stair.localToWorld(new V(x,y,side*options.depth));
    const foot=at(0,profile[0].y);
    down.ray.origin.copy(foot).add(new V(0,.12,0));
    const floor=down.intersectObject(levels[1]).find(h=>h.object.isMesh&&h.object!==stair);
    assert.ok(floor && floor.point.y>=foot.y && floor.point.y<profile[1].y,name+' foot');
    for(let i=0;i<count;i++){
      const a=profile[2*i+1],b=profile[2*i+2];
      for(const fraction of [.1,.5,.9]){
        down.ray.origin.copy(at(a.x+(b.x-a.x)*fraction,a.y+1.95));
        const first=down.intersectObject(levels[1]).find(h=>h.object.isMesh);
        assert.ok(first && Math.abs(first.point.y-a.y)<.001,
          name+' tread '+i+' obstructed by '+first?.object.name+' at '+first?.point.y);
      }
    }
  }
}
console.log('Both flights reach the floor and have clear treads');
for(const [flight,u,v,y] of [['Gallery stair',251,556,8.416],['North aisle',163,580,8.63]]){
  down.ray.origin.set((392-v)/28.75,y+.15,(u-408)/28.75);
  const landing=down.intersectObject(levels[1]).find(h=>h.object.isMesh);
  assert.ok(landing && landing.object.name!==flight && Math.abs(landing.point.y-y)<.001,flight+' landing');
}
console.log('Adjacent landings match the top steps');

ground.updateMatrixWorld(true);
const raft=levels[0].getObjectByName('Raft');
for(const x of [-12.751,-12.749,0,12.749,12.751]){
  for(const z of [-12.751,-12.749,0,12.749,12.751]){
    const inside=Math.max(Math.abs(x),Math.abs(z))<12.75;
    down.ray.origin.set(x,1,z);
    const siteHits=down.intersectObject(ground,true);
    const raftHits=down.intersectObject(raft,false);
    assert.equal(siteHits.length>0,!inside);
    assert.equal(raftHits.length>0,inside);
    near((inside?raftHits:siteHits)[0].point.y,0);
  }
}
console.log('Ground and raft meet at grade without overlapping');
