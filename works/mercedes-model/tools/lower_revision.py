"""Local plan corrections. Coordinates read on the registered 3 px/pt plan crops,
whose upper left is (40,145) pt. Remaining curved edges are line readings."""
from shapely.geometry import Polygon
from shapely.ops import unary_union

def patch(data):
    k=data['scale']['pt_per_m']
    cx,cy=data['scale']['centre_pt']
    def region(points):
        return Polygon([((40+x/3-cx)/k,(cy-145-y/3)/k) for x,y in points])
    def edit(parts, zone, level):
        result=[]
        for p in parts:
            if 'zs' in p:
                result.append(p)
                continue
            shape=Polygon(p['outer'],p.get('holes',[])).buffer(0)
            for geom,z in [(shape.difference(zone),p.get('z')), (shape.intersection(zone),level)]:
                if z is None:continue
                for g in getattr(geom,'geoms',[geom]):
                    if g.geom_type=='Polygon' and g.area>0.0001:
                        result.append(dict(z=z,outer=list(g.exterior.coords),holes=[list(h.coords) for h in g.interiors]))
        return result
    # p37 Luftraum beside the eastern office wall. The outer edge is clipped by the existing facade.
    # Detail on p37, crop origin (330,350) PDF pt rendered at 4 px/pt.
    void=Polygon([((330+x/4-cx)/k,(cy-350-y/4)/k) for x,y in
                  [(66,59),(112,84),(42,219),(24,219),(38,167),(51,116)]])
    mezz=data['mezzanine']
    if not mezz.get('user'):   # the user's own outline (outlines.json) is left as drawn
        mezz['parts']=edit([dict(p,z=mezz['z']) for p in mezz['parts']],void,None)
    # p36 bay between transverse ribs, containing the second +10.24 mark.
    sw=region([(199,558),(263,547),(271,570),(282,597),(301,632),(247,654)])
    l=data['l2l'];l['parts']=edit(l['parts'],sw,10.24)
    # p36 south facade slot between consecutive fins at the +5.62 mark.
    slot=region([(582,1030),(652,1025),(656,1040),(582,1048)])
    l['parts']=edit(l['parts'],slot,None)
    # p37 southern gallery: adjacent cells bounded by radial ribs and curved edges.
    # (the +13.32 cell is gone, 2026-12-15: the south stair's landing is +13.22 on p.38, built with
    # the stair in race_hall.py; the +15.12 cell is the stair's head)
    for poly,z in [([(621,967),(682,959),(688,977),(627,987)],15.12)]:
        l['parts']=edit(l['parts'],region(poly),z)
    # Visible enclosed ground-floor rooms (club, drum/technical rooms, depot).
    # Digitized on full p34 at 1.4 pixels/pt; the passage continues off-sheet.
    def measured(points, zoom, origin=(0,0)):
        return Polygon([((origin[0]+x/zoom-cx)/k,(cy-origin[1]-y/zoom)/k) for x,y in points])
    perimeter=[(48,433),(48,388),(76,354),(95,320),(119,282),(133,268),(156,254),
        (194,243),(232,234),(269,229),(305,226),(345,226),(391,228),(429,232),
        (452,230),(476,230),(502,233),(525,240),(544,251),(562,266),(576,285),
        (586,305),(592,328),(592,349),(587,374),(577,398),(560,422),(540,446),
        (518,465),(491,483),(466,497),(433,510),(431,552),(428,581),(422,600),
        (412,614),(399,625),(385,632),(370,634),(234,634),(234,526),(202,529),
        (202,563),(190,584),(170,633),(155,678),(139,727),(48,727),(48,692),
        (63,676),(75,656),(83,634),(101,544),(48,494)]
    ground=measured(perimeter,1.4)
    data['ground_plan']=dict(outer=list(ground.exterior.coords),holes=[],source_page=34)
    # Threshold at the intersection of the glass line and diagonal on p35.
    landing=measured([(100,111),(118,132),(96,139)],5,(78,260))
    data['floors']['L1']['parts']=edit(data['floors']['L1']['parts'],landing,5.48)
    # p38, approach between the southern core, tribune rows and the stair down.
    # Points read on the 2x plan detail with origin (295,630) in rendered pixels.
    approach=measured([(172,76),(211,75),(249,70),(284,62),(318,53),(349,48),
                       (352,73),(351,99),(348,125),(345,144),(324,140),
                       (303,123),(276,106),(248,92),(218,82),(190,78)],2,(147.5,315))
    floor=data['floors']['L3']
    floor['parts']=edit(floor['parts'],approach,17.64)
    # Subdivide on radial station lines before triangulation. An end mark then
    # lies on a constant-height edge instead of inside a long diagonal triangle.
    import math
    from shapely.geometry import LineString
    from shapely.ops import split
    centre=Polygon(floor['rooms']['void']).centroid
    angle=lambda x,y: math.atan2(y-centre.y,x-centre.x)
    hi=angle(15.16,-15.73)
    lo=angle(14.55,-32.81)
    def height(x,y):
        a=angle(x,y)
        return round(17.64-1.44*max(0,min(1,(a-hi)/(lo-hi))),5)
    refined=[]
    for part in floor['parts']:
        if 'zs' not in part:
            refined.append(part)
            continue
        pieces=[Polygon(part['outer']).buffer(0)]
        for i in range(65):
            a=hi+(lo-hi)*i/64
            ray=LineString([(centre.x,centre.y),(centre.x+100*math.cos(a),centre.y+100*math.sin(a))])
            pieces=[piece for g in pieces for piece in split(g,ray).geoms if piece.area>1e-9]
        for g in pieces:
            ring=list(g.exterior.coords)[:-1]
            refined.append(dict(outer=ring,zs=[height(*pt) for pt in ring]))
    floor['parts']=refined
    # p35 covered entrance. Follow the continuous outer arc from wall junction
    # to wall junction, across the projected columns. Sampled in the 2x detail.
    from scipy.interpolate import PchipInterpolator
    import numpy as np
    porch_arc=[(166,56),(149,59),(128,65),(106,74),(86,86),(69,101),
               (54,119),(42,139),(34,161),(29,184),(28,207),(29,228),
               (33,249),(39,270),(47,286),(54,290)]
    arc=np.array(porch_arc,float)
    station=np.r_[0,np.cumsum(np.linalg.norm(np.diff(arc,axis=0),axis=1))]
    curve=PchipInterpolator(station,arc)(np.linspace(0,station[-1],129))
    trim=measured([*map(tuple,curve),(0,300),(0,0),(166,0)],2,(45,140))
    l1=data['floors']['L1']
    l1['parts']=edit(l1['parts'],trim,None)
    edge=Polygon(data['l1']['edge']).difference(trim)
    data['l1']['edge']=list(max(getattr(edge,'geoms',[edge]),key=lambda g:g.area).exterior.coords)
    # p37 east sanitary suite, outer faces from the 2x detail at (275,280).
    # Its partitions continue through the former floor edge below the east core.
    suite=measured([(57,127),(98,116),(129,108),(143,108),(141,145),
                    (136,179),(128,218),(117,222),(94,217),(67,204)],2,(275,280))
    polygons=[Polygon(p['outer'],p.get('holes',[])) for p in mezz['parts']]
    united=unary_union([*polygons,suite]) if not mezz.get('user') else unary_union(polygons)
    mezz['parts']=[dict(outer=list(g.exterior.coords),holes=[list(r.coords) for r in g.interiors],z=mezz['z'])
                   for g in getattr(united,'geoms',[united])]
    # The enclosed southeastern rooms on p34 are detached from the depot
    # outline in the clipped plan. Preserve the separate measured footprint.
    southeast=measured([(445,17),(531,32),(507,163),(420,148)],2,(140,425))
    data['ground_rooms']=[dict(outer=list(southeast.exterior.coords),holes=[],source_page=34)]
    # p35 east threshold: the projecting diagonal is the adjoining ramp.
    # Clip just the detour between the two points on the continuous facade.
    ramp_detour=measured([(345.610,400.145),(342.968,403.849),(350,409),(355,397)],1)
    l1['parts']=edit(l1['parts'],ramp_detour,None)
    outline=Polygon(data['l1']['edge']).difference(ramp_detour)
    data['l1']['edge']=list(max(getattr(outline,'geoms',[outline]),key=lambda g:g.area).exterior.coords)
    # p34 west passage: two coincident vector strokes run past the projected
    # posts. Follow the shared stroke only within the visible plan crop.
    ground=data['ground_plan']['outer']
    def metric(x,y): return ((x-cx)/k,(cy-y)/k)
    xcut=48/1.4
    ycut=349.203+(xcut-30.398)*(360.869-349.203)/(43.1273-30.398)
    start=min(range(len(ground)),key=lambda i: abs(ground[i][0]-metric(xcut,494/1.4)[0])+abs(ground[i][1]-metric(xcut,494/1.4)[1]))
    assert ground[start-1][0] > ground[start][0]
    ground[start-1:start+1]=[metric(73.023,388.268),metric(43.1273,360.869),metric(xcut,ycut)]
