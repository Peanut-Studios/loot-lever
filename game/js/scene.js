// STUB: the real scene is being built against docs/ARCHITECTURE.md. Draws the grid as plain tiles.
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

export class Scene {
  constructor(canvas, sprites) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = sprites;
    this.w = 640; this.h = 400; this.dpr = 1;
    this.grid = [['cherry'], ['lemon'], ['bell']];
    this.spinT = 0; this.spinDur = 0;
    this.wins = [];
    this.mood = 'calm';
    this.pot = 0;
  }
  resize(cssW, cssH, dpr) {
    this.w = cssW; this.h = cssH; this.dpr = dpr;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
  }
  sync(game) {
    if (game.spin) this.grid = game.spin.grid;
    else if (this.grid.length !== game.cols || this.grid[0].length !== game.rows) this.grid = Array.from({ length: game.cols }, () => Array.from({ length: game.rows }, () => 'cherry'));
    this.pot = game.pot;
    this.mood = game.melt.left > 0 ? 'melt' : 'calm';
  }
  handle(events, game) {
    for (const e of events) {
      if (e.type === 'spin_start') { this.grid = e.grid; this.spinDur = e.dur; this.spinT = 0; this.wins = []; }
      if (e.type === 'spin_end') { this.wins = e.wins; this.spinDur = 0; this.mood = game.melt.left > 0 ? 'melt' : e.tier === 'none' ? 'calm' : e.tier === 'win' ? 'win' : 'big'; }
      if (e.type === 'stage') this.sync(game);
      if (e.type === 'melt_start') this.mood = 'melt';
      if (e.type === 'melt_end') this.mood = 'calm';
    }
    this.pot = game.pot;
  }
  update(dt) { if (this.spinDur) this.spinT += dt; }
  draw() {
    const { ctx, w, h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cols = this.grid.length; const rows = this.grid[0].length;
    const cell = Math.min((w - 80) / cols, (h - 60) / rows);
    const ox = (w - cell * cols) / 2; const oy = (h - cell * rows) / 2;
    const lit = new Set();
    for (const win of this.wins) for (const [c, r] of win.cells) lit.add(`${c},${r}`);
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const spinning = this.spinDur && this.spinT < this.spinDur * (0.5 + 0.5 * (c + 1) / cols);
      ctx.fillStyle = lit.has(`${c},${r}`) ? '#ffd23a' : '#fff4d6';
      ctx.fillRect(ox + c * cell + 3, oy + r * cell + 3, cell - 6, cell - 6);
      const img = this.sprites[this.grid[c][r]];
      if (img && !spinning) ctx.drawImage(img, ox + c * cell + 8, oy + r * cell + 8, cell - 16, cell - 16);
    }
  }
  hitLever() { return false; }
  pressLever() {}
}
