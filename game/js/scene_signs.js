// The one sign texture of the machine (1024 x 512 canvas): the lit marquee with the machine's name,
// the WIN plate on the chute's fence and the PRIZES label of the door. Painted again when the machine changes.

import { THREE } from './plush.js';

// Where each sign sits on the sheet, as [u0, v0, u1, v1].
export const SIGN_UV = { marquee: [0, 0.5, 1, 1], win: [0, 0, 0.5, 0.5], prize: [0.5, 0.25, 1, 0.5] };
const FONT = '"Luckiest Guy", "Arial Black", Impact, sans-serif';
const css = (c) => `#${c.getHexString()}`;

export class Signs {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024; this.canvas.height = 512;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  // `pal` is the machine's palette (scene_kit.js), `name` what the marquee says.
  paint(name, pal) {
    const g = this.canvas.getContext('2d');
    g.clearRect(0, 0, 1024, 512);
    this.marquee(g, name, pal);
    this.win(g, pal);
    this.prize(g, pal);
    this.texture.needsUpdate = true;
  }

  // The marquee is 5.8 times as wide as it is high on the machine but 4:1 here, so it is drawn squeezed.
  marquee(g, name, pal) {
    const W = 1480; const H = 256;
    g.save();
    g.beginPath(); g.rect(0, 0, 1024, H); g.clip();
    g.scale(1024 / W, 1);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, css(pal.back2)); bg.addColorStop(0.55, css(pal.bodyDark)); bg.addColorStop(1, css(pal.body));
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // rays of light from behind the name
    g.save(); g.translate(W / 2, H * 1.15); g.globalAlpha = 0.16; g.fillStyle = css(pal.neonSoft);
    for (let i = 0; i < 26; i += 2) { const a = -Math.PI + (i / 26) * Math.PI; const b = -Math.PI + ((i + 1) / 26) * Math.PI; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * W, Math.sin(a) * W); g.lineTo(Math.cos(b) * W, Math.sin(b) * W); g.fill(); }
    g.restore();
    // the name, as big as fits
    let size = 178;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (; size > 60; size -= 4) { g.font = `${size}px ${FONT}`; if (g.measureText(name).width < W - 250) break; }
    const y = H / 2 + size * 0.07;
    g.lineJoin = 'round';
    g.shadowColor = css(pal.neon); g.shadowBlur = 34;
    g.strokeStyle = css(pal.neon); g.lineWidth = size * 0.2; g.strokeText(name, W / 2, y);
    g.shadowBlur = 0;
    g.strokeStyle = '#1b0f33'; g.lineWidth = size * 0.13; g.strokeText(name, W / 2, y);
    const ink = g.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    ink.addColorStop(0, '#ffffff'); ink.addColorStop(0.45, css(pal.trim)); ink.addColorStop(1, css(pal.trim));
    g.fillStyle = ink; g.fillText(name, W / 2, y);
    // a star at each end
    const half = g.measureText(name).width / 2;
    for (const side of [-1, 1]) this.star(g, W / 2 + side * (half + (W / 2 - half) * 0.5), H / 2, Math.min(52, (W / 2 - half) * 0.36), css(pal.trim), css(pal.neon));
    g.restore();
  }

  star(g, x, y, r, fill, glow) {
    if (r < 12) return;
    g.save(); g.translate(x, y); g.rotate(-0.2);
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const k = i % 2 ? r * 0.46 : r; g.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
    g.closePath();
    g.shadowColor = glow; g.shadowBlur = 22; g.lineJoin = 'round';
    g.strokeStyle = '#1b0f33'; g.lineWidth = r * 0.3; g.stroke();
    g.shadowBlur = 0; g.fillStyle = fill; g.fill();
    g.restore();
  }

  plate(g, x, y, w, h, pal, r = 26) {
    g.fillStyle = '#170c30'; g.beginPath(); g.roundRect(x + 5, y + 5, w - 10, h - 10, r); g.fill();
    g.strokeStyle = css(pal.neon); g.lineWidth = 8; g.shadowColor = css(pal.neon); g.shadowBlur = 16;
    g.beginPath(); g.roundRect(x + 14, y + 14, w - 28, h - 28, r - 8); g.stroke();
    g.shadowBlur = 0;
  }

  win(g, pal) {
    g.save(); g.translate(0, 256);
    this.plate(g, 0, 0, 512, 256, pal);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `150px ${FONT}`; g.lineJoin = 'round';
    g.shadowColor = css(pal.neon); g.shadowBlur = 26;
    g.fillStyle = css(pal.trim); g.fillText('WIN', 256, 140);
    g.shadowBlur = 0;
    // arrows pointing down into the chute
    g.fillStyle = css(pal.neonSoft);
    for (const x of [64, 448]) for (const y of [84, 150]) { g.beginPath(); g.moveTo(x - 30, y - 22); g.lineTo(x + 30, y - 22); g.lineTo(x, y + 26); g.closePath(); g.fill(); }
    g.restore();
  }

  prize(g, pal) {
    g.save(); g.translate(512, 256);
    this.plate(g, 0, 0, 512, 128, pal, 20);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `76px ${FONT}`;
    g.shadowColor = css(pal.neon); g.shadowBlur = 16;
    g.fillStyle = css(pal.neonSoft); g.fillText('PRIZES', 256, 70);
    g.restore();
  }
}
