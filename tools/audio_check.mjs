// Measures every sound of Loot Lever, because nobody can listen in CI.
// Usage: node tools/audio_check.mjs [--wav <dir>]     (about half a minute; exits 1 when a check fails)
//
// 1. Offline: every sound is rendered through the real Player and mix (game/js/audio*.js) in an
//    OfflineAudioContext at volume 0.7 and measured. One line per sound: peak, loudness (the loudest 100 ms,
//    K-weighted with a 200 Hz high pass: about what a laptop speaker plays), onset and length.
//    A sound FAILS when it is silent or too quiet, when it starts late (more than 15 ms of silence, or a weak
//    first 30 ms), when it alone reaches the limiter, or when it runs longer than it should.
// 2. The motors: the rail's hum at four speeds and the winch down, up and under strain, driven 60 times a
//    second like the game does. Audible, louder and higher with speed, a soft start and stop (no click, no
//    lag, silent after), the same at 30 and 144 frames a second.
// 3. Scenarios: a real Game played by the bot (a new game; a late game at full speed into a FEVER), a mythic
//    win over all of it and a pile-up of everything at volume 1. Each is rendered with and without the
//    limiter: the output may never clip and the limiter may only change a small share of the signal.
// 4. Live: the game's own `audio` on a real AudioContext: silent and harmless before unlock(), every sound
//    starts at the context's clock, a flood of events stays under the voice cap, a bot plays five minutes of
//    game into it and 2,000 events arrive in one call without a throw, every voice unplugs itself, the motors
//    rest when the frames stop, and the music keeps time, stops in a hidden tab and comes back without a burst.
// --wav <dir> also writes the scenarios and the sounds as WAV files (never into the repo).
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
const job = async (fn) => {
  const page = await open(); const out = [];
  const measure = async (spec) => { const r = await page.evaluate((s) => check.measure(s), spec); if (r.error) fail(`a sound call threw while rendering: ${r.error}`); return r; };
  const data = await fn(page, (line) => out.push(line), measure);
  await page.close();
  return { out, data };
};
const print = (j) => { for (const line of j.out) console.log(line); };
const page0 = await open();
const K = await page0.evaluate(() => ({ lens: check.lens, KNEE: check.KNEE, CEIL: check.CEIL, LIMITS: check.LIMITS, volume: check.DEFAULT_VOLUME, BPM: check.BPM, FEVER_TEMPO: check.FEVER_TEMPO, bars: check.bars, names: check.names, CLAW: check.CLAW }));
await page0.close();
const VOL = K.volume;
const saveWav = (name, r) => { if (wavDir && r.wav) fs.writeFileSync(path.join(wavDir, `${name.replace(/[^a-z0-9]+/gi, '_')}.wav`), Buffer.from(r.wav, 'base64')); };
const f3 = (x) => x.toFixed(3);
const f1 = (x) => x.toFixed(1);

// ---------------------------------------------------------------- 1. every sound
const ev = (events, game) => [[0, 'ev', events, game]];
const won = (rarity, more = {}) => ({ type: 'won', id: 'bear', rarity, value: 5, isNew: false, level: 1, levelUp: false, lucky: false, twin: false, tenth: false, x: -2, z: 2, ...more });
const spawn = (from) => ({ type: 'spawn', uid: 2, id: 'bear', from });
const crateRun = (n, free = 0) => [[0, 'ev', [{ type: 'crate', machine: 0, n, price: 9, free, drops: [] }]], ...Array.from({ length: n * 5 }, (_, i) => [0.25 + i * 0.14, 'ev', [spawn('crate')]])];
// [label, acts, { max: seconds it may last, cls: how loud it must be, sound: its name in SOUNDS (its declared length), opts, played }]
// cls: 'main' a sound the player must not miss, 'small' a quiet one by design, 'tiny' the machine's own ticks.
const CASES = [
  ['drop', ev([{ type: 'drop', x: 0, z: 0 }]), { max: 0.5, cls: 'main', sound: 'drop' }],
  ['land', ev([{ type: 'land', y: 1 }]), { max: 0.6, cls: 'main', sound: 'land' }],
  ['land (turbo claw)', ev([{ type: 'land', y: 1 }], { sp: 3 }), { max: 0.5, cls: 'main' }],
  ['grab, dead centre', ev([{ type: 'grab', uid: 1, id: 'bear', c: 0.95, hold: 1.6 }]), { max: 0.6, cls: 'main', sound: 'grab' }],
  ['grab, off centre', ev([{ type: 'grab', uid: 1, id: 'bear', c: 0.2, hold: 1.1 }]), { max: 0.6, cls: 'main' }],
  ['grab, too heavy', ev([{ type: 'grab', uid: 1, id: 'bear', c: 0.5, hold: 0.7 }]), { max: 0.9, cls: 'main', sound: 'grab', opts: { hold: 0.7 } }],
  ['miss', ev([{ type: 'miss' }]), { max: 0.8, cls: 'main', sound: 'miss' }],
  ['slip', ev([{ type: 'slip', uid: 1, id: 'bear' }]), { max: 1.0, cls: 'main', sound: 'slip' }],
  ['release', ev([{ type: 'release' }]), { max: 0.7, cls: 'main', sound: 'release' }],
  ['thud, soft (speed 4)', ev([{ type: 'thud', uid: 1, speed: 4 }]), { max: 0.4, cls: 'small', sound: 'thud' }],
  ['thud (speed 8)', ev([{ type: 'thud', uid: 2, speed: 8 }]), { max: 0.4, cls: 'small' }],
  ['thud, hard (speed 14)', ev([{ type: 'thud', uid: 1, speed: 14 }]), { max: 0.4, cls: 'main' }],
  ['motor start clunk', [[0, 'play', 'motorStart']], { max: 0.2, cls: 'tiny', sound: 'motorStart' }],
  ['motor stop clunk', [[0, 'play', 'motorStop']], { max: 0.25, cls: 'tiny', sound: 'motorStop' }],
  ['winch home clack', [[0, 'play', 'winchTop']], { max: 0.3, cls: 'tiny', sound: 'winchTop' }],
  ['won C', ev([won('C')]), { max: 0.5, cls: 'small', sound: 'wonC' }],
  ['won U', ev([won('U')]), { max: 0.8, cls: 'main', sound: 'wonU' }],
  ['won R', ev([won('R')]), { max: 1.2, cls: 'main', sound: 'wonR' }],
  ['won E', ev([won('E')]), { max: 1.7, cls: 'main', sound: 'wonE' }],
  ['won L', ev([won('L')]), { max: 2.5, cls: 'main', sound: 'wonL' }],
  ['won M', ev([won('M')]), { max: 4.0, cls: 'main', sound: 'wonM' }],
  ['won C, lucky', ev([won('C', { lucky: true })]), { max: 0.95, cls: 'small', played: 2 }],
  ['won U, twin', ev([won('U', { twin: true })]), { max: 0.9, cls: 'main', played: 2 }],
  ['won R, every tenth', ev([won('R', { tenth: true })]), { max: 1.2, cls: 'main', played: 2 }],
  ['won C, new', ev([won('C', { isNew: true })]), { max: 0.9, cls: 'small', played: 2 }],
  ['won U, level up', ev([won('U', { levelUp: true })]), { max: 1.0, cls: 'main', played: 2 }],
  ['lucky twinkle alone', [[0, 'play', 'lucky']], { max: 0.7, cls: 'small', sound: 'lucky' }],
  ['twin chime alone', [[0, 'play', 'twin']], { max: 0.7, cls: 'small', sound: 'twin' }],
  ['tenth hit alone', [[0, 'play', 'tenth']], { max: 0.8, cls: 'main', sound: 'tenth' }],
  ['level up alone', [[0, 'play', 'levelUp']], { max: 0.7, cls: 'small', sound: 'levelUp' }],
  ['new tag alone', [[0, 'play', 'newTag']], { max: 0.8, cls: 'small', sound: 'newTag' }],
  ['spawn (free)', ev([spawn('free')]), { max: 0.35, cls: 'small', sound: 'spawn' }],
  ['spawn (fever)', ev([spawn('fever')]), { max: 0.5, cls: 'small' }],
  ['spawn (crate)', ev([spawn('crate')]), { max: 0.35, cls: 'small' }],
  ['crate', ev([{ type: 'crate', machine: 0, n: 1, price: 9, free: 0, drops: [] }]), { max: 0.8, cls: 'main', sound: 'crate' }],
  ['crate x3', ev([{ type: 'crate', machine: 0, n: 3, price: 9, free: 0, drops: [] }]), { max: 1.0, cls: 'main', sound: 'crate', opts: { n: 3 } }],
  ['crate, free', ev([{ type: 'crate', machine: 0, n: 1, price: 0, free: 1, drops: [] }]), { max: 1.15, cls: 'main', played: 2 }],
  ['free ding alone', [[0, 'play', 'crateFree']], { max: 0.8, cls: 'small', sound: 'crateFree' }],
  ['crate and its 5 prizes', crateRun(1), { max: 1.2, cls: 'main', played: 6 }],
  ['3 crates and 15 prizes', crateRun(3), { max: 2.6, cls: 'main', played: 16 }],
  ['upgrade, level 1', ev([{ type: 'upgrade', id: 'grip', level: 1 }]), { max: 1.1, cls: 'main', sound: 'upgrade' }],
  ['upgrade, level 9', ev([{ type: 'upgrade', id: 'grip', level: 9 }]), { max: 1.1, cls: 'main' }],
  ['upgrade AUTO CLAW', ev([{ type: 'upgrade', id: 'auto', level: 1 }]), { max: 1.15, cls: 'main', played: 2 }],
  ['robot chirp alone', [[0, 'play', 'robot']], { max: 1.0, cls: 'main', sound: 'robot' }],
  ['unlock (NEXT MACHINE)', ev([{ type: 'upgrade', id: 'machine', level: 1 }, { type: 'unlock', ix: 1 }, { type: 'machine', ix: 1 }]), { max: 3.6, cls: 'main', sound: 'unlock', played: 1 }],
  ['machine (walk over)', ev([{ type: 'machine', ix: 0 }]), { max: 0.9, cls: 'main', sound: 'machine' }],
  ['set', ev([{ type: 'set', machine: 0, kind: 'set' }]), { max: 1.9, cls: 'main', sound: 'set' }],
  ['full set', ev([{ type: 'set', machine: 0, kind: 'full' }]), { max: 3.2, cls: 'main', sound: 'setFull' }],
  ['fever_start', ev([{ type: 'fever_start', time: 12, mult: 2 }], { fever: true }), { max: 2.1, cls: 'main', sound: 'feverStart' }],
  ['fever_end', ev([{ type: 'fever_end', paid: 99 }]), { max: 1.9, cls: 'main', sound: 'feverEnd' }],
  ['ending', ev([{ type: 'ending' }]), { max: 4.5, cls: 'main', sound: 'ending' }],
  ['reveal C', [[0, 'reveal', 'C', false]], { max: 0.5, cls: 'small' }],
  ['reveal U', [[0, 'reveal', 'U', false]], { max: 0.8, cls: 'main' }],
  ['reveal R', [[0, 'reveal', 'R', false]], { max: 1.2, cls: 'main' }],
  ['reveal E', [[0, 'reveal', 'E', false]], { max: 1.7, cls: 'main' }],
  ['reveal L', [[0, 'reveal', 'L', false]], { max: 2.5, cls: 'main' }],
  ['reveal M', [[0, 'reveal', 'M', false]], { max: 4.0, cls: 'main' }],
  ['reveal R, new', [[0, 'reveal', 'R', true]], { max: 1.2, cls: 'main', played: 2 }],
  ['card over a win (R)', [[0, 'ev', [won('R', { isNew: true })]], [0.016, 'reveal', 'R', true]], { max: 1.3, cls: 'main', played: 3 }],
  ['card alone (L)', [[0, 'play', 'card', { rank: 4 }]], { max: 1.2, cls: 'small', sound: 'card' }],
  ['play set', [[0, 'play', 'set']], { max: 1.9, cls: 'main' }],
  ['play setFull', [[0, 'play', 'setFull']], { max: 3.2, cls: 'main' }],
  ['play unlock', [[0, 'play', 'unlock']], { max: 3.6, cls: 'main' }],
  ['play ending', [[0, 'play', 'ending']], { max: 4.5, cls: 'main' }],
  ['ui click', [[0, 'ui', 'click']], { max: 0.15, cls: 'small', sound: 'uiClick' }],
  ['ui buy', [[0, 'ui', 'buy']], { max: 0.5, cls: 'main', sound: 'uiBuy' }],
  ['ui deny', [[0, 'ui', 'deny']], { max: 0.4, cls: 'main', sound: 'uiDeny' }],
  ['ui tab', [[0, 'ui', 'tab']], { max: 0.2, cls: 'small', sound: 'uiTab' }],
  ['ui open', [[0, 'ui', 'open']], { max: 0.5, cls: 'main', sound: 'uiOpen' }],
  ['ui close', [[0, 'ui', 'close']], { max: 0.45, cls: 'main', sound: 'uiClose' }],
  ['ui drop', [[0, 'ui', 'drop']], { max: 0.3, cls: 'main', sound: 'uiDrop' }],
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
  log(`  ${label.padEnd(26)} ${f3(r.peak).padStart(6)} ${f1(r.loud).padStart(8)} ${f1(r.level).padStart(8)} ${(r.onset < 0 ? 'never' : f1(r.onset * 1000)).padStart(9)} ${r.length.toFixed(2).padStart(9)} ${want.max.toFixed(2).padStart(7)} ${String(r.started).padStart(6)}`);
  const [minPeak, minLoud] = FLOOR[want.cls];
  if (r.played < 1) fail(`${label}: nothing was played`);
  if (want.played && r.played !== want.played) fail(`${label}: played ${r.played} sounds, expected ${want.played}`);
  if (r.peak < minPeak) fail(`${label}: too quiet (peak ${f3(r.peak)}, a ${want.cls} sound needs ${minPeak})`);
  if (r.loud < minLoud) fail(`${label}: too quiet (loudness ${f1(r.loud)} dB, a ${want.cls} sound needs ${minLoud})`);
  if (r.peak > CEILING + 0.002) fail(`${label}: too hot, it reaches the limiter alone (peak ${f3(r.peak)} > ${f3(CEILING)})`);
  if (r.onset < 0 || r.onset > 0.015) fail(`${label}: starts late (${r.onset < 0 ? 'never audible' : `${f1(r.onset * 1000)} ms of silence`})`);
  if (r.lead < 0.04) fail(`${label}: a weak start (the first 30 ms peak at ${f3(r.lead)})`);
  if (r.length > want.max) fail(`${label}: runs ${r.length.toFixed(2)} s, longer than ${want.max} s`);
  if (r.tail > 0.001) fail(`${label}: still sounding at the end of the render`);
  if (r.refused) fail(`${label}: ${r.refused} voices were refused`);
  if (want.sound) {
    const declared = K.lens[want.sound] ?? await page.evaluate(([n, o]) => check.lenOf(n, o), [want.sound, want.opts || {}]);
    if (r.length > declared) fail(`${label}: runs ${r.length.toFixed(2)} s but SOUNDS.${want.sound}.len says ${declared}`);
  }
 }
});
// the long sounds on one page, the short ones on two others (about the same work)
const LONG = CASES.filter(([, , w]) => w.max >= 1.5);
const SHORT = CASES.filter(([, , w]) => w.max < 1.5);

// ---------------------------------------------------------------- sizes (after the jobs)
function relations() {
  for (const n of K.names) if (!covered.has(n)) fail(`SOUNDS.${n} is not measured by any case`);
  // rarer prizes are longer and at least as loud; the mythic is the biggest sound of a win
  const longer = (a, b) => { if (rows[a].length <= rows[b].length) fail(`${a} (${rows[a].length.toFixed(2)} s) should last longer than ${b} (${rows[b].length.toFixed(2)} s)`); };
  for (const [a, b] of [['won U', 'won C'], ['won R', 'won U'], ['won E', 'won R'], ['won L', 'won E'], ['won M', 'won L'], ['reveal M', 'reveal L'], ['full set', 'set'], ['crate x3', 'crate'], ['grab, too heavy', 'grab, dead centre'], ['ending', 'won L']]) longer(a, b);
  const within = (a, lo, hi, what) => { if (rows[a].length < lo || rows[a].length > hi) fail(`${a} lasts ${rows[a].length.toFixed(2)} s, ${what} (${lo} to ${hi} s)`); };
  within('won L', 1.5, 2.5, 'the legendary fanfare should be about 1.5 s and its tail');
  within('won M', 3.0, 4.0, 'the mythic should be about 3 s and its tail');
  within('ending', 3.5, 4.5, 'the finale should be about 4 s');
  for (const [a, b] of [['won R', 'won C'], ['won E', 'won U'], ['won L', 'won R'], ['won M', 'won E']]) if (rows[a].loud < rows[b].loud - 1.5) fail(`${a} (${f1(rows[a].loud)} dB) should not be quieter than ${b} (${f1(rows[b].loud)} dB)`);
  if (rows['thud, hard (speed 14)'].loud < rows['thud, soft (speed 4)'].loud + 3) fail('a hard thud should be clearly louder than a soft one');
  if (rows['grab, dead centre'].loud < rows['grab, off centre'].loud) fail('a centred grab should sound firmer (louder) than one off centre');
  if (rows['upgrade, level 9'].level === rows['upgrade, level 1'].level) fail('an upgrade should sound different at a higher level');
  if (rows['3 crates and 15 prizes'].length < rows['crate and its 5 prizes'].length + 1) fail('three crates should tumble out for longer than one');
}

// a pile of events in one call plays the biggest of each kind once; odd input does no harm
const BIG = [{ type: 'drop', x: 0, z: 0 }, { type: 'land', y: 1 }, { type: 'grab', uid: 1, id: 'bear', c: 0.7, hold: 0.8 }, { type: 'slip', uid: 1, id: 'bear' }, { type: 'release' }, won('C', { lucky: true }), won('R', { twin: true }), won('L', { isNew: true, tenth: true, levelUp: true }), spawn('crate'),
  { type: 'crate', machine: 0, n: 3, price: 9, free: 1, drops: [] }, { type: 'upgrade', id: 'auto', level: 1 }, { type: 'set', machine: 0, kind: 'full' }, { type: 'fever_start', time: 12, mult: 2 }, { type: 'thud', uid: 2, speed: 12 }, { type: 'miss' }];
const jobPiles = () => job(async (page, log, measure) => {
 {
  const pile = [];
  for (let i = 0; i < 2000; i++) pile.push(BIG[i % BIG.length]);
  const r = await measure({ seconds: 5, acts: [[0, 'ev', pile], [0.016, 'ev', pile]] });
  log(`\n2,000 events in one call, twice: ${r.played} sounds played, ${r.dropped} dropped, ${r.started} source nodes, peak ${f3(r.peak)}`);
  if (r.played > 14) fail(`a pile of events in one call played ${r.played} sounds`);
  if (r.started > 260) fail(`a pile of events in one call made ${r.started} source nodes`);
  if (r.peak > K.CEIL * VOL + 0.001) fail('a pile of events clips');
 }
 {
  const r = await measure({ seconds: 5, acts: [[0, 'ev', [won('C'), won('U'), won('R'), { type: 'set', machine: 0, kind: 'set' }, { type: 'set', machine: 0, kind: 'full' }]]] });
  log(`three wins and a set in one frame: ${r.played} sounds, ${r.length.toFixed(2)} s`);
  if (r.played !== 2) fail('three wins and a set in one frame should play the biggest jingle and the bigger fanfare');
 }
 {
  // the UI calls audio.play() for the banner of a set and of a new machine in the frame of the event: no double
  const a = await measure({ seconds: 4, acts: [[0, 'ev', [won('R'), { type: 'set', machine: 0, kind: 'set' }]], [0, 'uiplay', 'set'], [0.02, 'uiplay', 'set']] });
  const b = await measure({ seconds: 5, acts: [[0, 'ev', [{ type: 'unlock', ix: 1 }, { type: 'machine', ix: 1 }]], [0, 'uiplay', 'unlock']] });
  // ... and for the ending when its modal opens, which can be much later: then the finale waits for that call
  const c = await measure({ seconds: 12, acts: [[0, 'uiplay', 'set'], [3, 'ev', [won('C', { isNew: true }), { type: 'ending' }]], [7, 'uiplay', 'ending']], probes: [[3.6, 6.9], [7, 7.5]] });
  log(`a set with the UI's play('set'): ${a.played} sounds; unlock with play('unlock'): ${b.played}; the ending's modal 4 s after its event: ${c.played} sounds, finale at the modal`);
  if (a.played !== 2) fail(`a win, a set and the UI's play('set') in one frame played ${a.played} sounds, expected the jingle and one fanfare`);
  if (b.played !== 1) fail(`unlock and the UI's play('unlock') in one frame played ${b.played} sounds, expected 1`);
  if (c.played !== 4) fail(`an ending left to the UI played ${c.played} sounds, expected 4 (set, jingle, new tag, finale)`);
  if (c.probe[0].rms > 0.002 || c.probe[1].rms < 0.02) fail('an ending left to the UI should play its finale when the UI asks, not before');
 }
 {
  const r = await measure({ seconds: 2, acts: [[0, 'ev', [{ type: 'upgrade', id: 'machine', level: 1 }]]] });
  if (r.played !== 0) fail('NEXT MACHINE should be silent as an upgrade (its unlock follows)');
  const thuds = []; for (let i = 0; i < 60; i++) thuds.push([i / 60, 'ev', [{ type: 'thud', uid: 1, speed: 5 + (i % 9) }]]);
  const t = await measure({ seconds: 2, acts: thuds });
  const wins = []; for (let i = 0; i < 60; i++) wins.push([i / 30, 'ev', [won('CCUCRCUE'[i % 8], { lucky: i % 3 === 0, twin: i % 4 === 0 })]]);
  const w = await measure({ seconds: 4, acts: wins, cost: true });
  log(`60 thuds in a second: ${t.played} played; 30 wins a second for 2 s: ${w.played} sounds, ${w.started} source nodes, most at once ${w.peakLive}, mix peak before the limiter x${f3(w.mixPeak)}`);
  if (t.played > 7) fail(`60 thuds in a second played ${t.played} thumps (at most a few a second)`);
  if (w.played > 45) fail(`30 wins a second played ${w.played} sounds in 2 s`);
  if (w.peakLive > K.LIMITS.normal) fail(`30 wins a second booked ${w.peakLive} source nodes at once`);
 }
 {
  const r = await measure({ seconds: 3, acts: [[0, 'raw', [null, {}, { type: 'nope' }, { type: 'won' }, { type: 'grab' }, { type: 'thud' }, { type: 'spawn' }, { type: 'crate' }, { type: 'upgrade' }, { type: 'land' }, { type: 'set' }]], [0.5, 'raw', null, null], [0.6, 'raw', [{ type: 'won', rarity: 'Z' }], {}], [0.7, 'raw', [{ type: 'thud', uid: 1, speed: NaN }], { claw: null, pit: null }]] });
  log(`odd events and no game: ${r.played} sounds, no throw`);
 }
});

// ---------------------------------------------------------------- 2. the motors
const T0 = (Math.ceil((0.1 * 48000) / 128) * 128) / 48000; // when the first frame sees the claw move
const T1 = (Math.ceil((1.1 * 48000) / 128) * 128) / 48000; // ... and stop
const BASE = K.CLAW.speed;
const motorSpec = (on, { sp = 1, fps = 60, more = [], win = 0.012 } = {}) => ({
  seconds: 1.8, frames: 'motor', fps, game: { sp },
  acts: [[0.1, 'game', { claw: on }], ...more, [1.1, 'game', { claw: { vx: 0, phase: 'ready', held: null, slip: 0 } }]],
  probes: [[0.6, 1.1], [T0, T0 + win], [T0 + 0.1, T0 + 0.2], [T1, T1 + win], [T1 + 0.35, T1 + 0.5]],
});
const slipping = Array.from({ length: 20 }, (_, i) => [0.1 + i * 0.05, 'game', { claw: { slip: i / 19 } }]);
const MOTORS = [
  ['rail, 25% speed', motorSpec({ vx: BASE * 0.25 })],
  ['rail, 50% speed', motorSpec({ vx: BASE * 0.5 })],
  ['rail, full speed', motorSpec({ vx: BASE })],
  ['rail, turbo (x2.5)', motorSpec({ vx: BASE * 2.5 }, { sp: 2.5 })],
  ['rail, full speed, 30 fps', motorSpec({ vx: BASE }, { fps: 30 })],
  ['rail, full speed, 144 fps', motorSpec({ vx: BASE }, { fps: 144 })],
  ['winch down', motorSpec({ phase: 'down' }, { win: 0.035 })],
  ['winch up', motorSpec({ phase: 'up' }, { win: 0.035 })],
  ['winch up, with a prize', motorSpec({ phase: 'up', held: { uid: 1 } }, { win: 0.035 })],
  ['winch up, prize slipping', motorSpec({ phase: 'up', held: { uid: 1 }, slipAt: 1 }, { win: 0.035, more: slipping })],
  ['winch up, turbo (x2.5)', motorSpec({ phase: 'up' }, { sp: 2.5, win: 0.035 })],
];
const MOTOR_LOUD = [-38, -23]; // the hum while it runs (dB): a machine in the room, under the effects, never lost
const jobMotors = () => job(async (page, log, measure) => {
 const m = {};
 log(`\nthe motors, volume ${VOL} (driven by frame() from 0.1 s to 1.1 s; pitch: zero crossings a second below 600 Hz)`);
 log(`  ${'motor'.padEnd(26)} ${'peak'.padStart(6)} ${'loud dB'.padStart(8)} ${'pitch'.padStart(7)} ${'at 12 ms'.padStart(9)} ${'at 150 ms'.padStart(10)} ${'stop+12'.padStart(8)} ${'stop+400'.padStart(9)}`);
 for (const [label, spec] of MOTORS) {
  const r = await measure({ ...spec, wav: !!wavDir });
  saveWav(`motor ${label}`, r);
  const [run, start, soon, stop, after] = r.probe;
  m[label] = { ...r, run };
  const rel = (p) => p.rms / Math.max(run.rms, 1e-9);
  log(`  ${label.padEnd(26)} ${f3(r.peak).padStart(6)} ${f1(run.loud).padStart(8)} ${run.zc.toFixed(0).padStart(7)} ${`${(rel(start) * 100).toFixed(0)}%`.padStart(9)} ${`${(rel(soon) * 100).toFixed(0)}%`.padStart(10)} ${`${(rel(stop) * 100).toFixed(0)}%`.padStart(8)} ${`${(rel(after) * 100).toFixed(1)}%`.padStart(9)}`);
  if (run.loud < MOTOR_LOUD[0]) fail(`motor (${label}): too quiet to hear (${f1(run.loud)} dB, at least ${MOTOR_LOUD[0]})`);
  if (run.loud > MOTOR_LOUD[1]) fail(`motor (${label}): too loud for a sound that never stops (${f1(run.loud)} dB, at most ${MOTOR_LOUD[1]})`);
  if (r.peak > CEILING * 0.5) fail(`motor (${label}): peaks at ${f3(r.peak)}, too hot for a bed`);
  if (rel(start) > 0.5) fail(`motor (${label}): starts with a click (${(rel(start) * 100).toFixed(0)}% of its level in the first frame)`);
  if (rel(soon) < 0.6) fail(`motor (${label}): lags (${(rel(soon) * 100).toFixed(0)}% of its level after 150 ms)`);
  if (rel(stop) < 0.25) fail(`motor (${label}): stops with a click (${(rel(stop) * 100).toFixed(0)}% left in the first frame after)`);
  if (rel(after) > 0.03) fail(`motor (${label}): still humming 400 ms after it stopped (${(rel(after) * 100).toFixed(1)}%)`);
  if (r.tail > 0.001) fail(`motor (${label}): never falls silent`);
  if (r.started !== 0) fail(`motor (${label}): made ${r.started} one-shot voices (the motors are made once)`);
 }
 const up = (a, b, what) => { if (!(m[a].run[what] > m[b].run[what])) fail(`motor: ${a} should be ${what === 'zc' ? 'higher' : 'louder'} than ${b} (${m[a].run[what].toFixed(1)} against ${m[b].run[what].toFixed(1)})`); };
 for (const what of ['loud', 'zc']) { up('rail, 50% speed', 'rail, 25% speed', what); up('rail, full speed', 'rail, 50% speed', what); }
 up('rail, turbo (x2.5)', 'rail, full speed', 'zc');
 up('winch up', 'winch down', 'zc');
 up('winch up', 'winch up, with a prize', 'zc');
 up('winch up, with a prize', 'winch up, prize slipping', 'zc');
 up('winch up, turbo (x2.5)', 'winch up', 'zc');
 for (const other of ['rail, full speed, 30 fps', 'rail, full speed, 144 fps']) {
  const d = Math.abs(m[other].run.loud - m['rail, full speed'].run.loud);
  if (d > 1) fail(`motor: ${other} is ${f1(d)} dB off the 60 fps hum`);
 }
 // through Player.frame: the same hum with its relay click and brake clunk, starting with the frame
 const r = await measure({ seconds: 1.6, frames: 'player', game: { claw: { vx: BASE } }, acts: [[0.9, 'game', { claw: { vx: 0 } }]] });
 log(`  rail through frame(), with its clunks: ${r.played} clunks, first sound after ${f1(r.onset * 1000)} ms, peak ${f3(r.peak)}`);
 if (r.played !== 2) fail(`the rail's start and stop should clunk once each (${r.played} sounds)`);
 if (r.onset < 0 || r.onset > 0.015) fail('the rail motor starts late');
 // a whole grab by the stand-in: down, close, up (the home clack), back
 const g = await measure({ seconds: 2.4, frames: 'player', acts: [[0, 'ev', [{ type: 'drop' }], { claw: { phase: 'down' } }], [0.6, 'ev', [{ type: 'land' }], { claw: { phase: 'close' } }], [0.95, 'ev', [{ type: 'grab', c: 0.8, hold: 1.2 }], { claw: { phase: 'up', held: { uid: 1 } } }], [1.55, 'game', { claw: { phase: 'back', vx: -BASE } }], [1.9, 'ev', [{ type: 'release' }], { claw: { phase: 'release', vx: 0, held: null } }]] });
 log(`  a whole grab through frame(): ${g.played} sounds (drop, land, grab, home clack, release), peak ${f3(g.peak)}, loudest 100 ms ${f1(g.loud)} dB`);
 if (g.played !== 5) fail(`a whole grab should play 5 sounds, played ${g.played}`);
 if (g.peak > CEILING + 0.002) fail('a grab with its motors reaches the limiter');
 return m;
});

// ---------------------------------------------------------------- 3. scenarios
const MYTHIC = [[6, 'ev', [won('M', { isNew: true })]], [6.016, 'reveal', 'M', true]];
const SCENARIOS = [
  { name: 'a new game, the bot plays, 30 s, music on', seconds: 30, music: true, sim: { setup: 'fresh', bot: true }, limit: { dist: -24, worst: -14 }, fever: 0 },
  { name: 'late game: AUTO CLAW at full speed, crates, into a FEVER, 30 s, music on', seconds: 30, music: true, sim: { setup: 'late', bot: true }, acts: [[1.5, 'do', { type: 'crate', n: 1 }]], limit: { dist: -24, worst: -14 }, need: ['fever_start', 'crate', 'won', 'grab', 'spawn', 'thud'] },
  { name: 'a mythic win and its card over the late game, 14 s', seconds: 14, music: true, sim: { setup: 'late', bot: true }, acts: MYTHIC, limit: { dist: -20, worst: -11 } },
  { name: 'everything at once, volume 1, 9 s', seconds: 9, music: true, volume: 1, sim: { setup: 'late', bot: true },
    acts: [[1, 'ev', BIG], [1.02, 'ev', [won('M', { isNew: true, lucky: true, twin: true, tenth: true }), { type: 'unlock', ix: 1 }, { type: 'ending' }]], [1.05, 'reveal', 'M', true], [1.1, 'reveal', 'L', true], [1.2, 'reveal', 'E', true],
      [3, 'play', 'wonM', { force: true }], [3.1, 'play', 'setFull', { force: true }], [5, 'play', 'unlock', { force: true }], [5, 'play', 'wonL', { force: true }], [5.1, 'play', 'ending', { force: true }], [5.2, 'play', 'feverStart', { force: true }]],
    limit: null },
];
const jobScenarios = (list) => job(async (page, log, measure) => {
 for (const s of list) {
  const r = await measure({ seconds: s.seconds, music: s.music, volume: s.volume, sim: s.sim, acts: s.acts, cost: true, wav: !!wavDir });
  saveWav(s.name, r);
  const vol = s.volume ?? VOL;
  log(`  ${s.name}`);
  log(`    the game sent: ${Object.entries(r.events).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  log(`    output peak ${f3(r.peak)} (ceiling ${f3(K.CEIL * vol)}), mix peak before the limiter x${f3(r.mixPeak)}, in the knee ${r.knee.toFixed(2)}% of the time, flat-topped ${r.flat.toFixed(3)}%`);
  log(`    limiter changed: ${f1(r.dist)} dB of the signal overall, ${f1(r.distWorst)} dB in the worst half second; loudness ${f1(r.level)} dB, loudest 100 ms ${f1(r.loud)} dB`);
  log(`    sounds played ${r.played}, dropped ${r.dropped}; source nodes ${r.started}, most booked at once ${r.peakLive} (cap ${K.LIMITS.hard}), refused ${r.refused}; music steps ${r.steps}`);
  if (r.peak > K.CEIL * vol + 0.001) fail(`${s.name}: clips (peak ${f3(r.peak)})`);
  if (r.flat > 0.05) fail(`${s.name}: flat-topped ${r.flat.toFixed(3)}% of the time`);
  if (r.peakLive > K.LIMITS.hard) fail(`${s.name}: ${r.peakLive} source nodes booked at once, the cap is ${K.LIMITS.hard}`);
  if (s.limit && r.dist > s.limit.dist) fail(`${s.name}: the limiter works too hard (${f1(r.dist)} dB of the signal, at most ${s.limit.dist})`);
  if (s.limit && r.distWorst > s.limit.worst) fail(`${s.name}: the limiter works too hard in the worst half second (${f1(r.distWorst)} dB, at most ${s.limit.worst})`);
  if (s.limit && r.refused) fail(`${s.name}: ${r.refused} voices were refused`);
  const missing = (s.need || []).filter((type) => !r.events[type]);
  if (missing.length) log(`    NOTE: the game sent no ${missing.join(', ')} here: the rules moved, look at realGame() in audio_check.html so this scenario shows them again`);
  if (r.played < 10) fail(`${s.name}: only ${r.played} sounds played (the game is not playing)`);
  // the groove keeps time: 16ths at the written tempo, faster by FEVER_TEMPO while a FEVER is on
  const base = (s.seconds * K.BPM * 4) / 60;
  if (s.music && (r.steps < base - 4 || r.steps > base * K.FEVER_TEMPO + 4)) fail(`${s.name}: the music booked ${r.steps} sixteenths in ${s.seconds} s, expected ${base.toFixed(0)} to ${(base * K.FEVER_TEMPO).toFixed(0)}`);
  if (s.fever === 0 && Math.abs(r.steps - base) > 4) fail(`${s.name}: the music booked ${r.steps} sixteenths in ${s.seconds} s, expected ${base.toFixed(0)}`);
 }
});

// the music alone: calm, hot (FEVER), and a long stretch for drift and leaks
const LONG_MUSIC = 100;
const jobMusic = () => job(async (page, log, measure) => {
log(`\nmusic alone, volume ${VOL} (effects off)`);
const calm = await measure({ seconds: 20, music: true, acts: [], wav: !!wavDir });
const hot = await measure({ seconds: 20, music: true, game: { fever: true }, acts: [[0, 'game', { fever: true }]], wav: !!wavDir });
const long = await measure({ seconds: LONG_MUSIC, music: true, acts: [[30, 'game', { fever: true }], [42, 'game', { fever: false }], [80, 'game', { fever: true }], [83, 'game', { fever: false }]] });
saveWav('music calm', calm); saveWav('music fever', hot);
for (const [name, r] of [['calm, 20 s', calm], ['FEVER, 20 s', hot], [`${LONG_MUSIC} s with two FEVERs`, long]]) {
  log(`  ${name.padEnd(26)} peak ${f3(r.peak)}, loudness ${f1(r.level)} dB, loudest 100 ms ${f1(r.loud)} dB, steps ${r.steps}, source nodes ${r.started}, most at once ${r.peakLive}, still booked at the end ${r.liveAtEnd}`);
  if (r.peak < 0.04) fail(`music (${name}): silent`);
  if (r.peak > CEILING) fail(`music (${name}): reaches the limiter alone`);
  if (r.peakLive > 80) fail(`music (${name}): ${r.peakLive} source nodes at once`);
}
const per = (K.BPM * 4) / 60;
if (Math.abs(calm.steps - 20 * per) > 3) fail(`the calm music booked ${calm.steps} sixteenths in 20 s, expected ${(20 * per).toFixed(0)}`);
if (Math.abs(hot.steps - 20 * per * K.FEVER_TEMPO) > 3) fail(`the FEVER music booked ${hot.steps} sixteenths in 20 s, expected ${(20 * per * K.FEVER_TEMPO).toFixed(0)} (x${K.FEVER_TEMPO})`);
if (hot.level < calm.level + 1.5) fail(`the FEVER music (${f1(hot.level)} dB) should be clearly hotter than the calm music (${f1(calm.level)} dB)`);
if (hot.started < calm.started * 1.25) fail('the FEVER music should be busier than the calm music');
const longSteps = (LONG_MUSIC - 15) * per + 15 * per * K.FEVER_TEMPO;
if (Math.abs(long.steps - longSteps) > 4) fail(`the music drifts: ${long.steps} sixteenths in ${LONG_MUSIC} s, expected ${longSteps.toFixed(0)}`);
if (long.started > calm.started * (LONG_MUSIC / 20) * 1.3) fail('the music books more and more notes over time');
if (long.liveAtEnd > 60) fail(`the music leaks: ${long.liveAtEnd} source nodes still booked after ${LONG_MUSIC} s`);
log(`  ${K.BPM} BPM (x${K.FEVER_TEMPO} in a FEVER), ${K.bars} bars a loop (${((K.bars * 240) / K.BPM).toFixed(0)} s), never the same twice`);
return { calm, hot };
});

// ---------------------------------------------------------------- run the offline jobs
const half = Math.ceil(SHORT.length / 2);
const [jLong, jShortA, jShortB, jPiles, jMotors, jScenA, jScenB, jMusic] = await Promise.all([jobSounds(LONG), jobSounds(SHORT.slice(0, half)), jobSounds(SHORT.slice(half)), jobPiles(), jobMotors(), jobScenarios(SCENARIOS.slice(0, 2)), jobScenarios(SCENARIOS.slice(2)), jobMusic()]);
console.log(`every sound alone, volume ${VOL} (peak may not pass ${f3(CEILING)}: above that the limiter starts)`);
console.log(`  ${'sound'.padEnd(26)} ${'peak'.padStart(6)} ${'loud dB'.padStart(8)} ${'avg dB'.padStart(8)} ${'onset ms'.padStart(9)} ${'length s'.padStart(9)} ${'of max'.padStart(7)} ${'nodes'.padStart(6)}`);
{ // in the order of CASES
  const lines = [...jLong.out, ...jShortA.out, ...jShortB.out];
  for (const [label] of CASES) console.log(lines.find((l) => l.startsWith(`  ${label.padEnd(26)} `)));
}
relations();
print(jPiles);
print(jMotors);
console.log('\nscenarios (a real Game and the real Player and music, rendered with and without the limiter)');
print(jScenA); print(jScenB);
print(jMusic);
const { calm, hot } = jMusic.data;
const motors = jMotors.data;

// the mix: effects sit well above the music and the motors, and neither is lost
const mains = CASES.filter(([, , w]) => w.cls === 'main').map(([l]) => rows[l].loud).sort((a, b) => a - b);
const median = mains[Math.floor(mains.length / 2)];
const hum = motors['rail, full speed'].run.loud; const whirr = motors['winch up'].run.loud;
console.log(`\nmix: main effects' loudest 100 ms from ${f1(mains[0])} to ${f1(mains[mains.length - 1])} dB (median ${f1(median)}); music ${f1(calm.loud)} dB, FEVER music ${f1(hot.loud)} dB; rail hum ${f1(hum)} dB, winch ${f1(whirr)} dB`);
if (calm.loud > median - 6) fail(`the music (${f1(calm.loud)} dB) does not sit under the effects (median ${f1(median)} dB)`);
if (hot.loud > median - 3) fail(`the FEVER music (${f1(hot.loud)} dB) is as loud as the effects (median ${f1(median)} dB)`);
if (calm.loud < median - 20) fail(`the music (${f1(calm.loud)} dB) is lost under the effects (median ${f1(median)} dB)`);
if (mains[mains.length - 1] - mains[0] > 16) fail(`main effects are ${f1(mains[mains.length - 1] - mains[0])} dB apart in loudness (at most 16)`);
for (const [name, v] of [['rail hum', hum], ['winch', whirr]]) {
  if (v > median - 8) fail(`the ${name} (${f1(v)} dB) does not sit under the effects (median ${f1(median)} dB)`);
  if (v < median - 22) fail(`the ${name} (${f1(v)} dB) is lost under the effects (median ${f1(median)} dB)`);
}

// ---------------------------------------------------------------- 4. live
console.log('\nlive (a real AudioContext in headless Chromium)');
const page = await open();
const before = await page.evaluate(() => check.live.before());
console.log(`  before unlock(): threw ${before.threw || 'nothing'}, contexts ${before.contexts}, sources started ${before.starts}; muted + unlock(): contexts ${before.contextsMuted}`);
if (before.threw) fail(`before unlock(): a call threw: ${before.threw}`);
if (before.contexts !== 0 || before.starts !== 0) fail('before unlock(): an AudioContext was made or a sound started');
if (before.contextsMuted !== 0) fail('a muted game should not make an AudioContext on unlock()');
await page.evaluate(() => { window.__starts.length = 0; });
await page.click('#unlock'); // a real click: un-mutes, unlocks and plays the first sound in the same handler
const first = await page.evaluate(() => ({ contexts: window.__ctxCount, graph: window.__starts.filter((s) => s.when === 0).length, starts: window.__starts.filter((s) => s.when !== 0).map((s) => s.when - s.now) }));
try { await page.waitForFunction(() => check.live.state() === 'running', null, { timeout: 5000 }); } catch { fail('the AudioContext did not start after a click'); }
// the motors' own nodes start with the graph (start(0)); the click sound must start at the clock
const clickStarts = first.starts;
console.log(`  first click: contexts ${first.contexts}, the motors' ${first.graph} sources started with the graph, the click and the first notes (${clickStarts.length} sources) ${clickStarts.length ? f1(Math.min(...clickStarts) * 1000) : '-'} ms after the clock`);
if (first.contexts !== 1) fail(`the first click made ${first.contexts} AudioContexts`);
if (!clickStarts.length || Math.min(...clickStarts) > 0.001) fail('the first click did not play its sound at once');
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
console.log(`  every sound (${each.length}): first source at the clock (worst offset ${(worstLag * 1000).toFixed(2)} ms); slowest play() ${worstMs.toFixed(1)} ms (${slowName})`);
// the music runs on a second page meanwhile (its own context)
const musicPage = await open();
await musicPage.evaluate(() => check.live.before());
await musicPage.click('#unlock');
const musicRun = musicPage.evaluate(() => check.live.music());

const flood = await page.evaluate(() => check.live.flood(3));
console.log(`  flood (3 s, ${flood.frames} frames of 6-10 events, a frame(), 4 reveals and a click): played ${flood.played}, dropped ${flood.dropped}, source nodes ${flood.started}, most booked at once ${flood.peakLive} (cap ${flood.cap}), slowest frame ${flood.slowest.toFixed(1)} ms`);
if (flood.peakLive > flood.cap) fail(`flood: ${flood.peakLive} source nodes at once, the cap is ${flood.cap}`);
if (flood.slowest > 100) fail(`flood: a frame of sound took ${flood.slowest.toFixed(1)} ms`);

const bot = await page.evaluate(() => check.live.bot(5));
if (bot.threw) fail(`bot game: handle() or frame() threw: ${bot.threw}`);
else {
  console.log(`  bot game (5 min of game, ${bot.steps} steps, ${bot.events} events, ${bot.won} prizes won): played ${bot.afterGame.played}, dropped ${bot.afterGame.dropped}, most booked at once ${bot.afterGame.peakLive}, slowest handle+frame ${bot.slowest.toFixed(1)} ms, no throw`);
  console.log(`  then 2,000 events in one call, twice: ${bot.pilePlayed} sounds, ${bot.pileNodes} source nodes, ${bot.pileMs.toFixed(1)} ms; most booked at once ${bot.peakLive} (cap ${bot.cap})`);
  if (bot.steps !== 5 * 60 * 60) fail(`bot game: only ${bot.steps} steps ran`);
  if (bot.won < 5) fail(`bot game: the bot won ${bot.won} prizes (it is not playing)`);
  if (bot.afterGame.played < 20) fail(`bot game: only ${bot.afterGame.played} sounds played`);
  if (bot.peakLive > bot.cap) fail(`bot game: ${bot.peakLive} source nodes at once, the cap is ${bot.cap}`);
  if (bot.pilePlayed > 14) fail(`bot game: 2,000 events in one call played ${bot.pilePlayed} sounds`);
  if (bot.pileNodes > 260) fail(`bot game: 2,000 events in one call made ${bot.pileNodes} source nodes`);
  if (bot.slowest > 50 || bot.pileMs > 100) fail(`bot game: sound took too long (${bot.slowest.toFixed(1)} ms a frame, ${bot.pileMs.toFixed(1)} ms for the pile)`);
}
const mot = await page.evaluate(() => check.live.motors());
const pair = (a) => a.map((x) => x.toFixed(2)).join(' / ');
console.log(`  motors (rail / winch gain): running ${pair(mot.running)}, 0.7 s without a frame ${pair(mot.rested)}, frames again ${pair(mot.again)}, claw at rest ${pair(mot.stopped)}`);
if (mot.running[0] < 0.5 || mot.running[1] < 0.5) fail('live motors: frame() did not start them');
if (mot.rested[0] > 0.02 || mot.rested[1] > 0.02) fail('live motors: they hum on when the frames stop coming');
if (mot.again[0] < 0.5 || mot.again[1] < 0.5) fail('live motors: they did not come back with the frames');
if (mot.stopped[0] > 0.02 || mot.stopped[1] > 0.02) fail('live motors: they hum on with the claw at rest');
const drained = await page.evaluate(() => check.live.drained(14000));
console.log(`  after every sound, the flood and the bot rang out (${drained.waited.toFixed(1)} s): ${drained.live} voices left`);
if (drained.live !== 0) fail(`${drained.live} voices never ended and unplugged`);

const mu = await musicRun;
console.log(`  music: ${mu.stepsPerSec.toFixed(2)} sixteenths a second (written ${mu.expected.toFixed(2)}), ${mu.liveWhilePlaying} source nodes booked`);
console.log(`  hidden tab: context ${mu.hiddenState}, ${mu.hiddenSteps} steps booked while hidden; back: context ${mu.backState}, ${mu.backSteps} steps and ${mu.backNotes} sources in the first 250 ms, ${mu.backLate} late`);
console.log(`  muted: ${mu.mutedStarts} sources started, motors ${mu.mutedMotor ? 'at rest' : 'RUNNING'}, context ${mu.mutedState}; un-muted: ${mu.unmutedState}; music off: bus at ${f3(mu.musicGainOff)}`);
if (Math.abs(mu.stepsPerSec - mu.expected) > 0.5) fail(`live music runs at ${mu.stepsPerSec.toFixed(2)} sixteenths a second, written ${mu.expected.toFixed(2)}`);
if (mu.hiddenState !== 'suspended') fail(`hidden tab: the context is ${mu.hiddenState}, expected suspended`);
if (mu.hiddenSteps !== 0) fail('the music kept booking notes in a hidden tab');
if (mu.backState !== 'running') fail('the context did not come back after the tab was shown');
if (mu.backSteps > 4 || mu.backLate > 0) fail(`back from a hidden tab: a burst of notes (${mu.backSteps} steps, ${mu.backLate} late)`);
if (mu.resumedSteps <= mu.hiddenSteps + mu.backSteps) fail('the music did not go on after the tab was shown');
if (mu.mutedStarts !== 0) fail('a muted game still started sounds');
if (!mu.mutedMotor) fail('a muted game still runs the motors');
if (mu.mutedState !== 'suspended') fail(`muted: the context is ${mu.mutedState}, expected suspended`);
if (mu.unmutedState !== 'running') fail('un-muting did not wake the context');
if (mu.musicGainOff > 0.01) fail('music off: the music bus is still open');

await browser.close();
server.close();
console.log(`\n${((Date.now() - started) / 1000).toFixed(0)} s`);
if (fails.length) { console.log(`AUDIO FAIL (${fails.length})`); for (const m of fails) console.log(`  - ${m}`); process.exit(1); }
console.log('AUDIO PASS');
