// The side panels: the machines and the crate counter (left), the upgrades (right).
// Rows are built once; after that only their text, classes and `disabled` change, so a click never lands on a rebuilt button.
import { UPGRADES, MACHINES, RARITIES, RULES, REGULAR_PER_MACHINE } from './data.js';
import { $, $$, text, attr, cls, css, pop, sprite, coin, prizeImg, price, pct } from './ui_dom.js';
import { upgradeInfo, setLabel, lockLine } from './ui_text.js';

export class Panels {
  constructor() {
    this.el = {
      machines: $('#machines'), upgrades: $('#upgrades'), pane: $('#cratePane'), crateOf: $('#crateOf'), why: $('#crateWhy'), pitch: $('#cratePitch'),
      fillBar: $('#fillBar'), fillNum: $('#fillNum'), odds: $('#oddsChips'),
      crate: { 1: $('[data-crate="1"]'), 3: $('[data-crate="3"]') },
    };
    this.cratePrice = { 1: $('[data-crate="1"] .cb-p b'), 3: $('[data-crate="3"] .cb-p b') };
    this.buildMachines();
    this.buildOdds();
    this.buildUpgrades();
  }

  // ------------------------------------------------------------ machines
  buildMachines() {
    this.el.machines.innerHTML = MACHINES.map((m, i) => {
      const pips = m.prizes.map((p) => `<i class="pip r-${p.rarity}" data-pip="${p.id}"></i>`).join('');
      return `<div class="mrow" data-mrow="${i}" data-tip="@machine:${i}" style="--mc:${m.colors.body};--mt:${m.colors.trim};--mn:${m.colors.neon}">`
        + `<button class="mbtn" data-machine="${i}">`
        + `<span class="m-tile">${prizeImg(m.prizes[0].id)}${sprite('ic_lock', 'm-lock')}</span>`
        + `<span class="m-txt"><span class="m-l1"><b class="m-name">${m.name}</b><span class="m-n"></span></span>`
        + `<span class="m-l2"><span class="pips">${pips}</span><i class="setbadge"></i></span></span></button>`
        + `<div class="m-foot"><span class="m-need"></span><button class="jelly gold m-open" data-act="unlock" aria-label="Open ${m.name}">${coin}<span></span></button></div></div>`;
    }).join('');
    this.rows = MACHINES.map((m, i) => {
      const row = $(`[data-mrow="${i}"]`, this.el.machines);
      return {
        row, btn: $('.mbtn', row), n: $('.m-n', row), badge: $('.setbadge', row), need: $('.m-need', row), open: $('.m-open', row), price: $('.m-open span', row),
        pips: Object.fromEntries($$('[data-pip]', row).map((p) => [p.dataset.pip, p])),
      };
    });
  }
  patchMachines(g) {
    const open = g.unlocked();
    MACHINES.forEach((m, i) => {
      const r = this.rows[i];
      const isOpen = i < open; const next = i === open; const here = i === g.machine;
      cls(r.row, 'on', here); cls(r.btn, 'on', here);
      cls(r.row, 'locked', !isOpen); cls(r.row, 'next', next);
      attr(r.btn, 'disabled', !(here || g.canSwitch(i)));
      if (isOpen) {
        const n = g.setOf(i);
        text(r.n, `${n}/${REGULAR_PER_MACHINE}`);
        text(r.badge, setLabel(n));
        cls(r.row, 'set', n >= RULES.setNeed && n < REGULAR_PER_MACHINE);
        cls(r.row, 'full', n >= REGULAR_PER_MACHINE);
        for (const p of m.prizes) cls(r.pips[p.id], 'on', g.owned(p.id));
      } else if (next) {
        const can = g.canBuy('machine');
        text(r.n, '');
        text(r.need, lockLine(g, false) || (can ? 'Ready: open it!' : `${price(m.cost - g.coins)} more coins`));
        text(r.price, price(m.cost));
        attr(r.open, 'disabled', !can);
      } else text(r.n, price(m.cost));
      cls(r.row, 'can', next && g.canBuy('machine'));
    });
  }
  popMachine(ix) { const r = this.rows[ix]; if (r) pop(r.row, 'fresh'); }

  // ------------------------------------------------------------ the crate counter
  buildOdds() {
    this.el.odds.innerHTML = RARITIES.map((r) => `<span class="odd r-${r.id}"><i>${r.name}</i><b data-odd="${r.id}"></b></span>`).join('');
    this.odds = Object.fromEntries($$('[data-odd]', this.el.odds).map((b) => [b.dataset.odd, b]));
  }
  patchCrate(g) {
    const e = this.el;
    const m = MACHINES[g.machine];
    text(e.crateOf, m.name);
    attr(e.pitch, 'hidden', g.unlocked() >= 4); // the list of machines needs the room by then
    css(e.pane, '--mc', m.colors.body);
    const sizes = g.bulkSizes();
    for (const n of [1, 3]) {
      const has = sizes.includes(n);
      attr(e.crate[n], 'hidden', !has);
      if (!has) { attr(e.crate[n], 'disabled', true); continue; }
      text(this.cratePrice[n], price(g.cratePrice(n)));
      attr(e.crate[n], 'disabled', !g.canCrate(n));
    }
    const cost = g.cratePrice(1);
    const full = !g.crateFits(1);
    text(e.why, full ? 'The machine is full: grab some prizes first.' : g.coins < cost ? `${price(cost - g.coins)} more coins for the next crate.` : sizes.length > 1 && !g.crateFits(3) ? 'Room for one crate, not for three.' : 'Ready when you are.');
    cls(e.why, 'bad', full);
    cls(e.pane, 'can', g.canCrate(1));
    const ch = g.chances('crate');
    for (const r of RARITIES) text(this.odds[r.id], pct(ch[r.id]));
    const inside = g.inside();
    text(e.fillNum, `${inside}/${RULES.capacity}`);
    css(e.fillBar, 'width', `${Math.min(100, Math.round((inside / RULES.capacity) * 100))}%`);
    cls(e.fillBar, 'full', full);
  }
  denyCrate() { pop(this.el.pane, 'deny'); }

  // ------------------------------------------------------------ upgrades
  buildUpgrades() {
    this.el.upgrades.innerHTML = UPGRADES.map((u) => `<div class="up" data-row="${u.id}" data-tip="@up:${u.id}">`
      + `<div class="up-ico">${sprite(`up_${u.id}`)}</div>`
      + `<div class="up-txt"><span class="up-l1"><b class="up-name">${u.name}</b><span class="up-lv"></span></span><span class="up-fx"></span></div>`
      + `<button class="jelly gold buy" data-up="${u.id}">${coin}${sprite('ic_lock', 'lock')}<span class="buy-p"></span></button></div>`).join('');
    this.up = {};
    for (const u of UPGRADES) {
      const row = $(`[data-row="${u.id}"]`, this.el.upgrades);
      this.up[u.id] = { row, lv: $('.up-lv', row), fx: $('.up-fx', row), btn: $('.buy', row), price: $('.buy-p', row) };
    }
  }
  patchUpgrades(g) {
    for (const u of UPGRADES) {
      const r = this.up[u.id];
      const lv = g.up[u.id];
      const why = g.blocked(u.id);
      const cost = g.upgradeCost(u.id);
      const max = why === 'max';
      const locked = why === 'set' || why === 'grip';
      text(r.lv, u.max === 1 ? (max ? 'OWNED' : '') : u.id === 'machine' ? `${lv + 1}/${u.max + 1}` : max ? `LV ${lv} MAX` : `LV ${lv}`);
      text(r.fx, upgradeInfo(g, u).fx);
      text(r.price, max ? 'MAX' : price(cost));
      attr(r.btn, 'disabled', why !== '');
      cls(r.btn, 'maxed', max);
      cls(r.row, 'maxed', max);
      cls(r.row, 'can', why === '');
      cls(r.row, 'blocked', locked);
      cls(r.row, 'owned', lv > 0);
      cls(r.row, 'far', why === 'coins' && cost > Math.max(60, g.coins * 50));
    }
  }
  popUpgrade(id) { const r = this.up[id]; if (r) { pop(r.row, 'bought'); pop(r.lv, 'pop'); } }
  deny(row) { pop(row, 'deny'); }

  patch(g) { this.patchMachines(g); this.patchCrate(g); this.patchUpgrades(g); }
}
