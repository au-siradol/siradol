import * as THREE from 'three';

const bands = [0, 5.62, 11.34, 17.28, 21.96, 26.64, 31.32, 36, 41.58, 46.51];

// The plan outline of a solid, blurred: the soft shadow a model leaves on the table under it.
function shade(geometry, size, blurs) {
  const mask = document.createElement('canvas'), blur = document.createElement('canvas');
  mask.width = mask.height = blur.width = blur.height = 1024;
  const ctx = mask.getContext('2d'), shadow = blur.getContext('2d'), k = 1024 / size;
  const p = geometry.attributes.position, idx = geometry.index;
  ctx.setTransform(k, 0, 0, k, 512, 512);
  ctx.beginPath();
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
    const x = p.getX(a), z = p.getZ(a);
    if ((p.getX(b) - x) * (p.getZ(c) - z) <= (p.getZ(b) - z) * (p.getX(c) - x)) continue;
    ctx.moveTo(x, z);
    ctx.lineTo(p.getX(b), p.getZ(b));
    ctx.lineTo(p.getX(c), p.getZ(c));
    ctx.closePath();
  }
  ctx.fill();
  return { mask, blur, shadow, k, cast(paper) {
    if (paper) {
      shadow.fillStyle = paper;
      shadow.fillRect(0, 0, 1024, 1024);
    }
    for (const [radius, alpha, offset] of blurs) {
      shadow.shadowColor = `rgba(0,0,0,${alpha})`;
      shadow.shadowBlur = radius * k;
      shadow.shadowOffsetX = 2048 + offset * k;
      shadow.shadowOffsetY = -offset * k;
      shadow.drawImage(mask, -2048, 0);
    }
    return new THREE.CanvasTexture(blur);
  } };
}

// Under the base, on the page itself.
function footprint(geometry) {
  const size = 176;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({
    map: shade(geometry, size, [[9.5, .29, 2.75], [2, .32, .375]]).cast(), transparent: true, depthWrite: false
  }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = geometry.boundingBox.min.y - .02;
  return plane;
}

// The packed model stores whole numbers; the walk and the lines read plain metres.
function unpack(geometry) {
  for (const name of ['position', 'normal']) {
    const a = geometry.attributes[name];
    if (!a.normalized) continue;
    const out = new Float32Array(3 * a.count);
    for (let i = 0; i < a.count; i++) {
      out[3*i] = a.getX(i);
      out[3*i+1] = a.getY(i);
      out[3*i+2] = a.getZ(i);
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(out, 3));
  }
  return geometry;
}

export function smooth({ model, entrance, renderer, scene, levels, wallGroups, pickable, MAT, lines, exposedEdges, addSil }) {
  const plaster = new THREE.MeshStandardMaterial({
    color: 0xf6f6f4, roughness: 1, side: THREE.DoubleSide, shadowSide: THREE.BackSide
  });
  const assembled = [], pieces = [], studio = new THREE.Group(), lights = [];
  let lowest;
  const target = (layer, level) => (layer === 'body' ? levels : wallGroups)[level];
  function mount(node, geometry, level, layer, core = false) {
    const mesh = new THREE.Mesh(geometry, layer === 'glass' ? MAT.glass : plaster);
    mesh.name = node.name;
    mesh.userData = { ...node.userData, level, layer };
    mesh.castShadow = mesh.receiveShadow = layer !== 'glass';
    target(layer, level).add(mesh);
    if (layer === 'body' && !core) pickable.push(mesh);
    if (layer !== 'glass') pieces.push(mesh);
    if (mesh.userData.piece === 0) lowest = geometry;
  }

  model.scene.updateMatrixWorld(true);
  model.scene.traverse(node => {
    if (!node.isMesh) return;
    const { piece, level, role } = node.userData;
    if (piece === 1 || (piece >= 89 && piece <= 92)) return;
    const geometry = unpack(node.geometry).applyMatrix4(node.matrixWorld);
    geometry.computeBoundingBox();
    if (role === 'core' || role === 'shaft') {
      // Each prism has only two Y values. Preserve its cap topology and normal fans.
      const top = geometry.boundingBox.max.y;
      for (let i = 0; i < bands.length - 1 && bands[i] < top; i++) {
        const part = geometry.clone(), pos = part.attributes.position;
        const cap = Math.min(top, bands[i + 1]);
        for (let j = 0; j < pos.count; j++) pos.setY(j, pos.getY(j) > top / 2 ? cap : bands[i]);
        part.computeBoundingBox();
        part.computeBoundingSphere();
        mount(node, part, i, 'body', true);
      }
      return;
    }
    const layer = role === 'glass' ? 'glass' : role === 'wall' || role === 'roof' ? 'wall' : 'body';
    mount(node, geometry, piece === 94 ? 9 : level, layer);
  });

  // Only the E1 replacement is required for Smooth. Ink linework can
  // arrive after the floors have already been separated.
  const lobby = entrance.scene.children.find(n => n.isMesh && n.userData.piece === 1);
  if (!lobby) throw Error('Missing Smooth entrance');
  mount(lobby, lobby.geometry, 1, 'body');

  // The land stands apart from the storeys: it is not a floor of the walk, the
  // view is not framed on it, and it stays put when the building separates.
  const land = entrance.scene.children.find(n => n.isMesh && n.userData.layer === 'ground');
  const landPlaster = plaster.clone();
  let landEdge;
  if (land) {
    const geometry = land.geometry, p = geometry.attributes.position, size = 128;
    const uv = new Float32Array(2 * p.count);
    for (let i = 0; i < p.count; i++) {
      uv[2*i] = .5 + p.getX(i) / size;
      uv[2*i+1] = .5 - p.getZ(i) / size;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.computeBoundingBox();
    landPlaster.color.setHex(0xe9e9e6);
    landPlaster.map = shade(lowest, size, [[11, .34, 2.4], [2.2, .34, .35]]).cast('#fff');
    land.material = landPlaster;
    // Three lamps would throw three large shadows over so wide a plane: the land
    // keeps the soft outline above, and only shades the rooms below the plateau.
    land.castShadow = true;
    landEdge = lines(new THREE.EdgesGeometry(geometry, 20), MAT.groundEdge);
    scene.add(land, landEdge);
    studio.add(footprint(geometry));
  } else studio.add(footprint(lowest));
  function mountInk(detail, exploded) {
    for (const node of detail.scene.children) {
      if (!node.isLineSegments) continue;
      const { level, layer, explodedOnly, solidOnly } = node.userData;
      const edge = lines(node.geometry, MAT.edge);
      if (solidOnly) assembled.push(edge);
      if (explodedOnly) {
        edge.visible = exploded;
        exposedEdges.push(edge);
      }
      target(layer, level).add(edge);
    }
  }

  const sky = new THREE.HemisphereLight(0xfffdf9, 0xa4a19e, .82), fills = [];
  const ground = sky.groundColor.clone(), indoorGround = new THREE.Color(0xc9c7c3);
  studio.add(sky);
  // The last number is the same lamp's power on the walk, where it casts no shadow.
  for (const [x, y, z, power, color, indoor] of [
    [-92, 114, 104, 1.10, 0xfffaf3, .75], [108, 98, 62, 1.24, 0xf6f8ff, .55], [-12, 138, -94, .89, 0xfffdf8, .45]
  ]) {
    const light = new THREE.DirectionalLight(color, power);
    light.position.set(x, y, z);
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    Object.assign(light.shadow.camera, { left: -74, right: 74, top: 82, bottom: -68, near: .1, far: 400 });
    Object.assign(light.shadow, { radius: 4, normalBias: .08, bias: -.00018 });
    light.userData.power = power;
    lights.push(light);
    const fill = new THREE.DirectionalLight(color, 0);
    fill.position.set(x, y, z);
    fill.userData.power = indoor;
    fills.push(fill);
    studio.add(light, light.target, fill);
  }
  scene.add(studio);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const paper = scene.background;
  let outlined = false, lastLift, lastWalls;
  function setSmooth(on) {
    studio.visible = renderer.shadowMap.enabled = on;
    renderer.domElement.classList.toggle('smooth', on);
    scene.background = on ? null : paper;
    MAT.edge.visible = !on;
    if (on) {
      MAT.glass.color.setHex(0xe1e5e4);
      MAT.glass.opacity = .065;
    }
    levels.forEach(group => group.traverse(o => {
      if (o.material === plaster || o.material === MAT.solid) o.material = on ? plaster : MAT.solid;
    }));
    if (land) {
      land.material = on ? landPlaster : MAT.ground;
      landEdge.visible = !on;
    }
    if (!on && !outlined) {
      for (const mesh of pieces) addSil(mesh, mesh.parent);
      outlined = true;
    }
  }
  // One shadow texel is about 7 cm: fine from outside, blocks at eye level and
  // zoomed in. There the shadowed lamps give way to plain ones: on the walk, and
  // as the view narrows from 60 m to 32 m high.
  let walk = 0;
  function light(to) {
    if (walk === to) return false;
    walk = studio.visible ? walk + Math.sign(to - walk) * Math.min(.04, Math.abs(to - walk)) : to;
    for (const l of lights) l.intensity = l.userData.power * (1 - walk);
    for (const l of fills) l.intensity = l.userData.power * walk;
    sky.intensity = .82 + (1.5 - .82) * walk;
    sky.groundColor.lerpColors(ground, indoorGround, walk);
    return walk !== to;
  }
  // Returns true while the lamps are still changing and need another frame.
  function beforeRender(exploded, inside, camera, target) {
    const high = camera.isOrthographicCamera ? (camera.top - camera.bottom) / camera.zoom
      : 2 * camera.position.distanceTo(target) * Math.tan(camera.fov * Math.PI / 360) / camera.zoom;
    for (const line of assembled) line.visible = !exploded;
    const fading = light(inside ? 1 : Math.min(1, Math.max(0, (60 - high) / 28)));
    if (studio.visible) aimShadows();
    return fading;
  }
  function aimShadows() {
    const lift = levels.at(-1).position.y / 2, walls = wallGroups[0].visible;
    if (lift === lastLift && walls === lastWalls) return;
    for (const light of lights) {
      light.position.y += lift - light.target.position.y;
      light.target.position.y = lift;
      light.shadow.camera.top = 82 + lift;
      light.shadow.camera.bottom = -68 - lift;
      light.shadow.camera.updateProjectionMatrix();
    }
    renderer.shadowMap.needsUpdate = true;
    lastLift = lift;
    lastWalls = walls;
  }
  setSmooth(true);
  return { setSmooth, beforeRender, mountInk, land };
}
