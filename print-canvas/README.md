# Print Canvas

A static, single-page photo-collage editor for designing **canvas prints** (photos and text on a stretched canvas). You pick a template, add photos and text, arrange everything, and then print to PDF or save a high-resolution PNG/JPEG to send to a print shop.

There is no build step, no server and no dependencies to install. Open `index.html` in a browser and it works, even offline and from `file://`.

![templates reference](3templates-in-one.png)

---

## For humans

### Start
- Double-click `index.html`, or run `xdg-open index.html`. Chrome/Chromium works best; this is where it was tested.
- Your work **saves automatically** in the browser (IndexedDB). Reopen the page and everything is still there.
- To back it up or move it to another computer, use **💾 Save project**. This downloads one `.json` file with all photos inside. Load it again with **📂 Open**.

### Templates
| # | Template | Photo frames | Texts |
|---|----------|--------------|-------|
| 1 | Heart collage | 26 (filled from the middle out, 1 big "hero" frame) | title, quote, 5 timeline points |
| 2 | Our Story (magazine) | 7 | kicker, title, subtitle, 2 text blocks, footer |
| 3 | Polaroids | 9 | title (in circle), quote |

**Switching templates keeps your content:**
- **Photos** are one ordered list per design. A template with N frames shows photos 1…N, and the rest are kept. For example, 26 photos on Heart → Story shows 1–7 → back to Heart shows all 26 again.
- **Text content** is shared by role. `title` and `quote` exist in all three templates; the other texts belong to their own template.
- **Layout and style changes** (position, size, rotation, font, size, bold…) are remembered **per template**. Each template keeps its own look.

### Editing
| Action | How |
|---|---|
| Select | click a photo or text |
| Move | drag it (arrow keys nudge, Shift = ×10) |
| Resize | drag the ◢ square handle (Shift = keep proportions) |
| Rotate | drag the ● round handle (Shift = 15° steps, snaps to 0/90°) |
| Move/zoom photo inside its frame | double-click the photo (orange dashed border), then drag; mouse wheel zooms; or use the Zoom slider |
| Edit text | double-click it, or use the text box in the side panel |
| Font / size / bold / italic / color / alignment / spacing | side panel when a text is selected |
| Remove element | Del key or "✕ Remove". Hidden elements come back with "Show N hidden" |
| Add photo frame / text box | "＋ Frame" / "＋ Text box" |
| Layer order | "⬆ To front" / "⬇ To back" |
| Undo / redo | Ctrl+Z / Ctrl+Shift+Z (or Ctrl+Y) |
| Reset a template's layout | "↺ Reset layout" (keeps photos and texts) |
| 🔒 Lock | freezes the layout: elements can't be moved, resized or rotated (handles disappear). Text and photos can still be changed. Use it once the layout is final. |

### Photos
- **⬆ Upload photos** (multi-select), or drop image files onto the board. Dropping onto a specific frame puts the photo there.
- The tray in the side panel lets you drag a thumbnail onto a frame (or onto another thumbnail) to swap them.
- **⛶ Large view & reorder** opens a big popup:
  - Drag photos to rearrange them. "Move (insert)" or "Swap" mode is in the header.
  - Click a photo for a full-screen preview (← → to browse, Esc to close).
  - Replace or remove single photos; empty frames can be clicked to upload.
  - Faded photos are kept but not shown in the current template.
- **🗑 Remove all** clears every photo of the design (undo works).
- Photos are kept at **original resolution** (needed for print quality).

### Several designs side by side
- The board shows every design as a card. Drag the background to pan, Ctrl+wheel to zoom, "⤢ Fit all" to see everything.
- Drag a card's header to move it, and its ◢ corner to make it bigger/smaller **on screen** (this doesn't change the print size).
- **⧉ Duplicate** copies a design, so you can try variations next to each other.

### Canvas size and wrap border
- **Canvas size** sets the front of the canvas: 20×30, 30×45, 40×60, 50×75, 60×90, 30×40, 40×50, 50×70, 55×85, 60×80 cm. Non-2:3 sizes stretch the layout vertically, so check texts near the edges.
- **Add wrap border**: canvas is stretched over a wooden frame, and the extra border folds onto the sides. With a 2 cm border, a 40×60 design prints as **44×64 cm** and the front stays exactly 40×60. Fill options:
  - *Mirror design edges* (print-shop standard): the outer 2 cm of the design is mirrored outward, so the sides look continuous.
  - *Mirror background only*: just the paper background on the sides, with no photo bits.
  - *Solid color*.
- On the board the border is darkened, and a dashed line marks the front edge.

### Output
- **🖨 Print / PDF** (one design) or **🖨 Print all** (one page per design; pages can have different sizes). In the browser print dialog:
  - Destination: **Save as PDF** (or your printer)
  - Margins: **None**
  - **Background graphics: on**
  - Headers and footers: **off**
  - Leave the paper size alone; the page already has the exact canvas size (in Chrome).
- **🖼 Save image**: PNG or JPEG at 100/150/200/300 dpi, including the wrap border if it's enabled. For example, 40×60 cm at 150 dpi = 2362×3543 px. Most canvas printers are happy with 150 dpi; very large sizes at 300 dpi can exceed browser limits (the panel warns you).

### Troubleshooting
- *Page looks empty or old after an update*: hard refresh (Ctrl+Shift+R). Saved designs that reference a deleted template id will break, so keep template ids stable.
- *Start from scratch*: DevTools → Application → IndexedDB → delete `print-canvas`, then reload.
- *PDF page size is wrong*: use Chrome/Chromium. Firefox may ignore per-page sizes.

---

## For developers and AI agents

### Ground rules
- **No build, no modules, no npm at runtime.** Plain `<script>` tags that share one global, `window.App`. It must keep working when opened from `file://`, which is why there are no ES modules and no fetches of local files.
- Fonts are **embedded as base64** in `js/fonts.js`. This lets PNG export (which serializes the DOM into an SVG) include them even from `file://`. Don't switch to `<link>` Google Fonts.
- `vendor/modern-screenshot.js` (v4.7, UMD global `modernScreenshot`) does the DOM → PNG/JPEG export.
- Saved user data lives in IndexedDB and project files, so **don't rename template ids, text roles or state fields**. Add new fields with defaults instead; old saves lack them, e.g. `d.wrap` may be undefined.

### Files
```
index.html          layout shell + boot script (creates 3 starter designs on first run)
style.css           UI, sheet rendering, wrap border, modal, @media print
js/fonts.js         generated: embedded @font-face rules (see tools/genfonts.py)
js/templates.js     TEMPLATES (3 templates), SIZE_PRESETS, FONTS. Data only.
js/state.js         App.state, the template-switch mapping (photoSlots/textSlots), wrap math,
                    undo/redo (JSON snapshots), IndexedDB autosave, project file import/export
js/render.js        renderSheet(design) → DOM "sheet"; renderComposite = sheet + wrap border
js/editor.js        board/cards, selection overlay, drag/resize/rotate/pan, side panel, uploads, keyboard
js/photos.js        large photo manager modal + lightbox
js/export.js        printDesigns (named @page per design) and exportImage
tools/genfonts.py   regenerates js/fonts.js from Google Fonts
```

### Coordinate system
- Each design renders as a **sheet 1000 px wide**, `sheetH = 1000 × h/w` px tall.
- Templates are authored in a **virtual 1000 × 1500** space. For other aspect ratios `y` and `h` are multiplied by `App.sy(d) = sheetH/1500` (x/w unchanged).
- Font sizes are in sheet px (relative to the 1000-px width), so they scale with the canvas.
- The wrap border adds `b = cm / widthCm × 1000` px on each side (`App.totalPx`).
- Screen display = CSS `transform: scale(bw/1000)` (bw = card width on the board) × board zoom. Print = scale to the physical cm size. Export = modern-screenshot `scale` = target px / composite px.

### Data model (`App.state.designs[]`)
```js
{
  id, name, templateId: 'heart'|'story'|'polaroids', size: '40x60',
  bx, by, bw,                       // board position + on-screen width of the front face
  wrap: { on, cm, mode: 'mirror'|'background'|'color', color },
  photos: [photoId|null, ...],      // ONE list for all templates; slot i shows photos[i]; never truncated
  texts: { [role]: string },        // text content shared across templates by role
  ov: { [templateId]: {             // per-template overrides
        p: { [slotIndex]: {x,y,w,h,rot,z,hidden,px,py,zoom,frame} },
        t: { [role]: {x,y,w,h,rot,z,hidden,boxBg, style:{font,size,weight,italic,color,align,ls,lh}} },
        extraP: [slot...], extraT: [textSlot...],   // user-added frames/text boxes
        noClip }                                    // heart: disable heart clipping
}
```
Photo blobs are stored separately (IndexedDB store `photos`, key = photoId) and are referenced by id. Duplicated designs therefore share blobs. Unreferenced blobs are cleaned up on load.

Every mutation should go through `App.commit(fn, {only: designId})`, which does checkpoint → mutate → re-render → autosave. During drags, state is mutated live and `App.checkpoint()` is called once at drag start.

### Adding or changing a template
1. In `js/templates.js`, add an object `{ id, name, background (CSS), clip?, photos: [...], texts: [...], back(), front() }` to `TEMPLATES` and its id to `TEMPLATE_ORDER`.
   - `photos[]`: `{x, y, w, h, rot, frame: 'none'|'thin'|'polaroid', z?}` in 1000×1500 units. **Order matters**: slot 0 gets the first photo, so put the most important frames first.
   - `texts[]`: `{role, text, x, y, w, rot, style:{font,size,weight,italic,color,align,ls,lh}, box?:{bg,h,pad}}`. Reuse the roles `title` and `quote` so text carries over between templates.
   - `back()`/`front()` return SVG markup (viewBox 0 0 1000 1500) drawn behind/above the photos. `doodleHeart(x,y,scale,rot)` is a helper.
2. Add a small icon style `.tpl-<id>` in `style.css` (optional).
3. Size presets: add `{id:'WxH', w, h}` to `SIZE_PRESETS`.
4. Fonts: edit `fams` in `tools/genfonts.py`, run `python3 tools/genfonts.py js/fonts.js`, and add the family name to `FONTS`.

### Testing
There is no test suite. Verify in a real browser. Headless Chromium + `puppeteer-core` works well:
- load `file:///…/index.html`
- `uploadFile` on `#fileInput`
- click template buttons and drag with `page.mouse`
- stub `window.print = () => {}`, call `App.printDesigns(ids)` and then `page.pdf({preferCSSPageSize: true, printBackground: true})`; check page sizes with `pdfinfo`
- for image export, enable downloads via CDP `Browser.setDownloadBehavior`

Things worth re-checking after changes:
- template switch keeps all photos and per-template layouts
- undo/redo
- PDF page sizes (front size + 2 × wrap)
- PNG pixel size
- reload restores state
