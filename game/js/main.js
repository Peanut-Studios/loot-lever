// Loot Lever wiring: the frame loop, input, saving and window.__pw. The only module that knows all the others.
// docs/ARCHITECTURE.md ("The frame") is the contract.
import { SYMBOLS, WILD, FIRE } from './data.js';
import { Game } from './logic.js';
import { Saver, exportCode, importCode } from './save.js';
import { Scene, loadSprites } from './scene.js';
import { Backdrop } from './backdrop.js';
import { audio } from './audio.js';
import { UI } from './ui.js';

const params = new URLSearchParams(location.search);
const FRESH = params.get('fresh') === '1';
const MANUAL = params.get('manual') === '1';
const seed = params.has('seed') ? Number(params.get('seed')) || 1 : undefined;
const SAVE_EVERY = 5; // seconds
const AWAY_MIN = 60; // seconds away before the machine pays for them

const $ = (id) => document.getElementById(id);
const root = $('root');
const stage = $('stage');
const canvas = $('scene');

// ---------------------------------------------------------------- load
const settings = { volume: 0.7, music: true, muted: false, popups: 'all', notices: true };
function takeSettings(s) {
  if (!s || typeof s !== 'object') return;
  if (Number.isFinite(s.volume)) settings.volume = Math.max(0, Math.min(1, s.volume));
  for (const k of ['music', 'muted', 'notices']) if (typeof s[k] === 'boolean') settings[k] = s[k];
  if (['all', 'rare', 'legend', 'mythic'].includes(s.popups)) settings.popups = s.popups;
}
function applySound() {
  audio.setVolume(settings.volume);
  audio.setMusic(settings.music);
  audio.setMuted(settings.muted);
}

const saver = new Saver({ enabled: !FRESH });
const rec = await saver.load(seed);
let game = rec ? rec.game : new Game(seed);
let savedAt = rec ? rec.savedAt : 0; // when the loaded game was last saved (for the away pay)
if (rec) takeSettings(rec.settings);
if (params.get('mute') === '1') settings.muted = true;

const [sprites] = await Promise.all([
  loadSprites([...SYMBOLS, WILD, FIRE].map((s) => s.id)),
  document.fonts.load('20px "Luckiest Guy"').catch(() => {}),
  document.fonts.load('14px "Rubik"').catch(() => {}),
]);

const scene = new Scene(canvas, sprites);
const backdrop = new Backdrop($('bg'));
let started = false; // the title is up until PLAY: game time waits for it
let saveClock = 0;

function save() { saver.save(game, settings); saveClock = 0; }

// ---------------------------------------------------------------- actions (what a click does)
const actions = {
  spin() {
    const ok = game.pull();
    if (ok) { scene.pressLever(); audio.ui('lever'); }
    return ok;
  },
  toggleAuto() {
    if (!game.up.auto) return false;
    const on = game.toggleAuto();
    audio.ui('click');
    return on;
  },
  bet(delta) {
    const before = game.betIx;
    const ok = game.setBet(before + delta) !== before;
    audio.ui(ok ? 'bet' : 'deny');
    return ok;
  },
  betMax() {
    const before = game.betIx;
    const ok = game.setBet(game.up.limit) !== before;
    audio.ui(ok ? 'bet' : 'deny');
    return ok;
  },
  buy(id) {
    const ok = game.buyUpgrade(id);
    audio.ui(ok ? 'buy' : 'deny');
    return ok;
  },
  crate(t, n = 1) {
    const ok = !!game.openCrates(t, n);
    if (!ok) audio.ui('deny'); // a bought crate makes its own sound (audio.handle)
    return ok;
  },
  setSetting(key, value) {
    takeSettings({ [key]: value });
    applySound();
    if (started) save();
  },
  exportSave() { return exportCode(game, settings); },
  importSave(code) {
    const got = importCode(code, seed);
    if (!got) return false;
    game = got.game;
    takeSettings(got.settings);
    applySound();
    scene.sync(game);
    ui.setGame(game);
    save();
    return true;
  },
  reset() {
    saver.wipe();
    game = new Game(seed);
    savedAt = 0;
    started = false;
    scene.sync(game);
    ui.setGame(game);
    ui.showTitle();
  },
};

const ui = new UI({ game, actions, settings, sprites, audio });
applySound();

// ---------------------------------------------------------------- layout
// The page is designed for 1280x720 (the itch.io embed). Bigger windows scale the whole page up;
// narrow ones stack the columns (style.css) and scroll.
function layout() {
  const w = window.innerWidth; const h = window.innerHeight;
  const s = w > 1000 ? Math.max(1, Math.min(w / 1280, h / 720, 2.5)) : 1;
  document.documentElement.style.setProperty('--s', s.toFixed(4));
  root.classList.toggle('scaled', s > 1.001);
  backdrop.resize(w, h);
  const cw = stage.clientWidth; const ch = stage.clientHeight;
  if (cw > 0 && ch > 0) scene.resize(cw, ch, (window.devicePixelRatio || 1) * (s > 1.001 ? s : 1));
}
const pageScale = () => root.getBoundingClientRect().width / root.offsetWidth || 1;
window.addEventListener('resize', layout);
new ResizeObserver(layout).observe(stage);

// ---------------------------------------------------------------- the frame
function deliver(events) {
  scene.handle(events, game);
  audio.handle(events, game);
  ui.handle(events, game);
  if (started && events.some((e) => e.type === 'crate' || e.type === 'upgrade')) save();
}

let last = performance.now();
let mood = '';
// Frames that drag (no GPU): style.css drops the glass blur and the big effects under body.lite.
// Judged over two seconds of frames (or 45 frames, whichever comes first), so a machine that
// only manages a frame or two a second is caught as well. If the lite page still drags (software
// WebGL), the liquid backdrop gives way to a painted one (`still`, body.still). `ms` and `work` are running averages of the
// time between frames and of the script time in a frame (the smoke test prints them).
const pace = { seen: 0, slow: 0, span: 0, lite: false, still: false, ms: 0, work: 0 };
function watchPace(real) {
  if (document.hidden || real > 3) return; // a pause (hidden tab, a sleeping laptop) is not a slow frame
  pace.ms = pace.ms ? pace.ms * 0.9 + real * 100 : real * 1000;
  if (pace.still) return;
  pace.seen++;
  pace.span += real;
  if (real > 0.03) pace.slow++;
  if (pace.seen < 45 && pace.span < 2) return;
  if (pace.seen >= 3) {
    if (!pace.lite) { if (pace.slow > pace.seen * 2 / 3) { pace.lite = true; document.body.classList.add('lite'); } }
    else if (pace.span / pace.seen > 0.08) { pace.still = true; backdrop.setStill(true); document.body.classList.add('still'); }
  }
  pace.seen = 0; pace.slow = 0; pace.span = 0;
}
function frame(now) {
  watchPace((now - last) / 1000);
  const real = Math.max(0, (now - last) / 1000);
  const dt = Math.min(0.1, real);
  last = now;
  // Game time keeps up with the clock on a slow machine too: up to a second a frame, in slices.
  if (!MANUAL && started) for (let left = Math.min(1, real); left > 1e-9; left -= 0.1) game.step(Math.min(0.1, left));
  deliver(game.events.splice(0));
  scene.update(dt);
  backdrop.update(dt);
  ui.update(dt, game);
  if (scene.mood !== mood) { mood = scene.mood; backdrop.setMood(mood || 'calm'); }
  backdrop.draw();
  scene.draw();
  if (started) { saveClock += dt; if (saveClock >= SAVE_EVERY) save(); }
  const work = performance.now() - now;
  pace.work = pace.work ? pace.work * 0.9 + work * 0.1 : work;
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- input
function begin() {
  if (started) return;
  started = true;
  audio.unlock();
  applySound();
  last = performance.now();
  if (savedAt) {
    const paid = game.applyOffline((Date.now() - savedAt) / 1000);
    savedAt = 0;
    if (paid) { ui.showOffline(paid); save(); }
  }
}
document.addEventListener('click', (ev) => {
  if (ev.target.closest && ev.target.closest('[data-act="play"]')) begin();
});
for (const name of ['pointerdown', 'keydown']) document.addEventListener(name, () => audio.unlock(), { once: true, capture: true });

const typing = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
document.addEventListener('keydown', (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (ev.code === 'Escape') { if (typing(ev.target)) ev.target.blur(); else ui.dismiss(); return; }
  if (typing(ev.target)) return;
  if (ev.code === 'Space' || ev.code === 'Enter') {
    if (ev.code === 'Enter' && !ui.reveal.isOpen && !ui.isBlocking()) return;
    ev.preventDefault();
    if (ui.reveal.isOpen || ui.isBlocking()) { if (!ev.repeat) ui.dismiss(); } else actions.spin();
  }
});
document.addEventListener('keyup', (ev) => { if (ev.code === 'Space' && !typing(ev.target)) ev.preventDefault(); });

const local = (ev) => {
  const r = canvas.getBoundingClientRect();
  const s = pageScale();
  return [(ev.clientX - r.left) / s, (ev.clientY - r.top) / s];
};
canvas.addEventListener('pointerdown', (ev) => {
  if (ev.button > 0 || ui.isBlocking()) return;
  const [x, y] = local(ev);
  if (scene.hitLever(x, y)) actions.spin();
});
canvas.addEventListener('pointermove', (ev) => {
  const [x, y] = local(ev);
  canvas.style.cursor = scene.hitLever(x, y) ? 'pointer' : '';
});

// ---------------------------------------------------------------- saving and coming back
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (!started) return;
  if (document.hidden) { hiddenAt = Date.now(); save(); return; }
  // The frame loop sleeps in a hidden tab: pay for a long absence like a closed game.
  const away = hiddenAt ? (Date.now() - hiddenAt) / 1000 : 0;
  hiddenAt = 0;
  last = performance.now();
  if (!MANUAL && away > AWAY_MIN) {
    const paid = game.applyOffline(away);
    if (paid && !ui.isBlocking()) ui.showOffline(paid);
  }
});
window.addEventListener('pagehide', () => { if (started) save(); });

// ---------------------------------------------------------------- go
layout();
scene.sync(game);
ui.showTitle();
requestAnimationFrame(frame);

// Hooks for the browser smoke test (tests/smoke.mjs). Keep these.
window.__pw = {
  get game() { return game; },
  settings, scene, ui, audio, saver, pace,
  // Moves game time by `sec` in slices of at most 0.1 s; each slice's events go out as in a frame.
  // `advance(0)` only sends out what is waiting and refreshes the page, without waiting for a frame.
  advance(sec) {
    deliver(game.events.splice(0)); // what a click left waiting for the next frame
    let left = sec;
    while (left > 1e-9) {
      const dt = Math.min(0.1, left);
      left -= dt;
      game.step(dt);
      deliver(game.events.splice(0));
    }
    ui.update(0, game);
  },
  save,
  // Runs a bot action ({ type: 'spin' | 'auto' | 'bet' | 'upgrade' | 'crate', ... }) through `actions`.
  act(a) {
    let ok = false;
    if (!a) return ok;
    if (a.type === 'spin') ok = actions.spin();
    else if (a.type === 'auto') ok = game.autoOn ? true : !!actions.toggleAuto();
    else if (a.type === 'bet') ok = a.ix === game.betIx ? true : (actions.bet(a.ix - game.betIx), game.betIx === a.ix);
    else if (a.type === 'upgrade') ok = actions.buy(a.id);
    else if (a.type === 'crate') ok = actions.crate(a.tier, a.n || 1);
    ui.update(0, game);
    return ok;
  },
};
document.body.dataset.ready = '1';
