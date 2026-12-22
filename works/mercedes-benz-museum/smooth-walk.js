// Build once in registered metres, before storey lift. Only the body meshes
// selected by the museum loader can carry the two walks.
export function floorIndex(meshes) {
  const cells = new Map();
  const cell = x => Math.floor(x / 2);
  const key = (x, z) => x * 1024 + z;
  for (const { geometry, userData } of meshes) {
    const p = geometry.attributes.position.array, I = geometry.index.array;
    for (let i = 0; i < I.length; i += 3) {
      const a = 3*I[i], b = 3*I[i+1], c = 3*I[i+2];
      const x = p[a], y = p[a+1], z = p[a+2];
      const ux = p[b]-x, uy = p[b+1]-y, uz = p[b+2]-z;
      const vx = p[c]-x, vy = p[c+1]-y, vz = p[c+2]-z;
      const ny = uz*vx - ux*vz;
      if (ny <= 0 || 3*ny*ny < (uy*vz-uz*vy)**2 + (ux*vy-uy*vx)**2) continue;
      const face = { x,y,z,ux,uy,uz,vx,vy,vz,ny,level:userData.level };
      for (let r = cell(Math.min(x,p[b],p[c])); r <= cell(Math.max(x,p[b],p[c])); r++) {
        for (let s = cell(Math.min(z,p[b+2],p[c+2])); s <= cell(Math.max(z,p[b+2],p[c+2])); s++) {
          const k = key(r,s);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(face);
        }
      }
    }
  }
  return (q, preferred) => {
    let best = null, distance = .20; // tolerate one riser on the continuous stair guide
    for (const f of cells.get(key(cell(q.x),cell(q.z))) || []) {
      const dx = q.x-f.x, dz = q.z-f.z;
      const u = (dz*f.vx-dx*f.vz)/f.ny, v = (dx*f.uz-dz*f.ux)/f.ny;
      if (u < -1e-7 || v < -1e-7 || u+v > 1.0000001) continue;
      const y = f.y+u*f.uy+v*f.vy, d = Math.abs(q.y-y);
      if (d < distance-1e-5 || (Math.abs(d-distance) <= 1e-5 && f.level === preferred)) {
        best = { y, level:f.level };
        distance = d;
      }
    }
    return best;
  };
}
