// Tooltips and toasts. A tooltip belongs to any element with data-tip (HTML allowed; "@kind:arg" asks the UI
// for fresh text), or floats by the pointer (`showAt`, for the prize under the mouse in the machine).
import { $ } from './ui_dom.js';

export class Tips {
  // resolve(kind, arg) returns the HTML of a computed tip.
  constructor(resolve) {
    this.el = $('#tip');
    this.root = $('#root');
    this.resolve = resolve;
    this.target = null;
    this.free = false; // a floating tip is up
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
    if (t) this.show(t); else if (this.target) this.hide();
  }
  content(t) {
    const raw = t.dataset.tip || '';
    if (raw[0] !== '@') return raw;
    const cut = raw.indexOf(':');
    return this.resolve(cut < 0 ? raw.slice(1) : raw.slice(1, cut), cut < 0 ? '' : raw.slice(cut + 1)) || '';
  }
  put(h) {
    if (h !== this.shown) { this.shown = h; this.el.innerHTML = h; }
    this.el.classList.add('on');
  }
  show(t) {
    const h = this.content(t);
    if (!h) { this.hide(); return; }
    this.target = t;
    this.free = false;
    this.put(h);
    this.place();
  }
  // A tip that floats beside the pointer (client pixels).
  showAt(h, x, y) {
    this.target = null;
    this.free = true;
    this.put(h);
    const s = this.scale();
    const w = this.el.offsetWidth; const hh = this.el.offsetHeight;
    const W = window.innerWidth / s; const H = window.innerHeight / s;
    let left = x / s + 18; let top = y / s + 20;
    if (left + w > W - 6) left = x / s - w - 14;
    if (top + hh > H - 6) top = y / s - hh - 12;
    this.moveTo(left, top, W, H, w, hh);
  }
  hideFree() { if (this.free) this.hide(); }
  hide() {
    if (!this.target && !this.free) return;
    this.target = null;
    this.free = false;
    this.el.classList.remove('on');
  }
  // Keeps an open tip fresh (prices and odds move) and drops it when its element is gone.
  refresh() {
    const t = this.target;
    if (!t) return;
    if (!t.isConnected || !t.getClientRects().length) { this.hide(); return; }
    const h = this.content(t);
    if (h && h !== this.shown) { this.put(h); this.place(); }
  }
  scale() { return this.root.getBoundingClientRect().width / this.root.offsetWidth || 1; } // the page scale on big screens
  moveTo(x, y, W, H, w, h) {
    this.el.style.left = `${Math.round(Math.max(6, Math.min(W - w - 6, x)))}px`;
    this.el.style.top = `${Math.round(Math.max(6, Math.min(H - h - 6, y)))}px`;
  }
  // Beside the rows of the side panels, above or below everything else; always on screen.
  place() {
    const t = this.target;
    if (!t) return;
    this.el.style.left = '0px'; this.el.style.top = '0px'; // measure it unsqueezed
    const s = this.scale();
    const r = t.getBoundingClientRect();
    const W = window.innerWidth / s; const H = window.innerHeight / s;
    const w = this.el.offsetWidth; const h = this.el.offsetHeight;
    const box = { l: r.left / s, t: r.top / s, w: r.width / s, h: r.height / s };
    const gap = 10;
    let x; let y;
    const side = t.closest('.col-left') ? 'right' : t.closest('.col-up') ? 'left' : '';
    if (side === 'right' && box.l + box.w + gap + w < W - 6) { x = box.l + box.w + gap; y = box.t + box.h / 2 - h / 2; }
    else if (side === 'left' && box.l - gap - w > 6) { x = box.l - gap - w; y = box.t + box.h / 2 - h / 2; }
    else {
      x = box.l + box.w / 2 - w / 2;
      y = box.t + box.h + gap;
      if (y + h > H - 6) y = box.t - gap - h;
    }
    this.moveTo(x, y, W, H, w, h);
  }
}

export class Toasts {
  constructor(max = 4) { this.el = $('#toasts'); this.max = max; }
  // kind: '' | 'gold' | 'pink' | 'hot' | 'good' | 'prize r-C' ... | 'mega'; `ico` is a sprite id, `pic` a prize id.
  add(html, { kind = '', ms = 3400, ico = '', pic = '', style = '' } = {}) {
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    if (style) t.style.cssText = style;
    const img = pic ? `<img class="pic" src="assets/prizes/${pic}.png" alt="">` : ico ? `<img class="spr" src="assets/sprites/${ico}.png" alt="">` : '';
    t.innerHTML = `${img}<div>${html}</div>`;
    this.el.appendChild(t);
    while (this.el.children.length > this.max) this.el.firstElementChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms);
    return t;
  }
  clear() { this.el.innerHTML = ''; }
}
