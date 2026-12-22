import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { routes } from '../works/mercedes-benz-museum/promenade.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url));
const url = 'works/mercedes-benz-museum';

// Existing contact fixtures are in the original study coordinates.
const factor = 4.316 / 4.360;

test('The separate model retains its slope markers without a link from the promenade', () => {
  const page = read(url+'.html').toString();
  assert.ok(!page.includes('mercedes-benz-museum/model.html'));
  assert.ok(page.includes('href="../index.html"'));
  const data = read('works/mercedes-model/scale-slopes/museum-4360.glb');
  const gl = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
  assert.equal(gl.nodes.length, 87);
  const markers = JSON.parse(read(url+'/slopes.json'));
  const ids = new Set(gl.nodes.map(n => n.extras.piece));
  assert.equal(ids.size, 87);
  for (const node of gl.nodes) assert.deepEqual(node.scale, [factor, 1, factor]);
  assert.equal(markers.length, 9);
  assert.equal(markers.filter(m => m.pdf !== undefined).length, 3);
  for (const marker of markers) assert.ok(ids.has(marker.part) && marker.line.length > 1);
  for (const file of ['model.js', 'model.html']) {
    const source = read(url+'/'+file).toString();
    assert.ok(!/outputs\/|data:image\/jpeg|\/Users\//.test(source));
  }
});

test('The Index and the museum viewer use the current files', () => {
  const index = read('index.html').toString().replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(index.includes('href="' + url + '.html"'));
  const page = read(url + '.html').toString();
  for (const file of ['museum-smooth.glb', 'smooth-detail.glb', 'smooth-walk.js', 'promenade.js']) {
    assert.ok(page.includes('mercedes-benz-museum/' + file));
  }
  assert.ok(!page.includes('corbusier/mercedes-'));
});

test('Legacy fixture: each storey has indexed surfaces and matching linework', () => {
  const data = read(url + '/mercedes-benz-museum.glb');
  assert.equal(data.toString('ascii', 0, 4), 'glTF');
  assert.equal(data.readUInt32LE(4), 2);
  assert.equal(data.readUInt32LE(8), data.length);
  const end = 20 + data.readUInt32LE(12);
  const gl = JSON.parse(data.toString('utf8', 20, end));
  const body = [];
  for (const node of gl.nodes) {
    const { level, layer } = node.extras;
    assert.ok(['body', 'wall', 'glass'].includes(layer));
    if (layer === 'body') body.push(level);
    const primitives = gl.meshes[node.mesh].primitives;
    assert.deepEqual(primitives.map(p => p.mode), [4, 1]);
    const extra = node.extras.explodedPairs;
    assert.ok(Number.isInteger(extra) && extra >= 0 && extra * 2 < gl.accessors[primitives[1].indices].count);
    if (layer !== 'body') assert.equal(extra, 0);
    for (const { attributes, indices, mode } of primitives) {
      const position = gl.accessors[attributes.POSITION];
      const index = gl.accessors[indices];
      assert.equal(index.componentType, 5123);
      assert.equal(index.count % (mode === 4 ? 3 : 2), 0);
      const offset = end + 8 + gl.bufferViews[index.bufferView].byteOffset;
      for (let i = 0; i < index.count; i++) {
        assert.ok(data.readUInt16LE(offset + i * 2) < position.count);
      }
    }
  }
  assert.deepEqual(body, [0,1,2,3,4,5,6,7,8]);
  assert.ok(gl.nodes.some(n => n.extras.layer === 'glass' && n.extras.level === 9));
});

for (const [i, { route }] of routes.entries()) {
  test(['Mythos','Collection'][i] + ' keeps the lift and uncertain transitions dashed', () => {
    const stops = route.filter(row => row !== 'gap' && row[3]);
    assert.equal(stops.length, i ? 14 : 12);
    assert.equal(stops[0][4], 1);
    assert.equal(stops.at(-1)[4], 2);
    const gaps = [];
    for (const [j, row] of route.entries()) {
      if (row === 'gap') {
        gaps.push(Math.round((route[j+1][1] - route[j-1][1])*100));
        continue;
      }
      assert.ok(row.slice(0,3).every(Number.isFinite));
      assert.ok(Number.isInteger(row[4]) && row[4] >= 1 && row[4] <= 8);
      if (j && route[j-1] !== 'gap') {
        assert.ok(Math.abs(row[1] - route[j-1][1]) < .6);
        assert.ok(Math.hypot(row[0]-route[j-1][0],row[2]-route[j-1][2]) < 4);
      }
    }
    assert.deepEqual(gaps, i ? [3596,108] : [3596]);
  });
}

test('Both walks enter via the revolving door and reach the lift directly', () => {
  for (const { route } of routes) {
    const foyer = route.slice(0, route.indexOf('gap'));
    let length = 0;
    for (let i = 0; i < foyer.length; i++) {
      const [east, z, south] = foyer[i];
      assert.equal(z, 5.62);
      if (!i) continue;
      const [x, , y] = foyer[i-1];
      assert.ok(east > x);
      length += Math.hypot(east - x, south - y);
    }
    assert.ok(length < 34);
    assert.ok(foyer.some(([x, , y]) => Math.hypot(x + 29.62*factor, y + 12.64*factor) < .1));
    assert.equal(foyer.at(-1)[3], 'Atrium lift');
  }
});

test('The E1 web mesh omits the curved screen and keeps both wall returns', () => {
  const data = read(url + '/mercedes-benz-museum.glb');
  const end = 20 + data.readUInt32LE(12);
  const gl = JSON.parse(data.toString('utf8', 20, end));
  const node = gl.nodes.find(n => n.name === 'E1-body');
  const primitive = gl.meshes[node.mesh].primitives[0];
  const pos = gl.accessors[primitive.attributes.POSITION];
  const start = end + 8 + gl.bufferViews[pos.bufferView].byteOffset;
  const ys = [];
  for (let i = 0; i < pos.count; i++) {
    const x = data.readFloatLE(start + 12*i)/factor;
    const z = data.readFloatLE(start + 12*i + 4);
    const y = -data.readFloatLE(start + 12*i + 8)/factor;
    if (x < -23 && z > 5.63 && y > 4) ys.push(y);
  }
  assert.ok(ys.some(y => y < 6) && ys.some(y => y > 23));
  assert.ok(!ys.some(y => y > 5.95 && y < 23.57));
});

test('The join over Collection 3 is drawn only when E5 and E6 separate', () => {
  const data = read(url + '/mercedes-benz-museum.glb');
  const end = 20 + data.readUInt32LE(12);
  const gl = JSON.parse(data.toString('utf8', 20, end));
  const start = a => end + 8 + gl.bufferViews[gl.accessors[a].bufferView].byteOffset;
  for (const level of [5, 6]) {
    const node = gl.nodes.find(n => n.name === 'E' + level + '-body');
    const {attributes, indices} = gl.meshes[node.mesh].primitives[1];
    const pos = start(attributes.POSITION), idx = start(indices);
    const count = gl.accessors[indices].count / 2;
    const near = (i, p) => {
      const at = pos + data.readUInt16LE(idx + 2*i)*12;
      return p.every((v, k) => Math.abs(data.readFloatLE(at + 4*k) - v*(k === 1 ? 1 : factor)) < .002);
    };
    const a = [26.611,31.7,5.039], b = [35.303,31.7,6.686];
    let found = false;
    for (let j = 0; j < count; j++) {
      if ((near(2*j,a) && near(2*j+1,b)) || (near(2*j,b) && near(2*j+1,a))) {
        assert.ok(j >= count - node.extras.explodedPairs);
        found = true;
      }
    }
    assert.ok(found);
  }
});

test('Entrance and Preshow keep wall contacts while the atrium face stays clear', () => {
  const data = read(url + '/mercedes-benz-museum.glb');
  const end = 20 + data.readUInt32LE(12);
  const gl = JSON.parse(data.toString('utf8', 20, end));
  const offset = id => end + 8 + gl.bufferViews[gl.accessors[id].bufferView].byteOffset;
  for (let level = 1; level <= 8; level++) {
    const node = gl.nodes.find(n => n.name === 'E' + level + '-body');
    const {attributes, indices} = gl.meshes[node.mesh].primitives[1];
    const pos = offset(attributes.POSITION), idx = offset(indices);
    const point = i => {
      const at = pos + data.readUInt16LE(idx + 2*i)*12;
      return [data.readFloatLE(at)/factor, data.readFloatLE(at+4), -data.readFloatLE(at+8)/factor];
    };
    const count = gl.accessors[indices].count / 2 - node.extras.explodedPairs;
    let contact = false;
    for (let j = 0; j < count; j++) {
      const a = point(j*2), b = point(j*2+1);
      if (level === 1 || level === 8) {
        const z = level === 1 ? 5.62 : 41.58;
        const near = (p,x,y) => Math.hypot(p[0]-x,p[1]-z,p[2]-y) < .003;
        if ([a,b].some(p=>near(p,.853,17.788)) && [a,b].some(p=>near(p,-2.812,21.208))) contact = true;
      } else {
        // Midpoints along the exposed east core face must remain free
        // of the old horizontal bands facing the lift.
        const x = (a[0]+b[0])/2, y = (a[2]+b[2])/2;
        if (Math.abs(a[1]-b[1]) > .001 || y < -8.8 || y > 3.5) continue;
        const face = [[14.81,-9.06],[14.297,-6.791],[13.693,-4.545],[13,-2.324],
                      [12.219,-.133],[11.351,2.025],[10.398,4.147]];
        const k = face.findIndex(p => p[1] >= y);
        const [x0,y0] = face[k-1], [x1,y1] = face[k];
        const wall = x0+(x1-x0)*(y-y0)/(y1-y0);
        assert.ok(x < wall-.15 || x > wall+1, 'E'+level+' line across core');
      }
    }
    if (level === 1 || level === 8) assert.ok(contact, 'E'+level+' wall base');
  }
});

test('Smooth keeps all registered parts, level ranges, hard-edge normals and slope surfaces', () => {
  const meshes = path => {
    const buf = read(path), end = 20 + buf.readUInt32LE(12);
    const gl = JSON.parse(buf.toString('utf8', 20, end));
    function get(id) {
      const a = gl.accessors[id], view = gl.bufferViews[a.bufferView];
      const pos = buf.byteOffset + end + 8 + view.byteOffset;
      return a.componentType === 5125 ? new Uint32Array(buf.buffer, pos, a.count)
        : new Float32Array(buf.buffer, pos, a.count*3);
    }
    return gl.nodes.map(n => {
      const p = gl.meshes[n.mesh].primitives[0], a = p.attributes;
      return { extras:n.extras, scale:n.scale, material:gl.materials[p.material],
        pos:get(a.POSITION), idx:get(p.indices), normal:a.NORMAL == null ? null : get(a.NORMAL) };
    });
  };
  const model = meshes(url + '/museum-smooth.glb');
  const base = meshes('works/mercedes-model/scale-slopes/museum-4360.glb');
  const checked = new Set(JSON.parse(read(url+'/slopes.json')).map(m=>m.part));
  const range = p => {
    let lo = Infinity, hi = -Infinity;
    for (let j=1; j<p.length; j+=3) { lo=Math.min(lo,p[j]); hi=Math.max(hi,p[j]); }
    return [lo,hi];
  };
  assert.equal(model.length,87);
  let delta=0;
  for (const [i,m] of model.entries()) {
    const source=base[i];
    assert.deepEqual(m.extras,source.extras);
    assert.deepEqual(m.scale,source.scale);
    assert.deepEqual(range(m.pos),range(source.pos));
    assert.equal(m.pos.length,m.normal.length);
    assert.ok(m.pos.every(Number.isFinite));
    assert.ok(m.idx.every(k=>k<m.pos.length/3));
    for (let j=0;j<m.normal.length;j+=3) {
      assert.ok(Math.abs(Math.hypot(m.normal[j],m.normal[j+1],m.normal[j+2])-1)<1e-5);
    }
    delta+=m.idx.length-source.idx.length;
    if (checked.has(m.extras.piece)) {
      assert.equal(m.idx.length,source.idx.length);
      for (let j=0;j<m.idx.length;j++) for (let k=0;k<3;k++)
        assert.equal(m.pos[3*m.idx[j]+k],source.pos[3*source.idx[j]+k]);
    }
    if (m.extras.piece===76) assert.equal(m.material.alphaMode,'BLEND');
  }
  assert.ok(delta>0);
});

import { createHash } from 'node:crypto';
import { floorIndex } from '../works/mercedes-benz-museum/smooth-walk.js';

function registered(file) {
  const buf = read(url+'/'+file), end = 20+buf.readUInt32LE(12);
  const gl = JSON.parse(buf.toString('utf8',20,end));
  function array(id) {
    const a = gl.accessors[id], v = gl.bufferViews[a.bufferView];
    const start = buf.byteOffset+end+8+v.byteOffset;
    return a.componentType === 5125 ? new Uint32Array(buf.buffer,start,a.count)
      : new Float32Array(buf.buffer,start,a.count*3);
  }
  const meshes = gl.nodes.map(n => {
    const p = gl.meshes[n.mesh].primitives[0];
    const positions = array(p.attributes.POSITION).map((x,i)=>x*(n.scale?.[i%3]??1));
    return { userData:n.extras, geometry:{ attributes:{ position:{array:positions} },
      index:p.indices == null ? null : {array:array(p.indices)} } };
  });
  return { gl, meshes };
}

test('Smooth opens from local assets and defers Ink without changing model bytes', () => {
  const page = read(url+'.html').toString();
  assert.ok(!page.includes('id="tLine"') && !page.includes('cdn.jsdelivr.net'));
  assert.ok(page.includes('id="tSmooth"') && page.includes('id="tInk"'));
  assert.ok(!/<link[^>]+smooth-detail/.test(page));
  const model = read(url+'/museum-smooth.glb'), packed = read(url+'/museum-smooth.glb.gz');
  assert.ok(gunzipSync(packed).equals(model));
  const lobby = registered('smooth-entrance.glb');
  assert.equal(lobby.gl.asset.extras.sha256, createHash('sha256').update(model).digest('hex'));
  assert.deepEqual(lobby.meshes.map(m=>m.userData.piece), [1]);
  assert.ok(packed.length + read(url+'/smooth-entrance.glb').length < 5_000_000);
  assert.ok(registered('smooth-detail.glb').meshes.every(m=>!m.geometry.index));
});

test('Smooth detail and exposed cuts belong to the current registered museum', () => {
  const {gl,meshes} = registered('smooth-detail.glb');
  assert.equal(gl.asset.extras.sha256, createHash('sha256').update(read(url+'/museum-smooth.glb')).digest('hex'));
  const bands = new Set(), cuts = new Set(), whole = new Set(), apart = new Set();
  for (const {userData:m,geometry:g} of meshes) {
    if (m.piece === 1) { assert.ok(g.index); continue; }
    assert.ok(!g.index && m.level >= 0 && m.level <= 9);
    if (m.layer === 'body') (m.explodedOnly ? cuts : bands).add(m.level);
    const p = g.attributes.position.array;
    assert.equal(p.length % 6, 0);
    for (let i=0; i<p.length; i+=6) {
      assert.ok(Math.hypot(p[i]-p[i+3],p[i+1]-p[i+4],p[i+2]-p[i+5]) > .00009);
      const key = [String(p.subarray(i,i+3)),String(p.subarray(i+3,i+6))].sort().join('|');
      if (!m.explodedOnly) {
        assert.ok(!whole.has(key), 'duplicate assembled edge '+key);
        whole.add(key);
      }
      if (!m.solidOnly) {
        const lifted = m.level+'|'+key;
        assert.ok(!apart.has(lifted), 'duplicate exploded edge '+lifted);
        apart.add(lifted);
      }
    }
  }
  for (let i=0;i<=8;i++) assert.ok(bands.has(i) && cuts.has(i));
});

test('Both solid walks have support on displayed Smooth, including the opened lobby', t => {
  const body = registered('museum-smooth.glb').meshes.filter(({userData:m}) =>
    !['wall','roof','shaft','glass','core'].includes(m.role) && ![1,89,90,91,92].includes(m.piece));
  body.push(registered('smooth-entrance.glb').meshes.find(o=>o.userData.piece === 1));
  const pick = floorIndex(body);
  for (const {route} of routes) {
    for (const row of route.filter(e=>e!=='gap' && e[3])) {
      const [x,y,z,name,level] = row;
      // Mythos 4 sits at +27.72 on the top end of ramp 28, which stays
      // with E4 when the building separates. Its route tag identifies E5.
      const expected = name === 'Mythos 4' ? 4 : level;
      const hit = pick({x,y,z},level);
      assert.equal(hit?.level, expected, name);
      if (name === 'Mythos 4' || name === 'Mythos 3') {
        const piece = name === 'Mythos 4' ? 28 : 50;
        const ramp = body.find(o => o.userData.piece === piece);
        assert.ok(Math.abs(floorIndex([ramp])({x,y,z},expected).y - y) < .001);
      }
    }
    let probes=0, reassigned=0, max=0, changes=[];
    for (let i=1;i<route.length;i++) {
      const a = route[i-1], b = route[i];
      if (a==='gap' || b==='gap') continue;
      const n = Math.ceil(Math.hypot(...a.slice(0,3).map((x,k)=>x-b[k]))/.04);
      for (let j=0;j<n;j++) {
        const [x,y,z] = a.slice(0,3).map((v,k)=>v+(b[k]-v)*j/n);
        const band = j*2 < n ? a[4] : b[4];
        const hit = pick({x,y,z},band);
        assert.ok(hit, 'missing support at '+[x,y,z]);
        max = Math.max(max,Math.abs(hit.y-y));
        if (hit.level !== band) reassigned++;
        if (changes.at(-1)!==hit.level) changes.push(hit.level);
        probes++;
      }
    }
    t.diagnostic(JSON.stringify({probes,reassigned,max,changes}));
    assert.ok(probes > 16000 && max < .17);
  }
});
