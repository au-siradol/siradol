"""Build the presentation mesh from the 4.360 study and its traced perimeter.

Requires NumPy, SciPy, Shapely 2 and manifold3d. The comparison mesh stays unchanged.
Run from the mercedes-model checkout. All distance controls below are display
tolerances in model metres, not dimensions inferred from the photographs.
"""
import json
import struct
from pathlib import Path

import numpy as np
import shapely as sh
from scipy.interpolate import CubicSpline
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

import facade_closures
import facade_soffits
import facade_walls
import floor_voids

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / 'works/mercedes-model/scale-slopes/museum-4360.glb'
TARGET = ROOT / 'works/mercedes-benz-museum/museum-smooth.glb'
TRACE = ROOT / 'outputs/mbm-ref/blender/master/data/geometry.json'
BAND = 0.85
STEP = 0.38


def length(a):
    return np.linalg.norm(a, axis=-1)


def section(v, f):
    a, b, c = v[f].transpose(1, 0, 2)
    return np.cross(b-a, c-a)


def edges(f):
    return np.sort(np.stack([f, np.roll(f, -1, axis=1)], axis=2).reshape(-1, 2), axis=1)


def refine(vertices, faces, ring):
    # Split both triangles of every selected edge. Re-use a common midpoint
    # even at a sharp crease. No vertices are welded between solids.
    v, f = vertices.copy(), faces.copy()
    for _ in range(4):
        e, idx = np.unique(edges(f), axis=0, return_inverse=True)
        distance = sh.distance(sh.points(v[:, [0, 2]]), ring)
        span = length(v[e[:, 0]][:, [0, 2]] - v[e[:, 1]][:, [0, 2]])
        pick = ((distance[e].max(axis=1) < BAND) & (span > STEP) &
                (span < 3.5) & (abs(distance[e[:,0]]-distance[e[:,1]]) < .42*span))
        near = np.where(pick)[0]
        q = v[e[near]].mean(axis=1)[:, [0, 2]]
        pick[near] &= sh.distance(sh.points(q), ring) < BAND
        # Avoid precision loss in thin coplanar slivers before splitting.
        a = section(v, f)
        ext = length(np.diff(v[e],axis=1)[:,0])[idx].reshape(-1,3).max(axis=1)
        thin = length(a) < np.maximum(.00012*ext, .000001)
        pick[idx.reshape(-1,3)[thin].ravel()] = False
        if not pick.any():
            break
        mid = np.full(len(e), -1, int)
        mid[pick] = np.arange(pick.sum()) + len(v)
        v = np.vstack([v, v[e[pick]].mean(axis=1)])
        mids = mid[idx].reshape(-1, 3)
        count = (mids >= 0).sum(axis=1)
        result = [f[count == 0]]
        for k in (1, 2, 3):
            ids = count == k
            if not ids.any():
                continue
            tri, mid = f[ids], mids[ids]
            if k < 3:
                # Rotate so the first k consecutive sides have been split.
                first = ((mid < 0).argmax(1)+1 if k == 2 else (mid >= 0).argmax(1))
                perm = (first[:, None] + np.arange(3)) % 3
                tri, mid = (np.take_along_axis(t, perm, 1) for t in (tri, mid))
            a, b, c = tri.T
            u, w, t = mid.T
            def emit(*cols):
                result.append(np.column_stack(cols))
            if k == 1:
                emit(a, u, c)
                emit(u, b, c)
            elif k == 2:
                emit(u, b, w)
                left = length(v[a]-v[w]) < length(v[u]-v[c])
                emit(a[left], u[left], w[left])
                emit(a[left], w[left], c[left])
                emit(a[~left], u[~left], c[~left])
                emit(u[~left], w[~left], c[~left])
            else:
                emit(a, u, t)
                emit(u, b, w)
                emit(t, w, c)
                emit(u, w, t)
        f = np.vstack(result)
    return v, f


def curve_field(v, ring, spline):
    # Use one horizontal displacement field for all storeys and both
    # sides of every joint. It vanishes at the traced polygon vertices.
    q = v[:, [0, 2]]
    points = sh.points(q)
    t = sh.line_locate_point(ring, points)
    line = sh.get_coordinates(sh.line_interpolate_point(ring, t))
    u = np.clip(length(q-line) / BAND, 0, 1)
    delta = (spline(t)-line) * ((1-u)**2 * (1+2*u))[:, None]
    out = np.zeros_like(v)
    out[:, [0, 2]] = delta
    return out


def shade(v, f, scale):
    # Split only the normal fans at hard edges. Corner angles weight the
    # normals, so a long fan of tiny triangles cannot bias a curved face.
    normal = section(v, f)
    normal /= np.maximum(length(normal)[:, None], 1e-18)
    e = edges(f)
    order = np.lexsort((e[:, 0], e[:, 1]))
    i, j = order[::2], order[1::2]
    assert np.array_equal(e[i], e[j])
    smooth = (normal[i//3]*normal[j//3]).sum(axis=1) > np.cos(np.radians(28))
    i, j = i[smooth], j[smooth]
    nxt = np.arange(f.size).reshape(-1, 3)[:, [1, 2, 0]].ravel()
    assert np.array_equal(f.ravel()[i], f.ravel()[nxt[j]])
    src, dst = np.r_[i, j], np.r_[nxt[j], nxt[i]]
    graph = coo_matrix((np.ones(len(src)), (src, dst)), shape=(f.size, f.size))
    n, fan = connected_components(graph, directed=False)
    p = v[f]
    a, b = np.roll(p, 1, axis=1)-p, np.roll(p, -1, axis=1)-p
    angles = np.arctan2(length(np.cross(a, b)), (a*b).sum(axis=2))
    normals = np.zeros((n, 3))
    np.add.at(normals, fan, (angles[:, :, None]*normal[:, None]).reshape(-1, 3))
    # glTF applies inverse-transpose during rendering.
    normals *= scale
    size = length(normals)
    normals[size < 1e-12] = [0, 1, 0]      # a needle without area shows nothing
    normals /= length(normals)[:, None]
    vertex = np.empty(n, int)
    vertex[fan] = f.ravel()
    assert np.array_equal(vertex[fan], f.ravel())
    assert np.allclose(length(normals), 1)
    return v[vertex] / scale, normals, fan.reshape(-1, 3)

def protect_joints(part, v, f, delta, neighbours):
    # Conservative broad phase: inflate each refined facet by more than twice
    # the maximum displacement. Leave the entire triangle at all potential
    # contacts unchanged, even between differently tessellated components.
    owner, lower, upper, tree = neighbours
    ids = np.where((length(delta)[f] > 1e-8).any(axis=1))[0]
    pad = .055
    assert length(delta).max() < pad/2
    for k in range(0, len(ids), 2000):
        candidates = ids[k:k+2000]
        tri = v[f[candidates]]
        lo, hi = tri.min(1)-pad, tri.max(1)+pad
        ia, ib = tree.query(sh.box(lo[:,0],lo[:,2],hi[:,0],hi[:,2]))
        match = ((owner[ib] != part) & (lo[ia,1] <= upper[ib,1]) &
                 (hi[ia,1] >= lower[ib,1]))
        delta[f[candidates[np.unique(ia[match])]]] = 0


def build():
    buf = SOURCE.read_bytes()
    end = 20 + struct.unpack_from('<I', buf, 12)[0]
    doc = json.loads(buf[20:end])
    ac, views = doc['accessors'], doc['bufferViews']
    def read(i):
        a = ac[i]
        return np.frombuffer(buf, offset=end+8+views[a['bufferView']]['byteOffset'],
                             dtype='<f4' if a['type']=='VEC3' else '<u4',
                             count=a['count']*(3 if a['type']=='VEC3' else 1)).reshape(-1, 3)
    doc['asset']['generator'] = 'Mercedes-Benz Museum / white presentation study'
    doc['accessors'], doc['bufferViews'] = [], []
    doc['extras']['notes'] = 'Display interpolation only. Use museum-4360.glb for measurements.'
    doc['materials'].append({
        'name': 'Atrium skylight',
        'alphaMode': 'BLEND',
        'pbrMetallicRoughness': {'baseColorFactor': [.75,.79,.78,.065],
                                 'metallicFactor': 0, 'roughnessFactor': .48},
    })
    binary = bytearray()
    def write(a, kind):
        index = kind == 'indices'
        a = a.astype('<u4' if index else '<f4')
        view = dict(buffer=0, byteOffset=len(binary), byteLength=a.nbytes, target=34963 if index else 34962)
        binary.extend(a.tobytes())
        meta = dict(bufferView=len(doc['bufferViews']), componentType=5125 if index else 5126,
                    type='SCALAR' if index else 'VEC3', count=a.size if index else len(a))
        if kind == 'POSITION':
            meta.update(min=a.min(axis=0).tolist(), max=a.max(axis=0).tolist())
        doc['bufferViews'].append(view)
        doc['accessors'].append(meta)
        return len(doc['accessors']) - 1
    trace = np.array(json.loads(TRACE.read_text())['control']['perimeter'])
    trace *= [doc['extras']['horizontalScale'], -doc['extras']['horizontalScale']]
    ring = sh.LineString(trace)
    knots = np.r_[0, length(np.diff(trace, axis=0)).cumsum()]
    spline = CubicSpline(knots, trace, bc_type='periodic')
    faces = originals = count = 0
    max_shift = 0
    bounds, pieces = [], {}
    for node in doc['nodes']:
        primitive = doc['meshes'][node['mesh']]['primitives'][0]
        points = read(primitive['attributes']['POSITION']) * node['scale']
        corners = read(primitive['indices']).astype(int)
        pieces[node['extras']['piece']] = points, corners
    pieces.update(floor_voids.cut(pieces))
    pieces.update(floor_voids.cut_ramps(pieces))
    walls, flat, spot = facade_walls.build(pieces, ring, spline)
    pieces.update(facade_soffits.build(pieces, spot))
    pieces.update(facade_soffits.build_e2(pieces, spot))
    pieces.update(facade_walls.trim(pieces, flat, spot))
    pieces.update(facade_closures.build(pieces, walls, spot))
    for part, (points, corners) in pieces.items():
        triangles = points[corners]
        bounds.append((np.full(len(triangles), part),
                       triangles.min(axis=1), triangles.max(axis=1)))
    owners, lo, hi = map(np.concatenate, zip(*bounds))
    neighbours = owners, lo, hi, sh.STRtree(sh.box(lo[:,0],lo[:,2],hi[:,0],hi[:,2]))
    # E1's closed wall has no piece in the study: it goes last, so the others keep their order.
    for extra in (facade_walls.E1,):
        doc['scenes'][0]['nodes'].append(len(doc['nodes']))
        doc['nodes'].append({**extra, 'scale': doc['nodes'][0]['scale'], 'mesh': len(doc['meshes'])})
        doc['meshes'].append({'primitives': [{'material': 0}]})
    for node in doc['nodes']:
        s = np.array(node['scale'])
        part = node['extras']['piece']
        primitive = doc['meshes'][node['mesh']]['primitives'][0]
        v, f = pieces.get(part, walls.get(part))
        originals += len(f) if part in pieces else 0
        if part in walls:
            # Already on the smooth facade: see facade_walls.py.
            v, f = walls[part]
        elif part not in (89, 90, 91, 92) and node['extras']['role'] in ('wall','flat','roof'):
            v0, f0 = refine(v, f, ring)
            delta = curve_field(v0, ring, spline)
            protect_joints(part, v0, f0, delta, neighbours)
            # Skip any triangles that fold or collapse in float32, including
            # very thin boolean slivers close to the outer surface.
            def rounded(q):
                return (q/s).astype('<f4')*s
            base = section(v0, f0)
            def invalid(q):
                # a needle under 1 mm2 left by the floor cut cannot be seen, whichever way it rounds
                return ((section(rounded(q), f0)*base).sum(axis=1) <= .35*(base*base).sum(axis=1)) & (length(base) > 2e-6)
            for _ in range(60):
                bad = invalid(v0+delta)
                if not bad.any():
                    break
                delta[f0[bad]] = 0
            if invalid(v0+delta).any():
                print('Precision fallback', part, len(f0), invalid(v0).sum())
            else:
                assert np.array_equal(v0[:, 1], (v0+delta)[:, 1])
                v, f = rounded(v0+delta), f0
                count += (length(delta) > 1e-6).sum()
                max_shift = max(max_shift, length(delta).max())
        if part == 76:
            primitive['material'] = 1
        positions, normals, idx = shade(v, f, s)
        primitive['attributes'] = {k:write(a,k) for k,a in [('POSITION',positions),('NORMAL',normals)]}
        primitive['indices'] = write(idx, 'indices')
        faces += len(f)
    doc['buffers'] = [dict(byteLength=len(binary))]
    header = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode()
    header += b' '*(-len(header)%4)
    TARGET.write_bytes(struct.pack('<4sIIII',b'glTF',2,len(header)+len(binary)+28,len(header),0x4e4f534a)
                       +header+struct.pack('<II',len(binary),0x004e4942)+binary)
    print('Faces', originals, faces, 'shifted samples', count, 'max horizontal interpolation (m)',max_shift)


if __name__ == '__main__':
    build()
