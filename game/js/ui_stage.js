// What lies over the machine: DROP, AUTO and the camera button, the how-to line, the FEVER meter, the read-out
// of the prize under the claw, the "+coins" pop-ups over the chute and the tooltip of the prize under the pointer.
import { RULES, RANK, PRIZE_BY_ID } from './data.js';
import { $, text, attr, cls, css, pop, prizeSrc, money, mult } from './ui_dom.js';
import { HOLD, prizeTip } from './ui_text.js';

const POP_GAP = 0.13; // seconds between two pop-ups: wins that come faster are added up
const TIP_EVERY = 0.09; // seconds between two looks at what is under the pointer
const touchOnly = () => window.matchMedia && window.matchMedia('(hover: none)').matches;

export class Hud {
  constructor({ view, tips, settings }) {
    this.view = view;
    this.tips = tips;
    this.settings = settings;
    this.el = {
      stage: $('#stage'), canvas: $('#scene'), pops: $('#pops'), drop: $('#btnDrop'), auto: $('#btnAuto'), howto: $('#howto'),
      fever: $('#fever'), feverWord: $('#feverWord'), feverFill: $('#feverFill'), feverNum: $('#feverNum'),
      under: $('#under'), underPic: $('#underPic'), underLbl: $('#underLbl'), underName: $('#underName'), underPay: $('#underPay'), underHold: $('#underHold'),
    };
    this.ptr = null; // the mouse over the canvas, in client pixels
    this.tipT = 0;
    this.bag = null; // wins waiting for the next pop-up
    this.popT = 0;
    this.underKey = '';
    const c = this.el.canvas;
    c.addEventListener('pointermove', (ev) => { if (ev.pointerType !== 'touch') this.ptr = { x: ev.clientX, y: ev.clientY }; });
    c.addEventListener('pointerleave', () => { this.ptr = null; this.tips.hideFree(); });
    c.addEventListener('pointerdown', () => { this.tips.hideFree(); this.tipT = 0.4; });
  }

  reset() {
    this.el.pops.innerHTML = '';
    this.bag = null;
    this.underKey = '';
  }

  // Every frame: only what moves with the claw and the clock.
  tick(dt, g, blocked) {
    const e = this.el;
    attr(e.drop, 'disabled', !g.canDrop());
    this.fever(g);
    this.under(g);
    this.popT -= dt;
    if (this.bag && this.popT <= 0) this.flush();
    if (!this.ptr || blocked) return;
    this.tipT -= dt;
    if (this.tipT > 0) return;
    this.tipT = TIP_EVERY;
    const b = this.view.prizeAt(this.ptr.x, this.ptr.y);
    css(e.canvas, 'cursor', b ? 'pointer' : 'crosshair');
    if (b && PRIZE_BY_ID[b.id]) this.tips.showAt(prizeTip(g, b.id, true), this.ptr.x, this.ptr.y); else this.tips.hideFree();
  }

  // A few times a second: what only changes with a purchase or a win.
  slow(g) {
    const e = this.el;
    attr(e.auto, 'hidden', !(g.up.auto > 0));
    cls(e.auto, 'on', g.autoOn && g.up.auto > 0);
    const newbie = g.stats.won < 3 && !g.up.auto;
    cls(e.howto, 'off', !newbie);
    if (newbie) {
      const tap = touchOnly() ? 'TAP' : 'CLICK';
      text(e.howto, this.settings.clickDrop ? `${tap} A PRIZE TO GRAB IT${touchOnly() ? '' : '  ·  OR ARROWS + SPACE'}` : `${tap} TO MOVE THE CLAW, THEN PRESS DROP`);
    }
  }

  fever(g) {
    const e = this.el;
    const on = g.inFever();
    cls(e.fever, 'on', on);
    cls(document.body, 'hot', on);
    const f = on ? g.fever.left / Math.max(g.fever.left, g.feverTime()) : Math.min(1, g.fever.pts / RULES.feverNeed);
    css(e.feverFill, 'transform', `scaleX(${(Math.round(f * 200) / 200).toFixed(3)})`);
    text(e.feverWord, on ? `FEVER ${mult(g.feverMult())}` : 'FEVER');
    text(e.feverNum, on ? `${g.fever.left.toFixed(1)}s` : `${Math.floor(f * 100)}%`);
  }
  feverStart() { pop(this.el.fever, 'pop'); pop(this.el.stage, 'shake'); }

  // The prize the claw carries, or the one it would come down on.
  under(g) {
    const e = this.el;
    const c = g.claw;
    const held = c.held;
    const b = held || (c.phase === 'ready' || c.phase === 'down' || c.phase === 'close' ? g.under() : null);
    const p = b && PRIZE_BY_ID[b.id];
    const key = p ? `${p.id}|${held ? 1 : 0}` : '';
    if (key !== this.underKey) {
      this.underKey = key;
      cls(e.under, 'none', !p);
      cls(e.under, 'held', !!held);
      text(e.underLbl, held ? 'IN THE CLAW' : 'UNDER THE CLAW');
      text(e.underName, p ? p.name : 'NOTHING THERE');
      if (p) { attr(e.underPic, 'src', prizeSrc(p.id)); attr(e.under, 'data-r', p.rarity); }
    }
    if (!p) return;
    text(e.underPay, money(g.valueOf(p)));
    const word = g.holdWord(p);
    text(e.underHold, HOLD[word].word);
    attr(e.underHold, 'data-hold', word);
  }

  // ------------------------------------------------------------ "+coins" over the chute
  win(ev) {
    const bag = this.bag || (this.bag = { value: 0, n: 0, rarity: 'C', tag: '' });
    bag.value += ev.value; bag.n++;
    if (RANK[ev.rarity] > RANK[bag.rarity]) bag.rarity = ev.rarity;
    if (ev.tenth) bag.tag = '10TH!'; else if (ev.twin && !bag.tag) bag.tag = 'TWIN!'; else if (ev.lucky && !bag.tag) bag.tag = 'LUCKY!';
    if (this.popT <= 0) this.flush();
  }
  flush() {
    const bag = this.bag;
    this.bag = null;
    this.popT = POP_GAP;
    if (!bag) return;
    const e = this.el;
    while (e.pops.children.length >= 7) e.pops.firstElementChild.remove();
    const at = this.chute();
    const el = document.createElement('div');
    el.className = `cpop r-${bag.rarity}`;
    el.style.left = `${Math.round(at.x)}px`; el.style.top = `${Math.round(at.y)}px`;
    el.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 50)}px`);
    el.innerHTML = `<b>+${money(bag.value)}</b>${bag.tag ? `<i>${bag.tag}</i>` : bag.n > 1 ? `<i>x${bag.n}</i>` : ''}`;
    el.addEventListener('animationend', () => el.remove());
    e.pops.appendChild(el);
    setTimeout(() => el.remove(), 2000); // when animations are off
  }
  // Where the chute is, in the stage's own pixels (the page may be scaled).
  chute() {
    const st = this.el.stage;
    const at = this.view.project(-2.1, 1.4, 1.7);
    if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) {
      const r = st.getBoundingClientRect();
      const s = r.width / st.offsetWidth || 1;
      const x = (at.x - r.left) / s; const y = (at.y - r.top) / s;
      if (x > 0 && x < st.clientWidth && y > 0 && y < st.clientHeight) return { x: Math.max(50, Math.min(st.clientWidth - 50, x)), y: Math.max(70, y) };
    }
    return { x: st.clientWidth * 0.17, y: st.clientHeight - 130 };
  }
}
