"""Supplement museum-smooth.glb with registered linework and the entrance opening.

Run after build_museum_smooth.py with its dependencies and manifold3d 4.
All lengths here are metres. No legacy vertex positions are used.
"""
from collections import defaultdict
from hashlib import sha256
import gzip
import json
import struct

import manifold3d as md
import numpy as np
import shapely as sh

import build_ground
from build_museum_smooth import TARGET, edges, length, section, shade

CUTS = [0, 5.62, 11.34, 17.28, 21.96, 26.64, 31.32, 36, 41.58, 46.51]
OUTPUT = TARGET.with_name('smooth-detail.glb')


def pieces(raw):
    end = 20 + struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:end])

    def read(k, dtype):
        a = doc['accessors'][k]
        view = doc['bufferViews'][a['bufferView']]
        return np.frombuffer(raw, dtype, view['byteLength']//4, end+8+view['byteOffset']).reshape(-1, 3)

    for node in doc['nodes']:
        props = node['extras']
        i, role = props['piece'], props['role']
        if 89 <= i <= 92:
            continue
        p = doc['meshes'][node['mesh']]['primitives'][0]
        v, inv = np.unique(read(p['attributes']['POSITION'], '<f4'), axis=0, return_inverse=True)
        f = inv.ravel()[read(p['indices'], '<u4')]
        v = v * node['scale']
        if i == 1:
            # Same E1 screen as museum_samples.py, transformed to registered Y-up.
            k = node['scale'][0]
            screen = md.Manifold.cube((13*k, 6, 17.64*k)).translate((-35*k, float(np.float32(5.62)), -23.58*k))
            lobby = md.Manifold(md.Mesh64(v, f))
            opened = lobby - screen
            assert opened.status() == md.Error.NoError and 22 < (lobby.volume()-opened.volume())/k**2 < 22.3
            assert len(opened.decompose()) == len(lobby.decompose())
            # The screen's two side returns stood on as loose panels. They are glass
            # on PDF 35, and the photograph on p. 501 shows no wall there.
            deck = opened
            for x, z, w, d in ((-37.8, -6.1, 5.3, 1.8), (-25.9, -30.3, 2.7, 7.1)):
                deck -= md.Manifold.cube((w, 9, d)).translate((x, float(np.float32(5.62)), z))
            assert deck.status() == md.Error.NoError and 12.4 < opened.volume()-deck.volume() < 12.6
            # Two pits of 0.4 m2 at the ends of the same glazing go with it: the floor is whole there on PDF 35.
            for x, z, w, d in ((-24.13, -24.37, .71, 1.53), (-33.7, -6.75, 1.12, 1.24)):
                deck += md.Manifold.cube((w, .69, d)).translate((x, float(np.float32(5.62))-.69, z))
            opened = deck
            mesh = opened.to_mesh64()
            v, f = mesh.vert_properties[:, :3], mesh.tri_verts
        # Match the viewer's matrix bake into Float32BufferAttribute exactly.
        v = v.astype('f').astype(float)
        layer = 'wall' if role in ('roof', 'wall') else 'glass' if role == 'glass' else 'body'
        yield i, role, 9 if i == 94 else props['level'], layer, v, f


def pack(raw, step=.0016):
    """The same model for the web page: positions on a 1.6 mm grid, normals in bytes.

    An ordinary GLB with KHR_mesh_quantization. The registration scale is baked
    in, so every piece shares one grid and joints between pieces stay closed.
    """
    end = 20 + struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:end])
    binary = bytearray()
    out = dict(asset=dict(version='2.0', extras=dict(source=TARGET.name, sha256=sha256(raw).hexdigest())),
               extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'],
               scene=0, scenes=[dict(nodes=list(range(len(doc['nodes']))))], nodes=[], meshes=[],
               accessors=[], bufferViews=[])

    def read(k, dtype):
        a = doc['accessors'][k]
        view = doc['bufferViews'][a['bufferView']]
        return np.frombuffer(raw, dtype, view['byteLength']//4, end+8+view['byteOffset'])

    def write(data, kind, component, target, **more):
        while len(binary) % 4:
            binary.append(0)
        out['accessors'].append(dict(bufferView=len(out['bufferViews']), componentType=component,
                                     count=len(data), type=kind, **more))
        view = dict(buffer=0, byteOffset=len(binary), byteLength=data.nbytes, target=target)
        if data.ndim > 1:
            view['byteStride'] = data.strides[0]
        out['bufferViews'].append(view)
        binary.extend(data.tobytes())
        return len(out['accessors'])-1

    for node in doc['nodes']:
        prim = doc['meshes'][node['mesh']]['primitives'][0]
        s = np.array(node['scale'])
        v = read(prim['attributes']['POSITION'], '<f4').reshape(-1, 3)*s
        n = read(prim['attributes']['NORMAL'], '<f4').reshape(-1, 3)/s
        n /= np.maximum(length(n)[:, None], 1e-12)
        q = np.rint(v/step)
        assert np.abs(q).max() <= 32767
        # Four-byte alignment: a spare zero follows each vertex and normal.
        grid = np.zeros((len(v), 4), '<i2')
        grid[:, :3] = q
        turn = np.zeros((len(v), 4), 'i1')
        turn[:, :3] = np.rint(n*127)
        f = read(prim['indices'], '<u4')
        small = len(v) < 65536
        attributes = dict(
            POSITION=write(grid, 'VEC3', 5122, 34962, normalized=True,
                           min=grid[:, :3].min(0).tolist(), max=grid[:, :3].max(0).tolist()),
            NORMAL=write(turn, 'VEC3', 5120, 34962, normalized=True))
        index = write(f.astype('<u2' if small else '<u4'), 'SCALAR', 5123 if small else 5125, 34963)
        out['nodes'].append(dict(node, mesh=len(out['meshes']), scale=[32767*step]*3))
        out['meshes'].append(dict(primitives=[dict(mode=4, attributes=attributes, indices=index)]))
    out['buffers'] = [dict(byteLength=len(binary))]
    header = json.dumps(out, separators=(',', ':')).encode()
    header += b' '*(-len(header) % 4)
    binary += bytes(-len(binary) % 4)
    return (struct.pack('<4sIIII', b'glTF', 2, len(header)+len(binary)+28, len(header), 0x4e4f534a)
            + header + struct.pack('<II', len(binary), 0x004e4942) + binary)


def creases(v, f):
    e = edges(f)
    ix = np.lexsort(e.T)
    a, b = ix[::2], ix[1::2]
    assert np.array_equal(e[a], e[b])
    n = section(v, f)
    n /= np.maximum(length(n)[:, None], 1e-15)
    pair = np.stack([n[a//3], n[b//3]], axis=1)
    keep = (pair[:, 0]*pair[:, 1]).sum(1) < np.cos(np.deg2rad(20))
    # The vertex opposite each edge tells whether a face rises or drops from it.
    rest = np.stack([v[f.sum(1)[k//3]-e[k].sum(1)] for k in (a[keep], b[keep])], axis=1)
    return v[e[a[keep]]], pair[keep], rest


def contacts(tree, tri, normals, levels, cores, bins):
    # Intersect exposed tops and soffits with the actual prismatic core faces.
    for base, cap in cores:
        ring = np.array(sh.orient_polygons(base).exterior.coords)
        for a, b in zip(ring, ring[1:]):
            along = (b-a)/length(b-a)
            probe = sh.LineString([a, b])
            hits = tree.query(probe, predicate='intersects')
            spans = sh.intersection(tree.geometries[hits], probe)
            mask = sh.length(spans) > 1e-6
            j = hits[mask]
            xy = sh.get_coordinates(spans[mask]).reshape(-1, 2, 2)
            if not len(j):
                continue
            # A deck ending inside the wall must not leave an exposed stripe.
            outside = xy.mean(1) + .0001*np.array([along[1], -along[0]])
            valid = sh.intersects_xy(tree.geometries[j], *outside.T)
            j, xy = j[valid], xy[valid]
            y = tri[j, :1, 1] - ((xy-tri[j, :1, :][:, :, [0, 2]])*normals[j][:, None, [0, 2]]).sum(2)/normals[j, 1, None]
            for k, q, h in zip(j, xy, y):
                if .01 < h.mean() < cap-.001:
                    bins[levels[k], 'body', False].append(np.column_stack((q[:, 0], h, q[:, 1])))


def seams(lines, pair, level, surfaces):
    # Probe across the edge in plan. Only hide continuous joins when the
    # adjacent finish also meets the edge in elevation, including soffits.
    tree, tri, normals, levels = surfaces
    a, b = lines.transpose(1, 0, 2)
    top = np.abs(pair[:, :, 1]).argmax(1)
    n = pair[np.arange(len(a)), top]
    side = pair[np.arange(len(a)), 1-top]
    delta = side - (side*n).sum(1)[:, None]*n
    delta /= np.maximum(length(delta)[:, None], 1e-12)
    hidden = np.full(len(a), True)
    same = hidden.copy()
    for t in (.18, .5, .82):
        p = a*(1-t) + b*t
        xz = (p + delta*.045)[:, [0, 2]]
        i, j = tree.query(sh.points(xz), predicate='intersects')
        distance = ((p[i]-tri[j, 0])*normals[j]).sum(1)
        ok = (np.abs(distance) < .012) & ((normals[j]*n[i]).sum(1) > .8) & (np.abs(n[i, 1]) > .65)
        hidden &= np.bincount(i[ok], minlength=len(a)) > 0
        same &= np.bincount(i[ok & (levels[j] == level)], minlength=len(a)) > 0
    return hidden, same


def buried(lines, rest, level, surfaces):
    """Edges inside a joint between level decks, whatever their facet normals say.

    Slivers along a joint can carry unusable normals, and upright creases have
    none facing the finish. Look at the decks around the edge instead: both sides
    of a horizontal edge, and a ring round both ends of an upright one. An edge
    where a face stands on the finish, or hangs from the soffit, is a contact.
    """
    tree, tri, normals, levels = surfaces
    a, b = lines.transpose(1, 0, 2)
    run = (b-a)[:, [0, 2]]
    size = length(run)
    upright = size < 1e-6
    level_edge = ~upright & (np.abs(a[:, 1]-b[:, 1]) < 1e-4)
    side = np.column_stack((-run[:, 1], run[:, 0]))/np.maximum(size, 1e-12)[:, None]*.045
    ring = [.045*np.array([np.cos(t), np.sin(t)]) for t in np.arange(8)*np.pi/4]
    top = np.where((a[:, 1] > b[:, 1])[:, None], a, b)
    foot = np.where((a[:, 1] > b[:, 1])[:, None], b, a)

    def covered(p, offset, sign, own):
        i, j = tree.query(sh.points(p[:, [0, 2]]+offset), predicate='intersects')
        ok = (np.abs(((p[i]-tri[j, 0])*normals[j]).sum(1)) < .012) & (normals[j, 1]*sign > .95)
        if own:
            ok &= levels[j] == level
        return np.bincount(i[ok], minlength=len(p)) > 0

    found = []
    for own in (False, True):
        out = upright.copy()
        for p, sign in ((top, 1), (foot, -1)):
            for r in ring:
                out &= covered(p, r, sign, own)
        for sign in (1, -1):
            flat = level_edge & ((rest[:, :, 1]-a[:, None, 1])*sign < .012).all(1)
            for t in (.18, .5, .82):
                for d in (side, -side):
                    flat &= covered(a*(1-t)+b*t, d, sign, own)
            out |= flat
        found.append(out)
    return found


def outlines(parts):
    cores, deck, tags = [], [], []
    bins = defaultdict(list)
    for i, role, level, layer, v, f in parts:
        if role in ('core', 'shaft'):
            cap = v[:, 1].max()
            bottom = v[f][(v[f, 1] == 0).all(axis=1)]
            base = sh.union_all(sh.polygons(bottom[:, :, [0, 2]]))
            cores.append((base, cap))
            for k, (lo, hi) in enumerate(zip(CUTS, CUTS[1:])):
                band = v.copy()
                band[:, 1] = np.where(v[:, 1] == 0, lo, min(hi, cap))
                lines, _, _ = creases(band, f)
                y = lines[:, :, 1]
                cut = (y[:, 0] == y[:, 1]) & (y[:, 0] > 0) & (y[:, 0] < cap-.0001)
                for opened in (False, True):
                    bins[k, 'body', opened].extend(lines[cut == opened])
        elif layer == 'body':
            deck.append(v[f])
            tags.extend([level]*len(f))
    tri = np.concatenate(deck)
    normals = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0])
    normals /= np.maximum(length(normals)[:, None], 1e-15)
    sel = np.abs(normals[:, 1]) > .65
    tri, normals, tags = tri[sel], normals[sel], np.array(tags)[sel]
    tree = sh.STRtree(sh.polygons(tri[:, :, [0, 2]]))
    surfaces = tree, tri, normals, tags
    contacts(*surfaces, cores, bins)
    for i, role, level, layer, v, f in parts:
        if role in ('core', 'shaft'):
            continue
        lines, pair, rest = creases(v, f)
        if layer != 'body':
            bins[level, layer, False].extend(lines)
            continue
        hidden, same = seams(lines, pair, level, surfaces)
        inside, inside_same = buried(lines, rest, level, surfaces)
        hidden |= inside
        same |= inside_same
        # Split chords at the core perimeter, retaining both exposed ends.
        exposed = ~same
        mask = sh.union_all([base for base, cap in cores if v[:, 1].max() <= cap]).buffer(-.00001)
        segments = sh.linestrings(lines[:, :, [0, 2]])
        crosses = sh.intersects(mask, segments)
        vertical = sh.length(segments) < 1e-8
        exposed &= ~(vertical & sh.contains_xy(mask, *lines[:, 0, [0, 2]].T))
        for opened in (False, True):
            out = bins[level, layer, opened]
            select = exposed & (hidden == opened)
            out.extend(lines[select & (~crosses | vertical)])
            for l, seg in zip(lines[select & crosses & ~vertical], segments[select & crosses & ~vertical]):
                for piece in sh.get_parts(seg.difference(mask)):
                    if piece.length < .0001:
                        continue
                    param = sh.line_locate_point(seg, sh.points(sh.get_coordinates(piece)), normalized=True)
                    out.append(l[0] + param[[0, -1], None]*(l[1]-l[0]))
    return bins


def build():
    raw = TARGET.read_bytes()
    # Static hosting need not serve GLB with Content-Encoding. The page gets the
    # packed copy under its own name. The old name keeps the byte-identical copy:
    # phones that still hold an earlier page cannot read the packed format.
    TARGET.with_name('museum-smooth-web.glb.gz').write_bytes(gzip.compress(pack(raw), compresslevel=9, mtime=0))
    TARGET.with_suffix('.glb.gz').write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
    parts = list(pieces(raw))
    binary = bytearray()
    doc = dict(asset=dict(version='2.0', extras=dict(source=TARGET.name, sha256=sha256(raw).hexdigest())),
               scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[])

    def write(array, index=False):
        data = np.ascontiguousarray(array, dtype='<u4' if index else '<f4').reshape(-1, 1 if index else 3)
        assert np.isfinite(data).all()
        k = len(doc['accessors'])
        doc['accessors'].append(dict(bufferView=k, componentType=5125 if index else 5126,
                                     type='SCALAR' if index else 'VEC3', count=len(data),
                                     min=data.min(0).tolist(), max=data.max(0).tolist()))
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(binary), byteLength=data.nbytes,
                                       target=34963 if index else 34962))
        binary.extend(data.tobytes())
        return k

    def add(name, prim, **extras):
        j = len(doc['nodes'])
        doc['scenes'][0]['nodes'].append(j)
        doc['nodes'].append(dict(name=name, mesh=j, extras=extras))
        doc['meshes'].append(dict(primitives=[prim]))

    def save(target):
        doc['buffers'] = [dict(byteLength=len(binary))]
        header = json.dumps(doc, separators=(',', ':')).encode()
        header += b' '*(-len(header)%4)
        target.write_bytes(struct.pack('<4sIIII', b'glTF', 2, len(header)+len(binary)+28, len(header), 0x4e4f534a)
                           + header + struct.pack('<II', len(binary), 0x004e4942) + binary)

    v, f = next(p[-2:] for p in parts if p[0] == 1)
    pos, normal, idx = shade(v, f, np.ones(3))
    add('Entrance', dict(mode=4, attributes=dict(POSITION=write(pos), NORMAL=write(normal)), indices=write(idx, True)),
        piece=1, level=1, layer='body')
    # The land comes with the entrance, so the page asks for no further file.
    pos, normal, idx = shade(*build_ground.build({p[0]: p[-2:] for p in parts if p[0] in (0, 1)}), np.ones(3))
    add('Ground', dict(mode=4, attributes=dict(POSITION=write(pos), NORMAL=write(normal)), indices=write(idx, True)),
        level=0, layer='ground')
    save(TARGET.with_name('smooth-entrance.glb'))
    binary.clear()
    doc.update(scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[])
    bins = outlines(parts)
    count = 0
    # In Solid, coincident storey lines are drawn once. In Exploded
    # they separate, so each level needs its own copy. Process body first
    # so the shared line is always available with the facade switched off.
    solid, separated, groups = set(), set(), defaultdict(list)
    def priority(item):
        level, layer, opened = item
        return layer != 'body', opened, level, layer

    for level, layer, opened in sorted(bins, key=priority):
        for line in bins[level, layer, opened]:
            a, b = np.asarray(line, dtype='f')
            if length(a-b) <= .0001:
                continue
            key = tuple(sorted((tuple(a.round(5)), tuple(b.round(5)))))
            whole = not opened and key not in solid
            apart = (level, key) not in separated
            if whole:
                solid.add(key)
            if apart:
                separated.add((level, key))
            if whole or apart:
                groups[level, layer, whole, apart].append(line)

    for (level, layer, whole, apart), lines in sorted(groups.items()):
        count += len(lines)
        suffix = '-exposed' if not whole else '-assembled' if not apart else ''
        add(f'E{level}-{layer}{suffix}', dict(mode=1, attributes=dict(POSITION=write(lines))),
            level=int(level), layer=layer, explodedOnly=not whole, solidOnly=not apart)
    save(OUTPUT)
    print(len(parts), 'pieces,', count, 'edge pairs,', len(binary), 'bytes')


if __name__ == '__main__':
    build()
