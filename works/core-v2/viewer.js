// Studio perspective viewer. Schematic coordinates (x, y) map to world (x, z).
// Keep the V2 board as the only editable geometry, including the plan fallback.
function createViewer(T,Orbit,host){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
 const canvas=renderer.domElement
 host.append(canvas)
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,2))
 // The sun and model stay fixed during orbit, so reuse the same depth map.
 renderer.shadowMap.autoUpdate=false
 renderer.shadowMap.type=T.PCFSoftShadowMap
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(20,1,1,4000)
 let group=new T.Group()
 const orbit=new Orbit(camera,host),sun=new T.DirectionalLight(0xfff0d9,2.12)
 orbit.enableDamping=false
 orbit.maxPolarAngle=Math.PI;orbit.minDistance=135;orbit.maxDistance=1900
 sun.position.set(-415,310,-125);sun.castShadow=true
 const sky=new T.HemisphereLight(0xfff9ef,0xffe4c9,2.14)
 const fill=new T.DirectionalLight(0xf2f6ff,.78)
 fill.position.set(60,145,330)
 Object.assign(sun.shadow.camera,{left:-210,right:210,top:210,bottom:-210,near:1,far:850})
 sun.shadow.mapSize.set(512,512);sun.shadow.normalBias=.48;sun.shadow.bias=-.0016
 scene.add(sky,sun,fill,group)
 const V=T.Vector3,ray=new T.Raycaster(),plane=new T.Plane(new V(0,1,0),0)
 const point=([x,y],h)=>new V(x-100,h,y)
 const studioDistance=696
 let part=null,clickStart=null,handles=[],last='',frame=0,gesture=null
 // The tabletop, front and back wall are only seen by the main camera.
 const room=new T.Object3D(),view=new V()
 camera.layers.enable(1);room.position.y=-slabDepth;scene.add(room)
 const plaster=new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{presence:{value:1}},
  vertexShader:`varying vec3 pos;varying vec3 face;
   void main(){pos=position;face=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float presence;varying vec3 pos;varying vec3 face;
   float hash(vec2 q){return fract(52.982*fract(dot(q,vec2(.06711,.00584))));}
   void main(){
    vec2 uv=face.y>.5?pos.xz:pos.xy;
    float grain=hash(gl_FragCoord.xy)-.5;
    float fleck=hash(floor(uv*1.8))-.5;
    float wash=sin(uv.x*.022+cos(uv.y*.046))*cos(uv.y*.021+uv.x*.008);
    vec3 col;
    if(face.y>.5){
     col=mix(vec3(.905,.908,.94),vec3(.704,.648,.584),smoothstep(-220.,238.,pos.x));
     col*=.92+.08*smoothstep(-360.,60.,pos.z);
     col+=.045*exp(-abs(pos.z-218.)*.5);
    }else if(pos.z>0.){
     col=mix(vec3(.47,.51,.594),vec3(.627,.677,.766),smoothstep(8.,145.,-pos.y));
     col*=1.-.23*exp(-abs(pos.y+2.7)*1.6);
     col+=.11*exp(-abs(pos.y+1.)*2.);
    }else{
     vec2 d=(pos.xy-vec2(-70.,48.))/vec2(350.,240.);
     col=mix(vec3(.322,.253,.188),vec3(.481,.411,.341),exp(-dot(d,d)));
     col*=1.-.045*exp(-abs(pos.y)*.05);
    }
    gl_FragColor=vec4(col+grain*.026+fleck*.011+wash*.006,presence);
    #include <colorspace_fragment>
   }`
 })
 function panel(width,height,y,z,horizontal=false){
  const geo=new T.PlaneGeometry(width,height)
  if(horizontal)geo.rotateX(-Math.PI/2)
  geo.translate(0,y,z)
  const mesh=new T.Mesh(geo,plaster)
  mesh.renderOrder=-100;mesh.layers.set(1);room.add(mesh)
 }
 panel(3000,582,-.21,-73,true)
 panel(3000,1100,549,-364)
 panel(3000,800,-400.21,218)
 function studio(){
  const dir=camera.getWorldDirection(view)
  room.rotation.y=Math.atan2(-dir.x,-dir.z)
  const fade=clamp(camera.position.y/14,0,1)*(1-spread)
  plaster.uniforms.presence.value=fade
  room.visible=fade>0&&(active>=0||concrete)
 }
 function invalidate(){
  if(frame||flat)return
  frame=requestAnimationFrame(()=>{
   // Apply only the newest pointer sample, then paint it in this same frame.
   // Leave frame set during rebuild so pose() cannot queue a redundant draw.
   if(applyGesture())render()
   frame=0
   if(painted&&pending.size&&enabled)drawPreviews()
   studio();renderer.render(scene,camera);projectLabels()
   painted=true;queuePreviews()
  })
 }
 orbit.addEventListener('change',invalidate)
 host.addEventListener('wheel',usedNavigation,{passive:true})
 function size(){
  const width=host.clientWidth,height=host.clientHeight
  if(!width||!height)return
  if(canvas.width!==Math.floor(width*renderer.getPixelRatio?.())||canvas.height!==Math.floor(height*renderer.getPixelRatio?.()))renderer.setSize(width,height,false)
  const asp=width/height,closed=Math.max(83+W.length*10,135/asp)
  const half=closed+(Math.max(95+(W.length-1)*storeySpacing*.48,145/asp)-closed)*spread
  camera.aspect=asp;camera.fov=2*Math.atan(half/studioDistance)*180/Math.PI
  camera.updateProjectionMatrix();invalidate()
 }
 new ResizeObserver(size).observe(host)
 function fit(reset=false){
  const direction=reset?new V(-.72,.32,-.75):camera.position.clone().sub(orbit.target)
  orbit.target.set(-4,centerY(),-5)
  camera.position.copy(orbit.target).addScaledVector(direction.normalize(),studioDistance)
  camera.zoom=1;camera.updateProjectionMatrix();orbit.update();size()
 }
 function wire(points,color,dashed=false){
  const material=dashed?new T.LineDashedMaterial({color,dashSize:2,gapSize:2}):new T.LineBasicMaterial({color})
  const line=new T.Line(new T.BufferGeometry().setFromPoints(points),material)
  if(dashed)line.computeLineDistances()
  group.add(line)
 }
 // Local coordinates keep the soft window gradient attached during orbit and explode.
 function windowLight(shader){
  shader.vertexShader='varying vec3 studyPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n studyPosition=position;')
  shader.fragmentShader='varying vec3 studyPosition;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   float sideLight=1.0-smoothstep(-117.,100.,studyPosition.x+studyPosition.z*.48);
   float h=mod(studyPosition.y+.01,32.);
   float joint=min(abs(h-${wallHeight.toFixed(4)}),min(h,32.-h));
   vec3 N=inverseTransformDirection(normal,viewMatrix);
   float contact=(1.-smoothstep(0.,7.,joint))*(1.-abs(N.y)*.75);
   float edge=(1.-smoothstep(.02,.24,joint))*(1.-abs(N.y));
   float plate=smoothstep(28.6,28.8,h)*(1.-abs(N.y));
   outgoingLight*=mix(vec3(.79,.76,.68),vec3(1.25,1.21,1.18),sideLight);
   outgoingLight*=1.-contact*vec3(.19,.28,.38)*(1.-plate);
   outgoingLight+=vec3(.29,.26,.21)*(edge*.53+plate*.24)*(.35+sideLight);
   outgoingLight+=vec3(.32,.3,.24)*max(0.,-N.x)*sideLight;
   outgoingLight+=vec3(.12,.083,.036)*max(0.,-N.y);
   float tooth=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
   outgoingLight*=.985+.03*tooth;
   outgoingLight+=vec3(.34,.33,.31)*pow(sideLight,6.);
   #include <opaque_fragment>`)
 }
 // Distance to each editable wall segment gives contact shade without a
 // depth prepass. There are at most 12 vertices in a storey.
 function planUniforms(shader,wall,upper=false){
  const list=upper?'upperSpans':'spans',count=upper?'upperCount':'spanCount'
  const spans=edges(wall).map(([a,b])=>new T.Vector4(a[0]-100,a[1],b[0]-a[0],b[1]-a[1]))
  shader.uniforms[count]={value:spans.length}
  while(spans.length<11)spans.push(new T.Vector4())
  shader.uniforms[list]={value:spans}
  shader.fragmentShader=`
   uniform vec4 ${list}[11];uniform int ${count};
   float ${upper?'upperGap':'wallGap'}(vec2 q){
    float best=1.e6;
    for(int i=0;i<11;i++){
     if(i>=${count})break;
     vec2 d=${list}[i].zw,v=q-${list}[i].xy;
     vec2 gap=v-d*clamp(dot(v,d)/max(dot(d,d),.00001),0.,1.);
     best=min(best,dot(gap,gap));
    }
    return max(0.,sqrt(best)-1.65);
   }
  `+shader.fragmentShader
 }
 function softButter(shader){
  const {kind,level:n}=this.userData.photo
  planUniforms(shader,W[n])
  planUniforms(shader,kind==='Base'?W[0]:kind==='Floor'?W[n+1]||[]:[],true)
  shader.uniforms.piece={value:kind==='Wall'?0:kind==='Floor'||kind==='Base'?1:2}
  shader.uniforms.flightIndex={value:this.userData.photo.index||0}
  shader.uniforms.storey={value:kind==='Base'?-32:n*32}
  const flights=n<W.length-1?state.floors[n].stairs:[]
  shader.uniforms.flights={value:[0,1].map(j=>{
   const r=flights[j]
   return r?new T.Vector4(r.from[0]-100,r.from[1],r.to[0]-100,r.to[1]):new T.Vector4(500,500,500,500)
  })}
  shader.uniforms.widths={value:new T.Vector2(...[0,1].map(j=>(flights[j]?.width||0)/2))}
  shader.vertexShader='varying vec3 localP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n localP=position;')
  shader.fragmentShader='varying vec3 localP; uniform int piece,flightIndex;uniform float storey;uniform vec4 flights[2];uniform vec2 widths;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 N=inverseTransformDirection(normal,viewMatrix);
   float height=localP.y-storey;
   // Approximate a broad side window. Measure the portion screened by
   // adjacent folds from the angle subtended by each wall segment.
   float side=1.-smoothstep(-127.,103.,localP.x*.72+localP.z*.69);
   float up=max(0.,N.y),down=max(0.,-N.y);
   float facing=dot(N,normalize(vec3(-.94,.46,-.18)));
   float light=.23+.45*side+.26*facing;
   float shade=0.,edge=0.;
   if(piece==0){
    float t=max(0.,${wallHeight.toFixed(5)}-height);
    float blocked=0.;
    for(int i=0;i<11;i++){
     if(i>=spanCount)break;
     vec2 a=spans[i].xy-localP.xz,b=a+spans[i].zw;
     if(min(a.x,b.x)>=0.||max(dot(a,N.xz),dot(b,N.xz))<.1)continue;
     float u=a.y/max(.15,-a.x),v=b.y/max(.15,-b.x);
     float arc=abs(smoothstep(-.56,1.32,u)-smoothstep(-.56,1.32,v));
     blocked=max(blocked,arc*smoothstep(.1,5.,-min(a.x,b.x)));
    }
    shade=.46*blocked+.38*exp(-t*.135)+.12*exp(-height*.36);
    shade+=.21*(1.-smoothstep(.1,8.,wallGap(localP.xz+N.xz*8.)));
    for(int j=0;j<2;j++){
     if(widths[j]<=0.)continue;
     vec2 foot=flights[j].xy,head=flights[j].zw;
     vec2 v=localP.xz-mix(foot,head,height/32.);
     vec2 axis=(head-foot)/max(length(head-foot),.01);
     float across=max(0.,abs(dot(v,vec2(-axis.y,axis.x)))-widths[j]);
     shade+=.44*exp(-abs(dot(v,axis))*.22-across*.19);
    }
    light+=(.12*side+.23*smoothstep(.42,.95,side))*smoothstep(0.,16.,t)-.05;
    edge=.09*exp(-max(0.,min(t,height))*6.);
   }else if(piece==1){
    float gap=down>.01?wallGap(localP.xz):100.;
    shade=down*(.33+.46*exp(-gap*.085));
    // Limit the window highlight on broad horizontal faces.
    light=mix(light+.1*(1.-down)+.075*side,.32+.36*side,up);
    if(up>.5&&upperCount>0)shade+=.12*exp(-upperGap(localP.xz)*.14);
    edge=(1.-abs(N.y))*(.02+.20*exp(-abs(32.-height)*5.));
   }else{
    float stepH=mod(height+.002,32./${stairSteps}.);
    vec4 flight=flights[flightIndex];
    vec2 axis=(flight.zw-flight.xy)/max(length(flight.zw-flight.xy),.01);
    float riser=max(0.,-dot(axis,N.xz));
    shade=.24*exp(-stepH*2.)+.26*exp(-wallGap(localP.xz)*.22);
    light+=.38*up-.14-.16*riser-.18*down;
    edge=.19*exp(-abs(stepH-32./${stairSteps}.)*6.);
   }
   // Warm reflected light keeps colour in the occluded faces. The lit
   // edges roll towards ivory, leaving the middle tones distinctly yellow.
   float tone=light+edge-shade;
   if(piece!=2)tone-=.55*max(tone-.67,0.);
   vec3 value=mix(vec3(.44,.134,.013),vec3(.863,.469,.077),smoothstep(-.55,.18,tone));
   value=mix(value,vec3(1.,.72,.228),smoothstep(.08,.61,tone));
   value=mix(value,vec3(1.,.937,.69),smoothstep(.51,1.02,tone));
   value=mix(value,outgoingLight,.105);
   float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
   outgoingLight=value*(.977+.046*grain);
   #include <opaque_fragment>`)
 }
 function baseShadow(shader){
  shader.uniforms.rimEdges={value:loop(P).map(([a,b])=>new T.Vector4(a[0]-100,a[1],b[0]-a[0],b[1]-a[1]))}
  shader.vertexShader='varying vec2 table;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n table=vec2(position.x,-position.y);')
  shader.fragmentShader=`varying vec2 table;
   uniform vec4 rimEdges[8];
   float plateGap(vec2 q){
    float best=1.e6,side=1.;
    for(int i=0;i<8;i++){
     vec2 v=q-rimEdges[i].xy,d=rimEdges[i].zw;
     vec2 diff=v-d*clamp(dot(v,d)/dot(d,d),0.,1.);
     best=min(best,dot(diff,diff));side=min(side,d.x*v.y-d.y*v.x);
    }
    return side<0.?sqrt(best):0.;
   }
   `+shader.fragmentShader.replace('#include <tonemapping_fragment>',`
   float gap=plateGap(table);
   float mask=.55*exp(-gap*.67)+.26*exp(-gap*.13)+.24*exp(-plateGap(table-vec2(8.,3.))*.1);
   gl_FragColor.a=opacity*(mask+.10*gl_FragColor.a);
   #include <tonemapping_fragment>`)
 }
 function modelMaterial(color,opacity,photo){
  const mat=new T.MeshLambertMaterial({color,side:T.DoubleSide,transparent:opacity<1,opacity,depthWrite:opacity===1})
  if(photo){
   mat.userData.photo=photo
   mat.onBeforeCompile=color===0xffdb87?softButter:windowLight
  }
  return mat
 }
 function solid(geo,color,opacity,edge,body=true){
  const butter=body&&(concrete||active>=0)
  if(butter&&color!==homeColors[0]&&color!==peakColour&&color!==restraintColour)color=0xffdb87
  const mesh=new T.Mesh(geo,modelMaterial(color,opacity,butter?part:null))
  mesh.userData.part=part
  if(butter){
   mesh.userData.body=true
   mesh.receiveShadow=true
  }
  group.add(mesh)
  if(butter&&active<0&&!explode&&!spread)return
  const outline=new T.LineSegments(new T.EdgesGeometry(geo),new T.LineBasicMaterial({color:butter?0x775b37:edge}))
  if(butter)outline.userData.fade=[0,.59]
  group.add(outline)
 }
 const shape=p=>p.map(([x,y])=>new T.Vector2(x-100,-y))
 function prism(p,y,h,color,opacity,edge,holes=[],body=true){
  const profile=new T.Shape(shape(p))
  profile.holes=holes.map(q=>new T.Path(shape(q)))
  const geo=new T.ExtrudeGeometry(profile,{depth:h,bevelEnabled:false})
  geo.rotateX(-Math.PI/2);geo.translate(0,y,0)
  solid(geo,color,opacity,edge,body)
 }
 function landingGuard(r,i,top){
  const profiles=guardProfile(r,i).map(q=>new T.Shape(shape(q)))
  if(!profiles.length)return
  const geo=new T.ExtrudeGeometry(profiles,{depth:1/metre,bevelEnabled:false})
  geo.rotateX(-Math.PI/2);geo.translate(0,top,0)
  const panel=new T.Mesh(geo,modelMaterial(concrete?0xffdb87:0x999690,1,concrete?{kind:'Wall',level:i+1}:null))
  panel.name='landing-guard'
  panel.castShadow=panel.receiveShadow=true
  group.add(panel)
 }
 function ramp(r,h){
  const d=sub(r.to,r.from),run=len(d)
  // One non-indexed mesh per flight, with daylight between treads.
  const xyz=[],going=run/treads,drop=flightDrop(run)
  const faces=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,3,7,6,3,6,2,0,4,7,0,7,3,1,2,6,1,6,5]
  function strip(x0,x1,y0,y1,z0,z1,depth){
   const ring=[[x0,y0-depth],[x1,y1-depth],[x1,y1],[x0,y0]]
   for(const i of faces)xyz.push(...ring[i%4],i<4?z0:z1)
  }
  if(explode||spread){
   strip(0,run,.85,32,-r.width/2,r.width/2,.85)
  }else{
   for(let j=0;j<treads;j++){
    const y=(j+1)*riseHeight
    strip(j*going,(j+1)*going,y,y,-r.width/2,r.width/2,treadDepth)
   }
   // Single spine with a horizontal bearing at the lower landing.
   const x=run*drop/pitchRise,w=.075/metre
   strip(x,run,drop-treadDepth,pitchRise-treadDepth,-w,w,drop-treadDepth)
   strip(0,x,drop-treadDepth,drop-treadDepth,-w,w,drop-treadDepth)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.computeVertexNormals()
  geo.rotateY(-Math.atan2(d[1],d[0]))
  geo.translate(...point(r.from,h).toArray())
  const first=group.children.length
  solid(geo,concrete?0xa8a49d:0xb4d1ef,concrete?(explode?.68:1):.44,0x216bc2)
  if(concrete&&active<0){
   const mat=group.children[first].material
   mat.onBeforeCompile=windowLight
   mat.color.set(0xc8c8c8)
  }
 }
 function clearanceVolume(r,h,mini){
  const d=sub(r.to,r.from)
  const outline2D=new T.Shape(stairSpace(r).profile.map(([x,y])=>new T.Vector2(x,y)))
  const volume=new T.ExtrudeGeometry(outline2D,{depth:r.width,bevelEnabled:false})
  volume.translate(0,0,-r.width/2)
  volume.rotateY(-Math.atan2(d[1],d[0]))
  volume.translate(...point(r.from,h).toArray())
  const envelope=new T.Mesh(volume,new T.MeshBasicMaterial({
   color:0x65b0cb,transparent:true,opacity:mini?.22:.24,side:T.DoubleSide,depthWrite:false
  }))
  envelope.name='stair-clearance'
  const outline=new T.LineSegments(new T.EdgesGeometry(volume),new T.LineBasicMaterial({
   color:0x44879e,transparent:true,opacity:mini?.55:.8,depthWrite:false
  }))
  group.add(envelope,outline)
 }
 // Pick the cutout on the slab, not the sloping flight beneath it.
 function openingFrame(r,h,i,j,editing){
  const q=slabOpening(r)
  const shape2D=new T.ShapeGeometry(new T.Shape(shape(q)))
  shape2D.rotateX(-Math.PI/2);shape2D.translate(0,h+.12,0)
  const target=new T.Mesh(shape2D,new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false,depthWrite:false}))
  target.userData.part={kind:'Stair',level:i,index:j}
  target.name='stair-opening';group.add(target)
  wire([...q,q[0]].map(p=>point(p,h+.14)),editing?0x216bc2:0x593e27)
  const rim=group.children.at(-1)
  rim.name='opening-rim';rim.userData.part=target.userData.part
  rim.userData.fade=active<0?[0,1]:[1,1]
  if(editing){rim.material.depthTest=false;rim.material.depthWrite=false;rim.renderOrder=49;rim.material.transparent=true}
 }
 function knob(p,h,id,color){
  const mesh=new T.Mesh(new T.SphereGeometry(mode==='Services'?2.65:String(id).startsWith('move')?2.45:1.8,12,8),new T.MeshBasicMaterial({color,transparent:true,depthTest:false,depthWrite:false}))
  mesh.position.copy(point(p,h));mesh.renderOrder=50;mesh.userData.handle=String(id)
  group.add(mesh);handles.push({id:String(id),pos:mesh.position})
 }
 // One camera, one set of pickable parts. Each object belongs to its storey.
 let spread=0,target=0,transition=0,animated=[],labels=[]
 const gap=storeySpacing-32
 const centerY=()=>16*W.length+spread*gap*(W.length-1)/2
 function label(p,h,text,color){
  if(!document.createElement)return
  const el=document.createElement('span')
  el.className='areaTag';el.textContent=text;el.style.color=color
  host.append(el);labels.push({el,pos:point(p,h),level})
 }
 function projectLabels(){
  const width=host.clientWidth,height=host.clientHeight,seen=[]
  for(const {el,pos,level:n} of labels){
   const p=pos.clone();p.y+=gap*spread*n;p.project(camera)
   const u=(p.x+1)*width/2,v=(1-p.y)*height/2
   el.hidden=u<0||u>width||v<0||v>height
   if(el.hidden)continue
   const half=el.offsetWidth/2+6,x=clamp(u,half,width-half)
   const y0=clamp(v,88,height-44)
   const y=[0,-23,23,-46,46].map(d=>y0+d).find(y=>y>=80&&y<=height-34&&
    seen.every(([a,b,w])=>Math.abs(x-a)>half+w||Math.abs(y-b)>=21))??y0
   seen.push([x,y,half]);el.style.left=x+'px';el.style.top=y+'px'
  }
 }
 function motion(v){
  if(animated.length)renderer.shadowMap.needsUpdate=true
  deform(v,animated);invalidate()
 }
 function deform(v,list){
  for(const {obj,original,delta} of list){
   const pos=obj.geometry.attributes.position
   for(let n=0;n<pos.count;n++)pos.setXYZ(n,original[3*n]+v*delta[2*n],original[3*n+1],original[3*n+2]+v*delta[2*n+1])
   pos.needsUpdate=true
   if(obj.isMesh)obj.geometry.computeVertexNormals()
  }
 }
 function attachResponse(objects,n,base,list=animated){
  const response=storyResponse()
  if(!response)return
  for(const obj of objects){
   const pos=obj.geometry.attributes.position,original=pos.array.slice(),delta=[]
   for(let index=0;index<pos.count;index++){
    const p=[pos.getX(index)+100,pos.getZ(index)]
    const t=clamp((pos.getY(index)-base)/wallHeight,0,1)
    delta.push(...mul(mix(floorShift(n-1,p),floorShift(n,p),t),response.scale))
   }
   obj.frustumCulled=false
   list.push({obj,original,delta})
  }
 }
 function block(p,y,h,color,opacity=1){prism(p,y,h,color,opacity,0x777873,[],false)}
 function mark(p,y,color=homeColors[1]){
  const dot=new T.Mesh(new T.SphereGeometry(1.85,12,10),new T.MeshBasicMaterial({color}))
  dot.position.copy(point(p,y));group.add(dot)
 }
 // Cancel collinear internal edges, even where the stair cut subdivides one side.
 function inkPerimeter(cells,y,color,mini){
  const bins=new Map(),vertices=[],r=mini?.52:.265
  for(const cell of cells)for(const [a,b] of loop(cell)){
   let [x,z]=sub(b,a)
   const d=Math.hypot(x,z)
   if(d<.00001)continue
   const sign=(Math.abs(x)>Math.abs(z)?x:z)<0?-1:1
   x*=sign/d;z*=sign/d
   const h=x*a[1]-z*a[0]
   const key=[x,z,h].map(v=>Math.round(v*1e5)).join()
   if(!bins.has(key))bins.set(key,{x,z,h,ends:[]})
   bins.get(key).ends.push(x*a[0]+z*a[1],x*b[0]+z*b[1])
  }
  for(const {x,z,h,ends} of bins.values()){
   ends.sort((a,b)=>a-b)
   const p=(t,s)=>[x*t-z*(h+s)-100,y,z*t+x*(h+s)]
   for(let i=0;i<ends.length;i+=2){
    if(ends[i+1]-ends[i]<.001)continue
    const a=ends[i]-r*.62,b=ends[i+1]+r*.62
    vertices.push(...p(a,r),...p(a,-r),...p(b,r),...p(b,r),...p(a,-r),...p(b,-r))
   }
  }
  if(!vertices.length)return
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  const ink=new T.Mesh(geo,new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,depthWrite:false}))
  ink.name="ink-perimeter"
  ink.renderOrder=7;group.add(ink)
 }
 function trace(mat,j,view=false){
  mat.customProgramCacheKey=()=> 'trace'+j+view
  mat.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 sheet;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n sheet=position;')
   s.fragmentShader='varying vec3 sheet;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 q=sheet.xz;
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    float t=(q.x${j?'-':'+'}q.y)*.246+.012*sin(q.x*1.9)+.018*sin(q.y*.83);
    float w=clamp(fwidth(t),.015,.46);
    float hatch=1.-smoothstep(.04,.04+w*.7,abs(fract(t)-.5));
    outgoingLight*=.90+.18*grain;
    float pen=hatch*${view?'.23':'.64'};
    outgoingLight=mix(outgoingLight,${j?'vec3(.58,.024,.008)':'vec3(.024,.022,.018)'},pen);
    diffuseColor.a=min(1.,diffuseColor.a+pen*.46);
    #include <opaque_fragment>`)
  }
 }
 // Slight variation in marker pressure follows the slab when orbiting.
 function marker(shader){
  shader.vertexShader='varying vec2 paper;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n paper=position.xz;')
  shader.fragmentShader='varying vec2 paper;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   float stroke=dot(paper,vec2(.115,.065))+.018*sin(paper.y*.91);
   float feather=1.-smoothstep(.03,.12+fwidth(stroke),abs(fract(stroke)-.5));
   float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
   outgoingLight*=.965+.063*grain-.082*feather;
   #include <opaque_fragment>`)
 }
 function pen(points,color,r=.48){
  // Straight strokes need only two end rings, including stair cut marks.
  if(points.length===2){
   const [a,b]=points,axis=b.clone().sub(a),length=axis.length()
   if(length<1e-6)return
   const stroke=new T.Mesh(new T.CylinderGeometry(r,r,length,6),new T.MeshBasicMaterial({color}))
   stroke.position.lerpVectors(a,b,.5)
   stroke.quaternion.setFromUnitVectors(new V(0,1,0),axis.normalize())
   group.add(stroke)
   return
  }
  const path=new T.CurvePath()
  for(let i=1;i<points.length;i++)path.add(new T.LineCurve3(points[i-1],points[i]))
  const stroke=new T.Mesh(new T.TubeGeometry(path,Math.max(2,points.length*4),r,6,false),new T.MeshBasicMaterial({color}))
  group.add(stroke)
 }

 function foam(p,y,bad=false){
  const mat=new T.MeshLambertMaterial({color:bad?0xf66535:0x59baff})
  mat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
    float pores=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    outgoingLight*=.81+.32*pores;
    #include <opaque_fragment>`)}
  const obj=new T.Mesh(new T.BoxGeometry(5,32,5),mat)
  obj.position.copy(point(p,y+16));obj.userData.part=part;obj.castShadow=true;group.add(obj)
 }
 function stairInk(r,y,mini){
  const q=slabOpening(r)
  for(const [a,b] of loop(q)){
   const d=sub(b,a),s=.75/Math.max(1,len(d))
   pen([point(mix(a,b,-s),y+.38),point(mix(a,b,1+s),y+.38)],0x211e1c,mini?.56:.34)
  }
 }
 function overlay(n,y,fl,active,mini=false){
  const top=y+32,wall=fl.wall,selected=n===level
  if(active===0){
   wire([...P,P[0]].map(p=>point(p,top)),0x787673,true)
   if(selected)for(const [a,b] of edges(wall)){
    const weight=axisProjection(a,b,loadCase)
    pen([point(a,top+.3),point(b,top+.3)],weight>.25?homeColors[0]:0x999792,.19+.42*weight)
   }
   if(n===W.length-1)for(const sign of [-1,1]){
    const z=sign*24,d=loadCase==='T'?sign:1
    const tip=(x,b)=>point(loadCase==='Z'?[100+z+b,x]:[100+d*x,z+b],top+9)
    pen([tip(-28,0),tip(28,0)],homeColors[1],mini?.75:.48)
    pen([tip(19,-4),tip(28,0),tip(19,4)],homeColors[1],mini?.75:.48)
   }
  }
  if(active===1&&results.service){
   const nodes=results.service.surfaces[n],peak=gravityPeak(),vertical=gravityScale()/metre
   const geo=new T.BufferGeometry(),pts=[],cols=[]
   const paper=new T.Color(0xffefbc),ink=new T.Color(homeColors[1]),shade=new T.Color()
   let worst=nodes[0]
   for(const [x,z,d] of nodes){
    pts.push(x/metre,top+vertical*d,z/metre)
    cols.push(...shade.copy(paper).lerp(ink,Math.abs(d)/peak).toArray())
    if(Math.abs(d)>Math.abs(worst[2]))worst=[x,z,d]
   }
   // Extrude just the exposed edges of the displaced mesh, including openings.
   const boundary=new Map()
   for(let i=0;i<nodes.length;i++){
    const j=i%3===2?i-2:i+1
    const [x,z]=nodes[i],[u,v]=nodes[j]
    const key=x<u||x===u&&z<v?[x,z,u,v].join():[u,v,x,z].join()
    if(boundary.has(key))boundary.delete(key)
    else boundary.set(key,[i,j])
   }
   for(const [i,j] of boundary.values())for(const k of [i,j,~j,i,~j,~i]){
    const a=3*(k<0?~k:k)
    pts.push(pts[a],pts[a+1]-(k<0?slabDepth:0),pts[a+2])
    cols.push(cols[a]*.81,cols[a+1]*.81,cols[a+2]*.81)
   }
   geo.setAttribute('position',new T.Float32BufferAttribute(pts,3))
   geo.setAttribute('color',new T.Float32BufferAttribute(cols,3))
   geo.computeVertexNormals()
   const surface=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
   surface.material.onBeforeCompile=marker
   surface.castShadow=true;surface.name='gravity-slab';surface.userData.part={kind:'Floor',level:n};group.add(surface)
   wire([...P,P[0]].map(p=>point(p,top)),0x555555,true)
   mark([100+worst[0]/metre,worst[1]/metre],top+vertical*worst[2])
  }
  if(active===0){
   if(n)for(const poly of overlapAreas(wall,W[n-1])){
    const first=group.children.length
    block(poly,y-slabDepth,slabDepth,homeColors[0],.65)
    for(const obj of group.children.slice(first))obj.userData.bridge=true
   }
  }
  if(active===2){
   if(n<W.length-1)fl.stairs.forEach(r=>{
    clearanceVolume(r,y,mini)
    stairInk(r,top,mini)
   })
   // Trace the folded support on the plate it carries.
   const trace=wallOutline(wall)
   const ink=new T.ShapeGeometry(new T.Shape(shape(trace)))
   ink.rotateX(-Math.PI/2);ink.translate(0,top+.15,0)
   const line=new T.Mesh(ink,new T.MeshBasicMaterial({color:0x302e2a,side:T.DoubleSide}))
   line.name='support-trace';group.add(line)
   if(mini){
    wire([...P,P[0]].map(q=>point(q,top+.1)),0xb39865)
   }
   fl.shafts.forEach((p,j)=>{
    const bad=shaftIssue(n,j),c=bad?0xd35a25:0x3999d9
    part={kind:'Services',level:n,index:j}
    foam(p,y,bad)
    part=null
    if(n){
     const below=state.floors[n-1].shafts[j]
     if(shaftOffset(n,j))wire([point(below,y),point(p,y)],c,true)
     wire([point(below,y-1),point(below,y)],c,true)
     group.children.at(-1).userData.shaftLink=true
    }
   })
  }
  if(active===3){
   homes(wall).forEach((q,j)=>{
    part={kind:'Floor',level:n}
    const start=group.children.length
    const holes=n?state.floors[n-1].stairs.map(slabOpening).filter(slot=>slot.every(p=>inside(p,loop(q)))):[]
    prism(q,y+.06,.23,homeTints[j],mini?.94:selected?.91:.20,homeColors[j],holes,false)
    trace(group.children[start].material,j);group.children[start].renderOrder=mini?0:selected?5:0
    if(mini||selected)inkPerimeter([q,...holes],y+.36,homeColors[j],mini)
    group.children[start+1].userData.fade=mini?[.52,.52]:selected?[.7,.7]:[.13,.13]
    part=null
   })
   if(n&&(mini||selected))state.floors[n-1].stairs.forEach(r=>stairInk(r,y,mini))
   if(selected&&!mini)foldInfo().forEach(({bend,cut,width,delta},j)=>{
    const c=homeColors[j],h=y+wallHeight
    wire(cut.map(p=>point(p,h)),c,true)
    label(mix(...cut,.36),h+3,[j?'B':'A',bend,width.toFixed(2)+' m',delta].filter(Boolean).join(' · '),c)
   })
  }
  if(active>=4){
   const external=active===5,h=y+(external?eyeHeight:.055)
   if(selected)fl.shafts.forEach((p,j)=>foam(p,y))
   if(!selected)return
   if(n)state.floors[n-1].stairs.forEach(r=>stairInk(r,y,mini))
   sight.forEach((v,j)=>{
    if(!v)return
    const {eye,fan}=v,c=homeColors[j],vertices=[]
    if(!external){
     // Clip once in plan. Reuse the same cells in the study and the tile.
     for(const cell of v.cells)for(let k=2;k<cell.length;k++){
      for(const q of [cell[0],cell[k-1],cell[k]])vertices.push(q[0]-100,h,q[1])
     }
    }
    // Use the actual ray hits. Only the outside shell of adjacent
    // triangles is stroked, so the fan has no internal spokes.
    inkPerimeter(external?fan.filter(f=>f.open).map(f=>[eye,f.p,f.r]):v.cells,h+.105,c,mini)
    if(external){
     // Draw each complete clear sector, with a small arc at the eye.
     const arc=[],radius=mini?8:10
     for(const {p,r,open,a,b} of fan){
      if(!open)continue
      for(const q of [eye,p,r])vertices.push(...point(q,h).toArray())
      const at=t=>{
       const d=[Math.cos(t),Math.sin(t)],end=add(eye,mul(d,500))
       return point(add(eye,mul(d,Math.min(radius,500*hit(eye,end,p,r)))),h+.18)
      }
      const count=Math.ceil((b-a)*16)
      for(let k=0;k<count;k++)arc.push(at(a+(b-a)*k/count),at(a+(b-a)*(k+1)/count))
     }
     if(arc.length){
      const line=new T.LineSegments(new T.BufferGeometry().setFromPoints(arc),new T.LineBasicMaterial({color:c,transparent:true,depthWrite:false}))
      line.renderOrder=7;group.add(line)
     }
    }
    if(vertices.length){
     const geo=new T.BufferGeometry()
     geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
     const surface=new T.Mesh(geo,new T.MeshBasicMaterial({color:homeTints[j],side:T.DoubleSide,transparent:true,opacity:external?.32:.81,depthWrite:false}));trace(surface.material,j,external)
     surface.renderOrder=6;surface.name=external?'clear-view':'isovist'
     group.add(surface)
    }

    {
     mark(eye,h,0xffffff)
     const pin=group.children.at(-1)
     pin.scale.setScalar(2.15);pin.material.transparent=true;pin.material.depthTest=false;pin.renderOrder=7
     mark(eye,h,c)
     const core=group.children.at(-1)
     core.scale.setScalar(1.35);core.material.transparent=true;core.material.depthTest=false;core.renderOrder=8
    }
    if(!mini)label(eye,h+8,(j?'B  ':'A  ')+sightText(v,external),c)
   })
  }
 }
 // Apply separation as a rigid translation, keeping stairs and treads intact.
 function pose(value){
  if(active>=0||concrete){
   renderer.shadowMap.needsUpdate=true
   host.style.setProperty?.('--studio',String(1-.55*value))
  }
  const dy=(value-spread)*gap*(W.length-1)/2
  camera.position.y+=dy;orbit.target.y+=dy;spread=value
  for(const obj of group.children){
   const data=obj.userData
   if(data.layer!=null){
    obj.position.y=data.rest+(data.layer+(data.landing?1:0))*gap*value
    if(data.shaftLink){
     obj.scale.y=1+value*gap
     obj.position.y-=data.layer*32*value*gap
    }
    if(data.opening){
     obj.scale.y=1+value*gap/eyeHeight
     obj.position.y-=data.opening*(obj.scale.y-1)
    }
    if(data.bridge){
     obj.scale.y=1+value*gap/slabDepth
     obj.position.y-=data.layer*32*(obj.scale.y-1)
    }
   }
   if(data.fade){
    const [a,b]=data.fade,opacity=a+(b-a)*value
    obj.material.opacity=opacity;obj.visible=opacity>.001
    obj.material.transparent=opacity<1||!!data.handle||obj.name==='opening-rim'
    obj.material.depthWrite=!obj.material.transparent
    if(data.body)obj.castShadow=opacity>=.95
   }
   if(data.guide)obj.scale.y=1+value*gap*(W.length-1)/(32*W.length)
  }
  camera.updateMatrixWorld(true);size()
 }
 function transitionTo(next){
  if(next===target)return
  target=next
  const ticket=++transition,from=spread
  if(!window.document||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){pose(next);if(!next)rebuild();return}
  let start
  function tick(time){
   if(ticket!==transition)return
   start??=time
   const t=Number.isFinite(time)?Math.min(1,(time-start)/(540*Math.max(.3,Math.abs(next-from)))):1
   pose(from+(next-from)*t*t*(3-2*t))
   if(t<1)requestAnimationFrame(tick)
   else if(!next)rebuild()
  }
  requestAnimationFrame(tick)
 }
 // Retain solid meshes and their edges across edits. Never reuse the
 // deformed buffers of a solved stability study for an unloaded model.
 let pieces=new Map(),layoutKey=''
 function rebuild(){
  if(!last){fit(true);last=String(W.length)}
  else if(last!==String(W.length)){
   const dy=(W.length-Number(last))*(32+gap*spread)/2
   camera.position.y+=dy;orbit.target.y+=dy;last=String(W.length)
  }
  const plain=active<0,shadows=!plain||concrete
  sky.intensity=shadows?1.63:3.1
  sky.color.set(shadows?0xfff9ef:0xffffff)
  sky.groundColor.set(shadows?0xffe4c9:0xf4f4f4)
  sun.intensity=shadows?1.77:1.15
  sun.color.set(shadows?0xfff0d9:0xffffff)
  if(shadows)sun.position.set(-415,310,-125)
  else sun.position.set(-315,465,55)
  fill.intensity=shadows?1.07:0
  host.classList?.toggle('studio',shadows)
  renderer.shadowMap.enabled=shadows
  renderer.shadowMap.needsUpdate=shadows
  const layout=JSON.stringify([active,level,concrete,explode,!!spread,P,W.length])
  const reuse=layout===layoutKey&&!animated.length&&!(active===0&&results[loadCase])
  layoutKey=layout
  const previous=pieces,discard=new Set(group.children)
  pieces=new Map()
  function piece(name,shapeKey,build){
   const key=JSON.stringify(shapeKey)
   const old=reuse&&previous.get(name)
   if(old&&old.key===key){
    for(const obj of old.objects){
     discard.delete(obj)
     obj.position.y=obj.userData.rest??obj.position.y
     group.add(obj)
    }
    pieces.set(name,old)
   }else{
    const first=group.children.length
    build()
    pieces.set(name,{key,objects:group.children.slice(first)})
   }
  }
  for(const {el} of labels)el.remove()
  group.clear();handles=[];labels=[];animated=[];part=null
  piece('base',null,()=>{
   if(shadows){
    // Feather the tabletop shadow analytically, avoiding a second render pass.
    const ground=new T.Mesh(new T.PlaneGeometry(360,220),new T.ShadowMaterial())
    ground.material.onBeforeCompile=baseShadow
    ground.rotation.x=-Math.PI/2;ground.position.y=-slabDepth-.12;ground.receiveShadow=true
    ground.userData.fade=[active===2?.11:.32,0];group.add(ground)
    ground.material.color.set(0x694928)
   }
   // Top of the omitted cellar. This display plate stays outside the shell mesh.
   part={kind:'Base',level:0}
   const baseIndex=group.children.length
   prism(P,-slabDepth,slabDepth,0xffdb87,1,0xb39865)
   const basePlate=group.children[baseIndex]
   basePlate.name='base-plate'
   const baseAlpha=active===2?.45:active===3?.38:active===1?.32:1
   basePlate.userData.fade=[baseAlpha,baseAlpha]
   part=null
   if(explode||spread)for(const p of P){
    wire([point(p,0),point(p,W.length*32)],0xc7c7c7,true)
    Object.assign(group.children.at(-1).userData,{fade:[0,.55],guide:true})
   }
  })
  W.forEach((p,i)=>{
   const first=group.children.length,base=i*32,fl=state.floors[i],top=base+32,selected=i===level
   const ramps=i<W.length-1?fl.stairs:[]
   const slots=ramps.map(slabOpening)
   const issue=active===0&&planIssue()
   const hot=active===0&&(issue?issue.startsWith('L'+(i+1)+' '):storyResponse()?.worst===i)
   const tint=hot?(issue?restraintColour:peakColour):null
   part={kind:'Floor',level:i}
   piece('floor'+i,slots,()=>prism(P,top-slabDepth,slabDepth,plain&&concrete?0x8a8781:0xeae9e5,1,0xbcbcbc,slots))
   // The gravity field itself is the opaque slab when solved. In the
   // spatial studies cut back the upper slabs to reveal the selected level.
   const cut=active>=3,solidStudy=active===0||active===1
   const slab=solidStudy?(active===1&&results.service?0:1):active===2?.46:i<level?1:.085
   group.children[first].userData.fade=plain?[concrete?1:.42,.16]:[slab,slab]
   const wallStart=group.children.length
   part={kind:'Wall',level:i}
   piece('wall'+i,[p,tint],()=>prism(wallOutline(p),base,wallHeight,tint?tint:plain&&concrete?0x7c7973:0x999690,1,0x9a9a9a))
   const alpha=solidStudy?1:cut&&selected?.46:active===2?0:.10
   if(active===4&&selected)group.children[wallStart].renderOrder=7
   group.children[wallStart].userData.fade=plain?[concrete?1:.78,selected?.58:.34]:[alpha,alpha]
   if(active===0)attachResponse(group.children.slice(first),i,base)
   if(!plain)for(const j of [1,3]){
    const edge=solidStudy?0:active===2?(j===1?.55:0):selected&&j===3?.40:.12
    group.children[first+j].userData.fade=[edge,edge]
   }
   if(plain&&!concrete){
    const pts=[],colors=[],segments=edges(p)
    for(const [u,v] of loop(P))for(let j=0;j<24;j++){
     const q=mix(u,v,j/24),reach=Math.min(...segments.map(e=>dist(q,...e)))
     pts.push(point(q,top+.14))
     colors.push(...new T.Color(0x0e7c86).lerp(new T.Color(0xd06a3c),clamp((reach-24)/36,0,1)).toArray())
    }
    const geo=new T.BufferGeometry().setFromPoints(pts)
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    group.add(new T.LineLoop(geo,new T.LineBasicMaterial({vertexColors:true})))
   }
   ramps.forEach((r,index)=>{
    part={kind:'Stair',level:i,index}
    const a=group.children.length
    piece('flight'+i+':'+index,r,()=>ramp(r,base))
    if(active===0)attachResponse(group.children.slice(a),i,base)
    const stairAlpha=active===2?0:solidStudy?1:selected?.72:.065
    group.children[a].userData.fade=plain?[concrete?1:.44,concrete?.68:.44]:[stairAlpha,stairAlpha]
    if(!plain)group.children[a+1].userData.fade=[stairAlpha===1||!stairAlpha?0:.04,stairAlpha===1||!stairAlpha?0:.04]
    if((plain&&explode)||(active!==2&&mode==='Stair'&&selected)){
     openingFrame(r,top,i,index,selected&&mode==='Stair')
    }
   })
   part=null
   if(plain&&!explode&&!spread&&ramps.length)piece('guards'+i,[ramps,W[i+1]],()=>{
    ramps.forEach(r=>landingGuard(r,i,top))
   })
   if(!plain)overlay(i,base,fl,active)
   if((mode==="Services"?i===W.length-1:selected)&&(explode||!plain)){
    const a=group.children.length
    if(mode==='Wall'){
     wire(p.map(q=>point(q,base+wallHeight+.2)),0x216bc2)
     p.forEach((q,j)=>knob(q,base+wallHeight,j,0x216bc2))
    }
    if(mode==='Slab'){
     const slabY=baseSelected?0:top
     wire([...P,P[0]].map(q=>point(q,slabY+.15)),0x216bc2)
     for(const j of [1,2,5,6])knob(P[j],slabY,'edge'+j,0x216bc2)
    }else if(mode==='Wall'&&active===1&&!explode){
     for(const j of [1,2,5,6])knob(P[j],top,'edge'+j,0x216bc2)
    }
    if(mode==='Stair')ramps.forEach((r,j)=>{
     for(const [key,p] of Object.entries(openingHandles(r,j))){
      knob(p,top+.14,key+j,key==='move'?0x124f98:0x216bc2)
     }
    })
    if(mode==='Services')fl.shafts.forEach((p,j)=>knob(p,base+32.5,j,0x105d9b))
    if(mode==='View')sight.forEach((v,j)=>{if(v)knob(v.eye,base+(active===4?.6:eyeHeight),j,homeColors[j])})
    if(plain)for(const obj of group.children.slice(a))obj.userData.fade=[0,1]
   }
   for(const obj of group.children.slice(first)){
    // In the floor study each landing travels with its occupied storey.
    const moveUp=active===4&&obj.userData.part?.kind==='Floor'&&i<W.length-1
    Object.assign(obj.userData,{layer:i,rest:obj.position.y,landing:moveUp})
   }
  })
  for(const obj of discard){obj.geometry.dispose();obj.material.dispose()}
  pose(spread);transitionTo(+explode)
  if(active===0)motion(drag?0:studyMotion())
 }

 // Render only changed studies in the main WebGL drawing buffer. Each button
 // keeps the last pixels in a small 2D canvas, with no extra WebGL context.
 const mass=group,miniCamera=new T.OrthographicCamera(-150,150,150,-150,.1,2000),pending=new Set()
 const previews=renderer.setScissorTest&&document.createElement?tiles.map((svg,i)=>{
  const el=document.createElement('canvas'),ctx=el.getContext('2d')
  const button=svg.parentElement,legend=document.createElement('span')
  legend.className='readout';el.setAttribute('aria-hidden','true')
  button.append(el,legend)
  return {el,ctx,legend,button,i}
 }):[]
 let painted=false,enabled=previews.length===6&&previews.every(t=>t.ctx)
 function refresh(){
  if(!enabled)return false
  const body=JSON.stringify([P,W,state.floors.map(f=>f.stairs)])
  const shafts=JSON.stringify(state.floors.map(f=>f.shafts))
  const keys=[loadCase+level,'',shafts,level,sightKey,sightKey]
  const pair=(a,b)=>'<b>A '+a+'</b><b>B '+b+'</b>'
  for(const t of previews){
   const i=t.i,key=i>=4?sightKey:body+'|'+keys[i],solution=i===0?results[loadCase]:i===1?results.service:null
   if(t.key===key&&solution===t.solution)continue
   t.key=key;t.solution=solution
   if(i===3)t.legend.innerHTML=W.map((wall,n)=>{
    const [a,b]=homes(wall).map(q=>(area2D(q)*metre**2).toFixed(1))
    return '<span'+(level===n?' class="current"':'')+'>L'+(n+1)+' · m²'+pair(a,b)+'</span>'
   }).join('')
   else if(i>=4)t.legend.innerHTML='<span>L'+(level+1)+' '+pair(...sight.map(v=>sightText(v,i===5)))+'</span>'
   pending.add(t)
  }
  queuePreviews()
  return true
 }
 function queuePreviews(){
  if(painted&&enabled&&pending.size)invalidate()
 }
 if(enabled){
  const watch=new ResizeObserver(entries=>{
   for(const {target} of entries){
    const t=previews.find(item=>item.el===target)
    if(t&&(target.clientWidth!==t.w||target.clientHeight!==t.h))pending.add(t)
   }
   queuePreviews()
  })
  for(const t of previews){t.button.classList.add('studioTile');watch.observe(t.el)}
 }
 function thumbnail(i){
  const issue=i===0&&planIssue(),worst=i===0&&storyResponse()?.worst
  const offsets=[]
  for(const obj of mass.children){
   const d=obj.userData
   if(!d.body)continue
   const kind=d.part.kind,base=kind==='Base',n=base?0:d.layer,selected=n===level
   let alpha=1
   if(i===1&&results.service&&kind==='Floor')continue
   if(i===1&&base)alpha=.27
   if(i===2)alpha=(base||kind==='Floor')?.48:0
   if(i===3)alpha=kind==='Wall'?.56:kind==='Stair'?.12:.12
   if(i>=4){
    // The selected slab masks the lower flights except at its openings.
    const incoming=kind==='Stair'&&n===level-1
    if(base?level!==0:kind==='Floor'?n!==level-1:!selected&&!incoming)continue
    if(kind==='Stair'){
     const [a,b,c,end]=stairBox(state.floors[n].stairs[d.part.index])
     const lines=[]
     for(let j=0;j<treads;j++){
      const y=n*32+(j+1)*riseHeight+.025
      lines.push(point(mix(a,b,j/treads),y),point(mix(end,c,j/treads),y))
     }
     group.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(lines),
      new T.LineBasicMaterial({color:0x916735,transparent:true,opacity:.65})))
    }
    alpha=1
   }
   if(!alpha)continue
   const mat=obj.material.clone()
   mat.onBeforeCompile=windowLight;mat.opacity=alpha;mat.transparent=alpha<1;mat.depthWrite=alpha===1
   mat.color.set(i===0&&kind==='Wall'&&(issue?issue.startsWith('L'+(n+1)+' '):worst===n)?(issue?restraintColour:peakColour):0xffdb87)
   const warped=animated.find(a=>a.obj===obj)
   const own=!base&&(!!warped||i===0&&!!results[loadCase])
   const m=new T.Mesh(own?obj.geometry.clone():obj.geometry,mat)
   if(warped){m.geometry.attributes.position.array.set(warped.original);m.geometry.computeVertexNormals()}
   if(i===3)m.position.y=n*25
   m.userData.borrowed=!own
   m.castShadow=alpha===1;m.receiveShadow=true
   if(i===0&&own)attachResponse([m],n,n*32,offsets)
   group.add(m)
  }
  if(offsets.length)deform(1,offsets)
  W.forEach((_,n)=>overlay(n,(i===3?57:32)*n,state.floors[n],i,true))
  for(const m of group.children){
   if(m.userData.fade){
    const a=m.userData.fade[0]
    m.material.opacity=a;m.material.transparent=a<1;m.material.depthWrite=a===1
   }
  }
 }
 function drawPreviews(){
  if(!enabled||!pending.size||!canvas.width||!canvas.height)return
  const ratio=renderer.getPixelRatio(),vp=renderer.getViewport(new T.Vector4())
  const savedPart=part
  group=new T.Group();mass.visible=false;scene.add(group)
  renderer.setScissorTest(true)
  function releaseTile(){
   for(const m of group.children){
    if(!m.userData.borrowed)m.geometry.dispose()
    m.material.dispose()
   }
   group.clear()
  }
  try{
   for(const t of [...pending]){
    const {el,ctx,i}=t
    pending.delete(t)
    t.w=el.clientWidth;t.h=el.clientHeight
    if(!t.w||!t.h)continue
    const scale=Math.min(ratio,420/t.w,320/t.h,canvas.width/t.w,canvas.height/t.h)
    const w=Math.max(1,Math.floor(t.w*scale)),h=Math.max(1,Math.floor(t.h*scale))
    if(el.width!==w)el.width=w
    if(el.height!==h)el.height=h
    const asp=w/h,tilt=[.24,.32,.40,.33][i]||0
    const half=i>=4?Math.max(110/asp,(H+5)*1.19):Math.max(116/asp,i===3?28.5*W.length+22:16*W.length+18+Math.min(tilt,1)*65)
    const centre=i===3?(W.length-1)*28.5+9:16*W.length
    Object.assign(miniCamera,{left:-half*asp,right:half*asp,top:half,bottom:-half,zoom:1})
    miniCamera.up.set(0,i>=4?0:1,i>=4?-1:0)
    if(i>=4)miniCamera.position.set(0,540,0)
    else miniCamera.position.set(i===3?-.44:-.78,tilt,.86).normalize().multiplyScalar(540)
    miniCamera.position.y+=centre;miniCamera.lookAt(0,centre,0);miniCamera.updateProjectionMatrix()
    thumbnail(i)
    renderer.setViewport(0,0,w/ratio,h/ratio);renderer.setScissor(0,0,w/ratio,h/ratio)
    renderer.shadowMap.needsUpdate=true
    renderer.render(scene,miniCamera)
    ctx.clearRect(0,0,w,h);ctx.drawImage(canvas,0,canvas.height-h,w,h,0,0,w,h)
    releaseTile()
    // Set insertion order gives each changed view a turn during a long drag.
    if(drag)break
   }
  }catch(error){
   console.warn('Using plan previews',error)
   enabled=false;pending.clear()
   for(const t of previews)t.button.classList.remove('studioTile')
   diagrams()
  }finally{
   releaseTile();scene.remove(group);group=mass;mass.visible=true;part=savedPart
   renderer.setScissorTest(false);renderer.setViewport(vp);renderer.shadowMap.needsUpdate=true
  }
 }
 function pick(e){
  const r=canvas.getBoundingClientRect()
  let best=null,limit=16
  for(const handle of handles){
   const p=handle.pos.clone().project(camera)
   const distance=Math.hypot((p.x+1)*r.width/2+r.left-e.clientX,(1-p.y)*r.height/2+r.top-e.clientY)
   if(distance<limit){best=handle;limit=distance}
  }
  return best
 }
 function objectAt(e){
  const r=canvas.getBoundingClientRect()
  ray.setFromCamera(new T.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),camera)
  group.updateMatrixWorld(true)
  const hits=ray.intersectObjects(group.children.filter(o=>o.visible&&o.userData.part&&!(explode&&o.userData.body&&o.userData.part.kind==='Stair')),false)
  // Thin transparent plates should not swallow a click on a flight or wall.
  const front=hits[0]?.object.userData.part
  const priority=active===2?hits.find(h=>h.object.userData.part.kind==='Services'):
   hits.find(h=>h.object.name==='opening-rim'||h.object.name==='stair-opening')
  const hit=priority||hits.find(h=>h.object.userData.part.level===front.level&&!['Floor','Base'].includes(h.object.userData.part.kind))
  const piece=hit?.object.userData.part||front
  if(piece?.kind==='Base')return {kind:'Floor',level:0,base:true}
  if(active>=4&&piece?.kind==='Floor')return {...piece,level:Math.min(W.length-1,piece.level+1)}
  if(piece?.kind!=='Wall')return piece
  const q=[hit.point.x+100,hit.point.z]
  const distances=edges(W[piece.level]).map(segment=>dist(q,...segment))
  return {...piece,index:distances.indexOf(Math.min(...distances))}
 }
 function hitPlane(e){
  const r=canvas.getBoundingClientRect()
  ray.setFromCamera(new T.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),camera)
  const p=ray.ray.intersectPlane(plane,new V())
  return p&&[p.x,p.z]
 }
 host.addEventListener('dblclick',()=>{if(!explode&&active<0)fit(true)})
 canvas.addEventListener('pointerdown',e=>{
  if(gesture){e.stopPropagation();return}
  if(e.button!==0||spread!==target)return
  if(!explode&&active<0&&!history.length&&navigated)return
  const handle=pick(e)
  if(!handle){
   clickStart={x:e.clientX,y:e.clientY,id:e.pointerId,part:objectAt(e)}
   return
  }
  clickStart=null
  e.stopPropagation();e.preventDefault()
  const id=handle.id
  if(mode==='Wall'&&!id.startsWith('edge'))joint=+id
  if(mode==='Stair')side=+id.at(-1)
  if(mode==='Services'||mode==='View')side=+id
  plane.constant=-handle.pos.y
  gesture=drag={id,pointer:e.pointerId,before:impactKeys(),origin:hitPlane(e),start:structuredClone(state)}
  orbit.enabled=false;host.setPointerCapture(e.pointerId)
 },true)
 host.addEventListener('pointermove',e=>{
  if(clickStart&&Math.hypot(e.clientX-clickStart.x,e.clientY-clickStart.y)>5){clickStart=null;usedNavigation()}
  if(!gesture){canvas.style.cursor=(explode||active>=0)&&(pick(e)||objectAt(e))?'pointer':'grab';return}
  if(e.pointerId!==gesture.pointer)return
  const p=hitPlane(e)
  if(!p||!gesture.origin)return
  const d=sub(p,gesture.origin)
  if(!gesture.changed&&len(d)<.25)return
  gesture.changed=true
  gesture.delta=d
  invalidate()
 })
 function applyGesture(){
  if(!gesture?.delta)return false
  const {id,delta,start}=gesture
  gesture.delta=null
  move(id,delta,start,false)
  return true
 }
 function release(e){
  if(clickStart?.id===e.pointerId){
   const start=clickStart;clickStart=null
   if(e.type==='pointerup'&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<6)choosePart(start.part,e)
  }
  if(!gesture||gesture.pointer!==e.pointerId)return
  const {changed,id}=gesture
  applyGesture()
  finishDrag();gesture=null;orbit.enabled=true
  if(!changed&&e.type==='pointerup'){
   const kind=id.startsWith('edge')||mode==='Slab'?'Floor':mode
   choosePart({kind,level,base:baseSelected,index:kind==='Wall'?Math.max(0,joint-1):side},e)
  }else{controls();render()}
 }
 for(const event of ['pointerup','pointercancel','lostpointercapture'])host.addEventListener(event,release)
 return {rebuild,fit,motion,refresh}
}
