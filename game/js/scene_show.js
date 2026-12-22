// The show: turns the game's events into effects (scene_fx.js, scene_props.js) and runs the moods of
// the machine: FEVER (neon and marquee pulse, the light warms up), the marquee chase of a legendary,
// the three-second rainbow of a mythic, and the glints of rare prizes lying in the pile.
// Everything here ends by itself; nothing runs on the clock while the machine is idle.

import { THREE } from './plush.js';
import { BOX, RARITY_BY_ID, MACHINES, PRIZE_BY_ID } from './data.js';
import { CELLS } from './scene_kit.js';
import { CEIL, ROOF_Y } from './scene_cabinet.js';

const C = BOX.chute;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const WARM = new THREE.Color('#ffb26b');
const RAINBOW = ['#ff4f6d', '#ffb52e', '#ffe94a', '#4be08a', '#2ee6ff', '#4aa8ff', '#c56bff', '#ff4fd8'];
// How big a win looks: sparks, a ring on the floor, confetti, a beam, seconds of marquee chase.
const WIN = {
  C: { sparks: 6, ring: 0, confetti: 0, beam: 0, chase: 0 },
  U: { sparks: 10, ring: 0, confetti: 0, beam: 0, chase: 0 },
  R: { sparks: 16, ring: 1.1, confetti: 0, beam: 0, chase: 0 },
  E: { sparks: 22, ring: 1.5, confetti: 36, beam: 0, chase: 0.8 },
  L: { sparks: 32, ring: 1.9, confetti: 90, beam: 1.3, chase: 2.4 },
  M: { sparks: 44, ring: 2.3, confetti: 140, beam: 3, chase: 3 },
};

export class Show {
  constructor({ fx, props, cabinet, claw, prizes, lights }) {
    Object.assign(this, { fx, props, cabinet, claw, prizes, lights });
    this.births = new Map(); // uid -> where a new prize seems to come from (read by scene_prizes.js)
    this.trails = []; // fever prizes leave sparkles while they fall: { uid, t }
    this.chase = 0; // seconds of marquee chase left
    this.rainbow = 0; // seconds of mythic rainbow left
    this.fever = false;
    this.warm = 0; // 0..1 how far the light has warmed up
    this.clock = 0; // runs only while something is on
    this.glintIn = 2;
    this.lit = ''; // what the cabinet's lights were last set to
    this.v = new THREE.Vector3();
  }

  reset() {
    this.births.clear(); this.trails.length = 0;
    this.chase = 0; this.rainbow = 0; this.lit = '';
  }

  body(game, uid) { return game.pit.bodies.find((b) => b.uid === uid) || null; }

  handle(events, game) {
    const fx = this.fx;
    const neon = MACHINES[game.machine].colors.neon; const trim = MACHINES[game.machine].colors.trim;
    for (const e of events) {
      if (e.type === 'won') this.won(e, game);
      else if (e.type === 'crate') this.props.startCrate(e.n, 0.25 + e.drops.length * 0.14 + 0.3);
      else if (e.type === 'spawn') {
        const b = this.body(game, e.uid);
        if (!b) continue;
        if (e.from === 'crate') this.births.set(e.uid, this.props.mouth());
        else if (e.from === 'free') this.births.set(e.uid, this.props.openDoor(b.x, b.z));
        else {
          this.trails.push({ uid: e.uid, t: 0.7 });
          fx.burst({ n: 8, at: [b.x, b.y, b.z], jitter: 0.3, spread: 1, dir: [0, 0, 0], speed: [1, 3], life: [0.4, 0.8], size: [0.5, 0.1], colors: ['#ffe94a', '#ffffff', '#ffb52e'], g: 2 });
        }
      } else if (e.type === 'grab') {
        const h = this.claw.headPos(this.v);
        fx.burst({ n: 3 + Math.round(e.c * 5), at: [h.x, h.y - 0.5, h.z], jitter: 0.25, dir: [0, 0.3, 0], speed: [1, 2.6], life: [0.25, 0.5], size: [0.34, 0.08], colors: e.hold >= 1 ? ['#ffffff', '#9dffb0'] : ['#ffffff', '#ffd23e'], g: 2 });
      } else if (e.type === 'miss') this.claw.shake = 0.45;
      else if (e.type === 'slip') {
        const b = this.body(game, e.uid);
        this.claw.shake = 0.25;
        if (b) fx.burst({ n: 5, at: [b.x, b.y + b.r * 0.6, b.z], jitter: b.r * 0.7, dir: [0, 1, 0], spread: 0.05, speed: [0.5, 1.6], life: [0.22, 0.4], size: [0.75, 0.5], colors: ['#ffffff'], cell: CELLS.streak, g: 0, drag: 0, alpha: 0.8 });
      } else if (e.type === 'land') {
        const h = this.claw.headPos(this.v);
        fx.burst({ n: 3, at: [h.x, e.y - 0.45, h.z], jitter: 0.2, dir: [0, 0.2, 0], speed: [0.5, 1.2], life: [0.25, 0.45], size: [0.3, 0.6], colors: ['#ffffff'], cell: CELLS.puff, add: 0, g: 0, alpha: 0.4 });
      } else if (e.type === 'thud') {
        const b = this.body(game, e.uid);
        if (b) fx.burst({ n: clamp(Math.round(e.speed * 0.7), 2, 7), at: [b.x, b.y - b.r * 0.75, b.z], jitter: b.r * 0.5, dir: [0, 0.25, 0], speed: [0.8, 2], life: [0.3, 0.55], size: [0.35, 0.8], colors: ['#ffffff'], cell: CELLS.puff, add: 0, g: 0, drag: 3, alpha: 0.45 });
      } else if (e.type === 'fever_start') {
        fx.flash('#ffb52e', 0.3, 0.5);
        fx.confetti({ n: 60, at: [0, CEIL - 0.4, 0], jitter: 2, dir: [0, 0.2, 0], spread: 1, speed: [1, 4], colors: ['#ffb52e', '#ffe94a', '#ff4f6d', '#ffffff'] });
        this.chase = Math.max(this.chase, 1);
      } else if (e.type === 'fever_end') fx.flash('#ffffff', 0.12, 0.3);
      else if (e.type === 'machine') fx.flash('#ffffff', 0.55, 0.4);
      else if (e.type === 'set' || e.type === 'ending') {
        fx.confetti({ n: e.type === 'ending' ? 140 : 70, at: [0, ROOF_Y + 1.6, -2], jitter: 2.6, dir: [0, 1, 0.5], spread: 0.9, speed: [2, 6], life: [2, 3], colors: [neon, trim, '#ffffff', '#ff4fd8'] });
        this.chase = Math.max(this.chase, e.type === 'ending' ? 3 : 1.6);
      }
    }
  }

  // A prize went down the chute: a burst out of it, sized by how rare it is.
  won(e, game) {
    const fx = this.fx;
    const w = WIN[e.rarity] || WIN.C;
    const color = RARITY_BY_ID[e.rarity] ? RARITY_BY_ID[e.rarity].color : '#ffffff';
    const at = [clamp(e.x, C.x0 + 0.4, C.x1 - 0.4), 0.2, clamp(e.z, C.z0 + 0.4, C.z1 - 0.4)];
    const mythic = e.rarity === 'M';
    const colors = mythic ? RAINBOW : [color, color, '#ffffff'];
    fx.burst({ n: w.sparks, at, jitter: 0.35, dir: [0.25, 1, -0.15], spread: 0.55, speed: [2.5, 5.5 + w.ring * 1.5], life: [0.5, 1 + w.ring * 0.25], size: [0.55, 0.12], colors, g: 5 });
    if (w.ring) fx.ring([at[0], 0.7, at[2]], color, 0.3, w.ring, 0.6);
    if (w.ring > 1.4) fx.ring([at[0], 0.7, at[2]], '#ffffff', 0.2, w.ring * 0.6, 0.45);
    if (w.confetti) fx.confetti({ n: w.confetti, at: [at[0], 0.4, at[2]], jitter: 0.3, dir: [0.35, 1, -0.2], spread: 0.5, speed: [5, 10], colors: mythic ? RAINBOW : [color, '#ffffff', MACHINES[game.machine].colors.trim] });
    if (w.beam) {
      fx.beam([at[0], -0.4, at[2]], color, CEIL + 0.6, 2.2, w.beam);
      fx.flash(color, mythic ? 0.4 : 0.28, 0.5);
      fx.confetti({ n: Math.round(w.confetti * 0.5), at: [0, ROOF_Y + 1.6, -2], jitter: 2.8, dir: [0, 1, 0.6], spread: 0.9, speed: [2, 6], life: [2, 3], colors: mythic ? RAINBOW : [color, '#ffffff'] });
    }
    if (w.chase) this.chase = Math.max(this.chase, w.chase);
    if (mythic) this.rainbow = 3;
    if (e.lucky) fx.burst({ n: 5, at: [at[0], 1.3, at[2]], jitter: 0.6, dir: [0, 1, 0], spread: 0.3, speed: [0.4, 1], life: [0.6, 1], size: [0.2, 0.6], colors: ['#9dff3a', '#ffffff'], g: -0.5, drag: 0.5, delay: 0.25 });
  }

  // Runs the moods. `busy`: the scene is drawing anyway (something moves). Returns true while a mood needs frames.
  update(dt, game, busy) {
    const fx = this.fx;
    const fever = game.inFever();
    const on = fever || this.chase > 0 || this.rainbow > 0 || this.warm > 0.001;
    if (on) this.clock += dt;
    this.chase = Math.max(0, this.chase - dt);
    // FEVER: the light inside the box warms up, and cools down after
    const target = fever ? 1 : 0;
    this.warm += (target - this.warm) * Math.min(1, dt * 5);
    if (Math.abs(target - this.warm) < 0.002) this.warm = target;
    this.lights.key.color.lerpColors(this.lights.keyColor, WARM, this.warm * 0.55);
    this.lights.hemi.color.lerpColors(this.lights.hemiColor, WARM, this.warm * 0.35);
    // neon, sign and bulbs: steady when idle, a pulse in FEVER, a chase after a big win
    let neon = 1; let a = 1; let b = 1; let sign = 1;
    if (fever) { neon = 1 + 0.3 * Math.sin(this.clock * 9); sign = 1 + 0.25 * Math.sin(this.clock * 9 + 1); }
    if (fever || this.chase > 0 || this.rainbow > 0) {
      const flip = Math.floor(this.clock * (this.rainbow > 0 ? 12 : 7)) % 2;
      a = flip ? 1.25 : 0.3; b = flip ? 0.3 : 1.25;
      if (this.chase > 0 && !fever) sign = 1 + 0.35 * Math.abs(Math.sin(this.clock * 10));
    }
    const key = `${neon.toFixed(3)} ${a} ${b} ${sign.toFixed(3)}`;
    if (key !== this.lit) { this.lit = key; this.cabinet.lights(neon, a, b, sign); }
    // the mythic rainbow: the whole machine turns through every colour for three seconds
    if (this.rainbow > 0) {
      this.rainbow = Math.max(0, this.rainbow - dt);
      const m = MACHINES[game.machine];
      const pal = this.cabinet.style(m, this.rainbow > 0 ? (this.clock * 0.9) % 1 : 0);
      this.claw.style(pal);
    }
    // fever prizes rain down with sparkles
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const t = this.trails[i];
      t.t -= dt;
      const body = t.t > 0 ? this.body(game, t.uid) : null;
      if (!body) { this.trails.splice(i, 1); continue; }
      if (Math.random() < dt * 28) fx.burst({ n: 1, at: [body.x, body.y + body.r * 0.5, body.z], jitter: body.r * 0.6, dir: [0, 0.4, 0], speed: [0.2, 0.8], life: [0.3, 0.6], size: [0.42, 0.08], colors: ['#ffe94a', '#ffffff'], g: 0 });
    }
    // rare prizes in the pile glint now and then, but only on frames that are drawn anyway
    if (busy && this.prizes.rare.length) {
      this.glintIn -= dt;
      if (this.glintIn <= 0) {
        this.glintIn = 0.5 + Math.random() * 1.4;
        const me = this.prizes.rare[Math.floor(Math.random() * this.prizes.rare.length)];
        const u = me.userData;
        const mythic = PRIZE_BY_ID[u.prize] && PRIZE_BY_ID[u.prize].rarity === 'M';
        const ang = Math.random() * Math.PI * 2; const up = 0.3 + Math.random() * 0.55; const r = (u.size || 0.6) * 1.02;
        const side = Math.sqrt(1 - up * up);
        fx.burst({ n: 1, at: [u.vx + Math.cos(ang) * side * r * 0.7, u.vy + up * r, u.vz + Math.abs(Math.sin(ang)) * side * r], speed: [0, 0], life: [0.45, 0.7], size: [0.15, 0.85], colors: [mythic ? '#ffd0f4' : '#fff1b8'], g: 0, glint: true });
      }
    }
    this.births.clear();
    return fever || this.chase > 0 || this.rainbow > 0 || this.trails.length > 0 || (this.warm > 0 && this.warm < 1);
  }
}
