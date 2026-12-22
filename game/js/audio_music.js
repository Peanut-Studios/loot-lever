// Loot Lever: the background groove. A light arcade funk in C at 112 BPM, written as rules instead of a fixed
// tape: 32 bars of changes (A A B A), a bass that picks a new pattern every bar, electric piano stabs, bongos,
// a chip-tune lead that noodles over the chord and a quiet arpeggio in the B part, so an hour of it never
// repeats exactly and it stays out of the machine's way.
// In a FEVER the same tune speeds up (x1.12) and gains a driving layer (four on the floor, offbeat hats, a
// pumping octave bass and organ stabs) from the very next sixteenth, and drops both again when it is over.
// scheduleMusic() books the sixteenths that start before `until`; the caller calls it from a timer, a little ahead.
import { mtof, seeded } from './audio_engine.js';

export const BPM = 112;
export const FEVER_TEMPO = 1.12; // how much faster the groove runs in a FEVER
const STEP = 60 / BPM / 4; // one sixteenth
const SWING = 0.16; // odd sixteenths come this share of a step late

// name: [bass root (MIDI), electric piano voicing, tones the lead and the win chimes may use]
const CH = {
  Cmaj9: [36, [52, 55, 59, 62], [72, 74, 76, 79, 81, 83]],
  Am9: [33, [55, 59, 60, 64], [72, 74, 76, 79, 81, 83]],
  Dm9: [38, [53, 57, 60, 64], [72, 74, 77, 79, 81, 84]],
  G13: [31, [53, 57, 59, 64], [71, 74, 76, 77, 79, 81]],
  Em7: [40, [55, 59, 62, 64], [71, 74, 76, 79, 81, 83]],
  A7: [33, [55, 61, 65], [73, 76, 77, 79, 81, 85]],
  Fmaj9: [41, [57, 60, 64, 67], [72, 74, 76, 77, 79, 81]],
  Fm6: [41, [56, 60, 62, 65], [72, 74, 77, 79, 80, 84]],
  C69: [36, [52, 57, 62, 67], [72, 74, 76, 79, 81, 84]],
  Gm7: [43, [53, 58, 62], [72, 74, 77, 79, 82, 84]],
  C9: [36, [52, 58, 62], [72, 74, 76, 79, 82, 84]],
};
const A = ['Cmaj9', 'Am9', 'Dm9', 'G13', 'Em7', 'A7', 'Dm9', 'G13'];
const B = ['Fmaj9', 'Fm6', 'Em7', 'A7', 'Dm9', 'G13', 'C69', ['Gm7', 'C9']];
const A2 = ['Cmaj9', 'Am9', 'Dm9', 'G13', 'Em7', 'A7', ['Dm9', 'G13'], 'C69'];
export const FORM = [...A, ...A, ...B, ...A2]; // 32 bars, about 69 seconds

// Bass patterns for one bar: [step, what, length in steps]. what: 0 root, 7 fifth, 12 octave, 'ap' a
// half-step approach to the next bar's root.
const BASS = [
  [[0, 0, 3], [3, 0, 1], [6, 7, 2], [10, 12, 1], [11, 0, 2], [14, 'ap', 2]],
  [[0, 0, 2], [3, 12, 1], [4, 0, 2], [8, 7, 2], [11, 12, 1], [14, 'ap', 2]],
  [[0, 0, 4], [6, 0, 1], [7, 7, 2], [10, 0, 2], [13, 12, 1], [14, 'ap', 2]],
  [[0, 0, 2], [2, 0, 1], [6, 12, 2], [8, 0, 2], [11, 7, 2], [15, 'ap', 1]],
];
// Where the electric piano plays its stabs: [step, length in steps].
const COMP = [
  [[0, 5], [7, 2], [11, 3]],
  [[0, 3], [6, 2], [10, 4]],
  [[3, 3], [7, 2], [12, 3]],
  [[0, 6], [10, 2], [14, 2]],
];

export function newMusic(startAt, seed = 20261221) {
  return { next: startAt, step: 0, bar: 0, loops: 0, rnd: seeded(seed), bass: BASS[0], comp: COMP[0], mel: 8, phrase: true, tones: CH.Cmaj9[2], hot: false, steps: 0 };
}

const chordAt = (bar, step) => {
  const c = FORM[bar % FORM.length];
  return CH[Array.isArray(c) ? c[step < 8 ? 0 : 1] : c];
};

function note(k, s, t, step, hot, sixteenth) {
  const r = s.rnd;
  const chord = chordAt(s.bar, step);
  const [root, voicing, tones] = chord;
  s.tones = tones;
  // every third loop the rhythm section sits out the first half of the B part
  const thin = !hot && s.loops % 3 === 2 && s.bar >= 16 && s.bar < 20;
  if (step === 0) {
    s.bass = BASS[Math.floor(r() * BASS.length)];
    s.comp = COMP[Math.floor(r() * COMP.length)];
    if (s.bar % 2 === 0) s.phrase = r() < 0.7; // the lead plays in two-bar phrases, and rests in some
  }
  const len = (n) => n * sixteenth;

  // ----- drums
  if (hot) {
    if (step % 4 === 0) { // four on the floor
      k.tone(t, 160, { f2: 55, glide: 0.07, a: 0.001, d: 0.17, g: 0.26, rev: 0 });
      k.tone(t, 320, { type: 'triangle', f2: 160, glide: 0.03, a: 0.001, d: 0.05, g: 0.13, rev: 0 });
      k.noise(t, { type: 'lowpass', f: 1800, a: 0.001, d: 0.03, g: 0.24, rev: 0 });
    }
    if (step % 4 === 2) k.noise(t, { type: 'highpass', f: 7000, a: 0.002, d: 0.13, g: 0.17, rev: 0.05, pan: 0.2 }); // open hat off the beat
    k.noise(t, { f: 6000, q: 1.2, a: 0.002, d: 0.035, g: step % 2 ? 0.08 : 0.12, rev: 0, pan: -0.3 }); // shaker
    if (step === 4 || step === 12) { // clap
      k.noise(t, { f: 1500, q: 1, a: 0.001, d: 0.1, g: 0.42, rev: 0.15 });
      k.noise(t + 0.012, { f: 1700, q: 1.2, a: 0.001, d: 0.07, g: 0.28, rev: 0.15 });
    }
  } else if (!thin) {
    if (step === 0 || step === 10 || (step === 7 && r() < 0.3)) {
      k.tone(t, 150, { f2: 55, glide: 0.07, a: 0.001, d: 0.15, g: 0.22, rev: 0 });
      k.tone(t, 300, { type: 'triangle', f2: 150, glide: 0.03, a: 0.001, d: 0.05, g: 0.1, rev: 0 });
      k.noise(t, { type: 'lowpass', f: 1500, a: 0.001, d: 0.03, g: 0.18, rev: 0 });
    }
    if (step === 4 || step === 12) { // a finger snap on two and four
      k.noise(t, { f: 2300, q: 2.5, a: 0.001, d: 0.05, g: 0.28, rev: 0.2, pan: 0.15 });
      k.tone(t, 1100, { type: 'triangle', a: 0.001, d: 0.03, g: 0.06, rev: 0.1, pan: 0.15 });
    }
  }
  if (!hot) {
    if (step % 2 === 0) k.noise(t, { type: 'highpass', f: 8500, a: 0.001, d: step % 4 === 2 ? 0.05 : 0.03, g: step % 4 === 2 ? 0.075 : 0.05, rev: 0, pan: -0.25 });
    else if (r() < 0.25) k.noise(t, { type: 'highpass', f: 9000, a: 0.001, d: 0.02, g: 0.03, rev: 0, pan: -0.25 });
    // bongos, here and there
    if (!thin && (step === 3 || step === 6 || step === 9 || step === 15) && r() < 0.45) {
      const hi = r() < 0.5;
      k.tone(t, hi ? 330 : 247, { f2: hi ? 290 : 215, glide: 0.05, a: 0.001, d: 0.09, g: 0.13, rev: 0.15, pan: 0.45 });
    }
  }

  // ----- bass
  if (hot) {
    if (step % 2 === 0) {
      const m = root + 12 + (step % 4 === 2 ? 12 : 0);
      k.tone(t, mtof(m), { type: 'sawtooth', lp: 1400, lp2: 500, lpGlide: 0.1, q: 2, a: 0.004, hold: len(1.1), d: 0.05, g: 0.2, rev: 0 });
    }
  } else if (!thin) {
    for (const [at, what, n] of s.bass) {
      if (at !== step) continue;
      let m = root + 12;
      if (what === 'ap') m = CH_ROOT(s.bar + 1) + 12 + (r() < 0.5 ? 1 : -1);
      else m += what;
      if (m > 55) m -= 12;
      k.tone(t, mtof(m), { type: 'sawtooth', lp: 1100, lp2: 420, lpGlide: 0.16, q: 1.5, a: 0.005, hold: len(n) * 0.75, d: 0.07, g: 0.17, rev: 0 });
    }
  }

  // ----- electric piano (and an organ on top when it is hot)
  for (const [at, n] of s.comp) {
    if (at !== step) continue;
    voicing.forEach((m, i) => {
      k.fm(t + i * 0.006, mtof(m), { ratio: 1, idx: 1.1, idxEnd: 0.2, a: 0.004, hold: len(n) * 0.5, d: len(n) * 0.5 + 0.12, g: 0.075, rev: 0.25, pan: -0.3 + i * 0.2 });
    });
    k.fm(t, mtof(voicing[voicing.length - 1] + 12), { ratio: 14, idx: 0.5, idxEnd: 0.02, a: 0.002, d: 0.12, g: 0.028, rev: 0.25 }); // the tine
  }
  if (hot && (step === 3 || step === 6 || step === 11 || step === 14)) {
    for (const m of voicing.slice(-3)) k.tone(t, mtof(m + 12), { type: 'square', lp: 2200, a: 0.004, hold: 0.05, d: 0.07, g: 0.075, rev: 0.2, pan: 0.3 });
  }

  // ----- the arcade's own voice: a quiet square arpeggio up the chord through the B part (and all through a FEVER)
  if ((hot || (s.bar >= 16 && s.bar < 24 && !thin)) && step % 2 === 0) {
    const m = voicing[(step / 2) % voicing.length] + 12 + (step % 8 >= 4 ? 12 : 0);
    k.tone(t, mtof(m), { type: 'square', lp: 2600, a: 0.003, d: 0.07, g: hot ? 0.04 : 0.028, rev: 0.2, pan: step % 4 ? 0.45 : -0.45 });
  }

  // ----- the lead, a chip-tune pluck with a little bell on it: a random walk over the chord's tones, mostly on the eighths
  if (s.phrase && !(s.bar % 2 === 1 && step > 9)) {
    const p = step % 4 === 0 ? 0.42 : step % 2 === 0 ? 0.3 : 0.07;
    if (r() < p) {
      let jump = Math.round((r() * 2 - 1) * 2.3);
      if (s.mel + jump < 0 || s.mel + jump > 11) jump = -jump;
      s.mel = Math.max(0, Math.min(11, s.mel + jump));
      const m = tones[s.mel % 6] + 12 * Math.floor(s.mel / 6);
      const pan = (m - 80) / 24;
      k.tone(t, mtof(m), { type: 'triangle', a: 0.003, d: 0.3, g: 0.13, rev: 0.35, pan });
      k.tone(t, mtof(m), { type: 'square', lp: 3200, lp2: 900, lpGlide: 0.12, a: 0.003, d: 0.14, g: 0.035, rev: 0.3, pan });
      k.fm(t, mtof(m + 12), { ratio: 4, idx: 0.8, idxEnd: 0.1, a: 0.003, d: 0.45, g: 0.05, rev: 0.4, pan });
    }
  }
}
const CH_ROOT = (bar) => chordAt(bar, 0)[0];

// Books every sixteenth that starts before `until`. hot: a FEVER is on. Returns how many steps it booked.
// When the clock has run away (the timer slept, the tab was hidden) it rejoins at `now` instead of catching up,
// so there is never a burst of late notes.
export function scheduleMusic(k, s, now, until, hot) {
  if (s.next < now - 0.02) s.next = now + 0.04;
  let n = 0;
  while (s.next < until && n < 16) {
    const sixteenth = hot ? STEP / FEVER_TEMPO : STEP;
    const swing = s.step % 2 ? sixteenth * SWING * (hot ? 0.4 : 1) : 0;
    note(k, s, s.next + swing, s.step, hot, sixteenth);
    s.hot = hot;
    s.next += sixteenth;
    s.steps += 1;
    n += 1;
    if (++s.step === 16) {
      s.step = 0;
      if (++s.bar === FORM.length) { s.bar = 0; s.loops += 1; }
    }
  }
  return n;
}
