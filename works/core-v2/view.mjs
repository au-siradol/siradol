import {mountLab} from './lab-ui.mjs';
import {mountDrawings} from './drawings.mjs';
import {stressAxes,floorMotion,vectors,trajectories,delta,along,wedge,link} from './fields.mjs';
import * as THREE from 'three';
import {geometry,referenceModel} from './study.mjs';
const el=id=>document.getElementById(id);
const mm=x=>(1000*x).toFixed(3);
const principal=([a,b,c])=>{
 const r=Math.hypot((a-b)/2,c),m=(a+b)/2;
 return m>=0?m+r:m-r;
};
export function studyView(scene,modelGroup,clearGroup,gap,refit,camera,api){
 const arch=api?mountDrawings(api):null;
 const group=new THREE.Group();
 scene.add(group);
 let job,timer,key='',result,model,baseModel,active=false,explode=false;
 const cache=new Map();
 const remember=(id,data)=>{
  if(data.g.points.length>2500)return;
  if(cache.size>=3)cache.delete(cache.keys().next().value);
  cache.set(id,data);
 };
 let sample=null,ready=null,waiting=false;
 const run=()=>new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
 const lab=api?mountLab({api,el,run,show:(chosen,data,pending=false)=>{
  sample=chosen;ready=data;waiting=pending;key='';
  clearTimeout(timer);job?.terminate();job=null;
  sync();refit();
 }}):null;
 const text=s=>{el('femReport').textContent=s};
 const surface=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
 const edge=new THREE.LineBasicMaterial({color:0x181818,transparent:true,opacity:.37});
 const reference=new THREE.LineBasicMaterial({color:0x727272,transparent:true,opacity:.21});
 const traceInk=new THREE.LineBasicMaterial({vertexColors:true});
 const canvas=el('simContainer').querySelector('canvas'),picker=new THREE.Raycaster();
 const ghost=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,color:0xe3e6ea,transparent:true,opacity:.13,depthWrite:false});
 const thin=new THREE.LineBasicMaterial({color:0x273039,transparent:true,opacity:.11});
 const ink=new THREE.LineBasicMaterial({vertexColors:true,depthTest:false,transparent:true,opacity:.95});
 const solid=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,depthTest:false});
 const pinMat=new THREE.MeshBasicMaterial({color:0x111111,depthTest:false,transparent:true});
 const fmt=v=>Math.abs(v)<1e-8?'0':Number(v.toPrecision(4)).toString();
 const triple=v=>Array.from(v,fmt).join(', ');
 const geom=arr=>new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(arr,3));
 const coloured=(arr,col)=>geom(arr).setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 let down,inspect;
 canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]});
 canvas.addEventListener('pointerup',e=>{
  if(active&&inspect&&down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<5)inspect(e);
  down=null;
 });
 // Square-root colour mapping keeps smaller values visible. Both the
 // legend and the surface use the same mapping. Arrow lengths stay linear.
 const palette=(t,neg=false)=>new THREE.Color(0xf8f7f4).lerp(new THREE.Color(neg?0x1259bd:0xc42821),Math.sqrt(Math.min(1,t)));
 function draw(){
  api?.invalidate?.();
  clearGroup(group);inspect=null;
  group.visible=active;modelGroup.visible=!active;
  el('femLegend').hidden=true;el('femProbe').textContent='';
  if(arch){
   const load=el('femLoad').value;
   arch(model,el('femSource').value!=='design',active,result,{
    load:el('femLoad').selectedOptions[0].textContent,
    settings:JSON.stringify([load,el('femSize').value,model.P,model.ecc,model.beta,model.phi])
   });
  }
  if(!active)return;
  if(!result){
   // Keep a wire reference visible while the worker evaluates the model.
   const lines=[];
   model.floors.forEach((f,i)=>{
    const bottom=i*(model.H+(explode?gap(model.H):0)),top=bottom+model.H;
    for(const ring of [f.outline,...f.holes,f.wall]){
     ring.forEach(([x,z],j)=>{
      const [a,b]=ring[(j+1)%ring.length];
      if(ring===f.wall){
       lines.push(x,bottom,z,x,top,z);
       if(j===ring.length-1)return;
       lines.push(x,bottom,z,a,bottom,b);
      }
      lines.push(x,top,z,a,top,b);
     });
    }
   });
   group.add(new THREE.LineSegments(geom(lines),edge));
   return;
  }
  const {g,u,residual,reaction}=result;
  const mode=el('femField').value,sel=Number(el('femFloor').value),scale=mode==='u'?Number(el('femScale').value):0;
  const show=k=>sel<0||k===sel,level=k=>model.floors[k].name||'L'+(k+1);
  const shift=(p,k)=>[p[0],p[1]+(explode?k*gap(model.H):0),p[2]];
  const motion=floorMotion(result),vector=mode==='base'||mode==='transfer',twist=mode==='twist',paths=mode==='paths';
  const arrows=vector?vectors(result,mode).filter(a=>show(a.floor)):[];
  const traces=paths?trajectories(result,sel).filter(s=>el('femFamily').value==='all'||s.family===Number(el('femFamily').value)):[];
  const dis=g.points.map((_,i)=>Math.hypot(...u.subarray(6*i,6*i+3)));
  const visibleDis=sel<0?dis:g.elements.filter(e=>show(e.floor)).flatMap(e=>e.ids.map(i=>dis[i]));
  const peak=Math.max(...dis),vals=result.result.map((r,k)=>!show(g.elements[k].floor)?0:mode==='N'?principal(r.N):mode==='M'?Math.abs(principal(r.M)):0);
  const maxAbs=arr=>arr.reduce((a,v)=>Math.max(a,Math.abs(v)),0);
  const limit=vector?maxAbs(arrows.map(a=>a.size)):paths?maxAbs(traces.map(a=>a.v)):twist?
    maxAbs(motion.map((m,i)=>show(i)?1000*m.theta:0)):mode==='u'?1000*maxAbs(visibleDis):maxAbs(vals);
  const pos=[],rgb=[],lines=[],ref=[],faceIds=[],linePts=[],lineCol=[],heads=[],headCol=[];
  function line(a,b,c){
   linePts.push(...a,...b);lineCol.push(c.r,c.g,c.b,c.r,c.g,c.b);
  }
  function arrow(a,b,c){
   const v=delta(b,a),len=Math.hypot(...v);if(len<1e-7)return;
   const d=v.map(x=>x/len),l=Math.min(.21,.32*len);
   const side=wedge(d,Math.abs(d[1])<.9?[0,1,0]:[1,0,0]),s=side.map(x=>x/Math.hypot(...side)),h=wedge(d,s);
   const foot=along(b,d,-l);
   line(a,b,c);
   let prev=along(foot,s,.38*l);
   for(let j=1;j<=8;j++){
    const angle=j*Math.PI/4,p=along(along(foot,s,.38*l*Math.cos(angle)),h,.38*l*Math.sin(angle));
    heads.push(...b,...prev,...p);prev=p;
    for(let k=0;k<3;k++)headCol.push(c.r,c.g,c.b);
   }
  }
  const board=el('femLegend'),signed=paths||mode==='N'||twist;
  const units={u:'mm',M:'kNm/m',N:'kN/m',paths:'MPa',base:'kN',transfer:'kN',twist:'mrad'};
  board.hidden=mode==='mesh';
  const ramp=board.querySelector('i');
  ramp.style.background='linear-gradient(90deg,'+Array.from({length:17},(_,i)=>{
   const t=signed?i/8-1:i/16;
   return '#'+palette(Math.abs(t),t<0).getHexString();
  }).join(',')+')';
  board.querySelector('b').textContent=(signed?'−'+fmt(limit):'0');
  board.querySelector('span').textContent=fmt(limit)+' '+(units[mode]||'');
  board.querySelector('em').textContent=signed?'0':'';
  const boundaries=new Map();
  g.elements.forEach((e,k)=>{
   if(!show(e.floor))return;
   faceIds.push(k);
   const base=e.ids.map(i=>shift(g.points[i],e.floor));
   const moved=base.map((p,l)=>p.map((v,d)=>v+scale*u[6*e.ids[l]+d]));
   for(let j=0;j<3;j++){
    const v=mode==='u'?1000*dis[e.ids[j]]:vals[k];
    const color=palette(Math.abs(v)/(limit||1),v<0);
    pos.push(...moved[j]);rgb.push(color.r,color.g,color.b);
    lines.push(...moved[j],...moved[(j+1)%3]);
    if(scale)ref.push(...base[j],...base[(j+1)%3]);
    if((twist||paths||vector)&&e.slab){
     const key=link(e.ids[j],e.ids[(j+1)%3]);
     if(!boundaries.delete(key))boundaries.set(key,[base[j],base[(j+1)%3],e.floor]);
    }
   }
  });
  const mesh=new THREE.Mesh(coloured(pos,rgb),vector||twist?ghost:surface);
  group.add(mesh);
  if(!paths)group.add(new THREE.LineSegments(geom(lines),vector||twist?thin:edge));
  if(scale)group.add(new THREE.LineSegments(geom(ref),reference));
  const grey=new THREE.Color(0x999999);
  const exaggerate=limit?100/limit:0;
  for(const [a,b,k] of boundaries.values()){
   line(a,b,grey);
   if(!twist||!limit)continue;
   const theta=motion[k].theta,centre=shift(motion[k].centre,k);
   const angle=theta*exaggerate;
   const rotate=p=>{
    const [x,,z]=delta(p,centre);
    return [centre[0]+x*Math.cos(angle)+z*Math.sin(angle),p[1],centre[2]+z*Math.cos(angle)-x*Math.sin(angle)];
   };
   line(rotate(a),rotate(b),palette(Math.abs(theta)*1000/limit,theta<0));
  }
  if(twist&&limit)motion.forEach(({centre,theta},k)=>{
   if(!show(k)||Math.abs(theta)<1e-12)return;
   const c=shift(centre,k),color=palette(Math.abs(theta)*1000/limit,theta<0);
   for(const z of [-7,7])arrow(along(c,[0,0,1],z),along(c,[z*theta*exaggerate,0,z],1),color);
  });
  for(const a of arrows){
   const p=shift(g.points[a.i],a.floor);
   const lengthScale=1.9/(limit||1),v=a.v.map(x=>x*lengthScale);
   a.from=mode==='base'?delta(p,v):p;
   a.to=mode==='base'?p:along(p,v,1);
   arrow(a.from,a.to,palette(a.size/(limit||1)));
  }
  if(paths){
   // Surface depth testing hides trajectories on occluded floors.
   const tracePts=[],traceCols=[];
   for(const s of traces){
    const c=palette(Math.abs(s.v)/(limit||1),s.v<0);
    tracePts.push(...shift(s.p,s.floor),...shift(s.end,s.floor));
    traceCols.push(c.r,c.g,c.b,c.r,c.g,c.b);
   }
   group.add(new THREE.LineSegments(coloured(tracePts,traceCols),traceInk));
  }
  const segments=new THREE.LineSegments(coloured(linePts,lineCol),ink);
  segments.renderOrder=3;group.add(segments);
  if(heads.length){const cones=new THREE.Mesh(coloured(heads,headCol),solid);cones.renderOrder=4;group.add(cones)}
  const marker=new THREE.Mesh(new THREE.SphereGeometry(.105,12,8),pinMat);
  marker.visible=false;marker.renderOrder=6;group.add(marker);
  const tip=el('femProbe'),hint=vector?'Select an arrow to read its force components.':'Select a shell to inspect the nearest node and element.';
  tip.textContent=hint;
  inspect=e=>{
   api?.invalidate?.();
   const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
   marker.visible=false;tip.textContent=hint;
   if(vector){
    const screen=p=>{const q=new THREE.Vector3(...p).project(camera);return [(1+q.x)*rect.width/2,(1-q.y)*rect.height/2]};
    let best=12,pick;
    for(const a of arrows){
     const [sx,sy]=screen(a.from),[tx,ty]=screen(a.to),dx=tx-sx,dy=ty-sy;
     const t=Math.max(0,Math.min(1,((x-sx)*dx+(y-sy)*dy)/(dx*dx+dy*dy||1)));
     const dist=Math.hypot(x-sx-t*dx,y-sy-t*dy);
     if(dist<best){best=dist;pick=a}
    }
    if(!pick)return;
    const {i,v,floor,size}=pick;
    marker.position.set(...shift(g.points[i],floor));marker.visible=true;
    tip.textContent=(mode==='base'?'Base':level(floor))+' · node '+(i+1)+' · F (X, Y, Z) '+triple(v)+' kN · |F| '+fmt(size)+' kN';
    return;
   }
   picker.setFromCamera({x:2*x/rect.width-1,y:1-2*y/rect.height},camera);
   const hit=picker.intersectObject(mesh,false)[0];if(!hit)return;
   const k=faceIds[hit.faceIndex],shell=g.elements[k],s=result.result[k];
   const p=hit.point.toArray(),at=j=>pos.slice(9*hit.faceIndex+3*j,9*hit.faceIndex+3*j+3);
   const dist=j=>Math.hypot(...delta(at(j),p));
   const j=[0,1,2].sort((a,b)=>dist(a)-dist(b))[0],i=shell.ids[j];
   marker.position.set(...at(j));marker.visible=true;
   tip.textContent=level(shell.floor)+' · '+(shell.slab?'plate':'wall')+' '+(k+1)+' · node '+(i+1)+' · u (X, Y, Z) '+triple(u.slice(6*i,6*i+3).map(v=>1000*v))+' mm · σ₁ / σ₂ '+stressAxes(shell,s).map(a=>fmt(a.value)).join(' / ')+' MPa · governing N '+fmt(principal(s.N))+' kN/m · |M| '+fmt(Math.abs(principal(s.M)))+' kNm/m · θy '+fmt(motion[shell.floor].theta*1000)+' mrad';
  };
  const title={u:'Displacement ×'+scale+' · grey reference',mesh:'Undeformed midsurfaces',N:'Principal N · compression blue / tension red',M:'Absolute principal moment',paths:'Membrane stress · blue compression / red tension',base:'Base reactions · arrows end at supports',transfer:'Plate forces on walls · arrows start at joints',twist:'Plate rotation about Y · grey original · ×'+fmt(exaggerate)};
  const sums=arrows.reduce((sum,a)=>along(sum,a.v,1),[0,0,0]);
  text(title[mode]+'  /  '+faceIds.length+' visible shells'+(vector?'  ·  ΣF (X, Y, Z) '+triple(sums)+' kN':''));
  if(twist||paths)tip.textContent=hint+' Choose one level to isolate it.';
  const R=Array.from(reaction,v=>v.toFixed(2));
  el('femStats').textContent='Global max |u| '+mm(peak)+' mm   ·   ΣR (X, Y, Z) '+R.slice(0,3).join(', ')+' kN   ·   Residual '+(100*residual).toExponential(1)+'%';
  el('femLevels').textContent=motion.map(({theta,ids},k)=>{
   const uy=ids.map(i=>u[6*i+1]);
   return level(k)+'  '+(twist?fmt(theta*1000)+' mrad':mm(Math.min(...uy))+' to '+mm(Math.max(...uy))+' mm');
  }).join('   /   ');
  el('femLevels').textContent=(twist?'Rotation about Y':'Plate Y range (+ up)')+' · '+el('femLevels').textContent;
 }
 function request(){
  clearTimeout(timer);
  job?.terminate();job=null;result=null;
  el('femStats').textContent='';el('femLevels').textContent='';
  if(ready||cache.has(key)){
   result=ready||cache.get(key);ready=null;draw();return;
  }
  draw();text('Solving shell model…');
  timer=setTimeout(()=>{
   const fail=message=>{text('Analysis stopped · '+message);job?.terminate();job=null;key=''};
   try{
    job=run();
    job.onerror=e=>fail(e.message||'Worker unavailable. Use HTTP or HTTPS.');
    job.onmessage=({data})=>{
     if(data.error)return fail(data.error);
     job.terminate();job=null;result=data;remember(key,data);draw();
    };
    job.postMessage({model,h:Number(el('femSize').value),lc:el('femLoad').value});
   }catch(e){fail(e.message)}
  },160);
 }
 for(const id of ['femSize','femLoad','femSource','femP','femEcc','femBeta','femPhi'])el(id).onchange=()=>{
  if(id==='femSource')refit();
  if(id==='femLoad'&&el(id).value==='pt'&&!Number(el('femP').value))el('femP').value='200';
  if(id==='femP'&&!Number(el(id).value)&&el('femLoad').value==='pt')el('femLoad').value='service';
  sync();
 };
 function fields(){
  const mode=el('femField').value,select=el('femFloor');
  el('femScale').disabled=mode!=='u';
  el('femFamily').parentElement.hidden=mode!=='paths';
  select.disabled=mode==='base';
  if(select.disabled)select.value='-1';
 }
 for(const id of ['femField','femScale','femFloor','femFamily'])el(id).onchange=()=>{fields();draw()};
 function sync(){
  const src=el('femSource').value,ref=src!=='design',lc=el('femLoad').value;
  document.body.classList.toggle('reference-mode',active&&ref);
  const pt=lc==='pt'||lc==='service',sustained=pt||lc==='dead'||lc==='self';
  el('femP').disabled=!pt;el('femEcc').disabled=!pt||!Number(el('femP').value);
  el('femPhi').disabled=!sustained;
  model=sample?{...sample}:src==='explore'?{...api.experiment}:ref?referenceModel({H:3.55,w:.43,t:.50},src!=='plans',src==='box'):{...baseModel};
  Object.assign(model,{P:pt?Number(el('femP').value):0,ecc:Number(el('femEcc').value),
    beta:Number(el('femBeta').value),phi:sustained?Number(el('femPhi').value):0});
  if(lab?.locked())for(const id of ['femEcc','femP','femPhi','femBeta','femSource','femLoad','femSize'])el(id).disabled=true;
  el('femContext').textContent=(sample?'Controlled study':src==='explore'?'Your fold · three identical plates without openings':ref?'Approximate plan study · '+(src==='plans'?'cellar omitted':'assumed cellar'):'Editable · use Strips or Concrete to move handles')+
   ' · H '+model.H.toFixed(2)+' m · wall '+model.w.toFixed(2)+' m · slab '+model.t.toFixed(2)+' m · fixed bases';
  const pts=arr=>arr.map(([x,z])=>z+','+x).join(' ');
  el('referencePlans').innerHTML=ref?model.floors.map(f=>{
   const walls=f.cellar?[f.wall.slice(0,2),f.wall.slice(2)]:[f.wall];
   return '<div><b>'+f.name+(f.cellar?' · assumed':'')+'</b><svg viewBox="-1 -5.6 20.45 11.2" aria-label="'+f.name+' plan">'+
     '<polygon points="'+pts(f.outline)+'" fill="#f5f5f2" stroke="#222" stroke-width="'+(f.box ? .43 : .07)+'"/>'+
     f.holes.map(h=>'<polygon points="'+pts(h)+'" fill="#fff" stroke="#777" stroke-width=".05"/>').join('')+
     walls.map(w=>'<polyline points="'+pts(w)+'" stroke="#222" stroke-width=".43" stroke-linejoin="bevel" fill="none"/>').join('')+'</svg></div>';
  }).join(''):'';
  const floor=el('femFloor'),options=model.floors.map((f,i)=>f.name||'L'+(i+1));
  if(floor.dataset.list!==options.join(',')){
   floor.dataset.list=options.join(',');
   floor.innerHTML='<option value="-1">All</option>'+options.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('');
  }
  fields();
  const next=JSON.stringify([model,el('femSize').value,el('femLoad').value]);
  if(waiting){result=null;draw();text('Calculating alternatives…');return}
  if(active&&key!==next){key=next;request()}else draw();
 }
 return (state,mode,expanded)=>{
  baseModel=geometry(state);active=mode==='shell';explode=expanded;
  if(api){
   el('labPanel').hidden=!active;
   if(!active&&lab.locked())lab.reset();
  }
  el('femPanel').hidden=!active;
  document.body.classList.toggle('shell-mode',active);
  sync();
 };
}
