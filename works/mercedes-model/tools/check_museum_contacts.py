"""Check assembled GLB contact lines against the source solids (metres, Z up)."""
from pathlib import Path
import json, struct
import numpy as np
import manifold3d as md
import shapely as sh
root = Path(__file__).resolve().parents[3]
src = root/'outputs/mbm-ref/blender/master/Geometry'
raw = np.load(src/'five-final.npz')
J = np.load(src/'web-joints.npz')
Q = {}
for key in raw:
    if not key.startswith('v'): continue
    i = int(key[1:])
    if 89 <= i <= 92: continue
    buf = J if key in J else raw
    Q[i] = md.Manifold(md.Mesh64(buf[key],buf['f'+str(i)]))
with np.load(src/'web-lobby.npz') as lobby:
    Q[1] = md.Manifold(md.Mesh64(lobby['v'],lobby['f']))
C = (77,78,79,80,83,84)
W = (13,23,31,42,53,65,73)
def load_glb(path):
 b=Path(path).read_bytes()
 end=20+struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:end])
 def arr(a):
  info=g['accessors'][a];vm=g['bufferViews'][info['bufferView']]
  return np.frombuffer(b[end+8+vm['byteOffset']:][:vm['byteLength']],dtype='<f4' if info['componentType']==5126 else '<u2')
 result={}
 for n in g['nodes']:
  p,e=g['meshes'][n['mesh']]['primitives']
  # Compare in the source solids' original plan coordinates.
  v=arr(p['attributes']['POSITION']).reshape(-1,3).astype(float)
  v[:, [0, 2]] /= 4.316 / 4.360
  f=arr(p['indices']).reshape(-1,3)
  pairs=arr(e['indices']).reshape(-1,2)
  extra=n['extras'].get('explodedPairs',0)
  result[n['name']]=(v,f,pairs[:len(pairs)-extra],extra)
 return result

gl = load_glb(root/'works/mercedes-benz-museum/mercedes-benz-museum.glb')
def edges(kind):
    return np.concatenate([v[e][:,:,[0,2,1]]*[1,-1,1] for name,(v,f,e,n) in gl.items() if name.endswith(kind)])
body = edges('body')
walls = edges('wall')
def missing(points,lines,tolerance):
    tree = sh.STRtree(sh.linestrings(lines[:,:,:2]))
    a,b = tree.query(sh.points(points[:,:2]),predicate='dwithin',distance=tolerance)
    v = lines[b,1]-lines[b,0]
    p = points[a]-lines[b,0]
    t = np.clip((p*v).sum(axis=1)/np.maximum(1e-12,(v*v).sum(axis=1)),0,1)
    ok = np.zeros(len(points),bool)
    ok[a[np.linalg.norm(p-t[:,None]*v,axis=1)<tolerance]] = True
    return ~ok
flat = body[np.linalg.norm(body[:,1,:2]-body[:,0,:2],axis=1)>.005]
decks = {i:g for i,g in Q.items() if i not in C+W+(75,76,93,94)}
bounds = np.array([g.bounding_box() for g in decks.values()])
solids = list(decks.values())
def deck_hits(p):
    ids = np.flatnonzero(((bounds[:,:2]<=p)&(bounds[:,3:5]>=p)).all(axis=1))
    return [h for j in ids for h in solids[j].ray_cast((*p,47.),(*p,0.)) if abs(h.normal[2])>.65]
through_total = gaps_total = contacts_total = bases = probe_count = 0
for i in C:
    poly = sh.orient_polygons(sh.Polygon(Q[i].slice(7).to_polygons()[0]).simplify(.00001))
    through = sh.length(sh.intersection(sh.linestrings(flat[:,:,:2]),poly.buffer(-.003))).sum()
    samples = []
    w = np.array(poly.exterior.coords)
    for a,b in zip(w,w[1:]):
        d = b-a
        n = np.array([d[1],-d[0]])/np.linalg.norm(d)
        count = int(np.ceil(np.linalg.norm(d)/.12))
        for s in (np.arange(count)+.5)/count:
            pt = a+s*d
            # Use the exporter's 3 mm offset. A 1 mm shift at a shallow
            # crossing can put a ray on the other side of a soffit step.
            hits = deck_hits(pt+n*.003)
            for hit in hits:
                z = hit.position[2]
                sign = np.sign(hit.normal[2])
                if z<4 or z>=Q[i].bounding_box()[-1] or any(h.normal[2]*sign>0 and .0001<sign*(h.position[2]-z)<1.9 for h in hits):
                    continue
                # A shared top and underside is inside the assembly.
                if any(h.normal[2]*sign < 0 and abs(h.position[2]-z)<.0001 for h in hits):
                    continue
                samples.append([*pt,z])
    samples = np.array(samples)
    gaps = samples[missing(samples,body,.012)]
    through_total += through
    gaps_total += len(gaps)
    contacts_total += len(samples)
    print('core',i,'through',round(float(through),4),'m, contacts',len(samples),'missing',len(gaps),np.round(gaps[:3],3).tolist())

# Trace the lower edges where the outside wall turns onto a deck.
for i in W:
    v,f = raw[f'v{i}'],raw[f'f{i}']
    a,b,c = v[f].transpose(1,0,2)
    norm = np.cross(b-a,c-a)
    norm /= np.maximum(np.linalg.norm(norm,axis=1,keepdims=True),1e-15)
    edges2 = np.sort(np.stack((f,np.roll(f,1,axis=1)),axis=2).reshape(-1,2),axis=1)
    ix = np.lexsort((edges2[:,1],edges2[:,0]))
    n0,n1 = norm[ix.reshape(-1,2)//3,2].T
    base = (np.minimum(n0,n1)<-.6)&(np.minimum(np.abs(n0),np.abs(n1))<.1)
    segments = v[edges2[ix[::2][base]]]
    samples = np.concatenate([np.linspace(a,b,int(np.ceil(np.linalg.norm(b-a)/.12))+1) for a,b in segments])
    gaps = samples[missing(samples,walls,.012)]
    # Test GLB body edges inside each curved wall, keeping exact surface
    # contacts out of the penetration count.
    lo,hi = np.array(Q[i].bounding_box()).reshape(2,3)
    lines = body[((body.min(axis=1)<hi)&(body.max(axis=1)>lo)).all(axis=1)]
    probes = np.concatenate([np.linspace(a,b,2+int(np.linalg.norm(b-a)/.08)) for a,b in lines])
    g = Q[i]
    inside = probes[np.array(g.winding_number(probes))!=0]
    for d in (np.indices((3,3,3)).reshape(3,-1).T-1)*.002:
        if len(inside):
            inside = inside[np.array(g.winding_number(inside+d))!=0]
    gaps_total += len(gaps)+len(inside)
    bases += len(samples)
    probe_count += len(probes)
    print('arc',i,'inside',len(inside),'of',len(probes),'base',len(samples),'missing',len(gaps),np.round(inside[:2],3).tolist())

print('Core contacts including soffits',contacts_total,'wall base samples',bases,'wall probes',probe_count)
assert through_total < .001 and gaps_total == 0
