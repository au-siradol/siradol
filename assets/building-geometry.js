// Static unit shapes share GPU buffers. Materials and selection stay per component.
window.buildingGeometry = function (mk) {
  const cube = new THREE.BoxGeometry();
  const elbow = new THREE.SphereGeometry(1, 18, 10);
  const cylinders = new Map();
  const outlines = new WeakMap();
  function edges(shape) {
    if (!outlines.has(shape)) outlines.set(shape, new THREE.EdgesGeometry(shape, 25));
    return outlines.get(shape);
  }
  function box(w, h, d, ...args) {
    const mesh = mk(cube, ...args);
    mesh.scale.set(w, h, d);
    return mesh;
  }
  function cyl(r, len, pos, axis, key, parent, opt = {}) {
    const n = opt.seg || 28, id = axis + n;
    if (!cylinders.has(id)) {
      const shape = new THREE.CylinderGeometry(1, 1, 1, n);
      if (axis === 'x') shape.rotateZ(Math.PI / 2);
      if (axis === 'z') shape.rotateX(Math.PI / 2);
      cylinders.set(id, shape);
    }
    const mesh = mk(cylinders.get(id), pos, key, parent, opt);
    mesh.scale.setScalar(r);
    mesh.scale[axis] = len;
    return mesh;
  }
  return { box, cyl, edges, elbow };
};
