// The machine on the stage canvas: cabinet, reels, marquee, lever, win parties and the MELTDOWN.
// Everything but the reel symbols (sprites) is drawn in code. The still parts are painted once per
// size and stage (scene_cabinet.js); each frame only moves images and a little text around.
// Contract: docs/ARCHITECTURE.md.
import { STAGES, SYMBOLS, fmt } from './data.js';
import {
  INK, HEAD, makeCanvas, rr, grad, ball, textSprite, textBox, glowSprite, bulbSprite, coinSprite,
  clamp, easeOutBack, easeOutCubic,
} from './scene_kit.js';
import { LOOKS, BULB_COLORS, computeLayout, drawBack, drawFront } from './scene_cabinet.js';
import { Particles, COIN, CONFETTI, SPARK, EMBER, PUFF } from './scene_fx.js';

export async function loadSprites(ids, base = 'assets/sprites/') {
  const out = {};
  await Promise.all(ids.map(async (id) => {
    const img = new Image();
    img.src = `${base}${id}.png`;
    await img.decode();
    out[id] = img;
  }));
  return out;
}

const MAX_COLS = 6; const MAX_ROWS = 4;
const STRIP = 72; // symbols a reel can hold for one spin
const REEL_SPEED = 23; // cells per second at full speed
const BASE_IDS = SYMBOLS.map((s) => s.id);

// size in units (1 unit = 1% of the stage height), rank: a banner never interrupts one of the same or a higher rank
const BANNERS = {
  big: { text: 'BIG WIN', style: 'gold', size: 11, rank: 1, dur: 1.7 },
  mega: { text: 'MEGA WIN', style: 'pink', size: 12.5, rank: 2, dur: 2.3 },
  melt: { text: 'MELTDOWN!', style: 'fire', size: 12.5, rank: 2.5, dur: 1.9 },
  meltend: { text: 'MELTDOWN PAID', style: 'fire', size: 8.5, rank: 2.5, dur: 2.3 },
  insane: { text: 'INSANE!!!', style: 'rainbow', size: 14, rank: 3, dur: 2.9, rays: true },
  jackpot: { text: 'JACKPOT!', style: 'gold', size: 15, rank: 4, dur: 3.3, rays: true },
};

const multText = (m) => `x${m < 100 ? Number(m.toFixed(1)) : fmt(m)}`;
// Coins won: `fmt`, but a win under one coin shows its cents instead of "0".
const amount = (n) => (n > 0 && n < 1 ? n.toFixed(2) : fmt(n));

export class Scene {
  constructor(canvas, sprites) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = sprites;
    this.W = 640; this.H = 400; this.dpr = 1;
    this.si = 0; this.cols = STAGES[0].cols; this.rows = STAGES[0].rows;
    this.t = 0;
    this.mood = 'calm';
    this.seed = 12345;
    this.reels = Array.from({ length: MAX_COLS }, () => ({ strip: new Array(STRIP).fill('cherry'), p: 0, P0: 0, T: 0, L: 0, D: 0, v: 0, ramp: 0, t: 0, on: false, speed: 0 }));
    this.spinning = false;
    this.winMask = new Uint8Array(MAX_COLS * MAX_ROWS);
    this.fireMask = new Uint8Array(MAX_COLS * MAX_ROWS);
    this.winCells = 0;
    this.hl = 0; this.hlT = 0; // win highlight strength and age
    this.fireT = 9; this.fireN = 0;
    this.pot = 0; this.potShown = 0; this.potFlash = 0;
    this.melt = { on: false, heat: 0, left: 0, mult: 1, bump: 0 };
    this.banner = { on: false, rank: 0, t: 0, dur: 0, title: null, sub: null, rays: false, kind: '' };
    this.popup = { t: 9, dur: 1.1, text: '' };
    this.tags = [0, 1, 2].map(() => ({ t: 9, dur: 1.5, text: '', bg: '#000', slot: 0 }));
    this.lever = { phi: 0, state: 0, t: 0 }; // state: 0 rest, 1 going down, 2 held, 3 springing back
    this.shake = 0; this.flash = 0; this.grow = 1;
    this.winT = 0; this.bigT = 0;
    this.parts = new Particles(360);
    this.fountain = { t: 0, acc: 0, rate: 0 };
    this.rain = { t: 0, acc: 0, rate: 0 };
    this.emberAcc = 0;
    this.cache = { key: '', symKey: '', text: new Map() };
    this.randomGrid();
    this.resize(640, 400, 1);
    // lettering is baked into the still layers: paint them again once the fonts are in
    if (typeof document !== 'undefined' && document.fonts) {
      const repaint = () => { this.cache.key = ''; this.rebuild(); };
      if (document.fonts.ready) document.fonts.ready.then(repaint);
      if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', repaint);
    }
  }

  // ------------------------------------------------------------ setup
  rnd() { // small generator of its own: the scene never touches the game's random numbers
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
    return (this.seed >>> 0) / 4294967296;
  }

  filler(col) {
    const x = this.rnd();
    if (x < 0.05) return 'fire';
    if (x < 0.11 && col > 0) return 'wild';
    return BASE_IDS[(this.rnd() * BASE_IDS.length) | 0];
  }

  randomGrid() {
    for (let c = 0; c < MAX_COLS; c++) {
      const reel = this.reels[c];
      for (let i = 0; i < MAX_ROWS + 2; i++) reel.strip[i] = BASE_IDS[(this.rnd() * BASE_IDS.length) | 0];
      reel.p = 0; reel.on = false; reel.speed = 0;
    }
  }

  setStage(si) {
    this.si = clamp(si | 0, 0, STAGES.length - 1);
    this.cols = STAGES[this.si].cols;
    this.rows = STAGES[this.si].rows;
  }

  resize(cssW, cssH, dpr = 1) {
    this.W = Math.max(160, cssW || 0); this.H = Math.max(100, cssH || 0); this.dpr = dpr > 0 ? dpr : 1; // never smaller than a thumbnail: the layout needs some room
    const w = Math.round(this.W * this.dpr); const h = Math.round(this.H * this.dpr);
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.rebuild();
  }

  // Paints the still layers and the small sprites for this size and stage.
  rebuild() {
    const key = `${this.W}|${this.H}|${this.dpr}|${this.si}`;
    const C = this.cache;
    if (C.key === key) return;
    C.key = key;
    C.text.clear();
    const dpr = this.dpr;
    const L = this.L = computeLayout(this.W, this.H, this.si);
    const u = L.u;
    C.back = drawBack(L, dpr);
    C.front = drawFront(L, dpr);

    // reel symbols: crisp, and smeared for the spin
    const cellPx = Math.max(8, Math.round(L.cell * dpr));
    if (C.symKey !== `${cellPx}`) {
      C.symKey = `${cellPx}`;
      C.cellPx = cellPx;
      C.sym = {}; C.blur = {};
      for (const id of Object.keys(this.sprites)) {
        const img = this.sprites[id];
        const s = cellPx * 0.84; const o = (cellPx - s) / 2;
        const a = makeCanvas(cellPx, cellPx);
        const ac = a.getContext('2d');
        ac.shadowColor = 'rgba(46,16,104,0.4)';
        ac.shadowBlur = cellPx * 0.06;
        ac.shadowOffsetY = cellPx * 0.035;
        ac.drawImage(img, o, o, s, s);
        C.sym[id] = a;
        const bh = Math.round(cellPx * 1.7);
        const b = makeCanvas(cellPx, bh);
        const bc = b.getContext('2d');
        const n = Math.max(16, Math.min(48, Math.round(cellPx * 0.7 / 2.5))); // a copy every 2.5 pixels: no banding
        bc.globalAlpha = Math.min(0.2, 2.6 / n);
        for (let k = 0; k < n; k++) bc.drawImage(img, o, (bh - s) / 2 + (k / (n - 1) - 0.5) * cellPx * 0.7, s, s);
        C.blur[id] = b;
      }
      // the gold tile behind a winning symbol
      const tp = Math.round(cellPx * 1.3);
      const tile = makeCanvas(tp, tp);
      const tc = tile.getContext('2d');
      const ts = cellPx * 0.93; const to = (tp - ts) / 2;
      tc.shadowColor = 'rgba(255,170,0,0.95)';
      tc.shadowBlur = cellPx * 0.12;
      rr(tc, to, to, ts, ts, cellPx * 0.16);
      const tg = tc.createRadialGradient(tp / 2, tp / 2, 0, tp / 2, tp / 2, ts * 0.72);
      tg.addColorStop(0, '#fffde6');
      tg.addColorStop(0.6, '#ffe45c');
      tg.addColorStop(1, '#ffb41c');
      tc.fillStyle = tg;
      tc.fill();
      tc.shadowColor = 'transparent';
      tc.lineWidth = Math.max(2, cellPx * 0.05);
      tc.strokeStyle = '#ff8a00';
      tc.stroke();
      rr(tc, to + tc.lineWidth, to + tc.lineWidth, ts - tc.lineWidth * 2, ts - tc.lineWidth * 2, cellPx * 0.13);
      tc.lineWidth = Math.max(1, cellPx * 0.02);
      tc.strokeStyle = 'rgba(255,255,255,0.9)';
      tc.stroke();
      C.tile = tile;
      C.fireGlow = glowSprite(Math.round(cellPx * 1.6), [[0, 'rgba(255,230,90,0.95)'], [0.35, 'rgba(255,120,10,0.7)'], [1, 'rgba(255,40,0,0)']]);
    }

    // bulbs, coins, glows
    const bPx = Math.max(3, Math.round(1.12 * u * dpr));
    C.bulb = {};
    for (const [name, [color, hot]] of Object.entries(BULB_COLORS)) C.bulb[name] = bulbSprite(bPx, color, hot);
    C.fx = {
      coin: coinSprite(Math.max(4, Math.round(2.3 * u * dpr))),
      spark: glowSprite(Math.max(8, Math.round(3 * u * dpr)), [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,240,150,0.9)'], [0.6, 'rgba(255,180,40,0.3)'], [1, 'rgba(255,150,0,0)']]),
      ember: glowSprite(Math.max(8, Math.round(3 * u * dpr)), [[0, 'rgba(255,240,170,1)'], [0.3, 'rgba(255,130,20,0.85)'], [1, 'rgba(255,30,0,0)']]),
      puff: glowSprite(Math.max(16, Math.round(12 * u * dpr)), [[0, 'rgba(255,255,255,0.95)'], [0.5, 'rgba(255,235,255,0.55)'], [1, 'rgba(255,220,255,0)']]),
    };
    // gradients (in a unit circle) for the shade and the sunburst behind a banner
    const mc = this.ctx;
    C.shade = mc.createRadialGradient(0, 0, 0, 0, 0, 1);
    C.shade.addColorStop(0, 'rgba(16,2,44,0.6)');
    C.shade.addColorStop(0.55, 'rgba(16,2,44,0.38)');
    C.shade.addColorStop(1, 'rgba(16,2,44,0)');
    C.rays = mc.createRadialGradient(0, 0, 0, 0, 0, 1);
    C.rays.addColorStop(0, 'rgba(255,236,150,0.42)');
    C.rays.addColorStop(0.5, 'rgba(255,220,110,0.2)');
    C.rays.addColorStop(1, 'rgba(255,200,80,0)');

    // lever knob and hub
    const kr = L.lever.r * 1.25;
    const knob = makeCanvas((kr * 2 + 4) * dpr, (kr * 2 + 4) * dpr);
    const kc = knob.getContext('2d');
    kc.scale(dpr, dpr);
    ball(kc, kr + 2, kr + 2, kr, ['#ffb3c0', '#ff2450', '#8a0027'], Math.max(1.2, 0.42 * u));
    C.knob = knob;
    const hr = 2.7 * u;
    const hub = makeCanvas((hr * 2 + 4) * dpr, (hr * 2 + 4) * dpr);
    const hc = hub.getContext('2d');
    hc.scale(dpr, dpr);
    const metalBall = LOOKS[this.si].metal === 'chrome' ? ['#ffffff', '#b4bfdc', '#4d5879'] : LOOKS[this.si].metal === 'gold' ? ['#fffbdc', '#f7b51c', '#9c5b00'] : ['#fff1e0', '#e2853f', '#7c3511'];
    ball(hc, hr + 2, hr + 2, hr, metalBall, Math.max(1.2, 0.42 * u));
    C.hub = hub;
    C.hubR = hr;

    // the red-hot inner edge of the window in a MELTDOWN
    const hw = Math.max(2, Math.round(L.win.w * dpr / 2)); const hh = Math.max(2, Math.round(L.win.h * dpr / 2));
    const heat = makeCanvas(hw, hh);
    const qc = heat.getContext('2d');
    const edge = Math.min(hw, hh) * 0.3;
    const strip = (x0, y0, x1, y1, x, y, w, h) => {
      const g = qc.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, 'rgba(255,70,0,0.62)');
      g.addColorStop(0.5, 'rgba(255,120,0,0.18)');
      g.addColorStop(1, 'rgba(255,140,0,0)');
      qc.fillStyle = g;
      qc.fillRect(x, y, w, h);
    };
    strip(0, 0, 0, edge, 0, 0, hw, edge);
    strip(0, hh, 0, hh - edge * 1.4, 0, hh - edge * 1.4, hw, edge * 1.4);
    strip(0, 0, edge, 0, 0, 0, edge, hh);
    strip(hw, 0, hw - edge, 0, hw - edge, 0, edge, hh);
    C.heat = heat;

    // the hot plate that replaces the name plate in a MELTDOWN
    const p = L.plate;
    const hp = makeCanvas((p.w + 4) * dpr, (p.h + 4) * dpr);
    const pc = hp.getContext('2d');
    pc.scale(dpr, dpr);
    rr(pc, 2, 2, p.w, p.h, p.h / 2);
    pc.fillStyle = grad(pc, 0, 2, 0, 2 + p.h, ['#fff0a0', '#ffb01c', '#ff5a0a', '#ffd23a'], [0, 0.3, 0.75, 1]);
    pc.fill();
    pc.strokeStyle = INK; pc.lineWidth = Math.max(1.2, 0.42 * u); pc.stroke();
    const pi = 0.8 * u;
    rr(pc, 2 + pi, 2 + pi, p.w - 2 * pi, p.h - 2 * pi, (p.h - 2 * pi) / 2);
    pc.fillStyle = grad(pc, 0, 2, 0, 2 + p.h, ['#2e0206', '#8a0f08']);
    pc.fill();
    pc.strokeStyle = 'rgba(40,0,0,0.8)'; pc.lineWidth = Math.max(1, 0.2 * u); pc.stroke();
    C.hotPlate = hp;

    // flames behind the cabinet: [x, y, width, height, lean] in pixels, plus a phase
    const F = this.flames = [];
    const m = L.marquee; const b = L.body;
    const add = (x, y, w, h, lean) => F.push({ x, y, w, h: Math.min(h, y - 0.6 * u), lean, ph: this.rnd() * 6.283, f: 5 + this.rnd() * 4 });
    for (const side of [-1, 1]) {
      const edgeX = side < 0 ? b.x : b.x + b.w;
      // a wall of fire up each side
      const yLow = L.floorY - 3 * u; const yHigh = b.y + 9 * u;
      const ns = Math.max(3, Math.round((yLow - yHigh) / (5.5 * u)));
      for (let i = 0; i <= ns; i++) add(edgeX + side * 0.6 * u, yLow - (yLow - yHigh) * (i / ns), 10.5 * u, (15 + 4 * ((i * 7) % 3)) * u, side * (3 + (i % 2) * 1.6) * u);
      // the shoulders next to the marquee
      const inner = side < 0 ? m.x : m.x + m.w;
      const span = Math.abs(edgeX - inner);
      const n = Math.max(1, Math.round(span / (5 * u)));
      for (let i = 0; i < n; i++) add(edgeX - side * (1.5 * u + (span - 1.5 * u) * (i + 0.5) / n), b.y + 5 * u, 9.5 * u, (18 - 3 * (i % 2)) * u, side * 1.6 * u);
    }
    const nt = Math.max(3, Math.round((m.w - 8 * u) / (6 * u)));
    for (let i = 0; i < nt; i++) add(m.x + 4 * u + (m.w - 8 * u) * (i / (nt - 1)), m.y + m.arch + 3 * u, 9.5 * u, (14 - 2.5 * (i % 2)) * u, 0);
    this.grads = new Map();
  }

  // A gold lettering gradient for glyphs `h` pixels tall, centred on y = 0 (kept per height).
  gold(h) {
    const key = Math.max(1, Math.round(h));
    let g = this.grads.get(key);
    if (!g) {
      if (this.grads.size > 120) this.grads.clear();
      g = grad(this.ctx, 0, -key / 2, 0, key / 2, ['#fffde4', '#ffe75e', '#ffb81c', '#ff9a0a'], [0, 0.45, 0.55, 1]);
      this.grads.set(key, g);
    }
    return g;
  }

  // ------------------------------------------------------------ state from the game
  sync(game) {
    this.setStage(game.up.stage);
    this.rebuild();
    const grid = game.spin ? game.spin.grid : null;
    if (grid) this.setGrid(grid); else if (this.shownStage !== this.si) this.randomGrid();
    this.shownStage = this.si;
    for (const r of this.reels) { r.on = false; r.p = 0; r.speed = 0; }
    this.spinning = false;
    this.pot = this.potShown = game.pot;
    const on = game.melt.left > 0 || !!(game.spin && game.spin.free);
    this.melt.on = on; this.melt.heat = on ? 1 : 0; this.melt.left = game.melt.left; this.melt.mult = on ? game.melt.mult : 1; this.melt.bump = 0;
    this.winMask.fill(0); this.fireMask.fill(0); this.hl = 0; this.winCells = 0; this.fireT = 9;
    this.banner.on = false; this.popup.t = 9;
    for (const t of this.tags) t.t = 9;
    this.parts.clear();
    this.fountain.t = 0; this.rain.t = 0;
    this.shake = 0; this.flash = 0; this.grow = 1; this.winT = 0; this.bigT = 0; this.potFlash = 0;
    this.lever.phi = 0; this.lever.state = 0;
    this.mood = on ? 'melt' : 'calm';
  }

  setGrid(grid) {
    for (let c = 0; c < this.cols && c < grid.length; c++) {
      const reel = this.reels[c];
      for (let r = 0; r < this.rows; r++) reel.strip[r + 1] = grid[c][r];
    }
  }

  handle(events, game) {
    let from = 0;
    if (events.length > 80) { // a long jump in time (tests, a frozen tab): only the end of it is worth showing
      this.sync(game);
      from = events.length - 6;
    } else if (game.up.stage !== this.si && !events.some((e) => e.type === 'stage')) this.sync(game);
    for (let i = from; i < events.length; i++) {
      const e = events[i];
      switch (e.type) {
        case 'spin_start': this.onSpinStart(e); break;
        case 'spin_end': this.onSpinEnd(e); break;
        case 'melt_start': this.onMeltStart(e); break;
        case 'melt_more':
          this.tag(2, `+${e.add} SPINS`, '#ff5a0a');
          this.melt.bump = 1;
          break;
        case 'melt_end': this.onMeltEnd(e); break;
        case 'stage': if (from === 0) this.onStage(e); break;
        default:
      }
    }
    this.pot = game.pot;
    if (this.pot < this.potShown) this.potShown = this.pot; // paid out: drop at once
    if (game.melt.left > 0) {
      if (game.melt.left !== this.melt.left && this.melt.on) this.melt.bump = Math.max(this.melt.bump, 0.6);
      this.melt.on = true; this.melt.mult = game.melt.mult;
    } else if (this.melt.on && !(game.spin && game.spin.free)) this.melt.on = false;
    this.melt.left = game.melt.left;
  }

  onSpinStart(e) {
    const { cols, rows } = this;
    if (e.grid.length !== cols || e.grid[0].length !== rows) return;
    const dur = Math.max(0.05, e.dur);
    const gapT = cols > 1 ? Math.min(0.14, (dur * 0.45) / (cols - 1)) : 0;
    for (let c = 0; c < cols; c++) {
      const reel = this.reels[c];
      const T = dur - (cols - 1 - c) * gapT;
      const Lt = Math.min(0.24, T * 0.5); // the landing: slows down, overshoots, settles
      const tA = T - Lt;
      const ramp = Math.min(0.1, tA * 0.3);
      const k = tA - ramp / 2 + Lt / 4.7; // seconds of full speed the whole spin is worth
      const P0 = clamp(Math.round(REEL_SPEED * k), rows + 2, STRIP - rows - 3);
      const v = P0 / k;
      // the symbols on show now move to the far end of the strip; the result waits at the near end
      const s = reel.strip;
      for (let i = rows + 1; i >= 0; i--) s[P0 + i] = s[i];
      for (let r = 0; r < rows; r++) s[r + 1] = e.grid[c][r];
      s[0] = this.filler(c);
      for (let i = rows + 1; i < P0; i++) s[i] = this.filler(c);
      reel.P0 = P0; reel.T = T; reel.L = Lt; reel.v = v; reel.D = (v * Lt) / 4.7; reel.ramp = ramp;
      reel.t = 0; reel.p = P0; reel.on = true; reel.speed = 0;
    }
    this.spinning = true;
    this.hl = 0; this.winCells = 0; this.fireT = 9;
    this.pressLever();
  }

  onSpinEnd(e) {
    for (let c = 0; c < this.cols; c++) {
      const reel = this.reels[c];
      if (reel.on && reel.t < reel.T - 0.05) reel.t = reel.T - 0.05; // late frame: let it settle, do not replay the landing
    }
    this.spinning = false;
    const { cols, rows, L } = this;
    if (e.grid.length !== cols || e.grid[0].length !== rows) return;
    this.setGrid(e.grid);
    this.winMask.fill(0); this.fireMask.fill(0);
    let n = 0;
    for (const w of e.wins) for (const [c, r] of w.cells) { if (!this.winMask[c * MAX_ROWS + r]) n++; this.winMask[c * MAX_ROWS + r] = 1; }
    this.winCells = n;
    this.hl = n > 0 ? 1 : 0; this.hlT = 0;
    this.fireN = 0;
    if (e.fires > 0) {
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) if (e.grid[c][r] === 'fire') { this.fireMask[c * MAX_ROWS + r] = 1; this.fireN++; }
      this.fireT = 0;
      if (e.fires >= 3) this.fireBurst();
    }
    const u = L.u;
    const wcx = L.win.x + L.win.w / 2; const wcy = L.win.y + L.win.h / 2;
    let showed = false;
    if (e.jackpot > 0) {
      showed = this.showBanner('jackpot', fmt(e.jackpot), 'ice');
      this.potFlash = 1.6;
      this.startFountain(2.6, 75); this.startRain(2.6, 55);
      this.shake = Math.max(this.shake, 2 * u); this.bigT = 3.5;
      for (let i = 0; i < 40; i++) this.spark(L.cx + (this.rnd() - 0.5) * L.marquee.w, L.marquee.y + L.marquee.h * this.rnd(), 60 * u);
    }
    if (e.tier === 'insane') {
      showed = this.showBanner('insane', `+${amount(e.total)}`, 'white') || showed;
      this.startFountain(2.2, 70); this.startRain(2.2, 60);
      this.shake = Math.max(this.shake, 2.3 * u); this.bigT = Math.max(this.bigT, 3.2);
    } else if (e.tier === 'mega') {
      showed = this.showBanner('mega', `+${amount(e.total)}`, 'white') || showed;
      this.startFountain(1.3, 55);
      this.shake = Math.max(this.shake, 1.3 * u); this.bigT = Math.max(this.bigT, 2.6);
    } else if (e.tier === 'big') {
      showed = this.showBanner('big', `+${amount(e.total)}`, 'white') || showed;
      for (let i = 0; i < 26; i++) this.coin(wcx + (this.rnd() - 0.5) * L.win.w * 0.5, wcy, (this.rnd() - 0.5) * 110 * u, -(40 + this.rnd() * 70) * u);
      this.shake = Math.max(this.shake, 0.6 * u); this.bigT = Math.max(this.bigT, 2);
    } else if (e.tier === 'win') {
      // a few coins hop out of the winning symbols
      const want = Math.min(6, 2 + n);
      let left = want;
      for (let c = 0; c < cols && left > 0; c++) for (let r = 0; r < rows && left > 0; r++) {
        if (!this.winMask[c * MAX_ROWS + r] || this.rnd() > want / n) continue;
        this.coin(L.reelX(c) + L.cell / 2, L.rowY(r) + L.cell / 2, (this.rnd() - 0.5) * 50 * u, -(45 + this.rnd() * 35) * u);
        left--;
      }
      this.winT = 0.55;
    }
    if (e.total > 0 && !showed) { this.popup.t = 0; this.popup.text = `+${amount(e.total)}`; }
    if (e.lucky > 0) this.tag(0, `LUCKY 7TH ${multText(e.lucky)}`, '#12a84a');
    if (e.refund > 0) this.tag(1, 'REFUND', '#2a7bf0');
  }

  onMeltStart(e) {
    this.melt.on = true; this.melt.left = e.spins; this.melt.mult = e.mult; this.melt.bump = 1;
    this.showBanner('melt', `${e.spins} FREE SPINS ${multText(e.mult)}`, 'gold');
    this.shake = Math.max(this.shake, 1.6 * this.L.u);
    this.fireBurst();
  }

  onMeltEnd(e) {
    this.melt.on = false;
    if (e.total > 0) {
      if (!this.showBanner('meltend', `+${amount(e.total)}`, 'white')) this.tag(2, `MELTDOWN PAID +${amount(e.total)}`, '#ff5a0a');
      this.startFountain(0.9, 45);
      this.bigT = Math.max(this.bigT, 2);
    }
  }

  onStage(e) {
    this.setStage(e.stage);
    this.rebuild();
    this.randomGrid();
    this.shownStage = this.si;
    this.spinning = false;
    this.winMask.fill(0); this.fireMask.fill(0); this.hl = 0; this.winCells = 0; this.fireT = 9;
    this.grow = 0; this.flash = 1;
    const { L } = this; const u = L.u;
    this.shake = Math.max(this.shake, 1.2 * u);
    this.bigT = Math.max(this.bigT, 1.6);
    const b = L.body;
    for (let i = 0; i < 70; i++) {
      const a = this.rnd() * 6.283; const sp = (40 + this.rnd() * 90) * u;
      this.parts.spawn(CONFETTI, L.cx + Math.cos(a) * b.w * 0.3, b.y + b.h * 0.45 + Math.sin(a) * b.h * 0.3, Math.cos(a) * sp, Math.sin(a) * sp - 40 * u, 1.6 + this.rnd(), (1.6 + this.rnd() * 1.2) * u);
    }
    for (let i = 0; i < 40; i++) {
      const a = this.rnd() * 6.283;
      this.spark(L.cx + Math.cos(a) * b.w * 0.5, b.y + b.h * 0.5 + Math.sin(a) * b.h * 0.5, 70 * u);
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283;
      this.parts.spawn(PUFF, L.cx + Math.cos(a) * b.w * 0.5, b.y + b.h * 0.5 + Math.sin(a) * b.h * 0.5, Math.cos(a) * 30 * u, Math.sin(a) * 30 * u, 0.7, 9 * u);
    }
  }

  // ------------------------------------------------------------ effects
  // Returns false when a banner of the same or a higher rank is still up (no strobing at speed).
  showBanner(kind, sub, subStyle) {
    const def = BANNERS[kind];
    const b = this.banner;
    if (b.on && b.t < b.dur - 0.35 && def.rank <= b.rank) return false;
    const u = this.L.u;
    b.on = true; b.kind = kind; b.rank = def.rank; b.t = 0; b.dur = def.dur; b.rays = !!def.rays;
    b.title = this.text(def.text, def.size * u, def.style, true);
    b.sub = sub ? this.text(sub, def.size * u * (kind === 'melt' ? 0.42 : kind === 'meltend' ? 0.9 : 0.62), subStyle, false) : null;
    return true;
  }

  text(text, size, style, keep) {
    const key = `${text}|${Math.round(size * 10)}|${style}`;
    let s = this.cache.text.get(key);
    if (!s) {
      s = textSprite(text, size, style, this.dpr);
      if (keep) this.cache.text.set(key, s); // only the fixed titles are kept; amounts are made per banner
    }
    return s;
  }

  tag(slot, text, bg) {
    const t = this.tags[slot];
    t.t = 0; t.text = text; t.bg = bg; t.slot = slot;
  }

  coin(x, y, vx, vy) { this.parts.spawn(COIN, x, y, vx, vy, 3, 2.3 * this.L.u); }

  spark(x, y, speed) {
    const a = this.rnd() * 6.283; const s = speed * (0.3 + this.rnd() * 0.7);
    this.parts.spawn(SPARK, x, y, Math.cos(a) * s, Math.sin(a) * s - speed * 0.2, 0.5 + this.rnd() * 0.6, (1.4 + this.rnd() * 1.6) * this.L.u);
  }

  fireBurst() {
    const { L } = this; const u = L.u;
    for (let c = 0; c < this.cols; c++) for (let r = 0; r < this.rows; r++) {
      if (!this.fireMask[c * MAX_ROWS + r]) continue;
      for (let i = 0; i < 7; i++) {
        this.parts.spawn(EMBER, L.reelX(c) + L.cell * (0.2 + 0.6 * this.rnd()), L.rowY(r) + L.cell * (0.3 + 0.5 * this.rnd()), (this.rnd() - 0.5) * 40 * u, -(20 + this.rnd() * 50) * u, 0.7 + this.rnd() * 0.7, (1.5 + this.rnd() * 1.5) * u);
      }
    }
  }

  startFountain(t, rate) {
    const f = this.fountain;
    f.rate = f.t > 0 ? Math.max(f.rate, rate) : rate;
    f.t = Math.max(f.t, t);
  }

  startRain(t, rate) { this.rain.t = Math.max(this.rain.t, t); this.rain.rate = rate; }

  pressLever() {
    const l = this.lever;
    if (l.state === 1 || l.state === 2) return;
    l.state = 1;
  }

  hitLever(x, y) {
    const { lever: v, u } = this.L;
    return x >= v.hx - 6 * u && x <= v.hx + 8 * u && y >= v.hy - v.len - v.r - 3 * u && y <= v.hy + v.len * 0.8 + v.r + 2 * u;
  }

  // ------------------------------------------------------------ time
  update(dt) {
    dt = Math.min(0.1, Math.max(0, dt));
    this.t += dt;
    const { L } = this; const u = L.u;
    // reels
    for (let c = 0; c < this.cols; c++) {
      const reel = this.reels[c];
      if (!reel.on) { reel.speed = 0; continue; }
      const before = reel.p;
      reel.t += dt;
      const t = reel.t; const tA = reel.T - reel.L;
      if (t >= reel.T) { reel.p = 0; reel.on = false; } else if (t < reel.ramp) reel.p = reel.P0 - (reel.v * t * t) / (2 * reel.ramp);
      else if (t < tA) reel.p = reel.P0 - reel.v * (t - reel.ramp / 2);
      else reel.p = reel.D * (1 - easeOutBack((t - tA) / reel.L));
      reel.speed = dt > 0 ? Math.abs(reel.p - before) / dt : 0;
    }
    // the pot counts up
    if (this.potShown < this.pot) {
      this.potShown += (this.pot - this.potShown) * Math.min(1, dt * 7);
      if (this.pot - this.potShown < Math.max(1e-9, this.pot * 1e-4)) this.potShown = this.pot;
    }
    this.potFlash = Math.max(0, this.potFlash - dt);
    // win highlight: stays for a while, then lets go
    if (this.hl > 0) {
      this.hlT += dt;
      if (this.hlT > 2.4) this.hl = Math.max(0, this.hl - dt * 2.2);
    }
    this.fireT += dt;
    // meltdown heat
    const m = this.melt;
    m.heat += ((m.on ? 1 : 0) - m.heat) * Math.min(1, dt * (m.on ? 5 : 2.5));
    if (!m.on && m.heat < 0.01) m.heat = 0;
    m.bump = Math.max(0, m.bump - dt * 3);
    if (m.heat > 0.3) {
      this.emberAcc += dt * 26 * m.heat;
      while (this.emberAcc >= 1) {
        this.emberAcc -= 1;
        const side = this.rnd();
        const x = side < 0.6 ? L.frame.x + this.rnd() * L.frame.w : (side < 0.8 ? L.body.x : L.body.x + L.body.w) + (this.rnd() - 0.5) * 4 * u;
        const y = side < 0.6 ? L.frame.y + L.frame.h * (0.1 + 0.9 * this.rnd()) : L.body.y + L.body.h * this.rnd();
        this.parts.spawn(EMBER, x, y, (this.rnd() - 0.5) * 14 * u, -(14 + this.rnd() * 34) * u, 0.8 + this.rnd() * 0.9, (0.8 + this.rnd() * 1.3) * u);
      }
    }
    // banner, popup, tags
    const b = this.banner;
    if (b.on) { b.t += dt; if (b.t >= b.dur) { b.on = false; b.title = b.sub = null; } }
    this.popup.t += dt;
    for (const t of this.tags) t.t += dt;
    // lever
    const l = this.lever;
    if (l.state === 1) { l.phi += dt / 0.11; if (l.phi >= 1) { l.phi = 1; l.state = 2; l.t = 0.05; } } else if (l.state === 2) { l.t -= dt; if (l.t <= 0) { l.state = 3; l.t = 0; } } else if (l.state === 3) {
      l.t += dt / 0.4;
      if (l.t >= 1) { l.state = 0; l.phi = 0; } else l.phi = 1 - easeOutBack(l.t, 1.3);
    }
    // fountains and confetti rain
    const f = this.fountain;
    if (f.t > 0) {
      f.t -= dt; f.acc += dt * f.rate;
      const tx = L.cx; const ty = L.base.y + L.base.h * 0.4;
      while (f.acc >= 1) { f.acc -= 1; this.coin(tx + (this.rnd() - 0.5) * 20 * u, ty, (this.rnd() - 0.5) * 120 * u, -(110 + this.rnd() * 70) * u); }
    }
    const r = this.rain;
    if (r.t > 0) {
      r.t -= dt; r.acc += dt * r.rate;
      while (r.acc >= 1) {
        r.acc -= 1;
        this.parts.spawn(CONFETTI, this.rnd() * this.W, -2 * u, (this.rnd() - 0.5) * 30 * u, (20 + this.rnd() * 40) * u, 2.6 + this.rnd(), (1.6 + this.rnd() * 1.3) * u);
      }
    }
    this.parts.update(dt, 230 * u, this.H);
    this.shake *= Math.exp(-dt * 5.5);
    if (this.shake < 0.05) this.shake = 0;
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.grow = Math.min(1, this.grow + dt / 0.6);
    this.winT = Math.max(0, this.winT - dt);
    this.bigT = Math.max(0, this.bigT - dt);
    this.mood = m.on ? 'melt' : this.bigT > 0 ? 'big' : this.winT > 0 ? 'win' : 'calm';
  }

  // ------------------------------------------------------------ drawing
  draw() {
    const { ctx, dpr, L } = this;
    const C = this.cache;
    if (!C.back) return;
    const u = L.u; const t = this.t;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // shake and the growth pop of a new machine
    // whole device pixels, so the still layers stay plain copies while it shakes
    const sx = this.shake ? Math.round(Math.sin(t * 71) * this.shake * dpr) / dpr : 0;
    const sy = this.shake ? Math.round(Math.cos(t * 59) * this.shake * 0.8 * dpr) / dpr : 0;
    const gs = this.grow < 1 ? 0.84 + 0.16 * easeOutBack(this.grow, 2.6) : 1;
    const px = L.cx; const py = L.floorY;
    ctx.setTransform(dpr * gs, 0, 0, dpr * gs, dpr * (px - px * gs + sx), dpr * (py - py * gs + sy));

    const heat = this.melt.heat;
    if (heat > 0) this.drawFlames(ctx, heat);
    ctx.drawImage(C.back, 0, 0, C.back.width / dpr, C.back.height / dpr);
    this.drawReels(ctx, heat);
    ctx.drawImage(C.front, 0, 0, C.front.width / dpr, C.front.height / dpr);
    if (heat > 0) { // red-hot: tint what is drawn so far
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(255,50,0,${(0.13 + 0.05 * Math.sin(t * 6)) * heat})`;
      ctx.fillRect(-this.W, -this.H, this.W * 3, this.H * 3);
      ctx.globalCompositeOperation = 'source-over';
    }
    this.drawBulbs(ctx, heat);
    this.drawPot(ctx);
    if (heat > 0.02) this.drawCounter(ctx, heat);
    this.drawLever(ctx);
    if (this.flash > 0) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(255,255,255,${this.flash * 0.85})`;
      ctx.fillRect(-this.W, -this.H, this.W * 3, this.H * 3);
      ctx.globalCompositeOperation = 'source-over';
    }
    // overlays do not grow with the machine, but they shake with it
    ctx.setTransform(dpr, 0, 0, dpr, dpr * sx, dpr * sy);
    this.parts.draw(ctx, C.fx);
    this.drawBanner(ctx);
    this.drawPopup(ctx);
    this.drawTags(ctx);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  drawReels(ctx, heat) {
    const { L, rows, cols } = this;
    const C = this.cache;
    const { win, cell } = L;
    const t = this.t;
    const dpr = this.dpr;
    const snap = (v) => Math.round(v * dpr) / dpr; // whole device pixels: a plain copy, no resampling
    const size = C.cellPx / dpr;
    ctx.save();
    ctx.beginPath();
    ctx.rect(snap(win.x), snap(win.y), snap(win.x + win.w) - snap(win.x), snap(win.y + win.h) - snap(win.y));
    ctx.clip();
    const top = win.y + L.peek * cell;
    for (let c = 0; c < cols; c++) {
      const reel = this.reels[c];
      const x = snap(L.reelX(c) + (cell - size) / 2);
      const p = reel.on ? reel.p : 0;
      const k = clamp((reel.speed - 4) / 9, 0, 1); // how smeared
      const i0 = Math.max(-1, Math.floor(p) - 1);
      const i1 = Math.min(STRIP - 2, Math.ceil(p) + rows);
      for (let i = i0; i <= i1; i++) {
        const y = top + (i - p) * cell;
        if (y >= win.y + win.h || y + cell <= win.y) continue;
        const id = reel.strip[i + 1];
        if (k < 1 && C.sym[id]) {
          ctx.globalAlpha = 1 - k;
          ctx.drawImage(C.sym[id], x, reel.on ? y : snap(y), size, size);
        }
        if (k > 0 && C.blur[id]) {
          ctx.globalAlpha = k;
          ctx.drawImage(C.blur[id], x, y - cell * 0.35, size, C.blur[id].height / dpr);
        }
      }
    }
    ctx.globalAlpha = 1;
    // FIRE that just landed flares up
    if (this.fireT < 1 && this.fireN > 0) {
      const f = this.fireT;
      const a = (1 - f) * (this.fireN >= 3 ? 1 : 0.7);
      const pop = 1 + 0.28 * Math.sin(Math.PI * Math.min(1, f / 0.45)) * (this.fireN >= 3 ? 1.3 : 1);
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        if (!this.fireMask[c * MAX_ROWS + r]) continue;
        const x = L.reelX(c) + cell / 2; const y = L.rowY(r) + cell / 2;
        const gr = cell * (0.75 + 0.5 * f);
        ctx.globalAlpha = a;
        ctx.drawImage(C.fireGlow, x - gr, y - gr, gr * 2, gr * 2);
        ctx.globalAlpha = 1;
        ctx.drawImage(C.sym.fire, x - cell * pop / 2, y - cell * pop / 2 - cell * (pop - 1) * 0.3, cell * pop, cell * pop);
      }
    }
    // the win: everything else dims, the winners sit on pulsing gold tiles
    if (this.hl > 0 && this.winCells > 0) {
      const hl = this.hl;
      ctx.fillStyle = `rgba(24,6,60,${0.5 * hl})`;
      ctx.fillRect(win.x, win.y, win.w, win.h);
      const beat = 0.5 + 0.5 * Math.sin(this.hlT * 9);
      const pop = this.hlT < 0.25 ? easeOutBack(this.hlT / 0.25, 3) : 1;
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        if (!this.winMask[c * MAX_ROWS + r]) continue;
        const x = L.reelX(c) + cell / 2; const y = L.rowY(r) + cell / 2;
        const ts = cell * 1.3 * (0.97 + 0.03 * beat) * (0.8 + 0.2 * pop);
        ctx.globalAlpha = hl;
        ctx.drawImage(C.tile, x - ts / 2, y - ts / 2, ts, ts);
        const id = this.reels[c].strip[r + 1];
        const s = cell * (1 + 0.07 * Math.sin(this.hlT * 9 + c * 0.9)) * pop;
        if (C.sym[id]) ctx.drawImage(C.sym[id], x - s / 2, y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    }
    if (heat > 0) {
      ctx.globalAlpha = heat * (0.8 + 0.2 * Math.sin(t * 7.3));
      ctx.drawImage(C.heat, win.x, win.y, win.w, win.h);
      ctx.globalAlpha = heat * 0.92;
      // small flames licking up from the bottom edge
      const n = Math.max(5, Math.round(win.w / Math.min(cell * 0.3, 7 * L.u)));
      const y = win.y + win.h;
      const w = (win.w / n) * 1.7;
      const hmax = Math.min(cell * 0.3, 8 * L.u);
      for (let layer = 0; layer < 3; layer++) {
        ctx.fillStyle = FLAME[layer];
        ctx.beginPath();
        const sc = FLAME_SCALE[layer];
        for (let i = 0; i < n; i++) {
          const h = hmax * (0.55 + 0.45 * Math.abs(Math.sin(t * (6 + (i % 3)) + i * 1.9))) * sc[1];
          flame(ctx, win.x + (i + 0.5) * (win.w / n), y, w * sc[0], h, Math.sin(t * 4.3 + i * 2.2) * w * 0.25);
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  drawFlames(ctx, heat) {
    const t = this.t;
    const u = this.L.u;
    ctx.globalAlpha = Math.min(1, heat * 1.2);
    for (let layer = 0; layer < 3; layer++) {
      const sc = FLAME_SCALE[layer];
      ctx.beginPath();
      for (const f of this.flames) {
        const h = f.h * heat * (0.6 + 0.4 * Math.abs(Math.sin(t * f.f * 0.6 + f.ph))) * (0.9 + 0.1 * Math.sin(t * 13 + f.ph * 3)) * sc[1];
        flame(ctx, f.x, f.y, f.w * sc[0], h, (f.lean + Math.sin(t * 3.1 + f.ph) * f.w * 0.3) * sc[1]);
      }
      if (layer === 0) { ctx.strokeStyle = '#8a0a18'; ctx.lineWidth = Math.max(2, 0.9 * u); ctx.lineJoin = 'round'; ctx.stroke(); }
      ctx.fillStyle = FLAME[layer];
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawBulbs(ctx, heat) {
    const { L } = this;
    const C = this.cache;
    const t = this.t;
    const colors = L.look.bulbs;
    const dpr = this.dpr;
    const party = this.banner.on || this.flash > 0 || this.potFlash > 0;
    const win = this.hl > 0 && this.hlT < 2.4;
    const melt = heat > 0.5;
    const bulbs = L.bulbs;
    for (let i = 0; i < bulbs.length; i++) {
      const b = bulbs[i];
      let a; let name = colors[i % colors.length];
      if (melt) { a = 0.55 + 0.45 * Math.sin(t * 17 + i * 2.4); name = i % 3 ? 'red' : 'warm'; } else if (party) { a = 0.5 + 0.5 * Math.sin(t * 15 + (i % 2) * Math.PI); name = PARTY[(i + ((t * 6) | 0)) % PARTY.length]; } else if (win) a = ((((t * 7) | 0) + i) & 1) ? 1 : 0.12;
      else if (this.spinning) { const w = Math.cos(6.283 * (i / 6 - t * 2.4)); a = w > 0 ? w * w : 0; } else { const w = Math.cos(6.283 * (i / 7 - t * 0.5)); a = 0.32 + (w > 0 ? 0.68 * w * w : 0); }
      if (a < 0.04) continue;
      ctx.globalAlpha = a > 1 ? 1 : a;
      const img = C.bulb[name];
      const s = img.width / dpr;
      ctx.drawImage(img, Math.round((b.x - s / 2) * dpr) / dpr, Math.round((b.y - s / 2) * dpr) / dpr, s, s);
    }
    ctx.globalAlpha = 1;
  }

  drawPot(ctx) {
    const { L } = this; const u = L.u;
    const { panel } = L;
    const text = fmt(this.potShown);
    let size = 7.6 * u;
    ctx.font = `${size}px ${HEAD}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const maxW = panel.w - 7 * u;
    const w0 = ctx.measureText(text).width;
    if (w0 > maxW) { size *= maxW / w0; ctx.font = `${size}px ${HEAD}`; }
    const box = textBox(ctx, '0123456789');
    const cy = panel.y + panel.h * 0.68;
    const flash = this.potFlash > 0 && ((this.t * 10) | 0) % 2 === 0;
    ctx.save();
    ctx.translate(L.cx, cy);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#150330';
    ctx.lineWidth = size * 0.2;
    ctx.strokeText(text, 0, box.base + size * 0.06);
    ctx.fillStyle = '#b5340c';
    ctx.fillText(text, 0, box.base + size * 0.08);
    ctx.fillStyle = flash ? '#ffffff' : this.gold(box.h);
    ctx.fillText(text, 0, box.base);
    ctx.restore();
  }

  // Draws lettering centred on (0,0) of the current transform. `fill` is a colour or 'gold'.
  label(ctx, text, size, fill, stroke = INK) {
    ctx.font = `${size}px ${HEAD}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    const box = textBox(ctx, text);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = size * 0.24;
    ctx.strokeText(text, 0, box.base + size * 0.05);
    ctx.fillStyle = fill === 'gold' ? this.gold(box.h) : fill;
    ctx.fillText(text, 0, box.base);
    return box;
  }

  drawCounter(ctx, heat) {
    const { L } = this; const u = L.u;
    const p = L.plate;
    const C = this.cache;
    const m = this.melt;
    ctx.globalAlpha = Math.min(1, heat * 1.5);
    ctx.drawImage(C.hotPlate, p.x - 2, p.y - 2, p.w + 4, p.h + 4);
    const mult = multText(m.mult);
    const rest = m.left > 1 ? `${m.left} FREE SPINS` : m.left === 1 ? '1 FREE SPIN' : 'LAST SPIN!';
    let size = 4.2 * u;
    ctx.font = `${size}px ${HEAD}`;
    const icon = 5 * u;
    const gapW = 2.4 * u;
    let wm = ctx.measureText(mult).width; let wr = ctx.measureText(rest).width;
    const maxW = p.w - 5 * u - icon;
    if (wm + gapW + wr > maxW) { const k = maxW / (wm + gapW + wr); size *= k; wm *= k; wr *= k; }
    const total = icon + 0.8 * u + wm + gapW + wr;
    const x0 = L.cx - total / 2;
    const cy = p.y + p.h / 2 + 0.1 * u;
    const pop = 1 + 0.25 * m.bump;
    if (C.sym.fire) ctx.drawImage(C.sym.fire, x0 - icon * 0.1, cy - icon * 0.62, icon * 1.15, icon * 1.15);
    ctx.save();
    ctx.translate(x0 + icon + 0.8 * u + wm / 2, cy);
    this.label(ctx, mult, size, '#ffe14a', '#2a0204');
    ctx.restore();
    ctx.save();
    ctx.translate(x0 + icon + 0.8 * u + wm + gapW + wr / 2, cy);
    ctx.scale(pop, pop);
    this.label(ctx, rest, size, '#ffffff', '#2a0204');
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  drawLever(ctx) {
    const { L } = this; const u = L.u;
    const C = this.cache;
    const v = L.lever;
    const ang = this.lever.phi * 2.35; // 0 = straight up, past 90 degrees = pulled down
    const bx = v.hx + Math.sin(ang) * 1.4 * u;
    const by = v.hy - Math.cos(ang) * v.len;
    const s = 1 + 0.18 * Math.sin(ang);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(v.hx, v.hy);
    ctx.lineTo(bx, by);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * u; ctx.stroke();
    ctx.strokeStyle = '#8f9bbb'; ctx.lineWidth = 1.7 * u; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(v.hx - 0.25 * u, v.hy);
    ctx.lineTo(bx - 0.25 * u, by);
    ctx.strokeStyle = '#e8eefc'; ctx.lineWidth = 0.9 * u; ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.3 * u; ctx.stroke();
    const hr = C.hubR + 2;
    ctx.drawImage(C.hub, v.hx - hr, v.hy - hr, hr * 2, hr * 2);
    const kr = (v.r + 1.6) * s;
    ctx.drawImage(C.knob, bx - kr, by - kr, kr * 2, kr * 2);
  }

  drawBanner(ctx) {
    const b = this.banner;
    if (!b.on || !b.title) return;
    const { L } = this; const u = L.u;
    const C = this.cache;
    const t = b.t;
    const inK = Math.min(1, t / 0.3);
    const out = t > b.dur - 0.4 ? (b.dur - t) / 0.4 : 1;
    const alpha = Math.min(1, inK * 3) * out;
    const wild = b.kind === 'insane' || b.kind === 'jackpot';
    const scale = easeOutBack(inK, 2.2) * (1 + (wild ? 0.05 : 0.03) * Math.sin(t * 9)) * (1 + (1 - out) * 0.15);
    const rot = Math.sin(t * 5.3) * (wild ? 0.045 : 0.02);
    const x = clamp(L.cx, 0, this.W);
    const subH = b.sub ? b.sub.h * 0.8 : 0;
    const y = L.win.y + L.win.h / 2 - subH / 2;
    const maxW = Math.min(this.W - 4 * u, 2 * (Math.min(x, this.W - x) - 2 * u));
    const fit = Math.min(1, maxW / b.title.w);
    ctx.globalAlpha = alpha * 0.9;
    const sw = b.title.w * fit * 1.25; const sh = (b.title.h + subH) * 1.9;
    ctx.save();
    ctx.translate(x, y + subH / 2);
    ctx.scale(sw / 2, sh / 2);
    ctx.fillStyle = C.shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    if (b.rays) {
      const r = Math.min(this.H * 0.75, 55 * u) * (0.6 + 0.4 * inK);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 0.9);
      ctx.scale(r, r);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.fillStyle = C.rays;
      ctx.beginPath();
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 6.2832; const half = 0.2244 * (i % 2 ? 0.42 : 0.6);
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 1, a - half, a + half);
        ctx.closePath();
      }
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale * fit, scale * fit);
    ctx.globalAlpha = alpha;
    ctx.drawImage(b.title.canvas, -b.title.w / 2, -b.title.h / 2, b.title.w, b.title.h);
    if (b.sub) {
      const k = Math.min(1, Math.max(0, (t - 0.12) / 0.25));
      const ss = easeOutBack(k, 2) * Math.min(1, (maxW / fit) / b.sub.w);
      ctx.translate(0, b.title.h / 2 + b.sub.h * 0.36);
      ctx.scale(ss, ss);
      ctx.drawImage(b.sub.canvas, -b.sub.w / 2, -b.sub.h / 2, b.sub.w, b.sub.h);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  drawPopup(ctx) {
    const p = this.popup;
    if (p.t >= p.dur) return;
    const { L } = this; const u = L.u;
    const k = p.t / p.dur;
    const size = 7.2 * u;
    const s = easeOutBack(Math.min(1, p.t / 0.18), 2.5);
    ctx.save();
    ctx.globalAlpha = k > 0.72 ? (1 - k) / 0.28 : 1;
    ctx.translate(L.cx, L.win.y + L.win.h - 4.6 * u - easeOutCubic(k) * 5 * u);
    ctx.scale(s, s);
    this.label(ctx, p.text, size, 'gold');
    ctx.restore();
  }

  drawTags(ctx) {
    const { L } = this; const u = L.u;
    for (const g of this.tags) {
      if (g.t >= g.dur) continue;
      const k = g.t / g.dur;
      const size = 3.1 * u;
      ctx.font = `${size}px ${HEAD}`;
      const w = ctx.measureText(g.text).width + 3.6 * u;
      const h = 5.2 * u;
      const s = easeOutBack(Math.min(1, g.t / 0.2), 2.5);
      const rise = easeOutCubic(k) * 2.5 * u;
      const y = g.slot === 1 ? L.win.y + L.win.h - 4.4 * u - rise : L.win.y + (3.6 + g.slot * 3) * u - rise * 0.4;
      ctx.save();
      ctx.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
      ctx.translate(L.cx, y);
      ctx.scale(s, s);
      rr(ctx, -w / 2, -h / 2, w, h, h / 2);
      ctx.fillStyle = g.bg;
      ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.2, 0.5 * u); ctx.stroke();
      rr(ctx, -w / 2 + 0.6 * u, -h / 2 + 0.5 * u, w - 1.2 * u, h * 0.4, h * 0.2);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fill();
      ctx.translate(0, 0.1 * u);
      this.label(ctx, g.text, size, '#ffffff', 'rgba(20,4,50,0.85)');
      ctx.restore();
    }
  }
}

const FLAME = ['#ff2e14', '#ff8f0a', '#ffe452'];
const FLAME_SCALE = [[1, 1], [0.66, 0.7], [0.36, 0.42]];
const PARTY = ['warm', 'pink', 'cyan', 'lime', 'white'];

// Adds one flame tongue to the current path: base centred on (x, y), tip `h` above, leaning by `lean`.
function flame(ctx, x, y, w, h, lean) {
  const b = y + w * 0.3; // a round belly under the base
  ctx.moveTo(x, b);
  ctx.bezierCurveTo(x - w * 0.72, b, x - w * 0.62, y - h * 0.42, x + lean, y - h);
  ctx.bezierCurveTo(x + w * 0.2 + lean * 0.5, y - h * 0.5, x + w * 0.78, b, x, b);
  ctx.closePath();
}
