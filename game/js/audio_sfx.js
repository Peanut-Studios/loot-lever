// Loot Lever: every sound effect, as a function (kit, time, options) that books its voices on a Kit.
// The same functions play live and render offline (tools/audio_check.mjs measures each one).
// The soundscape: a loud, glossy, slightly silly arcade around a real claw machine. Solenoid clunks, a servo,
// squeaky plush, hollow knocks down the chute, FM bells, coin showers, brass fanfares that grow with the
// rarity of the prize. Everything is in C (major pentatonic for the small stuff), so it sits on the music.
// The motors' hum and whirr are not here: they never stop, and live in audio_motor.js.
import { hz } from './audio_engine.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const num = (v, d) => (Number.isFinite(v) ? v : d); // an option that is missing or broken gets its default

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

// ---------------------------------------------------------------- the machine's own noises

function thunk(k, t, o = {}) {
  const g = o.g ?? 1;
  const f = o.f ?? 200;
  k.tone(t, f, { f2: f * 0.45, glide: 0.07, a: 0.001, d: 0.13, g: 0.28 * g, rev: 0.06, pan: o.pan });
  k.tone(t, f * 2.1, { type: 'triangle', a: 0.001, d: 0.06, g: 0.42 * g, rev: 0.06, pan: o.pan });
  k.noise(t, { f: 520, q: 2.5, a: 0.001, d: 0.07, g: 1.1 * g, rev: 0.06, pan: o.pan });
  k.noise(t, { f: 1900, q: 1.5, a: 0.001, d: 0.03, g: 0.3 * g, rev: 0.06, pan: o.pan });
}
// A soft plush thump: a low body, a knock small speakers can play, and a puff of muffled noise.
function thump(k, t, o = {}) {
  const g = o.g ?? 1;
  const f = o.f ?? 110;
  k.tone(t, f * 1.9, { f2: f * 0.6, glide: 0.06, a: 0.002, d: 0.14, g: 0.5 * g, rev: 0.04, pan: o.pan });
  k.tone(t, f * 3.3, { type: 'triangle', f2: f * 1.7, glide: 0.04, a: 0.002, d: 0.07, g: 0.34 * g, rev: 0.04, pan: o.pan });
  k.noise(t, { type: 'lowpass', f: 1200, f2: 380, glide: 0.08, a: 0.002, d: 0.09, g: 0.55 * g, rev: 0.04, pan: o.pan });
}
// A plush squeaker: a reedy chirp that jumps up and sags back. o: f (the top of the chirp, Hz), d (seconds),
// sag (the share of f it falls back to), wobble (vibrato, as a ratio of f: a squeak under strain).
function squeak(k, t, o = {}) {
  const f = o.f ?? 1300;
  const d = o.d ?? 0.15;
  const g = o.g ?? 1;
  const sag = o.sag ?? 0.72;
  const env = { a: 0.004, hold: d * 0.55, d: d * 0.45, rev: o.rev ?? 0.14, pan: o.pan, vib: o.wobble, vibRate: o.wobbleRate ?? 17 };
  const path = [[d * 0.22, f], [d, f * sag]];
  k.tone(t, f * 0.62, { ...env, path, type: 'triangle', g: 0.26 * g });
  k.tone(t, f * 0.62, { ...env, path, type: 'sawtooth', lp: f * 3.2, q: 1.5, g: 0.09 * g }); // the reed's rasp
  k.tone(t, f * 1.25, { ...env, path: path.map(([at, v]) => [at, v * 2.01]), g: 0.11 * g });
  k.noise(t, { f: f * 2.4, q: 3, a: 0.004, d: d * 0.5, g: 0.08 * g, rev: 0.05, pan: o.pan }); // the air through the reed
}
// A small geared servo: a buzzy note that slides from f1 to f2, chopped by its gear teeth.
function servo(k, t, dur, o = {}) {
  const g = o.g ?? 1;
  const f1 = o.f1 ?? 300;
  const f2 = o.f2 ?? 560;
  const hold = Math.max(0.01, dur - 0.03);
  k.tone(t, f1, { type: 'square', f2, glide: dur, lp: 2600, q: 2, a: 0.003, hold, d: 0.03, g: 0.12 * g, trem: 0.7, tremRate: o.teeth ?? 64, tremType: 'square', rev: 0.05, pan: o.pan });
  k.noise(t, { f: f1 * 5, f2: f2 * 5, glide: dur, q: 4, a: 0.003, hold, d: 0.03, g: 0.16 * g, rev: 0.05, pan: o.pan });
}
// The prize bumps down the chute (front left): hollow plastic knocks, each lower and softer.
function chute(k, t, n = 2, g = 1) {
  for (let i = 0; i < n; i++) {
    const at = i * 0.06 * (1 + i * 0.15);
    const f = 250 - i * 45;
    const lv = g * (1 - i * 0.22);
    k.tone(t + at, f, { f2: f * 0.55, glide: 0.05, a: 0.001, d: 0.075, g: 0.3 * lv, rev: 0.12, pan: -0.25 });
    k.tone(t + at, f * 2.4, { type: 'triangle', a: 0.001, d: 0.035, g: 0.2 * lv, rev: 0.12, pan: -0.25 });
    k.noise(t + at, { f: 900 - i * 120, q: 2, a: 0.001, d: 0.04, g: 0.4 * lv, rev: 0.1, pan: -0.25 });
  }
}
function pop(k, t, f, g = 1, pan = 0) {
  k.tone(t, f, { f2: f * 2, glide: 0.035, a: 0.001, d: 0.075, g: 0.42 * g, rev: 0.08, pan });
  k.noise(t, { f: f * 4, q: 1.5, a: 0.001, d: 0.018, g: 0.3 * g, rev: 0.05, pan });
}

// ---------------------------------------------------------------- the claw

// The brake lets go: a solenoid clunk, the latch rings, and the winch spins up (audio_motor.js carries on from there).
function drop(k, t) {
  clunk(k, t, { g: 0.9, f: 140, click: 2600 });
  k.fm(t, 620, { ratio: 1.41, idx: 2.5, d: 0.08, g: 0.22, rev: 0.1 });
  k.tone(t + 0.02, 520, { type: 'sawtooth', f2: 250, glide: 0.2, lp: 1800, q: 2, a: 0.01, hold: 0.1, d: 0.12, g: 0.16, trem: 0.5, tremRate: 46, rev: 0.05 });
}
// The claw thumps onto the pile: plush gives, the prongs rattle, and the servo starts to close them.
// o.dur: how long the claw takes to close (seconds).
function land(k, t, o = {}) {
  const dur = clamp(num(o.dur, 0.35), 0.08, 0.4);
  thump(k, t, { g: 1, f: 118 });
  for (let i = 0; i < 3; i++) {
    const at = 0.03 + i * 0.034;
    k.fm(t + at, 2100 - i * 260, { ratio: 1.41, idx: 2, d: 0.035, g: 0.1 - i * 0.025, rev: 0.1, pan: (i - 1) * 0.3 });
  }
  servo(k, t + 0.03, dur - 0.03, { f1: 260, f2: 420, g: 0.65, teeth: 52 });
}
// The clamp: a last zip of the servo, the prongs bite, and the plush SQUEAKS.
// o.c: 0..1 how well centred (firmer, brighter, and a perfect one rings). o.hold < 1: it will not last: the squeak
// sags and wobbles, and the prongs creak.
function grab(k, t, o = {}) {
  const c = clamp(num(o.c, 0.6), 0, 1);
  const hold = num(o.hold, 1);
  const weak = hold < 1;
  tick(k, t, { g: 0.6, f: 2000 + 800 * c });
  servo(k, t, 0.07, { f1: 420, f2: 620 + 260 * c, g: 0.9 });
  const at = 0.065;
  clunk(k, t + at, { g: 0.45 + 0.45 * c, f: 150 + 60 * c, click: 2200 + 1200 * c });
  if (!weak) {
    squeak(k, t + at, { f: 1150 + 520 * c, d: 0.15, g: 0.85 + 0.3 * c });
    if (c > 0.8) k.fm(t + at + 0.03, hz('E6'), { ratio: 3.5, idx: 1.3, d: 0.3, g: 0.11, rev: 0.3 });
  } else {
    const bad = clamp(1 - hold, 0.2, 0.8);
    squeak(k, t + at, { f: 1000 - 150 * bad, d: 0.3 + 0.15 * bad, g: 0.95, sag: 0.62 - 0.2 * bad, wobble: 0.03 + 0.04 * bad, wobbleRate: 13 });
    k.tone(t + at + 0.05, 190, { type: 'sawtooth', path: [[0.12, 160], [0.3, 118]], lp: 950, q: 4, a: 0.02, hold: 0.22, d: 0.1, g: 0.11, vib: 0.05, vibRate: 23, rev: 0.1 });
  }
}
// It closed on nothing: the prongs clack together, empty, and a small sad blip.
function miss(k, t) {
  for (const [at, f] of [[0, 1500], [0.04, 1130]]) {
    k.fm(t + at, f, { ratio: 1.41, idx: 3, idxEnd: 0.1, d: 0.09, g: 0.26, rev: 0.2, pan: at ? 0.2 : -0.2 });
    tick(k, t + at, { g: 0.8, f: 3000 });
  }
  k.seq(t, [{ at: 0.15, f: hz('E5'), d: 0.1 }, { at: 0.26, f: hz('B4'), d: 0.22 }], { type: 'triangle', shape: 'hold', glide: 0.05, g: 0.24, rev: 0.12 });
  k.tone(t + 0.26, hz('B3'), { type: 'square', lp: 900, a: 0.01, hold: 0.1, d: 0.1, g: 0.06, rev: 0.05 });
}
// The prize slides out: a squeak of protest, a slide whistle all the way down, and a soft thud. Comic.
function slip(k, t) {
  squeak(k, t, { f: 1500, d: 0.09, g: 0.8, sag: 0.5 });
  whistle(k, t + 0.02, 1500, 300, 0.42, { g: 0.22 });
  thump(k, t + 0.47, { g: 0.75, f: 100 });
  k.tone(t + 0.47, 300, { type: 'triangle', path: [[0.05, 420], [0.12, 260]], a: 0.003, hold: 0.06, d: 0.1, g: 0.08, rev: 0.1 }); // a little bounce
}
// The claw springs open over the chute: a click, the spring, and the prize whooshes down.
function release(k, t) {
  tick(k, t, { g: 1, f: 2800 });
  clunk(k, t, { g: 0.5, f: 190 });
  k.tone(t, 500, { type: 'triangle', path: [[0.04, 680], [0.09, 520], [0.14, 600]], a: 0.002, hold: 0.08, d: 0.1, g: 0.1, rev: 0.1 });
  k.noise(t + 0.03, { f: 3400, f2: 480, glide: 0.4, q: 1.2, a: 0.05, hold: 0.1, d: 0.28, g: 0.42, rev: 0.2, pan: -0.25 });
  k.tone(t + 0.05, 900, { type: 'triangle', f2: 260, glide: 0.36, a: 0.03, hold: 0.2, d: 0.14, g: 0.07, rev: 0.2, pan: -0.25 });
}
// A prize lands hard. o.speed: about 3.5 (a soft bump) to 14 (it fell from the hatch); o.pan.
function thud(k, t, o = {}) {
  const x = clamp((num(o.speed, 6) - 3.5) / 10.5, 0, 1);
  thump(k, t, { g: 0.5 + 0.5 * x, f: 140 - 45 * x, pan: o.pan });
  if (x > 0.55) squeak(k, t + 0.012, { f: 1500 - 300 * x, d: 0.07, g: 0.4 * x, pan: o.pan }); // squeezed a squeak out of it
}
// The motors' edges (the hum itself is audio_motor.js): the relay clicks in, the brake clunks, and the claw
// knocks home against the carriage when the cable is all the way in.
function motorStart(k, t) {
  tick(k, t, { g: 0.6, f: 1700 });
  k.tone(t, 150, { f2: 100, glide: 0.04, a: 0.001, d: 0.06, g: 0.2, rev: 0.03 });
}
function motorStop(k, t) {
  k.tone(t, 170, { f2: 80, glide: 0.05, a: 0.001, d: 0.08, g: 0.24, rev: 0.04 });
  k.tone(t, 420, { type: 'triangle', f2: 240, glide: 0.03, a: 0.001, d: 0.04, g: 0.14, rev: 0.04 });
  k.noise(t, { f: 1300, q: 1.5, a: 0.001, d: 0.03, g: 0.3, rev: 0.03 });
}
function winchTop(k, t) {
  clunk(k, t, { g: 0.5, f: 200, click: 3000 });
  k.fm(t, 900, { ratio: 1.41, idx: 2, d: 0.05, g: 0.08, rev: 0.1 });
}

// ---------------------------------------------------------------- a prize is won

// Every jingle opens with the prize knocking down the chute. o.card: it is played for a reveal card instead
// (audio.reveal): no chute, a card flips up. o.n: the win counter. o.tones: the MIDI notes of the chord the
// music is on, so the small wins play along with it.
const WIN_TUNE = [0, 2, 1, 3, 2, 4, 3, 1]; // commons and uncommons in a row walk this little figure over the chord
const tonesOf = (o) => (o.tones && o.tones.length >= 5 ? o.tones : [72, 76, 79, 81, 84]);
function flip(k, t) {
  k.noise(t, { f: 900, f2: 5000, glide: 0.11, q: 1, a: 0.003, d: 0.13, g: 0.24, rev: 0.15 });
  tick(k, t, { g: 0.5, f: 2600 });
}
const opener = (k, t, o, knocks, g) => (o.card ? flip(k, t) : chute(k, t, knocks, g));

// COMMON: a tiny blip.
function wonC(k, t, o = {}) {
  const tones = tonesOf(o);
  const n = Math.abs(Math.round(num(o.n, 0)));
  opener(k, t, o, 1, 0.8);
  k.fm(t, hz(tones[WIN_TUNE[n % WIN_TUNE.length] % tones.length]), { ratio: 2, idx: 1.4, d: 0.22, g: 0.25, rev: 0.16 });
  k.fm(t + 0.015, hz(COIN_NOTES[n % COIN_NOTES.length]), { ratio: 2.76, idx: 1.2, d: 0.07, g: 0.08, rev: 0.1 });
}
// UNCOMMON: a two-note chime.
function wonU(k, t, o = {}) {
  const tones = tonesOf(o);
  const i = WIN_TUNE[Math.abs(Math.round(num(o.n, 0))) % WIN_TUNE.length];
  const a = tones[i % tones.length];
  const b = tones[(i + 2) % tones.length] + (i + 2 >= tones.length ? 12 : 0);
  opener(k, t, o, 2, 0.8);
  bells(k, t, [{ at: 0, f: hz(a), d: 0.1 }, { at: 0.085, f: hz(b), d: 0.34 }], { ratio: 2, idx: 1.5, g: 0.27, rev: 0.22 });
  bells(k, t, [{ at: 0, f: hz(a + 12), d: 0.08, g: 0.6 }, { at: 0.085, f: hz(b + 12), d: 0.25 }], { ratio: 3.5, idx: 1, g: 0.08, rev: 0.3 });
  coins(k, t, 0.18, { at: 0.05, rate: 12, g: 0.06 });
}
// RARE: an arpeggio up the chord, with a shimmer.
function wonR(k, t, o = {}) {
  opener(k, t, o, 2, 0.8);
  pop(k, t, hz('C5'), 0.7);
  bells(k, t, run(['G5', 'C6', 'E6', 'G6', 'C7'], 0.055, 0.32, 0.01), { ratio: 3.5, idx: 1.4, g: 0.22, rev: 0.4 });
  bells(k, t, run(['E6', 'G6', 'C7', 'E7', 'G7'], 0.055, 0.2, 0.038), { ratio: 2, idx: 1, g: 0.08, rev: 0.4, pan: 0.4 });
  k.noise(t + 0.02, { type: 'highpass', f: 8000, a: 0.03, d: 0.38, g: 0.07, rev: 0.3 });
  coins(k, t, 0.4, { at: 0.12, rate: 13, g: 0.07 });
}
// EPIC: a brass "ta-ta-DAA", a dreamy run of bells (the major seventh), sparkle and coins.
function wonE(k, t, o = {}) {
  const b = 0.09;
  opener(k, t, o, 2, 0.7);
  kick(k, t, 0.6);
  brass(k, t, mel([['E5'], ['G5'], ['C6', 5]], b), { g: 0.2, r: 0.14 });
  brass(k, t, mel([['C5'], ['E5'], ['G5', 5]], b), { g: 0.13, pan: -0.35, r: 0.14 });
  brass(k, t, mel([['G4'], ['C5'], ['E5', 5]], b), { g: 0.11, pan: 0.35, r: 0.14 });
  bass(k, t, mel([['C3', 2], ['C3', 5]], b));
  kick(k, t + 2 * b, 0.8);
  crash(k, t + 2 * b, { g: 0.55, d: 0.7 });
  bells(k, t + 2 * b, run(['C6', 'E6', 'G6', 'B6', 'C7', 'E7'], 0.06, 0.4), { g: 0.17, rev: 0.4 });
  sparkle(k, t, 0.6, { at: 0.5, n: 7, g: 0.09 });
  coins(k, t, 0.7, { at: 0.2, rate: 15, g: 0.085 });
}
// LEGENDARY: the proper triumphant fanfare. Three pick-ups, up the chord, and a long golden top.
function wonL(k, t, o = {}) {
  const b = 0.085;
  opener(k, t, o, 2, 0.7);
  kick(k, t, 0.7);
  crash(k, t, { g: 0.5, d: 0.5 });
  bell(k, t, 'C6', { d: 0.35, g: 0.15 });
  brass(k, t, mel([['G4'], ['G4'], ['G4'], ['C5', 2], ['E5', 2], ['G5', 2], ['C6', 8]], b), { g: 0.2, r: 0.25 });
  brass(k, t, mel([['E4'], ['E4'], ['E4'], ['G4', 2], ['C5', 2], ['E5', 2], ['G5', 8]], b), { g: 0.13, pan: -0.35, r: 0.25 });
  brass(k, t, mel([['C4'], ['C4'], ['C4'], ['E4', 2], ['G4', 2], ['C5', 2], ['E5', 8]], b), { g: 0.11, pan: 0.35, r: 0.25 });
  bass(k, t, mel([['C3', 3], ['C3', 2], ['E3', 2], ['G3', 2], ['C3', 8]], b), { r: 0.25 });
  for (const at of [3, 5, 7]) snare(k, t + at * b, 0.45);
  const top = 9 * b;
  kick(k, t + top, 0.8);
  crash(k, t + top, { g: 0.9, d: 1.1 });
  bells(k, t + top, run(['C6', 'D6', 'E6', 'G6', 'A6', 'C7', 'D7', 'E7', 'G7'], 0.055, 0.5), { g: 0.16, rev: 0.4 });
  sparkle(k, t, 0.7, { at: top + 0.25, n: 9, g: 0.1 });
  coins(k, t, 0.85, { at: top + 0.03, rate: 16, g: 0.09 });
}
// MYTHIC, the 1 in 2,000: the biggest sound in the game. An impact and a run up, the fanfare, a key change
// (of course), sirens, fireworks, a coin shower all the way, a huge last chord, a ding and a boing.
function wonM(k, t, o = {}) {
  const rnd = k.g.rnd;
  const b = 0.1;
  // 0.0: impact, and everything rushes up
  opener(k, t, o, 3, 0.7);
  kick(k, t, 0.8);
  crash(k, t, { g: 1, d: 0.9 });
  brass(k, t, mel([['C5', 2.5]], b), { g: 0.15, bright: 4200 });
  brass(k, t, mel([['G4', 2.5]], b), { g: 0.1, pan: -0.4 });
  brass(k, t, mel([['E4', 2.5]], b), { g: 0.1, pan: 0.4 });
  const scale = [72, 74, 76, 77, 79, 81, 83, 84, 86, 88, 89, 91, 93, 95, 96, 100, 103, 108];
  bells(k, t, scale.map((m, i) => ({ at: 0.06 + i * 0.029, f: hz(m), d: 0.1 })), { ratio: 2, idx: 1.6, g: 0.17 });
  whistle(k, t + 0.06, 380, 1900, 0.5, { g: 0.11 });
  k.noise(t, { f: 300, f2: 8000, glide: 0.6, q: 1, a: 0.54, d: 0.06, g: 0.2, rev: 0.25 });
  // 0.6: "ta ta ta DAA", in C; the pick-up again a tone higher, and the last chord lands in D
  const A = 0.6;
  const END = A + 10 * b;
  brass(k, t, mel([['G5'], ['C6'], ['E6'], ['G6', 3], [null, 1], ['A5'], ['D6'], ['F#6'], ['A6', 10]], b, { at: A }), { g: 0.2, bright: 4200, r: 0.35 });
  brass(k, t, mel([['E5'], ['G5'], ['C6'], ['E6', 3], [null, 1], ['F#5'], ['A5'], ['D6'], ['F#6', 10]], b, { at: A }), { g: 0.13, pan: -0.4, bright: 3600, r: 0.35 });
  brass(k, t, mel([['C5'], ['E5'], ['G5'], ['C6', 3], [null, 1], ['D5'], ['F#5'], ['A5'], ['D6', 10]], b, { at: A }), { g: 0.11, pan: 0.4, bright: 3600, r: 0.35 });
  bass(k, t, mel([['C3', 3], ['C3', 3], [null, 1], ['A2', 3], ['D3', 10]], b, { at: A }), { r: 0.35 });
  bells(k, t, mel([['G6'], ['C7'], ['E7'], ['G7', 3], [null, 1], ['A6'], ['D7'], ['F#7'], ['A7', 6]], b, { at: A }), { ratio: 3.5, idx: 1.2, g: 0.085, rev: 0.35 });
  kick(k, t + A, 0.8);
  kick(k, t + A + 3 * b, 0.9);
  crash(k, t + A + 3 * b, { g: 0.6, d: 0.5 });
  k.noise(t + A + 7 * b, { f: 2200, q: 0.7, a: 0.01, hold: 3 * b - 0.04, d: 0.03, g: 0.22, am: 1, amRate: 27, rev: 0.1 }); // the drum roll into the key change
  whistle(k, t + END - 0.32, 600, 2300, 0.32, { g: 0.1 });
  // 1.6: the last chord, as wide as it goes
  const hold = 10 * b;
  kick(k, t + END, 0.8);
  crash(k, t + END, { g: 1, d: 1.7 });
  siren(k, t + END, 1.0, { g: 0.07, lo: 740, hi: 1110, per: 0.34, pan: -0.6 });
  siren(k, t + END + 0.17, 0.85, { g: 0.055, lo: 932, hi: 1397, per: 0.34, pan: 0.6 });
  k.tone(t + END, hz('D2'), { type: 'triangle', a: 0.005, hold, d: 0.3, g: 0.18, trem: 0.6, tremRate: 15, rev: 0.1 });
  k.tone(t + END, hz('D3'), { type: 'triangle', a: 0.005, hold, d: 0.3, g: 0.1, rev: 0.1 });
  k.noise(t + END + 0.1, { f: 2000, q: 0.7, a: hold * 0.8, d: 0.12, g: 0.15, am: 1, amRate: 28, rev: 0.15 });
  const rain = [];
  for (let i = 0; i < 18; i++) rain.push({ at: END + 0.05 + i * 0.058, f: hz([98, 102, 105, 110][i % 4] - 12 * Math.floor(i / 8) - (i % 4 === 3 ? 12 : 0)), d: 0.3 });
  bells(k, t, rain, { ratio: 3.5, idx: 1.3, g: 0.13, rev: 0.45 });
  sparkle(k, t, 1.0, { at: END + 0.2, n: 12, g: 0.08, shift: 2 });
  for (let at = A + 0.25; at < END + 0.9; at += 0.45 + rnd() * 0.3) { // fireworks: a thump and a crackle
    const pan = (rnd() - 0.5) * 1.6;
    k.tone(t + at, 190, { f2: 70, glide: 0.1, a: 0.001, d: 0.16, g: 0.14, rev: 0.25, pan });
    k.noise(t + at + 0.02, { type: 'highpass', f: 4500, a: 0.004, d: 0.4, g: 0.12, am: 0.9, amRate: 38 + rnd() * 25, rev: 0.3, pan });
  }
  coins(k, t, END + hold - 0.3, { at: 0.35, rate: 19, g: 0.1, slow: 0.3 });
  // and the button on it: a ding and a boing
  const DING = END + hold + 0.2;
  bell(k, t + DING, 'D7', { d: 0.7, g: 0.22, rev: 0.45 });
  bell(k, t + DING, 'A7', { d: 0.5, g: 0.1, ratio: 2.76, rev: 0.45 });
  tick(k, t + DING, { g: 0.8 });
  k.tone(t + DING + 0.14, 220, { type: 'triangle', path: [[0.07, 440], [0.14, 250], [0.21, 400], [0.28, 270], [0.36, 350]], lp: 1800, a: 0.004, hold: 0.22, d: 0.16, g: 0.15, rev: 0.2 });
}

// ----- the extras that ride on a win
// LUCKY DROP (it rolled in by itself): a cheeky twinkle and a wink.
function lucky(k, t) {
  bells(k, t, [{ at: 0, f: hz('E6'), d: 0.07 }, { at: 0.06, f: hz('G6'), d: 0.07 }, { at: 0.12, f: hz('E7'), d: 0.32 }], { ratio: 2, idx: 1.4, g: 0.2, rev: 0.3, pan: -0.3 });
  k.tone(t + 0.02, 520, { type: 'triangle', f2: 1500, glide: 0.12, a: 0.004, d: 0.14, g: 0.11, rev: 0.2, pan: -0.3 });
}
// It paid twice: ding-ding, ding-ding.
function twin(k, t) {
  for (const at of [0, 0.11]) {
    const pan = at ? 0.35 : -0.35;
    bells(k, t + at, [{ at: 0, f: hz('G6'), d: 0.05 }, { at: 0.045, f: hz('G6'), d: 0.2 }], { ratio: 3.5, idx: 1.4, g: 0.2, rev: 0.25, pan });
    k.fm(t + at, hz('D7'), { ratio: 2.76, idx: 1.2, d: 0.14, g: 0.09, rev: 0.25, pan });
  }
}
// Every tenth prize: a bonus hit.
function tenth(k, t) {
  kick(k, t, 0.8);
  snare(k, t, 0.6);
  brass(k, t, mel([['G5', 1], ['C6', 3]], 0.07), { g: 0.17, r: 0.07 });
  brass(k, t, mel([['E5', 1], ['G5', 3]], 0.07), { g: 0.12, pan: -0.3, r: 0.07 });
  bells(k, t, run(['C6', 'E6', 'G6', 'C7'], 0.05, 0.3, 0.07), { ratio: 2, idx: 1.5, g: 0.17 });
}
// A prize you own levelled up: a rising blip.
function levelUp(k, t) {
  k.seq(t, run(['C5', 'E5', 'G5', 'C6'], 0.045, 0.06), { type: 'square', lp: { f: 1500, peak: 3200, a: 0.005 }, g: 0.13, rev: 0.12 });
  bell(k, t + 0.135, 'C7', { d: 0.28, g: 0.15 });
}
// "New!" on top of a reveal: two tiny high pings.
function newTag(k, t) {
  bells(k, t, [{ at: 0, f: hz('A6'), d: 0.07 }, { at: 0.065, f: hz('E7'), d: 0.28 }], { ratio: 2, idx: 1.2, g: 0.17, rev: 0.4, pan: 0.25 });
  k.noise(t, { type: 'highpass', f: 9000, a: 0.002, d: 0.1, g: 0.07, rev: 0.2 });
}

// The reveal card flips up while the win's own jingle is still playing: only the card and a shimmer, bigger for
// rarer. o.rank: 0 (common) .. 5 (mythic).
const CARD_NOTES = ['G5', 'C6', 'E6', 'G6', 'B6', 'D7', 'G7'];
function card(k, t, o = {}) {
  const rank = Math.round(clamp(num(o.rank, 0), 0, 5));
  flip(k, t);
  bells(k, t, run(CARD_NOTES.slice(0, 2 + rank), 0.045, 0.3, 0.03), { ratio: 2, idx: 1, g: 0.15, rev: 0.4, pan: 0.2 });
  if (rank >= 3) sparkle(k, t, 0.3 + 0.12 * rank, { at: 0.15, n: 2 + rank * 2, g: 0.09 });
}

// ---------------------------------------------------------------- prizes drop in, crates

// A prize pops out of the hatch. o.from: 'free' (the PRIZE GUY: a soft pop and a puff of air), 'fever' (a pop
// with a ping), 'crate' (a tumbling run: every prize of a crate pops a step further along, left and right, and
// every other one knocks on wood). o.step: how many came just before it.
const TUMBLE = [0, 3, 1, 4, 2, 5, 3, 6, 4, 7]; // two steps up, one back
function spawn(k, t, o = {}) {
  const rnd = k.g.rnd;
  const i = Math.max(0, Math.round(num(o.step, 0)));
  if (o.from === 'crate') {
    const pan = (i % 2 ? 0.5 : -0.1) + (rnd() - 0.5) * 0.2; // the hatch is right of the middle
    pop(k, t, hz(penta(TUMBLE[i % TUMBLE.length] + 2 * (Math.floor(i / TUMBLE.length) % 2), 60)), 0.85, pan);
    if (i % 2) thunk(k, t + 0.012, { g: 0.26, f: 230 + (i % 5) * 26, pan });
    else k.noise(t, { f: 2600 + rnd() * 1500, q: 1.2, a: 0.003, d: 0.05, g: 0.2, rev: 0.08, pan });
  } else if (o.from === 'fever') {
    pop(k, t, hz(penta((i % 5) + 2, 72)), 0.8, 0.2);
    k.fm(t + 0.01, hz(penta((i % 5) + 5, 84)), { ratio: 2, idx: 1.2, d: 0.2, g: 0.1, rev: 0.3, pan: 0.2 });
  } else {
    pop(k, t, hz(i % 2 ? 'G4' : 'E4'), 0.85, 0.2);
    k.noise(t, { f: 1800, f2: 700, glide: 0.12, q: 1, a: 0.004, d: 0.13, g: 0.16, rev: 0.1, pan: 0.2 });
  }
}
// A wooden crate thunks down on the machine and its lid cracks open. o.n: 3 (FORKLIFT) lands three of them and
// splits louder.
function crate(k, t, o = {}) {
  const rnd = k.g.rnd;
  const big = num(o.n, 1) >= 3;
  const lands = big ? [0, 0.1, 0.2] : [0];
  lands.forEach((at, i) => {
    thunk(k, t + at, { g: i ? 0.7 : 0.85, f: 150 + i * 22, pan: [0.1, -0.3, 0.45][i] });
    k.tone(t + at, 95, { f2: 48, glide: 0.09, a: 0.001, d: 0.2, g: 0.3, rev: 0.05 });
  });
  const open = lands[lands.length - 1] + 0.13;
  // the lid: a sharp split, splinters, and the nails squeal
  k.noise(t + open, { f: 1600, q: 0.7, a: 0.001, d: 0.1, g: big ? 1.05 : 0.9, rev: 0.12 });
  k.noise(t + open, { type: 'highpass', f: 4000, a: 0.001, d: 0.04, g: 0.3, rev: 0.1 });
  k.tone(t + open, 420, { type: 'triangle', f2: 180, glide: 0.05, a: 0.001, d: 0.08, g: 0.3, rev: 0.1 });
  for (let i = 0, at = open + 0.03; i < (big ? 9 : 5); i++, at += 0.02 + rnd() * 0.045) {
    k.noise(t + at, { f: 1800 + rnd() * 2600, q: 3, a: 0.001, d: 0.018 + rnd() * 0.02, g: 0.4 + rnd() * 0.25, rev: 0.08, pan: rnd() - 0.5 });
  }
  k.tone(t + open + 0.02, 240, { type: 'sawtooth', path: [[0.08, 330], [0.2, 280]], lp: 1400, q: 3, a: 0.01, hold: 0.12, d: 0.08, g: 0.1, vib: 0.03, vibRate: 29, rev: 0.15 });
  if (big) whoosh(k, t + open, { f1: 600, f2: 4500, dur: 0.35, g: 0.14 });
}
// The crate was free: a little "free!" ding.
function crateFree(k, t) {
  bells(k, t, [{ at: 0, f: hz('E6'), d: 0.06 }, { at: 0.06, f: hz('B6'), d: 0.07 }, { at: 0.13, f: hz('E7'), d: 0.35 }], { ratio: 2.76, idx: 1.3, g: 0.2, rev: 0.3 });
  k.noise(t, { type: 'highpass', f: 8000, a: 0.002, d: 0.08, g: 0.08, rev: 0.2 });
  coins(k, t, 0.2, { at: 0.12, rate: 13, g: 0.06 });
}

// ---------------------------------------------------------------- the shop, machines

// Ka-ching: the drawer knocks open, the bell rings, coins settle. o.level: the bell climbs a step a level.
function upgrade(k, t, o = {}) {
  const n = penta(Math.round(clamp(num(o.level, 1) - 1, 0, 10)), 76); // E5 .. E7
  clunk(k, t, { g: 0.8, f: 170, click: 2800 });
  k.noise(t, { f: 4200, q: 1.5, a: 0.002, d: 0.06, g: 0.2, am: 1, amRate: 60, rev: 0.05 }); // the ratchet of the drawer
  k.tone(t + 0.02, hz(n) / 2, { type: 'triangle', f2: hz(n), glide: 0.06, a: 0.003, d: 0.08, g: 0.1, rev: 0.1 });
  k.fm(t + 0.075, hz(n), { ratio: 3.5, idx: 1.3, d: 0.55, g: 0.22, rev: 0.3 });
  k.fm(t + 0.075, hz(n + 7), { ratio: 2.76, idx: 1.2, d: 0.45, g: 0.15, rev: 0.3 });
  coins(k, t, 0.3, { at: 0.1, rate: 15, g: 0.08 });
}
// AUTO CLAW wakes up: a robot chirps, and ends on a question.
function robot(k, t) {
  const rnd = k.g.rnd;
  const notes = [84, 91, 79, 96, 88, 93, 86, 98];
  const steps = notes.map((m, i) => ({ at: i * 0.055, f: hz(m) * (1 + (rnd() - 0.5) * 0.03), d: 0.05 }));
  k.seq(t, steps, { type: 'square', shape: 'hold', glide: 0.02, lp: { f: 2000, peak: 5000, a: 0.004 }, g: 0.12, rev: 0.12 });
  servo(k, t, 0.12, { f1: 500, f2: 900, g: 0.5, teeth: 90 });
  k.tone(t + 0.46, hz('C6'), { type: 'square', f2: hz('G6'), glide: 0.12, lp: 4000, a: 0.004, hold: 0.09, d: 0.08, g: 0.11, rev: 0.15 });
}
// A new machine opens: it powers up (the arcade sweep), clanks into shape and lands on a huge chord.
function unlock(k, t) {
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

// A walk to another machine: a whoosh past, and its lights blink hello.
function machine(k, t) {
  tick(k, t, { g: 0.5, f: 1500 });
  k.noise(t, { f: 500, f2: 3600, glide: 0.2, q: 1, a: 0.012, hold: 0.1, d: 0.16, g: 0.3, rev: 0.2 });
  k.tone(t, 180, { type: 'triangle', f2: 520, glide: 0.2, a: 0.01, hold: 0.1, d: 0.12, g: 0.1, rev: 0.15 });
  bells(k, t, [{ at: 0.19, f: hz('G5'), d: 0.07 }, { at: 0.26, f: hz('C6'), d: 0.3 }], { ratio: 2, idx: 1.3, g: 0.17, rev: 0.3 });
}

// ---------------------------------------------------------------- FEVER

// The alarm goes, a siren climbs, the room whooshes up and lands on a hot chord (the music takes it from there).
function feverStart(k, t) {
  const step = 0.085;
  const horn = [];
  for (let i = 0; i < 8; i++) horn.push({ at: i * step, f: hz(i % 2 ? 'E5' : 'A5'), d: step });
  k.seq(t, horn, { type: 'square', shape: 'hold', lp: { f: 900, peak: 2400, a: 0.01, q: 1.5 }, g: 0.24, rev: 0.15 });
  k.seq(t, horn.map((s) => ({ ...s, f: s.f * 0.5 })), { type: 'sawtooth', shape: 'hold', lp: { f: 700, peak: 1800, a: 0.01 }, g: 0.19, rev: 0.1 });
  const hitAt = 8 * step;
  k.tone(t, 420, { type: 'sawtooth', f2: 1680, glide: hitAt, lp: 2400, q: 1.5, a: 0.02, hold: hitAt - 0.08, d: 0.08, g: 0.08, rev: 0.2, pan: 0.4 });
  whoosh(k, t, { f1: 300, f2: 7000, dur: hitAt, a: 0.02, g: 0.2 });
  k.noise(t, { f: 300, f2: 7000, glide: hitAt, q: 0.9, a: hitAt * 0.9, d: 0.06, g: 0.2, rev: 0.2 });
  // the landing: C7#9, the hot chord
  kick(k, t + hitAt, 0.8);
  crash(k, t + hitAt, { g: 0.8, d: 0.9 });
  const b = 0.1;
  brass(k, t, mel([['C5', 5]], b, { at: hitAt }), { g: 0.17, bright: 4200 });
  brass(k, t, mel([['Bb4', 5]], b, { at: hitAt }), { g: 0.12, pan: -0.35, bright: 4200 });
  brass(k, t, mel([['E4', 5]], b, { at: hitAt }), { g: 0.12, pan: 0.35 });
  brass(k, t, mel([['Eb5', 5]], b, { at: hitAt }), { g: 0.09, thin: true });
  bass(k, t, [{ at: hitAt, f: hz('C3'), d: 5 * b }]);
  bells(k, t + hitAt, run(['C5', 'Eb5', 'G5', 'Bb5', 'C6', 'Eb6', 'G6', 'C7'], 0.05, 0.2), { ratio: 2, idx: 1.6, g: 0.16 });
}
// FEVER is over: the motors wind down, steam, and the tally clicks up to the pay chime.
function feverEnd(k, t) {
  k.tone(t, 520, { type: 'sawtooth', f2: 95, glide: 0.75, lp: 2400, lp2: 380, lpGlide: 0.75, q: 2, a: 0.006, hold: 0.5, d: 0.27, g: 0.17, trem: 0.4, tremRate: 21, rev: 0.12 });
  k.tone(t, 330, { type: 'triangle', f2: 82, glide: 0.75, a: 0.005, hold: 0.45, d: 0.3, g: 0.16, rev: 0.1 });
  k.noise(t, { type: 'highpass', f: 7000, f2: 1800, glide: 0.8, a: 0.006, d: 0.8, g: 0.22, rev: 0.15 });
  const steps = [];
  for (let i = 0; i < 8; i++) steps.push({ at: 0.14 + i * 0.055, f: hz(penta(i, 72)), d: 0.05 });
  k.seq(t, steps, { type: 'triangle', g: 0.16, rev: 0.1 });
  const at = 0.14 + 8 * 0.055 + 0.03;
  bell(k, t + at, 'C7', { d: 0.5, g: 0.2 });
  bell(k, t + at, 'E7', { d: 0.4, g: 0.12, ratio: 2.76 });
  bell(k, t + at + 0.09, 'G7', { d: 0.4, g: 0.1, ratio: 2.76, pan: 0.3 });
  coins(k, t, 0.4, { at: at + 0.02, rate: 15, g: 0.085 });
}

// ---------------------------------------------------------------- sets, the ending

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
// All 66: a little victory tune, two bars and a tag. About four seconds.
function ending(k, t) {
  const u = 0.13;
  const T = [['E5'], ['G5'], ['C6', 2], ['B5'], ['A5'], ['G5', 2], ['A5'], ['C6'], ['B5'], ['D6'], ['C6', 3], [null, 1], ['C6'], ['C6'], ['C6', 7]];
  const M = [['C5'], ['E5'], ['G5', 2], ['G5'], ['F5'], ['E5', 2], ['F5'], ['A5'], ['G5'], ['B5'], ['G5', 3], [null, 1], ['G5'], ['G5'], ['G5', 7]];
  const L = [['G4'], ['C5'], ['E5', 2], ['D5'], ['C5'], ['C5', 2], ['C5'], ['F5'], ['D5'], ['G5'], ['E5', 3], [null, 1], ['E5'], ['E5'], ['E5', 7]];
  const B = [['C3', 2], ['C3', 2], ['E3', 2], ['E3', 2], ['F3', 2], ['G3', 2], ['C3', 3], [null, 1], ['C3'], ['C3'], ['C3', 7]];
  brass(k, t, mel(T, u, { len: 0.92 }), { g: 0.2, bright: 3800, r: 0.4 });
  brass(k, t, mel(M, u, { len: 0.92 }), { g: 0.13, pan: -0.35, r: 0.4 });
  brass(k, t, mel(L, u, { len: 0.92 }), { g: 0.11, pan: 0.35, r: 0.4 });
  bass(k, t, mel(B, u), { r: 0.4 });
  bells(k, t, mel(T, u, { shift: 12 }), { ratio: 3.5, idx: 1.2, g: 0.085, rev: 0.35 });
  for (let i = 0; i < 12; i += 2) (i % 4 ? snare : kick)(k, t + i * u, 0.7);
  k.noise(t + 10 * u, { f: 2200, q: 0.7, a: 0.01, hold: 2 * u - 0.04, d: 0.03, g: 0.2, am: 1, amRate: 26, rev: 0.1 });
  const tag = 16 * u;
  for (const at of [12, 16, 17, 18]) kick(k, t + at * u, 1);
  crash(k, t + 12 * u, { g: 0.7, d: 0.6 });
  crash(k, t + tag + 2 * u, { g: 1.1, d: 1.6 });
  bells(k, t + tag + 2 * u, run(['C6', 'E6', 'G6', 'C7', 'E7', 'G7', 'C8'], 0.065, 0.6), { g: 0.16, rev: 0.45 });
  sparkle(k, t, 1.0, { at: tag + 0.5, n: 11, g: 0.09 });
  coins(k, t, 1.4, { at: tag + 0.3, rate: 17, g: 0.085 });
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
// The DROP button: a chunky arcade button goes down (the machine's own clunk follows from the 'drop' event).
function uiDrop(k, t) {
  tick(k, t, { g: 1, f: 1800 });
  k.tone(t, 330, { type: 'square', f2: 165, glide: 0.08, lp: 1600, a: 0.002, d: 0.11, g: 0.2, rev: 0.05 });
  k.tone(t, 180, { f2: 90, glide: 0.06, a: 0.001, d: 0.08, g: 0.3, rev: 0.03 });
}

// ---------------------------------------------------------------- the table
// len: seconds until the sound is over (a number or a function of the options): the check holds every sound
//      to it. level: the mastering gain. gap: the least seconds between two plays (more often = dropped).
// pri: 0 small (first to be dropped when many voices are booked), 1 normal, 2 a celebration (plays on the
//      loud bus and holds the others down). duck: [music level, small sounds level] while it plays.
// rank: of two celebrations at once the higher rank stays in front (3 the mythic and the ending, 2 the big ones).
const S = (fn, len, level, gap, pri = 1, duck = null, rank = 1) => ({ fn, len, level, gap, pri, duck, rank });
export const SOUNDS = {
  // the claw
  drop: S(drop, 0.5, 1.1, 0.15, 1),
  land: S(land, 0.6, 1.0, 0.15, 1),
  grab: S(grab, (o) => ((o.hold ?? 1) < 1 ? 0.9 : 0.6), 0.78, 0.15, 1),
  miss: S(miss, 0.8, 1.0, 0.15, 1),
  slip: S(slip, 1.0, 1.0, 0.3, 1),
  release: S(release, 0.7, 1.15, 0.15, 1),
  thud: S(thud, 0.4, 1.0, 0.18, 0),
  motorStart: S(motorStart, 0.2, 1.0, 0.12, 0),
  motorStop: S(motorStop, 0.25, 1.0, 0.12, 0),
  winchTop: S(winchTop, 0.3, 1.0, 0.12, 0),
  // wins
  wonC: S(wonC, 0.5, 1.2, 0.09, 0),
  wonU: S(wonU, 0.8, 1.2, 0.12, 0),
  wonR: S(wonR, 1.2, 1.2, 0.35, 1),
  wonE: S(wonE, 1.7, 0.8, 1.2, 1, [0.6, 1]),
  wonL: S(wonL, 2.5, 0.67, 2.5, 2, [0.4, 0.6], 2),
  wonM: S(wonM, 4.0, 0.72, 4, 2, [0.25, 0.45], 3),
  lucky: S(lucky, 0.7, 1.0, 0.5, 0),
  twin: S(twin, 0.7, 1.0, 0.4, 0),
  tenth: S(tenth, 0.8, 0.8, 0.5, 1),
  levelUp: S(levelUp, 0.7, 1.0, 0.3, 0),
  newTag: S(newTag, 0.8, 1.15, 0.1, 1),
  card: S(card, 1.2, 1.2, 0.1, 1),
  // prizes drop in, the shop, machines
  spawn: S(spawn, 0.35, 1.2, 0.07, 0),
  crate: S(crate, (o) => ((o.n || 1) >= 3 ? 1.0 : 0.8), 0.9, 0.07, 1),
  crateFree: S(crateFree, 0.8, 1.1, 0.3, 1),
  upgrade: S(upgrade, 1.1, 1.1, 0.09, 1),
  robot: S(robot, 1.0, 1.4, 0.5, 1),
  unlock: S(unlock, 3.6, 0.64, 2, 2, [0.4, 0.6], 2),
  machine: S(machine, 0.9, 1.6, 0.2, 1),
  feverStart: S(feverStart, 2.1, 0.68, 1.5, 2, [1, 0.7]),
  feverEnd: S(feverEnd, 1.9, 1.05, 1.5, 1),
  set: S(setDone, 1.9, 0.59, 2, 2, [0.5, 0.7]),
  setFull: S(setFull, 3.2, 0.63, 2, 2, [0.4, 0.6], 2),
  ending: S(ending, 4.5, 0.64, 3, 2, [0.25, 0.45], 3),
  // interface
  uiClick: S(uiClick, 0.15, 1.0, 0.03, 1),
  uiBuy: S(uiBuy, 0.5, 1.3, 0.05, 1),
  uiDeny: S(uiDeny, 0.4, 1.25, 0.08, 1),
  uiTab: S(uiTab, 0.2, 1.3, 0.03, 1),
  uiOpen: S(uiOpen, 0.5, 1.5, 0.05, 1),
  uiClose: S(uiClose, 0.45, 1.6, 0.05, 1),
  uiDrop: S(uiDrop, 0.3, 1.25, 0.08, 1),
};
export const lenOf = (name, o = {}) => { const l = SOUNDS[name].len; return typeof l === 'function' ? l(o) : l; };
