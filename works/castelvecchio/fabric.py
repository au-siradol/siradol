"""Bake the retained masonry before publishing. Requires Node, numpy, manifold3d."""
import json, subprocess, base64
from pathlib import Path
import manifold3d as m
import numpy as np

src=Path(__file__).resolve().parent
data=json.loads(subprocess.check_output(['node','-e',"""
const T=require('../three-r160.min.js'),{root,old,layers}=require('./model.js')(T),result=[];
root.updateMatrixWorld(true);
for(const [name,g] of Object.entries(layers)){
 if(name==='Cangrande figure')continue;
 g.traverse(o=>{
  if(!o.isMesh||o.material!==old[0])return;
  const geo=o.geometry,attr=geo.attributes.position;
  const pts=Array.from({length:attr.count},(_,i)=>new T.Vector3().fromBufferAttribute(attr,i).applyMatrix4(o.matrixWorld).toArray());
  result.push([g.userData.lift,name,pts,geo.index?Array.from(geo.index.array):pts.map((_,i)=>i)]);
 });
}
process.stdout.write(JSON.stringify(result));
"""],cwd=src))
storeys=[[] for _ in range(4)]
for level,name,pts,ids in data:
    verts,ref=np.unique(np.round(pts,5),axis=0,return_inverse=True)
    faces=ref.reshape(-1)[ids].reshape(-1,3)
    a,b,c=verts[faces].transpose(1,0,2)
    if (np.cross(a,b)*c).sum()<0: faces=faces[:,::-1]
    solid=m.Manifold(m.Mesh64(np.ascontiguousarray(verts),np.ascontiguousarray(faces,dtype=np.uint64)))
    assert solid.status()==m.Error.NoError,(name,solid.status(),pts[:3])
    storeys[level].append(solid)
def union(parts):
    solid=m.Manifold.batch_boolean(parts,m.OpType.Add)
    assert solid.status()==m.Error.NoError
    return solid
def encode(solid):
    mesh=solid.simplify(.001).to_mesh64()
    pos=np.rint(mesh.vert_properties*10000).astype(np.int64)
    triangles=mesh.tri_verts.astype(np.int64).flatten()
    values=[len(pos),*np.diff(pos,axis=0,prepend=0).flatten(),*np.diff(triangles,prepend=0)]
    buf=bytearray()
    for v in values:
        v=int(v)
        u=(v<<1)^(v>>63)
        while u>=128:
            buf.append((u&127)|128)
            u>>=7
        buf.append(u)
    return base64.b64encode(buf).decode()
levels=[union(parts) for parts in storeys]
whole=union(levels)
print(len(data),'solids,',whole.num_tri(),'triangles')
# Each exploded floor has its own closed envelope.
out=[encode(whole)]+[encode(s) for s in levels]
(src/'fabric.js').write_text('const masonry='+json.dumps(out)+';\n')
