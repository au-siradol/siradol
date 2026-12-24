"""Rebuild the release GLB. Requires Node 22+, numpy, shapely 2, manifold3d and networkx."""
from pathlib import Path
import collections, json, struct, subprocess
import numpy as np
import shapely as sh
import manifold3d as m
import networkx as nx

root=Path(__file__).resolve().parent
raw=json.loads(subprocess.check_output(['node','raw.mjs'],cwd=root))
data={}
lines={}
def indexed(points):
    v,i=np.unique(np.asarray(points,dtype=np.float32).reshape(-1,3),axis=0,return_inverse=True)
    return v.astype(float),i.reshape(-1,points.shape[1])
for kind,name,geo,edges in raw['pieces']:
    data[name]=indexed(np.reshape(geo,(-1,3,3)))
    lines[name]=np.reshape(edges,(-1,2,3))
def components(name):
 a,t=data[name];edges=collections.defaultdict(list)
 for i,f in enumerate(t):
  for x,y in zip(f,np.roll(f,-1)):
   edges[min(x,y),max(x,y)].append((i,1 if x<y else -1))
 G=nx.Graph();G.add_nodes_from(range(len(t)))
 for e in edges.values():
  if len(e)==2:
   (i,di),(j,dj)=e;G.add_edge(i,j,s=-di*dj)
 for c in nx.connected_components(G):
  start=min(c);signs={start:1}
  for i,j in nx.bfs_edges(G,start):signs[j]=signs[i]*G[i][j]['s']
  tri=np.array([t[i][::signs[i]] for i in sorted(c)]);A,B,C=a[tri].transpose(1,0,2)
  if np.sum(np.cross(B,C)*A)<0:tri=tri[:,::-1].copy()
  try:solid=m.Manifold(m.Mesh64(a.copy(),tri.astype(np.uint64)))
  except:solid=None
  yield solid,a[tri]

def combined(solids):
    result=m.Manifold.batch_boolean(solids,m.OpType.Add)
    assert result.status()==m.Error.NoError and result.volume()>0
    return result

def solid(name):
    return combined([s for s,t in components(name)])

def feature_edges(a,t,angle=20):
    p=a[t]
    n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    n/=np.maximum(1e-12,np.linalg.norm(n,axis=1)[:,None])
    adj=collections.defaultdict(list)
    for i,face in enumerate(t):
        for j,k in zip(face,np.roll(face,-1)):
            adj[tuple(sorted((j,k)))].append(i)
    threshold=np.cos(np.radians(angle))
    return np.array([a[list(pair)] for pair,ids in adj.items()
                     if len(ids)!=2 or n[ids[0]]@n[ids[1]]<threshold])

def update(name,s):
    assert s.status()==m.Error.NoError and s.volume()>0,name
    s=m.Manifold(s.to_mesh()).simplify(.00001)
    assert s.status()==m.Error.NoError,name
    # rounding to single precision can part off slivers a fraction of a millimetre thick
    whole=s.decompose();s=max(whole,key=lambda q:q.volume());assert sum(q.volume() for q in whole)-s.volume()<1e-4,name
    mesh=s.to_mesh64()
    data[name]=np.array(mesh.vert_properties,dtype=np.float32).astype(float),np.array(mesh.tri_verts)
    lines[name]=feature_edges(*data[name],angle=35 if name=='F-BEAM' else 20)   # no lines along rounded lips

# Every part but the frame, the main roof and the soffits between the prongs is carried over from the release GLB.
base=(root/'three-crosses.glb').read_bytes()
size=struct.unpack_from('<I',base,12)[0]
model=json.loads(base[20:20+size])
def read(i):
    acc=model['accessors'][i];view=model['bufferViews'][acc['bufferView']]
    out=np.frombuffer(base,{5126:'<f4',5123:'<u2',5125:'<u4'}[acc['componentType']],offset=28+size+view['byteOffset'],count=acc['count']*(3 if acc['type']=='VEC3' else 1))
    return out
prior={}
for node in model['nodes']:
    prim=model['meshes'][node['mesh']]['primitives'][0]
    prior[node['name']]=(read(prim['attributes']['POSITION']).reshape(-1,3),read(prim['indices']).reshape(-1,2 if prim['mode']==1 else 3))
fixed={k.split('|')[1]:v for k,v in prior.items() if not k.startswith('edges|')}
# Walls whose heads follow the roof come from the builder; refit.mjs puts the same ones into the GLB.
remade=[n for n in ('W-RETURNS','W-ORG','W-APSE','F-COL4','F-COL5','F-COL6','F-COL7','F-COL8','F-COL9','W-MULL') if n in data]
# The soffits between the prongs: replace whatever lies inside the two WEDGE outlines.
wedge=sh.union_all([sh.Polygon([((x-1150)/33.83,(y-800)/33.83) for x,y in w]) for w in raw['wedge']]).buffer(.09)
def shells(a,t):
    G=nx.Graph();G.add_nodes_from(range(len(a)));_,w=np.unique(a.round(5),axis=0,return_inverse=True);w=w.reshape(-1)
    G=nx.Graph([(w[f[i]],w[f[(i+1)%3]]) for f in t for i in range(3)])
    for c in nx.connected_components(G):yield t[np.isin(w[t[:,0]],list(c))]
a,t=fixed['F-CEIL']
kept=[c for c in shells(a,t) if not wedge.contains(sh.Point(*a[c].reshape(-1,3).mean(0)[[0,2]])) or np.ptp(a[c].reshape(-1,3)[:,0])>8]
pocks=[q for _,q in components('F-POCK')]
fixed['F-CEIL']=indexed(np.concatenate([a[c] for c in kept]+pocks))
e=prior['edges|F-CEIL'];seg=e[0][e[1]]
seg=[s for s in seg if not all(wedge.contains(sh.Point(p[0],p[2])) and p[1]<5.4 for p in s)]
data['F-CEIL']=fixed['F-CEIL'];lines['F-CEIL']=np.concatenate([np.array(seg),lines['F-POCK']])
ceil=[]
for c in kept:
    v,k=indexed(a[c]);ceil.append(m.Manifold(m.Mesh64(v,k.astype(np.uint64))))
# the hollows run 1 cm into the prongs; only the flat soffit trims the frame
ceil+=[q for q,p in components('F-POCK') if np.ptp(p[...,1])<.11]
print('ceiling shells kept',len(kept),'new',len(pocks))
well=solid('X-WELL')
roof=(solid('R-1')-well)+(well-solid('X-HOLE'))
frame=solid('F-BEAM')-solid('X-TOP')-solid('X-OUT')
frame=frame+(solid('X-FLANK')-solid('X-TOP'))-solid('X-LIP')
ribs=[]
for i,(rib,_) in enumerate(components('F-RIBS')):
    if i in (2,3):
        # Keep the two dividers spanning the lightwell. Cut the lining only.
        box=m.Manifold.cube((5.1,14,5.8)).translate(((782-1150)/33.83,0,(810-800)/33.83))
        roof=roof-(rib^box)
    member=max((rib-roof).decompose(),key=lambda s:s.volume())
    print(i,'to roof',round(member.min_gap(roof,2),3),'volume',round(member.volume(),3),'in beam',round((member^frame).volume(),4))
    assert (member^frame).volume()>0.001,i
    ribs.append(member)
assert len(ribs)==18
structure=frame+combined(ribs)
print('frame under roof overlap',round((structure^roof).volume(),5))
structure=structure-roof
assert len(structure.decompose())==1
def reference(name):
    if name in remade:return solid(name)
    a,t=fixed[name]
    if name=='F-CEIL':return combined(ceil)
    return m.Manifold(m.Mesh(a.copy(),t.astype(np.uint32)))
# Trim only the incoming frame at the original plaster and bearing faces.
for name in ['F-CEIL','W-RETURNS','W-ORG','W-APSE','W-WEST']:
    structure=structure-reference(name)
# The beam stays whole: mullions stop at it, and the wall beside hall B's window runs up into it.
# The mullion mesh is inward-oriented; reverse it for the cut.
mullions=solid('W-MULL')   # posts and the boards over the bays, whole, from the builder
assert all(p.volume()>0 for p in mullions.decompose())
# The mullions stop at the leaning piers; what is left inside or as a crumb on the hall side goes.
short=mullions-combined([reference(f'F-COL{i}') for i in range(4,10)])-structure
short=combined([q for q in short.decompose() if q.volume()>.0015])
print('mullions',len(mullions.decompose()),'->',len(short.decompose()))
print("frame pieces",sorted(round(q.volume(),6) for q in structure.decompose())[-4:])
structure=combined([piece for piece in structure.decompose() if piece.volume()>1.e-3])
assert len(structure.decompose())==1
for i in range(10):
    assert structure.min_gap(reference(f'F-COL{i}'),1)<1.e-5,i
update('F-BEAM',structure)
mesh=short.simplify(.00001).to_mesh64()
data['W-MULL']=np.array(mesh.vert_properties,dtype=np.float32).astype(float),np.array(mesh.tri_verts)
lines['W-MULL']=feature_edges(*data['W-MULL'],angle=50)   # no lines across a board that bends with the ceiling
data['W-MULL']=data['W-MULL'][0],data['W-MULL'][1][:,::-1]   # inward, as it came
# No lines along the slot's rounded lips, nor crumbs a few centimetres long.
def on_lip(p):
    x,y=p[0]*33.83+1150,p[2]*33.83+800
    return p[1]<4.76 and any(6.8<abs((np.hypot(x-t['cx'],y-t['cy']) if y<t['cy'] else x-t['cx'])-t['r'])<10.8 for t in raw['tracks'])
seg=[q for q in lines['F-BEAM'] if not (on_lip(q[0]) and on_lip(q[1]))]
net=nx.Graph()
for i,q in enumerate(seg):net.add_edge(tuple(q[0].round(4)),tuple(q[1].round(4)),i=i,d=float(np.linalg.norm(q[0]-q[1])))
good=[e['i'] for c in nx.connected_components(net) if (g:=net.subgraph(c)).size('d')>.35 for *_,e in g.edges(data=True)]
lines['F-BEAM']=np.array([seg[i] for i in good])
# Preserve explicitly designated, subtle architectural folds as well as
# the hard edges generated on the trimmed well.
original=lines['R-1']
update('R-1',roof)

# The Boolean kernel collapses two collinear V6 vertices on the terminal
# crease. Restore them on both faces of the adjacent edge so the exported
# mesh has exactly the original survey stations, even at the short fold.
def retain_stations(name):
    a,t=data[name]
    old=fixed[name][0].astype(float)
    known=set(map(tuple,a))
    assert known.issubset(set(map(tuple,old)))
    for p in old:
        if tuple(p) in known: continue
        faces=[]
        for tri in t:
            for j in range(3):
                x,y,z=np.roll(tri,-j)
                d=a[y]-a[x]
                u=(p-a[x])@d/(d@d)
                if 0<u<1 and np.linalg.norm(a[x]+u*d-p)<1e-6:
                    faces.extend([[x,len(a),z],[len(a),y,z]])
                    break
            else:
                faces.append(tri)
        assert len(faces)==len(t)+2, (name,p)
        a=np.vstack((a,p))
        t=np.asarray(faces,dtype=np.int64)
    assert len(a)==len(old)
    data[name]=a,t
    lines[name]=feature_edges(a,t)
try:retain_stations('R-1')
except AssertionError:print('roof stations: cut differs, kept as built')
# Only keep folds actually on the finished mesh, including shallow ridges.
def keys(edges):
    return {tuple(sorted((tuple(a),tuple(b)))) for a,b in edges}
def on_drawn(e):
    a,b=original[:,0],original[:,1];d=b-a;L=(d*d).sum(1);ok=np.ones(len(a),bool)
    for p in e:
        t=np.clip(((p-a)*d).sum(1)/np.maximum(L,1e-12),0,1);ok&=np.linalg.norm(a+t[:,None]*d-p,axis=1)<2e-3
    return ok.any()
lines['R-1']=np.concatenate([lines['R-1'],[e for e in feature_edges(*data['R-1'],angle=.2) if on_drawn(e)]])
# Do not draw the diagonals used only to tessellate the three eastern
# pitches. Keep the actual shared valleys, ridge, eaves and opening.
def plan_key(p):
    return tuple(np.round(p,3))
def segment(a,b):
    return tuple(sorted([plan_key(a),plan_key(b)]))
def local(p):
    return (np.array(p[:2])-[1150,800])/33.83
edges=collections.Counter(segment(local(a),local(b)) for f in raw['facets']
                          for a,b in zip(f,f[1:]+f[:1]))
internal={k for k,n in edges.items() if n==2}-{segment(local(a),local(b)) for a,b in raw['valleys']}
lines['R-1']=np.array([e for e in lines['R-1'] if segment(*e[:,[0,2]]) not in internal])
def unique_edges(edges):
    clean={}
    for p,q in edges:
        a,b=sorted([tuple(p.round(5)),tuple(q.round(5))])
        if a!=b:clean[a,b]=[p,q]
    return np.array(list(clean.values()))

# Geometry invariants for this correction. These do not validate structural
# bearing or assert that the approximate V6 elevations are as built.
def verify():
    for name in ('F-BEAM','R-1'):
        a,t=data[name]
        assert len(a)==len(set(map(tuple,a)))
        obj=m.Manifold(m.Mesh(a.astype(np.float32),t.astype(np.uint32)))
        assert obj.status()==m.Error.NoError and len(obj.decompose())==1
        print(name,'genus',obj.genus())
        p=a[t]
        normals=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        length=np.linalg.norm(normals,axis=1)
        assert length.min()>0
        normals/=length[:,None]
        adj=collections.defaultdict(list)
        for i,(x,y,z) in enumerate(t):
            for pair in [(x,y),(y,z),(z,x)]:
                adj[tuple(sorted(pair))].append(i)
        assert all(len(ids)==2 for ids in adj.values())
        sharp=[(k,normals[i]@normals[j]) for k,(i,j) in adj.items() if normals[i]@normals[j]<-.97]
        for (i,j),c in sharp:print(' thin edge',name,[tuple(np.round([p[0]*33.83+1150,p[2]*33.83+800,p[1]],2).tolist()) for p in (a[i],a[j])],round(float(c),3))
        vertex={tuple(p):i for i,p in enumerate(a)}
        wires=nx.Graph()
        for seg in unique_edges(lines[name]):
            edge=tuple(sorted(vertex[tuple(p)] for p in seg))
            assert edge in adj
            wires.add_edge(*edge)
        if name=='F-BEAM':
            for height in (4.8,5.2,5.29):
                cut=obj.rotate((90,0,0)).slice(height)
                for x,y in ((1155,682),(1455,546)):
                    hole=m.CrossSection.square((1.5/33.83,4.1/33.83)).translate(
                        ((x-1.5-1150)/33.83,(800-y-4.1)/33.83))
                    assert (hole-cut).area()<1e-8
verify()

doc=dict(asset=dict(version='2.0',generator='Three Crosses'),scene=0,scenes=[dict(nodes=[])],
         nodes=[],meshes=[],accessors=[],bufferViews=[],buffers=[],
         materials=[dict(pbrMetallicRoughness=dict(metallicFactor=0),doubleSided=True)])
buf=bytearray()
def accessor(values,indices=False):
    if not len(values):values=np.zeros((2 if indices else 1,1 if indices else 3))   # a piece without drawn edges
    fmt=('<u2' if values.max()<65535 else '<u4') if indices else '<f4'
    values=np.array(values,dtype=fmt).reshape(-1,1 if indices else 3)
    assert np.isfinite(values).all()
    doc['accessors'].append(dict(bufferView=len(doc['bufferViews']),count=len(values),
        componentType={'<u2':5123,'<u4':5125,'<f4':5126}[fmt],type='SCALAR' if indices else 'VEC3',
        min=values.min(0).tolist(),max=values.max(0).tolist()))
    doc['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=values.nbytes,target=34963 if indices else 34962))
    buf.extend(values.tobytes())
    buf.extend(bytes(-len(buf)%4))
    return len(doc['accessors'])-1
def emit(kind,name,a,t):
    label=kind+'|'+name
    doc['scenes'][0]['nodes'].append(len(doc['nodes']))
    doc['nodes'].append(dict(name=label,mesh=len(doc['meshes'])))
    doc['meshes'].append(dict(primitives=[dict(attributes=dict(POSITION=accessor(a)),
        indices=accessor(t,True),material=0,mode=1 if kind=='edges' else 4)]))
for label,(a,t) in prior.items():
    kind,name=label.split('|')
    if name in ('F-BEAM','R-1','F-CEIL','W-MULL'):
        a,t=indexed(unique_edges(lines[name])) if kind=='edges' else data[name]
    emit(kind,name,a,t)
doc['buffers'].append(dict(byteLength=len(buf)))
header=json.dumps(doc,separators=(',',':')).encode()
header+=b' '*(-len(header)%4)
glb=struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(buf),len(header),b'JSON')
(root/'three-crosses.glb').write_bytes(glb+header+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
