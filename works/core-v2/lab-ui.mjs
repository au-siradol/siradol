import {trials,experiment,variants,rankLab,response} from './lab.mjs';
import {measures,openArea} from './drawings.mjs';
export function mountLab({api,el,run,show}){
 const menu=el('labMenu'),body=el('labBody'),status=el('labStatus'),rows=el('labRows');
 const controls=['femLoad','femP','femEcc','femPhi','femBeta','femSize','femSource'];
 let saved,job,state,version=0;
 const num=(v,n=3)=>Number(v.toFixed(n)).toString();
 const table=(head,lines)=>'<table><thead><tr>'+head.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+lines.map(l=>'<tr>'+l.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 const option=(id,label)=>'<button type="button" data-pick="'+id+'">'+label+'</button>';
 menu.innerHTML='<option value="">Custom study</option>'+trials.map(([name],i)=>'<option value="'+i+'">'+String(i+1).padStart(2,'0')+' · '+name+'</option>').join('')+'<option value="search">Generate · FEM</option>';
 menu.value='';
 function stop(){
  version++;job?.terminate();job=null;el('labStop').hidden=true;
 }
 function reset(){
  stop();state=null;body.hidden=true;menu.value='';
  if(saved){controls.forEach(id=>{el(id).value=saved[id];el(id).disabled=false});saved=null;show(null)}
 }
 function drawRows(){
  const items=state.results;
  rows.innerHTML=state.search?table(['Alternative','|Y| mm','|θ| mrad','Transfer kN/m','RC m³','A/B gap'],
   items.map((r,i)=>[option(i,['Structure','Material','Space'][i]+' · '+r.id),num(r.mm),num(r.rotation,5),num(r.joint,1),num(r.volume,1),num(r.imbalance,3)+'%'])):
   table(['Study','Max |u| mm','|θ| mrad','Joint kN','Clear m²'],
    items.map((r,i)=>[option(i,(i?'B · ':'A · ')+state.labels[i]),num(r.max),num(r.theta,5),num(r.force,1),num(r.area,1)]));
  for(const button of rows.querySelectorAll('button'))button.onclick=()=>pick(+button.dataset.pick);
 }
 function pick(i){
  const item=state.results[i];
  if(!item)return;
  state.pick=i;
  for(const b of rows.querySelectorAll('button'))b.setAttribute('aria-pressed',String(+b.dataset.pick===i));
  show(item.model,item.data);
  if(state.search)el('labDetail').textContent='Fold offsets '+item.depth+' m and '+num(item.depth*item.ratio)+' m · '+(item.flip?'middle storey reversed':'aligned storeys')+' · inspect the selected geometry below.';
 }
 function metrics(model,screen){
  let area=0,imbalance=0;
  for(const [i,f] of model.floors.entries()){
   const solids=api.solids(f,i,model.w,true).solids;
   if(screen){
    // Reject intersections with both the plate above and that below.
    for(const hole of f.holes.concat(model.floors[i-1]?.holes||[]))
     if(openArea(hole,solids)<openArea(hole,[])-1e-6)return null;
   }
   const m=measures({...f,solids});
   if(!m.areas||Math.min(...m.areas)<1)return null;
   area+=m.net;imbalance+=100*Math.abs(m.areas[0]-m.areas[1])/m.net;
  }
  return {area,imbalance:imbalance/model.floors.length};
 }
 function start(){
  if(!menu.value)return reset();
  stop();const token=version;
  if(!saved)saved=Object.fromEntries(controls.map(id=>[id,el(id).value]));
  const search=menu.value==='search',idx=Number(menu.value),t=trials[idx];
  const lc=search?'service':t[1];
  const settings={femLoad:lc,femP:'0',femEcc:'.25',femBeta:'1',femPhi:'0',femSize:search?'1':saved.femSize,femSource:'plans'};
  for(const id of controls){el(id).value=settings[id];el(id).disabled=true}
  state={search,results:[],labels:search?[]:t.slice(3),pick:0};
  rows.innerHTML='';body.hidden=false;el('labStop').hidden=false;
  el('labDetail').textContent=search?'18 folded walls · fixed envelope, stair slots, wall 0.43 m, slab 0.50 m. Screen at 1.5 m, refine the shortlist at 1 m.':t[2]+'   ·   '+el('femLoad').selectedOptions[0].textContent+'   ·   Mesh '+settings.femSize+' m · A/B use fixed dimensions. Choose Custom study to exit.';
  el('labMethods').hidden=!search;el('labCompare').hidden=true;
  const queue=search?variants():experiment(idx).map((model,i)=>({model,id:i}));
  const valid=queue.map(q=>{const stats=metrics(q.model,search);return stats?{...q,...stats}:null}).filter(Boolean);
  let pool=[],count=0,refine=false,attempts=valid.length;
  const fail=msg=>{stop();status.textContent=msg+' · Return to Custom study to change settings.'};
  if(!valid.length)return fail('No feasible geometry');
  show(valid[0].model,null,true);
  function next(){
   if(token!==version)return;
   const row=valid.shift();
   if(!row){
    if(!search){
     if(state.results.length!==2)return fail('Incomplete pair');
     job.terminate();job=null;drawRows();pick(1);el('labCompare').hidden=false;el('labStop').hidden=true;
     status.textContent='A and B use identical load and mesh settings.';
     return;
    }
    if(pool.length<3)return fail('Insufficient solutions');
    const {front,chosen}=rankLab(pool);
    if(!refine){
     // Keep diverse extremes as well as the weighted representatives.
     const extremes=['mm','volume','imbalance','rotation','joint'].map(k=>front.reduce((a,b)=>a[k]<=b[k]?a:b));
     const shortlist=[...new Set([...chosen,...extremes,...front,...pool])].slice(0,7);
     valid.push(...shortlist);refine=true;attempts=valid.length;count=0;pool=[];next();return;
    }
    job.terminate();job=null;state.results=chosen;drawRows();pick(0);el('labStop').hidden=true;
    status.textContent=pool.length+' refined · '+front.length+' non-dominated · '+chosen.length+' selected';
    return;
   }
   status.textContent=(refine?'Refining ':search?'Screening ':'Solving ')+(++count)+' / '+attempts;
   try{
    if(!job)job=run();
    job.onerror=()=>fail('Analysis worker failed');
    job.onmessage=({data})=>{
     if(token!==version)return;
     if(!data.error){
      if(search)pool.push({...row,...data});
      else state.results.push({...row,data,...response(data)});
     }else if(!search)return fail(data.error);
     next();
    };
    job.postMessage({model:row.model,h:search?(refine?1:1.5):+settings.femSize,lc,screen:search});
   }catch(e){fail(e.message)}
  }
  next();
 }
 menu.onchange=start;el('labStop').onclick=reset;
 el('labCompare').onclick=()=>{
  if(!state?.results.length)return;
  pick(0);
  el('saveBefore').click();
  pick(state.results.length>1?1:0);
  el('compareTab').click();
 };
 return {locked:()=>!!state,reset};
}
