// Run with --bake to refresh the offline gravity report.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const file = require('node:path').join(__dirname,'../works/gc-prostho-cidori.html');
const src = fs.readFileSync(file,'utf8');
function part(start,end) {
  const i=src.indexOf(start),j=src.indexOf(end,i);
  assert(i>=0 && j>i,start);
  return src.slice(i,j);
}
// Check the actual assembly functions and compare the samples with the cut areas.
const joint=new Function([
  part('const S = 0.001','/* ---------- scene'),
  part('const HS =','const J ='),part('const ease =','let jointFacts'),
  'return {pose,overlapStep,netSections,CHECK_STEPS,ROD};'
].join('\n'))();
for(let k=0;k<=joint.CHECK_STEPS;k++) assert.equal(joint.overlapStep(k),0,'Joint step '+k);
const sections=joint.netSections();
assert.equal(sections.post,0.25);
assert.equal(sections.bz,0.25);
assert(Math.abs(sections.bx-Math.PI/16)<0.002);
assert(joint.pose(1).th===0);
assert.equal(joint.pose(0).th,-Math.PI/2);
console.log('Joint sections',sections);
const lockingPolygon=new Function(part('const HS =','const J =')+
  part('function lockingPolygon','function updateContacts')+'return lockingPolygon;')();
function areaYZ(poly){
  return Math.abs(poly.reduce((a,[,y,z],i)=>{
    const q=poly[(i+1)%poly.length];
    return a+y*q[2]-z*q[1];
  },0))/2;
}
assert.equal(areaYZ(lockingPolygon(-Math.PI/2)),0);
assert.equal(areaYZ(lockingPolygon(0)),1800);
for(let deg=1;deg<=90;deg++){
  const poly=lockingPolygon((deg-90)*Math.PI/180);
  assert(poly.length<=8);
  assert(poly.every(([x,y,z])=>x===-30 && y>=-1e-8 && y<=30.000001 && Math.abs(z)<=30.000001));
}
const code=[
  part('const S = 0.001','/* ---------- scene'),
  part('const PLANS =','const NODE_W'),part('const CORE =','// an opening'),
  'const wallBounds=[], concretePanel=(...box)=>wallBounds.push(box);',
  part('function stairPlans','// Stair meshes'),part('function faceLoad','function outerShell'),
  part('function wallRun','// Roof profile'),
  part('const ELEV_N','let latMeshes'),part('const STUB =','function applyFade'),
  part('const LP3 =','// End of frame functions'),
  'return {combineActions,faceLoad,stairPlans,LV,compileFrame,pointResponse,beamLevel,latticeBars,latticeEnds,latticeNodes,memberBox,clearBox,screenTies,floorAt,wallBounds,lp3Model,lp3Loads,lp3Solve,lp3Apply,lp3Forces,gridEdges,CORE,LIFT,STEEL_ST,toX,toZ,SLAB_X,disconnectedEdges,rejectedEdges};'
].join('\n');
const f=new Function(code)(),m=f.lp3Model(true);
// The camera may orbit to either side. The dominant face normal, not the
// camera orientation or the previous pick, supplies the axis and sign.
for(const [normal,axis,sign] of [
  [[0,1,0],1,-1],[[.06,.998,0],1,-1],[[1,0,0],0,-1],[[-1,0,0],0,1],
  [[0,0,1],2,-1],[[0,0,-1],2,1]
]) assert.deepEqual(f.faceLoad(normal),{axis,sign});
const {rear,gallery}=f.stairPlans();
for(const [steps,bay,lo,hi,count,splits] of [
  [rear,f.CORE,f.LV.f1,f.LV.f2,18,[7,8]],
  [gallery,f.STEEL_ST,f.LV.f2,f.LV.f3,17,[4,5,11,12]]
]){
  assert.equal(steps.length,count);
  const rise=(hi-lo)/(count+1);
  assert.deepEqual(steps.flatMap(({poly},i)=>poly.length===3?[i]:[]),splits);
  const mid=({poly},axis)=>poly.reduce((sum,p)=>sum+p[axis],0)/poly.length;
  assert(mid(steps[0],1)>mid(steps.at(-1),1));
  assert((mid(steps[1],0)-mid(steps[0],0))*(steps===rear?-1:1)>0);
  assert((mid(steps.at(-1),0)-mid(steps.at(-2),0))*(steps===rear?1:-1)>0);
  steps.forEach(({poly,y},i)=>{
    assert(Math.abs(y-(i?steps[i-1].y:lo)-rise)<1e-7);
    assert(poly.every(([x,z])=>x>=bay.x[0]&&x<=bay.x[1]&&z>=bay.z[0]&&z<=bay.z[1]));
    if(i)assert(poly.filter(([x,z])=>steps[i-1].poly.some(([a,b])=>a===x&&b===z)).length>=2);
  });
  assert(Math.abs(hi-steps.at(-1).y-rise)<1e-7);
}
// Check clearances for the analysed segments as well as exposed tips.
for(const [a,b,d] of m.bars)assert(f.clearBox(f.memberBox(...m.nodes[a],d)));
const all=f.latticeNodes(0),ends=f.latticeEnds(all);
for(const box of [...ends.stub,...ends.cap])assert(f.clearBox(box));
for(const h of [4,9,14])assert(f.gridEdges.has([42,8,h,0].join(',')));
assert(!all.has('37,9,14') && all.has('37,9,16'));
assert(all.has('7,4,9') && !all.has('7,4,15'));
assert.equal(f.beamLevel(7),3510);
assert.equal(f.beamLevel(13),6510);
assert(!f.floorAt(13300,7600,7) && !f.floorAt(13300,7600,13));
assert(!f.floorAt(10000,7000,7) && f.floorAt(10000,7000,13));
assert(f.floorAt(14000,4000,7) && !f.floorAt(14000,4000,13));
const bare=f.lp3Model(true,null,false);
assert.deepEqual(bare.mechanisms.map(g=>g.length),[54,36]);
assert.equal(bare.dropped,153);
assert.equal(m.dropped,0);
assert.equal(m.mechanisms.length,0);
for(const [k,{node,axis}] of f.screenTies.entries()){
  const [u,v,h]=node, x=f.toX(u),z=f.toZ(v);
  assert(bare.mechanisms[k].some(n=>String(n)===String(node)));
  const i=m.nodes.findIndex(n=>String(n)===String(node));
  assert(i>=0);
  assert.deepEqual([...m.fix.slice(i*6,i*6+6)],axis===0?[1,0,0,0,0,0]:[0,0,1,0,0,0]);
  if(axis===2) assert(f.floorAt(x,z,h+1));
  else assert(f.wallBounds.some(([a,b,c,d,y,t])=>a<x&&x<b&&c===0&&d<z&&y<h*500&&h*500<t));
}
assert(!f.gridEdges.has('7,4,6,1'));
for(let u=18;u<=23;u++)assert(!f.gridEdges.has([u,12,6,1].join(',')));
for(const [u,v,h] of m.nodes){
  if(h<=6 && u<8) assert(v<5);
  if(h<=12 && u>=18 && u<=24) assert(v<13);
}
assert.equal(m.bars.length+m.dropped,f.gridEdges.size);
assert.equal(new Set(m.nodes.map(n=>n[2])).size,19);
for(const [i,[u,v,h]] of m.nodes.entries()){
  const x=f.toX(u),z=f.toZ(v);
  if(!m.fix[i*6+1]||h===0) continue;
  const inside=r=>x>r.x[0]&&x<r.x[1]&&z>r.z[0]&&z<r.z[1];
  assert(!inside(f.LIFT) && x<=f.SLAB_X);
  assert(h===13 ? !inside(f.STEEL_ST) : !inside(f.CORE));
}
const {P,total}=f.lp3Loads(m,'g');
const sol=f.lp3Solve(m,P,{maxIt:12000});
const Kx=new Float64Array(P.length);
f.lp3Apply({...m,fix:new Uint8Array(P.length)},sol.x,Kx);
let ground=0,floors=0,maxMove=0;
for(const [i,node] of m.nodes.entries()){
  const j=6*i+1;
  if(m.fix[j]) {
    if(node[2]===0) ground+=Kx[j]-P[j];
    else floors+=Kx[j]-P[j];
  }
  maxMove=Math.max(maxMove,Math.hypot(...sol.x.slice(6*i,6*i+3)));
}
const {eta}=f.lp3Forces(m,sol.x);
const stats={ok:sol.ok,n:m.n,bars:m.bars.length,total,ground,floors,maxMove,it:sol.it+1,rel:sol.rel,res:sol.res,maxEta:Math.max(...eta),peakBar:eta.indexOf(Math.max(...eta)),over:eta.filter(v=>v>1).length};
console.log(stats, {clashes:f.rejectedEdges.length,disconnected:f.disconnectedEdges.length});
assert(sol.ok && sol.res<1e-6 && eta.every(Number.isFinite));
assert(Math.abs(total-ground-floors)<1e-5);
// Fix either end of one member. Transfer must run from the loaded end
// to the support even when reversing the load changes compression to tension.
for(const axis of [0,1,2])for(const fixed of [0,1]){
  const bar={n:2,nodes:[[0,0,0],[axis===0?1:0,axis===2?1:0,axis===1?1:0]],
    bars:[[0,1,axis]],fix:new Uint8Array(12).fill(1,6*fixed,6*fixed+6)};
  const unit=[0,1,2].map(t=>f.pointResponse(bar,1-fixed,t));
  for(const sign of [-1,1])for(const transverse of [false,true]){
    const load=[0,0,0];
    load[transverse?(axis+1)%3:axis]=sign;
    const {flow,kind,reactions}=f.combineActions(bar,unit,load);
    assert(Math.abs(flow[0]-(fixed?1:-1))<1e-8);
    assert.equal(kind[0],transverse?2:(sign===Math.sign(flow[0])?0:1));
    assert.equal(reactions[0][0],fixed);
    assert(Math.abs(reactions[0][1]-1)<1e-8);
  }
}
const solve=f.compileFrame(m);
function checkTransfer(loads,axis){
  const fast=f.pointResponse(m,loads,axis,solve);
  const {ground,floors,roof,flow}=fast;
  assert(Math.abs(ground+floors+roof-1)<1e-5);
  const balance=new Float64Array(m.n);
  for(const [i,w] of loads)balance[i]-=w;
  flow.forEach((v,e)=>{
    const [a,b]=m.bars[e];balance[a]+=v;balance[b]-=v;
  });
  assert(balance.every((v,k)=>m.fix[6*k+axis]||Math.abs(v)<1e-6));
  return fast;
}
const index=node=>m.nodes.findIndex(n=>String(n)===String(node));
for(const node of [[46,4,14],[36,20,14],[7,3,10],[23,12,7]]){
  const i=index(node);
  assert(i>=0,String(node));
  checkTransfer([[i,1]],1);
}
const pair=[ [index([46,4,14]),.35], [index([46,5,14]),.65] ];
assert(m.bars.some(([a,b])=>a===pair[0][0] && b===pair[1][0]));
const basis=[];
for(const axis of [0,1,2]){
  const fast=checkTransfer(pair,axis),reference=f.pointResponse(m,pair,axis);
  basis.push(fast);
  const error=Math.max(...fast.flow.map((v,i)=>Math.abs(v-reference.flow[i])));
  console.log('Axis','XYZ'[axis],'max error',error);
  assert(error<1e-6);
  const fixed=checkTransfer([[index([23,12,7]),1]],axis);
  assert.equal(fixed.floors,1);
}
for(const force of [[0,-1,0],[0,1,0],[1,-.7,0],[0,.4,-1],[2.4,-3.1,.85],[-.35,1.6,-2.7],[0,0,0]]){
  const combined=f.combineActions(m,basis,force);
  assert(Math.abs(combined.ground+combined.floors+combined.roof-Math.hypot(...force))<1e-6);
  if(force[1]===-1)assert(combined.flow.every((v,k)=>Math.abs(v-basis[1].flow[k])<1e-9));
}
const down=f.combineActions(m,basis,[0,-1,0]),up=f.combineActions(m,basis,[0,1,0]);
assert(down.kind.includes(0)&&down.kind.includes(1)&&down.kind.includes(2));
assert(down.kind.every((v,i)=>!down.flow[i]||up.kind[i]===(v===2?2:1-v)));
if(process.argv.includes('--bake')) {

  const overLimit=[];
  m.bars.forEach(([a,b],i)=>{
    if(eta[i]>1) overLimit.push({from:m.nodes[a],to:m.nodes[b],ratio:eta[i]});
  });
  fs.mkdirSync('outputs/gc-prostho-review',{recursive:true});
  fs.writeFileSync('outputs/gc-prostho-review/gravity.json',JSON.stringify({
    signature:m.sig,case:'Timber and nominal roof gravity, floor and roof ties',
    units:'kN, m. Grid indices [u,v,h]. Utilization 1 = assumed limit.',
    assumedLateralTies:f.screenTies,withoutScreenTies:{omittedSegments:bare.dropped,groups:bare.mechanisms.map(g=>g.length)},
    stats,overLimit,omittedSegments:m.dropped,unrestrainedGroups:m.mechanisms
  },null,2));
}
else {
  const saved=JSON.parse(fs.readFileSync('outputs/gc-prostho-review/gravity.json','utf8'));
  assert.equal(saved.signature,m.sig);
  for(const key of ['total','ground','floors','maxEta']) assert(Math.abs(saved.stats[key]-stats[key])<1e-6);
}
