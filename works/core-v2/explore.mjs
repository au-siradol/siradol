import {referenceModel} from './study.mjs';
// The opening study uses the same coordinates and solver as the detailed view.
export function foldModel(step,count){
 const m=referenceModel({H:3.55,t:.5,w:.43});
 const depth=step*.15;
 const wall=[[0,0],...(count===1?[[depth,9.225]]:[[depth,6.15],[-depth,12.3]]),[0,18.45]];
 m.floors=m.floors.map(f=>({...f,wall,holes:[]}));
 return m;
}
export function sampleFold(m,r){
 // Save node movements only at the outline and wall stations drawn in the
 // axonometric. Displacement of all roof nodes is used for the comparison.
 const ids=new Map(),key=p=>p.map(x=>x.toFixed(5)).join('/');
 const levels=m.floors.map((_,i)=>m.H*(i+1)-m.t/2);
 let roof=0;
 r.g.points.forEach((p,i)=>{
  ids.set(key(p),i);
  if(Math.abs(p[1]-levels.at(-1))<1e-6)roof=Math.max(roof,Math.abs(r.u[6*i]));
 });
 const moves=levels.map((y,k)=>[...m.floors[k].outline,...m.floors[k].wall].map(([x,z])=>{
  const id=ids.get(key([x,y,z]));
  if(id===undefined)throw Error('Missing drawing station '+[x,y,z]);
  return [0,1,2].map(d=>Number(r.u[6*id+d].toFixed(8)));
 }));
 return {moves,roof:+roof.toFixed(9)};
}
export function foldArt(m,sample,push){
 const {wall,outline}=m.floors[0],depth=wall[1][0],step=Math.round(depth/.15);
 const poly=(p,f,s='none',w=1)=>'<polygon points="'+p.join(' ')+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'" stroke-linejoin="round"/>';
 const path=(p,s,w=1,extra='')=>'<polyline points="'+p.join(' ')+'" fill="none" stroke="'+s+'" stroke-width="'+w+'" stroke-linejoin="round" '+extra+'/>';
 const plan=([x,z])=>[26+z*21,164+x*21];
 const ink='#181a1c',red='#c53224',faint='#a0a5a6';
 const p=wall.map(plan),h=p[1];
 let flat=poly([...wall, ...outline.slice(5),outline[0]].map(plan),'#dfebef')+
  poly([...wall.slice().reverse(),...outline.slice(1,5)].map(plan),'#f1e6d1')+
  poly(outline.map(plan),'none',ink,1.5);
 flat+=path([[h[0],101],[h[0],227]],faint,1,'stroke-dasharray="3 4"');
 flat+=path(p,ink,8);
 flat+='<circle cx="'+h[0]+'" cy="'+h[1]+'" r="17" fill="'+red+'" fill-opacity=".13"/><circle cx="'+h[0]+'" cy="'+h[1]+'" r="9" fill="'+red+'" stroke="white" stroke-width="2"/>';
 for(const sign of [-1,1])if(step*sign<16){
  const y=h[1]+sign*23;
  flat+=path([[h[0]-5,y],[h[0],y+sign*5],[h[0]+5,y]],red,2);
 }
 // X is the horizontal load axis. Use a fixed projection and a common
 // magnification. Every corner moves by its own computed displacement.
 const project=([x,y,z])=>[93+19*(.72*x+.69*z),305+19*(.24*x-.25*z-.94*y)];
 const pts=[...outline,...wall],n=outline.length;
 const frame=(k,t)=>pts.map(([x,z],j)=>{
  const v=k<0?[0,0,0]:sample.moves[k][j];
  return project([x+100*t*v[0],(k<0?0:(k+1)*m.H-m.t/2)+100*t*v[1],z+100*t*v[2]]);
 });
 let axon='';
 for(let i=0;i<3;i++){
  const low=frame(i-1,push),high=frame(i,push),old=frame(i,0);
  if(push)axon+=poly(old.slice(0,n),'none','#a8acab',1.1)+path(old.slice(n),'#a8acab',1,'stroke-dasharray="3 3"');
  for(let j=pts.length-1;j>n;j--){
   axon+=poly([low[j],low[j-1],high[j-1],high[j]],step&&j%2?'#30383b':'#101416',ink,.8);
  }
  axon+=poly(high.slice(0,n),'#fafaf9dc',ink,1.4)+path(high.slice(n),ink,2);
  if(push){
   const [x,y]=old[0],a=x-48,b=x-9;
   axon+=path([[a,y-16],[b,y-3]],red,2)+path([[b-6,y-10],[b,y-3],[b-9,y]],red,2);
   axon+=path([old[1],high[1]],red,2);
  }
 }
 return {flat,axon};
}
export function startExplore(samples,enter){
 const by=id=>document.getElementById(id);
 const slider=by('foldDrag'),plan=by('foldPlan'),shape=by('foldShape');
 let step=0,count=1,push=1,drag=null,showing=false;
 function draw(){
  const item=samples[count][step+16],art=foldArt(foldModel(step,count),item,push);
  plan.innerHTML=art.flat;shape.innerHTML=art.axon;
  slider.setAttribute('aria-valuenow',step);
  slider.setAttribute('aria-valuetext',step===0?'Straight':(step<0?'Up ':'Down ')+Math.abs(step)+' of 16');
  by('pushWall').setAttribute('aria-pressed',String(!!push));
  by('pushWall').textContent=push?'Release':'Push';
  by('foldExample').textContent=step?'Straighten':'Bend the wall';
  by('moreFold').textContent=count===1?'Try two bends':'Try one bend';
  by('foldBar').style.width=(push?100*item.roof/samples[1][16].roof:0)+'%';
  by('foldAnswer').textContent=!push?'Push again to see how the house moves.':!step?'How much can you reduce the sway?':
   (count===1?'One room grows as the other shrinks. What if you bend the wall twice?':'Try a single bend at the same depth. Which moves less?');
 }
 function change(n){step=Math.max(-16,Math.min(16,Math.round(n)));draw()}
 slider.onpointerdown=e=>{
  if(e.button!==0)return;
  drag=e.pointerId;slider.setPointerCapture(drag);slider.focus();slider.onpointermove(e);
 };
 slider.onpointermove=e=>{
  if(e.pointerId!==drag)return;
  const p=plan.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
  const y=p.matrixTransform(plan.getScreenCTM().inverse()).y;
  change((y-164)/3.15);
 };
 slider.onpointerup=slider.onpointercancel=slider.onlostpointercapture=()=>{drag=null};
 slider.onkeydown=e=>{
  const keys={ArrowUp:step-1,ArrowDown:step+1,ArrowRight:step+1,ArrowLeft:step-1,Home:-16,End:16};
  if(Object.hasOwn(keys,e.key)){e.preventDefault();change(keys[e.key])}
 };
 by('moreFold').onclick=()=>{count=3-count;change(step||10)};
 by('pushWall').onclick=()=>{push=1-push;draw()};
 by('foldReset').onclick=()=>{push=1;count=1;change(0)};
 by('foldExample').onclick=()=>change(step?0:10);
 by('detailLink').onclick=()=>{
  showing=!showing;
  document.body.classList.toggle('exploring',!showing);
  by('detailLink').textContent=showing?'← Back to experiment':'Open analysis →';
  if(showing)enter(foldModel(step,count));
 };
 draw();
}
