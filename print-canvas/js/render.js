/* Renders a design into a DOM "sheet" (1000px wide internal space).
 * Used for the editor board, printing and PNG export. */
(function () {
  const App = window.App;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fontStack = (f) => `"${f}", ${/Script|Vibes|Caveat|Lobster/.test(f) ? 'cursive' : /Montserrat|Arial|Verdana/.test(f) ? 'sans-serif' : 'serif'}`;

  App.slotGeom = function (d, s) {
    const sy = App.sy(d);
    const h = s.box ? s.box.h : s.h;
    return { x: s.x, y: s.y * sy, w: s.w, h: h != null ? h * sy : null, rot: s.rot || 0 };
  };

  App.applyPhotoStyle = function (el, d, s) {
    const g = App.slotGeom(d, s);
    Object.assign(el.style, {
      left: g.x + 'px', top: g.y + 'px', width: g.w + 'px', height: g.h + 'px',
      transform: `rotate(${g.rot}deg)`, zIndex: s.z != null ? s.z : '',
    });
    const img = el.querySelector('img');
    if (img) {
      const px = s.px != null ? s.px : 50, py = s.py != null ? s.py : 50, zoom = s.zoom || 1;
      img.style.objectPosition = `${px}% ${py}%`;
      img.style.transformOrigin = `${px}% ${py}%`;
      img.style.transform = `scale(${zoom})`;
    }
  };

  App.applyTextStyle = function (el, d, s) {
    const g = App.slotGeom(d, s);
    const st = s.style;
    Object.assign(el.style, {
      left: g.x + 'px', top: g.y + 'px', width: g.w + 'px',
      height: s.box ? g.h + 'px' : '',
      transform: `rotate(${g.rot}deg)`, zIndex: s.z != null ? s.z : '',
      background: s.box ? s.box.bg : '',
      padding: s.box ? s.box.pad + 'px' : '',
    });
    const t = el.querySelector('.txt');
    Object.assign(t.style, {
      fontFamily: fontStack(st.font), fontSize: st.size + 'px', fontWeight: st.weight,
      fontStyle: st.italic ? 'italic' : 'normal', color: st.color, textAlign: st.align,
      letterSpacing: (st.ls || 0) + 'px', lineHeight: st.lh || 1.2,
    });
  };

  App.renderSheet = function (d, opts = {}) {
    const T = TEMPLATES[d.templateId];
    const H = App.sheetH(d);
    const sheet = document.createElement('div');
    sheet.className = 'sheet' + (opts.interactive ? ' interactive' : ' output');
    sheet.dataset.id = d.id;
    sheet.style.width = '1000px';
    sheet.style.height = H + 'px';
    sheet.style.background = T.background;

    const svg = (cls, inner) =>
      `<svg class="deco ${cls}" viewBox="0 0 1000 1500" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

    // photo layer (optionally clipped, e.g. heart)
    const layer = document.createElement('div');
    layer.className = 'photo-layer';
    if (T.clip) {
      const { box, poly } = T.clip, sy = H / 1500;
      layer.style.clipPath = 'polygon(' + poly.map(([u, v]) =>
        `${(box.x + u * box.w).toFixed(1)}px ${((box.y + v * box.h) * sy).toFixed(1)}px`).join(',') + ')';
      if (d.ov[d.templateId] && d.ov[d.templateId].noClip) layer.style.clipPath = '';
    }

    for (const s of App.photoSlots(d)) {
      if (s.hidden) continue;
      const el = document.createElement('div');
      const url = s.photo && App.photoURLs[s.photo];
      el.className = 'slot photo f-' + (s.frame || 'none') + (url ? '' : ' is-empty');
      el.dataset.kind = 'photo';
      el.dataset.key = s.i;
      el.innerHTML = `<div class="imgbox">${url ? `<img src="${url}" draggable="false" alt="">` : `<div class="empty"><span>+</span><small>${s.i + 1}</small></div>`}</div>`;
      App.applyPhotoStyle(el, d, s);
      layer.appendChild(el);
    }

    const texts = document.createElement('div');
    texts.className = 'text-layer';
    for (const s of App.textSlots(d)) {
      if (s.hidden) continue;
      const el = document.createElement('div');
      el.className = 'slot text' + (s.box ? ' boxed' : '');
      el.dataset.kind = 'text';
      el.dataset.key = s.role;
      el.innerHTML = `<div class="txt">${esc(s.text)}</div>`;
      App.applyTextStyle(el, d, s);
      texts.appendChild(el);
    }

    sheet.insertAdjacentHTML('beforeend', svg('back', T.back()));
    sheet.appendChild(layer);
    sheet.insertAdjacentHTML('beforeend', svg('front', T.front()));
    sheet.appendChild(texts);
    if (opts.interactive) {
      const ui = document.createElement('div');
      ui.className = 'ui-layer';
      sheet.appendChild(ui);
    }
    return sheet;
  };

  /* Wrap border pieces around the front face (8 pieces: 4 edges + 4 corners).
   * mode 'mirror'     – edges of the design mirrored outward (standard print-shop "mirror wrap")
   * mode 'background' – only the paper background mirrored (photos/texts stay on the front)
   * mode 'color'      – plain color (set on the composite background) */
  App.buildWrapPieces = function (d) {
    const frag = document.createDocumentFragment();
    const w = App.wrap(d);
    if (!w || w.mode === 'color') return frag;
    const b = w.px, H = App.sheetH(d);
    for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) {
      if (!dx && !dy) continue;
      const piece = document.createElement('div');
      piece.className = 'wrap-piece';
      Object.assign(piece.style, {
        left: (dx < 0 ? 0 : dx === 0 ? b : b + 1000) + 'px',
        top: (dy < 0 ? 0 : dy === 0 ? b : b + H) + 'px',
        width: (dx ? b : 1000) + 'px',
        height: (dy ? b : H) + 'px',
      });
      const clone = App.renderSheet(d, { interactive: false });
      if (w.mode === 'background') clone.classList.add('bg-only');
      const tx = dx < 0 ? b : dx > 0 ? 1000 : 0, ty = dy < 0 ? b : dy > 0 ? H : 0;
      clone.style.position = 'absolute';
      clone.style.left = '0';
      clone.style.top = '0';
      clone.style.transformOrigin = '0 0';
      clone.style.transform = `translate(${tx}px, ${ty}px) scale(${dx ? -1 : 1}, ${dy ? -1 : 1})`;
      piece.appendChild(clone);
      frag.appendChild(piece);
    }
    return frag;
  };

  /* Everything that gets printed: the design sheet, plus the wrap border if enabled.
   * Internal size: (1000 + 2b) × (sheetH + 2b) px. */
  App.renderComposite = function (d, opts = {}) {
    const { W, H, b } = App.totalPx(d);
    const root = document.createElement('div');
    root.className = 'composite';
    root.dataset.id = d.id;
    root.style.width = W + 'px';
    root.style.height = H + 'px';
    const w = App.wrap(d);
    if (w) root.style.background = w.mode === 'color' ? w.color : TEMPLATES[d.templateId].background;
    root.appendChild(App.buildWrapPieces(d));
    const sheet = App.renderSheet(d, opts);
    sheet.style.position = 'absolute';
    sheet.style.left = b + 'px';
    sheet.style.top = b + 'px';
    root.appendChild(sheet);
    if (opts.interactive && w) {
      const g = document.createElement('div');
      g.className = 'wrap-guide';
      Object.assign(g.style, { left: b + 'px', top: b + 'px', width: '1000px', height: App.sheetH(d) + 'px' });
      g.innerHTML = `<span>${w.cm} cm wrap border · folds onto the sides of the frame</span>`;
      root.appendChild(g);
    }
    return root;
  };

  App.waitImages = async function (root) {
    await document.fonts.ready;
    await Promise.all([...root.querySelectorAll('img')].map((img) =>
      img.complete && img.naturalWidth ? null : img.decode().catch(() => null)));
  };
})();
