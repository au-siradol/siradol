// Mesh construction shared by the model and cut plans. All dimensions in metres.
window.museumGeometry = function(THREE, mergeGeometries, mergeVertices, toCreasedNormals, thickness) {
  function slab(part, z0, z1) {
    const ring = points => points.map(([x,y]) => new THREE.Vector2(x,y));
    const shape = new THREE.Shape(ring(part.outer));
    for (const h of part.holes || []) shape.holes.push(new THREE.Path(ring(h)));
    const g = new THREE.ExtrudeGeometry(shape, {depth:z1-z0, bevelEnabled:false, curveSegments:1});
    g.rotateX(-Math.PI/2); g.translate(0,z0,0); g.deleteAttribute('uv');
    return toCreasedNormals(g, Math.PI/9);
  }
  function floors(parts) {
    const result=[], pos=[], sides=new Map();
    for (const p of parts) {
      if (!p.zs) {result.push(slab(p,p.z-thickness,p.z));continue;}
      const pts=p.outer.map(([x,y],i)=>[x,y,p.zs[i]]);
      if (pts[0].join()===pts.at(-1).join()) pts.pop();
      if (THREE.ShapeUtils.isClockWise(pts.map(([x,y])=>new THREE.Vector2(x,y)))) pts.reverse();
      const top=pts.map(([x,y,z])=>[x,z,-y]), base=pts.map(([x,y,z])=>[x,p.base ?? z-thickness,-y]);
      for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(pts.map(([x,y])=>new THREE.Vector2(x,y)),[])) {
        pos.push(...top[a],...top[b],...top[c],...base[c],...base[b],...base[a]);
      }
      // Neighbouring strips with identical top and bottom edges have no exposed end wall.
      for(let i=0;i<pts.length;i++){
        const j=(i+1)%pts.length;
        const a=top[i].concat(base[i][1]).join(), b=top[j].concat(base[j][1]).join();
        if (!sides.delete(b+'|'+a)) sides.set(a+'|'+b,[top[i],base[i],base[j],top[j]]);
      }
    }
    for(const [a,b,c,d] of sides.values()) pos.push(...a,...b,...c,...a,...c,...d);
    if(pos.length){
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      g.computeVertexNormals();
      result.push(toCreasedNormals(g,Math.PI/9));
    }
    return result;
  }
  function merge(list){
    for(const g of list) g.deleteAttribute('uv');
    return mergeVertices(mergeGeometries(list,false),.00001);
  }
  return {slab,floors,merge};
};

// Intersect each closed solid with a vertical radial plane. Pair crossings
// within that solid only, so overlapping stairs and slabs stay filled.
window.museumCut = function(THREE, solids, angles) {
  const out=[];
  for(const angle of angles) {
    const r=angle*Math.PI/180, x=Math.cos(r), z=-Math.sin(r);
    for(const g of solids) {
      const p=g.attributes.position, ix=g.index, count=ix?ix.count:p.count;
      const edges=[], stations=new Set([0]);
      for(let i=0;i<count;i+=3){
        const hit=[];
        for(let j=0;j<3;j++){
          const a=ix?ix.getX(i+j):i+j, b=ix?ix.getX(i+(j+1)%3):i+(j+1)%3;
          const u=p.getX(a)*z-p.getZ(a)*x+.00001, v=p.getX(b)*z-p.getZ(b)*x+.00001;
          if((u>0)===(v>0))continue;
          const t=u/(u-v), at=fn=>fn(a)*(1-t)+fn(b)*t;
          hit.push([at(k=>p.getX(k)*x+p.getZ(k)*z),at(k=>p.getY(k))]);
        }
        if(hit.length!==2)continue;
        hit.sort((a,b)=>a[0]-b[0]);
        const [[a,h],[b,k]]=hit;
        if(b<=0 || b-a<1e-7)continue;
        edges.push({a,b,height:t=>h+(k-h)*(t-a)/(b-a)});
        stations.add(Math.max(0,a));stations.add(b);
      }
      const q=[...stations].sort((a,b)=>a-b);
      for(let i=1;i<q.length;i++){
        const a=q[i-1],b=q[i],m=(a+b)/2;
        if(b-a<1e-7)continue;
        const rows=edges.filter(e=>e.a<m && m<e.b).sort((e,f)=>e.height(m)-f.height(m));
        for(let j=1;j<rows.length;j+=2){
          const low=rows[j-1].height,high=rows[j].height;
          const A=[x*a,low(a),z*a],B=[x*b,low(b),z*b],C=[x*b,high(b),z*b],D=[x*a,high(a),z*a];
          out.push(...A,...B,...C,...A,...C,...D);
        }
      }
    }
  }
  const cap=new THREE.BufferGeometry();
  cap.setAttribute('position',new THREE.Float32BufferAttribute(out,3));
  return cap;
};
