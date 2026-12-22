// The crate reveal (#reveal): one crate shakes, bursts and a card flips in; 10 or 100 pop in as a grid.
// A click skips the animation, the next one closes it. The game keeps running behind it.
import { CRATES, RARITY_BY_ID, fmt } from './data.js';
import { $, sprite, chrome, coin } from './ui_dom.js';
import { bigCard, dropCard, RANK } from './ui_cards.js';

const SHAKE_MS = 760;
const BANNER = { L: 'LEGENDARY!', M: 'MYTHIC!!!' };

const sparks = (n) => Array.from({ length: n }, (_, i) => `<i style="--a:${Math.round((360 / n) * i + (i % 2) * 9)}deg;--d:${90 + ((i * 37) % 70)}px;--k:${i % 3}"></i>`).join('');

export class Reveal {
  constructor({ audio, onClose }) {
    this.el = $('#reveal');
    this.audio = audio;
    this.onClose = onClose;
    this.isOpen = false;
    this.done = true; // the animation reached the card
    this.timer = 0;
    this.pops = [];
    this.sting = null;
  }

  // Shows the drops of one `crate` event.
  show(ev, g) {
    this.quiet();
    const crate = CRATES[ev.tier];
    const order = ev.drops.slice().sort((a, b) => RANK[a.rarity] - RANK[b.rarity] || (a.isNew ? 1 : 0) - (b.isNew ? 1 : 0));
    const best = order[order.length - 1];
    const rar = RARITY_BY_ID[best.rarity];
    const el = this.el;
    el.style.setProperty('--rc', rar.color);
    const banner = BANNER[best.rarity] ? `<div class="rv-banner">${chrome(BANNER[best.rarity], best.rarity === 'M' ? 'rainbow' : 'gold')}</div>` : '';
    let wait = SHAKE_MS;
    if (ev.n === 1) {
      el.className = `on single r-${best.rarity}`;
      el.innerHTML = '<div class="rv-rays"></div>'
        + `<div class="rv-box">${banner}`
        + `<div class="rv-crate">${sprite(`crate_${crate.id}`)}</div>`
        + `<div class="rv-burst">${sparks(18)}</div>`
        + `<div class="rv-card">${bigCard(g, best)}</div></div>`
        + '<button class="rv-close" data-act="close">CLICK TO CONTINUE</button>';
    } else {
      const gap = ev.n > 10 ? 11 : 60;
      wait = gap * ev.n + 200;
      const nNew = ev.drops.filter((d) => d.isNew).length;
      const nUp = ev.drops.filter((d) => d.levelUp).length;
      const nTwin = ev.drops.filter((d) => d.twin).length;
      const sum = [nNew ? `<b class="new">${nNew} NEW</b>` : '', nUp ? `<b class="lvup">${nUp} LEVEL ${nUp === 1 ? 'UP' : 'UPS'}</b>` : '', nTwin ? `<b>${nTwin} ${nTwin === 1 ? 'TWIN' : 'TWINS'}</b>` : '']
        .filter(Boolean).join('<i>·</i>') || '<b>ALL COPIES</b><i>·</i>levels are filling up';
      el.className = `on multi n${ev.n} r-${best.rarity}`;
      el.innerHTML = '<div class="rv-rays"></div>'
        + `<div class="rv-box"><div class="rv-title">${chrome(`${ev.n} x ${crate.name}`, 'gold')}</div>`
        + `<div class="rv-row"><div class="rv-card"><span class="rv-best">BEST DROP</span>${banner}${bigCard(g, best)}</div>`
        + `<div class="rv-grid" style="--gap:${gap}ms">${order.map((d, i) => dropCard(d, `style="--i:${i}"`)).join('')}</div></div>`
        + `<div class="rv-sum">${sum}<i>·</i><span>${coin}${fmt(ev.price)}</span></div></div>`
        + '<button class="rv-close" data-act="close">CLICK TO CONTINUE</button>';
    }
    this.isOpen = true;
    this.done = false;
    this.sting = [best.rarity, ev.drops.some((d) => d.isNew)];
    this.timer = setTimeout(() => this.land(), wait);
    // a bulk opening pops like popcorn: one small sound for every few cards
    if (ev.n > 1) {
      const every = ev.n > 10 ? 7 : 1;
      const gap = ev.n > 10 ? 11 : 60;
      for (let i = 0; i < order.length - 1; i += every) this.pops.push(setTimeout(() => this.audio.reveal(RANK[order[i].rarity] > RANK.U ? 'U' : order[i].rarity, false), 120 + i * gap));
    }
  }
  quiet() { for (const t of this.pops) clearTimeout(t); this.pops = []; clearTimeout(this.timer); }

  // The card shows: the moment of the stinger.
  land() {
    if (!this.isOpen || this.done) return;
    this.quiet();
    this.done = true;
    this.el.classList.add('opened');
    if (this.sting) this.audio.reveal(this.sting[0], this.sting[1]);
  }

  // A click anywhere: skip to the card first, then close.
  tap() {
    if (!this.isOpen) return false;
    if (!this.done) { this.el.classList.add('skip'); this.land(); return true; }
    return this.close();
  }

  close() {
    if (!this.isOpen) return false;
    this.quiet();
    this.isOpen = false;
    this.done = true;
    this.el.className = '';
    this.el.innerHTML = '';
    if (this.onClose) this.onClose();
    return true;
  }
}
