// Interpretive model in metres. +X east, +Z south.
// Reference dimensions and daylight features, Site Le Corbusier visitor guide p. 6
// https://sitelecorbusier.com/wp-content/uploads/2022/08/livret-visiteur-pages-gb-bd-planches.pdf
// Construction Moderne 126, pp. 32–35. See firminy-sources.md for datums and estimates.
const naveY=x=>5.4+Math.max(0,Math.min(13,x+10))*.06;
// West bridge axis x=-18.05. Inferred approach heights, not survey levels.
const BEND_STEPS=72;
function firminyApproach(){
  const V=(x,y,z)=>new THREE.Vector3(x,y,z);
  const start=V(5,0,31.9),cx=-9.05,cz=18.8,r=9;
  const dx=start.x-cx,dz=start.z-cz;
  const angle=Math.acos(r/Math.hypot(dx,dz))-Math.atan2(dx,dz);
  const straight=Math.sqrt(dx*dx+dz*dz-r*r),arc=r*(Math.PI/2-angle);
  const grade=4.24/(straight+arc),points=[start];
  for(let i=0;i<=BEND_STEPS;i++){
    const t=i/BEND_STEPS,a=angle+arc*t/r;
    const d=arc*(1-t);
    // Ease into the bridge grade over the final four metres.
    const y=4.24-d*grade+(grade-.83/11.15)*d*Math.max(0,1-d/4)**2;
    points.push(V(cx-r*Math.sin(a),y,cz+r*Math.cos(a)));
  }
  points.push(V(-18.05,5.07,7.65),V(-18.05,5.4,3.65));
  return points;
}
function buildFirminy(levels, ground, mat) {
  const V = (x,y,z) => new THREE.Vector3(x,y,z);
  function stroke(L, points) {
    levels[L].add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),mat.edge));
  }
  function piece(L, geo, edges=true, material=mat.solid) {
    const m = new THREE.Mesh(geo,material);
    if(edges) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo,25),mat.edge));
    levels[L].add(m);
    return m;
  }
  function block(L,x,y,z,w,h,d,material) {
    const m=piece(L,new THREE.BoxGeometry(w,h,d),true,material);
    m.position.set(x,y,z);
    return m;
  }
  // Plinth and glazed lower storey
  // The two finishes meet at grade. Leave the raft footprint out of
  // both site faces; the raft itself provides the vertical inside edge.
  const raftWidth=25.5,halfRaft=raftWidth/2;
  const perimeter=[[-24,-16],[18,-16],[18,35],[-24,35]];
  const siteShape=new THREE.Shape(perimeter.map(([x,z])=>new THREE.Vector2(x,z)));
  siteShape.holes.push(new THREE.Path([[-1,-1],[-1,1],[1,1],[1,-1]].map(
    ([x,z])=>new THREE.Vector2(x*halfRaft,z*halfRaft))));
  const surface=new THREE.ShapeGeometry(siteShape).rotateX(Math.PI/2);
  for(const y of [0,-.18]){
    const face=new THREE.Mesh(surface,mat.ground);
    face.position.y=y;
    ground.add(face);
  }
  const skirt=[];
  perimeter.forEach(([x,z],i)=>{
    const [X,Z]=perimeter[(i+1)%4];
    skirt.push(V(x,0,z),V(X,0,Z),V(x,-.18,z),V(x,-.18,z),V(X,0,Z),V(X,-.18,Z));
  });
  ground.add(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(skirt),mat.ground));
  block(0,0,-.75,0,raftWidth,1.5,raftWidth).name='Raft';
  for(const side of [-1,1]) {
    for(let j=-12;j<=12;j+=2) {
      block(0,j,2.55,side*12,.13,4.7,.22);
      block(0,side*12,2.55,j,.22,4.7,.13);
    }
    block(0,0,2.5,side*12,24,4.6,.04,mat.glass);
    block(0,side*12,2.5,0,.04,4.6,24,mat.glass);
    block(0,side*12,3.4,0,.3,.14,24);
    block(0,0,3.4,side*12,24,.14,.3);
  }
  // Three primary pilasters per facade, separate from the window mullions.
  for(const side of [-1,1]) for(const j of [-8,0,8]) {
    block(0,j,2.5,side*12.3,.78,5,.68);
    block(0,side*12.3,2.5,j,.68,5,.78);
  }
  // Perimeter transfer beams at the head of the twelve pilasters.
  for(const sign of [-1,1]){
    block(0,0,4.63,12.25*sign,25.5,.52,.88);
    block(0,12.25*sign,4.63,0,.88,.52,25.5);
  }
  block(0,-4,2.5,-3,8,5,9);
  block(0,-4.5,2.58,0,15,.24,24);
  block(0,5.5,3.35,0,1.3,6.7,1.3);
  block(1,0,5.04,0,25.5,.36,25.5);
  function slope(x,length) {
    const m=block(1,x,naveY(x)-.14,0,length,.28,25.48);
    m.geometry.applyMatrix4(new THREE.Matrix4().makeShear(0.06,0,0,0,0,0));
    m.children[0].geometry.dispose();
    m.children[0].geometry=new THREE.EdgesGeometry(m.geometry);
  }
  block(1,-11.375,5.31,0,2.75,.18,25.5);
  slope(-3.5,13);
  // Fill the wedge under the inclined nave, keeping its upper face continuous.
  for(const z of [-11.9,0,11.9]){
    const ha=naveY(-8)-5.42,hb=naveY(3)-5.42;
    const beam=block(1,-2.5,5.22+(ha+hb)/4,z,11,(ha+hb)/2,.52);
    const pos=beam.geometry.attributes.position;
    for(let j=0;j<pos.count;j++) if(pos.getY(j)>0) pos.setY(j,pos.getY(j)+pos.getX(j)*.06);
    beam.children[0].geometry.dispose();
    beam.children[0].geometry=new THREE.EdgesGeometry(beam.geometry);
  }
  block(1,7.875,5.7,0,9.75,.96,25.5);
  // Western approach. Ground path and bridge share a centreline with the walk.
  const approach=firminyApproach();
  const banks=[[],[]],deck=[],soffit=[];
  for(let i=0;i<approach.length;i++){
    const p=approach[i],d=i===0?approach[1].clone().sub(p):
      i<=BEND_STEPS+1?V(18.8-p.z,0,p.x+9.05):V(0,0,-1);
    const lateral=V(-d.z,0,d.x).normalize();
    for(const side of [-1,1]){
      const edge=p.clone().addScaledVector(lateral,side*1.65);
      deck.push(edge); soffit.push(edge.clone().setY(edge.y-.32));
      banks[side>0?1:0].push(edge);
    }
  }
  panel(1,deck).name="Ramp deck";panel(1,soffit);
  for(const bank of banks) {
    const bottom=bank.map(p=>p.clone().setY(p.y-.32));
    const top=bank.map((p,i)=>p.clone().setY(p.y+(.14+.84*Math.max(0,Math.min(1,(i-BEND_STEPS+6)/7)))));
    panel(1,bank.flatMap((p,i)=>[bottom[i],top[i]]));
    stroke(1,bottom);stroke(1,bank);stroke(1,top);
  }
  // Ground below the curved approach, concrete piers under the straight bridge.
  for(let i=1;i<=BEND_STEPS+1;i++) {

    const groundStrip=[];
    for(const j of [i-1,i]) for(const bank of banks) {
      const q=bank[j]; groundStrip.push(q.clone().setY(q.y-.32),q.clone().setY(0));
    }
    for(const k of [0,2]) panel(1,[groundStrip[k],groundStrip[k+1],groundStrip[k+4],groundStrip[k+5]]);
  }
  for(const p of approach.slice(-3,-1)) block(1,p.x,(p.y-.32)/2,p.z,2.9,p.y-.32,.32);
  block(1,-18,5.21,.35,6.55,.38,6.6);
  block(1,-13.75,5.21,0,2.3,.38,3.15);
  for(const x of [-20.85,-15.25]) for(const z of [-2.35,3.05])
    {
      const h=10.45-(x+18)*Math.tan(.15);
      block(1,x,h/2,z,.44,h,.44);
      block(1,x,.19,z,1.16,.38,1.16);
    }
  block(1,-18,10.45,.35,6.65,.42,6.65).rotation.z=-.15;
  block(1,-21.18,8.1,.35,.18,5.3,6.55);
  for(const z of [-1.52,1.52]) block(1,-13.75,6.9,z,2.2,3,.16);
  block(1,-13.75,8.66,0,2.2,.3,3.2);

  // Plans pp.58–59, rendered spread width 3200 px, east up.
  // Pixel coordinates are local to the upper plan crop. Each strip follows a row.
  function plan(u,v,y) { return V((392-v)/28.75,y,(u-408)/28.75); }
  function row(points,y,platform=true) {
    const path=points.map(([u,v])=>plan(u,v,y));
    function band(width,low,high) {
      const rails=[[],[],[],[]];
      path.forEach((p,i)=>{
        const d=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(i-1,0)]);
        const side=V(-d.z,0,d.x).normalize();
        for(let k=0;k<4;k++) rails[k].push(p.clone().addScaledVector(side,(k===0||k===3?-1:1)*width/2).setY(y+(k<2?low:high)));
      });
      for(let k=0;k<4;k++){
        const a=rails[k],b=rails[(k+1)%4];
        panel(1,a.flatMap((p,j)=>[p,b[j]])); stroke(1,a);
      }
      for(const j of [0,path.length-1]) {
        const [a,b,c,d]=rails.map(r=>r[j]);
        panel(1,[a,b,d,c]); stroke(1,[a,b,c,d,a]);
      }
    }
    if(platform) band(.88,-.22,0);
    band(.42,.375,.465);
    for(let i=1;i<path.length;i++) {
      const p=path[i-1],q=path[i],len=p.distanceTo(q);
      if(len<.7) continue;
      const count=Math.max(1,Math.round(len/1.55));
      for(let j=0;j<count;j++){
        const foot=p.clone().lerp(q,(j+.5)/count);
        block(1,foot.x,y+.19,foot.z,.22,.38,.12).rotation.y=Math.atan2(q.x-p.x,q.z-p.z);
      }
    }
  }
  // Group each seating level for the two plan cuts.
  const lowerStart=levels[1].children.length;
  // Lower weekday chapel beneath the gallery, eight staggered rows.
  for(let i=0;i<8;i++){
    const v=507+i*25.4, u=578-i*18.2, y=naveY((392-v)/28.75)+.04;
    if(i<4) row([[u,v],[674,v]],y,false);
    else {
      row([[u,v],[571,v]],y,false);
      row([[590,v],[i===7?697:674,v]],y,false);
    }
  }
  block(1,-1.25,6.42,7.9,.84,.92,1.26);
  block(1,-1.25,6.95,7.9,1.18,.14,2.05);
  const upperStart=levels[1].children.length;
  // North bank with split benches. A stair occupies the last two short rows.
  for(let i=0;i<9;i++){
    const v=354+25*i, u=Math.max(153,176-i*7), mid=i===8?231:266-i*2.9;
    const y=6.72+.212*i;
    row([[u,v],[mid,v+(mid-u)*.12]],y);
    if(i<7) row([[mid+19,v+(mid+19-u)*.12],[Math.min(385,370+i*5-(i>3?(i-3)*12:0)),v+25]],y);
  }
  // A single closed section per flight. Run, rise and soffit share the
  // same stations, so no independent tread can drift above the landing.
  function stair(name,foot,end,width,steps){
    const direction=end.clone().sub(foot).setY(0).normalize();
    const floor=naveY(foot.x);
    const profile=new THREE.Shape();
    const base=floor-.06;
    profile.moveTo(0,base);
    let run=0;
    for(const [depth,elevation] of steps){
      profile.lineTo(run,elevation);
      run+=depth;
      profile.lineTo(run,elevation);
    }
    const top=steps.at(-1)[1];
    profile.lineTo(run,top-.28);
    profile.lineTo(run-steps.at(-1)[0],top-.28);
    profile.lineTo(steps[0][0],base);
    profile.closePath();
    const geometry=new THREE.ExtrudeGeometry(profile,{depth:width,bevelEnabled:false});
    geometry.translate(0,0,-width/2);
    const flight=piece(1,geometry);
    flight.rotation.y=Math.atan2(-direction.z,direction.x);
    flight.position.copy(foot).setY(0);
    flight.name=name;
    // The floor clips the lower 60 mm of the stair section. Trace that
    // intersection so the foot remains legible in both drawing modes.
    const contact=(distance,side)=>{
      const point=V(distance,0,side*width/2).applyQuaternion(flight.quaternion).add(flight.position);
      return point.setY(naveY(point.x)+.006);
    };
    const ends=[-1,1].map(side=>{
      const s0=steps[0][0],s1=run-steps.at(-1)[0];
      const delta0=contact(s0,side).y-base,delta1=contact(s1,side).y-(top-.28);
      return contact(s0+(s1-s0)*delta0/(delta0-delta1),side);
    });
    stroke(1,[ends[0],contact(0,-1),contact(0,1),ends[1]]);
    return flight;
  }
  const upperY=6.72+.212*8;
  const low=plan(371,570,0),high=plan(262,557,0);
  const baseY=naveY(low.x);
  const rises=14;
  const central=Array.from({length:rises},(_,i)=>[
    low.distanceTo(high)/rises,baseY+(upperY-baseY)*(i+1)/rises
  ]);
  stair('Gallery stair',low,high,1.01,central);
  const landing=plan(249,555.5,upperY-.14);
  block(1,landing.x,landing.y,landing.z,1.01,.28,1.04).rotation.y=-Math.atan2(13,109);
  const sideStart=plan(132,318.5,0);
  const sideSteps=[[11.5/28.75,(naveY(sideStart.x)*2+6.72)/3],
                   [11.5/28.75,(naveY(sideStart.x)+6.72*2)/3]];
  for(let i=0;i<9;i++){
    sideSteps.push([25/28.75,6.72+.212*i]);
    const u=Math.max(153,176-i*7);
    if(u>153){
      const p=plan((u+153)/2,354+25*i,6.72+.212*i-.12);
      block(1,p.x,p.y,p.z,.87,.24,(u-153)/28.75+.08);
    }
  }
  sideSteps.push([25/28.75,8.63]);
  stair('North aisle',sideStart,plan(132,591.5,0),1.50,sideSteps);
  // Four rows turn over the west entrance into the diagonal south bank.
  for(let i=0;i<4;i++){
    const y=8.63+i*.215, v=579+i*25;
    row([[154+i*i*5,v],[290-i*3,v+15]],y);
    const path=[[310-i*3,v+17],[408,607+i*25]];
    const r=104+25*i;
    for(let k=1;k<=12;k++){
      const a=k*.936/12;
      path.push([408+r*Math.sin(a),503+r*Math.cos(a)]);
    }
    path.push([559+31*i,459]);
    row(path,y);
    const p=plan(409,607+i*25,y-.38);
    block(1,p.x,p.y,p.z,.88,.33,7.9).rotation.y=-.11;
  }
  for(let i=0;i<4;i++){
    const u=524+i*31;
    row([[u,700],[704,700-(704-u)*1.36]],8.63+.215*i);
  }
  // Carry the stepped banks on raking beams; keep the central aisle clear.
  function bearer(a,b,w,h){
    const v=b.clone().sub(a),m=a.clone().lerp(b,.5);
    const beam=block(1,m.x,m.y,m.z,w,h,v.length());
    beam.quaternion.setFromUnitVectors(V(0,0,1),v.normalize());
    beam.name='Gallery beam';
  }
  function post(p){
    const floor=naveY(p.x)-.02;
    block(1,p.x,(floor+p.y)/2,p.z,.34,p.y-floor,.34).name='Gallery post';
  }
  for(const z of [-9.55,-7.2,-2.55]){
    // End the short bay before the transverse flight, leaving headroom.
    const a=V(1.8,6.38,z),b=z===-2.55?V(-4.64,7.75,z):V(-10.55,9.13,z);
    if(z===-9.55){
      a.set(1.8,6.21,z);
      b.set(-6.85,8.29,z);
    }
    bearer(a,b,.37,.42);
    for(const f of [.08,.57,.93]) post(a.clone().lerp(b,f));
  }
  post(landing.clone().setY(upperY-.22));
  post(plan(132,579,8.43));
  for(const z of [-3.5,3.45]){
    bearer(V(-10.6,9,z),V(-6.65,8.1,z),.38,.45);
    post(V(-9.4,8.89,z));
  }
  for(const v of [489,597,684]){
    const start=plan(559-(v-459)/1.36,v,8.35),end=plan(705,v,9.08);
    bearer(start,end,.4,.47);
    post(end);
  }
  for(const u of [557,648]){
    const a=plan(u,450,8.28),b=plan(u,710,9);
    bearer(a,b,.4,.44);
    post(a);post(b);
  }
  const lower=levels[1].children.slice(lowerStart,upperStart);
  const upper=levels[1].children.slice(upperStart);
  for(const [name,parts] of [['Chapel',lower],['Nave',upper]]){
    const group=new THREE.Group();
    group.name=name;
    group.add(...parts);
    levels[1].add(group);
  }
  for(let i=0;i<3;i++) block(1,6,6.27+i*.18,0,6-i*.62,.18,8-i*.76);
  block(1,5.5,7.13,0,.72,.82,1.2);
  block(1,5.5,7.62,0,1.3,.16,2.6);
  block(1,7.6,8.55,-2,.13,4.4,.13);
  block(1,7.6,9.65,-2,.13,.13,1.9);

  // Oubrerie, Architecture With and Without Le Corbusier, pp.114–115.
  // Each quarter has one triangular face and a conical sector. A line from
  // the generating square to the circle terminates at the inclined roof.
  const tau=2*Math.PI,N=160,angle=33*Math.PI/180;
  const pitch=Math.tan(angle), cos=Math.cos(angle),sin=Math.sin(angle);
  const half=12.535, radius=5.285, rise=28.864;
  const datum=33-rise, north=-radius-.237*Math.hypot(1,7.25/rise);
  const roofY=z=>33-pitch*(z-north);
  function generator(a,inside=false){
    const i=a*N/tau,k=Math.floor((i+10)/40),u=(i-40*k)/10;
    const quadrant=k*tau/4, arc=quadrant+Math.max(0,u-1)*tau/8;
    const c=Math.cos(quadrant),s=Math.sin(quadrant),v=Math.min(u,1);
    const x0=half*(c-v*s),z0=half*(s+v*c);
    const nx=Math.cos(arc),nz=Math.sin(arc);
    const dx=-half+radius+radius*nx-x0,dz=radius*nz-z0;
    const gauge=(nx>0 ? .245 : .215)*nx*nx+.237*nz*nz;
    const offset=inside?0:gauge*Math.hypot(1,(dx*nx+dz*nz)/rise);
    const base=V(x0+offset*nx,datum,z0+offset*nz);
    const direction=V(dx,rise,dz);
    return {base,direction,nx,nz};
  }
  function roofAt(a){
    const {base,direction}=generator(a);
    return base.addScaledVector(direction,(roofY(base.z)-datum)/(rise+pitch*direction.z));
  }
  function facePoint(a,t,inside,extra=0){
    const {base,direction,nx,nz}=generator(a,inside);
    const y=5.4+t*(roofAt(a).y-5.4);
    const p=base.addScaledVector(direction,(y-datum)/rise);
    p.x+=nx*extra;p.z+=nz*extra;
    return p;
  }
  const skin=(a,t,extra=0)=>facePoint(a,t,false,extra);
  const inner=(a,t)=>facePoint(a,t,true);
  function panel(L,points) {
    const geo=new THREE.BufferGeometry().setFromPoints(points);
    const faces=[];
    for(let i=2;i<points.length;i+=2) faces.push(i-2,i-1,i,i,i-1,i+1);
    geo.setIndex(faces);
    return piece(L,geo,false);
  }
  function wall(i0,i1,low,high,showBottom=true) {
    const outside=[],inside=[],base=[],cap=[];
    for(let i=i0;i<=i1;i++) {
      const a=i*tau/N,H=roofAt(a).y-5.4;
      const u=(low(a)-5.4)/H, v=high?(high(a)-5.4)/H:1;
      const p=skin(a,u),q=skin(a,v),r=inner(a,u),s=inner(a,v);
      outside.push(p,q); inside.push(r,s); base.push(p,r); cap.push(q,s);
      if(i===i0||i===i1) panel(2,[p,r,q,s]);
    }
    for(const strip of [outside,inside,base,cap]) panel(2,strip);
    for(const strip of (showBottom?[base,cap]:[cap])) stroke(2,strip.filter((_,i)=>i%2===0));
  }
  const slot=a=>naveY(skin(a,0).x)+1.83;
  const above=a=>slot(a)+.32;
  // Entry cuts through the west ribbon, leaving a clear head of 2.65 m.
  wall(83,237,()=>5.4,slot);
  wall(83,90,above,()=>12.4);
  wall(90,140,above);
  wall(140,180,()=>19.5,null,false);
  wall(180,230,above);
  wall(70,77,above,()=>12.4);
  wall(77,83,()=>8.05,()=>12.4);
  wall(70,90,()=>18.6,null,false);
  // The ribbon windows are interrupted by concrete webs. Follow the wall
  // slope through the slot, with an overlap at each end. Keep the door clear.
  function web(a,width){
    const b=a+width,faces=[];
    for(const u of [a,b]){
      const H=roofAt(u).y-5.4,lo=(slot(u)-.12-5.4)/H,hi=(above(u)+.12-5.4)/H;
      faces.push([skin(u,lo),skin(u,hi),inner(u,lo),inner(u,hi)]);
    }
    const [p,q]=faces;
    for(const [j,k] of [[0,1],[2,3],[0,2],[1,3]]) panel(2,[p[j],p[k],q[j],q[k]]).name='Ribbon web';
    for(const side of faces) {
      panel(2,side);stroke(2,[side[2],side[3]]);
    }
  }
  for(let face=0;face<4;face++){
    for(const j of [-8,0,8]){
      if(face===2&&j===0) continue;
      web((40*face+j-.32)*tau/N,.64*tau/N);
    }
  }
  for(const j of [76,84]) web((j-.32)*tau/N,.64*tau/N);
  for(const i of [20,60,100,140]) web((i-3)*tau/N,6*tau/N);
  // West light cannon. Section A–A sets the vertical slope, west elevation
  // and plan locate the lateral offset. Cut both skins before lining the duct.
  const lining=hex=>new THREE.MeshBasicMaterial({color:hex,side:THREE.DoubleSide});
  const green=lining(0x269b74),red=lining(0xc12b27),yellow=lining(0xf7be26);
  function strip(L,a,b,material){
    const vertices=[];
    for(let i=1;i<a.length;i++) vertices.push(a[i-1],b[i-1],a[i],b[i-1],b[i],a[i]);
    return piece(L,new THREE.BufferGeometry().setFromPoints(vertices),false,material);
  }
  function loop(count,point){
    return Array.from({length:count+1},(_,i)=>point(i%count));
  }
  function rectangle(x,y,z,w,h){
    return loop(4,i=>V(x,y+(i<2?-h:h)/2,z+(i===0||i===3?-w:w)/2));
  }
  const westRing=(x,inset=0)=>{
    const d=-12.75-x;
    return rectangle(x,14.79+.364*d,-6.25-.29*d,1.54-2*inset,2.22-2*inset);
  };
  for(const inside of [true,false]){
    const x=inside?-half:-12.75;
    const corners=[12.4,18.6].flatMap(y=>{
      const z=half*(1-(y-datum)/rise);
      return [new THREE.Vector2(-z,y),new THREE.Vector2(z,y)];
    });
    const face=new THREE.Shape([corners[0],corners[1],corners[3],corners[2]]);
    face.holes.push(new THREE.Path(westRing(x,.15).slice(0,4).map(p=>new THREE.Vector2(p.z,p.y))));
    const geo=new THREE.ShapeGeometry(face);
    geo.applyMatrix4(new THREE.Matrix4().set(0,0,1,x, 0,1,0,0, 1,0,0,0, 0,0,0,1));
    piece(2,geo,false).name=inside?'West interior':'West exterior';
  }
  const westFoot=westRing(-12.75),westMouth=westRing(-15.76);
  strip(2,westFoot,westMouth);
  strip(2,westMouth,westRing(-15.76,.15));
  strip(2,westRing(-15.76,.15),westRing(-half,.15),green).name='West lining';
  stroke(2,westMouth);stroke(2,westFoot);stroke(2,westRing(-half,.15));
  for(let i=0;i<4;i++) stroke(2,[westFoot[i],westMouth[i]]);
  for(const i of [77,83]) {
    const a=i*tau/N;
    stroke(2,[skin(a,0),skin(a,2.65/(roofAt(a).y-5.4))]);
  }
  for(const i of [10,30,50,70,90,110,130,150]) {
    const a=i*tau/N;
    stroke(2,[skin(a,(above(a)-5.4)/(roofAt(a).y-5.4)),roofAt(a)]);
  }
  // Projecting gutter and the arched east rain hood seen on p.31.
  function gutter(start,end,height,depth) {
    const shelf=[],lip=[];
    for(let i=start;i<=end;i++){
      const a=i*tau/N,t=(height(a)-5.4)/(roofAt(a).y-5.4);
      const p=skin(a,t,depth);
      shelf.push(skin(a,t),p); lip.push(p,p.clone().setY(p.y+.42));
    }
    panel(2,shelf);panel(2,lip);
    for(const j of [0,1]) stroke(2,lip.filter((_,i)=>i%2===j));
  }
  gutter(83,237,above,.6);

  // East elevation projected from section B–B, p.61. The two coordinates
  // are measured in the crop documented in firminy-sources.md.
  const lights=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide});
  mat.stars=lights;
  const apertures=[
    [608,84.5,7],[475.5,107.5,4],[515.5,113,4],[530.5,119,4],[482,120.5,4],
    [464,139.5,4],[679,140.5,4],[457,154,4],[703.5,156.5,4],[437.5,160,4],
    [699.5,161,4],[423,179,7],[503,181.5,7],[726.5,184,4],[419,196,7],
    [487.5,205,7],[699.5,211.5,4],[709.5,216.5,4],[679.5,219.5,4],[563.5,220,7],
    [564,229,7],[407.5,231.5,7],[688.5,232.5,4],[514,242,9],[412.5,249,4],
    [526,255.5,4],[460.5,259.5,4],[634,265,7],[491,267.5,4],[291.5,277,4],
    [600.5,277.5,7],[498,278.5,4],[703.5,282,7],[748,286,7],[537,288,4],
    [484.5,288.5,4],[462.5,307.5,4],[767.5,311.5,7],[466.5,316,4],[529.5,319.5,4],
    [490.5,322.5,7],[558.5,332,4],[458,332.5,7],[496,338.5,9],[313,343,4],
    [509.5,345,4],[504.5,354,7],[830,356,7],[568.5,357,4],[494,357.5,7],
    [247,360.5,4],[410.5,369,4],[309,370.5,4],[470.5,375.5,4],[395.5,378.5,7],
    [465,387,7],[423,388.5,4],[874,393.5,7],[548.5,396.5,4],[447,396.5,4],
    [466,406,4],[693.5,420.5,4],[233.5,422.5,4],[475,446.5,9],[880,453.5,7]
  ];
  const holes=apertures.map(([u,v,d])=>({z:(u-551)/46,y:5.4+(662-v)/46,r:d/92}));
  const edges=Array.from({length:41},(_,j)=>(j-20)*tau/N);
  const pointAt=(a,y,inside)=>(inside?inner:skin)(a,(y-5.4)/(roofAt(a).y-5.4));
  // Reproject onto each face of the sloping shell at the measured height.
  function atZY(z,y,inside) {
    let left=-Math.PI/4,right=Math.PI/4;
    for(let i=0;i<17;i++){
      const mid=(left+right)/2;
      if(pointAt(mid,y,inside).z<z) left=mid; else right=mid;
    }
    const p=pointAt((left+right)/2,y,inside);
    return V(p.x,y,z);
  }
  const bottom=above(0),top=19.5;
  for(const inside of [false,true]){
    const boundary=edges.map(a=>pointAt(a,bottom,inside)).concat(edges.slice().reverse().map(a=>pointAt(a,top,inside)));
    const shape=new THREE.Shape(boundary.map(p=>new THREE.Vector2(p.z,p.y)));
    for(const {z,y,r} of holes){
      const cut=new THREE.Path();cut.absarc(z,y,r,0,tau,true);shape.holes.push(cut);
    }
    const geo=new THREE.ShapeGeometry(shape,8),attr=geo.attributes.position;
    for(let j=0;j<attr.count;j++){
      const p=atZY(attr.getX(j),attr.getY(j),inside);
      attr.setXYZ(j,p.x,p.y,p.z);
    }
    piece(2,geo,false).name=inside?'Orion interior':'Orion exterior';
  }
  stroke(2,edges.map(a=>pointAt(a,bottom,false)));
  panel(2,edges.flatMap(a=>[pointAt(a,bottom,false),pointAt(a,bottom,true)]));
  // East hood: project both roots into the actual east shell in section.
  // The cantilever tapers into the wall at both springings.
  const eastMesh=levels[2].getObjectByName('Orion exterior');
  const probe=new THREE.Raycaster(V(18,0,0),V(-1,0,0));
  function eastPoint(z,y){
    probe.ray.origin.set(18,y,z);
    const hit=probe.intersectObject(eastMesh,false)[0];
    return hit?hit.point:atZY(z,y,false);
  }
  const root=[],toe=[],crown=[],back=[];
  for(let i=0;i<=112;i++){
    const t=i/56-1,z=9.1*t,f=1-t*t,y=9.05+9.45*f;
    const a=eastPoint(z,y),b=eastPoint(z,y+.27);
    const depth=2.05*f;
    root.push(a.clone().setX(a.x-.065));
    back.push(b.clone().setX(b.x-.065));
    toe.push(a.clone().setX(a.x+depth));
    crown.push(V(a.x+depth,y+.27,z));
  }
  strip(2,root,toe).name='East hood soffit';
  strip(2,toe,crown);strip(2,crown,back);strip(2,back,root);
  stroke(2,toe);stroke(2,crown);
  for(const i of [0,112]) panel(2,[root[i],toe[i],back[i],crown[i]]);
  const luminous=[],tunnels=[];
  for(const {z,y,r} of holes) {
    const center=atZY(z,y,false).lerp(atZY(z,y,true),.5);
    const ring=[];
    for(let k=0;k<=16;k++){
      const a=k*tau/16, Z=z+r*Math.cos(a),Y=y+r*Math.sin(a);
      const p=atZY(Z,Y,false),q=atZY(Z,Y,true);
      const mid=p.clone().lerp(q,.5);
      if(k){
        const [u,v,w]=ring[k-1];
        tunnels.push(u,p,q,u,q,v);
        luminous.push(center,w,mid);
      }
      ring.push([p,q,mid]);
    }
  }
  piece(2,new THREE.BufferGeometry().setFromPoints(tunnels),false,lights).name='Orion reveals';
  piece(2,new THREE.BufferGeometry().setFromPoints(luminous),false,lights).name='Orion glazing';
  // The roof is drawn in its own plane. Local u runs east, v downslope,
  // and h along the light cannons, normal to the concrete slab.
  const local=(u,v,h=0)=>V(u,roofY(0)-v*sin+h*cos,v*cos+h*sin);
  const rim=Array.from({length:N},(_,i)=>roofAt(i*tau/N));
  const outline=rim.map(p=>new THREE.Vector2(p.x,p.z/cos));
  const lid=new THREE.Shape(outline);
  const edge=h=>loop(N,i=>local(outline[i].x,outline[i].y,h));
  const thickness=.36;
  // The soffit meets the inside of the wall below the exterior rim.
  const soffitEdge=loop(N,i=>{
    const {base,direction}=generator(i*tau/N,true);
    const t=(roofY(base.z)-thickness/cos-datum)/(rise+pitch*direction.z);
    return base.addScaledVector(direction,t).add(V(0,-.015,0));
  });
  stroke(2,soffitEdge);
  for(const i of [10,30,50,70,90,110,130,150]){
    const a=i*tau/N;
    const p=pointAt(a,above(a),true);
    stroke(2,[p,soffitEdge[i]]);
  }
  const curb=loop(N,i=>{
    const p=outline[i];
    return local(p.x-.032*(p.x+6),p.y-.032*(p.y-1),.018);
  });
  stroke(3,curb);
  strip(3,edge(0),edge(-thickness));
  stroke(3,edge(0));stroke(3,edge(-thickness));
  // Circular section B–B and diamond section A–A. The circle has a
  // bevelled mouth and a horizontal termination below the slab.
  const wells=[
    {name:'Sun',x:-3.12,v:-1.04,n:64,r:1.13,clear:.97,paint:yellow},
    {name:'Moon',x:-10.03,v:3.38,n:4,r:1.60/Math.SQRT2,clear:1.28/Math.SQRT2,paint:red}
  ];
  for(const {name,x,v,n,r,clear,paint} of wells){
    const round=n===64;
    const boundary=(radius,h)=>loop(n,i=>{
      const a=tau*i/n,du=radius*Math.cos(a),dv=radius*Math.sin(a);
      return local(x+du,v+dv,typeof h==='function'?h(dv):h);
    });
    const mouth=dv=>round?2.83-.57*dv/r:2.26;
    const foot=dv=>round?-2.26+dv*pitch:-1.49;
    const cut=new THREE.Path();
    for(let i=0;i<n;i++){
      const a=tau*i/n;
      cut[i?'lineTo':'moveTo'](x+clear*Math.cos(a),v+clear*Math.sin(a));
    }
    lid.holes.push(cut);
    const outer=boundary(r,mouth),innerLip=boundary(clear,mouth);
    const below=boundary(r,foot),innerBase=boundary(clear,foot);
    strip(3,boundary(r,0),boundary(r,1.06));
    strip(3,boundary(r,1.06),boundary(r,1.26),paint);
    strip(3,boundary(r,1.26),outer);
    strip(3,outer,innerLip);
    strip(3,below,boundary(r,-thickness));
    strip(3,below,innerBase);
    strip(3,innerBase,innerLip,paint).name=name+' lining';
    for(const ring of [below,innerBase,outer,innerLip,boundary(r,0),boundary(r,-thickness)]) stroke(3,ring);
    if(!round) for(let i=0;i<4;i++) stroke(3,[below[i],outer[i]]);
  }
  for(const h of [0,-thickness]){
    const roof=new THREE.ShapeGeometry(lid);
    roof.applyMatrix4(new THREE.Matrix4().set(1,0,0,0, 0,-sin,cos,roofY(0)+h*cos, 0,cos,sin,h*sin, 0,0,0,1));
    piece(3,roof,false).name=h?'Roof soffit':'Roof surface';
  }
  // Module joints clipped to the perimeter, tower stair and light wells.
  const inOutline=(x,y)=>{
    let inside=false;
    for(let i=0,j=N-1;i<N;j=i++){
      const a=outline[i],b=outline[j];
      if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x) inside=!inside;
    }
    return inside;
  };
  const joints=[];
  function joint(x,v,dx,dv){
    let start=null,last;
    for(let i=0;i<650;i++,x+=dx,v+=dv){
      const free=inOutline(x,v)&&!wells.some(w=>w.n===4?
        Math.abs(x-w.x)+Math.abs(v-w.v)<w.r+.06:Math.hypot(x-w.x,v-w.v)<w.r+.06)
        &&!(x>-6.65&&x<-5.85&&v>1.15);
      if(free) {last=local(x,v,.012);if(!start)start=last;}
      else if(start) {joints.push(start,last);start=null;}
    }
  }
  for(let i=-3;i<=3;i++) joint(-6.23+2.26*i,-7,0,.026);
  for(let i=-5;i<=7;i++) joint(-13.5,1.15+1.12*i,.026,0);
  levels[3].add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(joints),mat.edge));
  // Stair to the bell housing on the downslope edge.
  for(let i=0;i<19;i++){
    const p=local(-6.23,1.25+i*.36,.09);
    block(3,p.x,p.y,p.z,.72,.21,.31);
  }
  for(const x of [-6.58,-5.88]){
    stroke(3,[local(x,1.25,1),local(x,7.9,1)]);
    for(let i=0;i<=6;i++) stroke(3,[local(x,1.25+i*1.1),local(x,1.25+i*1.1,1)]);
  }
  const bellY=roofY(7.25);
  // Projecting bell platform, tied back to the stairs and the south face.
  block(3,-6.23,bellY+.19,7.67,1.88,.22,1.76);
  block(3,-6.23,bellY+1.75,6.93,.18,3.04,.22);
  for(const x of [-6.53,-5.93]){
    const high=pointAt(Math.PI/2,bellY-.38,false).setX(x);
    const low=pointAt(Math.PI/2,9.35,false).setX(x);
    const pipe=piece(2,new THREE.CylinderGeometry(.105,.105,high.distanceTo(low),16));
    pipe.position.lerpVectors(low,high,.5);
    pipe.position.x=x;pipe.position.z+=.105;
    pipe.quaternion.setFromUnitVectors(V(0,1,0),high.clone().sub(low).normalize());
    stroke(2,[V(x,low.y,low.z+.21),V(x,high.y,high.z+.21)]);
  }
  block(3,-6.23,bellY+1.38,8.44,1.88,4.05,.22);
  block(3,-6.23,bellY+3.32,7.1,1.88,.19,2.88);
  block(3,-6.23,bellY+4.11,8.15,.065,1.54,.065);
  block(3,-6.23,bellY+4.47,8.15,1.06,.065,.065);
}
