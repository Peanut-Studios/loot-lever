// Tooltips (any element with data-tip; HTML allowed; "@kind:arg" asks the UI for fresh text) and toasts.
import { $ } from './ui_dom.js';

export class Tips {
  // resolve(kind, arg) returns the HTML of a computed tip.
  constructor(resolve) {
    this.el = $('#tip');
    this.root = $('#root');
    this.resolve = resolve;
    this.target = null;
    this.shown = '';
    this.touchTimer = 0;
    document.addEventListener('pointerover', (ev) => { if (ev.pointerType !== 'touch') this.over(ev.target); });
    document.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType !== 'touch') return;
      const t = ev.target.closest ? ev.target.closest('[data-tip]') : null;
      if (t && t !== this.target) { this.show(t); clearTimeout(this.touchTimer); this.touchTimer = setTimeout(() => this.hide(), 4000); } else this.hide();
    });
    document.documentElement.addEventListener('mouseleave', () => this.hide());
    window.addEventListener('blur', () => this.hide());
    window.addEventListener('scroll', () => this.hide(), true);
  }
  over(node) {
    const t = node && node.closest ? node.closest('[data-tip]') : null;
    if (t === this.target) return;
    if (t) this.show(t); else this.hide();
  }
  content(t) {
    const raw = t.dataset.tip || '';
    if (raw[0] !== '@') return raw;
    const cut = raw.indexOf(':');
    return this.resolve(cut < 0 ? raw.slice(1) : raw.slice(1, cut), cut < 0 ? '' : raw.slice(cut + 1)) || '';
  }
  show(t) {
    const h = this.content(t);
    if (!h) { this.hide(); return; }
    this.target = t;
    this.shown = h;
    this.el.innerHTML = h;
    this.el.classList.add('on');
    this.place();
  }
  hide() {
    if (!this.target) return;
    this.target = null;
    this.el.classList.remove('on');
  }
  // Keeps an open tip fresh (prices and odds move) and drops it when its element is gone.
  refresh() {
    const t = this.target;
    if (!t) return;
    if (!t.isConnected || !t.getClientRects().length) { this.hide(); return; }
    const h = this.content(t);
    if (h && h !== this.shown) { this.shown = h; this.el.innerHTML = h; this.place(); }
  }
  // Beside the rows of the side panels, above or below everything else; always on screen.
  place() {
    const t = this.target;
    if (!t) return;
    this.el.style.left = '0px'; this.el.style.top = '0px'; // measure it unsqueezed
    const s = this.root.getBoundingClientRect().width / this.root.offsetWidth || 1; // the page scale on big screens
    const r = t.getBoundingClientRect();
    const W = window.innerWidth / s; const H = window.innerHeight / s;
    const w = this.el.offsetWidth; const h = this.el.offsetHeight;
    const box = { l: r.left / s, t: r.top / s, w: r.width / s, h: r.height / s };
    const gap = 10;
    let x; let y;
    const side = t.closest('.col-up') ? 'right' : t.closest('.col-crates') ? 'left' : '';
    if (side === 'right' && box.l + box.w + gap + w < W - 6) { x = box.l + box.w + gap; y = box.t + box.h / 2 - h / 2; }
    else if (side === 'left' && box.l - gap - w > 6) { x = box.l - gap - w; y = box.t + box.h / 2 - h / 2; }
    else {
      x = box.l + box.w / 2 - w / 2;
      y = box.t + box.h + gap;
      if (y + h > H - 6) y = box.t - gap - h;
    }
    this.el.style.left = `${Math.round(Math.max(6, Math.min(W - w - 6, x)))}px`;
    this.el.style.top = `${Math.round(Math.max(6, Math.min(H - h - 6, y)))}px`;
  }
}

export class Toasts {
  constructor(max = 4) { this.el = $('#toasts'); this.max = max; }
  // kind: '' | 'gold' | 'pink' | 'hot' | 'good' | 'bad' | 'r-C' ... ; `ico` is a sprite id.
  add(html, { kind = '', ms = 3400, ico = '' } = {}) {
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    t.innerHTML = `${ico ? `<img class="spr" src="assets/sprites/${ico}.png" alt="">` : ''}<div>${html}</div>`;
    this.el.appendChild(t);
    while (this.el.children.length > this.max) this.el.firstElementChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms);
    return t;
  }
  clear() { this.el.innerHTML = ''; }
}
