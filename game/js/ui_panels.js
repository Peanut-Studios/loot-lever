// The always-visible panels: upgrades (left), the control bar (middle), crates and the drop feed (right).
// Rows are built once and then only their text, classes and `disabled` change, so a click never lands on a rebuilt button.
import { UPGRADES, CRATES, RULES, BETS, REGULAR_PER_CRATE, fmt } from './data.js';
import { $, $$, text, html, attr, cls, pop, sprite, coin, short, money, mult } from './ui_dom.js';
import { upgradeInfo, setLabel } from './ui_text.js';
import { dropCard, RANK } from './ui_cards.js';

const WIN_LABEL = { win: 'LAST WIN', big: 'BIG WIN!', mega: 'MEGA WIN!!', insane: 'INSANE WIN!!!' };
const FEED_MAX = 6;

export class Panels {
  constructor() {
    this.el = {
      upgrades: $('#upgrades'), crates: $('#crates'), feed: $('#feedList'),
      bet: $('#betValue'), betDown: $('[data-act="bet-down"]'), betUp: $('[data-act="bet-up"]'), betMax: $('[data-act="bet-max"]'),
      spin: $('#btnSpin'), spinWord: $('#spinWord'), spinSub: $('#spinSub'), auto: $('#btnAuto'),
      machine: $('#machineName'), ways: $('#machineWays'), lastWin: $('#lastWin'), lastWinLbl: $('#lastWinLbl'), lastWinVal: $('#lastWinVal'),
    };
    this.up = {};
    this.upCost = {};
    this.crateKey = '';
    this.crateBtns = [];
    this.feed = [];
    this.holdWin = 0;
    this.buildUpgrades();
  }

  // ------------------------------------------------------------ upgrades
  buildUpgrades() {
    this.el.upgrades.innerHTML = UPGRADES.map((u) => `<div class="up" data-row="${u.id}" data-tip="@up:${u.id}">`
      + `<div class="up-ico">${sprite(`up_${u.id}`)}<span class="up-lv"></span></div>`
      + `<div class="up-txt"><b class="up-name">${u.name}</b><span class="up-fx"></span></div>`
      + `<button class="jelly gold buy" data-up="${u.id}">${coin}<span class="buy-p"></span></button></div>`).join('');
    for (const u of UPGRADES) {
      const row = $(`[data-row="${u.id}"]`, this.el.upgrades);
      this.up[u.id] = { row, lv: $('.up-lv', row), fx: $('.up-fx', row), btn: $('.buy', row), price: $('.buy-p', row) };
    }
  }
  refreshUpgrades(g) {
    for (const u of UPGRADES) {
      const r = this.up[u.id];
      const lv = g.up[u.id];
      const max = lv >= u.max;
      const cost = g.upgradeCost(u.id);
      this.upCost[u.id] = cost;
      text(r.lv, `${lv}`);
      cls(r.lv, 'hide', max || lv === 0 || u.max === 1);
      text(r.fx, upgradeInfo(g, u).fx);
      text(r.price, max ? 'MAX' : fmt(cost));
      cls(r.btn, 'maxed', max);
      cls(r.row, 'maxed', max);
      cls(r.row, 'owned', lv > 0);
    }
  }
  tickUpgrades(g) {
    for (const u of UPGRADES) {
      const r = this.up[u.id];
      const cost = this.upCost[u.id];
      const max = cost === Infinity;
      const can = !max && g.coins >= cost;
      attr(r.btn, 'disabled', !can);
      cls(r.row, 'can', can);
      cls(r.row, 'far', !max && cost > Math.max(100, g.coins * 60));
    }
  }
  popUpgrade(id) { const r = this.up[id]; if (r) { pop(r.row, 'bought'); pop(r.lv, 'pop'); } }

  // ------------------------------------------------------------ crates
  buildCrates(g) {
    const sizes = g.bulkSizes();
    this.el.crates.innerHTML = CRATES.map((c, t) => {
      if (!g.crateUnlocked(t)) {
        return `<div class="crate locked" data-crow="${t}" data-tip="@crate:${t}">`
          + `<div class="crate-ico">${sprite(`crate_${c.id}`)}${sprite('ic_lock', 'lock')}</div>`
          + `<div class="crate-info"><div class="crate-l1"><b class="crate-name">${c.name}</b><span class="crate-n"></span></div>`
          + `<span class="crate-need">${RULES.unlockNeed} different loot from ${CRATES[t - 1].name}</span>`
          + '<div class="lockbar"><i></i></div></div></div>';
      }
      const pips = c.loot.map((l) => `<i class="pip r-${l.rarity}" data-pip="${l.id}"></i>`).join('');
      const btns = sizes.map((n) => `<button class="jelly pink cbuy" data-crate="${t}" data-n="${n}">`
        + `<span class="cb-n">${n === 1 ? 'OPEN' : `x${n}`}</span><span class="cb-p">${coin}<b></b></span></button>`).join('');
      return `<div class="crate" data-crow="${t}" data-tip="@crate:${t}"><div class="crate-top">`
        + `<div class="crate-ico">${sprite(`crate_${c.id}`)}</div>`
        + `<div class="crate-info"><div class="crate-l1"><b class="crate-name">${c.name}</b><span class="crate-n"></span></div>`
        + `<div class="crate-l2"><span class="crate-set">${c.set}</span><i class="setbadge"></i></div>`
        + `<div class="pips">${pips}</div></div></div>`
        + `<div class="crate-buy n${sizes.length}">${btns}</div></div>`;
    }).join('');
    this.crateRows = CRATES.map((c, t) => {
      const row = $(`[data-crow="${t}"]`, this.el.crates);
      return {
        row, n: $('.crate-n', row), badge: $('.setbadge', row), bar: $('.lockbar i', row),
        pips: Object.fromEntries($$('[data-pip]', row).map((p) => [p.dataset.pip, p])),
      };
    });
    this.crateBtns = $$('[data-crate]', this.el.crates).map((btn) => ({ btn, t: Number(btn.dataset.crate), n: Number(btn.dataset.n), p: $('.cb-p b', btn), price: Infinity }));
  }
  // Returns the crates that were just unlocked on the page (to wiggle them).
  refreshCrates(g) {
    const key = `${g.bulkSizes().length}|${CRATES.map((_, t) => (g.crateUnlocked(t) ? 1 : 0)).join('')}`;
    if (key !== this.crateKey) { this.crateKey = key; this.buildCrates(g); }
    CRATES.forEach((c, t) => {
      const r = this.crateRows[t];
      if (!g.crateUnlocked(t)) {
        const have = Math.min(g.distinct(t - 1), RULES.unlockNeed);
        text(r.n, `${have}/${RULES.unlockNeed}`);
        r.bar.style.width = `${(have / RULES.unlockNeed) * 100}%`;
        return;
      }
      const kind = g.setOf(t);
      text(r.n, `${g.distinct(t)}/${REGULAR_PER_CRATE}`);
      text(r.badge, setLabel(kind));
      cls(r.row, 'set', kind === 'set');
      cls(r.row, 'full', kind === 'full');
      for (const l of c.loot) cls(r.pips[l.id], 'on', g.owned(l.id));
    });
    for (const b of this.crateBtns) { b.price = g.cratePrice(b.t, b.n); text(b.p, fmt(b.price)); }
  }
  tickCrates(g) {
    for (const b of this.crateBtns) attr(b.btn, 'disabled', !(g.coins >= b.price));
    if (this.crateRows) this.crateRows.forEach((r, t) => { if (g.crateUnlocked(t)) cls(r.row, 'can', g.coins >= (this.crateBtns.find((b) => b.t === t) || {}).price); });
  }
  wiggleCrate(t) { const r = this.crateRows && this.crateRows[t]; if (r) pop(r.row, 'fresh'); }

  // The latest drops, newest first. A bulk opening adds its best drops.
  pushFeed(drops) {
    const sorted = drops.slice().sort((a, b) => RANK[a.rarity] - RANK[b.rarity] || (a.isNew ? 1 : 0) - (b.isNew ? 1 : 0));
    for (const d of sorted.slice(-FEED_MAX)) this.feed.unshift(d);
    this.feed.length = Math.min(this.feed.length, FEED_MAX);
    this.el.feed.innerHTML = this.feed.map((d, i) => dropCard(d, i < Math.min(sorted.length, FEED_MAX) ? `style="--i:${i}" data-fresh` : '')).join('');
  }
  clearFeed() { this.feed = []; this.el.feed.innerHTML = '<span class="feed-empty">Open a crate: your loot shows up here.</span>'; }

  // ------------------------------------------------------------ the control bar
  refreshMachine(g) {
    const s = g.stage;
    text(this.el.machine, s.rows === 1 ? '1 LINE' : `${fmt(s.rows ** s.cols)} WAYS`);
    text(this.el.ways, `${s.rows === 1 ? `${s.cols} reels · a pair pays` : `${s.cols}x${s.rows} reels`} · returns ${mult(g.ev())} the bet`);
  }
  tickControls(g) {
    const e = this.el;
    const limit = g.up.limit;
    const chosen = BETS[Math.min(g.betIx, limit)];
    const melt = g.melt.left > 0;
    const bet = g.bet();
    const house = !melt && g.coins < bet;
    text(e.bet, short(chosen));
    cls(e.bet, 'low', !melt && bet < chosen);
    attr(e.betDown, 'disabled', g.betIx <= 0);
    attr(e.betUp, 'disabled', g.betIx >= limit);
    attr(e.betMax, 'disabled', g.betIx >= limit);
    text(e.spinWord, melt ? 'FREE' : 'SPIN');
    text(e.spinSub, melt ? `${g.melt.left} LEFT · ${mult(g.melt.mult)}` : house ? 'ON THE HOUSE' : `BET ${short(bet)}`);
    cls(e.spin, 'free', melt || house);
    attr(e.auto, 'hidden', !(g.up.auto > 0));
    cls(e.auto, 'on', g.autoOn && g.up.auto > 0);
  }
  // The readout over the controls: what the last spin paid.
  showWin(ev, quick) {
    const e = this.el;
    if (performance.now() < this.holdWin) return;
    if (ev.type === 'melt_end') {
      text(e.lastWinLbl, 'MELTDOWN PAID');
      text(e.lastWinVal, `+${money(ev.total)}`);
      e.lastWin.dataset.tier = 'melt';
      pop(e.lastWin, 'pop');
      this.holdWin = performance.now() + 1800;
    } else if (ev.total > 0) {
      text(e.lastWinLbl, ev.jackpot > 0 ? 'JACKPOT!' : WIN_LABEL[ev.tier] || 'LAST WIN');
      text(e.lastWinVal, `+${money(ev.total)}`);
      e.lastWin.dataset.tier = ev.jackpot > 0 ? 'jackpot' : ev.tier;
      if (!quick || ev.tier !== 'win') pop(e.lastWin, 'pop');
    } else if (ev.refund > 0) {
      text(e.lastWinLbl, 'STONE FACE');
      text(e.lastWinVal, 'BET BACK');
      e.lastWin.dataset.tier = 'refund';
    } else if (!quick) e.lastWin.dataset.tier = 'none';
  }
}
