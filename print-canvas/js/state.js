/* State, template-switch mapping, persistence (IndexedDB + JSON file), undo. */
(function () {
  const App = (window.App = window.App || {});

  App.state = {
    designs: [],
    board: { x: 40, y: 30, z: 1 },
    lock: false,
  };
  App.photoBlobs = {}; // photoId -> Blob
  App.photoURLs = {}; // photoId -> objectURL
  App.sel = null; // { designId, kind: 'photo'|'text', key }
  App.activeId = null; // active design id

  App.uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

  App.size = (d) => SIZE_PRESETS.find((s) => s.id === d.size) || SIZE_PRESETS[2];
  // sheet internal pixel size: width always 1000
  App.sheetH = (d) => { const s = App.size(d); return Math.round((1000 * s.h) / s.w); };
  App.sy = (d) => App.sheetH(d) / 1500;

  /* Optional wrap border ("gallery wrap"): extra cm on each side that folds over the
   * stretcher frame. Front face stays exactly the chosen size; print = size + 2 × border. */
  App.wrap = (d) => {
    const w = d.wrap;
    if (!w || !w.on || !(w.cm > 0)) return null;
    return { cm: w.cm, mode: w.mode || 'mirror', color: w.color || '#ffffff', px: (w.cm / App.size(d).w) * 1000 };
  };
  // internal px size of everything that gets printed (sheet + wrap border)
  App.totalPx = (d) => {
    const b = App.wrap(d) ? App.wrap(d).px : 0;
    return { W: 1000 + 2 * b, H: App.sheetH(d) + 2 * b, b };
  };
  App.printSize = (d) => {
    const s = App.size(d), cm = App.wrap(d) ? App.wrap(d).cm : 0;
    return { w: s.w + 2 * cm, h: s.h + 2 * cm, cm };
  };

  App.newDesign = function (templateId = 'heart') {
    const n = App.state.designs.length;
    const last = App.state.designs[n - 1];
    return {
      id: App.uid('d'),
      name: 'Design ' + (n + 1),
      templateId,
      size: '40x60',
      bx: last ? last.bx + last.bw + 60 : 0,
      by: last ? last.by : 0,
      bw: 420,
      wrap: { on: false, cm: 2, mode: 'mirror', color: '#ffffff' },
      photos: [],
      texts: {},
      ov: {},
    };
  };

  App.design = (id) => App.state.designs.find((d) => d.id === id);
  App.active = () => App.design(App.activeId);

  // per-template overrides of a design
  App.ovr = function (d, tid = d.templateId) {
    if (!d.ov[tid]) d.ov[tid] = { p: {}, t: {}, extraP: [], extraT: [] };
    return d.ov[tid];
  };

  /* Effective photo slots for the current template:
   * template slots + user-added ones, merged with per-template overrides.
   * Slot i shows design.photos[i]; the photo list itself is never truncated. */
  App.photoSlots = function (d) {
    const T = TEMPLATES[d.templateId];
    const o = App.ovr(d);
    return [...T.photos, ...o.extraP].map((s, i) => ({ ...s, ...(o.p[i] || {}), i, photo: d.photos[i] || null }));
  };

  /* Effective text slots: text content is shared across templates by role;
   * geometry + style are per template. */
  App.textSlots = function (d) {
    const T = TEMPLATES[d.templateId];
    const o = App.ovr(d);
    return [...T.texts, ...o.extraT].map((s) => {
      const ov = o.t[s.role] || {};
      const { style: ovStyle, ...geo } = ov;
      return {
        ...s,
        ...geo,
        box: s.box ? { ...s.box, ...(geo.h != null ? { h: geo.h } : {}), ...(geo.boxBg ? { bg: geo.boxBg } : {}) } : null,
        style: { ...s.style, ...(ovStyle || {}) },
        text: d.texts[s.role] != null ? d.texts[s.role] : s.text,
      };
    });
  };

  // ---------- history ----------
  const undo = [], redo = [];
  const snap = () => JSON.stringify({ designs: App.state.designs, activeId: App.activeId });
  App.checkpoint = function () {
    undo.push(snap());
    if (undo.length > 80) undo.shift();
    redo.length = 0;
  };
  function restore(s) {
    const o = JSON.parse(s);
    App.state.designs = o.designs;
    App.activeId = o.activeId;
    App.sel = null;
    App.renderAll();
    App.save();
  }
  App.undo = () => { if (undo.length) { redo.push(snap()); restore(undo.pop()); } };
  App.redo = () => { if (redo.length) { undo.push(snap()); restore(redo.pop()); } };

  /* Apply a change: checkpoint, mutate, re-render, save. */
  App.commit = function (fn, opts = {}) {
    if (!opts.noCheckpoint) App.checkpoint();
    fn();
    if (opts.only) App.renderDesign(opts.only); else App.renderAll();
    App.save();
  };

  // ---------- IndexedDB ----------
  let dbp = null;
  function db() {
    if (!dbp) {
      dbp = new Promise((res, rej) => {
        const r = indexedDB.open('print-canvas', 1);
        r.onupgradeneeded = () => {
          r.result.createObjectStore('kv');
          r.result.createObjectStore('photos');
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    }
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const out = fn(t.objectStore(store));
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
      t.onerror = () => rej(t.error);
    });
  }

  let saveTimer = null;
  App.save = function () {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        await tx('kv', 'readwrite', (s) => s.put(JSON.parse(JSON.stringify({ designs: App.state.designs, board: App.state.board, lock: App.state.lock, activeId: App.activeId })), 'main'));
        App.setStatus('Saved');
        if (App.refreshWrap && App.activeId) App.refreshWrap(App.activeId);
      } catch (e) {
        console.error(e);
        App.setStatus('Autosave failed: ' + e.message);
      }
    }, 400);
  };

  App.addPhotoBlob = async function (blob) {
    const id = App.uid('p');
    App.photoBlobs[id] = blob;
    App.photoURLs[id] = URL.createObjectURL(blob);
    try { await tx('photos', 'readwrite', (s) => s.put(blob, id)); } catch (e) { console.error(e); App.setStatus('Could not store photo: ' + e.message); }
    return id;
  };

  App.load = async function () {
    try {
      const st = await tx('kv', 'readonly', (s) => s.get('main'));
      if (st && st.designs && st.designs.length) {
        App.state.designs = st.designs;
        App.state.board = st.board || App.state.board;
        App.state.lock = !!st.lock;
        App.activeId = st.activeId || st.designs[0].id;
        const used = new Set(st.designs.flatMap((d) => d.photos.filter(Boolean)));
        const keys = await tx('photos', 'readonly', (s) => s.getAllKeys());
        for (const k of keys) {
          if (!used.has(k)) { await tx('photos', 'readwrite', (s) => s.delete(k)); continue; }
          const b = await tx('photos', 'readonly', (s) => s.get(k));
          if (b) { App.photoBlobs[k] = b; App.photoURLs[k] = URL.createObjectURL(b); }
        }
        return true;
      }
    } catch (e) {
      console.error(e);
      App.setStatus('Could not load saved work: ' + e.message);
    }
    return false;
  };

  // ---------- project file ----------
  const blobToDataURL = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });

  App.exportProject = async function () {
    App.setStatus('Preparing project file…');
    const used = new Set(App.state.designs.flatMap((d) => d.photos.filter(Boolean)));
    const photos = {};
    for (const id of used) if (App.photoBlobs[id]) photos[id] = await blobToDataURL(App.photoBlobs[id]);
    const data = { app: 'print-canvas', version: 1, designs: App.state.designs, board: App.state.board, activeId: App.activeId, photos };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    App.download(blob, 'print-canvas-project.json');
    App.setStatus('Project saved');
  };

  App.importProject = async function (file) {
    App.setStatus('Loading project…');
    const data = JSON.parse(await file.text());
    if (data.app !== 'print-canvas') throw new Error('Not a print-canvas project file');
    App.checkpoint();
    for (const [id, url] of Object.entries(data.photos || {})) {
      const blob = await (await fetch(url)).blob();
      App.photoBlobs[id] = blob;
      if (App.photoURLs[id]) URL.revokeObjectURL(App.photoURLs[id]);
      App.photoURLs[id] = URL.createObjectURL(blob);
      await tx('photos', 'readwrite', (s) => s.put(blob, id));
    }
    App.state.designs = data.designs;
    App.state.board = data.board || App.state.board;
    App.activeId = data.activeId || (data.designs[0] && data.designs[0].id);
    App.sel = null;
    App.renderAll();
    App.save();
    App.setStatus('Project loaded');
  };

  App.download = function (blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  };

  App.setStatus = function (msg) {
    const el = document.getElementById('status');
    if (el) { el.textContent = msg; el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 600); }
  };
})();
