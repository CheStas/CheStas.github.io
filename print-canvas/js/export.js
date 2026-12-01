/* Printing (browser print -> paper or "Save as PDF") and image export. */
(function () {
  const App = window.App;
  const CM = 96 / 2.54; // CSS px per cm

  App.printDesigns = async function (ids) {
    const designs = ids.map(App.design).filter(Boolean);
    if (!designs.length) return;
    App.setStatus('Preparing print…');
    const root = document.getElementById('print-root');
    root.innerHTML = '';
    let css = '';
    designs.forEach((d, k) => {
      const s = App.printSize(d); // includes wrap border on each side
      const name = 'pc' + k;
      // first @page (unnamed) also gets the first size, as a fallback for browsers without named pages
      if (k === 0) css += `@page { size: ${s.w}cm ${s.h}cm; margin: 0; }\n`;
      css += `@page ${name} { size: ${s.w}cm ${s.h}cm; margin: 0; }\n`;
      const page = document.createElement('div');
      page.className = 'print-page';
      page.style.page = name;
      page.style.width = s.w + 'cm';
      page.style.height = s.h + 'cm';
      const comp = App.renderComposite(d, { interactive: false });
      comp.style.transform = `scale(${(s.w * CM) / App.totalPx(d).W})`;
      comp.style.transformOrigin = '0 0';
      page.appendChild(comp);
      root.appendChild(page);
    });
    let st = document.getElementById('print-page-style');
    if (!st) { st = document.createElement('style'); st.id = 'print-page-style'; document.head.appendChild(st); }
    st.textContent = css;
    await App.waitImages(root);
    App.setStatus('');
    window.print();
  };
  window.addEventListener('afterprint', () => {
    const root = document.getElementById('print-root');
    if (root) root.innerHTML = '';
  });

  App.exportImage = async function (d, dpi = App.expDpi, fmt = App.expFmt) {
    if (!window.modernScreenshot) return alert('Image export library failed to load (vendor/modern-screenshot.js).');
    const s = App.printSize(d);
    const { W, H } = App.totalPx(d);
    const pxW = Math.round((s.w / 2.54) * dpi);
    App.setStatus(`Rendering ${pxW}px wide image…`);
    const host = document.getElementById('export-host');
    host.innerHTML = '';
    const comp = App.renderComposite(d, { interactive: false });
    host.appendChild(comp);
    try {
      await App.waitImages(host);
      const opts = { scale: pxW / W, width: W, height: H, backgroundColor: '#ffffff', type: 'image/' + fmt, quality: 0.95 };
      const blob = await modernScreenshot.domToBlob(comp, opts);
      const safe = d.name.replace(/[^\p{L}\p{N}_-]+/gu, '_');
      const wrap = s.cm ? `_incl-${s.cm}cm-wrap` : '';
      App.download(blob, `${safe}_${s.w}x${s.h}cm${wrap}_${dpi}dpi.${fmt === 'jpeg' ? 'jpg' : 'png'}`);
      App.setStatus('Image saved');
    } catch (e) {
      console.error(e);
      alert('Image export failed: ' + (e && e.message ? e.message : e) + '\nTry a lower dpi.');
      App.setStatus('Image export failed');
    } finally {
      host.innerHTML = '';
    }
  };
})();
