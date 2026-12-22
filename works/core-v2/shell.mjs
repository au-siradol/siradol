// Small displacement, isotropic thin flat shells. Units kN, m, rad.
// CST membrane + discrete Kirchhoff triangle (Batoz, Bathe & Ho 1980,
// doi:10.1002/nme.1620151205). No transverse shear deformation.
const zero=n=>new Float64Array(n),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]);
const unit=a=>a.map(v=>v/Math.hypot(...a));
const add=(a,b,c=1)=>{for(let i=0;i<a.length;i++)a[i]+=b[i]*c;return a};
const outer=(K,a,b,s)=>{for(let i=0;i<18;i++)if(a[i])add(K[i],b,s*a[i])};
const row=(i,d,v)=>{const a=zero(18);a.set(v,6*i+d);return a};
export function shell(p,t,E,nu,beta=1){
 const ab=sub(p[1],p[0]),ac=sub(p[2],p[0]),normal=cross(ab,ac),A=Math.hypot(...normal)/2;
 if(!(A>1e-9&&t>0&&E>0&&nu>-.99&&nu<.5))throw Error('Degenerate triangle or invalid material');
 const x=unit(ab),z=unit(normal),y=cross(z,x),K=Array.from({length:18},()=>zero(18));
 const xy=p.map(a=>[dot(sub(a,p[0]),x),dot(sub(a,p[0]),y)]);
 const grad=xy.map((_,i)=>{
  const [a,b]=sub(xy[(i+1)%3],xy[(i+2)%3]);return [b/(2*A),-a/(2*A)];
 });
 function elastic([a,b,c],s){
  const k=s*E/(1-nu*nu);
  outer(K,a,a,k);outer(K,b,b,k);outer(K,a,b,k*nu);outer(K,b,a,k*nu);outer(K,c,c,k*(1-nu)/2);
 }
 const strain=[zero(18),zero(18),zero(18)],spin=zero(18);
 const slopes=grad.map(([dx,dy],i)=>{
  const u=row(i,0,x),v=row(i,0,y);
  add(strain[0],u,dx);add(strain[1],v,dy);add(strain[2],u,dy);add(strain[2],v,dx);
  add(spin,v,dx/2);add(spin,u,-dy/2);
  return [row(i,3,y.map(v=>-v)),row(i,3,x)];
 });
 elastic(strain,t*A);
 // Weak drilling restraint against continuum spin. Rigid body rotations cost zero.
 for(let i=0;i<3;i++){const d=add(row(i,3,z),spin,-1);outer(K,d,d,E*t*A*1e-5/3)}
 // Quadratic slope field. Mid-edge tangent is the derivative of cubic Hermite
 // edge displacement. Mid-edge normal slope is linear between vertices.
 const corr=xy.map((a,i)=>{
  const j=(i+1)%3,d=sub(xy[j],a),L=Math.hypot(...d),e=unit(d);
  const c=add(row(j,0,z),row(i,0,z),-1).map(v=>1.5*v/L);
  for(let k=0;k<2;k++)for(const q of [i,j])add(c,slopes[q][k],-.75*e[k]);
  return e.map(r=>c.map(v=>v*r));
 });
 const bends=[];
 for(const N of [[0,.5,.5],[.5,0,.5],[.5,.5,0]]){
  const B=[zero(18),zero(18),zero(18)];
  for(let i=0;i<3;i++){
   const j=(i+1)%3;
   for(let k=0;k<2;k++)for(let l=0;l<2;l++){
    const b=B[k===l?k:2];
    add(b,slopes[i][k],-grad[i][l]);
    add(b,corr[i][k],-4*(N[i]*grad[j][l]+N[j]*grad[i][l]));
   }
  }
  elastic(B,beta*A*t**3/36);bends.push(B);
 }
 return {K,A,strain,bends,x,y,z};
}
// Symbolic elimination on the node graph first. Each block row stores only
// its diagonal and later neighbours (including fill). Six scalar pivots per node.
function pattern(g){
 const adj=g.points.map(()=>new Set()),fixed=new Set(g.fixed);
 for(const {ids} of g.elements)for(const i of ids)for(const j of ids)
  if(i!==j&&!fixed.has(i)&&!fixed.has(j))adj[i].add(j);
 const active=new Set(adj.map((_,i)=>i).filter(i=>!fixed.has(i))),order=[],rows=[];
 let size=0;
 while(active.size){
  let k,min=Infinity;
  for(const i of active)if(adj[i].size<min){min=adj[i].size;k=i}
  active.delete(k);order.push(k);
  const nb=[...adj[k]];
  for(const i of nb){adj[i].delete(k);for(const j of nb)if(j!==i)adj[i].add(j)}
  size+=36*(1+nb.length);
  if(size>24e6)throw Error('Mesh too large. Select a coarser spacing.');
  rows.push([k,...nb]);
 }
 const rank=new Int32Array(adj.length).fill(-1);
 order.forEach((v,i)=>rank[v]=i);
 return {rank,rows:rows.map(r=>{
  const ids=r.sort((a,b)=>rank[a]-rank[b]);
  return {ids,pos:new Map(ids.map((v,i)=>[v,6*i])),K:Array.from({length:6},()=>zero(6*ids.length))};
 })};
}
function eliminate({rows,rank},rhs){
 for(const {ids,K} of rows){
  const id=ids[0],n=6*ids.length;
  for(let d=0;d<6;d++){
   const a=K[d],pivot=a[d];
   if(!(pivot>1e-10))throw Error('Unstable or disconnected mesh');
   for(let i=d+1;i<n;i++)a[i]/=pivot;
   rhs[6*id+d]/=pivot;
   for(let i=d+1;i<6;i++){
    const scale=-pivot*a[i];
    rhs[6*id+i]+=scale*rhs[6*id+d];
    for(let j=i;j<n;j++)K[i][j]+=scale*a[j];
   }
  }
  for(let b=1;b<ids.length;b++){
   const v=ids[b],target=rows[rank[v]];
   for(let i=0;i<6;i++)for(let d=0;d<6;d++)rhs[6*v+i]-=K[d][6*b+i]*K[d][d]*rhs[6*id+d];
   for(let c=b;c<ids.length;c++){
    const off=target.pos.get(ids[c]);
    for(let i=0;i<6;i++){
     const out=target.K[i];
     for(let d=0;d<6;d++){
      const a=K[d],s=-a[6*b+i]*a[d];
      for(let j=0;j<6;j++)out[off+j]+=s*a[6*c+j];
     }
    }
   }
  }
 }
 for(let k=rows.length-1;k>=0;k--){
  const {ids,K}=rows[k];
  for(let i=5;i>=0;i--)for(let j=i+1;j<ids.length*6;j++)
   rhs[6*ids[0]+i]-=K[i][j]*rhs[6*ids[Math.floor(j/6)]+j%6];
 }
}
export function solve(g,E,nu,force,pointLoads=[]){
 if(g.points.length>5000)throw Error('Select a coarser mesh or fewer storeys');
 const sys=pattern(g),F=zero(6*g.points.length),data=[];
 // Slab free body: applied plate loads minus assembled internal
 // plate forces give its action on the adjoining walls at shared nodes.
 const transfer=zero(F.length);
 const slabs=new Set(g.elements.filter(e=>e.slab).flatMap(e=>e.ids));
 for(const [i,d,v] of pointLoads){
  F[6*i+d]+=v;
  if(slabs.has(i))transfer[6*i+d]+=v;
 }
 for(const el of g.elements){
  const p=el.ids.map(i=>g.points[i]),s=shell(p,el.t,E,nu,el.beta),q=force(el,p);
  // Virtual work of a smeared straight tendon field. Project global X
  // into the local membrane axes. Positive eccentricity points upward.
  // Integrating the DKT curvature gives the matching edge couples without
  // adding a fictitious net uplift. Report concrete resultants from K u.
  if(el.P){
   const a=s.x[0],b=s.y[0],dir=[a*a,b*b,a*b],e=el.e*s.z[1];
   for(let k=0;k<3;k++)for(let j=0;j<18;j++){
    const B=s.strain[k][j]+e*(s.bends[0][k][j]+s.bends[1][k][j]+s.bends[2][k][j])/3;
    const index=6*el.ids[Math.floor(j/6)]+j%6,action=el.P*s.A*dir[k]*B;
    F[index]-=action;
    if(el.slab)transfer[index]-=action;
   }
  }
  data.push(s);
  el.ids.forEach((i,a)=>{
   for(let d=0;d<3;d++){
    const load=(Array.isArray(q[0])?q[a][d]:q[d])*s.A/3;
    F[6*i+d]+=load;
    if(el.slab)transfer[6*i+d]+=load;
   }
   const r=sys.rows[sys.rank[i]];
   if(!r)return;
   el.ids.forEach((j,b)=>{
    if(sys.rank[j]<sys.rank[i])return;
    const k=r.pos.get(j);
    for(let d=0;d<6;d++)for(let l=0;l<6;l++)r.K[d][k+l]+=s.K[6*a+d][6*b+l];
   });
  });
 }
 const u=F.slice();
 for(const i of g.fixed)u.fill(0,6*i,6*i+6);
 eliminate(sys,u);
 const R=F.map(v=>-v);
 const result=g.elements.map(({ids,t,beta=1},k)=>{
  const {K,strain,bends,x,y}=data[k],v=ids.flatMap(i=>Array.from(u.subarray(6*i,6*i+6)));
  const evalRow=r=>r.reduce((s,a,i)=>s+a*v[i],0);
  ids.forEach((i,a)=>{for(let d=0;d<6;d++){
   const internal=evalRow(K[6*a+d]);
   R[6*i+d]+=internal;
   if(g.elements[k].slab)transfer[6*i+d]-=internal;
  }});
  const stress=([a,b,c],scale)=>[a+nu*b,b+nu*a,c*(1-nu)/2].map(f=>scale*E*f/(1-nu*nu));
  const N=stress(strain.map(evalRow),t);
  const M=stress(strain.map((_,i)=>bends.reduce((s,B)=>s+evalRow(B[i])/3,0)),beta*t**3/12);
  return {N,M,x,y};
 });
 const fixed=new Set(g.fixed),balance=zero(6),reaction=zero(6),load=zero(6);
 let err=0,scale=0,arm=1;
 g.points.forEach((p,i)=>{
  arm=Math.max(arm,Math.hypot(...p));
  for(const a of fixed.has(i)?[F,R]:[F]){
   const f=a.slice(6*i,6*i+3),m=cross(p,f),target=a===F?load:reaction;
   for(let d=0;d<3;d++){target[d]+=f[d];target[3+d]+=m[d]+a[6*i+3+d]}
   if(a===F)scale+=Math.hypot(...f,...a.slice(6*i+3,6*i+6));
  }
  if(!fixed.has(i))for(let d=0;d<6;d++)err=Math.max(err,Math.abs(R[6*i+d]));
 });
 add(balance,load);add(balance,reaction);
 const residual=Math.max(err,...balance.map((v,i)=>Math.abs(v)/(i<3?1:arm)))/Math.max(scale,1e-12);
 if(!(residual<1e-3))throw Error('Equilibrium check failed');
 return {u,R,load,reaction,residual,result,transfer};
}
