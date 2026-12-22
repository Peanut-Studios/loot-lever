// The new-prize reveal (#reveal): a big card with a burst sized to the rarity. Several new prizes at once
// queue up. A click anywhere shows the next one or closes it. The game keeps running behind it.
import { RARITY_BY_ID, RANK } from './data.js';
import { $, pop, chrome } from './ui_dom.js';
import { bigCard } from './ui_cards.js';

const BANNER = { C: 'NEW PRIZE!', U: 'NEW PRIZE!', R: 'RARE!', E: 'EPIC!', L: 'LEGENDARY!', M: 'MYTHIC!!!' };
const SPARKS = { C: 10, U: 12, R: 16, E: 20, L: 28, M: 36 };
const GUARD_MS = 260; // a click this soon after a card showed was meant for the one before

const sparks = (n) => Array.from({ length: n }, (_, i) => `<i style="--a:${Math.round((360 / n) * i + (i % 2) * 9)}deg;--d:${110 + ((i * 37) % 90)}px"></i>`).join('');

export class Reveal {
  constructor({ audio, onClose }) {
    this.el = $('#reveal');
    this.audio = audio;
    this.onClose = onClose;
    this.isOpen = false;
    this.queue = []; // [won event, game]
    this.shownAt = 0;
    // legendary and mythic cards tilt and shine after the pointer
    this.el.addEventListener('pointermove', (ev) => {
      const card = this.el.querySelector('.card.foil');
      if (!card) return;
      const r = card.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, ((ev.clientX - r.left) / r.width) * 2 - 1));
      const y = Math.max(-1, Math.min(1, ((ev.clientY - r.top) / r.height) * 2 - 1));
      card.style.setProperty('--px', x.toFixed(2));
      card.style.setProperty('--py', y.toFixed(2));
    });
  }

  // Adds a new prize. It shows at once, or after the ones before it (`hold`: not yet, a modal is open).
  push(ev, g, hold = false) {
    this.queue.push([ev, g]);
    // the best first: a mythic never waits behind a rare
    this.queue.sort((a, b) => RANK[b[0].rarity] - RANK[a[0].rarity]);
    if (!this.isOpen && !hold) this.next();
  }
  get waiting() { return this.queue.length; }

  next() {
    const item = this.queue.shift();
    if (!item) return false;
    const [ev, g] = item;
    const rar = RARITY_BY_ID[ev.rarity];
    const el = this.el;
    el.style.setProperty('--rc', rar.color);
    el.className = `on r-${ev.rarity}`;
    el.innerHTML = '<div class="rv-rays"></div><div class="rv-ring"></div>'
      + '<div class="rv-box">'
      + `<div class="rv-banner">${chrome(BANNER[ev.rarity], ev.rarity === 'M' ? 'rainbow' : ev.rarity === 'L' ? '' : 'silver')}</div>`
      + `<div class="rv-burst">${sparks(SPARKS[ev.rarity])}</div>`
      + `<div class="rv-card">${bigCard(g, ev)}</div></div>`
      + `<div class="rv-foot">${this.queue.length ? `<span class="rv-more">${this.queue.length} MORE NEW ${this.queue.length === 1 ? 'PRIZE' : 'PRIZES'}</span>` : ''}`
      + `<button class="rv-close" data-act="close">${this.queue.length ? 'NEXT' : 'CLICK TO CONTINUE'}</button></div>`;
    pop(el, 'in');
    this.isOpen = true;
    this.shownAt = performance.now();
    this.audio.reveal(ev.rarity, true);
    return true;
  }

  // A click on the backdrop or a key: the next card, or close. `sure`: the close button itself.
  tap(sure = false) {
    if (!this.isOpen) return false;
    if (!sure && performance.now() - this.shownAt < GUARD_MS) return true;
    if (this.next()) return true;
    return this.close();
  }

  close() {
    if (!this.isOpen) return false;
    this.isOpen = false;
    this.el.className = '';
    this.el.innerHTML = '';
    if (this.onClose) this.onClose();
    return true;
  }
  // Drops everything (a new game was loaded).
  clear() {
    this.queue = [];
    this.isOpen = false;
    this.el.className = '';
    this.el.innerHTML = '';
  }
}
