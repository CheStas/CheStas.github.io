/* Board, cards, selection, drag/resize/rotate, photo pan/zoom, side panel, uploads, keyboard. */
(function () {
  const App = window.App;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const board = () => $('#board');
  const world = () => $('#world');
  const HEAD_H = 34;

  App.panMode = false;

  // ======================= rendering =======================
  App.renderAll = function () {
    const w = world();
    w.innerHTML = '';
    for (const d of App.state.designs) w.appendChild(buildCard(d));
    if (!App.design(App.activeId)) App.activeId = App.state.designs[0] ? App.state.designs[0].id : null;
    $('#empty').hidden = App.state.designs.length > 0;
    applyWorld();
    markActive();
    App.updateOverlay();
    App.renderPanel();
  };

  App.renderDesign = function (id) {
    const d = App.design(id);
    const old = $(`.card[data-id="${id}"]`);
    if (!d || !old) return App.renderAll();
    old.replaceWith(buildCard(d));
    markActive();
    App.updateOverlay();
    App.renderPanel();
  };

  function cardMeta(d) {
    const s = App.size(d), w = App.wrap(d);
    return w ? `${s.w}×${s.h} cm + ${w.cm} cm wrap` : `${s.w}×${s.h} cm`;
  }

  function buildCard(d) {
    const card = document.createElement('div');
    card.className = 'card';
    card.dataset.id = d.id;
    card.innerHTML = `
      <div class="card-head" title="Drag to move this canvas on the board">
        <span class="grip">⠿</span>
        <span class="cname"></span>
        <span class="cmeta">${cardMeta(d)}</span>
        <button data-act="dup" title="Duplicate">⧉</button>
        <button data-act="png" title="Export image">🖼</button>
        <button data-act="print" title="Print / PDF this one">🖨</button>
        <button data-act="del" title="Delete">✕</button>
      </div>
      <div class="holder"></div>
      <div class="card-resize" title="Drag to resize on screen (does not change print size)"></div>`;
    card.querySelector('.cname').textContent = d.name;
    card.querySelector('.holder').appendChild(App.renderComposite(d, { interactive: true }));
    layoutCard(card, d);
    return card;
  }

  function layoutCard(card, d) {
    // d.bw = on-screen width of the FRONT face; the wrap border is drawn around it
    const scale = d.bw / 1000;
    const { W, H } = App.totalPx(d);
    card.style.left = d.bx + 'px';
    card.style.top = d.by + 'px';
    card.style.width = W * scale + 'px';
    const holder = card.querySelector('.holder');
    holder.style.height = H * scale + 'px';
    const comp = holder.querySelector('.composite');
    comp.style.transform = `scale(${scale})`;
    comp.style.setProperty('--inv', 1 / (scale * App.state.board.z));
  }

  // re-mirror the wrap border after live edits (cheap: only the 8 border pieces)
  App.refreshWrap = function (id) {
    const d = App.design(id), w = d && App.wrap(d);
    if (!w || w.mode === 'color' || document.body.classList.contains('dragging')) return;
    const comp = $(`.card[data-id="${id}"] .composite`);
    if (!comp) return;
    comp.querySelectorAll('.wrap-piece').forEach((p) => p.remove());
    comp.insertBefore(App.buildWrapPieces(d), comp.firstChild);
  };

  function applyWorld() {
    const b = App.state.board;
    world().style.transform = `translate(${b.x}px, ${b.y}px) scale(${b.z})`;
    $('#zoomPct').textContent = Math.round(b.z * 100) + '%';
    for (const card of $$('.card')) {
      const d = App.design(card.dataset.id);
      card.querySelector('.composite').style.setProperty('--inv', 1 / ((d.bw / 1000) * b.z));
    }
  }

  function markActive() {
    for (const c of $$('.card')) c.classList.toggle('active', c.dataset.id === App.activeId);
  }

  const sheetOf = (id) => $(`.card[data-id="${id}"] .sheet.interactive`);
  const slotEl = (sel) => sel && sheetOf(sel.designId) && sheetOf(sel.designId).querySelector(`.slot[data-kind="${sel.kind}"][data-key="${CSS.escape(String(sel.key))}"]`);

  function selSlot(sel = App.sel) {
    if (!sel) return null;
    const d = App.design(sel.designId);
    if (!d) return null;
    return sel.kind === 'photo'
      ? App.photoSlots(d)[+sel.key]
      : App.textSlots(d).find((t) => t.role === sel.key);
  }

  // ---------- selection overlay ----------
  App.updateOverlay = function () {
    $$('.selbox').forEach((e) => e.remove());
    const sel = App.sel;
    if (!sel) return;
    const el = slotEl(sel);
    if (!el) return;
    const ui = sheetOf(sel.designId).querySelector('.ui-layer');
    const box = document.createElement('div');
    box.className = 'selbox' + (App.panMode ? ' pan' : '') + (App.state.lock ? ' locked' : '');
    box.innerHTML = `<div class="handle h-rot" data-h="rot"></div><div class="handle h-size" data-h="size"></div>` +
      (App.panMode ? '<div class="pan-tip">drag = move photo · wheel = zoom</div>' : '');
    ui.appendChild(box);
    syncOverlay();
  };
  function syncOverlay() {
    const box = $('.selbox');
    const el = slotEl(App.sel);
    if (!box || !el) return;
    Object.assign(box.style, {
      left: el.style.left, top: el.style.top, width: el.offsetWidth + 'px', height: el.offsetHeight + 'px',
      transform: el.style.transform,
    });
  }

  App.select = function (sel) {
    const changed = JSON.stringify(sel) !== JSON.stringify(App.sel);
    if (changed) App.panMode = false;
    App.sel = sel;
    if (sel) App.activeId = sel.designId;
    markActive();
    App.updateOverlay();
    if (changed) App.renderPanel();
  };
  function setActive(id) {
    if (App.activeId === id) return;
    App.activeId = id;
    markActive();
    App.renderPanel();
    App.save();
  }

  // ---------- override writes ----------
  function setOv(sel, patch) {
    const d = App.design(sel.designId);
    const o = App.ovr(d);
    const bucket = sel.kind === 'photo' ? o.p : o.t;
    bucket[sel.key] = { ...(bucket[sel.key] || {}), ...patch };
  }
  function setStyle(sel, patch) {
    const d = App.design(sel.designId);
    const o = App.ovr(d);
    const cur = o.t[sel.key] || {};
    o.t[sel.key] = { ...cur, style: { ...(cur.style || {}), ...patch } };
  }
  function refreshEl(sel) {
    const d = App.design(sel.designId);
    const el = slotEl(sel);
    const s = selSlot(sel);
    if (!el || !s) return;
    if (sel.kind === 'photo') App.applyPhotoStyle(el, d, s); else App.applyTextStyle(el, d, s);
    syncOverlay();
  }

  // ======================= pointer interactions =======================
  function drag(e, onMove, onEnd) {
    const sx = e.clientX, sy = e.clientY;
    let moved = false;
    const mv = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      if (!moved) { moved = true; App.checkpoint(); document.body.classList.add('dragging'); }
      onMove(dx, dy, ev);
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('dragging');
      onEnd && onEnd(moved, ev);
      if (moved) App.save();
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }

  function onPointerDown(e) {
    if (e.button !== 0 && e.button !== 1) return;
    const t = e.target;
    if (t.closest('[contenteditable="true"],[contenteditable="plaintext-only"]')) return;
    const b = App.state.board;

    // middle button or background: pan board
    const card = t.closest('.card');
    if (e.button === 1 || !card) {
      if (e.button === 0 && !card) App.select(null);
      const x0 = b.x, y0 = b.y;
      board().classList.add('panning');
      drag(e, (dx, dy) => { b.x = x0 + dx; b.y = y0 + dy; applyWorld(); }, () => board().classList.remove('panning'));
      e.preventDefault();
      return;
    }
    const d = App.design(card.dataset.id);

    // card header buttons
    const btn = t.closest('.card-head button');
    if (btn) return; // handled by click

    // move card
    if (t.closest('.card-head')) {
      setActive(d.id);
      const x0 = d.bx, y0 = d.by;
      drag(e, (dx, dy) => { d.bx = Math.round(x0 + dx / b.z); d.by = Math.round(y0 + dy / b.z); layoutCard(card, d); });
      e.preventDefault();
      return;
    }

    // resize card on screen
    if (t.closest('.card-resize')) {
      const w0 = d.bw;
      const ratio = 1000 / App.totalPx(d).W;
      drag(e, (dx) => { d.bw = Math.max(160, Math.round(w0 + (dx / b.z) * ratio)); layoutCard(card, d); syncOverlay(); });
      e.preventDefault();
      return;
    }

    const k = 1 / ((d.bw / 1000) * b.z); // screen px -> sheet px
    const sy = App.sy(d);

    // selection handles
    const handle = t.closest('.handle');
    if (handle && App.sel) {
      e.preventDefault();
      if (App.state.lock) return;
      const sel = App.sel, s = selSlot(sel), el = slotEl(sel);
      if (handle.dataset.h === 'rot') {
        const r = $('.selbox').getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        drag(e, (dx, dy, ev) => {
          let a = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
          if (a > 180) a -= 360;
          if (ev.shiftKey) a = Math.round(a / 15) * 15;
          else if (Math.abs(a - Math.round(a / 90) * 90) < 2.5) a = Math.round(a / 90) * 90;
          setOv(sel, { rot: Math.round(a * 10) / 10 });
          refreshEl(sel);
        }, () => App.renderPanel());
      } else {
        const rot = ((s.rot || 0) * Math.PI) / 180, cos = Math.cos(rot), sin = Math.sin(rot);
        const w0 = s.w, h0px = el.offsetHeight, x0 = s.x, y0px = s.y * sy;
        const hasH = sel.kind === 'photo' || !!s.box;
        // top-left corner in world (sheet px), stays fixed
        const cx0 = x0 + w0 / 2, cy0 = y0px + h0px / 2;
        const tlx = cx0 - (w0 / 2) * cos + (h0px / 2) * sin, tly = cy0 - (w0 / 2) * sin - (h0px / 2) * cos;
        drag(e, (dx, dy, ev) => {
          const ddx = dx * k, ddy = dy * k;
          const lx = ddx * cos + ddy * sin, ly = -ddx * sin + ddy * cos;
          const w = Math.max(30, w0 + lx);
          let h = hasH ? Math.max(30, h0px + ly) : h0px;
          if (hasH && ev.shiftKey) h = (w * h0px) / w0;
          const cx = tlx + (w / 2) * cos - (h / 2) * sin, cy = tly + (w / 2) * sin + (h / 2) * cos;
          const patch = { x: Math.round(cx - w / 2), y: Math.round((cy - h / 2) / sy), w: Math.round(w) };
          if (hasH) patch.h = Math.round(h / sy);
          setOv(sel, patch);
          refreshEl(sel);
        }, () => App.renderPanel());
      }
      return;
    }

    // element in sheet
    const slot = t.closest('.slot');
    if (slot && t.closest('.sheet.interactive')) {
      const sel = { designId: d.id, kind: slot.dataset.kind, key: slot.dataset.kind === 'photo' ? +slot.dataset.key : slot.dataset.key };
      const same = App.sel && JSON.stringify(App.sel) === JSON.stringify(sel);
      App.select(sel);
      e.preventDefault();
      const s = selSlot(sel);
      if (same && App.panMode && sel.kind === 'photo') {
        const px0 = s.px != null ? s.px : 50, py0 = s.py != null ? s.py : 50, z = s.zoom || 1;
        const gh = s.h * sy;
        drag(e, (dx, dy) => {
          const px = Math.min(100, Math.max(0, px0 - ((dx * k) / s.w) * 100 / z));
          const py = Math.min(100, Math.max(0, py0 - ((dy * k) / gh) * 100 / z));
          setOv(sel, { px: Math.round(px * 10) / 10, py: Math.round(py * 10) / 10 });
          refreshEl(sel);
        });
        return;
      }
      if (App.state.lock) return;
      const x0 = s.x, y0 = s.y;
      drag(e, (dx, dy) => {
        setOv(sel, { x: Math.round(x0 + dx * k), y: Math.round(y0 + (dy * k) / sy) });
        refreshEl(sel);
      }, (moved) => moved && App.renderPanel());
      return;
    }

    // sheet background
    setActive(d.id);
    App.select(null);
  }

  function onDblClick(e) {
    const slot = e.target.closest('.sheet.interactive .slot');
    if (!slot) return;
    const d = App.design(slot.closest('.sheet').dataset.id);
    if (slot.dataset.kind === 'text') return startTextEdit(d, slot);
    if (slot.classList.contains('is-empty')) return pickFiles(d, +slot.dataset.key);
    App.panMode = !App.panMode;
    App.updateOverlay();
    App.renderPanel();
  }

  function startTextEdit(d, slot) {
    const txt = slot.querySelector('.txt');
    const role = slot.dataset.key;
    try { txt.contentEditable = 'plaintext-only'; } catch (_) { txt.contentEditable = 'true'; }
    if (txt.contentEditable !== 'plaintext-only') txt.contentEditable = 'true';
    slot.classList.add('editing');
    txt.focus();
    const r = document.createRange();
    r.selectNodeContents(txt);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    const before = txt.innerText;
    const onInput = () => syncOverlay();
    txt.addEventListener('input', onInput);
    txt.addEventListener('blur', function done() {
      txt.removeEventListener('blur', done);
      txt.removeEventListener('input', onInput);
      txt.contentEditable = 'false';
      slot.classList.remove('editing');
      const val = txt.innerText.replace(/\n$/, '');
      if (val !== before) App.commit(() => { d.texts[role] = val; }, { only: d.id });
    });
  }

  function onWheel(e) {
    const b = App.state.board;
    // zoom photo inside frame (pan mode)
    if (App.panMode && App.sel && App.sel.kind === 'photo' && e.target.closest('.slot.photo') === slotEl(App.sel)) {
      e.preventDefault();
      const s = selSlot();
      const z = Math.min(6, Math.max(1, (s.zoom || 1) * Math.exp(-e.deltaY * 0.0015)));
      setOv(App.sel, { zoom: Math.round(z * 100) / 100 });
      refreshEl(App.sel);
      clearTimeout(onWheel.t);
      onWheel.t = setTimeout(() => { App.save(); App.renderPanel(); }, 300);
      return;
    }
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      zoomAt(b.z * Math.exp(-e.deltaY * 0.0025), e.clientX, e.clientY);
    } else {
      b.x -= e.shiftKey ? e.deltaY : e.deltaX;
      b.y -= e.shiftKey ? 0 : e.deltaY;
      applyWorld();
    }
    clearTimeout(onWheel.s);
    onWheel.s = setTimeout(App.save, 500);
  }

  function zoomAt(z, cx, cy) {
    const b = App.state.board;
    z = Math.min(4, Math.max(0.1, z));
    const r = board().getBoundingClientRect();
    const px = cx - r.left, py = cy - r.top;
    b.x = px - ((px - b.x) * z) / b.z;
    b.y = py - ((py - b.y) * z) / b.z;
    b.z = z;
    applyWorld();
  }

  App.fitAll = function (ids) {
    const ds = App.state.designs.filter((d) => !ids || ids.includes(d.id));
    if (!ds.length) return;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const d of ds) {
      x1 = Math.min(x1, d.bx); y1 = Math.min(y1, d.by);
      const t = App.totalPx(d), sc = d.bw / 1000;
      x2 = Math.max(x2, d.bx + t.W * sc); y2 = Math.max(y2, d.by + HEAD_H + t.H * sc);
    }
    const r = board().getBoundingClientRect(), pad = 40;
    const z = Math.min(2, (r.width - pad * 2) / (x2 - x1), (r.height - pad * 2) / (y2 - y1));
    const b = App.state.board;
    b.z = z;
    b.x = (r.width - (x2 - x1) * z) / 2 - x1 * z;
    b.y = pad - y1 * z;
    applyWorld();
    App.save();
  };

  // ======================= design-level actions =======================
  function freeSpot(w) {
    const ds = App.state.designs;
    if (!ds.length) return { bx: 0, by: 0 };
    const right = Math.max(...ds.map((d) => d.bx + (App.totalPx(d).W * d.bw) / 1000));
    return { bx: right + 60, by: Math.min(...ds.map((d) => d.by)) };
  }

  App.addDesign = function (templateId) {
    App.commit(() => {
      const d = App.newDesign(templateId || 'heart');
      Object.assign(d, freeSpot(d.bw));
      App.state.designs.push(d);
      App.activeId = d.id;
      App.sel = null;
    });
    App.fitAll();
  };

  App.duplicate = function (id) {
    const src = App.design(id);
    if (!src) return;
    App.commit(() => {
      const d = JSON.parse(JSON.stringify(src));
      d.id = App.uid('d');
      d.name = src.name + ' copy';
      Object.assign(d, freeSpot(d.bw));
      App.state.designs.push(d);
      App.activeId = d.id;
      App.sel = null;
    });
    App.fitAll();
  };

  App.remove = function (id) {
    const d = App.design(id);
    if (!d || !confirm(`Delete "${d.name}"? (Ctrl+Z to undo)`)) return;
    App.commit(() => {
      App.state.designs = App.state.designs.filter((x) => x.id !== id);
      if (App.sel && App.sel.designId === id) App.sel = null;
      if (App.activeId === id) App.activeId = App.state.designs[0] ? App.state.designs[0].id : null;
    });
  };

  function onCardClick(e) {
    const btn = e.target.closest('.card-head button');
    if (!btn) return;
    const id = btn.closest('.card').dataset.id;
    const act = btn.dataset.act;
    if (act === 'dup') App.duplicate(id);
    if (act === 'del') App.remove(id);
    if (act === 'print') App.printDesigns([id]);
    if (act === 'png') App.exportImage(App.design(id));
  }

  // ======================= photos =======================
  let pickTarget = null;
  function pickFiles(d, slotIndex) {
    pickTarget = { designId: d.id, slot: slotIndex };
    const inp = $('#fileInput');
    inp.value = '';
    inp.click();
  }

  App.pickFiles = (d, i) => pickFiles(d, i);
  App.resetPan = (d, idxs) => resetPan(d, idxs);
  App.removeAllPhotos = function (d) {
    if (!d.photos.some(Boolean)) return;
    if (!confirm(`Remove all ${d.photos.filter(Boolean).length} photos from "${d.name}"? (Ctrl+Z to undo)`)) return;
    App.commit(() => { d.photos = []; }, { only: d.id });
  };

  function resetPan(d, idxs) {
    for (const tid of Object.keys(d.ov)) for (const i of idxs) {
      const p = d.ov[tid].p[i];
      if (p) { delete p.px; delete p.py; delete p.zoom; }
    }
  }

  App.addFiles = async function (files, d, slotIndex) {
    files = [...files].filter((f) => f.type.startsWith('image/'));
    if (!files.length || !d) return;
    App.setStatus(`Adding ${files.length} photo(s)…`);
    const ids = [];
    for (const f of files) ids.push(await App.addPhotoBlob(f));
    App.commit(() => {
      const n = App.photoSlots(d).length;
      let queue = ids.slice();
      if (slotIndex != null) {
        d.photos[slotIndex] = queue.shift();
        resetPan(d, [slotIndex]);
      }
      // fill empty visible slots first, then any gap, then append
      for (let i = 0; i < n && queue.length; i++) if (!d.photos[i]) { d.photos[i] = queue.shift(); resetPan(d, [i]); }
      for (let i = 0; i < d.photos.length && queue.length; i++) if (!d.photos[i]) d.photos[i] = queue.shift();
      d.photos.push(...queue);
      for (let i = 0; i < d.photos.length; i++) if (d.photos[i] === undefined) d.photos[i] = null;
    }, { only: d.id });
    App.setStatus(`Added ${ids.length} photo(s)`);
  };

  function swapPhotos(d, a, b) {
    const max = Math.max(a, b);
    while (d.photos.length <= max) d.photos.push(null);
    [d.photos[a], d.photos[b]] = [d.photos[b], d.photos[a]];
    resetPan(d, [a, b]);
    while (d.photos.length && !d.photos[d.photos.length - 1]) d.photos.pop();
  }

  function onDragOver(e) {
    if ([...e.dataTransfer.types].some((t) => t === 'Files' || t === 'application/x-pc-photo')) {
      e.preventDefault();
      $$('.drop-hover').forEach((x) => x.classList.remove('drop-hover'));
      const s = e.target.closest('.slot.photo, .thumb');
      if (s) s.classList.add('drop-hover');
    }
  }
  function onDrop(e) {
    $$('.drop-hover').forEach((x) => x.classList.remove('drop-hover'));
    const slot = e.target.closest('.sheet.interactive .slot.photo');
    const thumb = e.target.closest('.thumb');
    const card = e.target.closest('.card');
    const d = slot ? App.design(slot.closest('.sheet').dataset.id) : card ? App.design(card.dataset.id) : App.active();
    const src = e.dataTransfer.getData('application/x-pc-photo');
    if (src) {
      e.preventDefault();
      const [sid, si] = src.split(':');
      const target = slot ? +slot.dataset.key : thumb ? +thumb.dataset.i : null;
      if (target == null) return;
      const td = slot ? d : App.active();
      App.commit(() => {
        if (sid === td.id) swapPhotos(td, +si, target);
        else { const sd = App.design(sid); while (td.photos.length <= target) td.photos.push(null); td.photos[target] = sd.photos[+si]; resetPan(td, [target]); }
      }, { only: td.id });
      return;
    }
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      App.addFiles(e.dataTransfer.files, d, slot ? +slot.dataset.key : null);
    }
  }

  // ======================= panel =======================
  const opt = (v, label, cur) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${label}</option>`;

  App.renderPanel = function () {
    const p = $('#panel');
    const d = App.active();
    if (!d) {
      p.innerHTML = `<section><h3>No designs</h3><button class="primary" data-a="new">＋ New design</button></section>`;
      return;
    }
    const slots = App.photoSlots(d);
    const nSlots = slots.filter((s) => !s.hidden).length;
    const nPhotos = d.photos.filter(Boolean).length;
    const o = App.ovr(d);
    const wr = d.wrap || { on: false, cm: 2, mode: 'mirror', color: '#ffffff' };
    const ps = App.printSize(d);
    const hiddenCount = Object.values(o.p).filter((x) => x.hidden).length + Object.values(o.t).filter((x) => x.hidden).length;

    let html = `
    <section>
      <h3>Design</h3>
      <label>Name <input data-f="name" value="${escAttr(d.name)}"></label>
      <label>Template</label>
      <div class="tpl-pick">${TEMPLATE_ORDER.map((id) =>
        `<button data-tpl="${id}" class="${id === d.templateId ? 'on' : ''}"><i class="tpl-ico tpl-${id}"></i>${TEMPLATES[id].name}</button>`).join('')}</div>
      <label>Canvas size (print)
        <select data-f="size">${SIZE_PRESETS.map((s) => opt(s.id, `${s.w} × ${s.h} cm`, d.size)).join('')}</select>
      </label>
      <div class="wrapbox">
        <label class="chk" title="Canvas prints are stretched over a wooden frame: the extra border folds onto the sides, so the front stays exactly the chosen size">
          <input type="checkbox" data-w="on"${wr.on ? ' checked' : ''}> Add wrap border (folds onto frame sides)</label>
        ${wr.on ? `<div class="grid2">
          <label>Border per side, cm <input type="number" min="0.5" max="10" step="0.5" data-w="cm" value="${wr.cm}"></label>
          <label>Fill <select data-w="mode">${opt('mirror', 'Mirror design edges', wr.mode)}${opt('background', 'Mirror background only', wr.mode)}${opt('color', 'Solid color', wr.mode)}</select></label>
          ${wr.mode === 'color' ? `<label>Color <input type="color" data-w="color" value="${wr.color}"></label>` : ''}
        </div>` : ''}
        <div class="hint">Print size: <b>${ps.w} × ${ps.h} cm</b>${ps.cm ? ` (front ${App.size(d).w} × ${App.size(d).h} + ${ps.cm} cm each side)` : ''}</div>
      </div>
      ${TEMPLATES[d.templateId].clip ? `<label class="chk"><input type="checkbox" data-f="clip"${o.noClip ? '' : ' checked'}> Clip photos to heart shape</label>` : ''}
      <div class="row">
        <button data-a="dup">⧉ Duplicate</button>
        <button data-a="del">✕ Delete</button>
      </div>
      <div class="row">
        <button data-a="print">🖨 Print / PDF</button>
        <button data-a="reset" title="Undo all position/size/style changes of this template">↺ Reset layout</button>
      </div>
      <div class="row export">
        <select id="expFmt">${opt('png', 'PNG', App.expFmt)}${opt('jpeg', 'JPEG', App.expFmt)}</select>
        <select id="expDpi">${[100, 150, 200, 300].map((v) => opt(v, v + ' dpi', App.expDpi)).join('')}</select>
        <button data-a="png">🖼 Save image</button>
      </div>
      <div class="hint" id="expInfo"></div>
    </section>
    <section>
      <h3>Photos <small>${nPhotos} added · ${nSlots} frames here</small></h3>
      <div class="row">
        <button class="primary" data-a="upload">⬆ Upload photos</button>
        <button data-a="addframe">＋ Frame</button>
      </div>
      <div class="row">
        <button data-a="bigview">⛶ Large view &amp; reorder</button>
        ${nPhotos ? '<button data-a="rmall">🗑 Remove all</button>' : ''}
      </div>
      <div class="tray">${trayHTML(d, slots.length)}</div>
      <div class="hint">Drag thumbnails onto frames (or each other) to swap. Photos beyond the frame count stay saved for other templates.</div>
    </section>
    <section>
      <h3>Texts</h3>
      <div class="row"><button data-a="addtext">＋ Text box</button>${hiddenCount ? `<button data-a="unhide">Show ${hiddenCount} hidden</button>` : ''}</div>
    </section>`;

    const sel = App.sel && App.sel.designId === d.id ? App.sel : null;
    const s = sel && selSlot(sel);
    if (s && sel.kind === 'photo') html = photoPanel(d, s) + html;
    if (s && sel.kind === 'text') html = textPanel(d, s) + html;
    html += `<section class="help"><h3>Tips</h3><ul>
      <li>Click an element to select · drag to move · ◢ resize (Shift = keep ratio) · ● rotate (Shift = 15° steps)</li>
      <li>Double-click a photo to move/zoom it inside its frame; double-click a text to edit it</li>
      <li>Arrows nudge (Shift ×10) · Del removes · Ctrl+Z / Ctrl+Shift+Z undo/redo</li>
      <li>🔒 Lock freezes the layout (no moving/resizing/rotating) — texts &amp; photos can still be changed</li>
      <li>Board: drag background to pan · Ctrl+wheel to zoom · drag card header to move · ◢ corner to resize</li>
      <li>Printing: choose “Save as PDF”, margins “None”, enable “Background graphics”, disable headers/footers</li></ul></section>`;
    const keep = p.dataset.for === (sel ? JSON.stringify(sel) : d.id) ? p.scrollTop : 0;
    p.dataset.for = sel ? JSON.stringify(sel) : d.id;
    p.innerHTML = html;
    p.scrollTop = keep;
    updateExpInfo();
    if (App.renderPhotoModal) App.renderPhotoModal();
  };

  function trayHTML(d, nSlots) {
    const out = [];
    const len = Math.max(d.photos.length, 0);
    for (let i = 0; i < len; i++) {
      const id = d.photos[i];
      if (!id) continue;
      const off = i >= nSlots;
      const selected = App.sel && App.sel.kind === 'photo' && App.sel.designId === d.id && +App.sel.key === i;
      out.push(`<div class="thumb${off ? ' off' : ''}${selected ? ' sel' : ''}" draggable="true" data-i="${i}" title="${off ? 'Not shown in this template (no frame #' + (i + 1) + ')' : 'Frame #' + (i + 1)}">
        <img src="${App.photoURLs[id] || ''}" alt=""><b>${i + 1}</b><button data-a="rmphoto" data-i="${i}" title="Remove photo from design">✕</button></div>`);
    }
    return out.join('') || '<div class="hint" style="grid-column:1/-1">No photos yet — upload or drop image files onto the canvas.</div>';
  }

  function common(s) {
    return `
      <div class="grid2">
        <label>X <input type="number" data-g="x" value="${Math.round(s.x)}"></label>
        <label>Y <input type="number" data-g="y" value="${Math.round(s.y)}"></label>
        <label>W <input type="number" data-g="w" value="${Math.round(s.w)}"></label>
        ${s.h != null || s.box ? `<label>H <input type="number" data-g="h" value="${Math.round(s.box ? s.box.h : s.h)}"></label>` : '<span></span>'}
        <label>Rotate° <input type="number" step="0.5" data-g="rot" value="${s.rot || 0}"></label>
      </div>
      <div class="row"><button data-a="front">⬆ To front</button><button data-a="back">⬇ To back</button><button data-a="hide">✕ Remove</button></div>`;
  }

  function photoPanel(d, s) {
    return `<section class="selpanel">
      <h3>Selected photo frame #${s.i + 1}</h3>
      <div class="row">
        <button data-a="pan" class="${App.panMode ? 'on' : ''}">${App.panMode ? '✓ Adjusting photo' : '✥ Adjust photo in frame'}</button>
      </div>
      <label>Zoom <input type="range" min="1" max="6" step="0.01" data-pz="zoom" value="${s.zoom || 1}"></label>
      <div class="row">
        <button data-a="replace">${s.photo ? '⟳ Replace photo' : '⬆ Choose photo'}</button>
        ${s.photo ? '<button data-a="clear">Clear photo</button>' : ''}
        <button data-a="resetpan">Center</button>
      </div>
      <label>Frame style <select data-g="frame">${opt('none', 'None', s.frame)}${opt('thin', 'Thin white border', s.frame)}${opt('polaroid', 'Polaroid', s.frame)}</select></label>
      ${common(s)}
    </section>`;
  }

  function textPanel(d, s) {
    const st = s.style;
    return `<section class="selpanel">
      <h3>Selected text</h3>
      <textarea data-text rows="4">${escAttr(s.text)}</textarea>
      <label>Font <select data-st="font">${FONTS.map((f) => `<option value="${f}" style="font-family:'${f}'"${f === st.font ? ' selected' : ''}>${f}</option>`).join('')}</select></label>
      <div class="grid2">
        <label>Size <input type="number" min="6" data-st="size" value="${st.size}"></label>
        <label>Color <input type="color" data-st="color" value="${st.color}"></label>
        <label>Letter sp. <input type="number" step="0.5" data-st="ls" value="${st.ls || 0}"></label>
        <label>Line h. <input type="number" step="0.05" data-st="lh" value="${st.lh || 1.2}"></label>
      </div>
      <div class="row toggles">
        <button data-tog="bold" class="${st.weight >= 600 ? 'on' : ''}"><b>B</b></button>
        <button data-tog="italic" class="${st.italic ? 'on' : ''}"><i>I</i></button>
        ${['left', 'center', 'right'].map((a) => `<button data-align="${a}" class="${st.align === a ? 'on' : ''}">${{ left: '⯇', center: '≡', right: '⯈' }[a]}</button>`).join('')}
      </div>
      ${s.box ? `<label>Box color <input type="color" data-box="bg" value="${s.box.bg}"></label>` : ''}
      ${common(s)}
    </section>`;
  }

  function escAttr(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  App.expFmt = 'png';
  App.expDpi = 150;
  function updateExpInfo() {
    const d = App.active(), el = $('#expInfo');
    if (!d || !el) return;
    const s = App.printSize(d);
    const w = Math.round((s.w / 2.54) * App.expDpi), h = Math.round((s.h / 2.54) * App.expDpi);
    el.innerHTML = `${w} × ${h} px (${((w * h) / 1e6).toFixed(1)} MP)` + (w * h > 1.2e8 ? ' — <b>very large, may fail; try lower dpi</b>' : '');
  }

  function onPanelClick(e) {
    const tplBtn = e.target.closest('[data-tpl]');
    const d = App.active();
    if (tplBtn && d) {
      if (d.templateId !== tplBtn.dataset.tpl) App.commit(() => { d.templateId = tplBtn.dataset.tpl; App.sel = null; App.panMode = false; }, { only: d.id });
      return;
    }
    const b = e.target.closest('[data-a],[data-tog],[data-align]');
    if (!b) return;
    if (b.dataset.a === 'new') return App.addDesign();
    if (!d) return;
    const sel = App.sel && App.sel.designId === d.id ? App.sel : null;
    const s = sel && selSlot(sel);
    const o = App.ovr(d);
    const only = { only: d.id };
    switch (b.dataset.a) {
      case 'dup': return App.duplicate(d.id);
      case 'del': return App.remove(d.id);
      case 'print': return App.printDesigns([d.id]);
      case 'png': return App.exportImage(d);
      case 'reset':
        if (confirm('Reset all layout and style changes for this template? Texts and photos are kept.')) App.commit(() => { delete d.ov[d.templateId]; App.sel = null; }, only);
        return;
      case 'upload': return pickFiles(d, null);
      case 'bigview': return App.openPhotos();
      case 'rmall': return App.removeAllPhotos(d);
      case 'replace': return pickFiles(d, s.i);
      case 'clear': return App.commit(() => { d.photos[s.i] = null; }, only);
      case 'rmphoto': {
        const i = +b.dataset.i;
        return App.commit(() => { d.photos.splice(i, 1); }, only);
      }
      case 'resetpan': return App.commit(() => { setOv(sel, { px: 50, py: 50, zoom: 1 }); }, only);
      case 'pan': App.panMode = !App.panMode; App.updateOverlay(); App.renderPanel(); return;
      case 'addframe':
        return App.commit(() => {
          o.extraP.push({ x: 350, y: 550, w: 300, h: 220, rot: 0, frame: d.templateId === 'polaroids' ? 'polaroid' : d.templateId === 'heart' ? 'thin' : 'none', extra: true });
          App.sel = { designId: d.id, kind: 'photo', key: App.photoSlots(d).length - 1 };
        }, only);
      case 'addtext':
        return App.commit(() => {
          const role = 'x' + Date.now().toString(36);
          o.extraT.push({ role, text: 'Your text', x: 250, y: 700, w: 500, rot: 0, extra: true,
            style: { font: 'Great Vibes', size: 64, weight: 400, italic: false, color: '#2b2522', align: 'center', ls: 0, lh: 1.15 } });
          App.sel = { designId: d.id, kind: 'text', key: role };
        }, only);
      case 'unhide':
        return App.commit(() => {
          for (const v of [...Object.values(o.p), ...Object.values(o.t)]) delete v.hidden;
        }, only);
      case 'hide': return removeSelected();
      case 'front': case 'back': {
        const all = [...App.photoSlots(d), ...App.textSlots(d)].filter((x) => (sel.kind === 'photo') === (x.i != null));
        const zs = all.map((x) => x.z || 0);
        const z = b.dataset.a === 'front' ? Math.max(...zs) + 1 : Math.min(...zs) - 1;
        return App.commit(() => setOv(sel, { z }), only);
      }
    }
    if (b.dataset.tog && sel) {
      const st = s.style;
      return App.commit(() => setStyle(sel, b.dataset.tog === 'bold' ? { weight: st.weight >= 600 ? 400 : 700 } : { italic: !st.italic }), only);
    }
    if (b.dataset.align && sel) return App.commit(() => setStyle(sel, { align: b.dataset.align }), only);
  }

  let panelCheckpointed = false;
  function onPanelInput(e) {
    const t = e.target;
    const d = App.active();
    if (!d) return;
    const sel = App.sel && App.sel.designId === d.id ? App.sel : null;
    if (t.id === 'expDpi') { App.expDpi = +t.value; return updateExpInfo(); }
    if (t.id === 'expFmt') { App.expFmt = t.value; return; }
    if (!panelCheckpointed) { App.checkpoint(); panelCheckpointed = true; }
    if (t.dataset.f === 'name') {
      d.name = t.value;
      const n = $(`.card[data-id="${d.id}"] .cname`); if (n) n.textContent = d.name;
    } else if (t.dataset.f === 'size') {
      d.size = t.value; App.renderDesign(d.id);
    } else if (t.dataset.w) {
      const wr = (d.wrap = d.wrap || { on: false, cm: 2, mode: 'mirror', color: '#ffffff' });
      const k = t.dataset.w;
      if (k === 'on') wr.on = t.checked;
      else if (k === 'cm') { if (e.type === 'input') return; const v = parseFloat(t.value); if (!(v > 0)) return; wr.cm = Math.min(10, v); }
      else wr[k] = t.value;
      App.renderDesign(d.id);
    } else if (t.dataset.f === 'clip') {
      App.ovr(d).noClip = !t.checked; App.renderDesign(d.id);
    } else if (t.hasAttribute('data-text') && sel) {
      d.texts[sel.key] = t.value;
      const el = slotEl(sel); if (el) el.querySelector('.txt').textContent = t.value;
      syncOverlay();
    } else if (t.dataset.st && sel) {
      const v = ['size', 'ls', 'lh'].includes(t.dataset.st) ? parseFloat(t.value) || 0 : t.value;
      setStyle(sel, { [t.dataset.st]: v }); refreshEl(sel);
    } else if (t.dataset.box && sel) {
      setOv(sel, { boxBg: t.value });
      refreshEl(sel);
    } else if (t.dataset.g && sel) {
      const g = t.dataset.g;
      const v = g === 'frame' ? t.value : parseFloat(t.value) || 0;
      setOv(sel, { [g]: v });
      if (g === 'frame') App.renderDesign(d.id); else refreshEl(sel);
    } else if (t.dataset.pz && sel) {
      setOv(sel, { zoom: parseFloat(t.value) }); refreshEl(sel);
    }
    App.save();
  }
  function onPanelFocusOut() { panelCheckpointed = false; }

  function removeSelected() {
    const sel = App.sel;
    if (!sel) return;
    const d = App.design(sel.designId);
    App.commit(() => { setOv(sel, { hidden: true }); App.sel = null; }, { only: d.id });
  }

  // ======================= keyboard =======================
  function onKey(e) {
    if (App.photoModalKey && App.photoModalKey(e)) return;
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); return e.shiftKey ? App.redo() : App.undo(); }
    if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); return App.redo(); }
    if (typing) { if (e.key === 'Escape') e.target.blur(); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); return App.activeId && App.duplicate(App.activeId); }
    if (mod && e.key.toLowerCase() === 'p') { e.preventDefault(); return App.activeId && App.printDesigns([App.activeId]); }
    if (e.key === 'Escape') { App.panMode = false; return App.select(null); }
    if (!App.sel) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      const d = App.design(App.sel.designId), s = selSlot();
      if (App.sel.kind === 'photo' && s.photo) return App.commit(() => { d.photos[s.i] = null; }, { only: d.id });
      return removeSelected();
    }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[e.key] && !App.state.lock) {
      e.preventDefault();
      const [dx, dy] = arrows[e.key].map((v) => v * (e.shiftKey ? 10 : 1));
      const s = selSlot();
      if (!e.repeat) App.checkpoint();
      setOv(App.sel, { x: s.x + dx, y: s.y + dy });
      refreshEl(App.sel);
      App.save();
    }
  }

  function applyLock() {
    const btn = $('#toolbar [data-t="lock"]');
    btn.classList.toggle('on', App.state.lock);
    btn.textContent = App.state.lock ? '🔒 Locked' : '🔓 Lock';
    document.body.classList.toggle('locked', App.state.lock);
  }

  // ======================= init =======================
  App.initEditor = function () {
    const b = board();
    b.addEventListener('pointerdown', onPointerDown);
    b.addEventListener('dblclick', onDblClick);
    b.addEventListener('wheel', onWheel, { passive: false });
    b.addEventListener('click', onCardClick);
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('drop', onDrop);
    document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) $$('.drop-hover').forEach((x) => x.classList.remove('drop-hover')); });
    document.addEventListener('keydown', onKey);

    const panel = $('#panel');
    panel.addEventListener('click', onPanelClick);
    panel.addEventListener('input', onPanelInput);
    panel.addEventListener('change', (e) => {
      if (e.target.dataset.w === 'cm') onPanelInput(e);
      if (e.target.matches('select,input[type=checkbox]')) panelCheckpointed = false;
    });
    panel.addEventListener('focusout', onPanelFocusOut);
    panel.addEventListener('dragstart', (e) => {
      const th = e.target.closest('.thumb');
      if (!th) return;
      e.dataTransfer.setData('application/x-pc-photo', App.activeId + ':' + th.dataset.i);
      e.dataTransfer.effectAllowed = 'move';
    });
    panel.addEventListener('click', (e) => {
      const th = e.target.closest('.thumb');
      if (th && !e.target.closest('button')) App.select({ designId: App.activeId, kind: 'photo', key: +th.dataset.i });
    });

    $('#fileInput').addEventListener('change', (e) => {
      const tgt = pickTarget || { designId: App.activeId, slot: null };
      App.addFiles(e.target.files, App.design(tgt.designId), tgt.slot);
      pickTarget = null;
    });
    $('#projInput').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (f) App.importProject(f).catch((err) => alert('Could not load project: ' + err.message));
      e.target.value = '';
    });

    $('#toolbar').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-t]');
      if (!btn) return;
      const act = btn.dataset.t;
      if (act === 'new') App.addDesign(App.active() ? App.active().templateId : 'heart');
      if (act === 'dup' && App.activeId) App.duplicate(App.activeId);
      if (act === 'undo') App.undo();
      if (act === 'redo') App.redo();
      if (act === 'fit') App.fitAll();
      if (act === 'zin' || act === 'zout') {
        const r = board().getBoundingClientRect();
        zoomAt(App.state.board.z * (act === 'zin' ? 1.25 : 0.8), r.left + r.width / 2, r.top + r.height / 2);
        App.save();
      }
      if (act === 'lock') {
        App.state.lock = !App.state.lock;
        applyLock();
        App.updateOverlay();
        App.setStatus(App.state.lock ? 'Layout locked: elements can’t be moved, resized or rotated' : 'Layout unlocked');
        App.save();
      }
      if (act === 'printall') App.printDesigns(App.state.designs.map((d) => d.id));
      if (act === 'save') App.exportProject();
      if (act === 'open') $('#projInput').click();
    });
    applyLock();
    window.addEventListener('resize', () => applyWorld());
  };
})();
