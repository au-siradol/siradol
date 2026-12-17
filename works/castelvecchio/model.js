// Survey coordinates u,v use the 1100-wide reference sheet. World dimensions in metres.
function castelvecchio(T,plans=typeof survey==='undefined'?require('./survey.js'):survey,baked=false){
 const root=new T.Group(), S=4252/1100*.2*25.4/72, X=u=>(u-615)*S,Z=v=>(v-320)*S;
 const V=(...a)=>new T.Vector3(...a), P=(x,y,z)=>V(X(x),y,Z(z));
 const solid=c=>new T.MeshBasicMaterial({color:c,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2});
 const stroke=c=>new T.LineBasicMaterial({color:c,linewidth:1});
 const old=[solid(0xbfbfbf),stroke(0x828282)], modern=[solid(0x111111),stroke(0xe8e8e8)],site=[solid(0xdcdedf),stroke(0xa9acae)];
 const layers={};let group,mat;
 function layer(name,lift=0,material=old){
  group=layers[name]=new T.Group();group.name=name;group.userData.lift=lift;root.add(group);mat=material;
 }
 // All rectangular members share a unit mesh and its twelve edges.
 const cube=new T.BoxGeometry(),outline=new T.EdgesGeometry(cube);
 function piece(g,x,y,z,angle=0){
  if(baked&&mat===old&&group.name!=='Cangrande figure'&&group.parent===root)return new T.Object3D();
  const m=new T.Mesh(g,mat[0]);m.position.set(x,y,z);m.rotation.y=angle;
  m.add(new T.LineSegments(g===cube?outline:new T.EdgesGeometry(g,24),mat[1]));group.add(m);return m;
 }
 // Linework uses the same depth buffer as the architectural shell.
 function drawing(name,positions,material=modern[1]){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const lines=new T.LineSegments(geometry,material);lines.name=name;group.add(lines);return lines;
 }
 function box(x,z,y,w,d,h,a=0){const m=piece(cube,X(x),y+h/2,Z(z),a);m.scale.set(w*S,h,d*S);return m}
 function wall(x,z,u,v,y,h,d){
  return box((x+u)/2,(z+v)/2,y,Math.hypot(u-x,v-z),d,h,-Math.atan2(v-z,u-x));
 }
 const extrusion=(s,h)=>new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:false});
 function slab(points,y,h){
  const path=q=>q.map(([x,z])=>new T.Vector2(X(x),-Z(z)));
  const s=new T.Shape(path(points));
  const m=piece(extrusion(s,h),0,y,0);m.rotation.x=-Math.PI/2;return m;
 }
 function profile(points,depth,x,y,z,a=0){
  const geo=extrusion(new T.Shape(points.map(([u,v])=>new T.Vector2(u,v))),depth);
  return piece(geo.translate(0,0,-depth/2),x,y,z,a);
 }
 function incline(x,z,u,v,y,t,w,d){
  const m=wall(x,z,u,v,(y+t)/2,d,w);
  const run=Math.hypot(x-u,z-v)*S;m.scale.x=Math.hypot(run,t-y);
  m.rotation.order='YXZ';m.rotation.z=Math.atan2(t-y,run);return m;
 }
 // A single closed sawtooth section. The soffit spans between landings.
 function stairs(x,z,u,v,y,t,w,n,trim=false){
  const run=Math.hypot(u-x,v-z)*S,rise=t-y,angle=-Math.atan2(v-z,u-x);
  const pts=[[0,-.19],[run,rise-.19]];
  for(let i=n;i>0;i--){
   const h=rise*i/n;
   pts.push([run*i/n,h],[run*(i-1)/n,h]);
   if(trim){
    const k=(i-.91)/n;
    box(x+(u-x)*k,z+(v-z)*k,y+h,run*.18/(n*S),w,.009,angle);
   }
  }
  profile(pts,w*S,X(x),y,Z(z),angle);
 }
 function arch(x,z,y,w,h,d,angle=0,rise=w/2){
  const p=[[-w/2,h],[w/2,h]];
  const segments=angle===1.36?96:angle===Math.PI/2?48:w>2?32:24;
  for(let i=0;i<=segments;i++)p.push([w/2*Math.cos(i*Math.PI/segments),rise*Math.sin(i*Math.PI/segments)]);
  profile(p,d,X(x),y,Z(z),angle);
 }
 // Pitched roof panels with a closed fascia.
 function panel(...pts){
  const v=pts.map(([x,z,y])=>[X(x),y,Z(z)]);
  const n=v.length,ind=[];
  for(let i=1;i<n-1;i++)ind.push(0,i,i+1,n,n+i+1,n+i);
  for(let i=0;i<n;i++){const j=(i+1)%n;ind.push(i,i+n,j,j,i+n,j+n)}
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([...v,...v.map(([x,y,z])=>[x,y-.19,z])].flat(),3));g.setIndex(ind);g.computeVertexNormals();piece(g,0,0,0);
 }
 function hip(x,z,w,d,y,h,a=0){
  const point=(u,v,t)=>[x+u*Math.cos(a)-v*Math.sin(a),z+u*Math.sin(a)+v*Math.cos(a),t];
  const ring=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>point(u*w/2,v*d/2,y));
  for(let i=0;i<4;i++)panel(ring[i],ring[(i+1)%4],point(0,0,y+h));
 }
 // Survey cut fills are separate from roof and paving outlines.
 function walls(level,wing,y,top){
  layer(wing+' '+level,'ABC'.indexOf(level));
  const mass={West:west,Reggia:reggia,East:east,South:[[482,448],[511,448],[517,473],[586,473],[600,503],[486,504]]}[wing];
  // Keep the simplified silhouette but make both visited levels hollow.
  if(wing==='Reggia'&&level!=='A'){
   const h=top-y;
   for(let i=0;i<reggia.length;i++){
    if(i===2||i===3)continue;
    wall(...reggia[i],...reggia[(i+1)%reggia.length],y,h,3);
   }
   wall(520,245,520,249,y,h,3);wall(520,259,518,301,y,h,3);
   wall(520,249,520,259,y+2.9,h-2.9,3);
   for(let j=0;j<4;j++){
    const x=406+28*j,v=296+j*1.25;
    wall(x,v,x+28,v+1.25,y,.94,3);
    wall(x,v,x+28,v+1.25,y+3.2,h-3.2,3);
    wall(x,v,x+9,v+.4,y+.94,2.26,3);
    wall(x+18,v+.8,x+28,v+1.25,y+.94,2.26,3);
   }
   for(const x of [434,458,482]){
    wall(x,265,x,276,y,h,2);wall(x,285,x,298,y,h,2);
    wall(x,276,x,285,y+2.65,h-2.65,2);
   }
   for(const [a,b] of [[408,413],[423,490],[500,518]])wall(a,265,b,265,y,h,2);
   for(const x of [418,495])wall(x-5,265,x+5,265,y+2.95,h-2.95,2);
   for(const j of [0,1,2,3]){
    const x=419.5+28*j,z=296.6+1.25*j;
    wall(x-5,z- .22,x+5,z+.22,y+.88,.08,4.1);
    wall(x,z-1.42,x,z-1.57,y+.96,2.24,.42);
   }
   if(level==='C'){
    slab([[354,196],[467,241],[520,245],[519,252],[465,252],[432,243],[345,221]],y-.24,.24);
    slab([[406,296],[403,251],[432,243],[465,252],[465,263],[519,263],[518,301]],y-.24,.24);
    box(509,257.5,y-.24,20,11,.24);box(495,261.6,y-.24,8,3,.24);
    box(467,257.5,y-.24,4,11,.24);
   }
   return;
  }
  if(mass){slab(mass,y,top-y);return}
  for(let pts of plans[level+wing]){
   // Straight reveal along the return flight. Recess both levels behind the grip.
   if(wing==='Gallery'&&level==='A'&&pts[0][0]===838.45)
    pts=[[838.45,264],...pts.slice(2),[865,264]];
   if(wing==='Gallery'&&level==='B'&&pts[0][0]===789.04)
    pts=[...pts.slice(0,15),[865,264],[840.52,264],...pts.slice(16)];
   // Lower the two historic returns below the inset viewing balcony.
   if(level==='A'&&wing==='Gallery'&&pts[0][1]>290&&pts[0][0]<633){
    slab(pts,y,3.87);
    if(pts[0][0]>632)wall(638,292.59,638,301.39,3.87,1.72,4);
    continue;
   }
   if(level==='B'&&wing==='Gallery'){
    const x=pts[0][0];
    if(x>643&&x<645)continue; // passage at the head of the bridge
    // Retain the surveyed bevels, including the six-point fourth partition.
    if(x>670&&x<831&&pts[0][1]>293&&pts[0][1]<299&&pts.some(q=>q[1]<274)){
     mat=modern;slab(pts,y,5.42);
     const [a,b]=pts[1],z=pts[0][1];
     for(const side of [-1,1]){
      const u=a+(side<0?-.23:2.6);
      wall(u+side*.05/S+.014,b+1.4,u+side*.05/S+.01*(z-.3-b),z-.3,y+5.28,.08,.18);
     }
     mat=old;continue;
    }
   }
   const area=pts.reduce((sum,[x,z],i)=>{const [u,v]=pts[(i+1)%pts.length];return sum+x*v-z*u},0);
   // Stop the lower piers at the concrete soffit, not at finished floor.
   if(area>0)slab(pts,y,(level==='A'&&wing==='Gallery'?5.59:top)-y);
  }
 }
 layer('Courts',0,site);
 slab([[238,104],[256,99],[309,144],[468,205],[560,227],[614,254],[801,257],[953,236],[954,452],[600,519],[448,507],[401,348],[350,225],[286,204]],-1.1,1);
 slab([[288,198],[351,224],[401,348],[448,507],[478,502],[478,304],[404,291],[392,248]],-1.45,.3);
 const gallery=[[633,256],[793,260],[889,249],[890,300],[636,305]];
 const east=[[854,299],[908,297],[908,411],[857,422]];
 const reggia=[[354,196],[467,241],[520,245],[518,301],[406,296],[403,251],[345,221]];
 const west=[[485,299.53],[519,301.05],[509,440],[517,498],[486,502],[475,443]];
 layer('Foundations');
 for(const p of [gallery,east,reggia,west])slab(p,-1.3,1.3);
 wall(286,196,353,224,-.2,2,3);wall(352,222,392,319,-.2,2.5,3);
 wall(392,319,448,507,-.2,2.5,3);wall(448,507,492,505,-.2,2.4,3);
 slab([[238,104],[256,99],[309,144],[296,156],[285,181],[264,138]],-.1,1.18);
 slab([[299,148],[335,163],[322,186],[284,171]],0,3.63);
 wall(288,166,356,199,-.1,1.7,2.4);
 wall(290,155,356,190,-.1,1.6,2.5);
 for(const [wing,levels] of Object.entries({Gallery:[0,5.95,11.9],East:[0,4.9,11.7],West:[0,4.15,8.5],South:[0,4.2,8.1],Reggia:[0,4.45,9.08,13.7]})){
  for(let i=0;i<levels.length-1;i++)walls('ABC'[i],wing,levels[i],levels[i+1]);
 }
 layer('Reggia ceiling',3);
 slab(reggia,13.7,.31);
 layer('Roof structures',3);
 // RI.LE.05 in plan. Each closed volume has one plane above the attic.
 // Triangulate the outline in plan so re-entrant corners stay open.
 function pitch(base,height,...outline){
  if(baked)return;
  const ring=outline.map(([x,z])=>new T.Vector2(x,z));
  if(T.ShapeUtils.isClockWise(ring))ring.reverse();
  const n=ring.length,ids=[],v=ring.map(({x,y:z})=>[X(x),height(x,z),Z(z)]);
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(ring,[]))
   ids.push(c,b,a,n+a,n+b,n+c);
  for(let i=0;i<n;i++){const j=(i+1)%n;ids.push(i,j,i+n,j,j+n,i+n)}
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([...v,...v.map(([x,,z])=>[x,base,z])].flat(),3));
  g.setIndex(ids);g.computeVertexNormals();piece(g,0,0,0);
 }
 // Reggia. The ridge follows the long axis and stops at the returns.
 const rise=(x,z)=>z-260.5-(x-411)*.137;
 const leftR=[404,259.541],rightR=[519,275.296];
 pitch(14,(x,z)=>17.2+.067*rise(x,z),[385,211],[467,241],[520,245],rightR,leftR,[403,251],[374,237]);
 pitch(14,(x,z)=>17.2-.087*rise(x,z),leftR,rightR,[518,301],[406,296]);
 // West wing and lower infill. The middle strip has a shallow fall.
 const eave=x=>296+(x-406)*5/112+1.51;
 const westPitch=(x,z)=>8.65+.076*(x-474+.05*(z-452));
 pitch(8.5,westPitch,[481,eave(481)],[519,eave(519)],[509,421],[474,452]);
 pitch(8.5,(x,z)=>westPitch(x,z)-.012*(z-452+(x-474)*31/35),
  [474,452],[509,421],[509,441],[517,495],[485,498]);
 const valley=[538,401],hipEnd=[561,378];
 pitch(6.2,(x,z)=>6.5+.045*(401-z),[516,365],[561,375],hipEnd,valley,[513,401]);
 pitch(6.2,(x,z)=>6.5+.02*(x-538)+.025*(401-z),valley,hipEnd,[561,401]);
 pitch(6.2,(x,z)=>6.5+.012*(z-401),[513,401],valley,[538,444],[511,444]);
 pitch(6.2,(x,z)=>6.5+.02*(x-538)+.012*(z-401),valley,[561,401],[561,444],[538,444]);
 pitch(6.2,(x,z)=>7.016+.106*(z-444),[511,444],[538,444],[538,475],[516,475]);
 pitch(6.2,(x,z)=>7.016+.02*(x-538)+.106*(z-444),[538,444],[561,444],[561,475],[538,475]);
 // Two valleys at Torre 02 are the intersections of the three pitches.
 const northSlope=3.05/28,southSlope=3.3/30,eastSlope=southSlope*28/27;
 const junction=[875,282],roofCorner=[848,310],notch=[875-11*northSlope/eastSlope,271];
 pitch(11.9,(x,z)=>15.85+northSlope*(z-282),[625,254],[795,257],[857,252],
  [857,260],[864,260],notch,junction,[625,282]);
 pitch(11.9,(x,z)=>15.85-southSlope*(z-282),[625,282],junction,roofCorner,[795,311],[625,312]);
 const crest=15.85+8*eastSlope;
 pitch(11.9,(x,z)=>crest+eastSlope*(x-883),roofCorner,junction,notch,[883,271],[883,408],[848,417]);
 pitch(11.9,(x,z)=>crest-.145*(x-883),[883,271],[890,271],[890,276],[912,275],[912,407],[883,408]);
 layer('Attic',2);
 slab(gallery,11.7,.23);
 wall(618,259,792,262,11.85,1.04,6);wall(792,262,875,254,11.85,1.04,6);
 wall(907,277,908,407,11.65,1.04,4);
 wall(856,306,857,415,11.7,1.45,3);
 wall(858,416,907,408,11.7,.92,3);
 wall(633,258,633,304,11.93,.78,3);
 // C1 elevation. Preserve the pre-existing facade and recess the inserted window frames.
 // A single extruded profile per opening. All lights are through holes.
 function frame(x,w,sill,spring,rise){
  const r=w/2-.008,inner=r-.055,top=rise-.055;
  const vec=(x,y)=>new T.Vector2(x,y);
  function crown(radius,h,left,right){
   const a=Math.acos(left/radius),b=Math.acos(right/radius);
   const n=Math.ceil(48*(a-b)/Math.PI);
   return Array.from({length:n+1},(_,i)=>{
    const t=a+(b-a)*i/n;return vec(radius*Math.cos(t),spring+h*Math.sin(t));
   });
  }
  const bottom=sill||(x===845?.14:.085);
  const shape=new T.Shape([vec(-r,bottom),vec(r,bottom),...crown(r,rise-.008,-r,r).reverse()]);
  const mid=sill+(spring-sill)*.63;
  const rows=x===845?[[bottom+.035,spring-.08]]:[[bottom+.055,mid-.0225],[mid+.0225,spring-.08]];
  for(const [l,r] of [[-inner,-.029],[.029,inner]])
   for(const [a,b] of rows)shape.holes.push(new T.Path([vec(l,a),vec(l,b),vec(r,b),vec(r,a)]));
  const bars=w>8*S?[-w/4,0,w/4]:[0];
  const cuts=[-inner,...bars.flatMap(c=>[c-.019,c+.019]),inner];
  for(let i=0;i<cuts.length;i+=2){
   const l=cuts[i],r=cuts[i+1],curve=crown(inner,top,l,r);
   if(i>0)curve.unshift(vec(l,spring));
   if(i+2<cuts.length)curve.push(vec(r,spring));
   shape.holes.push(new T.Path(curve));
  }
  const mesh=piece(extrusion(shape,.072),X(x),0,Z(300.85)-.036);
  mesh.name='Arched frame '+x;
 }
 function facade(y,h,openings){
  let last=635;
  for(const [cx,count,width,sill,spring,rise,spacing] of openings){
   for(let i=0;i<count;i++){
    const x=cx+(i-(count-1)/2)*spacing,l=x-width/2,r=x+width/2;
    if(l>last)wall(last,303,l,303,y,h,3.3);
    if(sill)wall(l,303,r,303,y,sill,3.3);
    arch(x,303,y+spring,width*S,h-spring,3.3*S,0,rise);
    if(y===0&&x!==809){
     mat=modern;
     frame(x,width*S,sill,spring,rise);
     mat=old;
    }
    last=r;
   }
  }
  wall(last,303,858,303,y,h,3.3);
 }
 layer('Galleria facade A');facade(0,5.95,[[655,1,13.4,0,3.12,1.74,0],[693,2,4,1.8,4.24,.83,5],[732,3,9.25,0,3.22,1.39,10.25],[770,2,4,1.8,4.24,.83,5],[809,1,13,0,3.1,1.75,0],[845,1,11.4,0,2.9,1.6,0]]);
 layer('Galleria facade B',1);
 // Read the upper elevation as bays without tracery, balconies or mullions.
 facade(5.95,6.65,[655,693,732,770,809,842].map(x=>[x,1,x===732?24:13,1.6,4.15,.85,0]));
 layer('Gallery springing');
 for(const x of [636,675,713,752,790,829]){
  const pad=x===636?3.99:2.54;
  arch(x===636?638:x,284.5,2.55,pad,3.04,x===636?1.06:2.06,Math.PI/2,pad/2);
  for(const side of [-1,1])box(x===636?638:x,284.5+side*(pad/S/2+.27),2.44,x===636?3.9:7.7,.7,.11);
 }
 layer('Curtain walls');
 for(const [x,z,u,v,top,n,w] of [[632,480,778,453,10.5,15,9],[796,447,891,429,10.5,10,9],[587,442,608,496,13.6,6,8],[581,390,585,443,13.6,5,8],[603,248,600,258,13.6,1,7],[563,294,554,383,4.5,0,2.4]]){
  wall(x,z,u,v,-.2,top+.2,w);
 }
 // Openings at the raised walk and Porta del Morbio.
 wall(600,258,598,266,0,5.69,7);wall(600,258,598,266,8.6,5,7);
 // Align both jambs with the tangent at the spring of the vault.
 const portalAngle=1.36;
 const jamb=t=>[594+t*Math.cos(portalAngle)/S,285-t*Math.sin(portalAngle)/S];
 for(const sign of [-1,1])wall(...jamb(sign*1.79),...jamb(sign*3.45),-.2,13.8,2.15/S);
 wall(...jamb(-3.4),581,390,-.2,13.8,8);
 wall(598,266,...jamb(3.4),-.2,13.8,7);
 arch(594,285,4.05,3.58,9.55,2.15,portalAngle,1.58);

 wall(808,438,883,424,0,4.9,3.5);wall(813,434,882,421,4.9,.34,13);
 wall(519,478,521,506,0,8.6,4);wall(569,474,572,503,0,8.6,4);
 wall(518,504,572,502,6.7,2.2,4);
 // Plain volumes retain each tower footprint. Keep the principal through-gate.
 function tower(name,x,z,w,d,a,top,kind){
  layer(name);
  const h=top+(kind==='keep'?2.15:1.85);
  if(kind==='keep'){
   box(x,z,12.9,w,d,h-12.9,-a);
   box(x,z,-.5,w,d,4.95,-a);
   // Keep the west and east thresholds open for the two stacked walks.
   const pt=(u,v)=>[x+u*Math.cos(a)-v*Math.sin(a),z+u*Math.sin(a)+v*Math.cos(a)];
   for(const [u,v,r,t] of [[-20,-21,20,-21],[-20,-21,-20,-8],[-20,10,-20,21],[-20,21,-4,21],[10,21,20,21],[20,21,20,7],[20,-6,20,-21]])
    wall(...pt(u,v),...pt(r,t),4.45,8.45,3);
   // Close exposed lintels but keep the two bridge portals clear.
   wall(...pt(-4,21),...pt(10,21),7.58,5.32,3);
   wall(...pt(-20,-8),...pt(-20,10),7.58,1.23,3);
   wall(...pt(-20,-8),...pt(-20,10),12.05,.85,3);
   box(558,254,8.81,26,12,.27);
   box(556,245,8.81,14,7,.27);
   return;
  }
  if(kind==='gate'){
   const half=(w-11.5)/2;
   for(const sign of [-1,1]){
    const delta=sign*(w-half)/2;
    box(x+delta*Math.cos(a),z+delta*Math.sin(a),-.5,half,d,h+.5,-a);
   }
   arch(x,z,3.1,11.5*S,h-3.1,d*S,-a);
  }else box(x,z,-.5,w,d,h+.5,-a);
  if(kind!=='keep'&&kind!=='open'){
   layer(name+' cap',3);
   hip(x,z,w+4,d+4,h,Math.min(w,d)*.069,a);
  }
 }
 tower('Mastio',564,254,42,45,.258,38.8,'keep');
 tower('Torre 02',905,257,31,36,-.04,20,'cap');
 tower('Torre 03',900,427,32,35,-.193,19.5,'cap');
 tower('Torre 04',788,450,32,33,-.19,19.5,'gate');
 tower('Torre 05',620,498,34,34,-.277,24,'clock');
 tower('Torre 06',540,490,26,30,-.052,11.7,'cap');
 tower('Torre 07',365,217,32,30,.39,14.9,'open');
 // Scaligero bridge outside the survey limits: contextual approximation.
 layer('Ponte Scaligero');
 const bridge=(s,t=0)=>[593+(.292*s+.9564*t)/S,242+(-.9564*s+.292*t)/S];
 const bearing=Math.atan2(.9564,.292);
 for(const [s,e,rise] of [[0,48.7,8.4],[55,84,6],[90,114,5]]){
  const [x,z]=bridge((s+e)/2);
  arch(x,z,-5.6,e-s,9.8,6,bearing,rise);
 }
 for(const [s,w] of [[-1,2],[51.85,6.3],[87,6],[117,6]]){
  box(...bridge(s),-7.5,w/S,6/S,11.7,bearing);
 }
 for(const j of [-1,1]){
  const ab=[...bridge(-3,2.73*j),...bridge(120,2.73*j)];
  wall(...ab,4.2,1.1,2);
 }
 wall(...bridge(-3),...bridge(-10),3.82,.38,6/S);
 // Scarpa layers. Grey is retained/context fabric, black the selected insertions.
 layer('Galleria upper ceiling',2,modern);
 for(const x of [637,675,713,752,790,829])wall(x,269,x,301,11.42,.24,1.1);
 layer('Gallery slabs',1,modern);
 // One slab with a trimmed L-shaped stair opening, continuous to the outer wall.
 slab([[636,267],[791,269],[841,263.5],[841,270.55],[857.05,270.55],
       [857.05,295.45],[865,295.45],[865,301.35],[636,301.35]],5.59,.36);
 // Paired flanges and the narrow web run across each gallery bay.
 for(const x of [655,694,732,771,809]){
  wall(x,268,x,301,5.28,.315,1.15);
  wall(x-19,284,x+19,284,5.28,.24,.22);
  wall(x-19,284,x+19,284,5.52,.07,1.15);
  wall(x,268,x,301,5.21,.07,1.42);
  for(const z of [269,300])box(x,z,5.07,1.52,1.8,.14);
  wall(x-19,284,x+19,284,5.22,.06,1.12);
 }
 layer('Gallery thresholds',1,modern);
 const borders=[];
 for(const x of [655,694,732,771,809]){
  const ring=[[x-17.75,275],[x+17.75,275],[x+17.75,297],[x-17.75,297]];
  ring.forEach(([u,v],i)=>{
   const [a,b]=ring[(i+1)%4];
   borders.push(X(u),5.951,Z(v),X(a),5.951,Z(b));
  });
 }
 drawing('Stone border',borders).userData.joints=true;
 // Screen around the upper doorway, facing the rider.
 for(const [a,b] of [[269,279],[285,300]])wall(638,a,638,b,5.95,5.35,.58);
 wall(638,279,638,285,8.64,2.66,.58);
 for(const z of [279.18,284.82])box(637.5,z,5.95,.52,.24,2.69);
 wall(637.5,279,637.5,285,8.5,.14,.52);
 layer('Paving and water',0,modern);
 // Separate paving fields, inset edge strips and recessed joints.
 for(let j=0;j<5;j++){
  const x=655+j*38.5;
  box(x,284,0,38.5,32,.052);
  for(const sign of [-1,1]){
   box(x+sign*18.86,284,.052,.64,32,.033);
   box(x,284+sign*15.67,.052,36.99,.58,.033);
  }
  for(let k=0;k<4;k++)for(let r=0;r<3;r++)
   box(x+(k-1.5)*9.245,284+(r-1)*10.19,.052,9.18,10.13,.033);
 }
 // A single outline follows the two changes of width at the court turns.
 // The ramp ends on the first edge of the flat promenade.
 layer('Entry walk',0,modern);
 const outer=[[782.07,434.65],[775.44,404.80],[822.54,393.02],[823.55,305.5],
              [849,305.5],[849,314.5],[832.45,314.5],[831.46,396.98],[782.56,409.20],[787.93,433.35]];
 slab(outer,-.1,.24);
 const ramp=[[783.07,439.65,-.1],[788.93,438.35,-.1],[787.93,433.35,.14],[782.07,434.65,.14]];
 panel(...ramp);
 layer('Pool details',0,modern);
 box(841.6,358,.02,16.2,57,.28);box(814.7,376,.02,14,19,.27);
 mat=site;
 box(841.6,358,.303,15.1,55.9,.02);box(814.7,376,.294,12.9,17.9,.02);
 mat=modern;
 for(const [x,z,r] of [[848,349,1.53],[815,378,.68]]){
  piece(new T.CylinderGeometry(r,r,.42,32),X(x),.51,Z(z));
  piece(new T.CylinderGeometry(r*.75,r*.75,.14,32),X(x),.77,Z(z));
 }
 slab([[752,321.3],[816.3,320.3],[816.3,308],[817.7,308],[817.7,321.7],[752,322.7]],.01,.42);
 wall(644,341,634,389,.02,.1,4);
 // Clip both lateral paths to the sloping edge of the entry slab.
 function branch(x,z,u,v,width,a,b,y,h){
  const slope=(v-z)/(u-x),edge=(b[1]-a[1])/(b[0]-a[0]);
  const cut=offset=>{
   const cx=(z+offset-slope*x-a[1]+edge*a[0])/(edge-slope);
   return [cx,z+offset+slope*(cx-x)];
  };
  slab([[x,z-width/2],cut(-width/2),cut(width/2),[x,z+width/2]],y,h);
 }
 branch(651,402,808,398,4,outer[1],outer[2],.015,.105);
 branch(637,391,823,388,3.3,outer[2],outer[3],.01,.105);
 // Sacello projects from the court elevation below the eastern triple window.
 layer('Sacello',0,modern);
 // One continuous U-shaped skin. Draw each mortar joint once.
 const left=802.35,right=814.65,front=316.75,back=304.65;
 // Open connection through the masonry reveal, with a recessed threshold.
 box(808.5,310.7,.02,12,12.1,.21);
 box(809,302.325,0,13,4.65,.085);
 box(808.5,303.85,.085,10,1.6,.145);
 // Follow the reveal exactly, including the sampled ellipse of the historic arch.
 const lining=[[-6.5*S,.085],[-5.5*S,.085],[-5.5*S,3.63],[4.5*S,3.63],[4.5*S,.085],[6.5*S,.085]];
 for(let i=0;i<=32;i++)lining.push([6.5*S*Math.cos(i*Math.PI/32),3.1+1.75*Math.sin(i*Math.PI/32)]);
 profile(lining,3.3*S,X(809),0,Z(303));

 slab([[left,back],[left,front],[right,front],[right,back],
       [813.5,back],[813.5,315.45],[803.5,315.45],[803.5,back]],.23,3.645);
 const cap=new T.Shape([[802.35,304.65],[814.65,304.65],[814.65,316.75],[802.35,316.75]].map(([x,z])=>new T.Vector2(X(x),-Z(z))));
 cap.holes.push(new T.Path([[806,308],[811,308],[811,314],[806,314]].map(([x,z])=>new T.Vector2(X(x),-Z(z)))));
 piece(extrusion(cap,.335),0,3.875,0).rotation.x=-Math.PI/2;
 // Supports and suspended case in the top-lit bay.
 box(811.8,311,.23,.45,.45,.87);
 box(811.8,311,1.1,2.45,2.25,.065);
 box(805,310,.23,.38,.38,.86);
 box(805,310,1.09,2,1.7,.065);
 const silver=stroke(0xd9d9d9),caseLines=[];
 for(const x of [807,810]){
  caseLines.push(X(x),1.26,Z(314.5),X(x),3.875,Z(314.5));
 }
 for(const h of [1.26,2.62])caseLines.push(X(807),h,Z(314.5),X(810),h,Z(314.5));
 drawing('Suspended case',caseLines,silver);
 const objects=[];
 for(let j=0;j<36;j++){
  for(const k of [j,j+1]){
   const a=k*Math.PI/18;
   objects.push(X(808.5)+.32*Math.cos(a),1.95+.32*Math.sin(a),Z(314.45));
   }
 }
 for(const [cx,cz,levels] of [[811.8,311,[[1.165,.21],[1.44,.21],[1.46,.24],[1.56,.14]]],[805,310,[[1.155,.09],[1.29,.23],[1.31,.23]]]]){
  const pt=(j,k)=>{const [h,r]=levels[j];return [X(cx)+r*Math.cos(k*Math.PI/8),h,Z(cz)+r*Math.sin(k*Math.PI/8)]};
  levels.forEach((_,j)=>{for(let k=0;k<16;k++){objects.push(...pt(j,k),...pt(j,k+1));if(j&&k%4===0)objects.push(...pt(j-1,k),...pt(j,k))}});
 }
 drawing('Plate, reliquary and basin',objects,silver);
 const joints=[];
 function joint(x,y,z,u,h,v){joints.push(X(x),y,Z(z),X(u),h,Z(v))}
 for(let row=0;row<9;row++){
  const y=.23+row*.405,top=.23+(row+1)*.405;
  if(row)joint(left,y,front,right,y,front);
  for(let k=row%2?.5:1;k<4;k++){
   const x=left+k*(right-left)/4;
   joint(x,y,front,x,top,front);
  }
  for(const x of [left,right]){
   if(row)joint(x,y,back,x,y,front);
   for(let k=1;k<4;k++){
    const z=back+k*(front-back)/4;
    joint(x,y,z,x,top,z);
   }
  }
 }
 const jointGeometry=new T.BufferGeometry();
 jointGeometry.setAttribute('position',new T.Float32BufferAttribute(joints,3));
 const lines=new T.LineSegments(jointGeometry,modern[1]);
 lines.userData.joints=true;group.add(lines);
 // Gate, cantilever and viewing balcony at the break between wings.
 layer('Cangrande court',0,modern);
 slab([[573,284],[612,281],[636,281],[636,288],[608,289],[572,290]],-.19,.28);
 wall(614,286,614,300,.02,1.05,.62);
 for(let i=0;i<9;i++)box(631,281.2+i*.48,.09,.17,.15,2.22);
 for(let j=0;j<10;j++)wall(631,281,631,285,.16+j*.222,.055,.16);
 box(626,296,0,3,3.1,4.88,-.54);
 box(623.1,294.2,4.43,9,3.4,.52,-.54);
 box(622,293.6,4.95,10,5,.2,-.54);
 box(622,293.6,5.15,8.6,3.55,.12,-.54);
 layer('Cangrande figure',0,old);
 // Wire study C. Dimensions in metres, 3/8 inch outside diameter.
 const wires=[],wireInk=stroke(0x494949),wireSurface=solid(0x383838);
 function wire(name,paths){
  const points=[];
  for(const path of paths)for(let i=1;i<path.length;i++)points.push(...path[i-1],...path[i]);
  const proxy=drawing(name,points,wireInk);
  const radius=.0254*3/16;
  // Build a single indexed tube mesh only when its section is visible.
  function tube(){
   const xyz=[],idx=[],n=8;
   for(const path of paths){
    const pts=path.map(p=>V(...p)),axis=V(),normal=V(),bin=V();
    for(let i=0;i<pts.length;i++){
     const p=pts[i],j=xyz.length/3;
     axis.subVectors(pts[i+1]||p,pts[i-1]||p).normalize();
     if(!i||Math.abs(normal.dot(axis))>.99){
      normal.set(0,1,0);if(Math.abs(axis.y)>.9)normal.set(1,0,0);
     }
     bin.crossVectors(axis,normal).normalize();normal.crossVectors(bin,axis);
     for(let k=0;k<n;k++){
      const t=2*Math.PI*k/n,u=j+k,v=j+(k+1)%n;
      xyz.push(...p.clone().addScaledVector(normal,radius*Math.cos(t)).addScaledVector(bin,radius*Math.sin(t)).toArray());
      if(i)idx.push(u-n,v-n,v,v,u,u-n);
     }
    }
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(idx);
   return new T.Mesh(g,wireSurface);
  }
  wires.push({proxy,tube,radius});
 }
 const fig=new T.Group();group.add(fig);group=fig;fig.position.copy(P(622,5.27,293.6));fig.rotation.y=2.602;
 const horse=[];
 function w(z,...points){
  const p=points.map(([x,y,d=z])=>V((x-240)*.007,(372-y)*.007+.005,d*.007));
  horse.push(new T.CatmullRomCurve3(p,false,'catmullrom',.435).getPoints((p.length-1)*4).map(a=>a.toArray()));
 }
 // Horse, poll to muzzle and chest
 w(0,[206,221],[173,179],[143,165],[119,168],[102,148,-9],[104,175],[77,203],[52,230],[55,243],[69,248],[83,233],[109,224],[126,206],[137,236],[148,266],[144,292,13],[132,322,17],[107,346,19],[94,372,19],[115,372,19],[122,354,18],[153,327,16],[176,289,12]);
 w(0,[106,171],[120,145,9],[119,173,11]);
 // Spine, rump, hock and lower edge
 w(0,[267,221],[313,214],[353,211],[386,224],[397,259],[383,297,13],[392,332,16],[385,360,18],[383,372,18],[357,372,18],[368,358,18],[372,333,18],[351,312,15],[336,278,14],[306,288],[267,296],[217,294],[174,282,13]);
 w(-18,[158,270],[169,306],[180,341],[177,361],[166,372],[189,372],[193,350],[189,324],[194,289]);
 w(-18,[349,277],[331,310],[318,336],[307,355],[292,372],[315,372],[334,344],[356,320],[371,283]);
 w(0,[377,219],[405,230],[418,268],[416,314],[425,337],[403,315],[405,270],[395,249]);
 // Seated rider and a forward bent arm
 w(0,[210,212],[219,175],[214,136],[220,111],[232,99],[222,85],[219,60],[230,45],[252,44],[265,57],[264,79],[255,99],[272,113],[282,145],[294,183],[312,211],[264,225,20],[239,248,27],[230,283,36],[204,287,38],[219,273,38],[214,237,36],[246,212,24]);
 w(16,[236,121],[216,161],[179,176],[173,185],[187,191],[227,177],[255,147]);
 w(12,[184,182],[144,205],[90,231],[62,239]);

 // Folded loops around the cheek, bit and reins
 w(13,[105,178],[117,196],[102,224],[73,237],[65,223],[61,233],[72,239],[106,254,20],[152,232,24],[181,186,17]);
 w(11,[81,204],[95,194],[102,198],[96,205],[89,201],[98,197],[115,187],[132,191],[143,211],[138,239]);
 w(7,[220,67],[232,62],[249,67],[256,61],[244,60],[237,75],[227,78],[235,81],[232,87],[246,88],[239,91],[233,88],[234,102],[253,103],[264,88]);
 w(0,[220,62],[213,55],[226,40],[251,38],[269,49],[270,66],[260,93],[279,112],[303,143],[326,161],[298,159],[278,143]);
 w(25,[255,147],[271,175],[265,202],[228,220],[206,243],[207,263],[230,288],[239,290],[211,296],[200,288],[214,278]);
 w(20,[126,206],[161,189],[185,194],[209,213],[235,207]);
 w(32,[140,240],[145,300],[180,315],[219,304],[265,319],[312,305],[363,315],[386,298],[393,249]);
 w(33,[313,214],[341,241],[346,264],[333,291],[311,281],[310,253],[335,245],[350,263],[328,287],[319,267],[332,255]);
 w(17,[394,239],[411,242],[427,276],[424,308],[439,328],[421,319],[413,297]);

 // Cross contours turn around the figure in depth
 for(const s of [-1,1]){
  w(0,[111,181],[145,173,14*s],[175,197,24*s],[168,255,35*s],[184,293,36*s],[223,272,40*s],[258,299,42*s],[308,284,41*s],[352,303,34*s],[383,267,24*s],[372,221]);
  w(0,[235,102],[249,119,20*s],[259,160,25*s],[244,184,24*s],[216,200,21*s],[202,223,27*s],[199,253,37*s],[213,278,40*s]);
  w(0,[115,170],[97,189,15*s],[80,218,14*s],[61,241],[63,226,11*s],[109,208,16*s],[123,189]);
 }
 for(const [x,y,a,b] of [[154,225,44,26],[290,257,41,39],[365,260,47,36],[246,72,30,20],[241,148,41,24]]){
  w(0,...Array.from({length:17},(_,i)=>{let t=i*Math.PI/8;return [x+9*Math.sin(t*2),y-a*Math.cos(t),b*Math.sin(t)]}))
 }
 wire('Cangrande · Spatial loops',horse);
 layer('Passerella',1,modern);
 // Miter the bends so adjacent deck surfaces do not overlap.
 function guard(x,z,u,v,y){
  // A single punched profile avoids overlapping post heads and midrails.
  const run=Math.hypot(u-x,v-z)*S,n=Math.ceil(run/(3.8*S)),post=Math.min(.046,run/5);
  wall(x,z,u,v,y-.48,.25,.23);
  const v2=(x,h)=>new T.Vector2(x,h);
  const holes=[];
  for(let j=0;j<n;j++){
   const a=j*(run-post)/n+post,b=(j+1)*(run-post)/n;
   holes.push(new T.Path([v2(a,.535),v2(b,.535),v2(b,.95),v2(a,.95)]));
  }
  // Slots open at the bottom so there is no spurious sill across the deck.
  const outline=[v2(0,1.015),v2(run,1.015),v2(run,0)];
  for(let j=n-1;j>=0;j--){
   const a=j*(run-post)/n+post,b=(j+1)*(run-post)/n;
   outline.push(v2(b,0),v2(b,.47),v2(a,.47),v2(a,0));
  }
  outline.push(v2(0,0));
  const rail=new T.Shape(outline);rail.holes=holes;
  const m=piece(extrusion(rail,.048).translate(0,0,-.024),X(x),y,Z(z),-Math.atan2(v-z,u-x));
  m.name='Deck guard';
 }
 const inside=[[600,257.2],[614.55,261.35],[632.24,279],[636,279]];
 const outside=[[636,285],[629.76,285],[611.45,266.65],[600,263.2]];
 slab([...inside,...outside],5.72,.23);
 for(let i=1;i<4;i++)guard(...inside[i-1],...inside[i],5.95);
 guard(630.85,285,...outside[1],5.95);
 for(let i=2;i<4;i++)guard(...outside[i-1],...outside[i],5.95);
 guard(635.15,285,636,285,5.95);
 for(const z of [294.6,299.4])wall(629,z,636,z,3.87,.23,.65);
 box(632.2,297,4.1,6.4,6,.25);
 guard(629,299.8,635.25,299.8,4.35);
 guard(629,294.2,630.85,294.2,4.35);
 guard(629,294.2,629,299.8,4.35);
 guard(635.25,299.8,635.25,294,4.35);
 stairs(633,294,633,285,4.35,5.95,4.3,9);
 stairEdge(633,294,633,285,4.35,5.95,4.3,9);
 layer('Lower link',1,modern);
 // Intersect the deck ends with the rotated Mastio footprint.
 const sn=Math.sin(.258),cs=Math.cos(.258);
 const westFace=z=>564+(-21-(z-254)*sn)/cs;
 const southFace=x=>254+(22.5+(x-564)*sn)/cs;
 const edge=z=>[westFace(z),z];
 slab([[520-4/28,249],edge(250.1),edge(259.1),[520-13/28,258]],4.22,.23);
 guard(520-4.2/28,249.2,...edge(250.3),4.45);
 guard(520-12.8/28,257.8,...edge(258.9),4.45);
 const corner=[564+21*cs-22.5*sn,254+21*sn+22.5*cs];
 const eastFace=z=>564+(21-(z-254)*sn)/cs;
 slab([[554,southFace(554)],corner,[eastFace(282),282],[580,282],[580,288],[554,288]],4.2,.25);
 guard(554,287.8,580,287.8,4.45);
 guard(554,southFace(554),554,287.8,4.45);
 for(const x of [555,579])wall(x,283,x,287,0,4.2,1.2);
 slab([[578.8,242.5],[586.8,242.5],[586.8,256.5],[600,256.5],[600,263.5],[575.5,263.5],[575.5,256.5],[578.8,256.5]],5.7,.25);
 layer('Covered link',2,modern);
 wall(519,253.5,547,255,9.08-.22,.22,9);
 for(const side of [-1,1]){
  const z=253.5+side*3.65;
  wall(519,z,547,z+1.5,8.62,.24,.7);
  wall(519,z,547,z+1.5,11.78,.12,.52);
 }
 for(let j=0;j<14;j++)box(520+2*j,253.55+j*.107,9.08,1.94,7.1,.025,-.0535);
 for(const z of [249,257]){
  wall(519,z+.5,547,z+2,9.08,1.25,.9);wall(519,z+.5,547,z+2,11.28,.53,.9);
  for(let i=0;i<=4;i++){
   box(519+7*i,z+.5+.375*i,10.33,.54,.88,.95);
   if(i<4)box(522.5+7*i,z+.688+.375*i,10.33,.11,.24,.95);
  }
  for(const h of [10.33,11.22])wall(519,z+.5,547,z+2,h,.06,1.1);
 }
 wall(519,253.5,547,255,11.81,.17,10.1);
 layer('Cangrande canopy',3,modern);
 panel([613,254,12.8],[625,254,12.8],[625,282,15.85],[613,282,15.85]);
 panel([613,282,15.85],[625,282,15.85],[625,312,12.55],[613,307,13.1]);
 for(let x=613.5;x<625;x+=2.75){
  const end=307+(x-613)*5/12;
  incline(x,282,x,end,15.4,12.65-(x-613)*.55/12,.55,.26);
  incline(x,254,x,282,12.35,15.4,.55,.26);
 }
 wall(613,282,636,282,15.22,.37,1.2);
 for(const x of [614,624,634])box(x,306+(x-606)/33,12.87,.7,.7,.26);
 wall(606,306,639,307,12.51,.36,.93);
 layer('Entrance reveals');
 slab([[836.38,265.69],[836.38,263],[839.2,263],[839.2,264],[837.2,264],[837.2,265.69]],0,5.59);
 wall(836.38,266.1,838.65,266.1,2.85,2.74,.8);
 wall(857.25,270.55,857.25,295.45,5.59,.36,.4);
 // Return at the stair well. Keep its bottom aligned with the raking soffit.
 profile([[0,3.02],[19*S,5.95],[19*S,6.8],[0,3.87]],.10,X(860),0,Z(270.75),Math.PI);
 layer('Vertical circulation',0,modern);
 stairs(607,285,580,285,.09,4.45,6,25);
 stairs(868,408,866,397,0,2.38,5.2,14);stairs(862,397,862,408,2.38,4.9,5,15);
 box(864,396,2.15,11,4,.23);
 // M.A01 / M.B01: return behind the masonry spine and turn at the north wall.
 stairs(862.55,290,862.55,270.5,.085,3.02,4.12,17,true);
 box(862.55,267.5,2.8,5.1,6,.22);
 stairs(860,267.5,841,267.5,3.02,5.95,5.9,17,true);
 slab([[828.25,266.5],[857,266.5],[857,269.8],[864.8,269.8],[864.8,300.5],[828.25,300.5]],0,.085);
 box(845,303,0,12,5,.085);
 // Stair flights have open undersides, leaving room to cross below.
 function flight(x,z,u,v,y,t,n){
  for(let j=0;j<n;j++){
   const k=(j+.5)/n;
   box(x+(u-x)*k,z+(v-z)*k,y+(t-y)*(j+1)/n-.19,Math.hypot(x-u,z-v)/n+.008,5.3,.19,-Math.atan2(v-z,u-x));
  }
 }
 layer('Tower stair',1,modern);
 flight(579,245,563,245,5.95,9.08,18);
 layer('Reggia stair',1,modern);
 flight(471,257,499,257,4.45,9.08,27);
 // Continuous rounded grip. Sections are swept through mitred turns.
 function grip(points,r=.024){
  const pos=[],idx=[],n=10;
  let lastSide;
  points.forEach((p,i)=>{
   const tangent=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(0,i-1)]).normalize();
   let side=lastSide?lastSide.clone():V(0,1,0);
   side.addScaledVector(tangent,-side.dot(tangent)).normalize();
   const other=V().crossVectors(tangent,side);lastSide=side;
   for(let k=0;k<n;k++){
    const a=k*2*Math.PI/n,j=i*n+k,b=i*n+(k+1)%n;
    pos.push(...p.clone().addScaledVector(side,r*Math.cos(a)).addScaledVector(other,r*Math.sin(a)).toArray());
    if(i)idx.push(j-n,b-n,b,b,j,j-n);
   }
  });
  const end=(points.length-1)*n;
  for(let k=1;k<n-1;k++)idx.push(0,k+1,k,end,end+k,end+k+1);
  const geometry=new T.BufferGeometry();geometry.setIndex(idx);
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const m=piece(geometry,0,0,0);m.name='Continuous grip';
  m.children[0].geometry=new T.EdgesGeometry(geometry,48);
 }
 // Open strings, balusters and returned handrails at changes of level.
 function stairEdge(x,z,u,v,y,t,w,n){
  const l=Math.hypot(u-x,v-z);
  for(const side of [-1,1]){
   const dx=side*(z-v)/l*(w/2-.18),dz=side*(u-x)/l*(w/2-.18);
   const run=l*S,rise=t-y,underside=q=>.94+rise*q/run;
   const pts=[[0,.99],[run,rise+.99],[run,rise+.94]];
   // Extrude the complete rake and all uprights together. Each foot ends
   // exactly on its tread, and each shoulder follows the sloping underside.
   const posts=[];
   for(let j=0;j<n;j+=3)posts.push(j);
   if(posts.at(-1)!==n-1)posts.push(n-1);
   for(const j of posts.reverse()){
    const q=run*(j+.5)/n,a=q-.019,b=q+.019,h=rise*(j+1)/n;
    pts.push([b,underside(b)],[b,h],[a,h],[a,underside(a)]);
   }
   pts.push([0,.94]);
   const rail=profile(pts,.038,X(x+dx),y,Z(z+dz),-Math.atan2(v-z,u-x));
   rail.name='Stair guard';
   const offset=.028*Math.hypot(1,rise/run);
   grip([P(x+dx,y+.99+offset,z+dz),P(u+dx,t+.99+offset,v+dz)],.028);
   if(n===18||n===27)incline(x+dx,z+dz,u+dx,v+dz,y-.235,t-.235,.29,.12);
  }
 }
 stairEdge(471,257,499,257,4.45,9.08,5.3,27);
 layer('Mastio rails',1,modern);
 stairEdge(579,245,563,245,5.95,9.08,5.3,18);
 layer('Stair rails',0,modern);
 stairEdge(607,285,580,285,.09,4.45,6,25);
 layer('Exit handrails',0,modern);
 // Wall-mounted handrails, horizontal returns and the upper well guard.
 const inner=[[860.78,290,1.005],[860.78,270.5,3.94],[860,270.05,3.94],[841,270.05,6.87],[839.5,270.05,6.87]];
 const outerRail=[[864.36,290,1.005],[864.36,270.5,3.94],[864.36,264.98,3.94],[860,264.98,3.94],[841,264.98,6.87]];
 for(const path of [inner,outerRail])grip(path.map(([x,z,h])=>P(x,h,z)));
 function brackets([x,z,y],[u,v,t],dx,dz){
  for(let j=0;j<5;j++){
   const k=(j+.5)/5,a=x+(u-x)*k,b=z+(v-z)*k,h=y+k*(t-y);
   wall(a,b,a+dx,b+dz,h-.108,.021,.08);
   box(a,b,h-.087,.08,.08,.066);
   box(a+dx,b+dz,h-.145,dx?.09:.32,dz?.09:.32,.094);
  }
 }
 brackets(inner[0],inner[1],-.63,0);brackets(outerRail[0],outerRail[1],.49,0);
 brackets(inner[2],inner[3],0,.52);brackets(outerRail[3],outerRail[4],0,-.935);
 guard(840,271.82,857,271.82,5.95);
 layer('West range infill');
 slab([[516,374],[560,381],[560,475],[516,475],[511,440]],0,6.2);
 layer('South range');
 slab([[797,431],[878,415],[881,430],[800,445]],0,4.9);
 layer('South roof',1);panel([797,432,4.9],[878,416,4.9],[881,427,6.5],[800,443,6.5]);
 // Interpretive exhibits. Scale and placement describe the viewing distance.
 const exhibits=[solid(0xd2d2d2),stroke(0x737373)];
 layer('Sculpture studies',0,modern);

 // Contours in local metres. The group, rather than each line, carries the pose.
 function exhibit(name,x,z,angle,w,d,h,draw){
  const parent=group,base=new T.Group();base.name=name;parent.add(base);group=base;
  base.position.copy(P(x,.085,z));base.rotation.y=angle;mat=modern;
  piece(cube,0,.04,0).scale.set(w,.08,d);
  for(const dx of w>1?[-w*.34,w*.34]:[0])piece(cube,dx,h/2+.01,0).scale.set(.08,h-.14,.08);
  piece(cube,0,h-.03,0).scale.set(w,.06,d);
  const pos=[];
  function line(...pts){pos.push(pts.map(([a,b,c=0])=>[a,b+h+.005,c]))}
  function sweep(...pts){
   const c=new T.CatmullRomCurve3(pts.map(p=>V(...p)));
   line(...c.getPoints(pts.length*3).map(p=>p.toArray()));
  }
  function ring(cx,cy,cz,rx,ry,rz,n=20){
   line(...Array.from({length:n+1},(_,i)=>{const a=i*2*Math.PI/n;return [cx+rx*Math.cos(a),cy+ry*(rx?Math.sin(a):Math.cos(a)),cz+rz*Math.sin(a)]}));
  }
  function head(x,y,z,r){
   const f=(a,b,c)=>[x+a*r,y+b*r,z+c*r];
   for(const side of [-1,1]){
    const q=(a,b,c)=>f(a*side,b,c);
    sweep(q(0,1.28,0),q(.75,1,.08),q(.97,.33,0),q(.86,-.49,.33),q(.57,-1,.55),q(0,-1.19,.64));
    sweep(q(.12,.08,.91),q(.39,.17,.9),q(.73,.09,.66));
    sweep(q(.15,-.04,.92),q(.4,-.1,.91),q(.64,-.02,.77));
    sweep(q(0,-.62,.96),q(.14,-.59,.94),q(.35,-.63,.84));
    sweep(q(.94,.38,0),q(.84,.68,-.49),q(.53,.43,-.87),q(0,.35,-.97));
   }
   line(f(0,1.28,0),f(0,.56,.87),f(0,.04,.94),f(0,-.32,1.18),f(0,-.39,.95),f(0,-.86,.91),f(0,-1.19,.64));
  }
  function saint(x,y,k,lean=0,veil=false){
   const q=(a,b,c=0)=>[x+k*(a+lean*b),y+k*b,k*c];
   head(...q(0,1.552,.014),k*.114);
   for(const s of [-1,1]){
    sweep(q(0,1.43),q(s*.245,1.34),q(s*.19,1.03,.08),q(s*.135,.73,.066),q(s*.23,.012),q(0,0,.16),q(-s*.194,.08,.03),q(-s*.13,.62,-.139),q(-s*.19,1.14,-.115),q(0,1.43));
    sweep(q(s*.21,1.32),q(s*.275,1.15,.119),q(s*.21,1.025,.206),q(s*.06,1.08,.237),q(s*.04,1.126,.234),q(s*.17,1.138,.185),q(s*.2,1.265,.128));
    if(veil)sweep(q(0,1.745,.012),q(s*.154,1.644,.062),q(s*.175,1.49,.073),q(s*.255,1.325,.099),q(s*.154,1.19,.163));
   }
   for(const [y,w,d] of [[.14,.211,.164],[.87,.157,.151],[1.29,.241,.15]])ring(...q(0,y),w*k,0,d*k);
   sweep(q(-.21,1.28,.11),q(.137,1,.19),q(-.08,.72,.165),q(.08,.21,.155),q(0,0,.16));
  }
  draw(line,ring,head,saint,sweep);wire(name,pos);group=parent;
 }
 exhibit('Sergius and Bacchus · sarcophagus',814,291,.04,1.93,.83,.29,(line,ring)=>{
  for(const y of [0,.53,.6])line([-.93,y,-.38],[.93,y,-.38],[.93,y,.38],[-.93,y,.38],[-.93,y,-.38]);
  for(const x of [-.93,.93]){
   for(const z of [-.38,.38])line([x,0,z],[x,.6,z],[x,.81,0]);
  }
  line([-.93,.81,0],[.93,.81,0]);
  for(const x of [-.6,0,.6]){
   for(const r of [.23,.205])ring(x,.28,-.385,r,r*.85,0);
   for(let j=0;j<8;j++){
    const a=j*Math.PI/4;
    line([x,.28,-.395],[x+.112*Math.cos(a-.31),.28+.097*Math.sin(a-.31),-.39],[x+.189*Math.cos(a),.28+.16*Math.sin(a),-.385],[x+.112*Math.cos(a+.31),.28+.097*Math.sin(a+.31),-.39],[x,.28,-.395]);
   }
  }
 });
 exhibit('Female caryatids',801,277,.1,1.18,.49,.42,(_,r,h,saint)=>{
  for(const x of [-.27,.27]){saint(x,0,.72,0,false);r(x,1.23,0,.19,0,.16)}
 });
 exhibit('Catherine of Alexandria',777,275,.38,.69,.62,.42,(l,r,h,saint)=>{
  saint(0,0,1,-.035,true);for(const a of [.03,.21,.232])r(.22,.45,.12,a,a,0,32);
  for(let i=0;i<4;i++){const a=i*Math.PI/4;l([.22+.23*Math.cos(a),.45+.23*Math.sin(a),.12],[.22-.23*Math.cos(a),.45-.23*Math.sin(a),.12])}
 });
 exhibit('Saint Cecilia',762,292,2.87,.65,.6,.45,(_,r,h,saint)=>saint(0,0,.96,.035,true));
 exhibit('Saint Liberata',740,277,.34,.78,.6,.46,(l,r,h,saint)=>{
  saint(0,0,1.06,.03,true);l([-.23,1.39,.06],[.16,1.09,.2],[-.19,.71,.14],[.17,.3,.15]);
 });
 exhibit('Virgin and Child',724,292,2.89,.74,.57,.59,(l,r,h,saint)=>{
  saint(0,0,.82,-.07,true);h(.143,1.13,.19,.074);r(.134,.99,.18,.08,.09,0);l([.2,1.08,.18],[.24,.91,.22],[.093,.85,.21]);
 });
 exhibit('The swooning Virgin',694,275,.16,1.54,.75,.32,(l,r,h,saint)=>{
  saint(-.48,0,.96,.13,true);saint(.47,0,.97,-.08,false);saint(.17,.03,.77,-.28,true);
  l([-.51,1.15,.15],[-.27,.89,.28],[.12,.77,.28],[.52,1.1,.15]);
 });
 exhibit('Martin and the beggar',656,293,Math.PI,2.14,.79,.38,(l,r,h,saint,sweep)=>{
  for(const z of [-.19,.19]){
   l([-.86,.54,z],[-.82,.92,z],[-.63,1.06,z],[.33,.99,z],[.51,1.29,z],[.65,1.23,z],[.86,1.06,z],[.8,.96,z],[.57,1.04,z],[.43,.63,z],[.2,.54,z],[-.51,.55,z],[-.86,.54,z]);
   for(const x of [-.69,.31])l([x-.08,.65,z],[x-.14,.29,z],[x-.09,0,z],[x+.04,0,z],[x,.33,z],[x+.09,.66,z]);
  }
  for(const z of [-.19,.19]){
   l([.48,1.24,z],[.49,1.39,z],[.58,1.25,z],[.63,1.15,z],[.78,1.01,z]);
   l([-.85,.89,z],[-.97,.76,z],[-1,.48,z],[-.92,.26,z],[-.88,.58,z],[-.82,.71,z]);
   r(.63,1.16,z,.021,.017,0,8);
   l([.77,1.1,z],[.72,1,z],[.38,.91,z],[.18,1.19,z]);
  }
  l([-.23,1.64,0],[-.27,1.66,0],[-.14,1.75,0],[.02,1.66,0],[-.04,1.63,0]);
  l([-.24,1.37,.03],[-.21,1.18,.21],[.18,1.19,.21],[.53,.72,.23]);
  // Curved neck, mane, saddle cloth and the rider's folded cloak.
  for(const z of [-.205,.205]){
   sweep([-.79,.89,z],[-.63,.992,z],[-.26,.951,z],[.28,.93,z],[.49,1.17,z],[.53,1.28,z]);
   sweep([-.61,.57,z],[-.18,.516,z],[.23,.56,z],[.42,.78,z],[.56,1.021,z]);
   for(let j=0;j<5;j++){
    const x=.27+j*.047,y=.99+j*.064;
    sweep([x,y,z],[x-.064,y-.011,z],[x-.11,y-.066,z]);
   }
   for(let j=0;j<3;j++)sweep([-.226,1.38-j*.043,z],[-.46,1.15-j*.058,z],[-.745,1.115-j*.043,z],[-.57,.98-j*.068,z]);
   l([-.41,.98,z],[-.37,.73,z],[-.06,.62,z],[.21,.73,z],[.22,.98,z]);
   sweep([-.22,1.06,z],[.098,.886,z],[.055,.684,z],[-.036,.505,z],[.107,.478,z]);
   l([-.05,.532,z],[-.042,.446,z],[.115,.445,z],[.121,.516,z]);
  }
  for(const x of [-.69,.31])for(const z of [-.19,.19])l([x-.089,.062,z],[x+.028,.062,z],[x+.071,.002,z],[x-.09,0,z]);
  sweep([-.245,1.4,.04],[-.08,1.328,.175],[.055,1.268,.211],[.19,1.183,.21]);
  l([.157,1.13,.225],[.24,1.22,.225]);
  l([.19,1.16,.225],[.51,.71,.225],[.222,1.191,.225]);
  h(-.13,1.55,0,.106);l([-.34,1,0],[-.24,1.4,0],[0,1.4,0],[.35,1.12,.14],[.65,1.06,.19]);
  l([-.25,1.39,0],[-.62,.99,.24],[0,.97,.26],[.14,.8,.26],[.02,.51,.25]);
  saint(.84,0,.53,-.13);
 });
 layer('Painting studies',1,exhibits);
 const hangers=[];
 for(const pts of plans.BGallery){
  const [x,z]=pts[0];
  if(x<670||x>831||z<293||z>=299||!pts.some(q=>q[1]<274))continue;
  for(const side of [-1,1])for(const [i,offset] of [5,14,20].entries()){
   const u=pts[1][0]+(side<0?-.23:2.6)+.01*offset;
   const width=[1.13,.93,.71][i],h=[1.38,1.06,.93][i];
   const m=piece(cube,X(u)+side*.05,7.61,Z(pts[1][1]+offset));
   m.scale.set(.07,h,width);
   const rodX=X(u)+side*.05,rodZ=Z(pts[1][1]+offset);
   hangers.push(rodX,7.61+h/2,rodZ,rodX,11.23,rodZ);
  }
 }
 layer('Suspension lines',1,modern);
 drawing('One wire per painting',hangers);
 layer('Reggia displays',2,modern);
 for(const [x,z,angle] of [[441,289,2.14],[473,272,.32],[424,288,1.4]]){
  mat=modern;
  box(x,z,9.08,3.4,2.8,.065,angle);box(x,z,9.145,.19,.21,2.42,angle);
  mat=exhibits;
  box(x+Math.sin(angle)*.26,z+Math.cos(angle)*.26,10.02,4.2,.30,1.41,angle);
 }
 const route=typeof createPromenade==='function'?createPromenade:require('./route.js');
 const {path,stops}=route(P);
 return {root,wires,layers,path,stops,paper:modern[0],pen:modern[1],site,old,modern,S};
}
if(typeof module!=='undefined')module.exports=castelvecchio;
