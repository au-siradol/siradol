"""Prepare the atrium slab ends for the web copy of scene 01."""
from pathlib import Path
import numpy as np
import manifold3d as md
import shapely as sh

src = Path(__file__).resolve().parents[3] / 'outputs/mbm-ref/blender/master/Geometry'
model = np.load(src/'five-final.npz')

def body(i):
    return md.Manifold(md.Mesh64(model[f'v{i}'],model[f'f{i}']))

# PDF pp.35–42 and sections 44–49. The two anchors only select the
# ends of each atrium face. The vertices come from the E1 master cores.
ends = {77: [(-15.69,-7.89),(-1.77,-10.83)],
        78: [(.85,17.79),(-8.65,7.19)],
        79: [(14.91,-9.62),(10.4,4.15)]}

def profile(i):
    v = model[f'v{i}']
    section = sh.Polygon(body(i).slice(7).to_polygons()[0]).simplify(.00001)
    w = np.array(sh.orient_polygons(section, exterior_cw=True).exterior.coords[:-1])
    w = v[np.linalg.norm(w[:,None,:] - v[None,:,:2], axis=2).argmin(1),:2]
    a,b = [np.linalg.norm(w-t,axis=1).argmin() for t in ends[i]]
    w = np.roll(w,-a,axis=0)
    k = (b-a)%len(w)
    assert np.max(np.abs(w[[0,k]] - ends[i])) < .01
    return w,k

# Use the unbroken E4 deck edge just beyond the rounded return as a
# tangent guide. Extend it only to the intersection with the core face.
rim = sh.build_area(sh.MultiLineString([np.vstack([p,p[0]]) for p in body(33).slice(21.8).to_polygons()]))
def rim_end(w,t):
    n = np.array([t[1], -t[0]])
    points = []
    for d in (.55, .95):
        p = w[0] + d*t
        cross = sh.LineString([p-n, p+n]).intersection(rim)
        h = ((sh.get_coordinates(cross)-p) @ n).max()
        assert .35 < h < .55
        points.append(p+h*n)
    a,b = points
    guide = sh.LineString([a-3*(b-a),b+2*(b-a)])
    start = guide.intersection(sh.LineString(w[:2]))
    assert start.geom_type == 'Point' and not start.is_empty
    return np.array(start.coords[0]),b+2*(b-a)

def clip_region(i):
    w,k = profile(i)
    t = w[[0,k]] - w[[-1,k+1]]
    t = t/np.linalg.norm(t,axis=1)[:,None]
    start,a = rim_end(w,t[0])
    b = w[k] + t[1]*1.05
    join = [start,a]
    if i == 79:
        # Here the slab continues behind the rim. End it at the actual
        # east corner with a quadratic tangent to the existing deck arc.
        # A modelling interpolation, not a dimension from the drawings.
        control = (start+a)/2
        join = [(1-s)**2*w[0]+2*s*(1-s)*control+s*s*a for s in np.linspace(0,1,13)[1:]]
    mask = sh.Polygon([*w[k:],w[0],*join,b])
    assert mask.is_valid and sh.Polygon(w).difference(mask).area < 1e-7
    return md.CrossSection([np.array(sh.orient_polygons(mask).exterior.coords[:-1])]).extrude(31).translate((0,0,8))

cutters = {i:clip_region(i) for i in ends}
result = {}
for j in (6,12,14,19,24,33,44,55,66):
    slab = body(j)
    g = slab
    for mask in cutters.values():
        g = g - mask
    # E3 crosses all three cores in the master. Ignore a zero-volume
    # remnant at the rear corner, retaining the thin returns also on E4.
    if j == 19:
        g = md.Manifold.batch_boolean([p for p in g.decompose() if p.volume() > 1e-9],md.OpType.Add)
    g = g.simplify(.00001)
    assert g.status() == md.Error.NoError and g.volume() > .85*slab.volume()
    assert all(abs((g ^ body(i)).volume()) < .0001 for i in ends)
    print('Web deck',j,'trimmed',round(slab.volume()-g.volume(),4),'m³')
    mesh = g.to_mesh64()
    result[f'v{j}']=mesh.vert_properties
    result[f'f{j}']=mesh.tri_verts
# Trace the contact of an exposed floor with each solid core, including
# sloping floors. Sample 3 mm outside the wall to distinguish a real join
# from a deck hidden behind the solid, then project back onto the wall.
def contacts(direction):
    import json
    from collections import defaultdict
    meta = json.loads((src/'five-final.json').read_text())
    cores = (77,78,79,80,83,84)
    triangles, levels = [], []
    for name,desc in meta.items():
        i = int(name)
        if i in cores or i in (13,23,31,42,53,65,73,75,76) or i >= 89:
            continue
        mesh = result if 'v'+name in result else model
        tri = mesh['v'+name][mesh['f'+name]]
        triangles.append(tri)
        levels.extend([int(desc[2])]*len(tri))
    tri = np.concatenate(triangles)
    normal = np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    top = direction*normal[:,2] > .65*np.linalg.norm(normal,axis=1)
    tri,normal,levels = tri[top],normal[top],np.array(levels)[top]
    faces = sh.polygons(tri[:,:,:2])
    tree = sh.STRtree(faces)
    lines = defaultdict(list)
    for i in cores:
        wall = sh.Polygon(body(i).slice(7).to_polygons()[0]).simplify(.00001)
        w = np.array(sh.orient_polygons(wall).exterior.coords)
        cap = model[f'v{i}'][:,2].max()
        for a,b in zip(w,w[1:]):
            length = np.linalg.norm(b-a)
            along = (b-a)/length
            out = np.array([along[1],-along[0]])
            probe = sh.LineString([a+.003*out,b+.003*out])
            idx = tree.query(probe,predicate='intersects')
            spans = sh.intersection(faces[idx],probe)
            valid = sh.length(spans) > 1e-6
            idx = idx[valid]
            if not len(idx):
                continue
            xy = sh.get_coordinates(spans[valid]).reshape(-1,2,2)
            d = np.sort((xy-a) @ along,axis=1)
            slope = -normal[idx,:2]/normal[idx,2,None]
            base = tri[idx,0,2] + ((a-tri[idx,0,:2])*slope).sum(axis=1)
            dz = slope @ along
            # Split at triangle boundaries. When two finishes overlap,
            # keep the exposed top or underside in each interval.
            limits = np.unique(d)
            parts = []
            for lo,hi in zip(limits,limits[1:]):
                if hi-lo < 1e-6:
                    continue
                mid = (lo+hi)/2
                z = base+mid*dz
                hit = np.flatnonzero((d[:,0]<=mid)&(mid<=d[:,1])&(z>1)&(z<cap-.01))
                for m in hit:
                    separation = direction * (z[hit]-z[m])
                    if ((separation>.0001)&(separation<1.9)).any():
                        continue
                    level = levels[idx[m]]
                    parts.append((level,lo,hi,base[m]+lo*dz[m],base[m]+hi*dz[m]))
            # Union coplanar intervals. Preserve changes of slope, stair
            # risers and actual gaps instead of connecting the samples.
            groups = []
            for level,lo,hi,z0,z1 in sorted(parts):
                for g in reversed(groups):
                    if g[0]!=level or lo-g[2]>.002 or abs(z0-g[4])>.003:
                        continue
                    if hi<=g[2]+1e-6:
                        break
                    if abs((g[4]-g[3])-(g[2]-g[1])*(z1-g[3])/(hi-g[1]))<.001:
                        g[2],g[4] = hi,z1
                        break
                else:
                    groups.append([level,lo,hi,z0,z1])
            for level,lo,hi,z0,z1 in groups:
                if hi-lo >= .008:
                    lines[level].append([[*(a+lo*along),z0],[*(a+hi*along),z1]])
    for level,pairs in lines.items():
        key = f'contact{level}'
        result[key] = np.concatenate((result.get(key,np.empty((0,2,3))),np.array(pairs)))
        print('E',level, 'wall contacts',len(pairs), round(np.linalg.norm(np.diff(pairs,axis=1),axis=2).sum(),2))
contacts(1)
contacts(-1)

np.savez(src/'web-joints.npz',**result)
