// All geometry is in metres [X,Z]. A plan maps Z rightwards and X downwards.
const boundary=poly=>poly.map((p,i)=>[p,poly[(i+1)%poly.length]]);
const sub2=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const det2=(a,b)=>a[0]*b[1]-a[1]*b[0];
const size2=p=>Math.abs(boundary(p).reduce((s,[a,b])=>s+det2(a,b),0))/2;
const seq=a=>[...new Set(a)].sort((a,b)=>a-b);
const len2=(a,b)=>Math.hypot(...sub2(a,b));
export function slices(poly,axis,v){
 const other=1-axis,hits=[];
 for(const [a,b] of boundary(poly)){
  if((a[axis]>v)===(b[axis]>v))continue;
  hits.push(a[other]+(b[other]-a[other])*(v-a[axis])/(b[axis]-a[axis]));
 }
 return hits.sort((a,b)=>a-b);
}
// Split at every crossing as well as every vertex. Inside each interval
// the union of clear widths varies linearly, so one mid-slice integrates it.
export function spans(outer,voids,axis,v){
 const rings=[outer,...voids].map(p=>slices(p,axis,v));
 const cuts=seq(rings.flat()),out=[];
 for(let j=1;j<cuts.length;j++){
  const x=(cuts[j]+cuts[j-1])/2;
  const inside=r=>r.filter(a=>a<x).length%2;
  if(inside(rings[0])&&!rings.slice(1).some(inside))out.push([cuts[j-1],cuts[j]]);
 }
 return out;
}
export function openArea(poly,voids){
 const all=[poly,...voids],lines=all.flatMap(boundary),z=all.flat().map(p=>p[1]);
 for(let i=0;i<lines.length;i++)for(let j=0;j<i;j++){
  const [a,b]=lines[i],[c,d]=lines[j],u=sub2(b,a),v=sub2(d,c),w=sub2(c,a);
  const det=det2(u,v);
  if(Math.abs(det)<1e-12)continue;
  const t=det2(w,v)/det,s=det2(w,u)/det;
  if(t>0&&t<1&&s>0&&s<1)z.push(a[1]+t*u[1]);
 }
 const cuts=seq(z);let sum=0;
 for(let k=1;k<cuts.length;k++){
  const dz=cuts[k]-cuts[k-1];
  if(dz>1e-10)for(const [a,b] of spans(poly,voids,1,cuts[k]-dz/2))sum+=(b-a)*dz;
 }
 return sum;
}
export function regions({outline,wall}){
 const locate=p=>boundary(outline).findIndex(([a,b])=>len2(a,p)+len2(p,b)-len2(a,b)<1e-7);
 const start=locate(wall[0]),end=locate(wall.at(-1));
 if(start<0||end<0||start===end)return null;
 const walk=(a,b)=>{
  const pts=[];
  for(let i=a;i!==b;){i=(i+1)%outline.length;pts.push(outline[i])}
  return pts;
 };
 const A=wall.concat(walk(end,start)),B=wall.slice().reverse().concat(walk(start,end));
 if(Math.abs(size2(A)+size2(B)-size2(outline))>1e-5)return null;
 return boundary(outline).reduce((s,[a,b])=>s+det2(a,b),0)>0?[A,B]:[B,A];
}
export function measures(f){
 const parts=regions(f),voids=[...f.solids,...f.holes];
 const areas=parts?.map(p=>openArea(p,voids));
 const net=openArea(f.outline,voids);
 return {parts,areas:areas&&Math.abs(areas[0]+areas[1]-net)<1e-4?areas:null,net,
  gross:size2(f.outline),run:f.wall.slice(1).reduce((s,b,i)=>s+len2(b,f.wall[i]),0)};
}
const fmt2=n=>Number.isFinite(n)?n.toFixed(2):'—';
const label2=(x,y,s,color='#222',size=13,anchor='start')=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'" text-anchor="'+anchor+'">'+s+'</text>';
const svgLine=(a,b,c,w=1,d='')=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+d+'"/>';
const ring2=(pts,fill,stroke='none',width=1)=>'<polygon points="'+pts.join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
const bounds2=floors=>{
 const pts=floors.flatMap(f=>f.outline),a=pts.map(p=>p[0]),b=pts.map(p=>p[1]);
 const lo=[Math.min(...a),Math.min(...b)],hi=[Math.max(...a),Math.max(...b)];
 return {lo,hi,dx:hi[0]-lo[0],dz:hi[1]-lo[1]};
};
const levelName=(m,i)=>m.floors[i].name||'L'+(i+1);
const overlayColours=['#3973b1','#bd5733','#22836d','#84559c','#96732b','#446b71','#ba4167','#6b7543'];
export function mountDrawings(api){
 const get=id=>document.getElementById(id),svg=get('archSvg'),tab=get('archTabs'),level=get('archLevel');
 let mode='model',current,before,drag,transform,lastData,cut=.5,axis=1;
 const point=e=>{const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.getScreenCTM().inverse())};
 const cutAt=b=>b.lo[axis]+cut*(b.hi[axis]-b.lo[axis]);
 function plan(f,i,b,left,width,edit,overlay=false,compare=false){
  const top=compare?100:45,h=compare?278:390;
  const scale=Math.min((width-70)/b.dz,h/b.dx),x=left+(width-b.dz*scale)/2,y=top+(h-b.dx*scale)/2;
  const to=([a,z])=>[x+(z-b.lo[1])*scale,y+(a-b.lo[0])*scale];
  if(!compare)transform=p=>[(p.y-y)/scale+b.lo[0],(p.x-x)/scale+b.lo[1]];
  const m=measures(f),poly=(p,...style)=>ring2(p.map(to),...style);
  let s=poly(f.outline,'#f2f2f0');
  if(m.areas&&!overlay)s+=poly(m.parts[0],'#dfeaf2')+poly(m.parts[1],'#efe6d6');
  s+=poly(f.outline,'none','#292929',1.4);
  f.holes.forEach((p,k)=>{
   s+=poly(p,'white','#555',1);
   const end=len2(p[0],p[1])>len2(p[0],p[3])?1:3;
   const a=to(p[0]),d=to(p[end]),u=to(p[4-end]);
   const n=Math.max(4,Math.round(len2(p[0],p[end])/.28));
   for(let j=1;j<n;j++){
    const q=a.map((v,l)=>v+(d[l]-v)*j/n);
    s+=svgLine(q,q.map((v,l)=>v+u[l]-a[l]),'#9da1a3',.8);
   }
  });
  for(const p of f.solids)s+=poly(p,'#171717','#171717',.4);
  if(overlay)current.floors.forEach((other,k)=>{
   if(i===k)return;
   const c=overlayColours[k%8];
   s+='<polyline points="'+other.wall.map(to).join(' ')+'" fill="none" stroke="'+c+'" stroke-width="2.6" stroke-dasharray="'+(k<i?'6 4':'12 3 2 3')+'"/>';
   s+=poly(other.outline,'none',c,.6);
  });
  if(compare)return s;
  const at=cutAt(b);
  const cutPts=axis===1?[[at,b.lo[0]-12/scale],[at,b.hi[0]+12/scale]]:[[b.lo[1]-12/scale,at],[b.hi[1]+12/scale,at]];
  const [a,d]=cutPts.map(([z,x])=>to([x,z]));
  s+=svgLine(a,d,'#be3726',1.3,'8 4')+label2(a[0]-6,a[1]-5,'S','#be3726',12,'middle')+label2(d[0]+6,d[1]+11,'S','#be3726',12,'middle');
  s+='<g data-kind="cut" style="cursor:move">'+svgLine(a,d,'transparent',12)+'</g>';
  if(edit)for(const h of api.handles(i)){
   const [x,y]=to(h.p),r=h.kind==='vertex'?5:6;
   s+='<g transform="translate('+x+' '+y+')" data-kind="'+h.kind+'" data-index="'+h.index+'" style="cursor:grab"><title>'+h.kind+'</title><circle r="9" fill="transparent"/>';
   if(h.kind==='anchor')s+='<rect x="-6" y="-6" width="12" height="12" fill="#111" stroke="white"/>';
   else s+='<circle r="'+r+'" stroke="'+(h.kind==='vertex'?'#111':'white')+'" stroke-width="1.5" fill="'+({vertex:'white',fold:'#005ccd',stair:'#008574',stretch:'#c26a20'}[h.kind])+'"/>';
   s+='</g>';
  }
  const bar=scale*2;
  s+=svgLine([28,472],[28+bar,472],'#222',2)+label2(28+bar+6,476,'2 m','#555',12);
  if(overlay)current.floors.forEach((ff,k)=>{s+=label2(215+88*k,476,levelName(current,k),k===i?'#111':overlayColours[k%8],13)});
  else if(m.areas)s+=label2(928,475,'A   '+fmt2(m.areas[0])+' m²      /      B   '+fmt2(m.areas[1])+' m²','#333',15,'end');
  return s;
 }
 function section(b){
  const {H,t,floors}=current,at=cutAt(b),low=b.lo[1-axis],high=b.hi[1-axis];
  const scale=Math.min(690/(high-low),398/(floors.length*H)),x0=417-scale*(low+high)/2;
  const X=x=>x0+x*scale,Y=y=>452-y*scale;
  const solid=([a,c],base,top,fill)=>ring2([[X(a),Y(top)],[X(c),Y(top)],[X(c),Y(base)],[X(a),Y(base)]],fill);
  let s=svgLine([44,452],[831,452],'#222',1.7);
  floors.forEach((f,k)=>{
   const bottom=k*H,top=bottom+H;
   s+=svgLine([55,Y(top)],[825,Y(top)],'#aaa',.8,'4 4')+label2(842,Y(top)+4,'+'+fmt2(top)+' m','#555');
   s+=label2(32,Y(bottom+H*.48),levelName(current,k),'#444',12);
   for(const r of spans(f.outline,f.holes,axis,at))s+=solid(r,top-t,top,'#393939');
   f.solids.forEach((q,j)=>{
    const hits=slices(q,axis,at);
    for(let a=1;a<hits.length;a+=2)s+=solid([hits[a-1],hits[a]],bottom,top-t,'#101010');
   });
   if(f.lintel)for(const r of spans(f.lintel,[],axis,at))s+=solid(r,2.1,top-t,'#101010');
  });
  return s+label2(842,456,'±0.00 m','#555')+label2(32,486,'S—S    /    '+(axis?'Z':'X')+' = '+fmt2(at)+' m     ·     H '+fmt2(H)+' m     ·     Slab '+fmt2(t)+' m');
 }
 function matchLevel(i){
  if(!before)return -1;
  if(current.ref&&before.ref)return before.floors.findIndex(f=>f.name===current.floors[i].name);
  if(current.floors[i].cellar&&!before.floors[0].cellar)return -1;
  return i-Number(!!current.floors[0].cellar)+Number(!!before.floors[0].cellar);
 }
 function compare(i){
  const oldIndex=matchLevel(i),now=current.floors[i],old=before.floors[oldIndex];
  if(!old)return label2(480,245,'The saved study has no matching level. Select another level.','#555',16,'middle');
  const b=bounds2([old,now]);
  let s=svgLine([480,25],[480,478],'#ccc');
  for(const [j,m] of [before,current].entries()){
   const index=j?i:oldIndex,l=j*480,f=m.floors[index],a=measures(f);
   s+=label2(l+30,42,(j?'AFTER':'BEFORE')+'    /    '+levelName(m,index),'#111',16);
   s+=label2(l+30,69,'Slab '+fmt2(m.t)+' m   ·   Wall '+fmt2(m.w)+' m   ·   H '+fmt2(m.H)+' m','#555');
   s+=plan(f,i,b,l,480,false,false,true);
   s+=label2(l+30,410,'A  '+fmt2(a.areas?.[0])+' m²     B  '+fmt2(a.areas?.[1])+' m²','#222',16);
   s+=label2(l+30,438,'Clear '+fmt2(a.net)+' m²    /    Wall axis '+fmt2(a.run)+' m');
   const value=m.uy?.[index];
   s+=label2(l+30,465,'Min plate Y    '+(value==null?'—':value.toFixed(3)+' mm')+'    ·    '+m.load,'#555');
  }
  return s;
 }
 function draw(){
  if(!current)return;
  const ref=current.ref,edit=(mode==='plan'||mode==='overlay')&&!ref;
  api.arm(edit);
  document.body.classList.toggle('drawing-mode',mode!=='model');
  get('archPanel').hidden=mode==='model';
  get('cutControls').hidden=mode==='compare';
  level.disabled=mode==='section';
  tab.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===mode)));
  if(mode==='model')return;
  const i=Number(level.value)||0,f=current.floors[i],b=drag?.bounds||bounds2(current.floors);
  const m=measures(f);
  let s='';
  if(mode==='compare')s=compare(i);
  else if(mode==='section')s=section(b);
  else s=plan(f,i,b,0,960,edit,mode==='overlay');
  svg.innerHTML=s;
  get('archCut').value=Math.round(1000*cut);
  const metrics='Gross '+fmt2(m.gross)+' m²   ·   Clear '+fmt2(m.net)+' m²   ·   Wall axis '+fmt2(m.run)+' m';
  const old=before?.floors[matchLevel(i)];
  const delta=old?m.net-measures(old).net:null;
  get('archMetrics').textContent=mode==='compare'?(delta==null?'No matching level':'Δ clear area   '+(delta>0?'+':'')+fmt2(delta)+' m²   ·   '+(current.settings===before.settings?'Same load and analysis settings':'Load or analysis settings differ')):mode==='section'?'Section S—S · true proportions · cut solids only':metrics;
  get('archHint').textContent=mode==='compare'?'The saved geometry stays fixed until you choose Save before again. The cellar is matched separately.':mode==='section'?'Move the cut slider or drag S—S on the plan. Stair openings are voids. Flights and finishes are omitted.':
   (ref?'Reference geometry is read-only. Choose Editable study to edit.': 'Drag blue folds, black wall ends, white corners, orange segment ends or green stairs.')+
   (mode==='overlay'?' Black is active. Short dashes below, long dashes above.':' A is blue, B is sand. Drag S—S to position the cut.');
 }
 function save(){
  if(!current)return;
  before=structuredClone(current);
  get('archSaved').textContent='Before saved · '+current.floors.length+' levels';
  get('compareTab').disabled=false;draw();
 }
 get('saveBefore').onclick=save;
 tab.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>{
  if(button.dataset.view==='compare'&&!before)return;
  mode=button.dataset.view;
  if(mode!=='model')api.shell();
  draw();
 });
 level.onchange=()=>{if(!current.ref)api.choose(+level.value);draw()};
 get('archAxis').onchange=e=>{axis=Number(e.target.value);cut=.5;draw()};
 get('archCut').oninput=e=>{cut=Number(e.target.value)/1000;draw()};
 svg.addEventListener('pointerdown',e=>{
  if(drag||e.button!==0)return;
  const target=e.target.closest('[data-kind]');if(!target)return;
  const {kind,index}=target.dataset,i=+level.value;
  if(kind!=='cut'&&current.ref)return;
  const start=transform(point(e));
  drag={kind,i,id:e.pointerId,bounds:bounds2(current.floors),map:transform,start,moved:false};
  if(kind!=='cut'){
   const handle=api.handles(i).find(h=>h.kind===kind&&h.index===+index);
   drag.anchor=handle.target||handle.p;
   api.start(kind,+index,i);
  }
  svg.setPointerCapture(e.pointerId);e.preventDefault();
 });
 svg.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const p=drag.map(point(e)),d=sub2(p,drag.start);
  if(drag.kind==='cut'){
   const {lo,hi}=drag.bounds;
   cut=Math.max(.001,Math.min(.999,(p[axis]-lo[axis])/(hi[axis]-lo[axis])));draw();
  }else if(drag.moved||Math.hypot(...d)>.025){
   drag.moved=true;
   api.move(drag.i,{x:drag.anchor[0]+d[0],z:drag.anchor[1]+d[1]});
  }
 });
 function finish(e){
  if(!drag||e.pointerId!==drag.id)return;
  const old=drag;drag=null;
  if(old.kind!=='cut')api.finish(old.moved);
  draw();
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(type,finish);
 return (model,ref,active,result,config)=>{
  get('saveBefore').disabled=!active;
  if(!active){mode='model';draw();return}
  const names=model.floors.map((f,i)=>levelName(model,i));
  const index=ref?(current?.ref?Number(level.value):0):api.index();
  if(names.join()!==level.dataset.list){
   level.dataset.list=names.join();
   level.innerHTML=names.map((n,i)=>'<option value="'+i+'">'+n+'</option>').join('');
  }
  level.value=String(Math.min(index,names.length-1));
  if(!result||lastData!==model){
   current={...model,ref,settings:config.settings,load:config.load,
    floors:model.floors.map((f,i)=>({...f,...api.solids(f,i,model.w,ref)}))};
   lastData=model;
  }
  if(!before){
   before=structuredClone(current);
   get('compareTab').disabled=false;
   get('archSaved').textContent='Before · initial geometry';
  }
  if(result){
   current.uy=current.floors.map(()=>Infinity);
   for(const e of result.g.elements)if(e.slab)for(const id of e.ids)current.uy[e.floor]=Math.min(current.uy[e.floor],1000*result.u[id*6+1]);
   if(!before.uy&&before.settings===current.settings&&JSON.stringify(before.floors)===JSON.stringify(current.floors)&&before.t===current.t&&before.H===current.H&&before.w===current.w)before.uy=current.uy.slice();
  }
  draw();
 };
}
