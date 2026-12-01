/* Large photo manager: big grid to reorder/remove photos + full-screen preview (lightbox). */
(function () {
  const App = window.App;
  const $ = (s, r = document) => r.querySelector(s);

  let dropMode = 'move'; // 'move' (insert at position) | 'swap'
  let lbIndex = null; // index in design.photos shown in the lightbox
  let dragFrom = null;

  const modal = () => $('#photoModal');
  const isOpen = () => !modal().hidden;

  App.openPhotos = function () {
    modal().hidden = false;
    render();
  };
  function close() {
    modal().hidden = true;
    closeLightbox();
  }

  function render() {
    if (!isOpen()) return;
    const d = App.active();
    if (!d) return close();
    const slots = App.photoSlots(d);
    const n = slots.length;
    const len = Math.max(d.photos.length, n);
    const count = d.photos.filter(Boolean).length;
    $('#pmTitle').textContent = `Photos — ${d.name}`;
    $('#pmInfo').textContent = `${count} photos · template “${TEMPLATES[d.templateId].name.replace(/^\d · /, '')}” has ${n} frames`;
    $('#pmRmAll').disabled = !count;
    for (const b of document.querySelectorAll('#pmMode button')) b.classList.toggle('on', b.dataset.mode === dropMode);

    const items = [];
    for (let i = 0; i < len; i++) {
      const id = d.photos[i];
      const off = i >= n;
      const hidden = !off && slots[i].hidden;
      const tag = off ? 'not shown in this template' : hidden ? 'frame removed' : '';
      if (id) {
        items.push(`<div class="pm-item${off || hidden ? ' off' : ''}" draggable="true" data-i="${i}">
          <img src="${App.photoURLs[id] || ''}" alt="" draggable="false">
          <span class="pm-num">${i + 1}</span>${tag ? `<span class="pm-tag">${tag}</span>` : ''}
          <div class="pm-acts">
            <button data-m="view" title="Preview large">🔍</button>
            <button data-m="replace" title="Replace this photo">⟳</button>
            <button data-m="rm" title="Remove from design">✕</button>
          </div></div>`);
      } else if (!off) {
        items.push(`<div class="pm-item empty" data-i="${i}" title="Empty frame — click to upload, or drop a photo here">
          <span class="pm-num">${i + 1}</span><div class="pm-empty">+<small>empty frame</small></div></div>`);
      }
    }
    $('#pmGrid').innerHTML = items.length ? `<div class="pm-inner">${items.join('')}</div>` : '<p class="hint">No photos yet.</p>';
    if (lbIndex != null) showLightbox(lbIndex);
  }
  App.renderPhotoModal = render;

  // ---------- reorder ----------
  function movePhoto(d, from, to) {
    const ph = d.photos;
    while (ph.length <= Math.max(from, to)) ph.push(null);
    if (!ph[to] || dropMode === 'swap') {
      [ph[from], ph[to]] = [ph[to], ph[from]];
      App.resetPan(d, [from, to]);
    } else {
      const [x] = ph.splice(from, 1);
      ph.splice(to, 0, x);
      const range = [];
      for (let i = Math.min(from, to); i <= Math.max(from, to); i++) range.push(i);
      App.resetPan(d, range);
    }
    while (ph.length && !ph[ph.length - 1]) ph.pop();
  }

  // ---------- lightbox ----------
  function showLightbox(i) {
    const d = App.active();
    const id = d && d.photos[i];
    if (!id) return closeLightbox();
    lbIndex = i;
    const lb = $('#lightbox');
    lb.hidden = false;
    $('#lbImg').src = App.photoURLs[id] || '';
    const filled = d.photos.map((p, k) => (p ? k : -1)).filter((k) => k >= 0);
    const n = App.photoSlots(d).length;
    $('#lbCap').textContent = `Photo ${filled.indexOf(i) + 1} of ${filled.length} · position #${i + 1}` +
      (i >= n ? ' · not shown in this template' : ' · frame #' + (i + 1));
  }
  function stepLightbox(dir) {
    const d = App.active();
    const filled = d.photos.map((p, k) => (p ? k : -1)).filter((k) => k >= 0);
    if (!filled.length) return closeLightbox();
    const pos = filled.indexOf(lbIndex);
    showLightbox(filled[(pos + dir + filled.length) % filled.length]);
  }
  function closeLightbox() {
    lbIndex = null;
    $('#lightbox').hidden = true;
  }

  App.photoModalKey = function (e) {
    if (!isOpen()) return false;
    if (e.key === 'Escape') { if (lbIndex != null) closeLightbox(); else close(); e.preventDefault(); return true; }
    if (lbIndex != null && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { stepLightbox(e.key === 'ArrowRight' ? 1 : -1); e.preventDefault(); return true; }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') return false; // let undo/redo through
    return !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName); // swallow other shortcuts (Delete etc.)
  };

  // ---------- wiring ----------
  document.addEventListener('DOMContentLoaded', init);
  if (document.readyState !== 'loading') init();
  let inited = false;
  function init() {
    if (inited) return;
    inited = true;
    const m = modal();
    m.addEventListener('click', (e) => {
      const d = App.active();
      if (e.target === m || e.target.closest('[data-pm="close"]')) return close();
      if (e.target.closest('[data-pm="upload"]')) return App.pickFiles(d, null);
      if (e.target.closest('[data-pm="rmall"]')) return App.removeAllPhotos(d);
      const mb = e.target.closest('#pmMode button');
      if (mb) { dropMode = mb.dataset.mode; return render(); }
      const item = e.target.closest('.pm-item');
      if (!item) return;
      const i = +item.dataset.i;
      const act = e.target.closest('[data-m]');
      if (item.classList.contains('empty')) return App.pickFiles(d, i);
      if (!act || act.dataset.m === 'view') return showLightbox(i);
      if (act.dataset.m === 'replace') return App.pickFiles(d, i);
      if (act.dataset.m === 'rm') return App.commit(() => { d.photos.splice(i, 1); while (d.photos.length && !d.photos[d.photos.length - 1]) d.photos.pop(); }, { only: d.id });
    });

    const grid = $('#pmGrid');
    grid.addEventListener('dragstart', (e) => {
      const item = e.target.closest('.pm-item');
      if (!item || item.classList.contains('empty')) return;
      dragFrom = +item.dataset.i;
      e.dataTransfer.setData('application/x-pc-move', String(dragFrom));
      e.dataTransfer.effectAllowed = 'move';
      item.classList.add('dragging');
    });
    grid.addEventListener('dragend', () => {
      dragFrom = null;
      grid.querySelectorAll('.dragging,.drop-target').forEach((x) => x.classList.remove('dragging', 'drop-target'));
    });
    grid.addEventListener('dragover', (e) => {
      if (dragFrom == null) return; // files are handled by the global drop handler
      e.preventDefault();
      grid.querySelectorAll('.drop-target').forEach((x) => x.classList.remove('drop-target'));
      const item = e.target.closest('.pm-item');
      if (item && +item.dataset.i !== dragFrom) item.classList.add('drop-target');
    });
    grid.addEventListener('drop', (e) => {
      if (dragFrom == null) return;
      e.preventDefault();
      e.stopPropagation();
      const item = e.target.closest('.pm-item');
      const from = dragFrom;
      dragFrom = null;
      if (!item) return;
      const to = +item.dataset.i;
      if (to === from) return;
      const d = App.active();
      App.commit(() => movePhoto(d, from, to), { only: d.id });
    });

    const lb = $('#lightbox');
    lb.addEventListener('click', (e) => {
      if (e.target.closest('[data-lb="prev"]')) return stepLightbox(-1);
      if (e.target.closest('[data-lb="next"]')) return stepLightbox(1);
      if (e.target.closest('[data-lb="replace"]')) return App.pickFiles(App.active(), lbIndex);
      if (e.target === lb || e.target.closest('[data-lb="close"]')) closeLightbox();
    });
  }
})();
