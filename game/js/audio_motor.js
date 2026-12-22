// Loot Lever: the machine's motors, the only sounds that last as long as the page.
//   rail   a low electric hum with a gear whine and the rollers on the rail: pitch and level follow the carriage's speed
//   winch  a ratchety whirr while the claw goes down or comes up (lower on the way down, higher on the way up),
//          and its pitch sags and shivers when the claw carries a prize that is slipping out
// The nodes are made once (inside the first click) and never stop; every change is a setTargetAtTime, so nothing
// steps or clicks however unevenly the frames come. update() is a handful of sums and sends a parameter only
// when its target moved. No DOM: it works on any BaseAudioContext, so tools/audio_check.mjs renders it offline.
import { CLAW } from './data.js';

export const MOTOR_LEVEL = 0.3; // the motor bus: a machine in the room, well under the effects
const BASE_SPEED = (CLAW && CLAW.speed) || 2.3; // the rail's top speed before upgrades (m/s)
const TAU = 0.045; // how fast levels follow (seconds): a soft start and stop, never a click
const TAU_PITCH = 0.06;
const MOVING = 0.1; // m/s: above this the carriage counts as moving...
const STOPPED = 0.04; // ...and below this as stopped

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export class Motor {
  constructor(g, level = MOTOR_LEVEL) {
    const c = g.ctx;
    this.c = c;
    const gain = (v, to) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const osc = (type, f) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
    const filter = (type, f, q, to) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
    const noise = (at) => { const s = c.createBufferSource(); s.buffer = g.noise; s.loop = true; s.start(0, at); return s; };
    this.out = gain(level, g.lo); // on the small-sounds bus: a fanfare ducks the motors too

    // ----- the rail
    this.rail = gain(0, this.out);
    this.hum = osc('sawtooth', 60);
    this.humLp = filter('lowpass', 600, 1.2, gain(0.5, this.rail));
    this.hum.connect(this.humLp);
    this.whine = osc('triangle', 240);
    this.whine.connect(gain(0.2, this.rail));
    this.gritBp = filter('bandpass', 800, 1.4, gain(0.5, this.rail));
    noise(0.3).connect(this.gritBp);

    // ----- the winch
    this.winch = gain(0, this.out);
    const chop = gain(0.55, this.winch); // the ratchet: a square wave swings this between 0.1 and 1
    this.ratchet = osc('square', 34);
    this.ratchet.connect(gain(0.45, chop.gain));
    this.reel = osc('sawtooth', 150);
    this.reelLp = filter('lowpass', 1500, 2.5, gain(0.45, chop));
    this.reel.connect(this.reelLp);
    this.cableBp = filter('bandpass', 2600, 3, gain(0.5, chop));
    noise(1.1).connect(this.cableBp);
    // strain: a slow shiver on the reel's pitch (and a little on the hum's), only as deep as the prize is slipping
    const lfo = osc('sine', 8.5);
    this.shiver = gain(0, this.reel.frequency);
    lfo.connect(this.shiver);
    this.shiverHum = gain(0, this.hum.frequency);
    lfo.connect(this.shiverHum);

    this.sent = new Map(); // parameter -> the target it was last sent
    this.moving = false;
    this.winching = false;
    this.quiet = true;
  }

  // Sends `v` to a parameter, smoothed, unless that is (nearly) where it is already going.
  _to(param, v, now, tau, eps) {
    const last = this.sent.get(param);
    if (last !== undefined && Math.abs(v - last) <= eps && (v !== 0 || last === 0)) return; // zero is always sent: off means off
    this.sent.set(param, v);
    param.setTargetAtTime(v, now, tau);
  }

  // Once a frame. Returns what just happened, for the clunks: 'start' | 'stop' (the carriage), 'top' (the claw is
  // all the way up again), or ''.
  update(game, now) {
    const c = game && game.claw;
    if (!c) { this.silence(now); return ''; }
    const sp = typeof game.speedMult === 'function' ? game.speedMult() || 1 : 1;
    const v = Math.hypot(c.vx || 0, c.vz || 0);
    const held = !!c.held;
    const strain = held && c.slip > 0 ? clamp(c.slip / (c.slipAt || 1), 0, 1) : 0;
    this.quiet = false;

    // ----- the rail: level by how hard the motor runs (0..1 of its top speed), pitch by metres a second
    const x = clamp(v / (BASE_SPEED * sp), 0, 1);
    const s = Math.min(4, v / BASE_SPEED);
    const on = v > STOPPED;
    this._to(this.rail.gain, on ? x ** 0.45 * (0.8 + 0.05 * Math.min(4, sp)) : 0, now, TAU, 0.004);
    if (on) {
      const f = 56 * (1 + 0.85 * s) * (1 - 0.07 * strain);
      this._to(this.hum.frequency, f, now, TAU_PITCH, 0.3);
      this._to(this.whine.frequency, f * 4.02, now, TAU_PITCH, 1.2);
      this._to(this.humLp.frequency, 520 + 620 * s, now, TAU_PITCH, 6);
      this._to(this.gritBp.frequency, 620 + 820 * s, now, TAU_PITCH, 8);
    }
    this._to(this.shiverHum.gain, on ? 5 * strain : 0, now, 0.08, 0.05);

    // ----- the winch
    const down = c.phase === 'down';
    const up = c.phase === 'up';
    const run = down || up;
    this._to(this.winch.gain, run ? (up ? 1.1 : 1.2) * (1 + 0.15 * strain) : 0, now, TAU, 0.004);
    if (run) {
      const k = Math.sqrt(Math.min(4, sp));
      const f = (up ? 205 : 148) * k * (held ? 0.93 : 1) * (1 - 0.2 * strain); // a load pulls the pitch down
      this._to(this.reel.frequency, f, now, 0.04, 0.4);
      this._to(this.ratchet.frequency, (up ? 41 : 29) * k * (1 - 0.25 * strain), now, 0.04, 0.1);
      this._to(this.reelLp.frequency, (up ? 1700 : 1250) * (1 - 0.3 * strain), now, TAU_PITCH, 8);
      this._to(this.cableBp.frequency, up ? 3000 : 2200, now, TAU_PITCH, 8);
      this._to(this.shiver.gain, f * 0.07 * strain, now, 0.08, 0.05);
    } else this._to(this.shiver.gain, 0, now, 0.08, 0.05);

    let what = '';
    if (!this.moving && v > MOVING) { this.moving = true; what = 'start'; }
    else if (this.moving && v < STOPPED) { this.moving = false; what = 'stop'; }
    if (this.winching && !run && c.phase === 'back') what = 'top';
    this.winching = run;
    return what;
  }

  // Fades both motors out (muted, hidden, or the frames stopped coming).
  silence(now) {
    if (this.quiet) return;
    this.quiet = true;
    for (const p of [this.rail.gain, this.winch.gain, this.shiver.gain, this.shiverHum.gain]) {
      this.sent.set(p, 0);
      p.setTargetAtTime(0, now, 0.03);
    }
    this.moving = false;
    this.winching = false;
  }
}
