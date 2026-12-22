// Loot Lever sound engine: the mixing graph and the voices every sound is made of.
// Everything is synthesized with Web Audio: no audio files. No DOM, no globals: it works on any
// BaseAudioContext, so tools/audio_check.mjs renders the same code in an OfflineAudioContext.
//
// Mix (nothing in it delays the signal: no look-ahead compressor, the limiter is a wave shaper):
//   small sounds, motors -> lo bus \
//   celebrations         -> hi bus  +-> mix -> soft clipper (ceiling 0.98) -> out (volume, mute) -> speakers
//   music                -> mu bus /         (every sound also feeds a short bright plate reverb)
// A celebration ducks the music and the small sounds with scheduled gain ramps (no detector, no delay).
// Every voice fades to zero before its source stops, then unplugs itself: no clicks, no leaks.

export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// 'C5', 'F#4', 'Bb3' -> Hz (numbers are MIDI notes).
export function hz(note) {
  if (typeof note === 'number') return mtof(note);
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(note);
  if (!m) throw new Error(`bad note: ${note}`);
  return mtof(SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3]) + 1));
}

// A small seeded generator: the check renders with it so that every measurement repeats.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// The most source nodes (oscillators, noise players) that may exist at once, sounding or booked.
// Small sounds give way first; celebrations and the music only stop at `hard`.
export const LIMITS = { low: 130, normal: 220, hard: 320 };

// The soft clipper: exactly linear up to KNEE, then a smooth bend that never passes CEIL.
export const KNEE = 0.72;
export const CEIL = 0.98;
const CLIP_RANGE = 4; // the curve covers a mix of -4 .. 4
function clipCurve() {
  const n = 8193;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * CLIP_RANGE;
    const a = Math.abs(x);
    c[i] = Math.sign(x) * (a <= KNEE ? a : KNEE + (CEIL - KNEE) * Math.tanh((a - KNEE) / (CEIL - KNEE)));
  }
  return c;
}

function makeNoise(ctx, seconds, rnd) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = rnd() * 2 - 1;
  return buf;
}

// A short bright plate: stereo noise that fades and darkens, with a small pre-delay.
function makeImpulse(ctx, rnd, seconds = 1.5) {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const pre = Math.floor(rate * 0.012);
  const buf = ctx.createBuffer(2, len, rate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const x = (i - pre) / (len - pre);
      const k = 0.75 - 0.6 * x;
      lp += k * ((rnd() * 2 - 1) - lp);
      d[i] = lp * (1 - x) ** 2 * Math.exp(-x * 4.5);
    }
  }
  return buf;
}

// The whole mixing graph for one context (real-time or offline).
export function buildGraph(ctx, rnd = Math.random, { linear = false } = {}) {
  const g = { ctx, rnd, live: 0, peakLive: 0, started: 0, refused: 0 };
  g.noise = makeNoise(ctx, 2, rnd);
  g.out = ctx.createGain();
  g.out.connect(ctx.destination);
  g.mix = ctx.createGain();
  // FM with a 1:1 ratio leaves a little DC behind: a 25 Hz high pass takes it out (a biquad: no delay)
  const dc = ctx.createBiquadFilter();
  dc.type = 'highpass';
  dc.frequency.value = 25;
  dc.Q.value = 0.7;
  g.mix.connect(dc);
  if (linear) dc.connect(g.out); // no limiter: only for measuring what the limiter does
  else {
    const clip = ctx.createWaveShaper();
    clip.curve = clipCurve();
    clip.oversample = 'none'; // oversampling would add a filter delay
    clip.connect(g.out);
    const pre = ctx.createGain();
    pre.gain.value = 1 / CLIP_RANGE;
    dc.connect(pre); pre.connect(clip);
  }
  g.hi = ctx.createGain();
  g.hi.connect(g.mix);
  for (const name of ['lo', 'mu']) { // these two can be ducked: bus -> duck gain -> mix
    g[name] = ctx.createGain();
    g[`${name}Duck`] = ctx.createGain();
    g[name].connect(g[`${name}Duck`]);
    g[`${name}Duck`].connect(g.mix);
  }
  g.mu.gain.value = 0; // the music fades in when it starts
  g.rev = ctx.createGain();
  const conv = ctx.createConvolver();
  conv.buffer = makeImpulse(ctx, rnd);
  const cut = ctx.createBiquadFilter();
  cut.type = 'highpass';
  cut.frequency.value = 350;
  const ret = ctx.createGain();
  ret.gain.value = 0.55;
  g.rev.connect(cut); cut.connect(conv); conv.connect(ret); ret.connect(g.mix);
  g.duck = { lo: { until: 0, level: 1 }, mu: { until: 0, level: 1 } };
  return g;
}

// Holds a bus down to `level` from t to t + dur (then lets it come back). Overlapping calls keep the lowest level.
export function duck(g, bus, t, dur, level) {
  const d = g.duck[bus];
  const now = g.ctx.currentTime;
  if (d.until > now) { level = Math.min(level, d.level); dur = Math.max(t + dur, d.until) - t; }
  d.until = t + dur;
  d.level = level;
  const p = (bus === 'mu' ? g.muDuck : g.loDuck).gain;
  p.cancelScheduledValues(Math.max(0, now));
  p.setTargetAtTime(level, t, 0.025);
  p.setTargetAtTime(1, t + dur, 0.3);
}

// The volume envelope of one hit: from zero up in `a`, an optional hold, then down over `d` to exactly zero.
function hit(param, t, o, peak) {
  const a = o.a ?? 0.002;
  const hold = o.hold || 0;
  const d = Math.max(0.012, o.d ?? 0.2);
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + a);
  if (hold) param.setValueAtTime(peak, t + a + hold);
  if (o.lin) param.linearRampToValueAtTime(0, t + a + hold + d);
  else {
    param.exponentialRampToValueAtTime(peak * 0.03, t + a + hold + d * 0.82);
    param.linearRampToValueAtTime(0, t + a + hold + d);
  }
  return t + a + hold + d;
}

// A Kit plays the voices of one sound into `dry` (-> its bus) and `wet` (-> the reverb), both at the sound's level.
export class Kit {
  constructor(g, bus, level = 1, keep = false) {
    this.g = g;
    this.c = g.ctx;
    this.dry = this.c.createGain();
    this.dry.gain.value = level;
    this.dry.connect(bus);
    this.wet = this.c.createGain();
    this.wet.gain.value = level;
    this.wet.connect(g.rev);
    this.pending = 0;
    this.sealed = false;
    this.keep = keep; // the music's kit lives as long as the music
    this.rev = 0.12; // the reverb send of a voice that names none
    this.end = 0; // when the last voice so far ends
  }
  // The sound has booked all its voices: unplug the kit when the last one ends.
  seal() { this.sealed = true; if (!this.pending) this.close(); }
  close() { if (this.keep) return; try { this.dry.disconnect(); this.wet.disconnect(); } catch { /* gone */ } }
  room(n) { if (this.g.live + n > LIMITS.hard) { this.g.refused += n; return false; } return true; }

  // node -> (pan) -> dry, and -> send -> wet. Returns the extra nodes it made.
  _out(node, o) {
    const extra = [];
    let out = node;
    if (o.pan) {
      const p = this.c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      out.connect(p); out = p; extra.push(p);
    }
    out.connect(this.dry);
    const rev = o.rev ?? this.rev;
    if (rev > 0) {
      const s = this.c.createGain();
      s.gain.value = rev;
      out.connect(s); s.connect(this.wet); extra.push(s);
    }
    return extra;
  }
  // Stops the sources at `stop` and unplugs every node of the voice when the last source has ended.
  _track(srcs, nodes, stop) {
    const g = this.g;
    g.live += srcs.length;
    g.started += srcs.length;
    if (g.live > g.peakLive) g.peakLive = g.live;
    this.pending += 1;
    if (stop > this.end) this.end = stop;
    let left = srcs.length;
    const done = () => {
      if (--left) return;
      g.live -= srcs.length;
      for (const n of srcs) { n.onended = null; try { n.disconnect(); } catch { /* gone */ } }
      for (const n of nodes) { try { n.disconnect(); } catch { /* gone */ } }
      if (--this.pending === 0 && this.sealed) this.close();
    };
    for (const s of srcs) { s.onended = done; s.stop(stop); }
  }

  // One oscillator note. o: type, g (peak level), a / hold / d (envelope), f2 + glide (pitch slide), path
  // ([[seconds, Hz], ...] more slides), lp (+ lp2, lpGlide: lowpass and its sweep), q, detune, vib + vibRate
  // (vibrato, depth as a ratio of f), trem + tremRate (tremolo depth 0..1), pan, rev.
  tone(t, f, o = {}) {
    const n = 1 + (o.vib ? 1 : 0) + (o.trem ? 1 : 0);
    if (!this.room(n)) return t;
    const c = this.c;
    const osc = c.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || 0.08));
    if (o.path) for (const [dt, hzv] of o.path) osc.frequency.exponentialRampToValueAtTime(hzv, t + dt);
    if (o.detune) osc.detune.value = o.detune;
    const amp = c.createGain();
    const end = hit(amp.gain, t, o, o.g ?? 0.3);
    const srcs = [osc];
    const nodes = [amp];
    let node = osc;
    if (o.lp) {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = o.q ?? 0.7;
      lp.frequency.setValueAtTime(o.lp, t);
      if (o.lp2) lp.frequency.exponentialRampToValueAtTime(o.lp2, t + (o.lpGlide || end - t));
      node.connect(lp); node = lp; nodes.push(lp);
    }
    node.connect(amp);
    let last = amp;
    if (o.vib) {
      const lfo = c.createOscillator();
      lfo.frequency.value = o.vibRate || 6;
      const depth = c.createGain();
      depth.gain.value = f * o.vib;
      lfo.connect(depth); depth.connect(osc.frequency);
      lfo.start(t); srcs.push(lfo); nodes.push(depth);
    }
    if (o.trem) {
      const lfo = c.createOscillator();
      lfo.type = o.tremType || 'sine';
      lfo.frequency.value = o.tremRate || 9;
      const depth = c.createGain();
      depth.gain.value = o.trem / 2;
      const tg = c.createGain();
      tg.gain.value = 1 - o.trem / 2;
      lfo.connect(depth); depth.connect(tg.gain);
      amp.connect(tg); last = tg;
      lfo.start(t); srcs.push(lfo); nodes.push(depth, tg);
    }
    nodes.push(...this._out(last, o));
    osc.start(t);
    this._track(srcs, nodes, end + 0.02);
    return end;
  }

  // A two-operator FM note (bells, chimes, coins, electric piano). o: ratio (modulator / carrier), idx (how
  // bright the strike is), idxEnd (share of idx left when the note has rung out), idxD, and the envelope of tone().
  fm(t, f, o = {}) {
    if (!this.room(2)) return t;
    const c = this.c;
    const car = c.createOscillator();
    car.frequency.setValueAtTime(f, t);
    const mod = c.createOscillator();
    mod.frequency.setValueAtTime(f * (o.ratio ?? 3.5), t);
    const mg = c.createGain();
    const idx = (o.idx ?? 2) * Math.min(1, 2200 / f); // high notes get a smaller index: no aliasing hash
    const amp = c.createGain();
    const end = hit(amp.gain, t, o, o.g ?? 0.3);
    mg.gain.setValueAtTime(f * idx, t);
    mg.gain.exponentialRampToValueAtTime(Math.max(0.01, f * idx * (o.idxEnd ?? 0.05)), t + (o.idxD ?? (end - t) * 0.6));
    if (o.f2) { car.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || 0.08)); mod.frequency.exponentialRampToValueAtTime(o.f2 * (o.ratio ?? 3.5), t + (o.glide || 0.08)); }
    mod.connect(mg); mg.connect(car.frequency); car.connect(amp);
    const nodes = [mg, amp, ...this._out(amp, o)];
    car.start(t); mod.start(t);
    this._track([car, mod], nodes, end + 0.02);
    return end;
  }

  // A burst of filtered noise. o: type ('bandpass' | 'highpass' | 'lowpass'), f, f2 + glide (filter sweep), q,
  // am + amRate (chops the noise with a square wave: a ratchet), and the envelope of tone().
  noise(t, o = {}) {
    if (!this.room(o.am ? 2 : 1)) return t;
    const c = this.c;
    const src = c.createBufferSource();
    src.buffer = this.g.noise;
    src.loop = true;
    const flt = c.createBiquadFilter();
    flt.type = o.type || 'bandpass';
    flt.Q.value = o.q ?? 1;
    flt.frequency.setValueAtTime(o.f || 2000, t);
    if (o.f2) flt.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || 0.1));
    const amp = c.createGain();
    const end = hit(amp.gain, t, o, o.g ?? 0.3);
    src.connect(flt); flt.connect(amp);
    const srcs = [src];
    const nodes = [flt, amp];
    let last = amp;
    if (o.am) {
      const lfo = c.createOscillator();
      lfo.type = 'square';
      lfo.frequency.setValueAtTime(o.amRate || 24, t);
      if (o.amRate2) lfo.frequency.linearRampToValueAtTime(o.amRate2, end);
      const depth = c.createGain();
      depth.gain.value = o.am / 2;
      const ag = c.createGain();
      ag.gain.value = 1 - o.am / 2;
      lfo.connect(depth); depth.connect(ag.gain);
      amp.connect(ag); last = ag;
      lfo.start(t); srcs.push(lfo); nodes.push(depth, ag);
    }
    nodes.push(...this._out(last, o));
    src.start(t, this.g.rnd() * 1.6);
    this._track(srcs, nodes, end + 0.02);
    return end;
  }

  // A whole phrase on one voice: the pitch steps from note to note and the volume strikes again on each, so a run,
  // a fanfare line or a three-second coin shower costs a handful of nodes however many notes it has.
  // steps: [{ at (seconds from t), f (Hz), d (how long the note rings), g (0..1 of the level, default 1) }], by time.
  // o: type, voices (detune cents of each oscillator, default [0]), fm { ratio, idx, idxEnd } (FM strike instead),
  // lp { f, peak, a, d } (a lowpass that blooms open on every note: brass), shape ('pluck' rings out, 'hold'
  // sustains to the end of the step), g, a, r (release of the last note), glide (seconds of slide between notes).
  seq(t, steps, o = {}) {
    if (!steps.length) return t;
    const dets = o.fm ? [0] : (o.voices || [0]);
    const count = dets.length + (o.fm ? 1 : 0);
    if (!this.room(count)) return t;
    const c = this.c;
    const peak = o.g ?? 0.3;
    const amp = c.createGain();
    amp.gain.setValueAtTime(0, t);
    const oscs = dets.map((det) => {
      const osc = c.createOscillator();
      osc.type = o.type || 'sine';
      osc.detune.value = det;
      return osc;
    });
    const nodes = [amp];
    let mod = null; let mg = null; let flt = null;
    if (o.fm) {
      mod = c.createOscillator();
      mg = c.createGain();
      mg.gain.setValueAtTime(0, t);
      mod.connect(mg); mg.connect(oscs[0].frequency); nodes.push(mg);
    }
    if (o.lp) {
      flt = c.createBiquadFilter();
      flt.type = 'lowpass';
      flt.Q.value = o.lp.q ?? 0.9;
      flt.frequency.setValueAtTime(o.lp.f, t);
      for (const osc of oscs) osc.connect(flt);
      flt.connect(amp); nodes.push(flt);
    } else for (const osc of oscs) osc.connect(amp);
    const hold = o.shape === 'hold';
    const ratio = o.fm ? (o.fm.ratio ?? 3.5) : 0;
    let level = 0; // the level the voice is at when the next note strikes
    let end = t;
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const s0 = t + s.at;
      const last = i === steps.length - 1;
      const full = s0 + Math.max(0.02, s.d);
      const s1 = last ? full : Math.min(full, t + steps[i + 1].at - 0.002);
      const span = s1 - s0;
      if (span < 0.006) continue;
      const lvl = peak * (s.g ?? 1);
      const a = Math.min(o.a ?? 0.003, span * 0.4);
      for (const osc of oscs) {
        if (o.glide && i) osc.frequency.setTargetAtTime(s.f, s0, o.glide / 3);
        else osc.frequency.setValueAtTime(s.f, s0);
      }
      if (mod) {
        const idx = (o.fm.idx ?? 2) * Math.min(1, 2200 / s.f);
        mod.frequency.setValueAtTime(s.f * ratio, s0);
        mg.gain.setValueAtTime(s.f * idx, s0);
        mg.gain.exponentialRampToValueAtTime(Math.max(0.01, s.f * idx * (o.fm.idxEnd ?? 0.05)), s0 + Math.max(0.004, Math.min(span, (full - s0) * 0.6)));
      }
      if (flt) {
        const fa = Math.min(o.lp.a ?? 0.03, span * 0.5);
        flt.frequency.setValueAtTime(o.lp.f, s0);
        flt.frequency.exponentialRampToValueAtTime(o.lp.peak, s0 + fa);
        if (o.lp.d) flt.frequency.exponentialRampToValueAtTime(Math.max(o.lp.f, o.lp.peak * (o.lp.sus ?? 0.5)), s0 + Math.min(span, fa + o.lp.d));
      }
      amp.gain.setValueAtTime(level, s0);
      amp.gain.linearRampToValueAtTime(lvl, s0 + a);
      if (hold) {
        const r = last ? Math.min(o.r ?? 0.08, span * 0.5) : Math.min(0.025, span * 0.3);
        amp.gain.setValueAtTime(lvl, s1 - r);
        level = last ? 0 : lvl * 0.12;
        amp.gain.linearRampToValueAtTime(level, s1);
      } else if (last) {
        amp.gain.exponentialRampToValueAtTime(lvl * 0.03, s0 + a + (span - a) * 0.82);
        amp.gain.linearRampToValueAtTime(0, s1);
        level = 0;
      } else {
        // cut short by the next note: it has rung down as far as it naturally would have by then
        level = Math.max(lvl * 0.03 ** Math.min(1, (span - a) / Math.max(0.01, (full - s0 - a) * 0.82)), 1e-4);
        amp.gain.exponentialRampToValueAtTime(level, s1);
      }
      end = s1;
    }
    nodes.push(...this._out(amp, o));
    const srcs = mod ? [...oscs, mod] : oscs;
    const t0 = t + steps[0].at;
    for (const s of srcs) s.start(t0);
    this._track(srcs, nodes, end + 0.02);
    return end;
  }
}
