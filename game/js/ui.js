// The page around the machine: top bar, panels, modals, the crate reveal, toasts and tooltips.
// It reads the Game and gets its events; every change to the game goes through `actions` (main.js).
import { CRATES, RARITIES, RARITY_BY_ID, LOOT_BY_ID, STAGES, RULES, BETS, TOTAL_REGULAR, fmt } from './data.js';
import { $, text, attr, cls, pop, chrome, short, money } from './ui_dom.js';
import { Panels } from './ui_panels.js';
import { Reveal } from './ui_reveal.js';
import { Tips, Toasts } from './ui_tips.js';
import { titleModal, offlineModal, endingModal, lootModal, paysModal, statsModal, settingsModal } from './ui_modals.js';
import { lootTip, upgradeTip, crateTip, lootChipTip, machineTip, copyLine } from './ui_text.js';
import { RANK } from './ui_cards.js';

const POP_MIN = { all: 0, rare: RANK.R, legend: RANK.L, mythic: RANK.M };
const RESET_WORDS = ['RESET GAME', 'SURE? CLICK AGAIN', 'REALLY WIPE IT ALL?'];

export class UI {
  constructor({ game, actions, settings, sprites, audio }) {
    this.game = game;
    this.actions = actions;
    this.settings = settings;
    this.sprites = sprites;
    this.audio = audio || { ui() {}, reveal() {} };
    for (const r of RARITIES) document.documentElement.style.setProperty(`--r-${r.id}`, r.color);
    this.el = {
      coins: $('#coins'), chipCoins: $('#chipCoins'), rate: $('#rate'), loot: $('#lootCount'), muteIco: $('#muteIco'),
      modal: $('#modal'), card: $('#modalCard'), spin: $('#btnSpin'),
    };
    this.panels = new Panels();
    this.toasts = new Toasts(3);
    this.tips = new Tips((kind, arg) => this.tipFor(kind, arg));
    this.reveal = new Reveal({ audio: this.audio, onClose: () => this.afterReveal() });
    this.held = []; // toasts that wait for the reveal to close
    this.modalKind = null;
    this.closable = true;
    this.waiting = []; // modals that wait for the reveal to close
    this.dirty = true;
    this.slow = 0;
    this.lastSpin = null;
    this.holding = false;
    this.holdT = 0;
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
    this.reveal.close();
    this.waiting = [];
    this.panels.crateKey = '';
    this.panels.clearFeed();
    this.lastSpin = null;
    $('#lastWin').dataset.tier = 'none';
    text($('#lastWinLbl'), 'LAST WIN');
    text($('#lastWinVal'), '0');
    this.refresh(game);
    this.update(0, game);
  }

  handle(events, g) {
    this.game = g;
    const after = [];
    for (const e of events) {
      switch (e.type) {
        case 'spin_end':
          this.lastSpin = e;
          break;
        case 'melt_end': this.lastSpin = e; break; // the scene throws the party; the readout keeps the total for a moment
        case 'upgrade':
          this.dirty = true;
          after.push(() => this.panels.popUpgrade(e.id));
          if (e.id === 'auto') this.say('<b>AUTO SPIN</b> The lever pulls itself now.', { kind: 'good', ico: 'up_auto' });
          if (e.id === 'bulk') this.say(`<b>CROWBAR</b> Open ${e.level > 1 ? 100 : 10} crates at once.`, { kind: 'good', ico: 'up_bulk' });
          break;
        case 'stage': {
          const s = STAGES[e.stage];
          this.say(`<b>${s.name}!</b> ${s.cols}x${s.rows} reels, ${fmt(s.rows ** s.cols)} ways to win.`, { kind: 'gold', ico: 'up_stage', ms: 5000 });
          break;
        }
        case 'crate': this.dirty = true; this.onCrate(e, g); break;
        case 'set':
          this.say(`<b>${CRATES[e.tier].set}: ${e.kind === 'full' ? 'FULL SET' : 'SET'}!</b> All payouts <em>x${e.kind === 'full' ? RULES.setFullMult : RULES.setSmallMult}</em>${e.kind === 'full' ? ` instead of x${RULES.setSmallMult}` : ''}.`, { kind: 'gold big', ico: `crate_${e.crate}`, ms: 6000 });
          break;
        case 'crate_unlock':
          this.dirty = true;
          this.say(`<b>NEW CRATE: ${CRATES[e.tier].name}</b> ${CRATES[e.tier].loot.length} new loot to find.`, { kind: 'pink big', ico: `crate_${e.crate}`, ms: 6000 });
          after.push(() => this.panels.wiggleCrate(e.tier));
          break;
        case 'ending': this.waiting.push(['ending', () => endingModal(g, e)]); break;
        default:
      }
    }
    if (this.dirty) this.refresh(g);
    for (const f of after) f();
    if (this.waiting.length && !this.reveal.isOpen) this.nextModal();
  }

  update(dt, g) {
    this.game = g;
    const p = this.panels;
    text(this.el.coins, fmt(g.coins));
    p.tickUpgrades(g);
    p.tickCrates(g);
    p.tickControls(g);
    cls(document.body, 'melt', g.melt.left > 0);
    if (this.lastSpin) { p.showWin(this.lastSpin, g.spinTime() < 0.45); this.lastSpin = null; }
    if (this.holding && !this.isBlocking()) { this.holdT += dt; if (this.holdT > 0.32) this.actions.spin(); }
    for (const c of this.counts) {
      c.t = Math.min(1, c.t + dt / 0.9);
      text(c.el, `+${fmt(c.to * (1 - (1 - c.t) ** 3))}`);
    }
    if (this.counts.length) this.counts = this.counts.filter((c) => c.t < 1 && c.el.isConnected);
    this.slow -= dt;
    if (this.slow <= 0 || dt === 0) {
      this.slow = 0.25;
      text(this.el.rate, money(Math.max(0, g.profitPerSec())));
      attr(this.el.muteIco, 'src', `assets/sprites/${this.settings.muted ? 'ic_mute' : 'ic_sound'}.png`);
      cls(document.body, 'muted', this.settings.muted);
      this.tips.refresh();
    }
  }

  showTitle() { this.openModal('title', titleModal(this.game, this.game.spins > 0 || this.game.time > 0), false); }
  showOffline(res) { this.openModal('offline', offlineModal(res)); }
  isBlocking() { return this.modalKind !== null; }

  // Escape or Space: closes what is on top. Returns true when something was.
  dismiss() {
    if (this.reveal.isOpen) return this.reveal.tap();
    if (this.modalKind === 'title') { const b = $('[data-act="play"]'); if (b) b.click(); return true; }
    if (this.modalKind) { this.closeModal(); return true; }
    return false;
  }

  // ------------------------------------------------------------ refresh on change
  refresh(g) {
    this.dirty = false;
    this.panels.refreshUpgrades(g);
    this.panels.refreshCrates(g);
    this.panels.refreshMachine(g);
    text(this.el.loot, `${g.distinctAll()}/${TOTAL_REGULAR}`);
    if (this.modalKind === 'loot') this.openModal('loot', lootModal(g), true, true);
  }

  onCrate(e, g) {
    const best = e.drops.reduce((a, d) => (RANK[d.rarity] > RANK[a.rarity] ? d : a), e.drops[0]);
    const anyNew = e.drops.some((d) => d.isNew);
    const mode = POP_MIN[this.settings.popups] === undefined ? 'all' : this.settings.popups;
    const show = RANK[best.rarity] >= POP_MIN[mode] || (mode === 'rare' && anyNew);
    this.panels.pushFeed(e.drops);
    if (anyNew) pop(this.el.loot.parentElement, 'pop');
    if (show) { this.tips.hide(); this.reveal.show(e, g); return; }
    if (!this.settings.notices) return;
    const l = LOOT_BY_ID[best.id];
    const r = RARITY_BY_ID[best.rarity];
    if (e.n === 1) {
      const what = best.isNew ? 'NEW!' : best.levelUp ? `LEVEL UP! Lv ${best.level}` : copyLine(g.loot[best.id] || 1, best.level);
      this.toasts.add(`<b style="color:${r.color}">${l.name}</b> ${what}`, { kind: `drop r-${best.rarity}`, ico: l.id, ms: 2200 });
    } else {
      const nNew = e.drops.filter((d) => d.isNew).length;
      const nUp = e.drops.filter((d) => d.levelUp).length;
      this.toasts.add(`<b>${e.n} x ${CRATES[e.tier].name}</b> ${nNew} new · ${nUp} level ${nUp === 1 ? 'up' : 'ups'} · best: <b style="color:${r.color}">${l.name}</b>`, { kind: `drop r-${best.rarity}`, ico: l.id, ms: 3000 });
    }
  }

  // ------------------------------------------------------------ modals
  openModal(kind, def, closable = true, keepScroll = false) {
    const card = this.el.card;
    const body = keepScroll ? $('.modal-b', card) : null;
    const scroll = body ? body.scrollTop : 0;
    this.modalKind = kind;
    this.closable = closable;
    this.resetStep = 0;
    card.className = `modal-card panel ${def.cls || ''}`;
    card.innerHTML = (def.title ? `<div class="modal-h">${chrome(def.title, 'gold')}${def.head || ''}<span class="grow"></span>`
      + `${/data-act="close"/.test(def.body) ? '' : '<button class="jelly pink x" data-act="close" aria-label="Close">X</button>'}</div>` : '')
      + `<div class="modal-b">${def.body}</div>`;
    this.el.modal.classList.add('on');
    this.tips.hide();
    this.holding = false;
    if (keepScroll) $('.modal-b', card).scrollTop = scroll; else pop(card, 'in');
    this.counts = [...card.querySelectorAll('[data-count]')].map((el) => ({ el, to: Number(el.dataset.count), t: 0 }));
  }
  closeModal() {
    if (!this.modalKind) return;
    this.modalKind = null;
    this.el.modal.classList.remove('on');
    this.el.card.innerHTML = '';
    this.tips.hide();
    this.nextModal();
  }
  // A toast, or later when the crate reveal is in the way.
  say(html, opts) { if (this.reveal.isOpen) this.held.push([html, opts]); else this.toasts.add(html, opts); }
  afterReveal() {
    for (const [html, opts] of this.held.splice(0)) this.toasts.add(html, opts);
    this.nextModal();
  }
  nextModal() {
    if (this.modalKind || this.reveal.isOpen || !this.waiting.length) return;
    const [kind, make] = this.waiting.shift();
    this.openModal(kind, make());
  }
  toggleModal(kind, make) {
    if (this.modalKind === 'title') return;
    if (this.modalKind === kind) { this.audio.ui('close'); this.closeModal(); return; }
    this.audio.ui('open');
    this.openModal(kind, make());
  }

  // ------------------------------------------------------------ tooltips
  tipFor(kind, arg) {
    const g = this.game;
    switch (kind) {
      case 'up': return upgradeTip(g, arg);
      case 'crate': return crateTip(g, Number(arg));
      case 'loot': return lootTip(g, arg);
      case 'lootchip': return lootChipTip(g);
      case 'machine': return machineTip(g);
      case 'coins': return `<b class="tip-h">COINS</b><span class="tip-rar">play money</span><br><span class="tip-row"><i>Won so far</i><em>${money(g.lifetime)}</em></span><span class="tip-row"><i>Biggest win</i><em>${money(g.stats.biggestWin)}</em></span>`;
      case 'rate': return `<b class="tip-h">COINS PER SECOND</b><br>What the machine earns on average with the lever always moving, at this bet.${g.up.auto ? '' : '<br><em>AUTO SPIN keeps it moving for you.</em>'}`;
      case 'bet': return `<b class="tip-h">THE BET</b><br>Every spin costs the bet and pays in step with it.<span class="tip-row"><i>Table limit</i><em>${short(BETS[g.up.limit])}</em></span><span class="tip-sub">Out of coins? The pull is free: nobody goes broke here.</span>`;
      default: return '';
    }
  }

  // ------------------------------------------------------------ input
  bind() {
    // the page shows the result of a click at once (the events of the action follow in the next frame)
    document.addEventListener('click', (ev) => { this.onClick(ev); this.update(0, this.game); });
    this.el.spin.addEventListener('pointerdown', (ev) => {
      if (ev.button > 0) return;
      this.holding = true; this.holdT = 0; this.skipClick = true;
      this.actions.spin();
    });
    const release = () => { this.holding = false; };
    for (const name of ['pointerup', 'pointercancel']) document.addEventListener(name, release);
    window.addEventListener('blur', release);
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
      if (node.closest('[data-act="close"]')) this.reveal.close(); else this.reveal.tap();
      return;
    }
    const t = node.closest('[data-act],[data-up],[data-crate],[data-set],[data-do]');
    if (!t) {
      if (node === this.el.modal && this.closable) { this.audio.ui('close'); this.closeModal(); }
      return;
    }
    const d = t.dataset;
    const a = this.actions;
    if (d.up) { if (!a.buy(d.up)) pop(t.closest('.up'), 'deny'); return; }
    if (d.crate !== undefined) { if (!a.crate(Number(d.crate), Number(d.n))) pop(t.closest('.crate'), 'deny'); return; }
    if (d.set) { this.onSetting(t); return; }
    if (d.do) { this.onSave(t); return; }
    switch (d.act) {
      case 'spin': if (this.skipClick) this.skipClick = false; else a.spin(); break;
      case 'auto': a.toggleAuto(); break;
      case 'bet-down': a.bet(-1); break;
      case 'bet-up': a.bet(1); break;
      case 'bet-max': a.betMax(); break;
      case 'mute': a.setSetting('muted', !this.settings.muted); this.update(0, this.game); break;
      case 'play': if (this.modalKind === 'title') this.closeModal(); break;
      case 'close': this.audio.ui('close'); this.closeModal(); break;
      case 'loot': this.toggleModal('loot', () => lootModal(this.game)); break;
      case 'pays': this.toggleModal('pays', () => paysModal(this.game)); break;
      case 'stats': this.toggleModal('stats', () => statsModal(this.game)); break;
      case 'settings': this.toggleModal('settings', () => settingsModal(this.settings)); break;
      default:
    }
  }

  onSetting(t) {
    const s = this.settings;
    const key = t.dataset.set;
    this.audio.ui('tab');
    if (key === 'popups') {
      this.actions.setSetting('popups', t.dataset.val);
      for (const b of t.parentElement.children) b.classList.toggle('on', b === t);
    } else if (key === 'sound') {
      this.actions.setSetting('muted', !s.muted);
      t.classList.toggle('on', !s.muted);
    } else if (key === 'music' || key === 'notices') {
      this.actions.setSetting(key, !s[key]);
      t.classList.toggle('on', !!s[key]);
    }
    this.update(0, this.game);
  }

  onSave(t) {
    const box = $('#saveCode');
    const msg = $('#setMsg');
    const say = (m, bad = false) => { msg.textContent = m; msg.classList.toggle('bad', bad); };
    const what = t.dataset.do;
    if (what !== 'reset' && this.resetStep) { this.resetStep = 0; text($('[data-do="reset"]'), RESET_WORDS[0]); }
    if (what === 'export') {
      box.value = this.actions.exportSave();
      box.focus(); box.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch { copied = false; }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(box.value).catch(() => {});
      say(copied ? 'Your save code is in the box and on the clipboard.' : 'Your save code is in the box: copy it and keep it safe.');
    } else if (what === 'import') {
      const code = box.value.trim();
      if (!code) { say('Paste a save code in the box first.', true); return; }
      if (this.actions.importSave(code)) { this.closeModal(); this.toasts.add('<b>SAVE LOADED</b> Welcome back.', { kind: 'good', ico: 'ic_save' }); } else say('That is not a Loot Lever save code.', true);
    } else if (what === 'reset') {
      this.resetStep++;
      if (this.resetStep < RESET_WORDS.length) {
        text(t, RESET_WORDS[this.resetStep]);
        say(this.resetStep === 1 ? 'This wipes all coins, upgrades and loot.' : 'Last warning: there is no undo.', true);
        pop(t, 'pop');
      } else { this.resetStep = 0; this.actions.reset(); }
    }
  }
}
