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
  assert.equal(base.length,87);
  assert.equal(model.length,88);
  assert.deepEqual(model[87].extras,{piece:95,level:1,role:'wall'});
  // Highest upward surface over a plan point, in display metres.
  const topAt = (m,x,z) => {
    let best=-Infinity; const p=(j,k)=>m.pos[3*m.idx[j]+k]*m.scale[k];
    for (let j=0;j<m.idx.length;j+=3) {
      const ax=p(j,0),az=p(j,2),bx=p(j+1,0),bz=p(j+1,2),cx=p(j+2,0),cz=p(j+2,2);
      const d=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
      if (Math.abs(d)<1e-9) continue;
      const u=((x-ax)*(cz-az)-(z-az)*(cx-ax))/d, w=((bx-ax)*(z-az)-(bz-az)*(x-ax))/d;
      if (u>=-1e-6 && w>=-1e-6 && u+w<=1+1e-6) best=Math.max(best,p(j,1)+u*(p(j+1,1)-p(j,1))+w*(p(j+2,1)-p(j,1)));
    }
    return best;
  };
  // Openings beside the facade stair, PDF pp. 38-42 (floor_voids.py): floor level and turn.
  const voids = {19:[17.28,0], 33:[21.96,2*Math.PI/3], 44:[26.64,4*Math.PI/3], 55:[31.32,0], 66:[36,2*Math.PI/3]};
  const hasFloor = (m,[x,y],top) => {
    const p=(j,k)=>m.pos[3*m.idx[j]+k]*m.scale[k];
    for (let j=0;j<m.idx.length;j+=3) {
      if ([0,1,2].some(k=>Math.abs(p(j+k,1)-top)>.03)) continue;
      const side=[0,1,2].map(k=>{
        const a=j+k,b=j+(k+1)%3;
        return (p(b,0)-p(a,0))*(-y-p(a,2))-(p(b,2)-p(a,2))*(x-p(a,0));
      });
      if (Math.abs(side[0]+side[1]+side[2])<1e-9) continue;        // a face without area is no floor
      if (side.every(q=>q>=0) || side.every(q=>q<=0)) return true;
    }
    return false;
  };
  const undersides = {6:[10.04,15.26], 22:[17.06,23.04], 30:[21.74,27.72], 41:[26.42,32.40], 52:[31.10,37.08], 64:[35.78,41.492]};
  let delta=0;
  for (const [i,m] of model.entries()) {
    const source=base[i]??m;        // E1's closed wall is not in the study
    assert.deepEqual(m.extras,source.extras);
    assert.deepEqual(m.scale,source.scale);
    // The closed walls of E1-E8 are redrawn from PDF pp. 126-127 (facade_walls.py):
    // bottom of the left tip, and the top the wall meets.
    const wall = {95:[4,11.65], 13:[10,21.96], 73:[41.58,46.51], 23:[16.58,26.43], 31:[20.30,31.11], 42:[24.98,35.79], 53:[29.66,40.47], 65:[34.34,41.58]}[m.extras.piece];
    if (wall) range(m.pos).forEach((z,k)=>assert.ok(Math.abs(z-wall[k])<.01, 'wall '+m.extras.piece));
    else if (voids[m.extras.piece]) {
      range(m.pos).forEach((z,k)=>assert.ok(Math.abs(z-range(source.pos)[k])<.001));
      // Three points from plan p. 41, turned with the storey: beside the stair and along the facade.
      const [top,turn] = voids[m.extras.piece], c=Math.cos(turn), n=Math.sin(turn);
      for (const [x,y] of [[-2,28.5],[-2,33],[-10,32]]) {
        const at=[x*c-y*n,x*n+y*c];
        assert.ok(hasFloor(source,at,top), 'the study has no floor there');
        assert.ok(!hasFloor(m,at,top), 'floor left in the opening, piece '+m.extras.piece);
      }
      // The slanted openings between the lobes (section p. 57): under the twist on E4-E6,
      // outside the Legend ramp on E3, and E7's 'Luftraum'. Turned to 330 degrees.
      const [open,back] = {19:[[[27,-14],[26,-18]],0], 33:[[[24,-12],[27,-15],[16,-14]],0], 44:[[[24,-12],[27,-15],[16,-14]],120],
        55:[[[24,-12],[27,-15],[16,-14]],240], 66:[[[22,-14],[24,-17],[26,-12]],0]}[m.extras.piece];
      const q=back*Math.PI/180;
      for (const [x,y] of open) {
        const at=[x*Math.cos(q)-y*Math.sin(q),x*Math.sin(q)+y*Math.cos(q)];
        assert.ok(hasFloor(source,at,top), 'the study has no floor there '+m.extras.piece);
        assert.ok(!hasFloor(m,at,top), 'floor left in the slanted opening, piece '+m.extras.piece);
      }
    }
    else if (undersides[m.extras.piece]) {
      // Soffits under the closed walls, sections PDF p. 56 and p. 45 (facade_soffits.py).
      range(m.pos).forEach((z,k)=>assert.ok(Math.abs(z-undersides[m.extras.piece][k])<.01, 'soffit '+m.extras.piece));
    }
    else assert.deepEqual(range(m.pos),range(source.pos));
    assert.equal(m.pos.length,m.normal.length);
    assert.ok(m.pos.every(Number.isFinite));
    assert.ok(m.idx.every(k=>k<m.pos.length/3));
    for (let j=0;j<m.normal.length;j+=3) {
      assert.ok(Math.abs(Math.hypot(m.normal[j],m.normal[j+1],m.normal[j+2])-1)<1e-5);
    }
    delta+=m.idx.length-source.idx.length;
    if (m.extras.piece===8 || m.extras.piece===11) {
      // The race hall's banks lost their underside below the E2 soffit. Their top stays as checked.
      let n=0;
      for (let j=0;j<source.idx.length;j+=3) {
        const q=[0,1,2].map(k=>[0,1,2].map(a=>source.pos[3*source.idx[j+k]+a]*source.scale[a]));
        const up=(q[1][2]-q[0][2])*(q[2][0]-q[0][0])-(q[1][0]-q[0][0])*(q[2][2]-q[0][2]);
        if (up<.02) continue;
        const [x,y,z]=[0,1,2].map(a=>(q[0][a]+q[1][a]+q[2][a])/3);
        if (topAt(source,x,z)-y>1e-3) continue;
        assert.ok(Math.abs(topAt(m,x,z)-y)<.002, 'top of bank '+m.extras.piece+' moved at '+[x,y,z]); n++;
      }
      assert.ok(n>100);
    }
    else if (checked.has(m.extras.piece)) {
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
  const raw = read(url+'/'+file), buf = file.endsWith('.gz') ? gunzipSync(raw) : raw, end = 20+buf.readUInt32LE(12);
  const gl = JSON.parse(buf.toString('utf8',20,end));
  function array(id) {
    const a = gl.accessors[id], v = gl.bufferViews[a.bufferView];
    const start = buf.byteOffset+end+8+v.byteOffset;
    if (a.componentType === 5125) return new Uint32Array(buf.buffer,start,a.count);
    if (a.componentType === 5123) return new Uint16Array(buf.buffer,start,a.count);
    if (a.componentType === 5126) return new Float32Array(buf.buffer,start,a.count*3);
    // The packed copy: whole numbers, each vertex padded to four bytes or shorts.
    const [View,unit] = a.componentType === 5122 ? [Int16Array,32767] : [Int8Array,127];
    const whole = new View(buf.buffer,start,a.count*4);
    return Float32Array.from({length:a.count*3},(_,i)=>whole[4*Math.floor(i/3)+i%3]/unit);
  }
  const meshes = gl.nodes.map(n => {
    const p = gl.meshes[n.mesh].primitives[0];
    const positions = array(p.attributes.POSITION).map((x,i)=>x*(n.scale?.[i%3]??1));
    return { userData:n.extras, geometry:{ attributes:{ position:{array:positions} },
      index:p.indices == null ? null : {array:array(p.indices)} } };
  });
  return { gl, meshes };
}

test('Smooth opens from local assets and defers Ink, and its packed model stays within a millimetre', () => {
  const page = read(url+'.html').toString();
  assert.ok(!page.includes('id="tLine"') && !page.includes('cdn.jsdelivr.net'));
  assert.ok(page.includes('id="tSmooth"') && page.includes('id="tInk"'));
  assert.ok(!/<link[^>]+smooth-detail/.test(page));
  const model = read(url+'/museum-smooth.glb'), packed = read(url+'/museum-smooth-web.glb.gz');
  assert.ok(page.includes("fetch('mercedes-benz-museum/museum-smooth-web.glb.gz"));
  // Pages cached before the packed format still ask for the old name.
  assert.ok(gunzipSync(read(url+'/museum-smooth.glb.gz')).equals(model));
  const full = registered('museum-smooth.glb'), small = registered('museum-smooth-web.glb.gz');
  assert.equal(small.gl.asset.extras.sha256, createHash('sha256').update(model).digest('hex'));
  assert.equal(small.meshes.length, full.meshes.length);
  small.meshes.forEach((m,i) => {
    const a = m.geometry, b = full.meshes[i].geometry;
    assert.deepEqual(m.userData, full.meshes[i].userData);
    assert.deepEqual([...a.index.array], [...b.index.array]);
    const p = a.attributes.position.array, q = b.attributes.position.array;
    assert.equal(p.length, q.length);
    let off = 0;
    for (let k=0;k<p.length;k++) off = Math.max(off,Math.abs(p[k]-q[k]));
    assert.ok(off < .00085, `piece ${m.userData.piece} moved ${off} m`);
  });
  const lobby = registered('smooth-entrance.glb');
  assert.equal(lobby.gl.asset.extras.sha256, createHash('sha256').update(model).digest('hex'));
  assert.deepEqual(lobby.meshes.map(m=>m.userData.piece ?? m.userData.layer), [1, 'ground']);
  assert.ok(packed.length + read(url+'/smooth-entrance.glb').length < 3_500_000);
  assert.ok(registered('smooth-detail.glb').meshes.every(m=>!m.geometry.index));
});

test('The land meets the street, the plateau and 45 falling steps, and stays out of the building', () => {
  const [lobby, land] = registered('smooth-entrance.glb').meshes;
  const body = registered('museum-smooth-web.glb.gz').meshes;
  // Height of the topmost upward face at a point, below an optional ceiling.
  const above = ({geometry:g}, low=-99, high=99) => {
    const p = g.attributes.position.array, I = g.index.array, faces = [];
    for (let i=0;i<I.length;i+=3) {
      const [a,b,c] = [I[i],I[i+1],I[i+2]].map(k => [p[3*k],p[3*k+1],p[3*k+2]]);
      const n = (b[2]-a[2])*(c[0]-a[0]) - (b[0]-a[0])*(c[2]-a[2]);
      if (n > 1e-9 && Math.max(a[1],b[1],c[1]) > low && Math.min(a[1],b[1],c[1]) < high) faces.push([a,b,c,n]);
    }
    return (x,north) => {
      let best;
      for (const [a,b,c,n] of faces) {
        const dx = x-a[0], dz = -north-a[2];
        const u = (dz*(c[0]-a[0])-dx*(c[2]-a[2]))/n, v = (dx*(b[2]-a[2])-dz*(b[0]-a[0]))/n;
        if (u < -1e-7 || v < -1e-7 || u+v > 1+1e-7) continue;
        const y = a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]);
        if (best === undefined || y > best) best = y;
      }
      return best;
    };
  };
  const at = above(land);
  // PDF 35: the marks beside the building, +5.62 and, on the street, 0.00.
  for (const [x,north] of [[-43.5,-14.5],[-20,-48],[23,-31.5]]) assert.ok(Math.abs(at(x,north)-5.62) < .02, String([x,north]));
  for (const [x,north] of [[33,-18],[46,0],[48,40]]) assert.ok(Math.abs(at(x,north)) < .001, String([x,north]));
  // PDF 214, 215: contours of the plaza, then one eighth of a metre at each riser.
  for (const [x,north,z] of [[-48.3,2.5,5.5],[-46,28,5.25],[-42,40,5]]) assert.ok(Math.abs(at(x,north)-z) < .03, String([x,north]));
  const levels = [];
  for (let x=-19; x<42; x+=.05) {
    const z = at(x,36);
    if (!levels.length || Math.abs(levels.at(-1)-z) > .01) levels.push(z);
  }
  assert.equal(levels.length, 45);
  for (let i=1;i<levels.length;i++) assert.ok(Math.abs(levels[i-1]-levels[i]-5.62/45) < .001);
  assert.ok(Math.abs(levels.at(-1)) < .001);
  // Open over both floors: neither E0 nor E1 lies buried, and the loose entrance panels are gone.
  const p = land.geometry.attributes.position.array;
  const floor = above(lobby,5.6,5.64), lowest = above(body.find(m=>m.userData.piece === 0),-.01,.01), top = above(lobby);
  let probes = 0;
  for (let x=-41;x<42;x+=1.5) for (let north=-43;north<33;north+=1.5) {
    // Both floors lie here and 5 cm to each side: the joint at the edge itself is not a covering.
    if ([[0,0],[.05,0],[-.05,0],[0,.05],[0,-.05]].some(([a,b]) =>
      floor(x+a,north+b) === undefined || lowest(x+a,north+b) === undefined)) continue;
    const z = at(x,north);
    assert.ok(z === undefined || z < -.69, `land at +${z} over ${[x,north]}`);
    probes++;
  }
  assert.ok(probes > 1000);
  for (const [x,north] of [[-24.5,26],[-35,5.2]]) assert.ok(Math.abs(top(x,north)-5.62) < .001);
  assert.ok(p.length*4 < 60_000 && Math.min(...p.filter((_,i)=>i%3===1)) < -1.5);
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
  const body = registered('museum-smooth-web.glb.gz').meshes.filter(({userData:m}) =>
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
