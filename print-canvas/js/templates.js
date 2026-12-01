/* Template definitions.
 * All coordinates are in a virtual 1000 x 1500 space (2:3 portrait).
 * For other aspect ratios, y and h are scaled by (sheetHeight / 1500).
 * Photo slots map to design.photos by index; text slots map to design.texts by `role`
 * (same role in two templates = same text content when switching).
 */
(function () {
  const INK = '#2b2522';

  // ---------- helpers ----------
  function doodleHeart(x, y, s = 1, rot = 0, sw = 2.6) {
    return `<path transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" d="M0,-6 C-4,-17 -21,-14 -17,0 C-14,9 -4,15 0,23 C3,14 14,8 17,-1 C20,-14 4,-17 0,-6 Z" fill="none" stroke="${INK}" stroke-width="${sw / s}" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  function tick(x, y) {
    return `<line x1="${x}" y1="${y - 9}" x2="${x}" y2="${y + 9}" stroke="${INK}" stroke-width="2.2"/>`;
  }

  // Parametric heart -> polygon in [0..1]x[0..1]
  const HEART_POLY = (function () {
    const pts = [];
    for (let k = 0; k < 120; k++) {
      const t = (k / 120) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      pts.push([(x + 16) / 32, (12 - y) / 29.5]);
    }
    return pts;
  })();
  function inPoly(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function rng(seed) {
    return function () {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }

  // ---------- Template 1: heart collage ----------
  const HB = { x: 34, y: 318, w: 926, h: 810 }; // heart bounding box
  const heartSlots = (function () {
    const r = rng(7);
    const grid = [];
    const rowH = 170, colW = 225, stepY = 122, stepX = 178;
    let row = 0;
    for (let y = HB.y - 40; y < HB.y + HB.h - 40; y += stepY, row++) {
      const off = row % 2 ? stepX / 2 : 0;
      for (let x = HB.x - 130 + off; x < HB.x + HB.w; x += stepX) {
        const w = colW + r() * 25, h = rowH + r() * 20;
        const cx = (x + w / 2 - HB.x) / HB.w, cy = (y + h / 2 - HB.y) / HB.h;
        const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]
          .filter(([a, b]) => inPoly((a - HB.x) / HB.w, (b - HB.y) / HB.h, HEART_POLY)).length;
        if (inPoly(cx, cy, HEART_POLY) || corners >= 2 || (corners === 1 && inPoly(cx, cy - 0.04, HEART_POLY))) {
          grid.push({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), rot: Math.round((r() - 0.5) * 14), frame: 'thin',
            d: Math.hypot(cx - 0.5, (cy - 0.45) * 0.9) });
        }
      }
    }
    // inner photos first, so a design with fewer photos fills the middle of the heart
    grid.sort((a, b) => a.d - b.d).forEach((s) => delete s.d);
    // bigger "hero" photos come first and are drawn on top (z)
    return [
      { x: 330, y: 700, w: 330, h: 240, rot: 3, frame: 'thin', z: 2 },
      ...grid,
    ];
  })();

  const tlX = [125, 316, 507, 703, 882];
  const heart = {
    id: 'heart',
    name: '1 · Heart collage',
    background: 'radial-gradient(ellipse at 50% 40%, #fbf6ee 0%, #f3eadc 70%, #ede2d1 100%)',
    clip: { box: HB, poly: HEART_POLY },
    photos: heartSlots,
    texts: [
      { role: 'title', text: '10 Years Together', x: 60, y: 95, w: 880, rot: -5,
        style: { font: 'Great Vibes', size: 118, weight: 400, italic: false, color: INK, align: 'center', ls: 0, lh: 1.1 } },
      { role: 'quote', text: 'And still, our best story\nis yet to come...', x: 90, y: 1150, w: 820, rot: -3,
        style: { font: 'Great Vibes', size: 74, weight: 400, italic: false, color: INK, align: 'center', ls: 0, lh: 1.05 } },
      ...[['2015', 'We met'], ['2016', 'Our first trip'], ['2018', 'Big changes'], ['2021', 'New home'], ['2025', '10 years!']]
        .map(([yr, l], i) => ({
          role: 'tl' + (i + 1), text: yr + '\n' + l, x: tlX[i] - 95, y: 1378, w: 190, rot: 0,
          style: { font: 'Montserrat', size: 25, weight: 500, italic: false, color: INK, align: 'center', ls: 0, lh: 1.35 },
        })),
    ],
    back: () => '',
    front: () => [
      // swash under title + heart
      `<path d="M300,265 C420,250 600,236 800,215" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
      doodleHeart(842, 205, 2.1, 12, 3.2),
      doodleHeart(85, 352, 1.1, -10),
      doodleHeart(70, 840, 0.9, 8),
      doodleHeart(150, 960, 1.2, -6),
      doodleHeart(842, 975, 1.3, 10),
      doodleHeart(905, 880, 0.9, -12),
      `<path d="M120,1015 l14,10 M245,1040 l10,-8 M905,1060 l-12,8" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`,
      // timeline
      `<line x1="${tlX[0]}" y1="1350" x2="${tlX[4]}" y2="1350" stroke="${INK}" stroke-width="2.2"/>`,
      ...tlX.filter((_, i) => i !== 2).map((x) => tick(x, 1350)),
      doodleHeart(tlX[2], 1345, 1.0, 0, 2.6),
    ].join(''),
  };

  // ---------- Template 2: magazine "Our Story" ----------
  const box = (h) => ({ bg: '#ecdcc6', h, pad: 26 });
  const story = {
    id: 'story',
    name: '2 · Our Story (magazine)',
    background: 'radial-gradient(ellipse at 50% 35%, #fbf7f0 0%, #f2eadf 75%, #ebe1d3 100%)',
    photos: [
      { x: 305, y: 370, w: 355, h: 300, rot: 0, frame: 'none' },
      { x: 675, y: 370, w: 285, h: 300, rot: 0, frame: 'none' },
      { x: 40, y: 688, w: 325, h: 300, rot: 0, frame: 'none' },
      { x: 630, y: 688, w: 330, h: 372, rot: 0, frame: 'none' },
      { x: 40, y: 1005, w: 325, h: 352, rot: 0, frame: 'none' },
      { x: 380, y: 1126, w: 235, h: 231, rot: 0, frame: 'none' },
      { x: 630, y: 1077, w: 330, h: 280, rot: 0, frame: 'none' },
    ],
    texts: [
      { role: 'kicker', text: 'SPECIAL ANNIVERSARY EDITION', x: 200, y: 58, w: 600, rot: 0,
        style: { font: 'Montserrat', size: 21, weight: 500, italic: false, color: INK, align: 'center', ls: 6, lh: 1.2 } },
      { role: 'title', text: 'OUR STORY', x: 30, y: 92, w: 940, rot: 0,
        style: { font: 'Playfair Display', size: 152, weight: 500, italic: false, color: '#1f1a17', align: 'center', ls: -2, lh: 1.05 } },
      { role: 'quote', text: '10 years. A lifetime of memories. ♡', x: 60, y: 268, w: 880, rot: 0,
        style: { font: 'Playfair Display', size: 44, weight: 400, italic: true, color: INK, align: 'center', ls: 0, lh: 1.2 } },
      { role: 'block1', text: 'Together\nis our\nfavorite\nplace ♡', x: 40, y: 370, w: 250, rot: 0, box: box(300),
        style: { font: 'Lora', size: 38, weight: 400, italic: false, color: INK, align: 'left', ls: 0, lh: 1.2 } },
      { role: 'block2', text: 'Explore\nLaugh\nDream\nGrow\nTogether\n♡', x: 380, y: 688, w: 235, rot: 0, box: box(422),
        style: { font: 'Lora', size: 36, weight: 400, italic: false, color: INK, align: 'center', ls: 0, lh: 1.45 } },
      { role: 'footer', text: '10 YEARS • AND FOREVER', x: 100, y: 1418, w: 800, rot: 0,
        style: { font: 'Montserrat', size: 31, weight: 500, italic: false, color: INK, align: 'center', ls: 9, lh: 1.2 } },
    ],
    back: () => '',
    front: () => [
      `<line x1="60" y1="72" x2="215" y2="72" stroke="${INK}" stroke-width="1.6"/>`,
      `<line x1="785" y1="72" x2="940" y2="72" stroke="${INK}" stroke-width="1.6"/>`,
      `<line x1="40" y1="1395" x2="470" y2="1395" stroke="${INK}" stroke-width="1.6"/>`,
      `<line x1="530" y1="1395" x2="960" y2="1395" stroke="${INK}" stroke-width="1.6"/>`,
      doodleHeart(500, 1392, 0.95, 0, 2.4),
    ].join(''),
  };

  // ---------- Template 3: polaroids ----------
  const pol = (x, y, w, h, rot) => ({ x, y, w, h, rot, frame: 'polaroid' });
  const polaroids = {
    id: 'polaroids',
    name: '3 · Polaroids',
    background: [
      'radial-gradient(ellipse 260px 330px at 8% 30%, rgba(228,150,155,.55), transparent 70%)',
      'radial-gradient(ellipse 300px 260px at 92% 18%, rgba(232,160,160,.5), transparent 70%)',
      'radial-gradient(ellipse 340px 300px at 10% 88%, rgba(226,145,150,.6), transparent 70%)',
      'radial-gradient(ellipse 280px 340px at 95% 70%, rgba(234,170,165,.48), transparent 70%)',
      'radial-gradient(ellipse 200px 160px at 55% 4%, rgba(230,190,160,.25), transparent 70%)',
      'radial-gradient(ellipse at 50% 50%, #fbf5ef 0%, #f6ebe3 100%)',
    ].join(','),
    photos: [
      pol(40, 170, 330, 300, -5),
      pol(262, 84, 360, 360, 5),
      pol(560, 176, 360, 310, 6),
      pol(30, 480, 270, 225, -3),
      pol(730, 478, 240, 300, 4),
      pol(8, 690, 300, 270, -7),
      pol(745, 790, 250, 255, -5),
      pol(160, 862, 330, 320, -8),
      pol(470, 945, 440, 390, 5),
    ],
    texts: [
      { role: 'title', text: '10 Years\nTogether', x: 330, y: 600, w: 420, rot: -12,
        style: { font: 'Great Vibes', size: 104, weight: 400, italic: false, color: INK, align: 'center', ls: 0, lh: 1.0 } },
      { role: 'quote', text: 'Same team.\nFor a decade.\nAnd beyond...', x: 70, y: 1235, w: 430, rot: -16,
        style: { font: 'Great Vibes', size: 66, weight: 400, italic: false, color: INK, align: 'left', ls: 0, lh: 1.05 } },
    ],
    back: () => [
      `<g fill="#d8b07a" opacity=".55"><circle cx="60" cy="300" r="3"/><circle cx="940" cy="1190" r="4"/><circle cx="905" cy="1230" r="2.5"/><circle cx="120" cy="1400" r="3"/><circle cx="700" cy="40" r="2.5"/></g>`,
    ].join(''),
    front: () => [
      // central circle badge
      `<ellipse cx="535" cy="730" rx="250" ry="250" fill="#f6eee4" stroke="rgba(0,0,0,.05)" stroke-width="10"/>`,
      `<ellipse cx="535" cy="730" rx="232" ry="232" fill="none" stroke="#b8a48a" stroke-width="2" stroke-dasharray="5 7"/>`,
      doodleHeart(560, 880, 1.6, 0, 3),
      // top-right swirl + heart
      `<path d="M600,95 C680,60 760,80 790,85 C840,92 860,40 900,70 C930,92 960,90 985,80" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`,
      `<path d="M600,95 l14,-10 M600,95 l16,4" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`,
      doodleHeart(830, 55, 1.7, 8, 3),
      doodleHeart(80, 1140, 1.3, -8, 2.8),
      doodleHeart(640, 1355, 1.3, 10, 2.8),
    ].join(''),
  };

  window.TEMPLATES = { heart, story, polaroids };
  window.TEMPLATE_ORDER = ['heart', 'story', 'polaroids'];

  window.SIZE_PRESETS = [
    { id: '20x30', w: 20, h: 30 },
    { id: '30x45', w: 30, h: 45 },
    { id: '40x60', w: 40, h: 60 },
    { id: '50x75', w: 50, h: 75 },
    { id: '60x90', w: 60, h: 90 },
    { id: '30x40', w: 30, h: 40 },
    { id: '40x50', w: 40, h: 50 },
    { id: '50x70', w: 50, h: 70 },
    { id: '55x85', w: 55, h: 85 },
    { id: '60x80', w: 60, h: 80 },
  ];

  window.FONTS = [
    'Great Vibes', 'Marck Script', 'Bad Script', 'Caveat', 'Lobster',
    'Playfair Display', 'Cormorant Garamond', 'Lora', 'Montserrat',
    'Georgia', 'Times New Roman', 'Arial', 'Verdana', 'Courier New',
  ];
})();
