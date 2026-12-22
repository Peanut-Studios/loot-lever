// The cabinet of the machine: where everything sits for a stage and a canvas size (computeLayout)
// and the two still layers that are painted once per size or stage: everything behind the reel
// symbols (drawBack) and the glass in front of them (drawFront). Browser only.
import { STAGES } from './data.js';
import {
  INK, makeCanvas, rr, archPath, archPoints, grad, metal, metalStroke, candy, ball, star, textSprite,
  textBox, HEAD, hexA, raysSprite, clamp,
} from './scene_kit.js';

// One look per stage: it gets gaudier with every BIGGER MACHINE.
// body: candy colours (light, main, dark). top: room above the marquee for the topper (in units).
export const LOOKS = [
  { body: ['#ff9c78', '#ee4a34', '#8c1524'], metal: 'copper', belly: '#5e0f1f', top: 1, sidePad: 3.4, maxCell: 26, minBody: 70, fill: 0.9,
    bulbGap: 5.6, bulbs: ['warm'], topper: 'none', wings: 0 },
  { body: ['#ff9ad6', '#f23aa0', '#8c1069'], metal: 'chrome', belly: '#5d0b52', top: 2.6, sidePad: 3.6, maxCell: 30, minBody: 72, fill: 0.96,
    bulbGap: 4.8, bulbs: ['warm'], topper: 'ball', wings: 0 },
  { body: ['#bda2ff', '#7b40f2', '#341391'], metal: 'chrome', belly: '#230c6b', top: 3.2, sidePad: 5.4, maxCell: 30, minBody: 72,
    bulbGap: 4.4, bulbs: ['warm', 'cyan'], topper: 'balls', wings: 0, sideBulbs: true },
  { body: ['#86e8ff', '#2090f2', '#133b9f'], metal: 'gold', belly: '#0d2a78', top: 5.2, sidePad: 5.4, maxCell: 30, minBody: 72,
    bulbGap: 4.1, bulbs: ['warm', 'pink'], topper: 'star', wings: 3, wingLen: 19, wing: ['#ffa3dc', '#f23aa0', '#8c1069'], sideBulbs: true },
  { body: ['#ff9fe2', '#c42ee2', '#4f1397'], metal: 'gold', belly: '#350a70', top: 6.6, sidePad: 5.4, maxCell: 30, minBody: 72,
    bulbGap: 3.9, bulbs: ['warm', 'pink', 'cyan'], topper: 'crown', wings: 4, wingLen: 22, wing: ['#8ff0ff', '#22a2f2', '#143c9f'], sideBulbs: true, wingBulbs: true },
  { body: ['#ff62b8', '#8b4dff', '#22c2ff'], diag: true, metal: 'gold', belly: '#2a0a66', top: 7.6, sidePad: 5.4, maxCell: 30, minBody: 72,
    bulbGap: 3.7, bulbs: ['warm', 'pink', 'cyan', 'lime'], topper: 'bigcrown', wings: 5, wingLen: 25, wing: ['#fff3a6', '#ffbf1f', '#d06a00'], sideBulbs: true, wingBulbs: true, baseBulbs: true, halo: true },
];

const FOOT = { none: 0, ball: 4.6, balls: 13.5, star: 6, crown: 21, bigcrown: 27 }; // width of each topper's foot (units)

export const BULB_COLORS = {
  warm: ['#ffc928', '#fffbe0'], pink: ['#ff4fb4', '#ffe6f6'], cyan: ['#35dcff', '#eafcff'], lime: ['#8dff4a', '#f4ffe2'],
  red: ['#ff3a1c', '#ffe2a8'], white: ['#ffffff', '#ffffff'],
};

// The machine is designed on a 160 x 100 sheet (1 unit = `u` pixels) and then scaled and centred
// so that everything on it, from wing tip to lever knob, fills the canvas it gets.
export function computeLayout(W, H, si) {
  const look = LOOKS[si];
  const d = design(si, 1, 0, 0);
  // what the machine covers on the sheet, with room for the flames of a MELTDOWN at its sides
  let x0 = d.base.x - (look.wings ? 1 : 5.5);
  let x1 = d.lever.hx + d.lever.r * 1.25 + 2.4;
  for (const t of d.wingTips) {
    const tx = t.ax + t.side * Math.cos(t.a) * t.len;
    x0 = Math.min(x0, tx - 2); x1 = Math.max(x1, tx + 2);
  }
  const y0 = d.marquee.y - look.top - 0.6;
  const y1 = d.floorY + 1.4;
  const u = (look.fill || 1) * Math.min(W / (x1 - x0 + 2), H / (y1 - y0 + 1));
  const L = design(si, u, (W - (x0 + x1) * u) / 2, (H - (y0 + y1) * u) / 2);
  L.W = W; L.H = H;
  return L;
}

function design(si, u, ox, oy) {
  const st = STAGES[si];
  const look = LOOKS[si];
  const W = 160 * u; const H = 100 * u;
  const { cols, rows } = st;
  const peek = rows === 1 ? 0.3 : 0; // the one-row machine shows a slice of the symbols above and below
  const margin = u; const mH = 18 * u; const fT = 2.4 * u; const plateH = 10 * u; const baseH = 4.2 * u;
  const gap = 0.7 * u; const neck = 2 * u;
  const top = look.top * u;
  const sidePad = look.sidePad * u;
  const maxWinH = H - 2 * margin - top - mH - neck - 2 * fT - plateH - baseH;
  const maxWinW = 130 * u - 2 * fT - 2 * sidePad;
  const cell = Math.min((maxWinW - gap * (cols - 1)) / cols, maxWinH / (rows + 2 * peek), look.maxCell * u);
  const winW = cols * cell + gap * (cols - 1);
  const winH = (rows + 2 * peek) * cell;
  const total = 2 * margin + top + mH + neck + 2 * fT + winH + plateH + baseH;
  const y0 = oy + Math.max(0, (H - total) / 2);
  const cx = ox + W / 2 - 4.5 * u;
  const bodyW = Math.max(winW + 2 * fT + 2 * sidePad, look.minBody * u);
  const mW = clamp(bodyW * 0.82, 60 * u, 100 * u);
  const marquee = { x: cx - mW / 2, y: y0 + margin + top, w: mW, h: mH, r: 4 * u, arch: 2.2 * u, band: 2.9 * u };
  const frame = { x: cx - winW / 2 - fT, y: marquee.y + mH + neck, w: winW + 2 * fT, h: winH + 2 * fT, r: 2.8 * u, t: fT };
  const win = { x: cx - winW / 2, y: frame.y + fT, w: winW, h: winH };
  const body = { x: cx - bodyW / 2, y: marquee.y + mH - 3.4 * u, w: bodyW, h: 0, r: [7 * u, 7 * u, 2.4 * u, 2.4 * u] };
  body.h = frame.y + frame.h + plateH - body.y;
  const pw = Math.min(bodyW - 10 * u, 66 * u);
  const plate = { x: cx - pw / 2, y: frame.y + frame.h + 1.7 * u, w: pw, h: 6.6 * u };
  const base = { x: body.x - 2.6 * u, y: body.y + body.h - 0.8 * u, w: bodyW + 5.2 * u, h: baseH + 0.8 * u };
  const lever = {
    hx: body.x + bodyW + 4.4 * u, hy: frame.y + frame.h * 0.66, len: clamp(frame.h * 0.55, 16 * u, 24 * u), r: 3.7 * u,
  };
  const L = {
    W, H, u, si, cols, rows, peek, cell, gap, cx, look, marquee, frame, win, body, plate, base, lever,
    floorY: base.y + base.h, bulbs: [], wingTips: [],
    // where the inner panel of the marquee is (for the JACKPOT number)
    panel: { x: marquee.x + marquee.band, y: marquee.y + marquee.band, w: mW - 2 * marquee.band, h: mH - 2 * marquee.band },
    reelX: (c) => win.x + c * (cell + gap),
    rowY: (r) => win.y + (peek + r) * cell,
  };
  // ---- bulbs: g 0 marquee, 1 body sides, 2 wing tips, 3 base
  const br = 1.12 * u;
  const m = marquee;
  const d = m.band / 2;
  for (const [x, y] of archPoints(m.x + d, m.y + d, m.w - 2 * d, m.h - 2 * d, m.r - d * 0.6, m.arch * (m.w - 2 * d) / m.w, look.bulbGap * u)) {
    if (y < m.y + m.band && Math.abs(x - cx) < FOOT[look.topper] * u / 2) continue; // the topper sits there
    L.bulbs.push({ x, y, r: br, g: 0 });
  }
  if (look.sideBulbs) {
    const n = Math.max(3, Math.round((frame.h - 4 * u) / (4.6 * u)));
    for (const side of [-1, 1]) {
      const bx = side < 0 ? (body.x + frame.x) / 2 + 0.25 * u : (body.x + bodyW + frame.x + frame.w) / 2 - 0.25 * u;
      for (let i = 0; i < n; i++) L.bulbs.push({ x: bx, y: frame.y + 2.4 * u + (frame.h - 4.8 * u) * (i / (n - 1)), r: br, g: 1 });
    }
  }
  if (look.wings) {
    for (const side of [-1, 1]) {
      // a fan of blades behind each shoulder, from straight up to straight out
      const ax = side < 0 ? body.x + 6.5 * u : body.x + bodyW - 6.5 * u;
      const ay = body.y + 11 * u;
      for (let k = 0; k < look.wings; k++) {
        const a = (-82 + (k * 80) / Math.max(1, look.wings - 1)) * Math.PI / 180;
        const len = look.wingLen * u * (1 - 0.06 * k);
        L.wingTips.push({ side, ax, ay, a, len, k });
        if (look.wingBulbs) L.bulbs.push({ x: ax + side * Math.cos(a) * (len - 2.9 * u), y: ay + Math.sin(a) * (len - 2.9 * u), r: br, g: 2 });
      }
    }
  }
  if (look.baseBulbs) {
    const n = Math.round(base.w / (5 * u));
    for (let i = 0; i < n; i++) {
      const x = base.x + 3 * u + (base.w - 6 * u) * (i / (n - 1));
      if (Math.abs(x - cx) < 15 * u) continue; // the coin tray is there
      L.bulbs.push({ x, y: base.y + base.h * 0.55, r: br, g: 3 });
    }
  }
  return L;
}

const setup = (L, dpr) => {
  const canvas = makeCanvas(L.W * dpr, L.H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  return { canvas, ctx };
};

// Everything behind the reel symbols.
export function drawBack(L, dpr) {
  const { canvas, ctx } = setup(L, dpr);
  const { u, look, body, frame, win, marquee: m, plate, base, lever, cx } = L;
  const ink = Math.max(1.2, 0.42 * u);
  const kind = look.metal;

  // floor shadow
  ctx.save();
  ctx.translate(cx, L.floorY - 0.2 * u);
  ctx.scale(1, 0.06);
  const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, base.w * 0.62);
  sh.addColorStop(0, 'rgba(8,0,24,0.6)');
  sh.addColorStop(0.7, 'rgba(8,0,24,0.3)');
  sh.addColorStop(1, 'rgba(8,0,24,0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(0, 0, base.w * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (look.halo) {
    const r = 62 * u;
    const rays = raysSprite(Math.round(r * 2 * dpr), '#ffd23a', 18);
    ctx.globalAlpha = 0.5;
    ctx.drawImage(rays, cx - r, m.y + m.h * 0.6 - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }

  // wings: a fan of candy blades behind each shoulder
  for (let i = L.wingTips.length - 1; i >= 0; i--) {
    const { side, ax, ay, a, len } = L.wingTips[i];
    ctx.save();
    ctx.translate(ax, ay);
    ctx.scale(side, 1);
    ctx.rotate(a);
    const wd = Math.min(5.6 * u, len * 0.27);
    const blade = () => {
      ctx.beginPath();
      ctx.moveTo(0, -wd * 0.55);
      ctx.bezierCurveTo(len * 0.45, -wd * 1.05, len * 0.9, -wd * 0.75, len, 0);
      ctx.bezierCurveTo(len * 0.9, wd * 0.75, len * 0.45, wd * 1.05, 0, wd * 0.55);
      ctx.closePath();
    };
    blade();
    ctx.fillStyle = grad(ctx, 0, -wd, 0, wd, look.wing, [0, 0.45, 1]);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.ellipse(len * 0.55, -wd * 0.52, len * 0.36, wd * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    blade();
    metalStroke(ctx, 0.9 * u, -wd, wd, kind, ink * 0.8);
    if (!look.wingBulbs) ball(ctx, len - 2.9 * u, 0, 1.3 * u, ['#fffbe0', '#ffd23a', '#c47800'], ink * 0.7);
    ctx.restore();
  }

  // the lever's bracket on the right side
  rr(ctx, body.x + body.w - 2 * u, lever.hy - 5.2 * u, 9.6 * u, 10.4 * u, 2.2 * u);
  ctx.fillStyle = metal(ctx, 0, lever.hy - 5.2 * u, 0, lever.hy + 5.2 * u, kind);
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = ink; ctx.stroke();
  rr(ctx, lever.hx - 1.05 * u, lever.hy - 3.6 * u, 2.1 * u, 7.2 * u, 1.05 * u);
  ctx.fillStyle = INK;
  ctx.fill();

  // base plinth with the coin tray
  rr(ctx, base.x, base.y, base.w, base.h, [1.2 * u, 1.2 * u, 2 * u, 2 * u]);
  ctx.fillStyle = metal(ctx, 0, base.y, 0, base.y + base.h, kind);
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = ink; ctx.stroke();
  rr(ctx, cx - 13 * u, base.y + base.h * 0.36, 26 * u, base.h * 0.46, base.h * 0.23);
  ctx.fillStyle = grad(ctx, 0, base.y + base.h * 0.36, 0, base.y + base.h * 0.82, ['#0c0320', '#3a1c63']);
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = ink * 0.8; ctx.stroke();

  // body
  const bodyPath = () => rr(ctx, body.x, body.y, body.w, body.h, body.r);
  candy(ctx, bodyPath, body, look.body, { diag: look.diag, ink: 0, gloss: 9 * u, glossInset: 3 * u });
  bodyPath();
  metalStroke(ctx, 1.25 * u, body.y, body.y + body.h, kind, ink * 0.75);

  // belly: a dark glass inset under the window, with the name plate
  const by = frame.y + frame.h + 0.9 * u;
  const bh = body.y + body.h - by - 1.6 * u;
  rr(ctx, body.x + 3 * u, by, body.w - 6 * u, bh, 2.2 * u);
  ctx.fillStyle = hexA(look.belly, 0.62);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = Math.max(1, 0.22 * u); ctx.stroke();
  drawPlate(ctx, L, kind, ink);

  // side rivets on the small machines, so the cheeks are not bare
  if (!look.sideBulbs) {
    for (const side of [-1, 1]) {
      const bx = side < 0 ? (body.x + frame.x) / 2 + 0.2 * u : (body.x + body.w + frame.x + frame.w) / 2 - 0.2 * u;
      if (Math.abs(bx - (side < 0 ? body.x : body.x + body.w)) < 1.6 * u) continue;
      for (let i = 0; i < 3; i++) {
        ball(ctx, bx, frame.y + frame.h * (0.2 + 0.3 * i), 0.62 * u, kind === 'copper' ? ['#fff1e0', '#e2853f', '#7c3511'] : ['#ffffff', '#b8c3df', '#56617f'], ink * 0.55);
      }
    }
  }

  // window frame: two metal bevels around a dark recess
  rr(ctx, frame.x, frame.y, frame.w, frame.h, frame.r);
  ctx.fillStyle = metal(ctx, 0, frame.y, 0, frame.y + frame.h, kind);
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = ink; ctx.stroke();
  const b1 = frame.t * 0.46;
  rr(ctx, frame.x + b1, frame.y + b1, frame.w - 2 * b1, frame.h - 2 * b1, frame.r - b1);
  ctx.fillStyle = metal(ctx, 0, frame.y + frame.h, 0, frame.y, kind);
  ctx.fill();
  ctx.strokeStyle = hexA('#1d0b3b', 0.55); ctx.lineWidth = Math.max(1, 0.18 * u); ctx.stroke();
  const e = 0.5 * u;
  rr(ctx, win.x - e, win.y - e, win.w + 2 * e, win.h + 2 * e, 1.1 * u);
  ctx.fillStyle = INK;
  ctx.fill();
  // reels: pearl strips
  for (let c = 0; c < L.cols; c++) {
    const x = L.reelX(c);
    const g = ctx.createLinearGradient(x, 0, x + L.cell, 0);
    g.addColorStop(0, '#e6dcfa');
    g.addColorStop(0.12, '#fbf8ff');
    g.addColorStop(0.5, '#ffffff');
    g.addColorStop(0.88, '#fbf8ff');
    g.addColorStop(1, '#e6dcfa');
    rr(ctx, x, win.y, L.cell, win.h, 0.5 * u);
    ctx.fillStyle = g;
    ctx.fill();
    // faint row guides
    ctx.fillStyle = 'rgba(120,90,190,0.13)';
    for (let r = L.peek ? 0 : 1; r < L.rows + (L.peek ? 1 : 0); r++) ctx.fillRect(x + L.cell * 0.08, L.rowY(r) - 0.5, L.cell * 0.84, 1);
  }

  drawMarquee(ctx, L, kind, ink, dpr);
  drawTopper(ctx, L, ink);

  // unlit bulbs
  for (const b of L.bulbs) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 1.22, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
    ball(ctx, b.x, b.y, b.r, ['#fff2cc', '#c79a4c', '#6e4a22'], 0);
  }
  return canvas;
}

function drawPlate(ctx, L, kind, ink) {
  const { u, plate: p } = L;
  rr(ctx, p.x, p.y, p.w, p.h, p.h / 2);
  ctx.fillStyle = metal(ctx, 0, p.y, 0, p.y + p.h, kind);
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = ink; ctx.stroke();
  const i = 0.8 * u;
  rr(ctx, p.x + i, p.y + i, p.w - 2 * i, p.h - 2 * i, (p.h - 2 * i) / 2);
  ctx.fillStyle = grad(ctx, 0, p.y, 0, p.y + p.h, ['#1a0838', '#3a1670']);
  ctx.fill();
  ctx.strokeStyle = hexA('#1d0b3b', 0.8); ctx.lineWidth = Math.max(1, 0.2 * u); ctx.stroke();
  // the stage name
  const name = STAGES[L.si].name;
  let size = 4.3 * u;
  ctx.font = `${size}px ${HEAD}`;
  const maxW = p.w - 2 * i - 4.5 * u;
  const w0 = ctx.measureText(name).width;
  if (w0 > maxW) size *= maxW / w0;
  ctx.font = `${size}px ${HEAD}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const box = textBox(ctx, name);
  const ty = p.y + p.h / 2 + box.base + 0.1 * u;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0d0322';
  ctx.lineWidth = size * 0.16;
  ctx.strokeText(name, L.cx, ty + size * 0.05);
  ctx.fillStyle = grad(ctx, 0, ty - box.h, 0, ty, ['#fffde4', '#ffe75e', '#ffb81c', '#ff9a0a'], [0, 0.45, 0.55, 1]);
  ctx.fillText(name, L.cx, ty);
}

function drawMarquee(ctx, L, kind, ink, dpr) {
  const { u, marquee: m, panel, cx } = L;
  archPath(ctx, m.x, m.y, m.w, m.h, m.r, m.arch);
  ctx.fillStyle = metal(ctx, 0, m.y - m.arch, 0, m.y + m.h, kind);
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = ink; ctx.lineJoin = 'round'; ctx.stroke();
  const i1 = 0.45 * u;
  archPath(ctx, m.x + i1, m.y + i1, m.w - 2 * i1, m.h - 2 * i1, m.r - i1, m.arch * 0.98);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, 0.2 * u); ctx.stroke();
  // the dark panel
  const b = m.band;
  const pa = m.arch * (m.w - 2 * b) / m.w;
  const panelPath = () => archPath(ctx, m.x + b, m.y + b, m.w - 2 * b, m.h - 2 * b, Math.max(u, m.r - b * 0.8), pa);
  panelPath();
  ctx.fillStyle = grad(ctx, 0, m.y + b, 0, m.y + m.h - b, ['#3b0f6e', '#1b0640', '#100328'], [0, 0.5, 1]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  const glow = ctx.createRadialGradient(cx, panel.y + panel.h * 0.68, 0, cx, panel.y + panel.h * 0.68, panel.w * 0.5);
  glow.addColorStop(0, 'rgba(255,190,60,0.32)');
  glow.addColorStop(1, 'rgba(255,190,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(panel.x, panel.y - pa, panel.w, panel.h + pa);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  const step = 1.15 * u;
  for (let y = panel.y - pa + step / 2; y < panel.y + panel.h; y += step) {
    for (let x = panel.x + step / 2; x < panel.x + panel.w; x += step) ctx.fillRect(x - 0.18 * u, y - 0.18 * u, 0.36 * u, 0.36 * u);
  }
  ctx.restore();
  panelPath();
  ctx.strokeStyle = INK; ctx.lineWidth = ink; ctx.stroke();
  // the label
  const label = textSprite('JACKPOT', 3.3 * u, L.si >= 3 ? 'pink' : 'ice', dpr);
  const ly = panel.y + 2.45 * u;
  ctx.drawImage(label.canvas, cx - label.w / 2, ly - label.h / 2 + 0.2 * u, label.w, label.h);
  for (const side of [-1, 1]) {
    star(ctx, cx + side * (label.w / 2 + 2 * u), ly + 0.1 * u, 1.3 * u, 0.58 * u);
    ctx.fillStyle = '#ffd23a';
    ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, 0.25 * u); ctx.stroke();
  }
}

function crown(ctx, x, y, w, h, ink, gems) {
  // y is the bottom of the band
  const band = h * 0.26;
  const pts = [[-0.5, 0.12], [-0.27, 0.5], [0, 0], [0.27, 0.5], [0.5, 0.12]]; // tips and valleys (x: -0.5..0.5, y: 0 top)
  const top = y - h;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.44, y - band);
  ctx.lineTo(x + pts[0][0] * w, top + pts[0][1] * h);
  ctx.lineTo(x + pts[1][0] * w, top + pts[1][1] * h);
  ctx.lineTo(x + pts[2][0] * w, top + pts[2][1] * h);
  ctx.lineTo(x + pts[3][0] * w, top + pts[3][1] * h);
  ctx.lineTo(x + pts[4][0] * w, top + pts[4][1] * h);
  ctx.lineTo(x + w * 0.44, y - band);
  ctx.closePath();
  ctx.fillStyle = grad(ctx, 0, top, 0, y, ['#fff6b0', '#ffd23a', '#f09a00']);
  ctx.lineJoin = 'round';
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = ink; ctx.stroke();
  rr(ctx, x - w * 0.46, y - band, w * 0.92, band, band * 0.3);
  ctx.fillStyle = metal(ctx, 0, y - band, 0, y, 'gold');
  ctx.fill();
  ctx.stroke();
  const gr = h * 0.105;
  for (const i of [0, 2, 4]) ball(ctx, x + pts[i][0] * w, top + pts[i][1] * h, gr * (i === 2 ? 1.25 : 1), ['#fffbe0', '#ffd23a', '#c47800'], ink * 0.7);
  const cols = [['#ffd0dc', '#ff2f5e', '#8f0026'], ['#d6f8ff', '#22c2ff', '#0d4ea8'], ['#e4ffd0', '#4be04a', '#0d7a2a']];
  for (let i = 0; i < gems; i++) {
    const gx = x + (gems === 1 ? 0 : (i / (gems - 1) - 0.5) * w * 0.62);
    ball(ctx, gx, y - band / 2, band * 0.3, cols[(i + (gems === 1 ? 0 : 1)) % 3], ink * 0.55);
  }
}

function drawTopper(ctx, L, ink) {
  const { u, marquee: m, cx, look } = L;
  const y = m.y + 0.7 * u; // sits on the peak of the arch
  switch (look.topper) {
    case 'ball':
      ball(ctx, cx, y - 1.1 * u, 2 * u, ['#ffe0f2', '#ff4fb4', '#8c1069'], ink * 0.8);
      break;
    case 'balls':
      ball(ctx, cx - 4.4 * u, y - 0.2 * u, 1.5 * u, ['#fff8c8', '#ffd23a', '#c47800'], ink * 0.8);
      ball(ctx, cx + 4.4 * u, y - 0.2 * u, 1.5 * u, ['#fff8c8', '#ffd23a', '#c47800'], ink * 0.8);
      ball(ctx, cx, y - 1.4 * u, 2.4 * u, ['#e0fbff', '#35dcff', '#0d5ea8'], ink * 0.8);
      break;
    case 'star':
      star(ctx, cx, y - 2.4 * u, 4.6 * u, 2.1 * u);
      ctx.fillStyle = grad(ctx, 0, y - 7 * u, 0, y + 1.6 * u, ['#fffbdc', '#ffd93a', '#f09a00']);
      ctx.lineJoin = 'round';
      ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = ink; ctx.stroke();
      star(ctx, cx, y - 2.4 * u, 2.5 * u, 1.15 * u);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fill();
      break;
    case 'crown':
      crown(ctx, cx, y + 0.5 * u, 19 * u, 6.8 * u, ink, 3);
      break;
    case 'bigcrown':
      crown(ctx, cx, y + 0.5 * u, 25 * u, 8 * u, ink, 5);
      break;
    default:
  }
}

// The glass in front of the symbols: the reels curve away at the top and bottom, a glare, the inner edge.
export function drawFront(L, dpr) {
  const { canvas, ctx } = setup(L, dpr);
  const { u, win, frame } = L;
  ctx.save();
  rr(ctx, win.x, win.y, win.w, win.h, 0.6 * u);
  ctx.clip();
  const depth = L.peek ? L.peek * L.cell * 1.25 : Math.min(L.cell * 0.34, win.h * 0.16);
  const strong = L.peek ? 0.78 : 0.5;
  const shade = (y0, y1) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, `rgba(38,14,92,${strong})`);
    g.addColorStop(0.55, `rgba(38,14,92,${strong * 0.28})`);
    g.addColorStop(1, 'rgba(38,14,92,0)');
    ctx.fillStyle = g;
    ctx.fillRect(win.x, Math.min(y0, y1), win.w, Math.abs(y1 - y0));
  };
  shade(win.y, win.y + depth);
  shade(win.y + win.h, win.y + win.h - depth);
  // glare: two slanted bands
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  const slant = win.h * 0.5;
  const band = (x0, w) => {
    ctx.beginPath();
    ctx.moveTo(x0 + slant, win.y);
    ctx.lineTo(x0 + slant + w, win.y);
    ctx.lineTo(x0 + w, win.y + win.h);
    ctx.lineTo(x0, win.y + win.h);
    ctx.closePath();
    ctx.fill();
  };
  band(win.x + win.w * 0.04, win.w * 0.1);
  band(win.x + win.w * 0.17, win.w * 0.035);
  ctx.restore();
  rr(ctx, win.x, win.y, win.w, win.h, 0.6 * u);
  ctx.strokeStyle = hexA('#1d0b3b', 0.9);
  ctx.lineWidth = Math.max(1, 0.3 * u);
  ctx.stroke();
  if (L.peek) { // the pay row markers
    const y = win.y + win.h / 2;
    for (const side of [-1, 1]) {
      const x = side < 0 ? frame.x + frame.t * 0.25 : frame.x + frame.w - frame.t * 0.25;
      ctx.beginPath();
      ctx.moveTo(x, y - 1.7 * u);
      ctx.lineTo(x + side * -2.3 * u, y);
      ctx.lineTo(x, y + 1.7 * u);
      ctx.closePath();
      ctx.fillStyle = '#ffd23a';
      ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, 0.35 * u); ctx.lineJoin = 'round'; ctx.stroke();
    }
  }
  return canvas;
}
