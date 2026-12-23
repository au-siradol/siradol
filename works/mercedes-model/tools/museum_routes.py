"""Trace two interpretive walks on the verified mesh, in Blender metres."""
from pathlib import Path
import json
import numpy as np
import shapely as sh
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra, connected_components
root = Path(__file__).resolve().parents[3]
base=root/'outputs/mbm-ref/blender/master'
src=base/'Geometry'
mesh=np.load(src/'five-final.npz')
meta=json.loads((src/'five-final.json').read_text())
control=json.loads((base/'data/geometry.json').read_text())['control']
points=np.load(src/'nav.npy')
for i in (77,78,79,80,83,84):
    edge=sh.MultiPoint(mesh['v'+str(i)][:,:2]).convex_hull.buffer(.12)
    points=points[~sh.contains_xy(edge,points[:,0],points[:,1])]
def rails(name):
    r=np.array(control[name])[::-1]
    return np.column_stack([(r[:,:2]+r[:,2:4])*.5,r[:,4:].mean(axis=1)])

def path(way,lo,hi,ids):
    # prefer wide routes, penalise lateral excursions onto display surfaces
    p=points[(points[:,2]>=lo)&(points[:,2]<=hi)&np.isin(points[:,3],ids)]
    xyz=p[:,:3]
    tree=cKDTree(xyz)
    e=tree.query_pairs(.327,output_type='ndarray')
    v=xyz[e[:,1]]-xyz[e[:,0]]
    e=e[(np.abs(v[:,2])<=.213)&(np.linalg.norm(v[:,:2],axis=1)<.24)]
    density=np.bincount(e.ravel(),minlength=len(p))
    edge_distance=cKDTree(xyz[density<8]).query(xyz)[0]
    cost=1+6*np.maximum(0,1-edge_distance/1.4)**2
    dist=np.linalg.norm(xyz[e[:,0]]-xyz[e[:,1]],axis=1)
    graph=csr_matrix((dist*cost[e].mean(1),tuple(e.T)),shape=(len(p),len(p)))
    _,label=connected_components(graph,directed=False)
    d,ix=tree.query(np.array(way))
    result=[]
    print('plan',lo, 'nearest', np.round(d,2), 'regions',label[ix],flush=True)
    for a,b in zip(ix,ix[1:]):
        if label[a]!=label[b]:
            raise ValueError(f'Unconnected anchors {p[a]} and {p[b]}')
        _,pred=dijkstra(graph,directed=False,indices=a,return_predecessors=True)
        indices=[b]
        while indices[-1]!=a:indices.append(pred[indices[-1]])
        result.extend(indices[:0:-1])
    result.append(ix[-1])
    return p[result]

def ramp(k):
    return rails('mythos'+str(k))
def stair(k):
    return np.array(control['stair '+['A1','B1','C1','A2'][k]]).mean(axis=1)[::-1]
E=[0,5.62,11.34,17.28,21.96,26.64,31.32,36,41.58]
foot=np.array(control['foot']).mean(axis=1)
landing=np.array(control['link_end']).mean(axis=1)
guide=[
    ([[-36,15.8,5.62],[-29.62,12.64,5.62],[-20.6,8.55,5.62],[-10,6.2,5.62],[-5,8,5.62]],5.6,5.65,[1]),
    ([[-5,8,41.58],[1,6,41.58],[7,8.35,41.58],[15,9,41.58],[23,4,41.58],[24,-3,41.58],[19,-11.8,41.58],[7,-15.4,41.58],[-5,-18,41.58],[-14,-17.6,41.58],ramp(7)[0]],41.54,41.61,[70,71,62]),
    ([ramp(7)[-1],[-24,14,37.08],rails('link7')[0]],37.06,37.12,[67,61,50,62,60]),
    ([rails('link7')[-1],[-7,-31,36],np.r_[landing[3],36.54]],35.96,36.56,[66,54,69,60]),
    ([np.r_[foot[3],31.32],[-29,14,31.32],np.r_[landing[2],31.86]],31.3,31.88,[48,55,43,59,69,54]),
    ([np.r_[foot[2],26.64],[26,15,26.64],np.r_[landing[1],27.18]],26.62,27.2,[37,44,32,47,59,43]),
    ([np.r_[foot[1],21.96],[0,-31,21.96],np.r_[landing[0],22.50]],21.94,22.52,[26,33,19,36,47,32]),
    ([np.r_[foot[0],17.28],[-26,12,17.28],[1.92,18.56,17.28]],17.26,18.39,[19,36,25,14,24,20,18]),
    ([ramp(3)[-1],[21,-13,18.05],[21,-22,17.5],[2,-41,13.7],[-13.76,-34.4,11.52],[-23,-20,11.34]],11.31,18.39,[25,20,14,24,18,6,19,7]),
    ([[1.92,18.4,18.36],ramp(3)[-1]],18.33,18.39,[25])
]
# Points without a supporting walk (lift and unconfirmed transition) are
# explicitly dashed. The hand-picked room centres are editorial waypoints.
labels = {
    0: {0:'Entrance · E1', -1:'Atrium lift'},
    1: {0:'Arrival · E8', 2:'Preshow', 4:'Mythos 1'},
    3: {1:'Collection 1'}, 4: {1:'Collection 2'}, 5: {1:'Collection 3'},
    6: {1:'Collection 4'}, 7: {1:'Collection 5'},
    8: {2:'South stair', -1:'Mythos 7 · Races and Records'}
}
def section(pts,level,marks):
    return [[round(float(x),3),round(float(z),3),round(float(-y),3),marks.get(j),level]
            for j,(x,y,z) in enumerate(pts)]
def walk(j):
    anchors,lo,hi,ids = guide[j]
    surface = points[(points[:,2]>=lo)&(points[:,2]<=hi)&np.isin(points[:,3],ids)]
    tree = cKDTree(surface[:,:3])
    # Enter through the southern revolving door on p.35. Cross E8 north
    # of the east core to avoid doubling back through Mythos 1 (p.43).
    if j in (0,1):
        a = np.array(anchors)
        s = np.r_[0, np.linalg.norm(np.diff(a,axis=0),axis=1).cumsum()]
        t = np.unique(np.r_[s, np.arange(0,s[-1],.36)])
        q = CubicSpline(s,a,bc_type='natural')(t)
        d = tree.query(q)[0]
        print(j, 'direct', s[-1], d.max(), q[d.argmax()])
        assert d.max() < .15
        return section(q,1 if j==0 else 8,{int(t.searchsorted(s[k])):v for k,v in labels[j].items()})
    raw=path(*guide[j])
    p,p_ids=raw[:,:3],raw[:,3]
    # Round grid turns only as far as the local walking surface permits.
    # Taper the endpoint corrections to keep the measured joins fixed.
    q = p.copy()
    indices = np.arange(len(p))
    for sigma in (18,14,10,7,5,3,2):
        smooth = gaussian_filter1d(p,sigma,axis=0,mode='mirror')
        for idx in (0,-1):
            dist = np.abs(indices - indices[idx])
            smooth += np.exp(-.5*(dist/sigma)**2)[:,None]*(p[idx]-smooth[idx])
        smooth[[0,-1]] = p[[0,-1]]
        if tree.query(smooth)[0].max() < .145:
            q = smooth
            break
    print('fair',j,sigma,np.linalg.norm(np.diff(q,axis=0),axis=1).sum().round(1))
    marks={int(np.argmin(np.linalg.norm(p-guide[j][0][i],axis=1))):label
           for i,label in labels.get(j,{}).items()}
    keep=sorted(set(range(0,len(p),4)) | set(marks) | {len(p)-1})
    result=section(q,[1,8,7,7,6,5,4,3,3,3][j],marks)
    if j==8:
        for row,id_ in zip(result,p_ids):
            row[4]=int(meta[str(int(id_))][2])
    return [result[i] for i in keep]

def ease(rows, joint, before, after, head=None, tail=None, keep=False):
    """Replace the corner at a joint by one curve, tangent to the walk on both sides.

    joint is a row of the leg; before and after are the plan lengths given up on
    each side. A named station inside the stretch stays on the curve. head or tail
    is the direction to match where the stretch meets a leg shared with Mythos.
    Heights are read again from the walking surface, or with keep taken from the
    old line, which already slopes evenly over treads.
    """
    xy = np.array([[r[0], -r[2]] for r in rows])
    s = np.r_[0, np.linalg.norm(np.diff(xy, axis=0), axis=1).cumsum()]
    at = s[next(i for i, r in enumerate(rows) if r is joint)]
    i = int(np.argmin(np.abs(s-max(0, at-before))))
    j = int(np.argmin(np.abs(s-min(s[-1], at+after))))
    knots = [i]+[k for k in range(i+1, j) if rows[k][3]]+[j]
    unit = lambda v: v/np.linalg.norm(v)
    a = unit(xy[i]-xy[i-1]) if head is None else unit(np.array(head))
    b = unit(xy[j+1]-xy[j]) if tail is None else unit(np.array(tail))
    u = np.r_[0, np.linalg.norm(np.diff(xy[knots], axis=0), axis=1).cumsum()]
    curve = CubicSpline(u, xy[knots], bc_type=((1, a), (1, b)))
    t = np.unique(np.r_[u, np.arange(0, u[-1], .25)])
    q = curve(t)
    z = np.array([r[1] for r in rows])
    out = []
    for n, (x, y) in enumerate(q):
        k = i+int(np.argmin(np.linalg.norm(xy[i:j+1]-[x, y], axis=1)))
        fixed = np.flatnonzero(np.isclose(u, t[n]))
        if len(fixed):
            out.append(rows[knots[fixed[0]]])
            continue
        near = points[(np.abs(points[:, 0]-x) < .3) & (np.abs(points[:, 1]-y) < .3)
                      & (np.abs(points[:, 2]-z[k]) < .45)]
        d = np.linalg.norm(near[:, :2]-[x, y], axis=1)
        assert len(d) and d.min() < .145, ('curve leaves the floor', x, y, z[k])
        w = 1/(d[d < d.min()+.12]+.02)
        h = (near[d < d.min()+.12, 2]*w).sum()/w.sum()
        if keep:
            h = np.interp(s[i]+(s[j]-s[i])*t[n]/u[-1], s, z)
        out.append([round(float(x), 3), round(float(h), 3), round(float(-y), 3), None, rows[k][4]])
    return rows[:i]+out+rows[j+1:]

def soften(rows, sigma=.3):
    """Round the breaks in height where a flat meets a stair or a step.

    Even slopes and flats keep their heights, and so do both ends and every
    station. Rows are added only where the rounded line needs them.
    """
    p = np.array([r[:3] for r in rows], dtype=float)
    s = np.r_[0, np.linalg.norm(np.diff(p[:, [0, 2]], axis=0), axis=1).cumsum()]
    keep = np.r_[True, np.diff(s) > 1e-6]
    fine = np.arange(-2, s[-1]+2, .05)
    z = np.interp(fine, s[keep], p[keep, 1])
    smooth = gaussian_filter1d(z, sigma/.05, mode='nearest')
    for x in [0, s[-1]]+[s[i] for i, r in enumerate(rows) if r[3]]:
        smooth += np.exp(-.5*((fine-x)/sigma)**2)*(np.interp(x, fine, z)-np.interp(x, fine, smooth))
    out = [rows[0]]
    for i in range(1, len(rows)):
        a, b = rows[i-1], rows[i]
        n = max(1, int(np.ceil((s[i]-s[i-1])/.2)))
        bent = abs(np.interp([s[i-1], s[i]], fine, smooth-z)).max() > .004
        for j in range(1, n+1) if bent else [n]:
            if j == n:
                y = b[1] if b[3] or i == len(rows)-1 else round(float(np.interp(s[i], fine, smooth)), 3)
                out.append([b[0], y, b[2], b[3], b[4]])
                continue
            t = j/n
            out.append([round(a[0]+(b[0]-a[0])*t, 3),
                        round(float(np.interp(s[i-1]+(s[i]-s[i-1])*t, fine, smooth)), 3),
                        round(a[2]+(b[2]-a[2])*t, 3), None, (a if t < .5 else b)[4]])
    return out

def heading(a, b):
    return [b[0]-a[0], a[2]-b[2]]

def length(rows):
    return sum(np.hypot(b[0]-a[0],b[2]-a[2]) for a,b in zip(rows,rows[1:]))

def build():
    first=walk(0)+['gap']+walk(1)
    for k in range(7,2,-1):
        p=ramp(k)
        # The first straight landing can span nearly six metres. Sample it
        # from the joint so the next storey begins there when exploded.
        count=int(np.ceil(np.linalg.norm(p[1]-p[0])/.35))
        p=np.vstack([np.linspace(p[0],p[1],count+1)[1:],p[2:]])
        leg=section(p,k,{len(p)-1:f'Mythos {9-k}'})
        if k==7:
            first+=leg
            mythos=[]
        else:
            mythos+=leg
    collection=walk(2)[1:]+section(rails('link7')[1:-1],7,{})
    turn=len(collection)
    joins=[]
    for k in range(3,-1,-1):
        collection+=walk(6-k)
        top=collection[-1]
        # 29 nosings, three flights. The landing on the link sits one step above.
        p=np.vstack([landing[k],stair(k),foot[k]])
        mid=(p[:-1]+p[1:])*.5
        z=E[k+3]+.18*np.arange(29,-1,-1)
        treads=section(np.c_[mid,z],k+4,{})
        joins.append((top,treads))
        collection+=treads
    collection+=walk(7)
    last=walk(9)
    last[-1][3]='Mythos 6'
    # The shared finish is kept as published: equal paths on the grid can be
    # chosen differently by another NumPy or SciPy version.
    end=json.loads((Path(__file__).with_name('museum_finish.json')).read_text())
    near=lambda x,z: min(end,key=lambda r:np.hypot(r[0]-x,r[2]-z))
    end=ease(end,near(16.6,29.9),6,6,keep=True)
    end=ease(end,near(-12.6,34.75),5,6,keep=True)
    end=soften(end)
    # Collection shares Mythos 2 and Mythos 6 with the other walk. Only its
    # own side of those stations bends.
    collection=[first[-1]]+collection
    corner=collection[turn+1]
    collection=ease(collection,collection[0],0,6,head=heading(first[-3],first[-1]))
    # Down the link, round Collection 1 and back up. Crossing the station
    # almost square to both legs keeps the loop open.
    station=next(r for r in collection if r[3]=='Collection 1')
    legs=collection[collection.index(corner):collection.index(station)+1]
    collection=ease(collection,corner,3.5,length(legs),tail=[-.35,1])
    collection=ease(collection,station,0,6,head=[-.35,1])
    for top,treads in joins:
        collection=ease(collection,top,4.5,length([top]+treads[:3]))
        collection=ease(collection,treads[-1],.6,4)
    collection=soften(collection)[1:]
    # Each Mythos ramp starts with a straight landing between two corners.
    # One curve through the station takes both.
    mythos=[first[-1]]+mythos
    for name in ['Mythos 2','Mythos 3','Mythos 4','Mythos 5']:
        station=next(r for r in mythos if r[3]==name)
        first_one=name=='Mythos 2'
        mythos=ease(mythos,station,0 if first_one else 3,8.8,head=heading(first[-3],first[-1]) if first_one else None)
    mythos=soften(mythos)[1:]
    last=ease(last,last[-1],7,0,tail=heading(last[-1],end[2]))
    collection+=['gap']+last
    tree=cKDTree(points[:,:3])
    lines=['// Generated by museum_routes.py. Metres [east, elevation, south, station, storey].']
    for name,rows in [('start',first),('mythos',mythos),('collection',collection),('finish',end)]:
        probes=[]
        chain=rows if name=='start' else ([mythos[-1]] if name=='finish' else [first[-1]])+rows
        for a,b in zip(chain,chain[1:]):
            if 'gap' in [a,b]:continue
            u,v=[np.array([r[0],-r[2],r[1]]) for r in [a,b]]
            probes.extend(np.linspace(u,v,max(2,1+int(np.ceil(np.linalg.norm(u-v)/.15)))))
        d,_=tree.query(probes)
        print(name,len(rows),len(probes),'max grid distance',d.max(),probes[np.argmax(d)])
        assert d.max()<.20
        lines.append('const '+name+' = [\n'+',\n'.join(json.dumps(a,ensure_ascii=False,separators=(',',':')) for a in rows)+'\n];')
    lines.append('''// X and Z follow the same horizontal registration as the packed mesh.
const planScale = 4.316 / 4.360;
function register(row) {
  if (row === "gap") return row;
  const [east, elevation, south, station, level] = row;
  return [east * planScale, elevation, south * planScale, station, level];
}
export const routes = [mythos, collection].map(path => ({route: [...start, ...path, ...finish].map(register)}));''')
    (root/'works/mercedes-benz-museum/promenade.js').write_text('\n'.join(lines)+'\n')

if __name__=='__main__':
    build()
