// Shared view controls for the three building systems.
window.buildingViewer = function ({renderer, overview, goCam, closeInfo, hideHover, slab, floorSize, note, help, onFloorChange}) {
  const footer = document.querySelector('.foot');
  const tools = document.createElement('div');
  tools.id = 'viewTools';
  tools.setAttribute('role', 'group');
  tools.setAttribute('aria-label', 'Model controls');
  const icon = path => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
  const pauseIcon = icon('M8 5v14M16 5v14');
  const playIcon = icon('M6 4l13 8-13 8z');
  tools.innerHTML = `
    <button id="resetView" title="Reset View" aria-label="Reset View">
      ${icon('M3 5v6h6M3 11a9 9 0 1 1 2 7')}<span>Reset View</span>
    </button>
    <button id="pauseMotion" title="Pause" aria-label="Pause">
      ${pauseIcon}<span>Pause</span>
    </button>
    <label class="floorPicker">
      ${icon('M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5')}
      <select id="floorView" aria-label="Floors" title="Floors">
        <option value="all">All Floors</option>
        <option>L01</option><option>L02</option><option>L03</option><option>L04</option><option>Roof</option>
      </select>
      ${icon('M6 9l6 6 6-6')}
    </label>
    <button id="legendToggle" aria-controls="systems">
      Legend ${icon('M6 9l6 6 6-6')}
    </button>
    <button id="modelInfo" title="Model Information" aria-label="Model Information" aria-haspopup="dialog">
      ${icon('M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 7.5v.3')}
    </button>`;
  footer.before(tools);
  const byId = id => document.getElementById(id);
  const dialog = document.createElement('dialog');
  dialog.id = 'modelNotes';
  dialog.setAttribute('aria-labelledby','notesTitle');
  dialog.innerHTML = `<form method="dialog"><button aria-label="Close" autofocus>×</button></form>
    <h2 id="notesTitle">About This Model</h2>
    <p>Drag to rotate. Use two fingers to pan or pinch to zoom. Select a component to see its function.</p>
    <p>Choose a floor to isolate it. L01 includes below-ground services. Reset View returns to all floors and keeps your system selections.</p>
    <h3>Disclaimer</h3>
    <p>This simplified 3D model is for learning only. Dimensions, colours and animations are illustrative. Do not use it for construction or sizing.</p>
    <p id="systemNote"></p>`;
  dialog.querySelector('#systemNote').textContent = note;
  if (help) {
    const tip = document.createElement('p');
    tip.textContent = help;
    dialog.querySelector('h3').before(tip);
  }
  document.body.append(dialog);
  byId('modelInfo').onclick = () => { hideHover(); dialog.showModal(); };
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  };

  const legend = byId('legendToggle');
  function showLegend(open) {
    footer.hidden = !open;
    legend.setAttribute('aria-expanded',String(open));
  }
  showLegend(!matchMedia('(max-width: 760px), (max-height: 550px)').matches);
  legend.onclick = () => showLegend(footer.hidden);

  // Keep camera interaction and highlighting live while simulation time is frozen.
  const pause = byId('pauseMotion');
  let stoppedAt = null, skipped = 0;
  const now = () => (stoppedAt ?? performance.now()) - skipped;
  pause.onclick = () => {
    const t = performance.now();
    if (stoppedAt === null) stoppedAt = t;
    else { skipped += t - stoppedAt; stoppedAt = null; }
    const label = stoppedAt === null ? 'Pause' : 'Resume';
    pause.title = label;
    pause.setAttribute('aria-label',label);
    pause.innerHTML = (stoppedAt === null ? pauseIcon : playIcon) + '<span>'+label+'</span>';
  };

  // Slice in world coordinates so risers, particles, edges and meshes share the same cut.
  const floor = byId('floorView');
  let low = -Infinity, high = Infinity;
  function selectFloor() {
    closeInfo();
    hideHover();
    const index = floor.selectedIndex - 1;
    const base = index * 4;
    low = index <= 0 ? -Infinity : base - slab - .001;
    high = index < 0 || index === 4 ? Infinity : base + 4 - slab - .001;
    const planes = [];
    if (Number.isFinite(low)) planes.push(new THREE.Plane(new THREE.Vector3(0,1,0),-low));
    if (Number.isFinite(high)) planes.push(new THREE.Plane(new THREE.Vector3(0,-1,0),high));
    renderer.clippingPlanes = planes;
    if (onFloorChange) onFloorChange(index);
    const canvas = renderer.domElement;
    const aspect = canvas.clientWidth / Math.max(1,canvas.clientHeight);
    const view = index < 0 ? overview : {
      target: index === 0 ? [overview.target[0], .65, 0] : [0,base+1.6,0],
      size: index === 0 ? overview.size : Math.max(6.6, Math.min(floorSize, 13.7/aspect)),
      direction: new THREE.Vector3(-.32,.62,1).normalize()
    };
    goCam(view,matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  floor.value = 'all';
  floor.onchange = selectFloor;
  function reset() { floor.value = 'all'; selectFloor(); }
  byId('resetView').onclick = reset;
  renderer.domElement.addEventListener('dblclick',reset);
  return {
    now,
    get paused() { return stoppedAt !== null; },
    includes: point => point.y >= low && point.y < high
  };
};
