// Drawing helpers for the machine (scene.js): paths, metal and candy fills, glossy text and
// the small pre-rendered sprites (bulbs, coins, glows). Browser only.

export const INK = '#1d0b3b'; // the dark outline colour of everything

export const METAL = {
  chrome: ['#ffffff', '#dfe7f7', '#9aa7c8', '#4d5879', '#a9b5d2', '#f3f7ff', '#8893b3'],
  gold: ['#fffbdc', '#ffe36e', '#f7b51c', '#9c5b00', '#eea512', '#ffec94', '#c58406'],
  copper: ['#fff1e0', '#ffc798', '#e2853f', '#7c3511', '#d87937', '#ffd4aa', '#a65320'],
};
const METAL_STOPS = [0, 0.2, 0.43, 0.5, 0.57, 0.8, 1];

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

// Rounded rectangle path. `r` is one radius or [topLeft, topRight, bottomRight, bottomLeft].
export function rr(ctx, x, y, w, h, r) {
  const m = Math.min(w, h) / 2;
  const [a, b, c, d] = (Array.isArray(r) ? r : [r, r, r, r]).map((v) => Math.max(0, Math.min(v, m)));
  ctx.beginPath();
  ctx.moveTo(x + a, y);
  ctx.lineTo(x + w - b, y);
  ctx.arcTo(x + w, y, x + w, y + b, b);
  ctx.lineTo(x + w, y + h - c);
  ctx.arcTo(x + w, y + h, x + w - c, y + h, c);
  ctx.lineTo(x + d, y + h);
  ctx.arcTo(x, y + h, x, y + h - d, d);
  ctx.lineTo(x, y + a);
  ctx.arcTo(x, y, x + a, y, a);
  ctx.closePath();
}

// The marquee: a rounded rectangle whose top edge bows up by `arch` in the middle.
export function archPath(ctx, x, y, w, h, r, arch) {
  ctx.beginPath();
  ctx.moveTo(x, y + arch + r);
  ctx.quadraticCurveTo(x, y + arch, x + r, y + arch);
  ctx.quadraticCurveTo(x + w / 2, y - arch, x + w - r, y + arch);
  ctx.quadraticCurveTo(x + w, y + arch, x + w, y + arch + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.closePath();
}

// The same outline as points at equal distances (for the bulbs).
export function archPoints(x, y, w, h, r, arch, spacing) {
  const pts = [];
  const quad = (x0, y0, cx, cy, x1, y1, n) => {
    for (let i = 0; i < n; i++) {
      const t = i / n; const k = 1 - t;
      pts.push([k * k * x0 + 2 * k * t * cx + t * t * x1, k * k * y0 + 2 * k * t * cy + t * t * y1]);
    }
  };
  const line = (x0, y0, x1, y1, n) => { for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); };
  // starts at the peak of the arch, so the bulbs are the same on the left and the right
  for (let i = 0; i < 24; i++) {
    const t = 0.5 + 0.5 * i / 24; const k = 1 - t;
    pts.push([k * k * (x + r) + 2 * k * t * (x + w / 2) + t * t * (x + w - r), k * k * (y + arch) + 2 * k * t * (y - arch) + t * t * (y + arch)]);
  }
  quad(x + w - r, y + arch, x + w, y + arch, x + w, y + arch + r, 8);
  line(x + w, y + arch + r, x + w, y + h - r, 12);
  quad(x + w, y + h - r, x + w, y + h, x + w - r, y + h, 8);
  line(x + w - r, y + h, x + r, y + h, 40);
  quad(x + r, y + h, x, y + h, x, y + h - r, 8);
  line(x, y + h - r, x, y + arch + r, 12);
  quad(x, y + arch + r, x, y + arch, x + r, y + arch, 8);
  for (let i = 0; i < 24; i++) {
    const t = 0.5 * i / 24; const k = 1 - t;
    pts.push([k * k * (x + r) + 2 * k * t * (x + w / 2) + t * t * (x + w - r), k * k * (y + arch) + 2 * k * t * (y - arch) + t * t * (y + arch)]);
  }
  const out = resample(pts, spacing, true);
  // an even count puts a bulb at the peak and one at the middle of the bottom edge
  return out.length % 2 ? resample(pts, spacing * out.length / (out.length + 1), true) : out;
}

export function resample(pts, spacing, closed) {
  const n = pts.length;
  const seg = [];
  let total = 0;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const a = pts[i]; const b = pts[(i + 1) % n];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    seg.push(d);
    total += d;
  }
  const count = Math.max(closed ? 4 : 2, Math.round(total / spacing));
  const step = closed ? total / count : total / (count - 1);
  const out = [];
  let i = 0; let acc = 0;
  for (let k = 0; k < count; k++) {
    const want = k * step;
    while (i < last - 1 && acc + seg[i] < want) { acc += seg[i]; i++; }
    const a = pts[i]; const b = pts[(i + 1) % n];
    const t = seg[i] > 0 ? Math.min(1, (want - acc) / seg[i]) : 0;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

export function grad(ctx, x0, y0, x1, y1, colors, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((c, i) => g.addColorStop(stops ? stops[i] : i / (colors.length - 1), c));
  return g;
}

// A polished metal gradient with a dark "horizon" band, from (x0,y0) to (x1,y1).
export function metal(ctx, x0, y0, x1, y1, kind = 'chrome') {
  return grad(ctx, x0, y0, x1, y1, METAL[kind], METAL_STOPS);
}

// Strokes the current path as a metal tube: dark outline, metal, a thin shine in the middle.
export function metalStroke(ctx, width, y0, y1, kind, ink = width * 0.22) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + ink * 2;
  ctx.stroke();
  ctx.strokeStyle = metal(ctx, 0, y0, 0, y1, kind);
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = width * 0.2;
  ctx.stroke();
}

// Fills the current path as glossy candy: a three colour body, darker sides, a wet shine on top.
// `box` is the bounds of the shape.
export function candy(ctx, path, box, colors, opts = {}) {
  const { x, y, w, h } = box;
  ctx.save();
  path();
  ctx.fillStyle = opts.diag
    ? grad(ctx, x, y, x + w, y + h, colors)
    : grad(ctx, 0, y, 0, y + h, colors, [0, 0.45, 1]);
  ctx.fill();
  ctx.clip();
  // darker towards the left and right edge: it reads as a rounded body
  const side = ctx.createLinearGradient(x, 0, x + w, 0);
  side.addColorStop(0, 'rgba(20,0,50,0.38)');
  side.addColorStop(0.16, 'rgba(20,0,50,0)');
  side.addColorStop(0.84, 'rgba(20,0,50,0)');
  side.addColorStop(1, 'rgba(20,0,50,0.38)');
  ctx.fillStyle = side;
  ctx.fillRect(x, y, w, h);
  // the wet shine: a soft band under the top edge
  const gh = opts.gloss ?? Math.min(h * 0.3, w * 0.2);
  const g = ctx.createLinearGradient(0, y, 0, y + gh);
  g.addColorStop(0, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  const inset = opts.glossInset ?? w * 0.05;
  rr(ctx, x + inset, y + gh * 0.12, w - inset * 2, gh, gh * 0.6);
  ctx.fill();
  // light bouncing up from the floor
  const b = ctx.createLinearGradient(0, y + h * 0.86, 0, y + h);
  b.addColorStop(0, 'rgba(255,255,255,0)');
  b.addColorStop(1, 'rgba(255,255,255,0.16)');
  ctx.fillStyle = b;
  ctx.fillRect(x, y + h * 0.86, w, h * 0.14);
  ctx.restore();
  if (opts.ink !== 0) {
    path();
    ctx.strokeStyle = INK;
    ctx.lineWidth = opts.ink ?? 1.5;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

// ---------------------------------------------------------------- text
export const HEAD = '"Luckiest Guy", "Rubik", system-ui, sans-serif';
export const BODY = '"Rubik", system-ui, sans-serif';

export const TEXT_STYLES = {
  gold: { face: ['#fffde4', '#ffe75e', '#ffb81c', '#ff8a00'], side: '#b5340c' },
  pink: { face: ['#ffffff', '#ffd3ee', '#ff62bb', '#e0189a'], side: '#7c0f70' },
  fire: { face: ['#fffbd0', '#ffe14a', '#ff8a00', '#ff3414'], side: '#7e0b0b' },
  ice: { face: ['#ffffff', '#e9fbff', '#7fe4ff', '#28a8f0'], side: '#16388f' },
  white: { face: ['#ffffff', '#ffffff', '#e6ebff', '#bfc9f7'], side: '#4630a0' },
  rainbow: { face: ['#ff4f6d', '#ffb02e', '#fff04a', '#5cf08a', '#4fd8ff', '#9a7bff', '#ff62d0'], side: '#3a1a90', across: true },
};

// Where to put the alphabetic baseline so the glyphs of `text` are centred on y = 0, and the width.
export function textBox(ctx, text) {
  const m = ctx.measureText(text);
  const asc = m.actualBoundingBoxAscent || 0;
  const desc = m.actualBoundingBoxDescent || 0;
  return { w: m.width, base: (asc - desc) / 2, h: asc + desc };
}

// Chunky extruded glossy lettering, centred, on its own canvas (made once, then drawn as an image).
// Returns { canvas, w, h } in CSS pixels.
export function textSprite(text, size, styleName, dpr, font = HEAD) {
  const style = TEXT_STYLES[styleName] || TEXT_STYLES.gold;
  const probe = makeCanvas(4, 4).getContext('2d');
  probe.font = `${size}px ${font}`;
  const box = textBox(probe, text);
  const depth = Math.max(2, size * 0.1);
  const ink = size * 0.11;
  const pad = ink + size * 0.12;
  const w = box.w + pad * 2;
  const h = box.h + depth + pad * 2;
  const canvas = makeCanvas(w * dpr, h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  const cx = w / 2;
  const cy = pad + box.h / 2;
  const by = cy + box.base;
  // dark silhouette around the face and its side
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = ink * 2;
  const steps = Math.max(2, Math.ceil(depth * dpr / 1.5));
  for (let i = 0; i <= steps; i++) ctx.strokeText(text, cx, by + depth * i / steps);
  // the side (extrusion)
  ctx.fillStyle = style.side;
  ctx.strokeStyle = style.side;
  ctx.lineWidth = Math.max(1, size * 0.03);
  for (let i = steps; i >= 1; i--) {
    ctx.fillText(text, cx, by + depth * i / steps);
    ctx.strokeText(text, cx, by + depth * i / steps);
  }
  // the face, with its shine, on a canvas of its own (so the shine stays inside the letters)
  const face = makeCanvas(w * dpr, h * dpr);
  const f = face.getContext('2d');
  f.scale(dpr, dpr);
  f.font = ctx.font;
  f.textAlign = 'center';
  f.textBaseline = 'alphabetic';
  f.lineJoin = 'round';
  const top = cy - box.h / 2; const bottom = cy + box.h / 2;
  f.fillStyle = style.across
    ? grad(f, cx - box.w / 2, 0, cx + box.w / 2, 0, style.face)
    : grad(f, 0, top, 0, bottom, style.face, [0, 0.42, 0.5, 1]);
  f.strokeStyle = f.fillStyle;
  f.lineWidth = Math.max(1, size * 0.03);
  f.fillText(text, cx, by);
  f.strokeText(text, cx, by);
  f.globalCompositeOperation = 'source-atop';
  const shine = f.createLinearGradient(0, top, 0, top + box.h * 0.5);
  shine.addColorStop(0, 'rgba(255,255,255,0.75)');
  shine.addColorStop(1, 'rgba(255,255,255,0.05)');
  f.fillStyle = shine;
  f.beginPath();
  f.ellipse(cx, top - box.h * 0.25, box.w * 0.62, box.h * 0.72, 0, 0, Math.PI * 2);
  f.fill();
  if (style.across) { // rainbow lettering also gets darker towards the bottom
    const sh = f.createLinearGradient(0, top, 0, bottom);
    sh.addColorStop(0.45, 'rgba(60,0,90,0)');
    sh.addColorStop(1, 'rgba(60,0,90,0.38)');
    f.fillStyle = sh;
    f.fillRect(0, 0, w, h);
  }
  // a thin light rim
  f.globalCompositeOperation = 'source-over';
  ctx.drawImage(face, 0, 0, w, h);
  return { canvas, w, h };
}

// ---------------------------------------------------------------- small sprites
// A soft round glow: opaque `inner` in the middle, fading out to nothing.
export function glowSprite(px, stops) {
  const c = makeCanvas(px, px);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2);
  for (const [t, col] of stops) g.addColorStop(t, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, px, px);
  return c;
}

// A lit bulb with its halo. The sprite is 5 bulb radii wide.
export function bulbSprite(rPx, color, hot = '#ffffff') {
  const s = rPx * 5;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const m = c.width / 2;
  const halo = ctx.createRadialGradient(m, m, rPx * 0.6, m, m, m);
  halo.addColorStop(0, hexA(color, 0.75));
  halo.addColorStop(0.45, hexA(color, 0.22));
  halo.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, c.width, c.height);
  const core = ctx.createRadialGradient(m - rPx * 0.25, m - rPx * 0.3, 0, m, m, rPx);
  core.addColorStop(0, hot);
  core.addColorStop(0.45, hot);
  core.addColorStop(1, color);
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(m, m, rPx, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

export function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

// A glossy ball (the lever knob, gems, finials).
export function ball(ctx, x, y, r, colors, ink = Math.max(1, r * 0.09)) {
  r = Math.max(0.5, r);
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r * 1.05);
  g.addColorStop(0, colors[0]);
  g.addColorStop(0.45, colors[1]);
  g.addColorStop(1, colors[2]);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  if (ink) { ctx.strokeStyle = INK; ctx.lineWidth = ink; ctx.stroke(); }
  // rim light from below and the wet highlight on top
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.1, r - ink / 2), 0, Math.PI * 2);
  ctx.clip();
  const rim = ctx.createRadialGradient(x, y - r * 0.3, r * 0.7, x, y, r * 1.02);
  rim.addColorStop(0, 'rgba(255,255,255,0)');
  rim.addColorStop(1, 'rgba(255,255,255,0.3)');
  ctx.fillStyle = rim;
  ctx.fillRect(x - r, y, r * 2, r);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.34, y - r * 0.42, r * 0.3, r * 0.19, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

// The coin of the fountains: gold, with a star (play money, no currency sign).
export function coinSprite(rPx) {
  const s = rPx * 2 + 4;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const m = c.width / 2;
  ctx.beginPath();
  ctx.arc(m, m, rPx, 0, Math.PI * 2);
  ctx.fillStyle = grad(ctx, 0, m - rPx, 0, m + rPx, ['#fff6b8', '#ffd23a', '#e08a00']);
  ctx.fill();
  ctx.lineWidth = Math.max(1, rPx * 0.13);
  ctx.strokeStyle = '#7a3d00';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(m, m, rPx * 0.7, 0, Math.PI * 2);
  ctx.fillStyle = grad(ctx, 0, m - rPx * 0.7, 0, m + rPx * 0.7, ['#f0a000', '#ffcf3a', '#fff0a0']);
  ctx.fill();
  star(ctx, m, m + rPx * 0.03, rPx * 0.5, rPx * 0.22, 5);
  ctx.fillStyle = '#fff8c8';
  ctx.fill();
  ctx.strokeStyle = '#c47800';
  ctx.lineWidth = Math.max(1, rPx * 0.07);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(m - rPx * 0.38, m - rPx * 0.45, rPx * 0.26, rPx * 0.13, -0.7, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

export function star(ctx, x, y, r0, r1, n = 5, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r1 : r0;
    const a = rot + (i * Math.PI) / n;
    if (i) ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

// A sunburst: wedges that fade out towards the rim. Drawn spinning behind the banners.
export function raysSprite(px, color, n = 14) {
  const c = makeCanvas(px, px);
  const ctx = c.getContext('2d');
  const m = px / 2;
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const half = (Math.PI / n) * (i % 2 ? 0.42 : 0.6);
    ctx.beginPath();
    ctx.moveTo(m, m);
    ctx.arc(m, m, m, a - half, a + half);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createRadialGradient(m, m, 0, m, m, m);
  g.addColorStop(0, 'rgba(0,0,0,0.9)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.42)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, px, px);
  return c;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const easeOutBack = (u, k = 1.70158) => 1 + (k + 1) * (u - 1) ** 3 + k * (u - 1) ** 2;
export const easeOutCubic = (u) => 1 - (1 - u) ** 3;
