// Particles of the machine (coins, confetti, sparks, embers, puffs) in a fixed pool: nothing
// grows, however long the machine runs. Browser only.

export const COIN = 0; export const CONFETTI = 1; export const SPARK = 2; export const EMBER = 3; export const PUFF = 4;

const CONFETTI_COLORS = ['#ff4fb4', '#ffd23a', '#35dcff', '#8dff4a', '#ff7a2a', '#b77bff', '#ffffff'];

export class Particles {
  constructor(max = 360) {
    this.max = max;
    this.n = 0;
    this.pool = Array.from({ length: max }, () => ({ kind: 0, x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 1, size: 1, rot: 0, vr: 0, ph: 0, color: 0 }));
  }

  clear() { this.n = 0; }

  // Returns the particle, or null when the pool is full (the oldest are never thrown out: a full
  // pool simply means there is already plenty on screen).
  spawn(kind, x, y, vx, vy, life, size) {
    if (this.n >= this.max) return null;
    const p = this.pool[this.n++];
    p.kind = kind; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.t = 0; p.life = life; p.size = size;
    p.rot = Math.random() * 6.283; p.vr = (Math.random() - 0.5) * 14; p.ph = Math.random() * 6.283;
    p.color = (Math.random() * CONFETTI_COLORS.length) | 0;
    return p;
  }

  // `g` is gravity in pixels per second squared; particles die past `floor` or after their life.
  update(dt, g, floor) {
    const pool = this.pool;
    for (let i = 0; i < this.n; i++) {
      const p = pool[i];
      p.t += dt;
      if (p.kind === COIN) { p.vy += g * dt; p.ph += dt * 13; } else if (p.kind === CONFETTI) {
        p.vy += g * 0.32 * dt; p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.3 * dt; p.rot += p.vr * dt; p.ph += dt * 9;
        p.x += Math.sin(p.ph) * p.size * 0.9 * dt * 6;
      } else if (p.kind === SPARK) { p.vy += g * 0.35 * dt; p.vx *= 1 - 2.2 * dt; p.vy *= 1 - 2.2 * dt; } else if (p.kind === EMBER) {
        p.vy -= g * 0.1 * dt; p.x += Math.sin(p.ph + p.t * 5) * p.size * dt * 3;
      } else { p.vx *= 1 - 3 * dt; p.vy *= 1 - 3 * dt; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.t >= p.life || p.y > floor + p.size * 2) {
        pool[i] = pool[--this.n];
        pool[this.n] = p;
        i--;
      }
    }
  }

  // sprites: { coin, spark, ember } canvases.
  draw(ctx, sprites) {
    const pool = this.pool;
    let glow = false;
    for (let i = 0; i < this.n; i++) {
      const p = pool[i];
      const k = p.t / p.life;
      if (p.kind === COIN) {
        const w = Math.max(0.14, Math.abs(Math.cos(p.ph))) * p.size;
        ctx.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1;
        ctx.drawImage(sprites.coin, p.x - w, p.y - p.size, w * 2, p.size * 2);
      } else if (p.kind === CONFETTI) {
        ctx.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1;
        ctx.fillStyle = CONFETTI_COLORS[p.color];
        const c = Math.cos(p.rot); const s = Math.sin(p.rot);
        const hw = p.size * 0.5; const hh = p.size * 0.3 * Math.cos(p.ph);
        ctx.beginPath();
        ctx.moveTo(p.x - c * hw + s * hh, p.y - s * hw - c * hh);
        ctx.lineTo(p.x + c * hw + s * hh, p.y + s * hw - c * hh);
        ctx.lineTo(p.x + c * hw - s * hh, p.y + s * hw + c * hh);
        ctx.lineTo(p.x - c * hw - s * hh, p.y - s * hw + c * hh);
        ctx.fill();
      } else if (p.kind === PUFF) {
        const r = p.size * (0.4 + 1.6 * k);
        ctx.globalAlpha = (1 - k) * 0.7;
        ctx.drawImage(sprites.puff, p.x - r, p.y - r, r * 2, r * 2);
      } else glow = true;
    }
    if (glow) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.n; i++) {
        const p = pool[i];
        if (p.kind !== SPARK && p.kind !== EMBER) continue;
        const k = p.t / p.life;
        const r = p.size * (1 - k * 0.6);
        ctx.globalAlpha = Math.min(1, (1 - k) * 1.6);
        ctx.drawImage(p.kind === SPARK ? sprites.spark : sprites.ember, p.x - r, p.y - r, r * 2, r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }
}
