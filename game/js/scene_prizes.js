// The prizes in the machine: one plush mesh (plush.js) per body of game.pit.bodies, matched by uid
// every frame, so a load, a machine change or a missed event can never leave the picture wrong.
// A plush does not cast the shadow itself (that would draw it a second time, up to three calls):
// one instanced mesh of plain balls, seen only by the shadow camera, casts for all of them.

import { THREE, makePlush } from './plush.js';
import { PRIZE_BY_ID } from './data.js';

const POS_EPS = 4e-4; const ROT_EPS = 1e-3; const SQ_EPS = 0.01;
const POP = 0.16; // seconds a new prize takes to puff up
const SLIDE = 0.28; // seconds a crate prize takes from the crate's mouth to where the rules have it
const MAX_SHADOWS = 48;

export class Prizes {
  constructor() {
    this.group = new THREE.Group();
    this.byUid = new Map();
    this.shadows = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial(), MAX_SHADOWS);
    this.shadows.layers.set(1); // the shadow camera's layer only: never drawn in the picture
    this.shadows.castShadow = true;
    this.shadows.frustumCulled = false;
    this.shadows.count = 0;
    this.group.add(this.shadows);
    this.rare = []; // meshes of legendary and mythic prizes (they glint)
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion();
    this.seen = 0;
  }

  clear() {
    for (const me of this.byUid.values()) this.group.remove(me);
    this.byUid.clear();
    this.rare.length = 0;
    this.shadows.count = 0;
  }

  // `births`: uid -> { x, y, z } where a new prize should seem to come from (the crate's mouth). `quiet`: no puff-up (a load).
  // Returns true when something on screen changed.
  update(dt, game, births, quiet) {
    const bodies = game.pit.bodies;
    let changed = false;
    this.seen++;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      let me = this.byUid.get(b.uid);
      if (me && me.userData.prize !== b.id) { this.drop(b.uid, me); me = null; } // a new game counts its uids from 1 again
      if (!me) {
        me = makePlush(b.id);
        me.matrixAutoUpdate = false;
        me.receiveShadow = true;
        const u = me.userData;
        u.uid = b.uid; u.q = [9, 9, 9, 9]; u.x = u.y = u.z = 1e9; u.sq = 0;
        u.pop = quiet ? 0 : POP;
        const from = births && births.get(b.uid);
        u.from = from && !quiet ? { x: from.x, y: from.y, z: from.z, t: SLIDE } : null;
        const rarity = PRIZE_BY_ID[b.id] ? PRIZE_BY_ID[b.id].rarity : 'C';
        if (rarity === 'L' || rarity === 'M') this.rare.push(me);
        u.body = b;
        this.byUid.set(b.uid, me);
        this.group.add(me);
        changed = true;
      }
      const u = me.userData;
      u.seen = this.seen;
      u.body = b;
      const sq = b.squash > SQ_EPS ? b.squash : 0;
      const live = u.pop > 0 || u.from;
      if (!live && Math.abs(b.x - u.x) < POS_EPS && Math.abs(b.y - u.y) < POS_EPS && Math.abs(b.z - u.z) < POS_EPS && Math.abs(sq - u.sq) < SQ_EPS
        && Math.abs(b.q[0] - u.q[0]) < ROT_EPS && Math.abs(b.q[1] - u.q[1]) < ROT_EPS && Math.abs(b.q[2] - u.q[2]) < ROT_EPS && Math.abs(b.q[3] - u.q[3]) < ROT_EPS) continue;
      changed = true;
      u.x = b.x; u.y = b.y; u.z = b.z; u.sq = sq; u.q[0] = b.q[0]; u.q[1] = b.q[1]; u.q[2] = b.q[2]; u.q[3] = b.q[3];
      let x = b.x; let y = b.y; let z = b.z; let size = b.r;
      if (u.pop > 0) { u.pop = Math.max(0, u.pop - dt); const k = 1 - u.pop / POP; size *= 0.35 + 0.65 * k * (2 - k); }
      if (u.from) {
        u.from.t -= dt;
        if (u.from.t <= 0) u.from = null;
        else { const k = (u.from.t / SLIDE) ** 2; x += (u.from.x - x) * k; y += (u.from.y - y) * k; z += (u.from.z - z) * k; }
      }
      // a hard landing flattens the plush for a moment: wider, lower, still standing on what it hit
      const sy = 1 - 0.3 * sq; const sxz = 1 + 0.17 * sq;
      const e = this.m.makeRotationFromQuaternion(this.q.set(b.q[0], b.q[1], b.q[2], b.q[3])).elements;
      e[0] *= size * sxz; e[4] *= size * sxz; e[8] *= size * sxz;
      e[1] *= size * sy; e[5] *= size * sy; e[9] *= size * sy;
      e[2] *= size * sxz; e[6] *= size * sxz; e[10] *= size * sxz;
      e[12] = x; e[13] = y - b.r * (1 - sy); e[14] = z;
      me.matrix.copy(this.m);
      me.matrixWorldNeedsUpdate = true;
      u.vx = x; u.vy = y; u.vz = z; u.size = size;
    }
    if (this.byUid.size !== bodies.length) {
      for (const [uid, me] of this.byUid) if (me.userData.seen !== this.seen) { this.drop(uid, me); changed = true; }
    }
    if (changed) this.cast(bodies);
    return changed;
  }

  drop(uid, me) {
    this.group.remove(me);
    this.byUid.delete(uid);
    const i = this.rare.indexOf(me);
    if (i >= 0) this.rare.splice(i, 1);
  }

  // The shadow balls: a little smaller than the plush, so a plush never shadows its own lit side.
  cast(bodies) {
    const n = Math.min(MAX_SHADOWS, bodies.length);
    const e = this.m.identity().elements;
    for (let i = 0; i < n; i++) {
      const u = this.byUid.get(bodies[i].uid).userData;
      const s = u.size * 0.93;
      e[0] = e[5] = e[10] = s; e[12] = u.vx; e[13] = u.vy; e[14] = u.vz;
      this.shadows.setMatrixAt(i, this.m);
    }
    this.shadows.count = n;
    this.shadows.instanceMatrix.needsUpdate = true;
  }

  // The nearest body a ray hits (origin `o`, unit direction `d`), with the distance along the ray; or null.
  hit(game, o, d) {
    let best = null; let bt = Infinity;
    for (const b of game.pit.bodies) {
      const ox = b.x - o.x; const oy = b.y - o.y; const oz = b.z - o.z;
      const along = ox * d.x + oy * d.y + oz * d.z;
      if (along < 0) continue;
      const off2 = ox * ox + oy * oy + oz * oz - along * along;
      if (off2 > b.r * b.r) continue;
      const t = along - Math.sqrt(b.r * b.r - off2);
      if (t < bt) { bt = t; best = b; }
    }
    return best ? { body: best, t: bt } : null;
  }
}
