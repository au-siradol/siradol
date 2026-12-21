// Shared information dialog for the three building systems.
window.buildingViewer = function ({hideHover, note, help}) {
  const heading = document.querySelector('.page h1');
  const header = document.createElement('header');
  const info = document.createElement('button');
  info.id = 'modelInfo';
  info.title = 'Model Information';
  info.setAttribute('aria-label',info.title);
  info.setAttribute('aria-haspopup','dialog');
  info.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 7.5v.3"/></svg>';
  heading.before(header);
  header.append(heading,info);
  const dialog = document.createElement('dialog');
  dialog.id = 'modelNotes';
  dialog.setAttribute('aria-labelledby','notesTitle');
  dialog.innerHTML = `<form method="dialog"><button aria-label="Close" autofocus>×</button></form>
    <h2 id="notesTitle">About This Model</h2>
    <p>Drag to rotate. Use two fingers to pan or pinch to zoom. Select a component to see its function.</p>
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
  info.onclick = () => { hideHover(); dialog.showModal(); };
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  };
};
