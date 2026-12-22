// Coordinates X, Y (up), Z. Local symmetric tensor [xx, yy, xy].
const dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const delta=(a,b)=>a.map((v,d)=>v-b[d]);
const along=(a,b,t)=>a.map((v,d)=>v+t*b[d]);
const wedge=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]);
const mid3=pts=>[0,1,2].map(d=>pts.reduce((s,p)=>s+p[d],0)/pts.length);
const link=(a,b)=>a<b?a+','+b:b+','+a;
export function stressAxes(e,r){
 // Mid-plane membrane stress in MPa. Bending is excluded.
 const [a,b,c]=r.N.map(v=>v/(1000*e.t)),theta=Math.atan2(2*c,a-b)/2;
 const m=(a+b)/2,q=Math.hypot((a-b)/2,c);
 return [1,-1].map((sign,j)=>{
  const angle=theta+j*Math.PI/2;
  return {value:m+sign*q,dir:r.x.map((x,i)=>x*Math.cos(angle)+r.y[i]*Math.sin(angle)),defined:q>1e-8};
 });
}
// Fit a small rigid rotation about Y after removing translation. Use
// tributary triangle area at each node to limit mesh-density bias.
export function floorMotion({g,u}){
 const weights=g.areas.map(()=>new Map());
 for(const e of g.elements)if(e.slab){
  const [a,b,c]=e.ids.map(i=>g.points[i]),w=Math.hypot(...wedge(delta(b,a),delta(c,a)))/6;
  const m=weights[e.floor];
  for(const i of e.ids)m.set(i,(m.get(i)||0)+w);
 }
 return weights.map((m,k)=>{
  const mean=f=>[...m].reduce((s,[i,w])=>s+w*f(i),0)/g.areas[k];
  const centre=[0,1,2].map(d=>mean(i=>g.points[i][d]));
  const dx=mean(i=>u[i*6]),dz=mean(i=>u[i*6+2]);
  let top=0,bottom=0;
  for(const [i,w] of m){
   const [x,,z]=delta(g.points[i],centre);
   top+=w*(z*(u[6*i]-dx)-x*(u[6*i+2]-dz));bottom+=w*(x*x+z*z);
  }
  return {centre,theta:top/bottom,dx,dz,ids:[...m.keys()]};
 });
}
export function vectors(r,mode){
 const {g}=r,wallNodes=new Set(g.elements.filter(e=>!e.slab).flatMap(e=>e.ids));
 const values=mode==='base'?r.R:r.transfer,byNode=new Map();
 if(mode==='base')for(const i of g.fixed)byNode.set(i,0);
 else for(const e of g.elements)if(e.slab)for(const i of e.ids)if(wallNodes.has(i))byNode.set(i,e.floor);
 return [...byNode].map(([i,floor])=>{
  const v=Array.from(values.slice(i*6,i*6+3));
  return {i,floor,v,size:Math.hypot(...v)};
 });
}
// Integrate the element-wise constant eigenvector field in both directions.
// Shared edge adjacency prevents jumps over openings or onto another plate.
// Stop at wall folds, non-unique directions, sharp reversals and sign changes.
export function trajectories(r,selected=-1){
 const edgeMap=new Map(),tri=new Map(),out=[];
 r.g.elements.forEach((e,k)=>{
  if(selected>=0&&e.floor!==selected)return;
  const p=e.ids.map(i=>r.g.points[i]),s=r.result[k],n=wedge(s.x,s.y);
  const keys=e.ids.map((i,j)=>(e.slab?'s':'w')+e.floor+'/'+link(i,e.ids[(j+1)%3]));
  tri.set(k,{p,n,keys,axes:stressAxes(e,s),floor:e.floor});
  for(const key of keys){if(!edgeMap.has(key))edgeMap.set(key,[]);edgeMap.get(key).push(k)}
 });
 for(const family of [0,1]){
  const visited=new Set();
  for(const [seed,t] of tri){
   if(visited.has(seed)||!t.axes[family].defined)continue;
   visited.add(seed);
   for(const sign of [1,-1]){
    let k=seed,p=mid3(t.p),dir=t.axes[family].dir.map(v=>v*sign);
    for(let j=0;j<60;j++){
     const a=tri.get(k),v=a.axes[family].value;
     if(Math.abs(v)<1e-8)break;
     let best=Infinity,exit=-1;
     for(let l=0;l<3;l++){
      const side=delta(a.p[(l+1)%3],a.p[l]),d=delta(a.p[l],p);
      const det=dot3(wedge(dir,side),a.n);
      if(Math.abs(det)<1e-10)continue;
      const dist=dot3(wedge(d,side),a.n)/det,frac=dot3(wedge(d,dir),a.n)/det;
      if(dist>1e-7&&dist<best&&frac>=-1e-8&&frac<=1+1e-8){best=dist;exit=l}
     }
     if(exit<0)break;
     const end=along(p,dir,best);
     out.push({p,end,v,k,floor:a.floor,family});
     const next=edgeMap.get(a.keys[exit]).find(id=>id!==k);
     if(next===undefined||visited.has(next))break;
     const b=tri.get(next),axis=b.axes[family],cos=dot3(dir,axis.dir);
     if(!axis.defined||axis.value*v<=0||Math.abs(cos)<.5||Math.abs(dot3(a.n,b.n))<.99999)break;
     visited.add(next);dir=axis.dir.map(x=>x*Math.sign(cos));p=end;k=next;
    }
   }
  }
 }
 return out;
}

export {delta,along,wedge,link};
