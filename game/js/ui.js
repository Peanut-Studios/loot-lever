// The page around the machine: top bar, panels, what lies over the stage, modals, the new-prize reveal,
// toasts and tooltips. It reads the Game and gets its events; every change to the game goes through
// `actions` (main.js). docs/ARCHITECTURE.md lists the page hooks.
import { RARITIES, RARITY_BY_ID, RANK, PRIZES, PRIZE_BY_ID, MACHINES, REGULAR_PER_MACHINE, RULES, trim } from './data.js';
import { $, $$, esc, text, attr, cls, pop, chrome, money, mult } from './ui_dom.js';
import { Panels } from './ui_panels.js';
import { Hud } from './ui_stage.js';
import { Reveal } from './ui_reveal.js';
import { Tips, Toasts } from './ui_tips.js';
import { titleModal, offlineModal, endingModal, oddsModal, statsModal } from './ui_modals.js';
import { settingsModal, onSetting, onSave } from './ui_settings.js';
import { collectionModal, patchCollection, showTab } from './ui_cards.js';
import { effectText, prizeTip, upgradeTip, machineTip, pityTip, fillTip, feverTip, holdTip, lootChipTip, coinsTip, rateTip } from './ui_text.js';

const POP_MIN = { all: 0, rare: RANK.R, legend: RANK.L, mythic: RANK.M };
const QUIET = { lucky: 6, twin: 6, tenth: 6, crate: 3 }; // seconds between two notices of the same kind
const LIVE = { odds: oddsModal, stats: statsModal }; // modals that follow the game while they are open

export class UI {
  constructor({ game, actions, settings, audio, view }) {
    this.game = game;
    this.actions = actions;
    this.settings = settings;
    this.view = view || null;
    this.audio = audio || { ui() {}, reveal() {}, play() {} };
    for (const r of RARITIES) document.documentElement.style.setProperty(`--r-${r.id}`, r.color);
    this.el = { coins: $('#coins'), chipCoins: $('#chipCoins'), rate: $('#rate'), loot: $('#lootCount'), chipLoot: $('#chipLoot'), muteIco: $('#muteIco'), modal: $('#modal'), card: $('#modalCard') };
    this.panels = new Panels();
    this.toasts = new Toasts(3);
    this.tips = new Tips((kind, arg) => this.tipFor(kind, arg));
    this.hud = new Hud({ view: view || { project: () => null, prizeAt: () => null }, tips: this.tips, settings });
    this.reveal = new Reveal({ audio: this.audio, onClose: () => this.afterReveal() });
    this.held = []; // toasts that wait for the reveal to close
    this.waiting = []; // modals that wait for the reveal to close
    this.modalKind = null;
    this.closable = true;
    this.fresh = false; // the open modal should follow the game at the next slow tick
    this.slow = 0;
    this.shown = 0; // the coins on the page (they count up to the real ones)
    this.noteAt = {};
    this.hints = {};
    this.tab = null; // the collection tab the player chose
    this.skipClick = false;
    this.resetStep = 0;
    this.counts = [];
    this.bind();
    this.setGame(game);
  }

  // ------------------------------------------------------------ contract
  setGame(game) {
    this.game = game;
    this.held = [];
    this.waiting = [];
    this.reveal.clear();
    this.toasts.clear();
    this.hud.reset();
    this.tab = null;
    this.shown = game.coins;
    if (this.modalKind && this.modalKind !== 'title') this.closeModal();
    this.update(0, game);
  }

  handle(events, g) {
    this.game = g;
    for (const e of events) {
      switch (e.type) {
        case 'won': this.onWon(e, g); break;
        case 'upgrade':
          this.fresh = true;
          this.panels.patchUpgrades(g);
          this.panels.popUpgrade(e.id);
          if (e.id === 'auto' && e.level === 1) this.say('<b>AUTO CLAW</b> It plays by itself now. Touch the stick and it waits for you.', { kind: 'good', ico: 'up_auto', ms: 5000 });
          if (e.id === 'bulk') this.say('<b>FORKLIFT</b> BUY 3 is open at the crate counter.', { kind: 'good', ico: 'up_bulk', ms: 5000 });
          break;
        case 'crate':
          this.fresh = true;
          if (e.free) this.note('crate', `<b>ON THE HOUSE!</b> ${e.free === e.n ? (e.n === 1 ? 'That crate was free.' : 'Those crates were free.') : `${e.free} of the ${e.n} crates ${e.free === 1 ? 'was' : 'were'} free.`}`, { kind: 'good', ico: 'ic_crate' });
          break;
        case 'unlock': {
          const m = MACHINES[e.ix];
          this.mega(`NEW MACHINE: ${m.name}`, `${m.prizes.length} new prizes that pay ${trim(m.value / MACHINES[e.ix - 1].value)} times more. They are heavier too.`, m.colors.body, 'up_machine', 6500);
          this.audio.play('unlock');
          this.panels.patchMachines(g);
          this.panels.popMachine(e.ix);
          break;
        }
        case 'machine': this.hud.reset(); this.tab = null; break;
        case 'set': {
          const m = MACHINES[e.machine];
          const full = e.kind === 'full';
          this.mega(`${m.name}: ${full ? 'FULL SET!' : 'SET!'}`, full ? `All ${REGULAR_PER_MACHINE} regular prizes. Every prize pays x${trim(RULES.fullMult)} instead of x${trim(RULES.setMult)}.` : `${RULES.setNeed} different prizes. Every prize pays x${trim(RULES.setMult)}.`, m.colors.body, 'ic_trophy', 6000);
          this.audio.play(full ? 'setFull' : 'set');
          break;
        }
        case 'fever_start':
          this.hud.feverStart();
          this.note('fever', `<b>FEVER!</b> ${trim(e.time, 1)} seconds of <em>${mult(e.mult)}</em> pay and a stronger claw.`, { kind: 'hot', ico: 'up_fever', ms: 3000 });
          break;
        case 'fever_end':
          if (e.paid > 0) this.note('fever', `<b>FEVER OVER</b> It paid <em>+${money(e.paid)}</em>.`, { kind: 'hot', ico: 'up_fever', ms: 3000 });
          break;
        case 'slip': this.hint('slip', g.stats.slips <= 4, '<b>IT SLIPPED!</b> Come down on the middle of a prize, or buy IRON GRIP for a stronger hold.', 'up_grip'); break;
        case 'miss': this.hint('miss', g.stats.misses <= 3, '<b>THIN AIR!</b> Bring the claw down right over a prize.', 'ic_claw'); break;
        case 'ending': this.waiting.push(['ending', () => endingModal(g)]); break;
        default:
      }
    }
    if (this.waiting.length) this.nextModal();
  }

  onWon(e, g) {
    const p = PRIZE_BY_ID[e.id];
    const r = RARITY_BY_ID[e.rarity];
    const name = `<b style="color:${r.color}">${esc(p.name)}</b>`;
    const opts = { kind: `prize r-${e.rarity}`, pic: p.id, ms: 3200 };
    this.fresh = true;
    this.hud.win(e);
    if (RANK[e.rarity] >= RANK.L) pop($('#stage'), 'shake');
    if (e.isNew) {
      pop(this.el.chipLoot, 'pop');
      const mode = POP_MIN[this.settings.popups] === undefined ? 'rare' : this.settings.popups;
      if (RANK[e.rarity] >= POP_MIN[mode]) { this.tips.hide(); this.reveal.push(e, g, this.modalKind !== null); } else this.note('new', `<span class="tag new">NEW</span>${name} ${effectText(p, 1)}.`, opts);
    } else if (e.levelUp) this.note('lvup', `<span class="tag lvup">LEVEL ${e.level}</span>${name} ${effectText(p, e.level)}.`, opts);
    if (e.tenth) this.note('tenth', `<b>10TH PRIZE!</b> ${esc(p.name)} paid <em>${mult(g.b.tenth)}</em>: +${money(e.value)}.`, { kind: 'gold', pic: p.id });
    else if (e.twin) this.note('twin', `<b>TWIN!</b> ${esc(p.name)} paid twice: <em>+${money(e.value)}</em>.`, { kind: 'gold', pic: p.id });
    else if (e.lucky) this.note('lucky', `<b>LUCKY DROP!</b> ${esc(p.name)} rolled in by itself: <em>+${money(e.value)}</em>.`, { kind: 'good', pic: p.id });
  }

  update(dt, g) {
    this.game = g;
    // the coins count up to what there is, and drop at once when they are spent
    if (this.shown !== g.coins) {
      const gap = g.coins - this.shown;
      this.shown = dt === 0 || gap < 0 || gap < Math.max(0.01, g.coins * 0.002) ? g.coins : this.shown + gap * Math.min(1, dt * 10);
    }
    text(this.el.coins, money(this.shown));
    this.hud.tick(dt, g, this.isBlocking());
    for (const c of this.counts) {
      c.t = Math.min(1, c.t + dt / 0.9);
      text(c.el, `+${money(c.to * (1 - (1 - c.t) ** 3))}`);
    }
    if (this.counts.length) this.counts = this.counts.filter((c) => c.t < 1 && c.el.isConnected);
    this.slow -= dt;
    if (this.slow > 0 && dt !== 0) return;
    this.slow = 0.12;
    this.panels.patch(g);
    this.hud.slow(g);
    text(this.el.rate, money(Math.max(0, g.profitPerSec())));
    text(this.el.loot, `${g.distinctAll()}/${PRIZES.length}`);
    attr(this.el.muteIco, 'src', `assets/sprites/${this.settings.muted ? 'ic_mute' : 'ic_sound'}.png`);
    cls(document.body, 'muted', this.settings.muted);
    this.tips.refresh();
    if (this.fresh) { this.fresh = false; this.followGame(g); }
  }

  showTitle() { this.openModal('title', titleModal(this.game, this.game.time > 0 || this.game.lifetime > 0), false); }
  showOffline(res) { this.openModal('offline', offlineModal(res)); }
  isBlocking() { return this.modalKind !== null || this.reveal.isOpen; }

  // Escape, Space or Enter: closes what is on top. Returns true when something was.
  dismiss() {
    if (this.reveal.isOpen) return this.reveal.tap();
    if (this.modalKind === 'title') { const b = $('[data-act="play"]'); if (b) b.click(); return true; }
    if (this.modalKind) { this.audio.ui('close'); this.closeModal(); return true; }
    return false;
  }

  // ------------------------------------------------------------ notices
  // A toast, or later when the reveal is in the way.
  say(html, opts) {
    if (!this.reveal.isOpen) { this.toasts.add(html, opts); return; }
    this.held.push([html, opts]);
    if (this.held.length > 3) this.held.shift();
  }
  // A small notice: only when the player wants them, and not the same kind over and over.
  note(kind, html, opts) {
    if (!this.settings.notices) return;
    const gap = QUIET[kind];
    if (gap) {
      const now = performance.now();
      if (now - (this.noteAt[kind] || -1e9) < gap * 1000) return;
      this.noteAt[kind] = now;
    }
    this.say(html, opts);
  }
  // A tip for a new player, twice at most.
  hint(kind, when, html, ico) {
    if (!when || (this.hints[kind] || 0) >= 2) return;
    this.hints[kind] = (this.hints[kind] || 0) + 1;
    this.note(`hint-${kind}`, html, { ico, ms: 5000 });
  }
  // The big notice: a set, a new machine.
  mega(title, sub, color, ico, ms) {
    this.say(`<div class="mega-h">${chrome(title)}</div><span>${sub}</span>`, { kind: 'mega', ico, ms, style: `--mc:${color}` });
  }

  // ------------------------------------------------------------ modals
  openModal(kind, def, closable = true) {
    const card = this.el.card;
    this.modalKind = kind;
    this.closable = closable;
    this.resetStep = 0;
    card.className = `modal-card panel ${def.cls || ''}`;
    card.innerHTML = (def.title ? `<div class="modal-h">${chrome(def.title)}${def.head || ''}<span class="grow"></span>`
      + `${/data-act="close"/.test(def.body) ? '' : '<button class="jelly pink x" data-act="close" aria-label="Close">X</button>'}</div>` : '')
      + `<div class="modal-b">${def.body}</div>`;
    this.el.modal.classList.add('on');
    this.tips.hide();
    pop(card, 'in');
    this.counts = $$('[data-count]', card).map((el) => ({ el, to: Number(el.dataset.count), t: 0 }));
    if (kind === 'ending') this.audio.play('ending');
  }
  closeModal() {
    if (!this.modalKind) return;
    this.modalKind = null;
    this.el.modal.classList.remove('on');
    this.el.card.innerHTML = '';
    this.tips.hide();
    if (this.reveal.waiting && !this.reveal.isOpen) this.reveal.next(); else this.nextModal();
  }
  afterReveal() {
    for (const [html, opts] of this.held.splice(0)) this.toasts.add(html, opts);
    this.nextModal();
  }
  nextModal() {
    if (this.modalKind || this.reveal.isOpen || this.reveal.waiting || !this.waiting.length) return;
    const [kind, make] = this.waiting.shift();
    this.openModal(kind, make());
  }
  toggleModal(kind, make) {
    if (this.modalKind === 'title') return;
    if (this.modalKind === kind) { this.audio.ui('close'); this.closeModal(); return; }
    this.audio.ui('open');
    this.openModal(kind, make());
    if (kind === 'loot') { showTab(this.el.card, this.tab === null ? this.game.machine : this.tab); patchCollection(this.el.card, this.game); }
  }
  // The open modal follows the game: cards are patched in place; odds and stats (no buttons inside) are redrawn.
  followGame(g) {
    if (this.modalKind === 'loot') patchCollection(this.el.card, g);
    const make = LIVE[this.modalKind];
    const body = make && $('.modal-b', this.el.card);
    if (!body) return;
    const html = make(g).body;
    if (body.__h !== html) { const y = body.scrollTop; body.__h = html; body.innerHTML = html; body.scrollTop = y; }
  }

  // ------------------------------------------------------------ tooltips
  tipFor(kind, arg) {
    const g = this.game;
    switch (kind) {
      case 'up': return upgradeTip(g, arg);
      case 'machine': return machineTip(g, Number(arg));
      case 'prize': return prizeTip(g, arg);
      case 'pity': return pityTip(g);
      case 'fill': return fillTip(g);
      case 'fever': return feverTip(g);
      case 'hold': return holdTip();
      case 'lootchip': return lootChipTip(g);
      case 'coins': return coinsTip(g);
      case 'rate': return rateTip(g);
      default: return '';
    }
  }

  // ------------------------------------------------------------ input
  bind() {
    // the page shows the result of a click at once (the events of the action follow in the next frame)
    document.addEventListener('click', (ev) => { this.onClick(ev); this.update(0, this.game); });
    // DROP goes on the press, not the release: it is a timing button
    $('#btnDrop').addEventListener('pointerdown', (ev) => {
      if (ev.button > 0 || this.isBlocking()) return;
      this.skipClick = true;
      this.actions.drop();
      this.update(0, this.game);
    });
    // A clicked button must not keep the focus, or Space would press it again.
    document.addEventListener('pointerup', () => { const a = document.activeElement; if (a && a.tagName === 'BUTTON') a.blur(); });
    document.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.dataset && t.dataset.set === 'volume') {
        this.actions.setSetting('volume', Number(t.value) / 100);
        text($('#volVal'), `${t.value}%`);
      }
    });
  }

  onClick(ev) {
    const node = ev.target.closest ? ev.target : document.body;
    if (this.reveal.isOpen && node.closest('#reveal')) {
      this.audio.ui('click');
      this.reveal.tap(!!node.closest('[data-act="close"]'));
      return;
    }
    const t = node.closest('[data-act],[data-up],[data-crate],[data-machine],[data-tab],[data-set],[data-do]');
    if (!t) {
      if (node === this.el.modal && this.closable) { this.audio.ui('close'); this.closeModal(); } else this.denied(node, ev);
      return;
    }
    const d = t.dataset;
    const a = this.actions;
    if (d.up) { if (!a.buy(d.up)) this.panels.deny(t.closest('.up')); return; }
    if (d.crate) { if (!a.crate(Number(d.crate))) this.panels.denyCrate(); return; }
    if (d.machine !== undefined) { if (Number(d.machine) !== this.game.machine) a.machine(Number(d.machine)); return; }
    if (d.tab !== undefined) { this.audio.ui('tab'); this.tab = Number(d.tab); showTab(this.el.card, this.tab); return; }
    if (d.set) { onSetting(this, t); return; }
    if (d.do) { onSave(this, t); return; }
    switch (d.act) {
      case 'drop': if (this.skipClick) this.skipClick = false; else a.drop(); break;
      case 'auto': a.toggleAuto(); break;
      case 'view': a.view(); break;
      case 'unlock': if (!a.buy('machine')) this.panels.deny(t.closest('.mrow')); break;
      case 'mute': a.setSetting('muted', !this.settings.muted); this.audio.ui('click'); break;
      case 'play': if (this.modalKind === 'title') this.closeModal(); break;
      case 'close': this.audio.ui('close'); this.closeModal(); break;
      case 'loot': this.toggleModal('loot', () => collectionModal(this.game)); break;
      case 'odds': this.toggleModal('odds', () => oddsModal(this.game)); break;
      case 'stats': this.toggleModal('stats', () => statsModal(this.game)); break;
      case 'settings': this.toggleModal('settings', () => settingsModal(this.settings, this.view)); break;
      default:
    }
  }
  // A click on a buy button that is switched off (it lets the click through): shake its row.
  denied(node, ev) {
    const row = node.closest('.up, .crate-buy, .mrow');
    if (!row) return;
    const hit = $$('button:disabled', row).some((b) => { const r = b.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom && r.width > 0; });
    if (!hit || row.classList.contains('maxed')) return;
    this.audio.ui('deny');
    if (row.classList.contains('crate-buy')) this.panels.denyCrate(); else this.panels.deny(row);
  }
}
