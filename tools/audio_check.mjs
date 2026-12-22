// Measures every sound of Loot Lever, because nobody can listen in CI.
// Usage: node tools/audio_check.mjs [--wav <dir>]     (about 20 seconds; exits 1 when a check fails)
//
// 1. Offline: every sound is rendered through the real Player and mix (game/js/audio*.js) in an
//    OfflineAudioContext at volume 0.7 and measured. One line per sound: peak, loudness (the loudest 100 ms,
//    K-weighted with a 200 Hz high pass: about what a laptop speaker plays), onset and length.
//    A sound FAILS when it is silent or too quiet, when it starts late (more than 15 ms of silence, or a weak
//    first 30 ms), when it alone reaches the limiter, or when it runs longer than it should.
// 2. Scenarios: 20 s of auto spin at full speed, a meltdown, a mythic reveal over music and a pile-up of
//    everything at volume 1. Each is rendered with and without the limiter: the output may never clip and the
//    limiter may only change a small share of the signal.
// 3. Live: the game's own `audio` on a real AudioContext: silent and harmless before unlock(), every sound
//    starts at the context's clock, a flood of events stays under the voice cap, every voice unplugs itself,
//    and the music keeps time, stops in a hidden tab and comes back without a burst of late notes.
// --wav <dir> also writes the scenarios and a few sounds as WAV files (never into the repo).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const started = Date.now();
const wavDir = process.argv.includes('--wav') ? process.argv[process.argv.indexOf('--wav') + 1] : null;
if (wavDir) fs.mkdirSync(wavDir, { recursive: true });
const here = path.dirname(new URL(import.meta.url).pathname);
const server = await serve(path.join(here, '..'));
const browser = await chromium.launch();
const fails = [];
const fail = (msg) => { fails.push(msg); };
async function open() {
  const p = await browser.newPage();
  p.on('pageerror', (e) => fail(`page error: ${e}`));
  p.on('console', (m) => { if (m.type() === 'error') fail(`console error: ${m.text()}`); });
  await p.goto(`http://127.0.0.1:${server.address().port}/tools/audio_check.html`);
  await p.waitForSelector('body[data-ready="1"]', { timeout: 15000 });
  return p;
}
// The offline jobs run side by side, each on its own page; every job collects its lines and they print in order.
const job = async (fn) => { const page = await open(); const out = []; const data = await fn(page, (line) => out.push(line), (spec) => page.evaluate((s) => check.measure(s), spec)); await page.close(); return { out, data }; };
const print = (j) => { for (const line of j.out) console.log(line); };
const page0 = await open();
const K = await page0.evaluate(() => ({ lens: check.lens, KNEE: check.KNEE, CEIL: check.CEIL, LIMITS: check.LIMITS, volume: check.DEFAULT_VOLUME, BPM: check.BPM, bars: check.bars, names: check.names }));
await page0.close();
const VOL = K.volume;
const saveWav = (name, r) => { if (wavDir && r.wav) fs.writeFileSync(path.join(wavDir, `${name.replace(/[^a-z0-9]+/gi, '_')}.wav`), Buffer.from(r.wav, 'base64')); };
const f3 = (x) => x.toFixed(3);
const f1 = (x) => x.toFixed(1);

// ---------------------------------------------------------------- 1. every sound
const ev = (events, game) => [[0, 'ev', events, game]];
const end = (o) => ({ type: 'spin_end', tier: 'none', total: 0, bet: 1, fires: 0, jackpot: 0, lucky: 0, refund: 0, ...o });
const start = (dur, free = false) => ({ type: 'spin_start', dur, free });
// [label, acts, { max: seconds it may last, cls: how loud it must be, sound: its name in SOUNDS (its declared length), opts }]
// cls: 'main' a sound the player must not miss, 'small' a quiet one by design, 'tiny' the ticks of auto spin at speed.
const CASES = [
  ['spin 1.10 s, 3 reels', ev([start(1.1)], { cols: 3 }), { max: 1.55, cls: 'main', sound: 'spin', opts: { dur: 1.1 } }],
  ['spin 1.10 s, 6 reels, free', ev([start(1.1, true)], { cols: 6 }), { max: 1.55, cls: 'main', sound: 'spin', opts: { dur: 1.1 } }],
  ['spin 0.57 s, 5 reels', ev([start(0.57)], { cols: 5 }), { max: 1.0, cls: 'main', sound: 'spin', opts: { dur: 0.57 } }],
  ['spin 0.22 s (at speed)', ev([start(0.22)], { cols: 5 }), { max: 0.12, cls: 'tiny', sound: 'spin', opts: { mode: 'fast' } }],
  ['spin 0.22 s, free', ev([start(0.22, true)], { cols: 5 }), { max: 0.2, cls: 'tiny' }],
  ['win, small', ev([end({ tier: 'win', total: 1.5 })]), { max: 1.1, cls: 'main', sound: 'win' }],
  ['win, large', ev([end({ tier: 'win', total: 11 })]), { max: 1.1, cls: 'main', sound: 'win' }],
  ['win (at speed)', [[0, 'play', 'win', { fast: true, size: 0.3 }]], { max: 0.5, cls: 'small', sound: 'win', opts: { fast: true } }],
  ['big', ev([end({ tier: 'big', total: 20 })]), { max: 2.1, cls: 'main', sound: 'big' }],
  ['big (short form)', [[0, 'play', 'bigMini']], { max: 0.9, cls: 'main', sound: 'bigMini' }],
  ['mega', ev([end({ tier: 'mega', total: 60 })]), { max: 3.4, cls: 'main', sound: 'mega' }],
  ['insane', ev([end({ tier: 'insane', total: 200 })]), { max: 5.2, cls: 'main', sound: 'insane' }],
  ['jackpot', ev([end({ tier: 'win', total: 500, jackpot: 490 })]), { max: 4.8, cls: 'main', sound: 'jackpot' }],
  ['jackpot (short form)', [[0, 'play', 'jackpotMini']], { max: 1.7, cls: 'main', sound: 'jackpotMini' }],
  ['lucky (Loaded Die)', ev([end({ lucky: 3 })]), { max: 0.9, cls: 'small', sound: 'lucky' }],
  ['lucky (at speed)', [[0, 'play', 'lucky', { fast: true }]], { max: 0.7, cls: 'small' }],
  ['refund (Stone Face)', ev([end({ refund: 1 })]), { max: 0.5, cls: 'small', sound: 'refund' }],
  ['1 FIRE', ev([end({ fires: 1 })]), { max: 0.6, cls: 'small', sound: 'fire1' }],
  ['2 FIRE', ev([end({ fires: 2 })]), { max: 1.1, cls: 'main', sound: 'fire2' }],
  ['2 FIRE (at speed)', [[0, 'play', 'fire2', { fast: true }]], { max: 0.9, cls: 'small' }],
  ['melt_start', ev([end({ fires: 3 }), { type: 'melt_start', spins: 8, mult: 3, fires: 3 }]), { max: 2.1, cls: 'main', sound: 'melt' }],
  ['melt_start (at speed)', [[0, 'play', 'melt', { fast: true }]], { max: 1.3, cls: 'main', sound: 'melt', opts: { fast: true } }],
  ['melt_more', ev([end({ fires: 3 }), { type: 'melt_more', add: 4, left: 9 }]), { max: 0.9, cls: 'main', sound: 'more' }],
  ['melt_end', ev([{ type: 'melt_end', total: 99 }]), { max: 1.9, cls: 'main', sound: 'meltEnd' }],
  ['melt_end (at speed)', [[0, 'play', 'meltEnd', { fast: true }]], { max: 1.4, cls: 'main', sound: 'meltEnd', opts: { fast: true } }],
  ['upgrade', ev([{ type: 'upgrade', id: 'juice', level: 2 }]), { max: 1.1, cls: 'main', sound: 'upgrade' }],
  ['stage (BIGGER MACHINE)', ev([{ type: 'upgrade', id: 'stage', level: 2 }, { type: 'stage', stage: 2 }]), { max: 3.6, cls: 'main', sound: 'stage' }],
  ['crate x1', ev([{ type: 'crate', n: 1 }]), { max: 0.9, cls: 'main', sound: 'crate' }],
  ['crate x10', ev([{ type: 'crate', n: 10 }]), { max: 0.9, cls: 'main', sound: 'crate10' }],
  ['crate x100', ev([{ type: 'crate', n: 100 }]), { max: 1.3, cls: 'main', sound: 'crate100' }],
  ['reveal C', [[0, 'reveal', 'C', false]], { max: 0.3, cls: 'small', sound: 'revealC' }],
  ['reveal U', [[0, 'reveal', 'U', false]], { max: 0.6, cls: 'small', sound: 'revealU' }],
  ['reveal R', [[0, 'reveal', 'R', false]], { max: 1.1, cls: 'main', sound: 'revealR' }],
  ['reveal E', [[0, 'reveal', 'E', false]], { max: 2.1, cls: 'main', sound: 'revealE' }],
  ['reveal L', [[0, 'reveal', 'L', false]], { max: 3.2, cls: 'main', sound: 'revealL' }],
  ['reveal M', [[0, 'reveal', 'M', false]], { max: 10.3, cls: 'main', sound: 'revealM' }],
  ['reveal C, new', [[0, 'reveal', 'C', true]], { max: 0.85, cls: 'small' }],
  ['reveal R, new', [[0, 'reveal', 'R', true]], { max: 1.1, cls: 'main' }],
  ['new tag alone', [[0, 'play', 'newTag']], { max: 0.8, cls: 'small', sound: 'newTag' }],
  ['set', ev([{ type: 'set', kind: 'set' }]), { max: 1.9, cls: 'main', sound: 'set' }],
  ['full set', ev([{ type: 'set', kind: 'full' }]), { max: 3.2, cls: 'main', sound: 'setFull' }],
  ['crate_unlock', ev([{ type: 'crate_unlock' }]), { max: 2.2, cls: 'main', sound: 'unlock' }],
  ['ending', ev([{ type: 'ending' }]), { max: 7.2, cls: 'main', sound: 'ending' }],
  ['ui click', [[0, 'ui', 'click']], { max: 0.15, cls: 'small', sound: 'uiClick' }],
  ['ui buy', [[0, 'ui', 'buy']], { max: 0.5, cls: 'main', sound: 'uiBuy' }],
  ['ui deny', [[0, 'ui', 'deny']], { max: 0.4, cls: 'main', sound: 'uiDeny' }],
  ['ui tab', [[0, 'ui', 'tab']], { max: 0.2, cls: 'small', sound: 'uiTab' }],
  ['ui open', [[0, 'ui', 'open']], { max: 0.5, cls: 'main', sound: 'uiOpen' }],
  ['ui close', [[0, 'ui', 'close']], { max: 0.45, cls: 'main', sound: 'uiClose' }],
  ['ui lever', [[0, 'ui', 'lever']], { max: 0.6, cls: 'main', sound: 'uiLever' }],
  ['ui bet', [[0, 'ui', 'bet']], { max: 0.4, cls: 'main', sound: 'uiBet' }],
  ['ui bet up', [[0, 'ui', 'bet', 1]], { max: 0.4, cls: 'main' }],
  ['ui bet down', [[0, 'ui', 'bet', -1]], { max: 0.4, cls: 'main' }],
];
// the least peak and loudness (dB) of each class, at volume 0.7
const FLOOR = { main: [0.2, -26], small: [0.11, -33], tiny: [0.07, -38] };
const CEILING = K.KNEE * VOL; // one sound alone stays in the linear part of the mix: the limiter is for pile-ups

const rows = {};
const covered = new Set();
const jobSounds = (cases) => job(async (page, log, measure) => {
 for (const [label, acts, want] of cases) {
  const r = await measure({ seconds: want.max + 0.9, acts, wav: !!wavDir });
  rows[label] = r;
  saveWav(label, r);
  if (want.sound) covered.add(want.sound);
  log(`  ${label.padEnd(30)} ${f3(r.peak).padStart(6)} ${f1(r.loud).padStart(8)} ${(r.onset < 0 ? 'never' : f1(r.onset * 1000)).padStart(9)} ${r.length.toFixed(2).padStart(9)} ${want.max.toFixed(2).padStart(7)} ${String(r.started).padStart(6)}`);
  const [minPeak, minLoud] = FLOOR[want.cls];
  if (r.played < 1) fail(`${label}: nothing was played`);
  if (r.peak < minPeak) fail(`${label}: too quiet (peak ${f3(r.peak)}, a ${want.cls} sound needs ${minPeak})`);
  if (r.loud < minLoud) fail(`${label}: too quiet (loudness ${f1(r.loud)} dB, a ${want.cls} sound needs ${minLoud})`);
  if (r.peak > CEILING + 0.002) fail(`${label}: too hot, it reaches the limiter alone (peak ${f3(r.peak)} > ${f3(CEILING)})`);
  if (r.onset < 0 || r.onset > 0.015) fail(`${label}: starts late (${r.onset < 0 ? 'never audible' : `${f1(r.onset * 1000)} ms of silence`})`);
  if (r.lead < 0.04) fail(`${label}: a weak start (the first 30 ms peak at ${f3(r.lead)})`);
  if (r.length > want.max) fail(`${label}: runs ${r.length.toFixed(2)} s, longer than ${want.max} s`);
  if (r.tail > 0.001) fail(`${label}: still sounding at the end of the render`);
  if (want.sound) {
    const declared = K.lens[want.sound] ?? await page.evaluate(([n, o]) => check.lenOf(n, o), [want.sound, want.opts || {}]);
    if (r.length > declared) fail(`${label}: runs ${r.length.toFixed(2)} s but SOUNDS.${want.sound}.len says ${declared}`);
  }
 }
});
// the long sounds on one page, the short ones on another (about the same work)
const LONG = CASES.filter(([, , w]) => w.max >= 2);
const SHORT = CASES.filter(([, , w]) => w.max < 2);

// ---------------------------------------------------------------- sizes and piles (after the jobs)
function relations() {
for (const n of K.names) if (!covered.has(n)) fail(`SOUNDS.${n} is not measured by any case`);

// sizes: bigger wins and rarer loot are longer and at least as loud
const longer = (a, b) => { if (rows[a].length <= rows[b].length) fail(`${a} (${rows[a].length.toFixed(2)} s) should last longer than ${b} (${rows[b].length.toFixed(2)} s)`); };
for (const [a, b] of [['big', 'win, large'], ['mega', 'big'], ['insane', 'mega'], ['reveal U', 'reveal C'], ['reveal R', 'reveal U'], ['reveal E', 'reveal R'], ['reveal L', 'reveal E'], ['reveal M', 'reveal L'], ['full set', 'set'], ['spin 1.10 s, 3 reels', 'spin 0.22 s (at speed)']]) longer(a, b);
if (rows['reveal M'].length < 8) fail('the mythic reveal should be a long celebration (8 s or more)');
if (rows['spin 0.22 s (at speed)'].loud > rows['spin 1.10 s, 3 reels'].loud - 3) fail('the tick of a fast spin should be clearly softer than a slow spin');
if (rows['spin 0.22 s (at speed)'].started > 4) fail('a fast spin should be a single small tick');
}

// the same sound again inside its gap is dropped; a pile of events in one frame plays the biggest once
const jobPiles = () => job(async (page, log, measure) => {
 {
  const pile = [];
  for (let i = 0; i < 300; i++) pile.push(start(0.22), end({ tier: ['none', 'win', 'big'][i % 3], total: 5, fires: i % 3, refund: 1, lucky: 2 }), { type: 'upgrade' }, { type: 'crate', n: 1 });
  const r = await measure({ seconds: 3, acts: [[0, 'ev', pile], [0, 'ev', pile]] });
  log(`\n1,200 events in one frame, twice: ${r.played} sounds played, ${r.dropped} dropped, ${r.started} source nodes, peak ${f3(r.peak)}`);
  if (r.played > 9) fail(`a pile of events in one frame played ${r.played} sounds`);
  if (r.started > 120) fail(`a pile of events in one frame made ${r.started} source nodes`);
 }
 // crate + set + unlock in one frame: the thunk, then (after the reveal) the jingle, then the lock
 {
  const r = await measure({ seconds: 7, acts: ev([{ type: 'crate', n: 1 }, { type: 'set', kind: 'set' }, { type: 'crate_unlock' }]), cost: true });
  log(`crate + set + crate_unlock in one frame: ${r.length.toFixed(2)} s, peak ${f3(r.peak)}, mix peak before the limiter ${f3(r.mixPeak)}`);
  if (r.played !== 3) fail('crate + set + crate_unlock should play three sounds');
  if (r.length > 6.2) fail('crate + set + crate_unlock runs too long');
 }
});

// ---------------------------------------------------------------- 2. scenarios
function rng(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
// Auto spin: a spin every `dur + 0.12` seconds with the late game's odds. `extra` adds acts.
function autoSpin(seconds, dur, seed, { from = 0, free = () => false } = {}) {
  const r = rng(seed); const acts = [];
  for (let t = from, n = 0; t + dur < seconds; t += dur + 0.12, n++) {
    const fr = free(t);
    acts.push([t, 'ev', [start(dur, fr)]]);
    const x = r(); const tier = x < 0.3 ? 'none' : x < 0.95 ? 'win' : x < 0.985 ? 'big' : 'mega';
    const y = r(); const fires = y < 0.5 ? 0 : y < 0.86 ? 1 : 2;
    acts.push([t + dur, 'ev', [end({ tier, total: tier === 'none' ? 0 : 1 + r() * 10, fires, refund: tier === 'none' ? 1 : 0, lucky: n % 7 === 6 && tier !== 'none' ? 3 : 0, free: fr })]]);
  }
  return acts;
}
const SCENARIOS = [
  { name: 'auto spin at full speed, 20 s, music on', seconds: 20, music: true, game: { cols: 6 },
    acts: [...autoSpin(19, 0.22, 11), [5.05, 'ev', [end({ tier: 'win', total: 50, jackpot: 40 })]], [8, 'ev', [{ type: 'upgrade' }]], [8.3, 'ui', 'buy'], [8.35, 'ev', [{ type: 'upgrade' }]],
      [12.02, 'ev', [end({ tier: 'insane', total: 500 })]], [15, 'ev', [{ type: 'crate', n: 10 }]], ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => [15.5 + i * 0.09, 'reveal', 'CCUCRUCCEU'[i], i % 3 === 0])],
    limit: { dist: -24, worst: -14 } },
  { name: 'a meltdown on a slow machine, 14 s, music on', seconds: 14, music: true, game: { cols: 3 },
    acts: [...autoSpin(13, 0.9, 5, { free: (t) => t > 1 && t < 9.5 }), [1.0, 'ev', [end({ fires: 3 }), { type: 'melt_start', spins: 8, mult: 3, fires: 3 }], { melt: { left: 8 } }],
      [6.1, 'ev', [end({ fires: 3, tier: 'big', total: 30 }), { type: 'melt_more', add: 4, left: 7 }]], [9.6, 'ev', [end({ tier: 'win', total: 4 }), { type: 'melt_end', total: 300 }], { melt: { left: 0 } }]],
    limit: { dist: -24, worst: -14 } },
  { name: 'a mythic reveal over music and auto spin, 14 s', seconds: 14, music: true, game: { cols: 5 },
    acts: [...autoSpin(13.5, 0.22, 3), [2, 'ev', [{ type: 'crate', n: 1 }]], [2.6, 'reveal', 'M', true], [6.02, 'ev', [end({ tier: 'win', total: 90, jackpot: 80 })]]],
    limit: { dist: -20, worst: -11 } },
  { name: 'everything at once, volume 1, 9 s', seconds: 9, music: true, volume: 1, game: { cols: 6, melt: { left: 5 } },
    acts: [...autoSpin(8, 0.22, 9, { free: () => true }), [1, 'ev', [end({ tier: 'insane', total: 999, jackpot: 900, fires: 3 }), { type: 'melt_start' }, { type: 'upgrade' }, { type: 'stage' }, { type: 'crate', n: 100 }, { type: 'ending' }]],
      [1.05, 'reveal', 'M', true], [1.1, 'reveal', 'L', true], [1.2, 'reveal', 'E', true], [3, 'play', 'insane', { force: true }], [3.1, 'play', 'setFull', { force: true }], [5, 'play', 'mega', { force: true }], [5, 'play', 'revealL', { force: true }]],
    limit: null },
];
const jobScenarios = (list) => job(async (page, log, measure) => {
 for (const s of list) {
  const r = await measure({ seconds: s.seconds, music: s.music, volume: s.volume, game: s.game, acts: s.acts, cost: true, wav: !!wavDir });
  saveWav(s.name, r);
  const vol = s.volume ?? VOL;
  log(`  ${s.name}`);
  log(`    output peak ${f3(r.peak)} (ceiling ${f3(K.CEIL * vol)}), mix peak before the limiter x${f3(r.mixPeak)}, in the knee ${r.knee.toFixed(2)}% of the time, flat-topped ${r.flat.toFixed(3)}%`);
  log(`    limiter changed: ${f1(r.dist)} dB of the signal overall, ${f1(r.distWorst)} dB in the worst half second; loudness ${f1(r.level)} dB, loudest 100 ms ${f1(r.loud)} dB`);
  log(`    sounds played ${r.played}, dropped ${r.dropped}; source nodes ${r.started}, most booked at once ${r.peakLive} (cap ${K.LIMITS.hard}), refused ${r.refused}; music steps ${r.steps}`);
  if (r.peak > K.CEIL * vol + 0.001) fail(`${s.name}: clips (peak ${f3(r.peak)})`);
  if (r.flat > 0.05) fail(`${s.name}: flat-topped ${r.flat.toFixed(3)}% of the time`);
  if (r.peakLive > K.LIMITS.hard) fail(`${s.name}: ${r.peakLive} source nodes booked at once, the cap is ${K.LIMITS.hard}`);
  if (s.limit && r.dist > s.limit.dist) fail(`${s.name}: the limiter works too hard (${f1(r.dist)} dB of the signal, at most ${s.limit.dist})`);
  if (s.limit && r.distWorst > s.limit.worst) fail(`${s.name}: the limiter works too hard in the worst half second (${f1(r.distWorst)} dB, at most ${s.limit.worst})`);
  if (s.limit && r.refused) fail(`${s.name}: ${r.refused} voices were refused`);
  const expect = (s.seconds * K.BPM * 4) / 60;
  if (s.music && Math.abs(r.steps - expect) > 4) fail(`${s.name}: the music booked ${r.steps} sixteenths in ${s.seconds} s, expected ${expect.toFixed(0)}`);
 }
});

// the music alone: calm, hot (meltdown), and a long stretch for drift and leaks
const LONG_MUSIC = 100;
const jobMusic = () => job(async (page, log, measure) => {
log(`\nmusic alone, volume ${VOL} (effects off)`);
const calm = await measure({ seconds: 20, music: true, acts: [], wav: !!wavDir });
const hot = await measure({ seconds: 20, music: true, game: { melt: { left: 99 } }, acts: [[0, 'game', { melt: { left: 99 } }]], wav: !!wavDir });
const long = await measure({ seconds: LONG_MUSIC, music: true, acts: [[30, 'game', { melt: { left: 9 } }], [42, 'game', { melt: { left: 0 } }], [80, 'game', { melt: { left: 3 } }], [83, 'game', { melt: { left: 0 } }]] });
saveWav('music calm', calm); saveWav('music hot', hot);
for (const [name, r] of [['calm, 20 s', calm], ['meltdown layer, 20 s', hot], [`${LONG_MUSIC} s with two meltdowns`, long]]) {
  log(`  ${name.padEnd(26)} peak ${f3(r.peak)}, loudness ${f1(r.level)} dB, loudest 100 ms ${f1(r.loud)} dB, steps ${r.steps}, source nodes ${r.started}, most at once ${r.peakLive}, still booked at the end ${r.liveAtEnd}`);
  if (r.peak < 0.04) fail(`music (${name}): silent`);
  if (r.peak > CEILING) fail(`music (${name}): reaches the limiter alone`);
  if (r.peakLive > 70) fail(`music (${name}): ${r.peakLive} source nodes at once`);
}
if (hot.level < calm.level + 1.5) fail(`the meltdown music (${f1(hot.level)} dB) should be clearly hotter than the calm music (${f1(calm.level)} dB)`);
if (hot.started < calm.started * 1.25) fail('the meltdown music should be busier than the calm music');
if (Math.abs(long.steps - (LONG_MUSIC * K.BPM * 4) / 60) > 3) fail(`the music drifts: ${long.steps} sixteenths in ${LONG_MUSIC} s, expected ${((LONG_MUSIC * K.BPM * 4) / 60).toFixed(0)}`);
if (long.started > calm.started * (LONG_MUSIC / 20) * 1.3) fail('the music books more and more notes over time');
if (long.liveAtEnd > 60) fail(`the music leaks: ${long.liveAtEnd} source nodes still booked after ${LONG_MUSIC} s`);
log(`  ${K.BPM} BPM, ${K.bars} bars a loop (${((K.bars * 240) / K.BPM).toFixed(0)} s), never the same twice`);

return { calm, hot };
});

// ---------------------------------------------------------------- run the offline jobs
const [jLong, jShort, jPiles, jScenA, jScenB, jMusic] = await Promise.all([jobSounds(LONG), jobSounds(SHORT), jobPiles(), jobScenarios(SCENARIOS.slice(0, 2)), jobScenarios(SCENARIOS.slice(2)), jobMusic()]);
console.log(`every sound alone, volume ${VOL} (peak may not pass ${f3(CEILING)}: above that the limiter starts)`);
console.log(`  ${'sound'.padEnd(30)} ${'peak'.padStart(6)} ${'loud dB'.padStart(8)} ${'onset ms'.padStart(9)} ${'length s'.padStart(9)} ${'of max'.padStart(7)} ${'nodes'.padStart(6)}`);
{ // in the order of CASES
  const lines = [...jLong.out, ...jShort.out];
  for (const [label] of CASES) console.log(lines.find((l) => l.startsWith(`  ${label.padEnd(30)} `)));
}
relations();
print(jPiles);
console.log('\nscenarios (the real Player and music, rendered with and without the limiter)');
print(jScenA); print(jScenB);
print(jMusic);
const { calm, hot } = jMusic.data;

// the mix: effects sit well above the music, the music is not lost
const mains = CASES.filter(([, , w]) => w.cls === 'main').map(([l]) => rows[l].loud).sort((a, b) => a - b);
const median = mains[Math.floor(mains.length / 2)];
console.log(`\nmix: main effects' loudest 100 ms from ${f1(mains[0])} to ${f1(mains[mains.length - 1])} dB (median ${f1(median)}); music ${f1(calm.loud)} dB, meltdown music ${f1(hot.loud)} dB`);
if (calm.loud > median - 6) fail(`the music (${f1(calm.loud)} dB) does not sit under the effects (median ${f1(median)} dB)`);
if (hot.loud > median - 3) fail(`the meltdown music (${f1(hot.loud)} dB) is as loud as the effects (median ${f1(median)} dB)`);
if (calm.loud < median - 20) fail(`the music (${f1(calm.loud)} dB) is lost under the effects (median ${f1(median)} dB)`);
if (mains[mains.length - 1] - mains[0] > 16) fail(`main effects are ${f1(mains[mains.length - 1] - mains[0])} dB apart in loudness (at most 16)`);

// ---------------------------------------------------------------- 3. live
console.log('\nlive (a real AudioContext in headless Chromium)');
const page = await open();
const before = await page.evaluate(() => check.live.before());
console.log(`  before unlock(): threw ${before.threw || 'nothing'}, contexts ${before.contexts}, sources started ${before.starts}; muted + unlock(): contexts ${before.contextsMuted}`);
if (before.threw) fail(`before unlock(): a call threw: ${before.threw}`);
if (before.contexts !== 0 || before.starts !== 0) fail('before unlock(): an AudioContext was made or a sound started');
if (before.contextsMuted !== 0) fail('a muted game should not make an AudioContext on unlock()');
await page.evaluate(() => { window.__starts.length = 0; });
await page.click('#unlock'); // a real click: un-mutes, unlocks and plays the first sound in the same handler
const first = await page.evaluate(() => ({ contexts: window.__ctxCount, starts: window.__starts.map((s) => s.when - s.now) }));
try { await page.waitForFunction(() => check.live.state() === 'running', null, { timeout: 5000 }); } catch { fail('the AudioContext did not start after a click'); }
console.log(`  first click: contexts ${first.contexts}, the click sound started ${first.starts.length} sources, the first ${first.starts.length ? f1(Math.min(...first.starts) * 1000) : '-'} ms after the clock`);
if (first.contexts !== 1) fail(`the first click made ${first.contexts} AudioContexts`);
if (!first.starts.length || Math.min(...first.starts) > 0.001) fail('the first click did not play its sound at once');
const more = await page.evaluate(() => { for (let i = 0; i < 5; i++) audio.unlock(); return window.__ctxCount; });
if (more !== 1) fail(`unlock() made ${more} AudioContexts, expected 1`);
await page.waitForTimeout(300);

const each = await page.evaluate(() => check.live.each());
let worstLag = 0; let worstMs = 0; let slowName = '';
for (const r of each) {
  if (!r.ok || !r.nodes) { fail(`live: ${r.name} started no sound`); continue; }
  worstLag = Math.max(worstLag, r.lag);
  if (r.ms > worstMs) { worstMs = r.ms; slowName = r.name; }
  if (r.lag > 0.001) fail(`live: ${r.name} starts ${(r.lag * 1000).toFixed(1)} ms after play()`);
  if (r.ms > 60) fail(`live: ${r.name}: play() took ${r.ms.toFixed(1)} ms of the main thread`);
}
console.log(`  every sound: first source at the clock (worst offset ${(worstLag * 1000).toFixed(2)} ms); slowest play() ${worstMs.toFixed(1)} ms (${slowName})`);
// the music runs on a second page meanwhile (its own context)
const musicPage = await open();
await musicPage.evaluate(() => check.live.before());
await musicPage.click('#unlock');
const musicRun = musicPage.evaluate(() => check.live.music());

const flood = await page.evaluate(() => check.live.flood(3));
console.log(`  flood (3 s, ${flood.frames} frames of 5-8 events, 4 reveals and a click): played ${flood.played}, dropped ${flood.dropped}, source nodes ${flood.started}, most booked at once ${flood.peakLive} (cap ${flood.cap}), slowest frame ${flood.slowest.toFixed(1)} ms`);
if (flood.peakLive > flood.cap) fail(`flood: ${flood.peakLive} source nodes at once, the cap is ${flood.cap}`);
if (flood.slowest > 100) fail(`flood: a frame of sound took ${flood.slowest.toFixed(1)} ms`);
const drained = await page.evaluate(() => check.live.drained(14000));
console.log(`  after every sound and the flood rang out (${drained.waited.toFixed(1)} s): ${drained.live} voices left`);
if (drained.live !== 0) fail(`${drained.live} voices never ended and unplugged`);

const mu = await musicRun;
console.log(`  music: ${mu.stepsPerSec.toFixed(2)} sixteenths a second (written ${mu.expected.toFixed(2)}), ${mu.liveWhilePlaying} source nodes booked`);
console.log(`  hidden tab: context ${mu.hiddenState}, ${mu.hiddenSteps} steps booked while hidden; back: context ${mu.backState}, ${mu.backSteps} steps and ${mu.backNotes} sources in the first 250 ms, ${mu.backLate} late`);
console.log(`  muted: ${mu.mutedStarts} sources started, context ${mu.mutedState}; un-muted: ${mu.unmutedState}; music off: bus at ${f3(mu.musicGainOff)}`);
if (Math.abs(mu.stepsPerSec - mu.expected) > 0.5) fail(`live music runs at ${mu.stepsPerSec.toFixed(2)} sixteenths a second, written ${mu.expected.toFixed(2)}`);
if (mu.hiddenState !== 'suspended') fail(`hidden tab: the context is ${mu.hiddenState}, expected suspended`);
if (mu.hiddenSteps !== 0) fail('the music kept booking notes in a hidden tab');
if (mu.backState !== 'running') fail('the context did not come back after the tab was shown');
if (mu.backSteps > 4 || mu.backLate > 0) fail(`back from a hidden tab: a burst of notes (${mu.backSteps} steps, ${mu.backLate} late)`);
if (mu.resumedSteps <= mu.hiddenSteps + mu.backSteps) fail('the music did not go on after the tab was shown');
if (mu.mutedStarts !== 0) fail('a muted game still started sounds');
if (mu.mutedState !== 'suspended') fail(`muted: the context is ${mu.mutedState}, expected suspended`);
if (mu.unmutedState !== 'running') fail('un-muting did not wake the context');
if (mu.musicGainOff > 0.01) fail('music off: the music bus is still open');

await browser.close();
server.close();
console.log(`\n${((Date.now() - started) / 1000).toFixed(0)} s`);
if (fails.length) { console.log(`AUDIO FAIL (${fails.length})`); for (const m of fails) console.log(`  - ${m}`); process.exit(1); }
console.log('AUDIO PASS');
