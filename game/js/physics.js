// The inside of the claw machine: balls of plush that fall, pile up, get shoved by the claw and
// drop down the chute. Position-based dynamics on spheres: stable piles, no bounce (it is plush),
// the same result for the same input (tests and the bot rely on that). No DOM.
//
// A body: { uid, id, r, m, x, y, z, vx, vy, vz, q: [x, y, z, w], held, asleep, squash }
//   held    the claw carries it: its position is set from outside, it pushes others but is not pushed
//   asleep  it has come to rest: it stays put until something moving presses into it
//   squash  0..1, jumps up on a hard landing and fades (the scene flattens the plush with it)
// Kinematic spheres (`kin`): the claw's head and prongs. They push bodies and are never pushed.

import { BOX, RULES } from './data.js';

const ITER = 5;
const MU = 0.55; // friction between plush, the floor and the glass
const SLEEP_SPEED = 0.12;
const SLEEP_AFTER = 0.5;
const WAKE_DEPTH = 0.012;
const MAX_SPEED = 14;

const C = BOX.chute;
// The fence around the chute, as boxes [x0, x1, y0, y1, z0, z1]. It also lines the shaft below the floor.
export const FENCE = [
  [C.x0, C.x1 + C.thick, -3, C.wall, C.z0 - C.thick, C.z0],
  [C.x1, C.x1 + C.thick, -3, C.wall, C.z0 - C.thick, C.z1],
];
export const overChute = (x, z, margin = 0) => x < C.x1 + margin && z > C.z0 - margin;

export class Pit {
  constructor() {
    this.bodies = [];
    this.kin = []; // { x, y, z, px, py, pz, r, on }
    this.thuds = []; // landings of this step: { uid, x, y, z, speed }
    this.fallen = []; // bodies that went down the chute in this step (already removed)
    this.nextUid = 1;
  }

  add(id, r, m, x, y, z, vx = 0, vy = 0, vz = 0) {
    const b = {
      uid: this.nextUid++, id, r, m, im: 1 / m, x, y, z, px: x, py: y, pz: z, vx, vy, vz, pvy: vy,
      q: [0, 0, 0, 1], wx: 0, wy: 0, wz: 0, held: false, asleep: false, calm: 0, squash: 0, touch: false, floor: false,
      yaw: (((this.nextUid * 2654435761) >>> 0) % 1000 / 1000 - 0.5) * 1.3, // the way it likes to face when it sits (0 = the glass)
    };
    this.bodies.push(b);
    return b;
  }

  remove(b) {
    const i = this.bodies.indexOf(b);
    if (i >= 0) this.bodies.splice(i, 1);
    this.wakeNear(b.x, b.y, b.z, b.r + 1.6);
  }

  clear() { this.bodies.length = 0; }

  // Something was taken away or let go here: the neighbours may have lost their support.
  wakeNear(x, y, z, dist) {
    for (const b of this.bodies) {
      if (!b.asleep) continue;
      const dx = b.x - x; const dy = b.y - y; const dz = b.z - z;
      if (dx * dx + dy * dy + dz * dz < (dist + b.r) * (dist + b.r)) { b.asleep = false; b.calm = 0; }
    }
  }

  step(dt = RULES.dt) {
    const bodies = this.bodies;
    const n = bodies.length;
    this.thuds.length = 0;
    this.fallen.length = 0;
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      b.touch = false;
      b.floor = false;
      if (b.held) continue; // px, py, pz were set by whoever moved it
      b.px = b.x; b.py = b.y; b.pz = b.z;
      if (b.asleep) continue;
      b.vy -= RULES.gravity * dt;
      b.vx *= 0.995; b.vy *= 0.999; b.vz *= 0.995;
      b.pvy = b.vy;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    }
    for (let it = 0; it < ITER; it++) {
      for (let i = 0; i < n; i++) {
        const a = bodies[i];
        for (let j = i + 1; j < n; j++) this.pair(a, bodies[j]);
      }
      for (let k = 0; k < this.kin.length; k++) {
        const s = this.kin[k];
        if (!s.on) continue;
        for (let i = 0; i < n; i++) this.pushed(bodies[i], s);
      }
      for (let i = 0; i < n; i++) if (!bodies[i].held && !bodies[i].asleep) this.walls(bodies[i]);
    }
    const inv = 1 / dt;
    for (let i = n - 1; i >= 0; i--) {
      const b = bodies[i];
      if (b.held) { b.vx = (b.x - b.px) * inv; b.vy = (b.y - b.py) * inv; b.vz = (b.z - b.pz) * inv; continue; }
      if (b.asleep) { this.sitUp(b); continue; }
      b.vx = (b.x - b.px) * inv; b.vy = (b.y - b.py) * inv; b.vz = (b.z - b.pz) * inv;
      const sp2 = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz;
      if (sp2 > MAX_SPEED * MAX_SPEED) { const k = MAX_SPEED / Math.sqrt(sp2); b.vx *= k; b.vy *= k; b.vz *= k; }
      // a hard landing: it was falling fast and something stopped it
      if (b.touch && b.pvy < -2.5 && b.vy > b.pvy * 0.4) {
        const speed = -b.pvy;
        b.squash = Math.min(1, Math.max(b.squash, speed / 9));
        this.thuds.push({ uid: b.uid, x: b.x, y: b.y, z: b.z, speed });
      }
      b.squash *= 0.86;
      this.spin(b, dt);
      if (b.touch && sp2 < 0.5) this.sitUp(b);
      if (b.touch && sp2 < SLEEP_SPEED * SLEEP_SPEED) {
        b.calm += dt;
        if (b.calm > SLEEP_AFTER) { b.asleep = true; b.vx = b.vy = b.vz = 0; b.wx = b.wy = b.wz = 0; }
      } else b.calm = 0;
      if (b.y < -(b.r + 0.7)) { bodies.splice(i, 1); this.fallen.push(b); }
    }
  }

  // Two prizes overlap: push them apart (the lighter one moves more) and rub off the sideways slide.
  pair(a, b) {
    const dx = b.x - a.x; const dy = b.y - a.y; const dz = b.z - a.z;
    const rr = a.r + b.r;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= rr * rr) return;
    const aFixed = a.held || a.asleep; const bFixed = b.held || b.asleep;
    if (aFixed && bFixed && !(a.held || b.held)) return;
    const d = Math.sqrt(d2) || 1e-6;
    const depth = rr - d;
    if (a.asleep && !a.held && depth > WAKE_DEPTH && (b.held || !b.asleep)) { a.asleep = false; a.calm = 0; }
    if (b.asleep && !b.held && depth > WAKE_DEPTH && (a.held || !a.asleep)) { b.asleep = false; b.calm = 0; }
    const wa = a.held || a.asleep ? 0 : a.im; const wb = b.held || b.asleep ? 0 : b.im;
    const w = wa + wb;
    if (w === 0) return;
    const nx = dx / d; const ny = dy / d; const nz = dz / d;
    const ka = depth * wa / w; const kb = depth * wb / w;
    a.x -= nx * ka; a.y -= ny * ka; a.z -= nz * ka;
    b.x += nx * kb; b.y += ny * kb; b.z += nz * kb;
    // friction: the slide of one against the other since the step began
    let sx = (b.x - b.px) - (a.x - a.px); let sy = (b.y - b.py) - (a.y - a.py); let sz = (b.z - b.pz) - (a.z - a.pz);
    const sn = sx * nx + sy * ny + sz * nz;
    sx -= sn * nx; sy -= sn * ny; sz -= sn * nz;
    const sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
    if (sl > 1e-9) {
      const k = Math.min(1, MU * depth / sl);
      const fa = k * wa / w; const fb = k * wb / w;
      a.x += sx * fa; a.y += sy * fa; a.z += sz * fa;
      b.x -= sx * fb; b.y -= sy * fb; b.z -= sz * fb;
    }
    a.touch = true; b.touch = true;
  }

  // The claw (or anything else that cannot be pushed) presses into a prize.
  pushed(b, s) {
    if (b.held) return;
    const dx = b.x - s.x; const dy = b.y - s.y; const dz = b.z - s.z;
    const rr = b.r + s.r;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= rr * rr) return;
    const d = Math.sqrt(d2) || 1e-6;
    const depth = rr - d;
    if (b.asleep) { if (depth < WAKE_DEPTH) return; b.asleep = false; b.calm = 0; }
    b.x += dx / d * depth; b.y += dy / d * depth; b.z += dz / d * depth;
    b.touch = true;
    b.calm = 0; // nothing falls asleep leaning on the claw: the claw moves away
  }

  // The floor (not over the chute), the glass and the fence.
  walls(b) {
    const hw = BOX.w / 2 - b.r; const hd = BOX.d / 2 - b.r;
    if (b.x < -hw) { b.x = -hw; b.touch = true; } else if (b.x > hw) { b.x = hw; b.touch = true; }
    if (b.z < -hd) { b.z = -hd; b.touch = true; } else if (b.z > hd) { b.z = hd; b.touch = true; }
    if (b.y > BOX.top + 0.9 - b.r) b.y = BOX.top + 0.9 - b.r; // the roof
    if (b.y < b.r && !(b.x < C.x1 && b.z > C.z0)) {
      const depth = b.r - b.y;
      b.y = b.r;
      const sx = b.x - b.px; const sz = b.z - b.pz;
      const sl = Math.sqrt(sx * sx + sz * sz);
      if (sl > 1e-9) { const k = Math.min(1, MU * depth / sl); b.x -= sx * k; b.z -= sz * k; }
      b.touch = true; b.floor = true;
    }
    for (let i = 0; i < FENCE.length; i++) {
      const f = FENCE[i];
      const cx = Math.max(f[0], Math.min(f[1], b.x));
      const cy = Math.max(f[2], Math.min(f[3], b.y));
      const cz = Math.max(f[4], Math.min(f[5], b.z));
      let dx = b.x - cx; let dy = b.y - cy; let dz = b.z - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= b.r * b.r) continue;
      if (d2 < 1e-12) { // the middle is inside the fence: out through the nearest side
        const ox = Math.min(b.x - f[0], f[1] - b.x); const oz = Math.min(b.z - f[4], f[5] - b.z); const oy = f[3] - b.y;
        if (oy <= ox && oy <= oz) b.y = f[3] + b.r;
        else if (ox <= oz) b.x = b.x - f[0] < f[1] - b.x ? f[0] - b.r : f[1] + b.r;
        else b.z = b.z - f[4] < f[5] - b.z ? f[4] - b.r : f[5] + b.r;
      } else {
        const d = Math.sqrt(d2);
        const depth = b.r - d;
        dx /= d; dy /= d; dz /= d;
        b.x += dx * depth; b.y += dy * depth; b.z += dz * depth;
      }
      b.touch = true;
    }
  }

  // Looks only: a prize that lies still wriggles upright and faces the glass, so you can see who it is.
  sitUp(b) {
    const q = b.q;
    const ty = Math.sin(b.yaw / 2); const tw = Math.cos(b.yaw / 2);
    const dot = q[1] * ty + q[3] * tw;
    if (dot > 0.9999 || dot < -0.9999) return;
    const s = dot < 0 ? -1 : 1;
    const k = 0.05;
    const x = q[0] * (1 - k); const y = q[1] + (s * ty - q[1]) * k; const z = q[2] * (1 - k); const w = q[3] + (s * tw - q[3]) * k;
    const l = Math.sqrt(x * x + y * y + z * z + w * w) || 1;
    q[0] = x / l; q[1] = y / l; q[2] = z / l; q[3] = w / l;
  }

  // Looks only: a prize on the floor rolls the way it moves, in the air it keeps turning.
  spin(b, dt) {
    if (b.touch) {
      const k = b.floor ? 0.35 : 0.12;
      b.wx += (b.vz / b.r - b.wx) * k; b.wz += (-b.vx / b.r - b.wz) * k; b.wy *= 0.9;
    } else { b.wx *= 0.995; b.wy *= 0.995; b.wz *= 0.995; }
    const w2 = b.wx * b.wx + b.wy * b.wy + b.wz * b.wz;
    if (w2 < 1e-8) return;
    const q = b.q;
    const hx = b.wx * dt * 0.5; const hy = b.wy * dt * 0.5; const hz = b.wz * dt * 0.5;
    const x = q[0] + hx * q[3] + hy * q[2] - hz * q[1];
    const y = q[1] + hy * q[3] + hz * q[0] - hx * q[2];
    const z = q[2] + hz * q[3] + hx * q[1] - hy * q[0];
    const w = q[3] - hx * q[0] - hy * q[1] - hz * q[2];
    const l = Math.sqrt(x * x + y * y + z * z + w * w) || 1;
    q[0] = x / l; q[1] = y / l; q[2] = z / l; q[3] = w / l;
  }
}
