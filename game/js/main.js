// Loot Lever wiring: the frame loop, input, saving and window.__pw. The only module that knows all the others.
// docs/ARCHITECTURE.md is the contract.
import { Game } from './logic.js';
import { RULES } from './data.js';
import { Saver, exportCode, importCode } from './save.js';
import { Scene } from './scene.js';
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
const settings = { volume: 0.7, music: true, muted: false, popups: 'rare', notices: true, view: 'front', clickDrop: true, fps: 60 };
function takeSettings(s) {
  if (!s || typeof s !== 'object') return;
  if (Number.isFinite(s.volume)) settings.volume = Math.max(0, Math.min(1, s.volume));
  for (const k of ['music', 'muted', 'notices', 'clickDrop']) if (typeof s[k] === 'boolean') settings[k] = s[k];
  if (['all', 'rare', 'legend', 'mythic'].includes(s.popups)) settings.popups = s.popups;
  if (['front', 'top'].includes(s.view)) settings.view = s.view;
  if (s.fps === 30 || s.fps === 60) settings.fps = s.fps;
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

await Promise.all([
  document.fonts.load('20px "Luckiest Guy"').catch(() => {}),
  document.fonts.load('14px "Rubik"').catch(() => {}),
]);

const scene = new Scene(canvas);
scene.setView(settings.view);
scene.setFps(settings.fps);
let started = false; // the title is up until PLAY: game time waits for it
let saveClock = 0;

function save() { saver.save(game, settings); saveClock = 0; }

// ---------------------------------------------------------------- actions (what a click does)
const actions = {
  // Send the claw over a spot of the machine (metres) and, with `drop`, down when it gets there.
  aim(x, z, drop = settings.clickDrop) { game.idle = 0; return game.aimAt(x, z, drop, false); },
  drop() {
    const ok = game.drop();
    audio.ui(ok ? 'drop' : 'deny');
    return ok;
  },
  toggleAuto() {
    const ok = game.toggleAuto();
    audio.ui(ok ? 'click' : 'deny');
    return ok;
  },
  buy(id) {
    const ok = game.buyUpgrade(id);
    audio.ui(ok ? 'buy' : 'deny');
    return ok;
  },
  crate(n = 1) {
    const ok = game.buyCrate(n);
    if (!ok) audio.ui('deny'); // a bought crate makes its own sound (audio.handle)
    return ok;
  },
  machine(ix) {
    const ok = game.setMachine(ix);
    audio.ui(ok ? 'tab' : 'deny');
    return ok;
  },
  view(v) {
    takeSettings({ view: v || (settings.view === 'front' ? 'top' : 'front') });
    scene.setView(settings.view);
    audio.ui('click');
    if (started) save();
    return settings.view;
  },
  setSetting(key, value) {
    takeSettings({ [key]: value });
    applySound();
    scene.setView(settings.view);
    scene.setFps(settings.fps);
    if (started) save();
  },
  exportSave() { return exportCode(game, settings); },
  importSave(code) {
    const got = importCode(code, seed);
    if (!got) return false;
    game = got.game;
    takeSettings(got.settings);
    applySound();
    scene.setView(settings.view);
    scene.setFps(settings.fps);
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

const view = {
  project: (x, y, z) => scene.project(x, y, z),
  prizeAt: (cx, cy) => scene.prizeAt(cx, cy),
  // For the settings: the screen's rate, how many frames a second the machine draws on it, and what draws them.
  screen: () => ({ hz: Math.round(display.hz), fps: Math.round(display.hz / scene.every), ...scene.gpu() }),
};
const ui = new UI({ game, actions, settings, audio, view });
applySound();

// ---------------------------------------------------------------- layout
// The page is designed for 1280x720 (the itch.io embed). Bigger windows scale the whole page up;
// narrow ones stack the columns (style.css) and scroll.
function layout() {
  const w = window.innerWidth; const h = window.innerHeight;
  const s = w > 1000 ? Math.max(1, Math.min(w / 1280, h / 720, 2.5)) : 1;
  document.documentElement.style.setProperty('--s', s.toFixed(4));
  root.classList.toggle('scaled', s > 1.001);
  const cw = stage.clientWidth; const ch = stage.clientHeight;
  // the 3D picture never has more than 1.5 device pixels per page pixel: sharper costs a lot and shows little
  if (cw > 0 && ch > 0) scene.resize(cw, ch, Math.min(1.5, (window.devicePixelRatio || 1) * (s > 1.001 ? s : 1)));
}
window.addEventListener('resize', layout);
new ResizeObserver(layout).observe(stage);

// ---------------------------------------------------------------- the frame
function deliver(events) {
  if (events.some((e) => e.type === 'machine')) scene.sync(game);
  scene.handle(events, game);
  audio.handle(events, game);
  ui.handle(events, game);
  if (started && events.some((e) => e.type === 'crate' || e.type === 'upgrade' || e.type === 'won')) saveSoon = true;
}

let last = performance.now();
let saveSoon = false;
// Frames that drag: style.css calms the effects under body.lite and the scene drops its extras
// (scene.setLite). `ms` and `work` are running averages of the time between frames and of the
// script time in a frame (the smoke test prints them).
const pace = { seen: 0, slow: 0, span: 0, lite: false, ms: 0, work: 0 };
function watchPace(real) {
  if (document.hidden || real > 3) return; // a pause (hidden tab, a sleeping laptop) is not a slow frame
  pace.ms = pace.ms ? pace.ms * 0.9 + real * 100 : real * 1000;
  if (pace.lite) return;
  pace.seen++;
  pace.span += real;
  if (real > 0.03) pace.slow++;
  if (pace.seen < 45 && pace.span < 2) return;
  if (pace.seen >= 3 && pace.slow > pace.seen * 2 / 3) { pace.lite = true; document.body.classList.add('lite'); scene.setLite(true); }
  pace.seen = 0; pace.slow = 0; pace.span = 0;
}
// How fast the screen offers frames: the middle half of the last 60 gaps between two of them (a few late
// or early frames do not count). The scene needs it to spread its frames evenly.
const gaps = [];
const display = { hz: 60 };
function watchScreen(real) {
  if (document.hidden || real < 0.002 || real > 0.1) return;
  gaps.push(real);
  if (gaps.length < 60) return;
  gaps.sort((a, b) => a - b);
  let sum = 0;
  for (let i = 15; i < 45; i++) sum += gaps[i];
  display.hz = 30 / sum;
  gaps.length = 0;
  scene.setRate(display.hz);
}
function frame(now) {
  const real = Math.max(0, (now - last) / 1000);
  watchPace(real);
  watchScreen(real);
  const dt = Math.min(0.1, real);
  last = now;
  // Game time keeps up with the clock on a slow machine too: up to half a second a frame.
  if (!MANUAL && started) game.step(Math.min(0.5, real));
  deliver(game.events.splice(0));
  // The rules move in sixtieths of a second; the scene draws the claw and the prizes where they are
  // between two steps (game.blend), so they move evenly on a screen of any rate.
  game.blend(MANUAL || !started ? 1 : game.acc / RULES.dt);
  scene.update(dt, game);
  game.unblend();
  audio.frame(game, dt);
  ui.update(dt, game);
  scene.draw(); // the scene itself skips the frame when nothing on it changed
  if (started) { saveClock += dt; if (saveClock >= SAVE_EVERY || (saveSoon && saveClock > 1)) { saveSoon = false; save(); } }
  pace.work = pace.work ? pace.work * 0.9 + (performance.now() - now) * 0.1 : performance.now() - now;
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
    const seconds = (Date.now() - savedAt) / 1000;
    savedAt = 0;
    if (paid) { ui.showOffline({ coins: paid, seconds }); save(); }
  }
}
document.addEventListener('click', (ev) => {
  if (ev.target.closest && ev.target.closest('[data-act="play"]')) begin();
});
for (const name of ['pointerdown', 'keydown']) document.addEventListener(name, () => audio.unlock(), { once: true, capture: true });

// The stick: arrows or WASD move the claw, Space or Enter drops it.
const keys = new Set();
const STICK = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
function stick() {
  let x = 0; let z = 0;
  for (const k of keys) { x += STICK[k][0]; z += STICK[k][1]; }
  if (settings.view === 'top') { /* same directions: up on the screen is the back of the machine */ }
  game.steer(Math.sign(x), Math.sign(z));
}
const typing = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
document.addEventListener('keydown', (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (ev.code === 'Escape') { if (typing(ev.target)) ev.target.blur(); else ui.dismiss(); return; }
  if (typing(ev.target)) return;
  if (STICK[ev.code]) {
    ev.preventDefault();
    if (!started || ui.isBlocking()) return;
    keys.add(ev.code); stick();
    return;
  }
  if (ev.code === 'KeyC' && started && !ui.isBlocking()) { actions.view(); return; }
  if (ev.code === 'Space' || ev.code === 'Enter') {
    if (ev.code === 'Enter' && !ui.isBlocking()) return;
    ev.preventDefault();
    if (ui.isBlocking()) { if (!ev.repeat) ui.dismiss(); } else if (started && !ev.repeat) actions.drop();
  }
});
document.addEventListener('keyup', (ev) => {
  if (STICK[ev.code]) { keys.delete(ev.code); stick(); }
  if (ev.code === 'Space' && !typing(ev.target)) ev.preventDefault();
});
window.addEventListener('blur', () => { keys.clear(); game.steer(0, 0); });

// A click or tap in the machine sends the claw there.
canvas.addEventListener('pointerdown', (ev) => {
  if (ev.button > 0 || !started || ui.isBlocking()) return;
  const at = scene.pick(ev.clientX, ev.clientY);
  if (at) actions.aim(at.x, at.z);
});

// ---------------------------------------------------------------- saving and coming back
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (!started) return;
  if (document.hidden) { hiddenAt = Date.now(); keys.clear(); game.steer(0, 0); save(); return; }
  // The frame loop sleeps in a hidden tab: pay for a long absence like a closed game.
  const away = hiddenAt ? (Date.now() - hiddenAt) / 1000 : 0;
  hiddenAt = 0;
  last = performance.now();
  if (!MANUAL && away > AWAY_MIN) {
    const paid = game.applyOffline(away);
    if (paid && !ui.isBlocking()) ui.showOffline({ coins: paid, seconds: away });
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
    deliver(game.events.splice(0));
    let left = sec;
    while (left > 1e-9) {
      const dt = Math.min(0.1, left);
      left -= dt;
      game.step(dt);
      deliver(game.events.splice(0));
    }
    scene.update(0, game);
    ui.update(0, game);
  },
  save,
  // Runs a bot action ({ type: 'aim' | 'auto' | 'upgrade' | 'crate' | 'machine', ... }) through `actions`.
  act(a) {
    let ok = false;
    if (!a) return ok;
    if (a.type === 'aim') ok = actions.aim(a.x, a.z, true);
    else if (a.type === 'auto') ok = actions.toggleAuto();
    else if (a.type === 'upgrade') ok = actions.buy(a.id);
    else if (a.type === 'crate') ok = actions.crate(a.n || 1);
    else if (a.type === 'machine') ok = actions.machine(a.ix);
    ui.update(0, game);
    return ok;
  },
};
document.body.dataset.ready = '1';
