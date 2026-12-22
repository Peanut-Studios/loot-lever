// Loot Lever: every sound effect, as a function (kit, time, options) that books its voices on a Kit.
// The same functions play live and render offline (tools/audio_check.mjs measures each one).
// The soundscape: a bright, juicy slot machine. Mechanical clunks, FM bells, coin showers, brass fanfares,
// silly flourishes. Everything is in C (major pentatonic for the small stuff), so it sits on the music.
import { hz } from './audio_engine.js';

const PENTA = [0, 2, 4, 7, 9];
// The i-th note of C major pentatonic, counted from `base` (a MIDI C).
const penta = (i, base = 72) => base + 12 * Math.floor(i / 5) + PENTA[((i % 5) + 5) % 5];

// A melody for Kit.seq: [[note, beats = 1, level = 1], ...] (note null = rest). o: at, len (share of each
// note that sounds), shift (semitones).
function mel(notes, beat, o = {}) {
  const out = [];
  let at = o.at || 0;
  const mul = 2 ** ((o.shift || 0) / 12);
  for (const [n, len = 1, g] of notes) {
    if (n != null) out.push({ at, f: hz(n) * mul, d: len * beat * (o.len ?? 1), g });
    at += len * beat;
  }
  return out;
}
// Notes one after the other, every `step` seconds.
const run = (notes, step, d, at = 0) => notes.map((n, i) => ({ at: at + i * step, f: hz(n), d: d ?? step }));

// ---------------------------------------------------------------- instruments

// Two detuned saws through a lowpass that blooms on every note.
const brass = (k, t, steps, o = {}) => k.seq(t, steps, {
  type: 'sawtooth', voices: o.thin ? [0] : [-9, 9], shape: 'hold', a: 0.012, r: o.r ?? 0.1, g: o.g ?? 0.2,
  lp: { f: 520, peak: o.bright ?? 3400, a: 0.035, d: 0.28, sus: 0.6, q: 1.1 }, rev: o.rev ?? 0.22, pan: o.pan,
});
// The bass under a fanfare: a saw with a soft lowpass, so that its harmonics carry it on small speakers.
const bass = (k, t, steps, o = {}) => k.seq(t, steps, {
  type: 'sawtooth', shape: 'hold', a: 0.008, r: o.r ?? 0.1, g: o.g ?? 0.15, lp: { f: 320, peak: 1200, a: 0.02, d: 0.25, sus: 0.5, q: 0.8 }, rev: 0.05,
});
// FM bells, struck one after the other on one voice.
const bells = (k, t, steps, o = {}) => k.seq(t, steps, {
  fm: { ratio: o.ratio ?? 3.5, idx: o.idx ?? 1.5, idxEnd: 0.05 }, g: o.g ?? 0.25, rev: o.rev ?? 0.3, pan: o.pan,
});
const bell = (k, t, note, o = {}) => k.fm(t, hz(note), { ratio: 3.5, idx: 1.5, d: 0.5, g: 0.25, rev: 0.3, ...o });

// A heavy mechanical knock: a low body, a woody knock that small speakers can play, and a click.
function clunk(k, t, o = {}) {
  const g = o.g ?? 1;
  const f = o.f ?? 150;
  k.tone(t, f, { f2: f * 0.45, glide: 0.07, a: 0.001, d: 0.12, g: 0.28 * g, rev: 0.05 });
  k.tone(t, f * 2.7, { type: 'triangle', f2: f * 1.5, glide: 0.035, a: 0.001, d: 0.07, g: 0.34 * g, rev: 0.05 });
  k.noise(t, { f: o.click ?? 2300, q: 1.2, a: 0.001, d: 0.04, g: 0.6 * g, rev: 0.05 });
}
// A small dry click.
function tick(k, t, o = {}) {
  const g = o.g ?? 1;
  k.noise(t, { f: o.f ?? 2400, q: 2, a: 0.001, d: 0.022, g: 0.5 * g, rev: o.rev ?? 0, pan: o.pan });
  k.tone(t, (o.f ?? 2400) * 0.4, { type: 'triangle', a: 0.001, d: 0.025, g: 0.25 * g, rev: 0, pan: o.pan });
}
function kick(k, t, g = 1) {
  k.tone(t, 160, { f2: 52, glide: 0.09, a: 0.001, d: 0.26, g: 0.36 * g, rev: 0.03 });
  k.tone(t, 330, { type: 'triangle', f2: 140, glide: 0.04, a: 0.001, d: 0.06, g: 0.16 * g, rev: 0.03 });
  k.noise(t, { type: 'lowpass', f: 1400, a: 0.001, d: 0.04, g: 0.3 * g, rev: 0 });
}
function snare(k, t, g = 1) {
  k.noise(t, { f: 2200, q: 0.7, a: 0.001, d: 0.11, g: 0.4 * g, rev: 0.12 });
  k.tone(t, 240, { f2: 170, glide: 0.04, a: 0.001, d: 0.07, g: 0.25 * g, rev: 0.05 });
}
function crash(k, t, o = {}) {
  k.noise(t, { type: 'highpass', f: 5200, a: 0.002, d: o.d ?? 1.1, g: 0.22 * (o.g ?? 1), rev: 0.3 });
  k.noise(t, { f: 9000, q: 0.8, a: 0.002, d: (o.d ?? 1.1) * 0.6, g: 0.12 * (o.g ?? 1), rev: 0.2 });
}
// Filtered noise that sweeps: a whoosh. It rises (or falls) from f1 to f2 over `dur`.
function whoosh(k, t, o = {}) {
  const dur = o.dur ?? 0.5;
  k.noise(t, { f: o.f1 ?? 400, f2: o.f2 ?? 5000, glide: dur, q: o.q ?? 0.9, a: o.a ?? dur * 0.7, d: dur - (o.a ?? dur * 0.7), g: o.g ?? 0.3, rev: o.rev ?? 0.2, pan: o.pan });
}
// A coin shower: three lanes of small FM pings (tuned to the pentatonic, so a shower is in tune) and a metal
// rustle under them. A handful of nodes however long it is.
const COIN_NOTES = [96, 98, 100, 103, 105, 108, 110, 112]; // C7 .. E8
function coins(k, t, dur, o = {}) {
  const rnd = k.g.rnd;
  const rate = o.rate ?? 16;
  const at0 = o.at || 0;
  const g = o.g ?? 0.11;
  const key = 2 ** ((o.shift || 0) / 12);
  for (let lane = 0; lane < 3; lane++) {
    const steps = [];
    let at = at0 + (rnd() * 3) / rate;
    while (at < at0 + dur) {
      const x = (at - at0) / dur;
      steps.push({ at, f: hz(COIN_NOTES[Math.floor(rnd() * COIN_NOTES.length)]) * key * (1 + (rnd() - 0.5) * 0.015), d: 0.08 + rnd() * 0.08, g: (0.55 + rnd() * 0.45) * (1 - 0.65 * x * x) });
      at += (3 / rate) * (0.55 + rnd() * 0.9) * (1 + x * (o.slow ?? 0.9));
    }
    k.seq(t, steps, { fm: { ratio: 2.76, idx: 1.3, idxEnd: 0.1 }, g, pan: (lane - 1) * 0.6, rev: 0.14 });
  }
  k.noise(t + at0, { type: 'highpass', f: 6500, a: 0.03, hold: dur * 0.45, d: dur * 0.55, g: g * 0.3, am: 0.8, amRate: 29, rev: 0.05 });
}
// A few glittering pings scattered high up.
function sparkle(k, t, dur, o = {}) {
  const rnd = k.g.rnd;
  const n = o.n ?? 8;
  const steps = [];
  for (let i = 0; i < n; i++) steps.push({ at: (o.at || 0) + (dur * (i + rnd() * 0.6)) / n, f: hz(penta(Math.floor(rnd() * 8) + (o.low ? 5 : 10), 72 + (o.shift || 0))), d: 0.16, g: 0.5 + rnd() * 0.5 });
  bells(k, t, steps, { ratio: 2, idx: 1, g: o.g ?? 0.12, rev: 0.4, pan: o.pan });
}
// A two-tone wail on one oscillator.
function siren(k, t, dur, o = {}) {
  const lo = o.lo ?? 620; const hi = o.hi ?? 990; const per = o.per ?? 0.42;
  const path = [];
  for (let x = per / 2; x < dur + per; x += per / 2) path.push([x, path.length % 2 ? lo : hi]);
  k.tone(t, lo, { type: 'sawtooth', path, lp: 2100, q: 1.5, a: 0.03, hold: Math.max(0.05, dur - 0.25), d: 0.22, g: o.g ?? 0.12, rev: 0.2, pan: o.pan });
}
// A slide whistle: the silly one.
function whistle(k, t, f1, f2, dur, o = {}) {
  k.tone(t, f1, { type: 'triangle', f2, glide: dur, vib: 0.012, vibRate: 7, a: 0.02, hold: dur * 0.75, d: dur * 0.25 + 0.05, g: o.g ?? 0.14, rev: 0.3, pan: o.pan });
}

// ---------------------------------------------------------------- the lever and the reels

// When each reel stops, in seconds from the pull: left to right, the last at `dur`, the others up to 0.14 s
// apart before it. This is the timing of Scene.onSpinStart (scene.js): keep the two the same.
export function reelStops(dur, cols) {
  const gap = cols > 1 ? Math.min(0.14, (dur * 0.45) / (cols - 1)) : 0;
  return Array.from({ length: cols }, (_, i) => dur - (cols - 1 - i) * gap);
}
function stopTick(k, t, i, cols, hot, g, tink = true) {
  const last = i === cols - 1;
  const pan = cols > 1 ? -0.4 + (0.8 * i) / (cols - 1) : 0;
  k.tone(t, 175, { f2: 88, glide: 0.05, a: 0.001, d: 0.07, g: 0.26 * g, rev: 0.03, pan });
  k.tone(t, 520, { type: 'triangle', f2: 300, glide: 0.03, a: 0.001, d: 0.04, g: 0.2 * g, rev: 0.03, pan });
  k.noise(t, { f: 1800 + i * 130, q: 1.6, a: 0.001, d: 0.03, g: 0.45 * g, rev: 0.03, pan });
  if (!tink) return;
  // a small tuned tink that climbs reel by reel
  k.fm(t, hz(penta(i + (hot ? 2 : 0), 72)), { ratio: 3.5, idx: 1.1, d: last ? 0.24 : 0.13, g: 0.15 * g, rev: 0.12, pan });
}
// o: dur, cols, free (a meltdown spin: hotter), mode ('full' slow machine: clunk, whirr and every reel stop;
// 'mid': clunk, a breath of whirr, lighter stops; 'fast': one soft tick), lever (false: the lever
// sound was just played by ui('lever')), n (spin counter).
function spin(k, t, o = {}) {
  const dur = o.dur ?? 1.1;
  const cols = o.cols ?? 3;
  const hot = !!o.free;
  const rnd = k.g.rnd;
  if (o.mode === 'fast') {
    const f = (hot ? 2700 : 1750) * (1 + (rnd() - 0.5) * 0.1);
    k.noise(t, { f, q: 2.2, a: 0.001, d: 0.028, g: 0.32, rev: 0 });
    k.tone(t, hot ? 700 : 450, { type: 'triangle', f2: hot ? 540 : 330, glide: 0.03, a: 0.001, d: 0.045, g: 0.24, rev: 0 });
    return;
  }
  const full = o.mode !== 'mid';
  if (o.lever !== false) clunk(k, t, { g: full ? 1 : 0.9 }); else tick(k, t, { g: 0.7, f: 1500 });
  if (full) {
    // the reels: a ratchety whirr that slows down, and a soft electric warble over it
    k.noise(t + 0.015, { f: hot ? 1500 : 1050, f2: hot ? 2100 : 1400, glide: dur, q: 0.8, a: 0.05, hold: Math.max(0.05, dur - 0.24), d: 0.16, g: 0.17, am: 0.85, amRate: 31, amRate2: 16, rev: 0.04 });
    const notes = hot ? ['E5', 'G5', 'C6', 'G5'] : ['C5', 'E5', 'G5', 'E5'];
    const steps = [];
    for (let at = 0.04, i = 0; at < dur - 0.1; at += 0.066, i++) steps.push({ at, f: hz(notes[i % 4]), d: 0.06, g: 1 - (0.5 * at) / dur });
    k.seq(t, steps, { type: 'triangle', g: 0.055, rev: 0.1 });
  } else {
    k.noise(t + 0.01, { f: hot ? 1600 : 1150, q: 0.8, a: 0.03, hold: Math.max(0.03, dur - 0.16), d: 0.1, g: 0.1, am: 0.85, amRate: 34, rev: 0.03 });
  }
  // every reel knocks into place; on a quicker machine only the last one rings
  const stops = reelStops(dur, cols);
  for (let i = 0; i < cols; i++) stopTick(k, t + stops[i], i, cols, hot, full || i === cols - 1 ? 1 : 0.7, full || i === cols - 1);
  if (hot) k.noise(t, { type: 'highpass', f: 5000, a: 0.004, d: 0.12, g: 0.1, rev: 0.1 }); // a lick of flame
}

// ---------------------------------------------------------------- wins

// o: size (0..1), fast (one note only), tones (MIDI notes of the chord the music is on), n (win counter).
const FAST_TUNE = [0, 2, 1, 3, 2, 4, 3, 1]; // at speed the wins play this little figure over the chord, note by note
function win(k, t, o = {}) {
  const size = o.size ?? 0.3;
  const tones = o.tones || [72, 76, 79, 81, 84];
  if (o.fast) {
    const note = tones[FAST_TUNE[(o.n || 0) % FAST_TUNE.length] % tones.length] + (size > 0.6 ? 12 : 0);
    k.fm(t, hz(note), { ratio: 2, idx: 1.3, d: 0.2 + size * 0.1, g: 0.17 + 0.08 * size, rev: 0.16 });
    k.fm(t + 0.012, hz(COIN_NOTES[(o.n || 0) % COIN_NOTES.length]), { ratio: 2.76, idx: 1.2, d: 0.07, g: 0.07, rev: 0.1 });
    return;
  }
  const count = 2 + Math.round(size * 3);
  const from = (o.n || 0) % 2;
  const steps = [];
  for (let i = 0; i < count; i++) {
    const j = from + i;
    steps.push({ at: i * 0.075, f: hz(tones[j % tones.length] + 12 * Math.floor(j / tones.length)), d: i === count - 1 ? 0.42 : 0.2, g: 0.75 + (0.25 * i) / count });
  }
  bells(k, t, steps, { ratio: 2, idx: 1.5, g: 0.26, rev: 0.25 });
  bells(k, t, steps.map((s) => ({ ...s, f: s.f * 2, g: 0.5 })), { ratio: 3.5, idx: 1, g: 0.08, rev: 0.3 });
  coins(k, t, 0.22 + size * 0.4, { at: 0.04, rate: 13, g: 0.075 });
}
// A short stab for a BIG win that comes too soon after the last fanfare.
function bigMini(k, t) {
  brass(k, t, mel([['E5', 1], ['G5', 3]], 0.085), { g: 0.2, r: 0.07 });
  brass(k, t, mel([['C5', 1], ['E5', 3]], 0.085), { g: 0.13, r: 0.07 });
  bell(k, t + 0.085, 'C6', { d: 0.35, g: 0.16 });
  coins(k, t, 0.4, { at: 0.06, rate: 15, g: 0.085 });
}
function big(k, t) {
  const b = 0.095;
  clunk(k, t, { g: 0.7, f: 130 });
  brass(k, t, mel([['G4'], ['C5'], ['E5'], ['G5', 5]], b), { g: 0.2 });
  brass(k, t, mel([['E4'], ['G4'], ['C5'], ['E5', 5]], b), { g: 0.13, pan: -0.35 });
  brass(k, t, mel([['C4'], ['E4'], ['G4'], ['C5', 5]], b), { g: 0.11, pan: 0.35 });
  kick(k, t + 3 * b, 0.9);
  crash(k, t + 3 * b, { g: 0.6, d: 0.8 });
  bells(k, t + 3 * b, run(['C6', 'E6', 'G6', 'C7'], 0.07, 0.4), { g: 0.16 });
  coins(k, t, 1.15, { at: 0.3, rate: 17, g: 0.11 });
}
function mega(k, t) {
  const b = 0.1;
  clunk(k, t, { g: 0.8, f: 120 });
  // "da da da DAA, da da da DAAA": up to the five, then home on top
  const top = [['G4'], ['C5'], ['E5'], ['G5', 3], [null, 1], ['A4'], ['D5'], ['F5'], ['A5', 2], ['B5', 2], ['C6', 7]];
  const mid = [['E4'], ['G4'], ['C5'], ['E5', 3], [null, 1], ['F4'], ['A4'], ['D5'], ['F5', 2], ['G5', 2], ['G5', 7]];
  const low = [['C4'], ['E4'], ['G4'], ['C5', 3], [null, 1], ['D4'], ['F4'], ['A4'], ['D5', 2], ['D5', 2], ['E5', 7]];
  brass(k, t, mel(top, b), { g: 0.2 });
  brass(k, t, mel(mid, b), { g: 0.13, pan: -0.35 });
  brass(k, t, mel(low, b), { g: 0.11, pan: 0.35 });
  bass(k, t, mel([['C3', 3], ['C3', 3], [null, 1], ['D3', 3], ['G3', 2], ['G2', 2], ['C3', 7]], b));
  for (const at of [3, 10, 14]) kick(k, t + at * b, 0.9);
  snare(k, t + 12 * b, 0.7); snare(k, t + 13 * b, 0.8);
  crash(k, t + 14 * b, { g: 0.9, d: 1.3 });
  bells(k, t + 14 * b, run(['C6', 'E6', 'G6', 'C7', 'E7', 'G7'], 0.06, 0.45), { g: 0.16 });
  sparkle(k, t, 1.2, { at: 1.5, n: 9, g: 0.09 });
  coins(k, t, 2.3, { at: 0.35, rate: 18, g: 0.11 });
}
function insane(k, t) {
  const b = 0.105;
  clunk(k, t, { g: 0.9, f: 110 });
  kick(k, t, 1);
  siren(k, t, 2.3, { g: 0.1, pan: -0.5 });
  siren(k, t + 0.21, 2.1, { g: 0.08, lo: 780, hi: 1240, pan: 0.5 });
  // the run up the scale: two octaves and a bit
  const scale = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84, 86, 88, 91, 96];
  bells(k, t, scale.map((m, i) => ({ at: 0.06 + i * 0.045, f: hz(m), d: 0.12 })), { ratio: 2, idx: 1.6, g: 0.2 });
  // chords that climb step by step to the big one
  const climb = [['C5', 2], ['D5', 2], ['E5', 2], ['F5', 2], ['G5', 2], ['A5', 2], ['B5', 2], ['C6', 12]];
  const third = [['E4', 2], ['F4', 2], ['G4', 2], ['A4', 2], ['B4', 2], ['C5', 2], ['D5', 2], ['G5', 12]];
  const root = [['C4', 2], ['D4', 2], ['E4', 2], ['F4', 2], ['G4', 2], ['A4', 2], ['G4', 2], ['E5', 12]];
  const at = 0.95;
  brass(k, t, mel(climb, b, { at }), { g: 0.2, bright: 3800 });
  brass(k, t, mel(third, b, { at }), { g: 0.13, pan: -0.35 });
  brass(k, t, mel(root, b, { at }), { g: 0.11, pan: 0.35 });
  bass(k, t, mel([['C3', 4], ['F3', 4], ['G3', 4], ['G2', 2], ['C3', 12]], b, { at }));
  for (let i = 0; i < 7; i++) (i % 2 ? snare : kick)(k, t + at + i * 2 * b, 0.8);
  k.noise(t + at + 12 * b, { f: 2200, q: 0.7, a: 0.01, hold: 2 * b - 0.03, d: 0.03, g: 0.22, am: 1, amRate: 26, rev: 0.1 }); // drum roll into the top
  const hitAt = at + 14 * b;
  kick(k, t + hitAt, 1);
  crash(k, t + hitAt, { g: 1, d: 1.8 });
  whistle(k, t + hitAt - 0.5, 500, 2000, 0.5, { g: 0.1 });
  bells(k, t + hitAt, run(['C7', 'G6', 'E6', 'C6', 'E6', 'G6', 'C7', 'E7', 'G7', 'C8'], 0.07, 0.5), { g: 0.15 });
  sparkle(k, t, 1.6, { at: hitAt + 0.5, n: 12, g: 0.09 });
  coins(k, t, 3.9, { at: 0.5, rate: 19, g: 0.11 });
}
// The pot pays: a hammering bell, sirens, two big chords and a long coin shower.
function jackpot(k, t) {
  kick(k, t, 1);
  // the alarm bell: a hammer on a bell, 18 times a second
  const ring = [];
  for (let at = 0; at < 2.2; at += 0.055) ring.push({ at, f: hz('C7') * (ring.length % 2 ? 1 : 1.004), d: 0.2, g: 1 - 0.3 * (at / 2.2) });
  bells(k, t, ring, { ratio: 3.5, idx: 1.8, g: 0.13, rev: 0.2 });
  bells(k, t, ring.map((s) => ({ ...s, at: s.at + 0.027, f: hz('G6') })), { ratio: 2.76, idx: 1.2, g: 0.06, rev: 0.2, pan: 0.3 });
  siren(k, t + 0.05, 2.2, { g: 0.09, lo: 660, hi: 880, per: 0.5, pan: -0.4 });
  const b = 0.12;
  const at = 0.5;
  // "JACK - POT!" twice, then the top
  brass(k, t, mel([['G5', 2], ['C6', 4], [null, 2], ['G5', 2], ['C6', 4], [null, 1], ['C6', 1], ['E6', 8]], b, { at }), { g: 0.19, bright: 3800 });
  brass(k, t, mel([['E5', 2], ['G5', 4], [null, 2], ['E5', 2], ['G5', 4], [null, 1], ['G5', 1], ['C6', 8]], b, { at }), { g: 0.13, pan: -0.35 });
  brass(k, t, mel([['C5', 2], ['E5', 4], [null, 2], ['C5', 2], ['E5', 4], [null, 1], ['E5', 1], ['G5', 8]], b, { at }), { g: 0.11, pan: 0.35 });
  bass(k, t, mel([['G2', 2], ['C3', 4], [null, 2], ['G2', 2], ['C3', 4], [null, 2], ['C3', 8]], b, { at }));
  for (const u of [2, 10, 18]) { kick(k, t + at + u * b, 0.9); crash(k, t + at + u * b, { g: u === 18 ? 1 : 0.5, d: u === 18 ? 1.6 : 0.5 }); }
  bells(k, t + at + 18 * b, run(['C6', 'E6', 'G6', 'C7', 'E7', 'G7', 'C8'], 0.06, 0.5), { g: 0.15 });
  coins(k, t, 3.6, { at: 0.3, rate: 20, g: 0.115 });
}
function jackpotMini(k, t) {
  const ring = [];
  for (let at = 0; at < 0.7; at += 0.055) ring.push({ at, f: hz('C7'), d: 0.2, g: 1 - 0.4 * (at / 0.7) });
  bells(k, t, ring, { ratio: 3.5, idx: 1.8, g: 0.14, rev: 0.2 });
  brass(k, t, mel([['G5', 1], ['C6', 4]], 0.1), { g: 0.18 });
  brass(k, t, mel([['E5', 1], ['G5', 4]], 0.1), { g: 0.12 });
  kick(k, t + 0.1, 0.8);
  coins(k, t, 1.0, { at: 0.1, rate: 19, g: 0.105 });
}
// Loaded Die: a rattle of dice and a cheeky double ding.
function lucky(k, t, o = {}) {
  const rnd = k.g.rnd;
  const g = o.fast ? 0.7 : 1;
  for (let i = 0, at = 0; i < (o.fast ? 3 : 5); i++, at += 0.028 + rnd() * 0.03) {
    k.noise(t + at, { f: 1300 + rnd() * 1500, q: 3, a: 0.001, d: 0.022, g: 0.5 * g, rev: 0.05, pan: (rnd() - 0.5) * 0.8 });
    k.tone(t + at, 700 + rnd() * 500, { type: 'triangle', a: 0.001, d: 0.02, g: 0.22 * g, rev: 0 });
  }
  bells(k, t, [{ at: o.fast ? 0.09 : 0.19, f: hz('E6'), d: 0.12 }, { at: o.fast ? 0.17 : 0.29, f: hz('A6'), d: 0.3 }], { ratio: 2, idx: 1.4, g: 0.2 * g });
}
// Stone Face: the bet slides back into your pocket.
function refund(k, t, o = {}) {
  const g = o.fast ? 0.75 : 1;
  k.tone(t, hz('G5'), { f2: hz('C5'), glide: 0.09, a: 0.003, d: 0.14, g: 0.24 * g, rev: 0.1 });
  k.tone(t + 0.1, hz('E5'), { f2: hz('G5'), glide: 0.05, a: 0.003, d: 0.12, g: 0.2 * g, rev: 0.1 });
  k.noise(t, { type: 'lowpass', f: 1400, a: 0.002, d: 0.05, g: 0.2 * g, rev: 0 });
}
// One FIRE on the reels: a small lick of flame.
function fire1(k, t, o = {}) {
  const g = o.fast ? 0.7 : 1;
  k.noise(t, { f: 2600, f2: 5200, glide: 0.16, q: 0.8, a: 0.004, d: 0.2, g: 0.26 * g, rev: 0.15 });
  k.tone(t, 196, { type: 'triangle', f2: 262, glide: 0.15, a: 0.004, d: 0.2, g: 0.2 * g, rev: 0.1 });
}
// Two: so close. A longer whoosh and a note that climbs and shivers.
function fire2(k, t, o = {}) {
  const g = o.fast ? 0.8 : 1;
  const dur = o.fast ? 0.3 : 0.5;
  tick(k, t, { g: 0.6, f: 3000 });
  k.noise(t, { f: 900, f2: 6000, glide: dur, q: 0.8, a: 0.012, hold: dur * 0.6, d: dur * 0.4, g: 0.26 * g, rev: 0.2 });
  k.tone(t, hz('E4'), { type: 'sawtooth', f2: hz('B4'), glide: dur, lp: 900, lp2: 2600, a: 0.01, hold: dur * 0.7, d: dur * 0.3, g: 0.17 * g, trem: 0.7, tremRate: 17, rev: 0.2 });
  bell(k, t + dur * 0.85, 'B5', { d: 0.25, g: 0.12 * g });
}

// ---------------------------------------------------------------- meltdown

// The alarm goes, the room whooshes up and lands on a hot chord. o.fast: the short form.
function melt(k, t, o = {}) {
  const reps = o.fast ? 2 : 4;
  const step = 0.085;
  const horn = [];
  for (let i = 0; i < reps * 2; i++) horn.push({ at: i * step, f: hz(i % 2 ? 'E5' : 'A5'), d: step });
  k.seq(t, horn, { type: 'square', shape: 'hold', lp: { f: 900, peak: 2400, a: 0.01, q: 1.5 }, g: 0.25, rev: 0.15 });
  k.seq(t, horn.map((s) => ({ ...s, f: s.f * 0.5 })), { type: 'sawtooth', shape: 'hold', lp: { f: 700, peak: 1800, a: 0.01 }, g: 0.2, rev: 0.1 });
  const hitAt = reps * 2 * step;
  whoosh(k, t, { f1: 300, f2: 7000, dur: hitAt, a: 0.02, g: 0.2 });
  k.noise(t, { f: 300, f2: 7000, glide: hitAt, q: 0.9, a: hitAt * 0.9, d: 0.06, g: o.fast ? 0.15 : 0.22, rev: 0.2 });
  // the landing: C7#9, the hot chord
  kick(k, t + hitAt, 0.7);
  crash(k, t + hitAt, { g: 0.8, d: o.fast ? 0.5 : 0.9 });
  const len = o.fast ? 2.5 : 5;
  const b = 0.1;
  brass(k, t, mel([['C5', len]], b, { at: hitAt }), { g: 0.17, bright: 4200 });
  brass(k, t, mel([['Bb4', len]], b, { at: hitAt }), { g: 0.12, pan: -0.35, bright: 4200 });
  brass(k, t, mel([['E4', len]], b, { at: hitAt }), { g: 0.12, pan: 0.35 });
  brass(k, t, mel([['Eb5', len]], b, { at: hitAt }), { g: 0.09, thin: true });
  bass(k, t, [{ at: hitAt, f: hz('C3'), d: len * b }]);
  if (!o.fast) bells(k, t + hitAt, run(['C5', 'Eb5', 'G5', 'Bb5', 'C6', 'Eb6', 'G6', 'C7'], 0.05, 0.2), { ratio: 2, idx: 1.6, g: 0.16 });
}
// 3 FIRE inside a meltdown: more spins.
function more(k, t) {
  const b = 0.07;
  brass(k, t, mel([['G5', 1], ['C6', 3]], b), { g: 0.18, bright: 4200, r: 0.06 });
  brass(k, t, mel([['E5', 1], ['G5', 3]], b), { g: 0.12, pan: -0.3, r: 0.06 });
  brass(k, t, mel([['Bb4', 1], ['E5', 3]], b), { g: 0.11, pan: 0.3, r: 0.06 });
  kick(k, t, 0.7);
  bells(k, t, run(['G5', 'C6', 'E6'], 0.055, 0.22, 0.06), { ratio: 2, idx: 1.5, g: 0.18 });
  k.noise(t, { f: 1500, f2: 6000, glide: 0.25, q: 0.9, a: 0.01, d: 0.26, g: 0.14, rev: 0.2 });
}
// The machine cools down: steam, then the tally clicks up to a ding.
function meltEnd(k, t, o = {}) {
  const hiss = o.fast ? 0.45 : 0.9;
  k.noise(t, { type: 'highpass', f: 7000, f2: 1800, glide: hiss, a: 0.006, d: hiss, g: 0.24, rev: 0.15 });
  k.tone(t, 330, { type: 'triangle', f2: 110, glide: hiss * 0.8, a: 0.005, d: hiss * 0.8, g: 0.2, rev: 0.1 });
  const n = o.fast ? 4 : 8;
  const steps = [];
  for (let i = 0; i < n; i++) steps.push({ at: 0.12 + i * 0.055, f: hz(penta(i, 72)), d: 0.05 });
  k.seq(t, steps, { type: 'triangle', g: 0.16, rev: 0.1 });
  const at = 0.12 + n * 0.055 + 0.03;
  bell(k, t + at, 'C7', { d: 0.5, g: 0.2 });
  bell(k, t + at, 'E7', { d: 0.4, g: 0.12, ratio: 2.76 });
  coins(k, t, 0.3, { at: at + 0.02, rate: 14, g: 0.08 });
}

// ---------------------------------------------------------------- the shop

// Ka-ching: the drawer knocks open, the bell rings, coins settle.
function upgrade(k, t) {
  clunk(k, t, { g: 0.8, f: 170, click: 2800 });
  k.noise(t, { f: 4200, q: 1.5, a: 0.002, d: 0.06, g: 0.2, am: 1, amRate: 60, rev: 0.05 }); // the ratchet of the drawer
  bell(k, t + 0.075, 'B6', { d: 0.55, g: 0.22, idx: 1.3 });
  bell(k, t + 0.075, 'E7', { d: 0.45, g: 0.15, ratio: 2.76, idx: 1.2 });
  coins(k, t, 0.3, { at: 0.1, rate: 15, g: 0.08 });
}
// BIGGER MACHINE: it powers up, clanks into shape and lands on a huge chord.
function stage(k, t) {
  clunk(k, t, { g: 1, f: 110 });
  const rise = 1.3;
  // the motor winds up
  k.tone(t, 55, { type: 'sawtooth', f2: 330, glide: rise, lp: 350, lp2: 2600, q: 2, a: 0.03, hold: rise - 0.1, d: 0.12, g: 0.25, trem: 0.5, tremRate: 23, rev: 0.15 });
  k.tone(t, 82.5, { type: 'square', f2: 495, glide: rise, lp: 500, lp2: 1800, a: 0.03, hold: rise - 0.1, d: 0.12, g: 0.1, rev: 0.15, pan: 0.3 });
  k.noise(t, { f: 500, f2: 5000, glide: rise, q: 1.2, a: rise * 0.85, d: 0.15, g: 0.15, rev: 0.2 });
  // lights come on one by one, faster and faster
  const steps = [];
  for (let i = 0, at = 0.08, gap = 0.13; i < 14; i++, at += gap, gap = Math.max(0.045, gap * 0.9)) steps.push({ at, f: hz(penta(i - 5, 72)), d: 0.1, g: 0.6 + i * 0.03 });
  k.seq(t, steps, { type: 'square', lp: { f: 1200, peak: 3000, a: 0.005 }, g: 0.1, rev: 0.2 });
  bells(k, t, steps, { ratio: 2, idx: 1.2, g: 0.19 });
  // panels clank into place
  for (const [at, f] of [[0.32, 340], [0.62, 420], [0.88, 510], [1.08, 620]]) {
    clunk(k, t + at, { g: 0.6, f: 140 });
    k.fm(t + at, f, { ratio: 1.41, idx: 3, d: 0.16, g: 0.2, rev: 0.25, pan: (f - 480) / 300 });
  }
  // the big chord
  const b = 0.1;
  kick(k, t + rise, 1);
  crash(k, t + rise, { g: 1, d: 1.6 });
  brass(k, t, mel([['G5', 2], ['C6', 9]], b, { at: rise }), { g: 0.19, bright: 4000, r: 0.3 });
  brass(k, t, mel([['E5', 2], ['G5', 9]], b, { at: rise }), { g: 0.13, pan: -0.35, r: 0.3 });
  brass(k, t, mel([['C5', 2], ['E5', 9]], b, { at: rise }), { g: 0.12, pan: 0.35, r: 0.3 });
  bass(k, t, mel([['G2', 2], ['C3', 9]], b, { at: rise }), { r: 0.3 });
  bells(k, t + rise + 2 * b, run(['C6', 'E6', 'G6', 'C7', 'G6', 'C7', 'E7', 'G7', 'C8'], 0.065, 0.5), { g: 0.15 });
  sparkle(k, t, 0.9, { at: rise + 0.9, n: 8, g: 0.09 });
  whistle(k, t + rise + 0.25, 700, 2400, 0.35, { g: 0.07 });
}

// ---------------------------------------------------------------- crates

function thunk(k, t, o = {}) {
  const g = o.g ?? 1;
  const f = o.f ?? 200;
  k.tone(t, f, { f2: f * 0.45, glide: 0.07, a: 0.001, d: 0.13, g: 0.28 * g, rev: 0.06, pan: o.pan });
  k.tone(t, f * 2.1, { type: 'triangle', a: 0.001, d: 0.06, g: 0.42 * g, rev: 0.06, pan: o.pan });
  k.noise(t, { f: 520, q: 2.5, a: 0.001, d: 0.07, g: 1.1 * g, rev: 0.06, pan: o.pan });
  k.noise(t, { f: 1900, q: 1.5, a: 0.001, d: 0.03, g: 0.3 * g, rev: 0.06, pan: o.pan });
}
function rustle(k, t, dur, g = 1) {
  const rnd = k.g.rnd;
  for (let at = 0; at < dur; at += 0.035 + rnd() * 0.05) k.noise(t + at, { f: 2200 + rnd() * 2600, q: 1.1, a: 0.004, d: 0.035 + rnd() * 0.04, g: (0.15 + rnd() * 0.12) * g, rev: 0.08, pan: (rnd() - 0.5) * 0.8 });
}
function crate(k, t) {
  thunk(k, t);
  rustle(k, t + 0.05, 0.24);
  // something rattles inside while the crate shakes
  for (const [at, f, g] of [[0.27, 250, 0.3], [0.44, 280, 0.36], [0.6, 320, 0.42]]) thunk(k, t + at, { f, g, pan: at > 0.3 && at < 0.5 ? 0.4 : -0.4 });
}
function crate10(k, t) {
  for (let i = 0; i < 6; i++) thunk(k, t + i * 0.075, { g: i ? 0.75 : 1, f: 180 + i * 18, pan: (i % 2 ? 0.4 : -0.4) * (i ? 1 : 0) });
  rustle(k, t + 0.05, 0.5, 0.9);
  bells(k, t, run([72, 74, 76, 79, 81, 84], 0.075, 0.1, 0.02), { ratio: 2, idx: 1.2, g: 0.09 });
}
function crate100(k, t) {
  for (let i = 0, at = 0; i < 11; i++, at += 0.085 * 0.92 ** i) thunk(k, t + at, { g: i ? 0.7 : 1, f: 170 + i * 16, pan: (i % 2 ? 0.5 : -0.5) * (i ? 1 : 0) });
  rustle(k, t + 0.05, 0.7, 1);
  bells(k, t, run([60, 64, 67, 72, 76, 79, 84, 88, 91, 96], 0.058, 0.1, 0.02), { ratio: 2, idx: 1.3, g: 0.1 });
  k.noise(t, { f: 700, f2: 5000, glide: 0.65, q: 1, a: 0.5, d: 0.2, g: 0.13, rev: 0.2 });
}

// The reveal stingers. o.step: how many small pops came just before (the pitch climbs with a flurry).
function pop(k, t, f, g = 1) {
  k.tone(t, f, { f2: f * 2, glide: 0.035, a: 0.001, d: 0.075, g: 0.42 * g, rev: 0.08 });
  k.noise(t, { f: f * 4, q: 1.5, a: 0.001, d: 0.018, g: 0.3 * g, rev: 0.05 });
}
function revealC(k, t, o = {}) {
  pop(k, t, hz(penta(Math.min(o.step || 0, 9), 60)), 1);
}
function revealU(k, t, o = {}) {
  const i = Math.min(o.step || 0, 9);
  pop(k, t, hz(penta(i, 67)), 0.9);
  bells(k, t, [{ at: 0.005, f: hz(penta(i, 76)), d: 0.09 }, { at: 0.07, f: hz(penta(i + 2, 76)), d: 0.22 }], { ratio: 2, idx: 1.4, g: 0.2 });
}
function revealR(k, t) {
  pop(k, t, hz('C5'), 0.9);
  bells(k, t, run(['G5', 'C6', 'E6', 'G6', 'C7'], 0.048, 0.3, 0.01), { ratio: 3.5, idx: 1.4, g: 0.21, rev: 0.4 });
  bells(k, t, run(['E6', 'G6', 'C7', 'E7', 'G7'], 0.048, 0.2, 0.034), { ratio: 2, idx: 1, g: 0.08, rev: 0.4, pan: 0.4 });
  k.noise(t + 0.02, { type: 'highpass', f: 8000, a: 0.03, d: 0.35, g: 0.07, rev: 0.3 });
}
// EPIC: a strike, then a dreamy chord that swells open (Cmaj7 with a sharp four) and a bell on top.
function revealE(k, t) {
  pop(k, t, hz('C5'), 1);
  bell(k, t, 'E5', { d: 0.5, g: 0.2 });
  bell(k, t, 'B5', { d: 0.5, g: 0.13, pan: 0.3 });
  kick(k, t, 0.6);
  const chord = [['C4', -0.5], ['G4', 0.4], ['B4', -0.3], ['E5', 0.3], ['F#5', 0]];
  for (const [n, pan] of chord) {
    for (const det of [-10, 10]) k.tone(t, hz(n), { type: 'sawtooth', detune: det, lp: 420, lp2: 3600, lpGlide: 0.6, a: 0.55, hold: 0.12, d: 0.6, g: 0.065, pan, rev: 0.35 });
  }
  whoosh(k, t, { f1: 500, f2: 7000, dur: 0.62, g: 0.1 });
  bells(k, t + 0.6, run(['E6', 'G6', 'B6', 'F#7'], 0.07, 0.5), { g: 0.17, rev: 0.45 });
  sparkle(k, t, 0.5, { at: 0.7, n: 5, g: 0.08 });
}
// LEGENDARY: the golden fanfare.
function revealL(k, t) {
  const b = 0.085;
  kick(k, t, 0.9);
  crash(k, t, { g: 0.5, d: 0.6 });
  bell(k, t, 'C6', { d: 0.4, g: 0.16 });
  // three pick-up notes, then up the chord to a long golden six-nine
  const top = [['G4'], ['G4'], ['G4'], ['C5', 3], ['E5', 2], ['G5', 2], ['A5', 2], ['G5', 2], ['C6', 9]];
  const mid = [['E4'], ['E4'], ['E4'], ['G4', 3], ['C5', 2], ['E5', 2], ['F5', 2], ['D5', 2], ['A5', 9]];
  const low = [['C4'], ['C4'], ['C4'], ['E4', 3], ['G4', 2], ['C5', 2], ['C5', 2], ['B4', 2], ['E5', 9]];
  brass(k, t, mel(top, b), { g: 0.2, r: 0.25 });
  brass(k, t, mel(mid, b), { g: 0.13, pan: -0.35, r: 0.25 });
  brass(k, t, mel(low, b), { g: 0.11, pan: 0.35, r: 0.25 });
  bass(k, t, mel([['C3', 3], ['C3', 3], ['E3', 2], ['C3', 2], ['F3', 2], ['G3', 2], ['C3', 9]], b), { r: 0.25 });
  const hitAt = 14 * b;
  kick(k, t + hitAt, 1);
  crash(k, t + hitAt, { g: 0.9, d: 1.4 });
  bells(k, t + hitAt, run(['C6', 'D6', 'E6', 'G6', 'A6', 'C7', 'D7', 'E7', 'G7'], 0.06, 0.55), { g: 0.16, rev: 0.4 });
  sparkle(k, t, 1.1, { at: hitAt + 0.3, n: 10, g: 0.1 });
  coins(k, t, 0.9, { at: hitAt + 0.05, rate: 14, g: 0.07 });
}
// MYTHIC, the 1 in 2,000: nine seconds of everything. An impact and a run up, a heroic fanfare, a key change
// (of course), a slide whistle, sirens, fireworks, a coin shower all the way, a huge last chord with a drum
// roll, bells raining down, a final ding and a boing.
function revealM(k, t) {
  const rnd = k.g.rnd;
  const b = 0.13;
  // 0.0: impact, and everything rushes up
  kick(k, t, 0.65);
  crash(k, t, { g: 1, d: 1.2 });
  brass(k, t, mel([['C5', 2.5]], b), { g: 0.14, bright: 4200 });
  brass(k, t, mel([['G4', 2.5]], b), { g: 0.1, pan: -0.4 });
  brass(k, t, mel([['E4', 2.5]], b), { g: 0.1, pan: 0.4 });
  bass(k, t, [{ at: 0, f: hz('C3'), d: 0.4 }]);
  const scale = [72, 74, 76, 77, 79, 81, 83, 84, 86, 88, 89, 91, 93, 95, 96, 100, 103, 108];
  bells(k, t, scale.map((m, i) => ({ at: 0.1 + i * 0.044, f: hz(m), d: 0.12 })), { ratio: 2, idx: 1.6, g: 0.17 });
  whistle(k, t + 0.1, 380, 1900, 0.78, { g: 0.11 });
  k.noise(t, { f: 300, f2: 8000, glide: 0.9, q: 1, a: 0.82, d: 0.08, g: 0.2, rev: 0.25 });
  // 0.95: the theme, in C. Then again from the third phrase, a tone higher.
  const A = 0.95;
  const P1 = [['G4'], ['C5'], ['E5'], ['G5', 2], ['E5'], ['G5', 2]];
  const P2 = [['A5'], ['A5'], ['A5'], ['G5', 2], ['F5'], ['E5'], ['D5']];
  const P3 = [['G4'], ['C5'], ['E5'], ['G5', 2], ['E5'], ['C6', 2]];
  const P4 = [['B5'], ['C6'], ['D6', 2], ['C6', 4]];
  const H1 = [['E4'], ['G4'], ['C5'], ['E5', 2], ['C5'], ['E5', 2]];
  const H2 = [['F5'], ['F5'], ['F5'], ['E5', 2], ['D5'], ['C5'], ['B4']];
  const H3 = [['E4'], ['G4'], ['C5'], ['E5', 2], ['C5'], ['G5', 2]];
  const H4 = [['G5'], ['G5'], ['B5', 2], ['G5', 4]];
  const L1 = [['C4'], ['E4'], ['G4'], ['C5', 2], ['G4'], ['C5', 2]];
  const L2 = [['C5'], ['C5'], ['C5'], ['C5', 2], ['A4'], ['G4'], ['G4']];
  const L3 = [['C4'], ['E4'], ['G4'], ['C5', 2], ['G4'], ['E5', 2]];
  const L4 = [['D5'], ['E5'], ['G5', 2], ['E5', 4]];
  const B1 = [['C3', 3], ['C3', 2], ['G2', 1], ['C3', 2]];
  const B2 = [['F3', 3], ['F3', 2], ['G3', 1], ['G2', 2]];
  const B3 = [['E3', 3], ['E3', 2], ['A2', 1], ['A2', 2]];
  const B4 = [['G2', 2], ['G2', 2], ['C3', 4]];
  const KEY = A + 32 * b; // where the key change lands
  const END = KEY + 14 * b; // where the last chord lands (after a two-step drum roll)
  const lines = [[P1, P2, P3, P4, 0.2, 0, 4000], [H1, H2, H3, H4, 0.13, -0.4, 3400], [L1, L2, L3, L4, 0.11, 0.4, 3400]];
  for (const [a1, a2, a3, a4, g, pan, bright] of lines) {
    const steps = [...mel([...a1, ...a2, ...a3, ...a4], b, { at: A }), ...mel([...a3, ...a4.slice(0, -1)], b, { at: KEY, shift: 2 })];
    brass(k, t, steps, { g, pan, bright });
  }
  bass(k, t, [...mel([...B1, ...B2, ...B3, ...B4], b, { at: A }), ...mel([...B3, ...B4.slice(0, -1)], b, { at: KEY, shift: 2 })]);
  // bells double the tune an octave up
  bells(k, t, [...mel([...P1, ...P2, ...P3, ...P4], b, { at: A, shift: 12 }), ...mel([...P3, ...P4.slice(0, -1)], b, { at: KEY, shift: 14 })], { ratio: 3.5, idx: 1.2, g: 0.085, rev: 0.35 });
  // a march under it: kick on one and five, snare on three and seven, a roll into every fourth phrase
  for (let u = 0; u < 44; u += 4) if (u !== 32) (u % 8 ? snare : kick)(k, t + A + u * b, 0.75);
  for (const at of [A + 22 * b, KEY - 2 * b, END - 2 * b]) k.noise(t + at, { f: 2200, q: 0.7, a: 0.01, hold: 2 * b - 0.04, d: 0.03, g: 0.2, am: 1, amRate: 27, rev: 0.1 });
  // the key change: sirens, a whistle up, a cymbal, a choir of saws holding the new chord
  kick(k, t + KEY, 0.55);
  crash(k, t + KEY, { g: 0.7, d: 1.2 });
  whistle(k, t + KEY - 0.45, 600, 2300, 0.45, { g: 0.1 });
  siren(k, t + KEY, 2.0, { g: 0.065, lo: 740, hi: 1110, per: 0.36, pan: -0.6 });
  siren(k, t + KEY + 0.18, 1.8, { g: 0.05, lo: 932, hi: 1397, per: 0.36, pan: 0.6 });
  // fireworks: a thump and a crackle, here and there
  for (let at = A + 0.3; at < END + 0.9; at += 0.7 + rnd() * 0.5) {
    const pan = (rnd() - 0.5) * 1.6;
    k.tone(t + at, 190, { f2: 70, glide: 0.1, a: 0.001, d: 0.16, g: 0.14, rev: 0.25, pan });
    k.noise(t + at + 0.02, { type: 'highpass', f: 4500, a: 0.004, d: 0.4, g: 0.12, am: 0.9, amRate: 38 + rnd() * 25, rev: 0.3, pan });
  }
  coins(k, t, END - A + 0.6, { at: A, rate: 15, g: 0.075, slow: 0.1 });
  // the last chord: D major, as wide as it goes, with a drum roll, and bells raining down
  const hold = 1.45;
  kick(k, t + END, 0.6);
  crash(k, t + END, { g: 0.9, d: 2.2 });
  for (const [n, g, pan] of [['D6', 0.14, 0], ['A5', 0.09, -0.4], ['F#5', 0.09, 0.4], ['D5', 0.075, -0.2], ['A4', 0.065, 0.2]]) brass(k, t, [{ at: END, f: hz(n), d: hold }], { g, pan, bright: 4200, r: 0.35 });
  k.tone(t + END, hz('D2'), { type: 'triangle', a: 0.005, hold, d: 0.3, g: 0.18, trem: 0.6, tremRate: 15, rev: 0.1 });
  k.tone(t + END, hz('D3'), { type: 'triangle', a: 0.005, hold, d: 0.3, g: 0.1, rev: 0.1 });
  k.noise(t + END + 0.1, { f: 2000, q: 0.7, a: hold * 0.8, d: 0.12, g: 0.16, am: 1, amRate: 28, rev: 0.15 });
  const rain = [];
  for (let i = 0; i < 22; i++) rain.push({ at: END + 0.05 + i * 0.062, f: hz([98, 102, 105, 110][i % 4] - 12 * Math.floor(i / 8) - (i % 4 === 3 ? 12 : 0)), d: 0.3 });
  bells(k, t, rain, { ratio: 3.5, idx: 1.3, g: 0.13, rev: 0.45 });
  sparkle(k, t, 1.3, { at: END + 0.2, n: 14, g: 0.08, shift: 2 });
  coins(k, t, 1.6, { at: END + 0.1, rate: 20, g: 0.085, shift: 2 });
  // and the button on it: a ding and a boing
  const DING = END + hold + 0.32;
  bell(k, t + DING, 'D7', { d: 0.9, g: 0.22, rev: 0.45 });
  bell(k, t + DING, 'A7', { d: 0.6, g: 0.1, ratio: 2.76, rev: 0.45 });
  tick(k, t + DING, { g: 0.8 });
  k.tone(t + DING + 0.16, 220, { type: 'triangle', path: [[0.07, 440], [0.14, 250], [0.21, 400], [0.28, 270], [0.36, 350]], lp: 1800, a: 0.004, hold: 0.25, d: 0.2, g: 0.15, rev: 0.2 });
}
// "New!" on top of a reveal: two tiny high pings.
function newTag(k, t) {
  bells(k, t, [{ at: 0, f: hz('A6'), d: 0.07 }, { at: 0.065, f: hz('E7'), d: 0.28 }], { ratio: 2, idx: 1.2, g: 0.17, rev: 0.4, pan: 0.25 });
  k.noise(t, { type: 'highpass', f: 9000, a: 0.002, d: 0.1, g: 0.07, rev: 0.2 });
}

// ---------------------------------------------------------------- sets, crates unlocking, the ending

function setDone(k, t) {
  bells(k, t, run(['C5', 'E5', 'G5', 'C6'], 0.06, 0.2), { ratio: 2, idx: 1.5, g: 0.34 });
  tick(k, t, { g: 0.8 });
  const b = 0.09;
  // ta-da: the five, then home
  brass(k, t, mel([['D5', 2], ['G5', 6]], b, { at: 0.3 }), { g: 0.2 });
  brass(k, t, mel([['B4', 2], ['E5', 6]], b, { at: 0.3 }), { g: 0.13, pan: -0.35 });
  brass(k, t, mel([['G4', 2], ['C5', 6]], b, { at: 0.3 }), { g: 0.12, pan: 0.35 });
  bass(k, t, mel([['G2', 2], ['C3', 6]], b, { at: 0.3 }));
  kick(k, t + 0.3, 0.6);
  kick(k, t + 0.3 + 2 * b, 0.7);
  crash(k, t + 0.3 + 2 * b, { g: 0.7, d: 0.8 });
  bells(k, t + 0.3 + 2 * b, run(['C6', 'E6', 'G6', 'C7'], 0.065, 0.4), { g: 0.16 });
  sparkle(k, t, 0.5, { at: 0.7, n: 5, g: 0.09 });
}
function setFull(k, t) {
  bells(k, t, run(['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6'], 0.05, 0.16), { ratio: 2, idx: 1.5, g: 0.34 });
  tick(k, t, { g: 0.8 });
  const b = 0.1;
  const at = 0.47;
  // ta, ta, ta-DAAA: four, five, home, and up
  brass(k, t, mel([['A5', 2], ['B5', 2], ['C6', 3], ['E6', 9]], b, { at }), { g: 0.19, bright: 4000, r: 0.3 });
  brass(k, t, mel([['F5', 2], ['G5', 2], ['G5', 3], ['C6', 9]], b, { at }), { g: 0.13, pan: -0.35, r: 0.3 });
  brass(k, t, mel([['C5', 2], ['D5', 2], ['E5', 3], ['G5', 9]], b, { at }), { g: 0.12, pan: 0.35, r: 0.3 });
  bass(k, t, mel([['F2', 2], ['G2', 2], ['C3', 3], ['C3', 9]], b, { at }), { r: 0.3 });
  kick(k, t + at, 0.8); kick(k, t + at + 2 * b, 0.8); kick(k, t + at + 4 * b, 1);
  snare(k, t + at + 6 * b, 0.6); snare(k, t + at + 6.5 * b, 0.7);
  kick(k, t + at + 7 * b, 1);
  crash(k, t + at + 7 * b, { g: 1, d: 1.5 });
  bells(k, t + at + 7 * b, run(['C6', 'E6', 'G6', 'C7', 'E7', 'G7', 'C8'], 0.06, 0.5), { g: 0.16 });
  sparkle(k, t, 1, { at: at + 1, n: 9, g: 0.09 });
  coins(k, t, 1.2, { at: at + 0.5, rate: 16, g: 0.08 });
}
// A lock opens: two clicks, the bolt, the hinge, and a glimpse of something shiny (it does not resolve: go and buy it).
function unlock(k, t) {
  tick(k, t, { g: 1, f: 3200 });
  k.fm(t, 1250, { ratio: 1.41, idx: 2.5, d: 0.05, g: 0.16, rev: 0.15 });
  tick(k, t + 0.09, { g: 1, f: 2600 });
  k.fm(t + 0.09, 980, { ratio: 1.41, idx: 2.5, d: 0.05, g: 0.16, rev: 0.15 });
  clunk(k, t + 0.2, { g: 0.9, f: 160 });
  k.fm(t + 0.2, 520, { ratio: 1.41, idx: 3, d: 0.18, g: 0.14, rev: 0.25 });
  // the hinge
  k.tone(t + 0.3, 190, { type: 'sawtooth', path: [[0.1, 250], [0.2, 215], [0.34, 320]], lp: 1300, q: 3, a: 0.03, hold: 0.24, d: 0.1, g: 0.09, vib: 0.03, vibRate: 31, rev: 0.2 });
  bells(k, t + 0.58, run(['E5', 'G5', 'B5', 'F#6'], 0.13, 0.6), { ratio: 3.5, idx: 1.5, g: 0.2, rev: 0.5 });
  bells(k, t + 0.58, run(['E6', 'G6', 'B6', 'F#7'], 0.13, 0.4, 0.065), { ratio: 2, idx: 1, g: 0.07, rev: 0.5, pan: 0.4 });
  whoosh(k, t + 0.5, { f1: 800, f2: 7000, dur: 0.6, g: 0.07, rev: 0.3 });
}
// All 78: a little victory tune, four bars and a tag.
function ending(k, t) {
  const u = 0.14;
  const T = [['E5'], ['G5'], ['C6', 2], ['B5'], ['A5'], ['G5', 2],
    ['A5'], ['F5'], ['A5', 2], ['G5'], ['D5'], ['G5', 2],
    ['E5'], ['G5'], ['C6', 2], ['D6'], ['E6'], ['D6'], ['C6'],
    ['A5'], ['C6'], ['B5'], ['D6'], ['C6', 3], [null, 1], ['C6'], ['C6'], ['C6', 7]];
  const M = [['C5'], ['E5'], ['G5', 2], ['G5'], ['F5'], ['E5', 2],
    ['F5'], ['C5'], ['F5', 2], ['D5'], ['B4'], ['D5', 2],
    ['C5'], ['E5'], ['G5', 2], ['B5'], ['C6'], ['B5'], ['A5'],
    ['F5'], ['A5'], ['G5'], ['B5'], ['G5', 3], [null, 1], ['G5'], ['G5'], ['G5', 7]];
  const L = [['G4'], ['C5'], ['E5', 2], ['D5'], ['C5'], ['C5', 2],
    ['C5'], ['A4'], ['C5', 2], ['B4'], ['G4'], ['B4', 2],
    ['G4'], ['C5'], ['E5', 2], ['G5'], ['G5'], ['G5'], ['E5'],
    ['C5'], ['F5'], ['D5'], ['G5'], ['E5', 3], [null, 1], ['E5'], ['E5'], ['E5', 7]];
  const B = [['C3', 2], ['C3', 2], ['E3', 2], ['E3', 2], ['F3', 2], ['F3', 2], ['G3', 2], ['G2', 2],
    ['C3', 2], ['E3', 2], ['G3', 2], ['A3', 2], ['F3', 2], ['G3', 2], ['C3', 3], [null, 1], ['C3'], ['C3'], ['C3', 7]];
  brass(k, t, mel(T, u, { len: 0.92 }), { g: 0.2, bright: 3800, r: 0.4 });
  brass(k, t, mel(M, u, { len: 0.92 }), { g: 0.13, pan: -0.35, r: 0.4 });
  brass(k, t, mel(L, u, { len: 0.92 }), { g: 0.11, pan: 0.35, r: 0.4 });
  bass(k, t, mel(B, u), { r: 0.4 });
  bells(k, t, mel(T, u, { shift: 12 }), { ratio: 3.5, idx: 1.2, g: 0.085, rev: 0.35 });
  for (let i = 0; i < 28; i += 2) (i % 4 ? snare : kick)(k, t + i * u, 0.7);
  k.noise(t + 26 * u, { f: 2200, q: 0.7, a: 0.01, hold: 2 * u - 0.04, d: 0.03, g: 0.2, am: 1, amRate: 26, rev: 0.1 });
  const tag = 32 * u;
  for (const at of [28, 32, 33, 34]) kick(k, t + at * u, 1);
  crash(k, t + 28 * u, { g: 0.7, d: 0.6 });
  crash(k, t + (tag + 2 * u), { g: 1.1, d: 2 });
  bells(k, t + tag + 2 * u, run(['C6', 'E6', 'G6', 'C7', 'E7', 'G7', 'C8'], 0.065, 0.6), { g: 0.16, rev: 0.45 });
  sparkle(k, t, 1.2, { at: tag + 0.5, n: 12, g: 0.09 });
  coins(k, t, 1.7, { at: tag + 0.3, rate: 17, g: 0.085 });
  whistle(k, t + tag - 0.2, 600, 2100, 0.45, { g: 0.08 });
}

// ---------------------------------------------------------------- interface

function uiClick(k, t) {
  k.tone(t, 1900, { f2: 1250, glide: 0.02, a: 0.001, d: 0.035, g: 0.3, rev: 0.03 });
  k.noise(t, { f: 3500, q: 1.5, a: 0.001, d: 0.014, g: 0.3, rev: 0 });
}
function uiBuy(k, t) {
  tick(k, t, { g: 0.9, f: 2000 });
  bells(k, t, [{ at: 0.005, f: hz('E6'), d: 0.07 }, { at: 0.06, f: hz('B6'), d: 0.2 }], { ratio: 2.76, idx: 1.3, g: 0.2, rev: 0.15 });
}
function uiDeny(k, t) {
  k.seq(t, [{ at: 0, f: hz('A3'), d: 0.085 }, { at: 0.11, f: hz('E3'), d: 0.13 }], { type: 'square', shape: 'hold', lp: { f: 500, peak: 1500, a: 0.008 }, g: 0.2, rev: 0.03 });
  k.noise(t, { type: 'lowpass', f: 700, a: 0.001, d: 0.03, g: 0.25, rev: 0 });
}
function uiTab(k, t) {
  k.tone(t, 880, { type: 'triangle', f2: 1100, glide: 0.02, a: 0.001, d: 0.05, g: 0.3, rev: 0.05 });
  k.noise(t, { f: 2200, q: 2, a: 0.001, d: 0.016, g: 0.3, rev: 0 });
}
function uiOpen(k, t) {
  bells(k, t, [{ at: 0, f: hz('C5'), d: 0.055 }, { at: 0.055, f: hz('G5'), d: 0.16 }], { ratio: 2, idx: 1.2, g: 0.22, rev: 0.15 });
  k.noise(t, { f: 1200, f2: 4500, glide: 0.12, q: 1, a: 0.005, d: 0.13, g: 0.12, rev: 0.1 });
}
function uiClose(k, t) {
  bells(k, t, [{ at: 0, f: hz('G5'), d: 0.055 }, { at: 0.055, f: hz('C5'), d: 0.14 }], { ratio: 2, idx: 1.2, g: 0.2, rev: 0.1 });
  k.noise(t, { f: 4500, f2: 1200, glide: 0.11, q: 1, a: 0.005, d: 0.12, g: 0.1, rev: 0.1 });
}
// The lever comes down: three ratchet clicks, a spring, and it knocks home.
function uiLever(k, t) {
  for (let i = 0; i < 3; i++) tick(k, t + i * 0.028, { g: 0.7 + i * 0.1, f: 2600 - i * 350 });
  k.tone(t, 420, { type: 'triangle', f2: 130, glide: 0.11, a: 0.002, d: 0.13, g: 0.26, rev: 0.05 });
  clunk(k, t + 0.1, { g: 0.9 });
  k.tone(t + 0.1, 300, { type: 'triangle', path: [[0.04, 370], [0.08, 290], [0.12, 340], [0.17, 300]], a: 0.002, hold: 0.06, d: 0.14, g: 0.09, rev: 0.1 }); // the spring
}
// The bet changes: a chip clicks onto (or off) the stack. o.dir: +1 up, -1 down, 0 unknown.
function uiBet(k, t, o = {}) {
  const dir = o.dir || 0;
  const a = dir < 0 ? 'A5' : 'E5';
  const z = dir < 0 ? 'E5' : dir > 0 ? 'A5' : 'G5';
  k.noise(t, { f: 3800, q: 3, a: 0.001, d: 0.02, g: 0.4, rev: 0.03 });
  bells(k, t, [{ at: 0, f: hz(a), d: 0.045 }, { at: 0.045, f: hz(z), d: 0.12 }], { ratio: 2.76, idx: 1.6, g: 0.2, rev: 0.1 });
}

// ---------------------------------------------------------------- the table
// len: seconds until the sound is over (a number or a function of the options): the check holds every sound
//      to it. level: the mastering gain. gap: the least seconds between two plays (more often = dropped).
// pri: 0 small (first to be dropped when many voices are booked), 1 normal, 2 a celebration (plays on the
//      loud bus and holds the others down). duck: [music level, small sounds level] while it plays.
// rank: of two celebrations at once the higher rank stays in front (3 the mythic and the ending, 2 the big ones).
const S = (fn, len, level, gap, pri = 1, duck = null, rank = 1) => ({ fn, len, level, gap, pri, duck, rank });
export const SOUNDS = {
  spin: S(spin, (o) => (o.mode === 'fast' ? 0.12 : (o.dur ?? 1.1) + 0.45), 0.95, 0.1, 0),
  win: S(win, (o) => (o.fast ? 0.5 : 1.1), 1.3, 0.11, 0),
  bigMini: S(bigMini, 0.9, 1.0, 0.7, 1),
  big: S(big, 2.1, 0.86, 2.5, 2, [0.6, 0.75]),
  mega: S(mega, 3.4, 0.63, 5, 2, [0.45, 0.6]),
  insane: S(insane, 5.2, 0.63, 7, 2, [0.35, 0.5], 2),
  jackpot: S(jackpot, 4.8, 0.63, 12, 2, [0.35, 0.5], 2),
  jackpotMini: S(jackpotMini, 1.7, 0.95, 1.5, 2, [0.6, 0.7]),
  lucky: S(lucky, 0.9, 1.0, 1, 0),
  refund: S(refund, 0.5, 1.0, 0.4, 0),
  fire1: S(fire1, 0.6, 1.0, 0.3, 0),
  fire2: S(fire2, 1.1, 1.0, 0.3, 1),
  melt: S(melt, (o) => (o.fast ? 1.3 : 2.1), 0.68, 1.5, 2, [1, 0.7]),
  more: S(more, 0.9, 0.95, 0.6, 1),
  meltEnd: S(meltEnd, (o) => (o.fast ? 1.4 : 1.9), 1.05, 1.5, 1),
  upgrade: S(upgrade, 1.1, 1.1, 0.09, 1),
  stage: S(stage, 3.6, 0.64, 1, 2, [0.4, 0.6], 2),
  crate: S(crate, 0.9, 1.0, 0.07, 1),
  crate10: S(crate10, 0.9, 1.0, 0.07, 1),
  crate100: S(crate100, 1.3, 0.95, 0.07, 1),
  revealC: S(revealC, 0.3, 1.2, 0.045, 0),
  revealU: S(revealU, 0.6, 1.15, 0.045, 0),
  revealR: S(revealR, 1.1, 1.2, 0.1, 1),
  revealE: S(revealE, 2.1, 0.95, 0.35, 1, [0.6, 1]),
  revealL: S(revealL, 3.2, 0.63, 1.2, 2, [0.4, 0.6], 2),
  revealM: S(revealM, 10.3, 0.7, 4, 2, [0.25, 0.45], 3),
  newTag: S(newTag, 0.8, 1.15, 0.1, 1),
  set: S(setDone, 1.9, 0.59, 0.5, 2, [0.5, 0.7]),
  setFull: S(setFull, 3.2, 0.63, 0.5, 2, [0.4, 0.6], 2),
  unlock: S(unlock, 2.2, 0.95, 0.5, 1, [0.6, 1]),
  ending: S(ending, 7.2, 0.64, 3, 2, [0.25, 0.45], 3),
  uiClick: S(uiClick, 0.15, 1.0, 0.03, 1),
  uiBuy: S(uiBuy, 0.5, 1.3, 0.05, 1),
  uiDeny: S(uiDeny, 0.4, 1.25, 0.08, 1),
  uiTab: S(uiTab, 0.2, 1.3, 0.03, 1),
  uiOpen: S(uiOpen, 0.5, 1.5, 0.05, 1),
  uiClose: S(uiClose, 0.45, 1.6, 0.05, 1),
  uiLever: S(uiLever, 0.6, 0.9, 0.1, 1),
  uiBet: S(uiBet, 0.4, 1.4, 0.03, 1),
};
export const lenOf = (name, o = {}) => { const l = SOUNDS[name].len; return typeof l === 'function' ? l(o) : l; };
