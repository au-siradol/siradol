// Coordinates on the published FAM sheet 01 scaled to width 1250. Datum: gallery.
function leca(T,rockStyle='fractured'){
 const root=new T.Group(),layers={},materials=new Map(),items=[],unit=1/4.04;
 const P=(x,h,z)=>new T.Vector3((x-725)*unit,h,(z-250)*unit);
 const pen=new T.LineBasicMaterial({color:0xe8e8e8}),thin=new T.LineBasicMaterial({color:0xa7a7a7});
 let layer,surface;
 const surfaces=[],obstacles=[],parts=[];
 function tag(m,type){
  m.userData.surface=type;
  if(['paving','ramp','bridge','stair'].includes(type))surfaces.push(m);
  else obstacles.push(m);
  return m
 }
 function use(name,lift){layer=layers[name]=new T.Group();layer.name=name;layer.userData.lift=lift;root.add(layer)}
 const C=0xf8f8f7,F=0xf3f2ef,B=0xb3b1ab,R=0xb4b5b5,A=0xbfc2c1,W=0xc1c5c6;
 function add(points,base,top,col=C,edges=true){
  let pts=points.map(([x,z])=>new T.Vector2(x,z));
  if(T.ShapeUtils.isClockWise(pts))pts.reverse();
  const v=[],idx=[],n=pts.length;
  for(const h of [base,top])for(const {x,y:z} of pts)v.push(...P(x,typeof h==='function'?h(x,z):h,z).toArray());
  const tri=T.ShapeUtils.triangulateShape(pts,[]);
  for(const [a,b,c] of tri)idx.push(a,b,c,c+n,b+n,a+n);
  for(let i=0;i<n;i++){const j=(i+1)%n;idx.push(i,i+n,j,j,i+n,j+n)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);
  const built=layer.name!=='Sea'&&col!==W&&col!==0xbcc2c2&&col!==0xd4d6d4;
  const finish=built?0x111111:col;
  if(!materials.has(finish))materials.set(finish,new T.MeshBasicMaterial({color:finish,side:T.DoubleSide,polygonOffset:built,polygonOffsetFactor:1,polygonOffsetUnits:2}));
  const type=col===0xa5a7a7?"joint":col===W?'pool':layer.name==='Deck'?surface:layer.name;
  const mesh=tag(new T.Mesh(g,materials.get(finish)),type);layer.add(mesh);
  parts.push({group:layer,mesh,edges,tri,n,id:parts.length,points:Array.from({length:2*n},(_,i)=>new T.Vector3().fromArray(v,3*i))});
  items.push({layer:layer.name,points,col,type,top:typeof top==="number"?top:null});
 }
 function box(x,y,u,v,...args){add([[x,y],[u,y],[u,v],[x,v]],...args)}
 function wall(x,y,u,v,h=2.25,t=1,b=0,c=C,e=true){
  let d=Math.hypot(u-x,v-y)*2/t,a=(y-v)/d,r=(u-x)/d;
  add([[x+a,y+r],[u+a,v+r],[u-a,v-r],[x-a,y-r]],b,h,c,e)
 }
 function chain(p,...args){for(let i=1;i<p.length;i++)wall(...p[i-1],...p[i],...args)}
 use('Sea',0);
 box(351,188,1080,554,-4,-2.55,0xeeeeee,false);
 use('Coast',0);
 // Digitised from the 2500-wide sheet, crop origin (895,250).
 // Triangles share a single grid across beach, pools and rock. Relief is inferred.
 const controls=[];
 function contour(h,points,width=8){
  const loop=points.map(([x,y])=>[(x+895)/2,(y+250)/2]);
  const xs=loop.map(p=>p[0]),zs=loop.map(p=>p[1]);
  controls.push({h,loop,width,left:Math.min(...xs)-width,right:Math.max(...xs)+width,
   near:Math.min(...zs)-width,far:Math.max(...zs)+width});items.push({layer:'Ridge',points:loop,col:A})
 }
 contour(.42,[[0,165],[48,158],[90,198],[74,261],[110,312],[154,330],[173,367],[229,381],[256,429],[322,453],[386,442],[445,458],[460,432],[438,370],[365,339],[335,314],[283,306],[191,207],[143,157],[90,150]],14);
 contour(.92,[[94,153],[135,163],[157,198],[187,232],[158,267],[194,295],[245,302],[213,328],[243,353],[225,369],[178,350],[148,313],[106,303],[76,270],[106,222]],9);
 contour(.48,[[313,313],[441,171],[437,143],[680,145],[695,170],[736,209],[682,212],[627,245],[578,275],[542,269],[493,295],[495,351],[468,362],[421,357],[375,343]],12);
 contour(1.21,[[442,175],[486,147],[670,150],[669,178],[612,204],[589,240],[551,247],[505,231],[443,223],[431,207]],11);
 contour(.31,[[464,419],[446,384],[516,349],[541,341],[566,355],[602,352],[591,398],[543,408],[502,416]],7);
 contour(.83,[[588,343],[623,301],[672,278],[693,257],[741,252],[723,291],[687,304],[658,323],[623,346]],7);
 contour(.08,[[742,253],[742,201],[782,260],[754,293],[790,333],[747,351],[725,345],[729,303]],6);
 contour(.94,[[756,197],[841,197],[883,214],[904,237],[957,226],[972,243],[911,261],[886,286],[882,298],[859,285],[837,247],[808,219],[777,242]],9);
 contour(.82,[[940,200],[1008,198],[1047,199],[1051,239],[1110,261],[1091,326],[1052,359],[1025,405],[990,386],[1003,347],[1015,319],[973,299],[940,313],[930,288],[946,268],[922,245]],11);
 contour(.15,[[1059,388],[1080,367],[1117,373],[1107,400],[1081,410]],6);
 contour(-.8,[[443,441],[454,509],[466,590],[476,670],[519,685],[557,676],[590,661],[626,683],[584,633],[530,628],[483,662],[458,533]],7);
 contour(-.98,[[747,429],[772,490],[781,583],[767,636],[733,667],[693,683],[654,645],[687,666],[747,639],[752,575]],9);
 contour(-.68,[[457,637],[482,670],[518,639],[544,626],[574,630],[606,640],[599,669],[543,676],[498,692],[453,678]],8);
 contour(-1.3,[[600,636],[636,620],[667,654],[693,677],[691,694],[649,667],[626,643]],5);
 contour(-.81,[[683,691],[709,667],[754,647],[773,616],[787,661],[737,678],[706,705]],7);
 contour(-.27,[[-153,249],[-122,175],[-60,155],[-9,183],[23,231],[-27,319],[-10,370],[-43,422],[-111,393]],10);
 contour(1.25,[[116,265],[128,256],[132,277],[150,296],[168,315],[199,314],[152,323],[117,303]],5);
 contour(.84,[[200,409],[187,415],[192,427],[210,432],[215,421]],5);
 contour(1.36,[[275,379],[291,359],[315,366],[326,392],[309,383],[302,402]],5);
 contour(1.05,[[348,362],[407,356],[436,374],[411,381],[363,374],[357,407],[341,395]],6);
 contour(1.18,[[510,300],[540,294],[536,316],[517,346],[503,340]],6);
 contour(.73,[[581,378],[557,396],[509,394],[546,381],[552,352],[566,370]],5);
 contour(1.31,[[674,300],[695,302],[681,315],[645,350],[621,350],[637,326]],6);
 contour(.58,[[721,286],[743,261],[750,267],[737,281]],4);
 contour(1.14,[[946,234],[984,204],[1015,215],[1010,230],[988,224],[969,237]],5);
 contour(1.06,[[1030,262],[1078,263],[1069,287],[1047,310],[1060,333],[1038,347],[1011,311]],6);
 function signed(x,z,p){
  let inside=false,dd=1e8;
  for(let i=0,j=p.length-1;i<p.length;j=i++){
   const a=p[j][0],b=p[j][1],u=p[i][0],v=p[i][1],dx=u-a,dz=v-b;
   if((b>z)!=(v>z)&&x<a+dx*(z-b)/dz)inside=!inside;
   const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
   dd=Math.min(dd,(x-a-t*dx)**2+(z-b-t*dz)**2)
  }
  return (inside?1:-1)*Math.sqrt(dd)
 }
 const shore=[[351,175],[1080,175],[1080,345],[1007,355],[951,332],[883,356],[818,371],[679,348],[600,374],[523,340],[463,288],[351,322]];
 const clamp=t=>Math.max(0,Math.min(1,t));
 const apron=[[516,175],[671,175],[671,213],[608,277]];
 const access=[[810,219],[829,219],[828,257],[811,279],[813,299],[775,302],[775,280],[792,266],[814,246]];
 const terrace=[[768,281],[776,282],[776,299],[814,299],[824,337],[671,346],[672,330],[744,310]];
 const pool=[[679,342],[819,334],[827,450],[795,465],[766,435],[738,443],[713,437],[690,456]];
 // Same shoreline and envelope in each interpretation. Irregular cell
 // centres keep boulder boundaries fixed between camera changes.
 function seed(i,j){
  const k=Math.sin(i*127.1+j*311.7)*43758.5453;
  return k-Math.floor(k)
 }
 // Fixed, scattered centres rather than one block per grid cell. Buckets
 // accelerate nearest-neighbour searches and do not determine centre spacing.
 function field(salt){
  const bins=new Array(214*256);
  for(let k=0;k<14800;k++){
   const u=seed(k,salt)*195+8,v=seed(k,salt+1)*130-48;
   const key=Math.floor(u)*256+Math.floor(v)+64;
   if(!bins[key])bins[key]=[];
   bins[key].push(u,v,seed(k,salt+2),seed(k,salt+3))
  }
  return (u,v)=>{
   let first=Infinity,next=Infinity,face=0,seam=0;
   const x=Math.floor(u),y=Math.floor(v);
   for(let i=x-2;i<=x+2;i++)for(let j=y-2;j<=y+2;j++){
    const cells=bins[i*256+j+64];if(!cells)continue;
    for(let k=0;k<cells.length;k+=4){
     const cx=cells[k],cy=cells[k+1],a=cells[k+2],b=cells[k+3];
     const du=u-cx,dv=v-cy,d=du*du+dv*dv;
     if(d<first){
      next=first;first=d;face=(a-.5)*.64+du*(b-.48)*.35+dv*(a-.3)*.48;
      seam=.07+.26*b
     }else if(d<next)next=d
    }
   }
   if(!seam)return 0;
   const gap=Math.sqrt(next)-Math.sqrt(first);
   return face-(.29+seam)*Math.max(0,1-gap/seam)**1.4
  }
 }
 let large,fine;
 function fractures(x,z){
  large??=field(31);fine??=field(77);
  const u=.78*x+.626*z,v=.78*z-.626*x;
  const a=u+4.1*Math.sin(v*.086)+1.2*Math.sin(.21*x+.16*z);
  const b=v+5.6*Math.sin(u*.048)+1.3*Math.cos(.28*z);
  const cluster=.5+.27*Math.sin(.085*x+.052*z)+.23*Math.cos(.12*z-.027*x);
  return .79*large(a/26,b/10)+(.25+.64*cluster)*fine((.91*a-.41*b)/8,(.41*a+.91*b)/5)
     +.19*Math.sin(a*.079+b*.16)+.12*Math.sin(b*.28-a*.023)
 }
 function relief(style,u,v){
  if(style==='layered'){
   const band=(v+.08*u+1.7*Math.sin(.052*u))/16;
   const t=band-Math.floor(band);
   return 1.32*(t-.45)-.46*Math.exp(-90*t*t)+.09*Math.sin(.13*u)
  }
  const x=u/25,y=v/19;
  let dome=-2;
  for(let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++)
   for(let j=Math.floor(y)-1;j<=Math.floor(y)+1;j++){
    const a=x-i-.2-.6*seed(i,j),b=y-j-.2-.6*seed(i+41,j);
    const d=Math.hypot(a,b),k=seed(i,j+52);
    dome=Math.max(dome,(1.25+.73*k)*Math.sqrt(Math.max(0,1-d*d/(.32+.23*k)))-1.19)
   }
  return dome
 }
 const arc=Array.from({length:37},(_,i)=>{
   const t=i/36,k=1-t;
   return [914*k**3+3*901*k*k*t+3*890*k*t*t+853*t**3,269*k**3+3*296*k*k*t+3*314*k*t*t+289*t**3]
 });
 const children=[...arc,[843,260],[833,244],[810,240],[812,222],[846,223],[860,232],[850,245],[870,277],[894,267],[904,252]];
 const envelope=new Map();
 function terrain(x,z,style,id){
  let cached=envelope.get(id);
  if(!cached){
  let h=-3.15+clamp((signed(x,z,shore)+12)/24)*(1.16+clamp((325-z)/122)*1.19);
  const base=h;
  // Outside its falloff a contour contributes only the base height.
  for(const c of controls){
   if(x<c.left||x>c.right||z<c.near||z>c.far)continue;
   const {h:height,loop:p,width:w}=c;
   const distance=signed(x,z,p),t=distance<0?.48*clamp(1+distance/w):.48+.52*(1-Math.exp(-distance/(w*1.45)));
   h=Math.max(h,base+(height-base)*t);
  }
  cached={base,h,ap:signed(x,z,apron),access:signed(x,z,access),terrace:signed(x,z,terrace),pool:signed(x,z,pool)};
  envelope.set(id,cached)
  }
  let {base,h}=cached;
  let rough;
  if(h>base+.09&&style==='fractured'){
   rough=fractures(x,z);
   h+=clamp((h-base)/.8)*rough
  }else if(h>base+.09){
   const u=x*.81+z*.59+2.3*Math.sin(z*.12)+1.3*Math.cos(x*.35),v=z*.81-x*.59+2.7*Math.sin(x*.18+z*.07);
   const crack=(q,n)=>Math.min(1,Math.abs(q/n-Math.round(q/n))*7);
   const joint=crack(u+.13*v,12.4)*crack(v-.08*u,23.5);
   const delta=style==='faceted'?.47*(joint-1)+.39*(u/15-Math.floor(u/15))+.23*(v/22-Math.floor(v/22)):relief(style,x*.81+z*.59,z*.81-x*.59);
   h+=clamp((h-base)/.8)*delta;
  }
  if(x>770&&x<799&&z>276&&z<303)h=Math.min(h,-2.02);
  if(z<199)h=Math.min(h,-.22);
  if(z<224&&x>803&&x<877)h=Math.min(h,-1.16);
  if(cached.ap>-1.4)h=Math.min(h,-.26);
  const approach=cached.access;
  h=Math.min(h,-1.56+Math.max(0,-approach-1.5)*.205);
  h=Math.min(h,-1.99+.2*Math.max(0,-cached.terrace-1.8));
  if(x>814&&x<946&&z>312&&z<355)h=Math.min(h,-1.99);
  if(cached.pool>-1&&z<430)h=-3.6;
  if(z>=218&&z<302&&x>822&&x<915&&Math.hypot(x-877,z-264)<43&&h<=base+.04)h=-2.52;
  // FAM 19, 20 and 22: a sloping tongue between the pools, with exposed
  // water along the curved rim. Relief is inferred, not a surveyed section.
  if(style==='fractured'&&x>824&&x<954&&z>215&&z<316){
   const distance=signed(x,z,children);
   rough??=fractures(x,z);
   const slope=clamp((distance+15+rough*6)/15);
   const margin=clamp((z-215)/10)*clamp((x-824)/6);
   const mass=clamp((-distance-3)/7)*margin*clamp((303-z)/12);
   if(x>839&&z>226&&z<282&&x<917)
    h=Math.max(h,-1.77+mass*(1.19+.68*rough));
   const toe=-1.51+.31*rough;
   h=Math.min(h,h+(toe-h)*slope*slope*(3-2*slope));
   if(distance>-8&&distance<0&&z<281&&x>840&&x<907)
    h=Math.max(h,-1.41+.14*(-distance)+.63*rough);
  }
  // Low irregular tip seen just inside the curved basin in FAM 20.
  if(style==='fractured'&&x>858&&x<887&&z>265&&z<289){
   const r=Math.min(Math.hypot((x-870)/6.3,(z-276)/7.2),Math.hypot((x-876)/4,(z-273)/5.5));
   h=Math.max(h,-.74-.85*r+.53*rough);
  }
  // A recessed joint inside a rock mass is still stone, not a patch of sand.
  const rock=style==='faceted'?h>base+.08&&h>-1.9:cached.h>base+.09&&cached.h>-1.9&&h>-2.52;
  return [h,rock||(style==="fractured"&&x>819&&x<920&&z>222&&z<297&&h>-2.15)]
 }
 function makeCoast(style){
 const meshes=[];
 const nodes=[],flags=[],faces=[[],[]],nx=230,nz=110;
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
  const x=351+i*729/nx+(i&&i<nx?.55*Math.sin(i*4+j*7):0),z=(j?175+j*335/nz:155)+(j&&j<nz?.58*Math.sin(i*19-j*3):0),[h,r]=terrain(x,z,style,nodes.length);
  nodes.push(P(x,h,z));flags.push(+r);
  if(!i||!j)continue;
  const d=nodes.length-1,c=d-1,b=d-nx-1,a=b-1;
  for(const tri of Math.abs(nodes[a].y-nodes[d].y)<Math.abs(nodes[b].y-nodes[c].y)?[[a,c,d],[a,d,b]]:[[a,c,b],[b,c,d]])
   faces[+(tri.reduce((s,k)=>s+flags[k],0)>1)].push(...tri)
 }
 // Split shared stone edges once, including their adjoining sand faces.
 // Displace each split along its edge so fine facets do not repeat.
 if(style==='fractured'){
  const mids=new Map(),N=nodes.length;
  function mid(i,j){
   if(!flags[i]||!flags[j])return -1;
   const lo=Math.min(i,j),hi=Math.max(i,j),key=lo*N+hi;
   if(mids.has(key))return mids.get(key);
   const point=nodes[lo].clone().lerp(nodes[hi],.29+.42*seed(lo,hi));
   point.y=terrain(point.x/unit+725,point.z/unit+250,style,N+key)[0];
   mids.set(key,nodes.length);nodes.push(point);return nodes.length-1
  }
  for(let f=0;f<2;f++){
   const src=faces[f],dst=[];
   for(let t=0;t<src.length;t+=3){
    const a=src[t],b=src[t+1],c=src[t+2],i=mid(a,b),j=mid(b,c),k=mid(c,a);
    if(i>=0&&j>=0&&k>=0)dst.push(a,i,k,i,b,j,k,j,c,i,j,k);
    else if(i>=0)dst.push(a,i,c,i,b,c);
    else if(j>=0)dst.push(b,j,a,j,c,a);
    else if(k>=0)dst.push(c,k,b,k,a,b);
    else dst.push(a,b,c)
   }
   faces[f]=dst
  }
 }
 const geom=new T.BufferGeometry().setFromPoints(nodes);
 for(const [i,col] of [0xe5e4e1,0xa9aaab].entries()){
  const g=new T.BufferGeometry();g.setAttribute('position',geom.attributes.position);g.setIndex(faces[i]);
  if(style==="rounded"&&i)g.computeVertexNormals();
  if(!materials.has(col))materials.set(col,new T.MeshBasicMaterial({color:col,side:T.DoubleSide}));
  const m=new T.Mesh(g,materials.get(col));m.userData.surface=i?'rock':'sand';meshes.push(m)
 }
 return meshes
 }
 for(const m of makeCoast(rockStyle)){
  layer.add(tag(m,m.userData.surface))
 }
 use('Deck',.62);surface='paving';
 const ramp=x=>Math.max(0,Math.min(2.55,(x-667)*2.55/90));
 // The coastal pavement is continuous to the model limits on both sides.
 add([[351,106.9],[1080,132.89],[1080,181],[853,181],[853,158],[775,158],[775,149],[655,134],[655,159],[620,159],[620,140],[597,140],[597,149],[563,149],[563,164],[534,164],[534,151],[456,151],[456,164],[351,164]],-.65,2.55,0xd4d6d4,false);
 surface="ramp";for(const [a,b] of [[655,667],[667,757],[757,775]])add([[a,134+(a-655)/8],[b,134+(b-655)/8],[b,158],[a,158]],-.3,ramp,F);
 surface="paving";box(655,158,853,159,-.2,0,F);
 box(451,164,516,190,-.5,0,F);
 box(516,164,618,175,-.44,0,F);box(618,159,856,197,-.55,0,F);
 box(856,181,997,201,-.9,0,F);box(855,201,874,209,-1,0,F);
 box(456,151,534,164,-.38,0);box(563,149,621,164,-.38,0);box(598,140,621,149,-.38,0);
 add([[516,175],[618,175],[618,197],[671,197],[671,213],[608,277]],-.7,0,F);
 // Dry strip on the gallery side. Basin footprint is a study assumption.
 surface="footbath";box(825,195,835,199.5,.002,.025,0xbcc2c2);
 surface="rim";chain([[824.6,199.9],[824.6,194.6],[835.4,194.6],[835.4,199.9],[824.6,199.9]],.072,.8,0,F);
 surface="paving";
 box(761,197,855,201,-.7,0,F);
 add([[824,200],[853,200],[875,211],[855,216.25],[821,216.25],[821,209],[810,209],[809,203]],-1,0,F);
 // Return at the footbath, landings and drop to the bridge
 surface="stair";for(let i=0;i<5;i++)box(811,209+i*1.45,821,210.45+i*1.45,-1.25,-.15*(i+1),F);
 surface="paving";box(808,216.25,854,223,-1.4,-.75,F);
 surface="bridge";add([[817,223],[826,223],[826,258],[811,273],[795,276],[795,265],[817,250]],-1.05,-.75,F);
 surface="paving";box(793.5,266,813,299,-1.45,-.75,F);
 surface="stair";for(let i=0;i<8;i++)box(791.5-i*2,280,793.5-i*2,299,-2,-.875-i*.125,F);
 surface="paving";add([[768,283],[777.5,283],[777.5,299],[813,299],[821,319],[823,333],[675,341],[673,329],[745,313]],-2,-1.75,F);
 add([[821,319],[915,314],[944,320],[859,354],[823,355],[823,333]],-2.1,-1.75,F);
 use('Pools',.29);
 add([[681,343],[817,336],[825,450],[795,465],[766,435],[738,443],[713,437],[690,456]],-3,-1.96,W);
 chain([[687,456],[679,342],[819,334],[827,450]],-1.66,3.7,-3.3);
 chain([[751,442],[765,435],[796,465]],-1.69,4,-3);
 // Carry water under the sloping rock edge so their intersection sets the shoreline.
 const wetEdge=[...arc,[838,261],[831,244],[810,240],[812,222],[846,223],[865,231],[857,245],[872,269],[889,262],[901,246]];
 add(wetEdge,-2.5,-1.32,W);
 chain(arc,-1.09,1.3,-2.65);chain([[810,239],[810,222],[845,222]],-1.09,1.4,-2.65);
 for(let i=0;i<4;i++)box(773,333+i*1.7,792,334.7+i*1.7,-2.8,-1.73-.072*i);
 for(const x of [793,795]){
  wall(x,332,x,341,-.91,.18,-1.04,B);
  for(let z of [332,341])box(x-.1,z-.1,x+.1,z+.1,-2.21,-.94,B)
 }
 wall(681,343,817,335,-1.63,.88,-1.7,F);

 use('Walls',1.22);
 chain([[445,164],[456,164],[456,151],[533,151],[533,164],[595,164],[595,159],[655,159],[655,134],[775,149]],3.05);
 wall(672,158,776,158,2.65);


 wall(656,133.95,775,148.88,3.095,1.12,3.05,F);
 wall(480,164,480,156);wall(501,164,501,154);
 for(let a=460;a<530;a+=5)wall(a,151,a,155,2,.32,0,B);
 chain([[903,181],[903,162],[922,162],[922,175],[928,175],[928,201]],2.39);
 wall(872,196,902,196,2.34);wall(883,182,883,196,2.34);
 for(let i=0;i<6;i++)box(935+i*2.45,183,937.45+i*2.45,201,0,.145*(i+1),F);

 chain([[563,164],[563,149],[598,149],[598,140],[621,140],[621,159]],2.6);
 wall(456,164,495,164);wall(505,164,533,164);
 chain([[606,265],[516,175],[608,175]],2.18,1.2);
 wall(542,183,617,183,2.1);
 const bend=Array.from({length:13},(_,i)=>[604-14*Math.cos(Math.PI*i/24),183+14*Math.sin(Math.PI*i/24)]);
 chain([...bend,[620,197]],1.05,.85);
 wall(608,277,671,214,.24,1.1,-.7);
 wall(615,167,663,167,2.22,1,0,0x878786);wall(615,167,663,167,2.34,.55,2.21,B);
 chain([[617,159],[617,175],[621,175],[621,184.3]],2.14);chain([[621,184.3],[652,184.3]],1.7);chain([[652,184.3],[652,187],[671,187]],2.10);
 wall(620,197,671,197,1.53);wall(676,187,676,197,2.03,.85);
 wall(680,186,703,186,1.94,1);wall(703,186,703,176,1.94,1);wall(703,176,747,176,2.11,1);
 wall(676,186,703,186,2.79,1,2.19);wall(749,186,819,186,2.79,1,2.19);
 wall(753,185,811,185,1.96);
 wall(676,197,820,197,1.96,1.15);
 wall(762,201,819,201,.25);wall(820,201,854,201,2.59);
 chain([[703,180],[703,163],[752,163],[752,159]],2.1);
 chain([[752,159],[752,176],[747,176],[747,187]],2.2);
 chain([[753,180],[775,180],[775,162],[821,162],[821,185],[775,185],[775,180]],2.45);
 wall(822,171,852,171,2.79,1,2.36);chain([[821,171],[853,171],[853,181],[872,181],[872,200],[970,202],[970,182],[853,181]],2.36);
 wall(835,171,835,186,2.6);wall(821,186,835,186,2.69);wall(902,182,902,201);wall(928,182,928,201);
 wall(970,202,997,202,.32);
 box(817,223,826,224,-1.9,-1.05,C);box(819,252,826,253,-1.88,-1.05,C);wall(817,223,817,250,.04,1,-1.05);wall(817,250,796,269,.04,1,-1.05);
 wall(826,223,826,258,-.66,.65,-1.04);
 wall(826,258,811,273,-.66,.65,-1.04);
 wall(811,209,811,216.25,.03,.76,-1.18);
 wall(821,209,821,216.25,.03,.76,-1.18);
 wall(796,269,796,279,.04,1,-1.28);
 // Changing cubicles; one open passage on the selected route
 use('Joinery',1.82);
 for(let x of [621,626,631,636,641,646,651,656,661,666,671])box(x,174,x+.34,174.49,0,2.42,B);
 for(let x=622;x<670;x+=1)if(x<656||x>660)box(x,174.11,x+.08,174.22,.12,1.82,0xa8a7a2,false);
 wall(621,174,671,174,2.34,.34,2.18,B);
 box(625,167.6,627,169.7,.02,.69,F);box(624.7,167.4,627.4,170,.69,.85,F);

 for(const [x,y,n] of [[621,174,10],[703,163.7,9]]){
  for(let i=0;i<=n;i++)wall(x+5*i,y,x+5*i,y+6.5,x===621&&i<7?1.67:1.93,.22,.17,B);
  for(let i=0;i<n;i++)for(let j of [0,6.5]){
   const u=x+i*5,H=x===621&&i<7&&j?1.65:1.83;
   if(x===621&&i===7)wall(u+.44,y+j,u+.44,y+j+(j?-3.18:3.18),1.83,.22,.17,B);
   else {
    wall(u+.21,y+j,u+4.74,y+j,H,.22,.17,B);
    wall(u+.21,y+j,u+4.74,y+j,1.54,.255,1.48,0x93928e,false);
    for(let k=1;k<6;k++)box(u+.22+.75*k,y+j-.128,u+.26+.75*k,y+j+.128,.18,H-.01,0x9e9d99,false);
   }
  }
 }
 for(let x of [628,636,644,652,660.5,668,708,716,724,732,740])box(x,183,x+.53,184,0,x<652?1.68:2.10,B);
 for(let x of [686,697])box(x,166,x+.7,167,0,2.5,B);
 for(let x=825;x<853;x+=4)wall(x,171,x,176,2,.25,0,B);
 for(const [x,z,k] of [[621,174,10],[703,163.7,9]]){
  for(let i=0;i<=k;i++)box(x+i*5,z+6.24,x+i*5+.32,z+6.58,0,x===621&&i<7?1.69:2.22,B);
  for(const t of [z,z+6.5]){if(x===621&&t>z){wall(x,t,652,t,1.68,.4,1.55,B);wall(652,t,671,t,2.06,.4,1.93,B)}else wall(x,t,x+5*k,t,2.17,.4,2.04,B)}
 }
 use('Timber',2.38);use('Roof',2.88);
 function roof(x,y,u,v,h,s){
  const H=(a,b)=>h+s*(b-y);
  box(x,y,u,v,(a,b)=>H(a,b)-.16,H,R);
  for(let a=x+.5;a<u;a+=3.3){
   box(a,y,a+.085,v,H,(a,b)=>H(a,b)+.032,R,2);
   layer=layers.Timber;box(a,y+.35,Math.min(u,a+.42),v-.35,(a,b)=>H(a,b)-.34,(a,b)=>H(a,b)-.16,B,true);layer=layers.Roof
  }
  layer=layers.Timber;for(let b of [y,v-.35])box(x,b,u,b+.35,(a,t)=>H(a,t)-.32,(a,t)=>H(a,t)-.16,B);layer=layers.Roof
 }
 roof(617,157.9,676,166.65,2.76,-.015);
 roof(617,166.8,676,179.1,2.48,-.023);
 roof(620,179.15,652,184.85,1.85,-.006);
 roof(652,179.15,676,187.4,2.27,-.006);
 roof(676,158,749,173.6,3.01,-.023);roof(703,173.65,749,180.9,2.43,-.006);roof(676,173.65,703,186,2.55,-.011);roof(749,156,776,186,2.67,-.01);
 roof(776,161,819,187,2.61,0);roof(819,169,854,203,2.95,-.009);
 roof(566,146,617,172,2.69,-.015);roof(541,173,616,186,2.41,-.012);
 box(902,161,929,181,2.39,2.56,R);box(456,151,533,164,2.31,2.6,R);box(872,181,930,201,2.34,2.55,R);
 for(const group of Object.values(layers))cleanShell(T,parts.filter(s=>s.group===group),pen,thin);
 // Control points specify plan intent only. Heights come from tagged built surfaces.
 const path=[],stops=[],down=new T.Vector3(0,-1,0),probe=new T.Raycaster();
 root.updateMatrixWorld(true);
 // Vertical probes can only hit slabs whose plan bounds include the sample.
 for(const slab of surfaces)slab.geometry.computeBoundingBox();
 const candidates=[];
 function support(x,z){
  probe.set(P(x,8,z),down);
  const origin=probe.ray.origin;
  candidates.length=0;
  for(const slab of surfaces){
   const {min,max}=slab.geometry.boundingBox;
   if(origin.x>=min.x-1e-5&&origin.x<=max.x+1e-5&&origin.z>=min.z-1e-5&&origin.z<=max.z+1e-5)candidates.push(slab)
  }
  let hit=probe.intersectObjects(candidates,false)[0];
  if(!hit||hit.face.normal.y<.01){for(const d of [-.00001,.00001]){probe.set(P(x+d,8,z+d*.37),down);const q=probe.intersectObjects(candidates,false).find(v=>v.face.normal.y>.01);if(q){hit=q;break}}}
  if(!hit)return null;
  return {y:hit.point.y,type:hit.object.userData.surface}
 }
 // The third coordinate is the tangent setback in drawing units. Keep stair nosings exact.
 const via=[
  [784,144],[784,153,7],[757,153],[666,153,7],[666,171,3.6],[658.4,171,3.6],
  [658.4,185.25,1.35],[678,185.25,2.15],[678,192,3.5],[862,192,7],[862,206,6.8],[816,206,2.9],
  [816,209],...Array.from({length:5},(_,i)=>[816,209+(i+1)*1.45]),[816,219,2.65],[821.5,219,2.75],
  [821.5,254,8],[805,270.5,9],[805,291,9],...Array.from({length:8},(_,i)=>[793.5-i*2,291]),
  [770,291,7],[770,312,10],[720,330,5.8],[720,336]
 ];
 function append(x,z){
  // At a shared stair edge the upper tread also intersects the ray.
  // Sample just inside the descending tread so the riser stays at its actual edge.
  const stairZ=x===816&&z>=209&&z<216.25;
  const stairX=z===291&&x<=793.5&&x>777.5;
  const foot=support(x-(stairX?.0001:0),z+(stairZ?.0001:0));
  if(!foot)throw Error('No walkable surface at '+[x,z]);
  const p=P(x,foot.y,z),last=path.at(-1);
  if(last&&Math.abs(last.p.y-p.y)>.17)throw Error('Unsupported step at '+[x,z]);
  const d=last?last.d+Math.hypot(p.x-last.p.x,p.z-last.p.z):0;
  path.push({x,z,p,d,lift:layers.Deck.userData.lift,type:foot.type})
 }
 // Straight runs and tangent-continuous quadratic bends share one sampled
 // path for the camera, plan, red strip, sections and clearance checks.
 const vec=([x,z])=>new T.Vector2(x,z);
 const spacing=.055/unit;
 function straight(end){
  const last=path.at(-1),start=new T.Vector2(last.x,last.z);
  const count=Math.ceil(start.distanceTo(end)/spacing);
  for(let j=1;j<=count;j++){
   const q=j===count?end:start.clone().lerp(end,j/count);
   append(q.x,q.y)
  }
 }
 append(...via[0]);
 for(let i=1;i<via.length;i++){
  const corner=vec(via[i]),r=via[i][2];
  if(!r){straight(corner);continue}
  const tangent=j=>vec(via[j]).sub(corner).setLength(r).add(corner);
  const start=tangent(i-1),end=tangent(i+1);
  straight(start);
  const arc=new T.QuadraticBezierCurve(start,corner,end);
  const n=Math.max(36,Math.ceil(2*r/spacing));
  for(let j=1;j<=n;j++){const q=arc.getPoint(j/n);append(q.x,q.y)}
 }
 function station(name,x,z,u,v,h=1.45){
  const index=path.reduce((a,q,i)=>Math.hypot(q.x-x,q.z-z)<Math.hypot(path[a].x-x,path[a].z-z)?i:a,0);
  stops.push({...path[index],index,name,target:P(u,h,v)})
 }
 station('Coastal pavement',784,144,779,155,2.70);
 station('Entrance ramp',757,153,665,147,.85);
 station('Descent',716,151,678,164,1.45);
 station('Lower landing',665,147,666,164,1.44);
 station('Entrance threshold',666,163,658,172,1.35);
 station('Changing rooms',658.7,171,633,171,1.48);
 station('Timber screen',661,185.25,676,185.25,1.41);
 station('Exit threshold',673,185.25,671,220,1.52);
 station('Open-air gallery',754,192,816,192,1.46);
 station('Foot bath',821,190.6,834,195,.15);
 station('Horizon at the turn',850.625,191.7,878,248,1.25);
 station('Atlantic horizon',843,208,783,343,-2.65);
 station('Children’s pool bridge',821.5,224,834,249,-1.94);
 station('Main pool',720,336,774,427,-1.8);
 return {root,layers,path,stops,materials,items,pen,thin,P,support,surfaces,obstacles,makeCoast}
}
