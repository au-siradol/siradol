"""Blender 5.2: export the Master, packed by architectural storey for the web viewer."""
from pathlib import Path
from collections import defaultdict
import json
import struct
import bpy
import numpy as np

root = Path(__file__).resolve().parents[3]
dest = root / 'works/mercedes-benz-museum/mercedes-benz-museum.glb'
scene = next(s for s in bpy.data.scenes if s.name.startswith('01 | Master'))
objects = {o['Lower ID']:o for o in scene.objects if o.type == 'MESH'}
assert len(objects)==87 and scene.unit_settings.scale_length==1
cores = {77,78,79,80,83,84}
walls = {13,23,31,42,53,65,73,75,93,94}
# Cut only the constant sections of the cores. Twists, ramps and flights travel intact.
cuts = [0,5.62,11.34,17.28,21.96,26.64,31.32,36,41.58,46.51]
bins = defaultdict(list)
# Never use optional walls, core blocks or stair flights as seam cutters.
from mathutils import Vector
from mathutils.bvhtree import BVHTree

deck_ids = {0,1,4,6,7,8,11,12,14,19,20,21,22,24,25,26,27,28,29,30,
            32,33,34,37,38,39,40,41,43,44,45,48,49,50,51,52,54,55,56,
            58,60,61,62,63,64,66,67,70,71,72,82,88}
def deck_tree(pieces):
    surfaces = [(v,f) for i,v,f in pieces if i in deck_ids]
    if not surfaces:
        return None
    v = np.concatenate([pair[0] for pair in surfaces])
    offsets = np.cumsum([0]+[len(a) for a,_ in surfaces])
    f = np.concatenate([b+offsets[n] for n,(_,b) in enumerate(surfaces)])
    return BVHTree.FromPolygons(v.tolist(), f.tolist(), all_triangles=True)

def covered(tree, p, side, normal):
    # Check the surface just across the edge. Extrapolate the neighbouring
    # plane back to the join, so slope changes don't leave broken outlines.
    across = side - normal * side.dot(normal)
    if across.length < .1:
        return False
    across.normalize()
    for width in (.045, .105):
        origin = p + across * width + normal * .16
        hit, other, _, _ = tree.ray_cast(origin, -normal, .32)
        if hit is None or other.dot(normal) < .74 or abs((hit-p).dot(other)) > .025:
            return False
    return True

# The capped ends of buried vertical edges can still show through as dots
# on the deck. Keep them whenever the surrounding material opens out.
ring = [Vector((np.cos(a)*.065, 0, np.sin(a)*.065)) for a in np.arange(8)*np.pi/4]
up = Vector((0,1,0))
def inside(tree, p):
    for direction in (up, -up):
        _, n, _, _ = tree.ray_cast(p, direction, 1.5)
        if n is None or n.dot(direction) <= 0:
            return False
    return True

def embedded(trees, level, mid):
    spans_storeys = False
    for delta in ring:
        p = mid + delta
        if inside(trees[level], p):
            continue
        if not any(inside(trees[k], p) for k in (level-1,level+1) if trees.get(k)):
            return False, False
        spans_storeys = True
    return True, spans_storeys

def continuous(tree, p, across):
    # A very thin bevel at a Boolean join can give both triangles the
    # wrong facing. Check actual elevations on both sides of the chord.
    for direction in (up, -up):
        for delta in (across, -across):
            hit, n, _, _ = tree.ray_cast(p + delta + direction*.08, -direction, .16)
            if hit is None or n.dot(direction) < .93 or abs((hit-p).dot(n)) > .01:
                break
        else:
            return True
    return False

def cross2(a,b):
    return a[...,0]*b[...,1]-a[...,1]*b[...,0]

def clip_hidden(v, pairs):
    # A long line may enter and leave a core even if both ends are
    # visible. Split at every crossing, then test the open intervals.
    if not len(pairs):
        return v,pairs
    for sides,height in core_sides:
        p = v[pairs]
        xy = p[:,:,[0,2]]
        mask = ((xy.max(axis=1) >= sides.min(axis=(0,1))-.002).all(axis=1) &
                (xy.min(axis=1) <= sides.max(axis=(0,1))+.002).all(axis=1) &
                (p[:,:,1].min(axis=1) < height))
        if not mask.any():
            continue
        a,b = sides.transpose(1,0,2)
        u = b-a
        q,r = xy[mask].transpose(1,0,2)
        d = r-q
        denom = cross2(d[:,None],u)
        rel = a-q[:,None]
        with np.errstate(divide='ignore',invalid='ignore'):
            t = cross2(rel,u)/denom
            s = cross2(rel,d[:,None])/denom
        ts = np.where((s>=-1e-7)&(s<=1+1e-7)&(t>0)&(t<1),t,1.)
        spans = p[mask]
        dy = spans[:,1,1]-spans[:,0,1]
        cap = np.divide(height-spans[:,0,1],dy,out=np.ones_like(dy),where=dy!=0)
        params = np.sort(np.column_stack((np.zeros(len(q)),ts,np.clip(cap,0,1),np.ones(len(q)))),axis=1)
        row,col = np.nonzero(np.diff(params,axis=1)>1e-7)
        t0,t1 = params[row,col],params[row,col+1]
        mid = (t0+t1)*.5
        pt = q[row]+mid[:,None]*d[row]
        rel = pt[:,None]-a
        sign = cross2(u,rel)
        crossing = ((a[:,1]>pt[:,1,None])!=(b[:,1]>pt[:,1,None])) & ((sign>0)==(u[:,1]>0))
        inside = np.logical_xor.reduce(crossing,axis=1)
        proj = np.clip((rel*u).sum(axis=2)/(u*u).sum(axis=1),0,1)
        on_wall = ((rel-proj[:,:,None]*u)**2).sum(axis=2).min(axis=1)<.002**2
        visible = ~(inside|on_wall) | (spans[row,0,1]+mid*dy[row]>=height)
        full = visible & (t0==0) & (t1==1)
        kept = np.concatenate((pairs[~mask],pairs[mask][row[full]]))
        split = visible & ~full
        start,end = spans[row[split]].transpose(1,0,2)
        ends = start[:,None] + np.stack((t0[split],t1[split]),axis=1)[:,:,None]*(end-start)[:,None]
        ends = ends[np.linalg.norm(ends[:,1]-ends[:,0],axis=1)>.005].reshape(-1,3)
        pairs = np.concatenate((kept,np.arange(len(v),len(v)+len(ends)).reshape(-1,2)))
        v = np.concatenate((v,ends))
    return v,pairs

def outline(v, f, i, level, trees):
    a,b,c = v[f].transpose(1,0,2)
    normals = np.cross(b-a,c-a)
    normals /= np.maximum(np.linalg.norm(normals, axis=1,keepdims=True),1e-14)
    e = np.sort(np.stack((f,np.roll(f,1,axis=1)),axis=2).reshape(-1,2),axis=1)
    ix = np.lexsort((e[:,1],e[:,0]))
    assert np.array_equal(e[ix[::2]],e[ix[1::2]])
    edge = e[ix[::2]]
    keep = (normals[ix[::2]//3]*normals[ix[1::2]//3]).sum(axis=1)<np.cos(np.radians(20))
    separated = np.zeros_like(keep)
    if i in deck_ids:
        # A sharp edge of a single solid is often just the end of one
        # construction patch. Check both adjacent faces, including soffits.
        for k in np.flatnonzero(keep):
            n0,n1 = normals[ix[2*k:2*k+2]//3]
            top,side = sorted((n0,n1),key=lambda n:abs(n[1]),reverse=True)
            start,end = (Vector(v[j]) for j in edge[k])
            if (end-start).length < .008:
                keep[k] = False
                continue
            samples = (.18,.50,.82) if (start-end).length > .45 else (.5,)
            tangent = (end-start).normalized()
            if abs(tangent.y) < .02:
                across = up.cross(tangent).normalized() * .065
                if all(continuous(trees[level],start.lerp(end,t),across) for t in samples):
                    keep[k] = False
                    continue
            if abs(top[1]) < .70:
                buried, separated[k] = embedded(trees,level,start.lerp(end,.5))
                keep[k] = not buried
                continue
            if abs(side[1]) > .70 and top[1]*side[1] > 0:
                keep[k] = False
                continue
            for storey in (level, level-1, level+1):
                tree = trees.get(storey)
                if tree and all(covered(tree,start.lerp(end,t),Vector(side),Vector(top)) for t in samples):
                    keep[k] = False
                    separated[k] = level != storey
                    break
    if i in cores:
        # Edges at real bases and tops only. Hide artificial horizontal cuts within a slab.
        z = v[edge,1]
        keep &= (abs(z[:,0]-z[:,1])>.001) | (z[:,0]<.01) | (z[:,0]>42)
    regular = edge[keep]
    extra = edge[separated]
    if i not in cores and i not in walls and i != 76:
        v,regular = clip_hidden(v,regular)
    return v,f,regular,extra

src = root / 'outputs/mbm-ref/blender/master/Geometry'
joints = np.load(src/'web-joints.npz')
master = np.load(src/'five-final.npz')
core_sides = []
for i,o in sorted(objects.items()):
    if i in (89,90,91,92): continue  # study crop: separate passage & service extensions
    assert not o.modifiers
    m=o.data
    m.calc_loop_triangles()
    v=np.array([o.matrix_world @ p.co for p in m.vertices],float)[:,[0,2,1]]*[1,1,-1]
    f=np.array([tuple(t.vertices) for t in m.loop_triangles],int)
    if i == 1:
        # Both navigation and display must use the same opened lobby.
        with np.load(root/'outputs/mbm-ref/blender/master/Geometry/web-lobby.npz') as lobby:
            original = lobby['source'][:,[0,2,1]] * [1,1,-1]
            assert np.allclose(v,original,rtol=0,atol=1e-5) and np.array_equal(f,lobby['triangles']), 'Refresh the master triangle export'
            v = lobby['v'][:,[0,2,1]] * [1,1,-1]
            f = lobby['f'].astype(int)
    if f'v{i}' in joints or i in cores:
        original = master[f'v{i}'][:,[0,2,1]] * [1,1,-1]
        assert np.allclose(v,original,rtol=0,atol=1e-5) and np.array_equal(f,master[f'f{i}']), 'Refresh the master triangle export'
        if i in cores:
            # A side triangle with two base vertices gives one plan edge.
            base = v[f,1] < .001
            side = base.sum(axis=1) == 2
            core_sides.append((v[f[side][base[side]]][:,[0,2]].reshape(-1,2,2),v[:,1].max()))
        else:
            v = joints[f'v{i}'][:,[0,2,1]] * [1,1,-1]
            f = joints[f'f{i}'].astype(int)
    if i in cores:
        y=v[:,1]
        assert len(np.unique(y))==2
        for k,(bottom,top) in enumerate(zip(cuts,cuts[1:])):
            u=v.copy()
            u[:,1]=np.where(y>0,min(top,y.max()),bottom)
            bins[k,'body'].append((i,u,f))
        continue
    kind = 'glass' if i==76 else 'wall' if i in walls else 'body'
    level = 9 if i in (75,76,94) else int(o['Storey'])
    bins[level,kind].append((i,v,f))

# One position buffer shared by surfaces and linework. No UV, normal, texture or animation payload.
gl={'asset':{'version':'2.0','generator':'Museum E0–Roof'},'scene':0,'scenes':[{'nodes':[]}],
    'nodes':[],'meshes':[],'bufferViews':[],'accessors':[]}
data=bytearray()
def pack(a,points):
    data.extend(bytes(-len(data)%4))
    b=a.tobytes()
    view={'buffer':0,'byteOffset':len(data),'byteLength':len(b),'target':34962 if points else 34963}
    gl['bufferViews'].append(view)
    data.extend(b)
    acc={'bufferView':len(gl['bufferViews'])-1,'componentType':5126 if points else 5123,
         'type':'VEC3' if points else 'SCALAR','count':len(a) if points else a.size}
    if points:
        acc.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
    gl['accessors'].append(acc)
    return len(gl['accessors'])-1

trees = {k:deck_tree(pieces) for (k,kind),pieces in bins.items() if kind=='body'}
for (level,kind),pieces in sorted(bins.items()):
    pieces=[outline(v,f,i,level,trees) for i,v,f in pieces]
    if kind == 'body' and f'contact{level}' in joints:
        lines = joints[f'contact{level}'].reshape(-1,3)[:,[0,2,1]] * [1,1,-1]
        pieces.append((lines,np.empty((0,3),int),np.arange(len(lines)).reshape(-1,2),np.empty((0,2),int)))
    v=np.concatenate([p[0] for p in pieces]).astype('<f4')
    assert len(v)<65535 and np.isfinite(v).all()
    # Calibrate at the final packing step so contacts and strokes move together.
    v[:, [0, 2]] *= 4.316 / 4.360
    pos=pack(v,True)
    offset=np.cumsum([0]+[len(p[0]) for p in pieces])
    primitives=[]
    for col,mode in [(1,4),(2,1)]:
        idx=np.concatenate([p[col]+offset[j] for j,p in enumerate(pieces)])
        if mode == 1:
            # Append edges revealed by pulling adjacent storeys apart.
            extra=np.concatenate([p[3]+offset[j] for j,p in enumerate(pieces)])
            idx=np.concatenate([idx,extra])
        assert idx.max()<len(v)
        primitives.append({'attributes':{'POSITION':pos},'indices':pack(idx.astype('<u2'),False),'mode':mode})
    label=f'E{level}-{kind}'
    gl['scenes'][0]['nodes'].append(len(gl['nodes']))
    gl['nodes'].append({'name':label,'mesh':len(gl['meshes']),'extras':{'level':level,'layer':kind,'explodedPairs':len(extra)}})
    gl['meshes'].append({'name':label,'primitives':primitives})

data.extend(bytes(-len(data)%4))
gl['buffers']=[{'byteLength':len(data)}]
header=json.dumps(gl,separators=(',',':')).encode()
header+=b' '*(-len(header)%4)
dest.write_bytes(struct.pack('<4sIIII',b'glTF',2,len(header)+len(data)+28,len(header),0x4e4f534a)
                 +header+struct.pack('<II',len(data),0x004e4942)+data)
print(dest,len(gl['nodes']), 'nodes',dest.stat().st_size,'bytes')
