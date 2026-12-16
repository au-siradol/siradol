"""Blender-only correction. Coordinates are PDF points, page nos. are one-based."""
import numpy as np
import shapely as sh
from shapely.geometry import Polygon,Point,LineString
from shapely.ops import split,unary_union

def xy(x,y):
    return ((x-240.8)/4.316,(304.3-y)/4.316)

def rebuild(doc,parts):
    v=doc[37].get_drawings()
    def pairs(path):
        return [(tuple(a),tuple(b)) for _,a,b in path['items']]
    def orient(lines):
        return [tuple(sorted(l,key=lambda t:t[0]**2+(t[1]-300)**2-480*t[0])) for l in lines]
    low=orient(pairs(doc[35].get_drawings()[13220]))
    south=sorted(orient(pairs(v[7960])),key=lambda l:l[1][0])
    # Register the five common outer string points. The inner edge is clipped on E3.
    delta=np.array([b[1] for b in south[:5]])-np.array([a[1] for a in low[2:]])
    shift=delta.mean(axis=0)
    print('36 to 38 shift, residual m',shift,np.linalg.norm(delta-shift,axis=1).max()/4.316)
    assert np.linalg.norm(delta-shift,axis=1).max()<.6
    first=[tuple(tuple(np.array(t)+shift) for t in l) for l in low]+south[5:9]
    assert (len(first),len(south))==(11,25)
    second=south[9:]
    upper=list(reversed(orient([pairs(v[8158])[1],*pairs(v[8159])])))
    assert len(upper)==8
    print('counts',len(first),len(second),len(upper),first[-1],second[0])
    def region(coords):return Polygon([xy(*q) for q in coords]).buffer(0)
    def shape(p):return Polygon(p['outer'],p.get('holes',[])).buffer(0)
    def polygons(g):
        return [a for a in sh.get_parts(g) if a.geom_type=='Polygon' and a.area>1.e-7]
    def flat(a,z):
        return dict(outer=list(a.exterior.coords)[:-1],holes=[list(r.coords)[:-1] for r in a.interiors],z=round(z,5))
    # Keep the existing gallery outline. Follow the measured stair string by the lift.
    edge=pairs(v[8158])[2]
    head=region([*edge,*[a for a,b in pairs(v[16664])[11::-1]],(335.695892,403.391044),(325.402232,400.896396),(324.159224,401.422948),(323.291708,402.441524),(318.48,399.24),(309.5,385)])
    run=region([(176,445),(283,433),upper[0][0],upper[1][0],upper[2][0],upper[3][0],upper[4][0],
                (318.48,414.42),upper[5][0],upper[6][0],upper[7][0],(344,402),(332,455),(305,491),(180,495)])
    # Clip sloping cells at the string without changing the heights of retained corners.
    result=[];domain=[]
    for p in parts:
        g=shape(p)
        if 'zs' not in p:
            if p['z']==17.28 and g.intersects(head):
                result.extend(flat(f,p['z']) for f in polygons(g-head))
                domain.extend(polygons(g.intersection(head)))
            else:result.append(p)
            continue
        if not g.intersects(run):
            result.append(p);continue
        domain.extend(polygons(g.intersection(run)))
        for f in polygons(g-run):
            rec=flat(f,0);del rec['z']
            def height(q):
                pts=p['outer'];zs=p['zs'];best=(1e8,0)
                for i,a in enumerate(pts):
                    b=pts[i-1];u=b[0]-a[0];w=b[1]-a[1]
                    t=max(0,min(1,((q[0]-a[0])*u+(q[1]-a[1])*w)/(u*u+w*w+1e-20)))
                    best=min(best,((q[0]-a[0]-t*u)**2+(q[1]-a[1]-t*w)**2,zs[i]+t*(zs[i-1]-zs[i])))
                return best[1]
            rec['zs']=[height(q) for q in rec['outer']]
            result.append(rec)
    # Floors outside the stair ribbon are never cut for the inner service stair.
    footprint=unary_union(domain).buffer(.0001,join_style=2).buffer(-.0001,join_style=2)
    print('footprint',footprint.geom_type,footprint.area)

    # The first two risers descend to the E2 door beyond the E3 cut plane.
    front=region([l[0] for l in first[:7]]+[l[1] for l in first[:7][::-1]])
    footprint=footprint.union(front).buffer(.009,join_style=2).buffer(-.009,join_style=2).simplify(.002)
    steps=[]
    rest=footprint
    for j,line in enumerate(first+second+upper):
        a,b=[np.array(xy(*pt)) for pt in line]
        vec=(b-a)/np.linalg.norm(b-a)
        if j:
            cut=LineString([a-vec*4,b+vec*4])
            pieces=list(split(rest,cut).geoms)
            c=(a+b)/2
            # Going up, the landing is to the left of the outward-pointing cut.
            past=[];future=[]
            for g in pieces:
                x,y=np.array(g.representative_point().coords[0])-c
                (past if vec[0]*y-vec[1]*x<0 else future).append(g)
            if not past or not future:raise ValueError((j,len(pieces),rest.area))
            steps.extend(flat(g,11.34+.18*j) for g in past if g.area>1e-6)
            rest=unary_union(future)
    steps.extend(flat(g,17.64) for g in polygons(rest))
    assert len(steps)==35
    for i,s in enumerate(steps):
        assert abs(s['z']-11.34-.18*(i+1))<.0001
        if i:assert shape(s).boundary.intersection(shape(steps[i-1]).boundary).length>2

    for x,y,z in [(236.3,482.9,13.32),(303.6,445.9,16.2),(325.8,390.2,17.64)]:
        values=[s['z'] for s in steps if shape(s).covers(Point(xy(x,y)))]
        assert values==[z],(x,y,values)
    assert abs(sum(shape(s).area for s in steps)-footprint.area)<.0001
    return result,steps
