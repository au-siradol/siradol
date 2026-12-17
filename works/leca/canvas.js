// Software depth buffer for browsers without WebGL. Redraw only on changes.
function canvasRenderer(T,canvas){
  const ctx=canvas.getContext('2d');
  let last='',W,H;
  return {
    setPixelRatio(){},
    setSize(w,h){
      const scale=Math.min(1,1000/Math.max(w,h));
      W=canvas.width=Math.max(1,Math.round(w*scale));
      H=canvas.height=Math.max(1,Math.round(h*scale));
      last='';
    },
    setAnimationLoop(f){
      function tick(time){f(time);requestAnimationFrame(tick)}
      requestAnimationFrame(tick);
    },
    render(scene,camera){
      camera.updateMatrixWorld();scene.updateMatrixWorld();
      const clip=this.clippingPlanes[0];
      const state=[camera.projectionMatrix.elements,camera.matrixWorldInverse.elements,clip?.constant];
      scene.traverseVisible(o=>state.push(o.id,o.position.y,o.material?.color.getHex()));
      const key=state.join(',');
      if(key===last)return;
      last=key;
      const img=ctx.createImageData(W,H),pixels=img.data,Z=new Float32Array(W*H).fill(2);
      pixels.fill(255);
      let overlay,weight=1;const weights=new Float32Array(W*H);
      function dot(x,y,z,c){
        x=Math.round(x);y=Math.round(y);
        if(x<0||x>=W||y<0||y>=H)return;
        const j=x+y*W;
        if(overlay){
          if(!overlay.mask[j]&&x+1<W&&y+1<H){
            // The projected promenade needs continuous coverage at reduced size.
            pixels.set([c>>16,(c>>8)&255,c&255,255],4*(j+1));
            pixels.set([c>>16,(c>>8)&255,c&255,255],4*(j+W));
          }
          if(overlay.mask[j])return;
          overlay.mask[j]=1;
          for(let k=0;k<3;k++)pixels[4*j+k]+=overlay.alpha*(((c>>>(16-8*k))&255)-pixels[4*j+k]);
          return;
        }
        if(z>Z[j])return;
        weights[j]=weight;Z[j]=z;pixels[4*j]=c>>>16;pixels[4*j+1]=(c>>8)&255;pixels[4*j+2]=c&255;
      }
      const tint=new T.Color();
      const ramp=new Uint32Array(513);
      // One projected pixel of depth tolerance keeps pale edges continuous.
      const bias=camera.isPerspectiveCamera?.038/H:
        (camera.top-camera.bottom)/(camera.zoom*H*(camera.far-camera.near));
      for(const pass of [0,1,2,3])scene.traverseVisible(o=>{
        const edge=pass%2===1;
        if(edge?!o.isLineSegments:!o.isMesh)return;
        if((o.material.depthTest===false)!==(pass>=2))return;
        if(pass>=2)overlay={mask:new Uint8Array(W*H),alpha:o.material.opacity};
        const g=o.geometry,color=o.material.color.getHex();if(edge)weight=0;
        if(g.attributes.color)for(let j=0;j<=512;j++)ramp[j]=tint.copy(o.material.color).multiplyScalar(j/256).getHex();
        const edgeBias=o.parent===scene?0:bias;
        const verts=Array.from({length:g.attributes.position.count},(_,i)=>{
          const v=new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(o.matrixWorld);
          const dist=clip?clip.distanceToPoint(v):1;
          return {v:v.applyMatrix4(camera.matrixWorldInverse),dist,shade:g.attributes.color?.getX(i)??1};
        });
        let indices=g.index?g.index.array:verts.map((_,i)=>i);

        // Clip primitives at eye level before perspective division.
        if(camera.isPerspectiveCamera){
          const near=-camera.near,output=[],size=edge?2:3;
          for(let i=0;i<indices.length;i+=size){
            const polygon=[];
            for(let k=0;k<size;k++){
              const j=indices[i+k],a=verts[j],b=verts[indices[i+(k+1)%size]];
              if(a.v.z<=near)polygon.push(j);
              if(edge&&k===1)break;
              if((a.v.z<=near)!==(b.v.z<=near)){
                const f=(near-a.v.z)/(b.v.z-a.v.z);
                const v=a.v.clone().lerp(b.v,f);v.z=near;
                polygon.push(verts.push({v,dist:a.dist+f*(b.dist-a.dist),shade:a.shade+f*(b.shade-a.shade)})-1);
              }
            }
            if(polygon.length<size)continue;
            output.push(...polygon.slice(0,size));
            if(polygon.length===4){
              output.push(polygon[0],polygon[2],polygon[3]);
            }
          }
          indices=output;
        }
        const p=verts.map(({v,dist})=>{
          v.applyMatrix4(camera.projectionMatrix);
          return [(1+v.x)*W/2,(1-v.y)*H/2,Math.max(-1,v.z),dist];
        });
        for(let i=0;i<indices.length;i+=edge?2:3){
          const [x,y,z,a]=p[indices[i]], [u,v,w,b]=p[indices[i+1]];
          if(Math.abs(z)>1||Math.abs(w)>1)continue;
          if(edge){
            const n=Math.max(1,Math.min(10000,Math.ceil(Math.hypot(u-x,v-y))));
            for(let j=0;j<=n;j++){
              const k=j/n;
              if(a+(b-a)*k>=0)dot(x+(u-x)*k,y+(v-y)*k,o.material.depthTest?z+(w-z)*k-edgeBias:-1,color);
            }
            continue;
          }
          const [r,s,t,c]=p[indices[i+2]],d=(v-s)*(x-r)+(r-u)*(y-s);
          if(!d||Math.abs(t)>1||Math.max(a,b,c)<0)continue;
          const right=Math.min(W-1,Math.max(x,u,r)),bottom=Math.min(H-1,Math.max(y,v,s));
          const ca=verts[indices[i]].shade,cb=verts[indices[i+1]].shade,cc=verts[indices[i+2]].shade;
          const smooth=ca!==cb||ca!==cc;weight=g.attributes.color?Math.max(0,Math.min(1,(ca-.81)/.09)):0;
          const faceColor=g.attributes.color?tint.copy(o.material.color).multiplyScalar(ca).getHex():color;
          for(let Y=Math.max(0,Math.floor(Math.min(y,v,s)));Y<=bottom;Y++)
          for(let X=Math.max(0,Math.floor(Math.min(x,u,r)));X<=right;X++){
            const l=((v-s)*(X-r)+(r-u)*(Y-s))/d,h=((s-y)*(X-r)+(x-r)*(Y-s))/d;
            if(l>=0&&h>=0&&l+h<=1&&l*a+h*b+(1-l-h)*c>=0)dot(X,Y,l*z+h*w+(1-l-h)*t,smooth?ramp[Math.round(256*(cc+l*(ca-cc)+h*(cb-cc)))]:faceColor);
          }
        }
      });
      if(scene.lightStudy?.enabled.value){
       const inv=new T.Matrix4().multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse),v=new T.Vector3();
       for(let j=0;j<Z.length;j++){
        if(Z[j]>=1||Z[j]<=-1||pixels[4*j]>pixels[4*j+1]+30)continue;
        v.set(2*(j%W)/W-1,1-2*Math.floor(j/W)/H,Z[j]).applyMatrix4(inv);
        const k=1-weights[j]*(1-scene.lightStudy.shade(v));
        for(let c=0;c<3;c++)pixels[4*j+c]*=k
       }
      }
      ctx.putImageData(img,0,0);
    }
  };
}
