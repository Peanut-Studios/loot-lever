// The moving parts of the machine: the cross beam that rides the two rails, the carriage on it, the
// cable and the three-pronged chrome claw. Plus the aiming aids that only show while the claw is
// ready: a reticle lying on whatever is straight below it, a thin light down to it, and a glowing
// ring around the prize it would grab (game.under()).

import { THREE } from './plush.js';
import { CLAW } from './data.js';
import { overChute } from './physics.js';
import { Merger, paint, decal, CELLS } from './scene_kit.js';
import { RAIL_Y } from './scene_cabinet.js';

const UP = new THREE.Vector3(0, 1, 0);
const FRONT = new THREE.Vector3(0, 0, 1);
const EPS = 3e-3; // the cable swings on for seconds, ever smaller: under 3 mm nobody sees it and nothing is redrawn
const HOUSING_TOP = 0.56; // the cable ends here, above the middle of the head

export class Claw {
  constructor(mats, sheet) {
    this.group = new THREE.Group();
    this.baked = [];
    const part = (build, material = mats.chrome) => {
      const mg = new Merger(); build(mg);
      const b = mg.bake(); this.baked.push(b);
      return new THREE.Mesh(b.geo, material);
    };
    // the beam rides along z on the two rails
    this.beam = part((m) => {
      m.rbox([0, 0.02, 0], [5.9, 0.2, 0.34], 0.07, 'body');
      for (const s of [-1, 1]) { m.rbox([s * 2.85, 0, 0], [0.4, 0.3, 0.56], 0.08, '#ffffff'); m.cyl([s * 2.85, 0, 0], 0.13, 0.44, 'trim', { rot: [0, 0, 90], seg: 12 }); }
    });
    // the carriage rides along x on the beam
    this.carriage = part((m) => {
      m.rbox([0, 0, 0], [0.74, 0.36, 0.62], 0.1, 'trim');
      m.cyl([0, -0.2, 0], 0.17, 0.42, '#ffffff', { rot: [0, 0, 90], seg: 14 });
      for (const s of [-1, 1]) m.cyl([s * 0.24, -0.2, 0], 0.21, 0.04, 'body', { rot: [0, 0, 90], seg: 14 });
    });
    this.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 6, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: '#c9d2ea', toneMapped: false }));
    // the claw: a chrome ball, a collar and a little motor housing where the cable ends
    this.claw = new THREE.Group();
    this.head = part((m) => {
      m.ball([0, 0, 0], CLAW.headR, '#ffffff', { seg: 22 });
      m.cyl([0, 0.2, 0], 0.27, 0.12, 'neon', { seg: 18 });
      m.cyl([0, 0.4, 0], 0.2, 0.26, 'trim', { seg: 16, r2: 0.82 });
      m.ball([0, 0.52, 0], [0.13, 0.07, 0.13], '#ffffff');
      for (let i = 0; i < CLAW.prongs; i++) { const a = this.azimuth(i); m.ball([Math.cos(a) * 0.25, -0.1, Math.sin(a) * 0.25], 0.11, '#ffffff', { seg: 10 }); }
    });
    this.claw.add(this.head);
    // one prong, hanging straight down from the middle of the head and bowing out along +x: an upper arm,
    // an elbow, a finger that hooks back in and a rubber tip. The physics has the prong on the straight line to (0, -prongLen).
    const k = CLAW.prongLen / 0.82;
    const prong = new Merger();
    prong.tube([[0.14, -0.1, 0], [0.26, -0.28, 0], [0.3, -0.44, 0]].map((p) => p.map((v) => v * k)), 0.055, '#ffffff', { steps: 6 });
    prong.tube([[0.3, -0.44, 0], [0.24, -0.64, 0], [0.1, -0.79, 0], [-0.03, -0.85, 0]].map((p) => p.map((v) => v * k)), 0.048, '#ffffff', { steps: 8 });
    prong.ball([0.3 * k, -0.44 * k, 0], 0.085, 'trim', { seg: 10 });
    prong.ball([-0.04 * k, -0.855 * k, 0], [0.085, 0.07, 0.085], '#ff3b5c', { seg: 10 });
    const pb = prong.bake(); this.baked.push(pb);
    this.prongs = [];
    for (let i = 0; i < CLAW.prongs; i++) {
      const p = new THREE.Mesh(pb.geo, mats.chrome);
      p.rotation.order = 'YZX';
      p.rotation.y = -this.azimuth(i);
      this.prongs.push(p); this.claw.add(p);
    }
    for (const me of [this.head, ...this.prongs]) { me.castShadow = true; me.layers.enable(1); }
    // aiming aids
    this.reticle = decal(sheet, CELLS.reticle);
    this.ring = decal(sheet, CELLS.ring, { additive: true, depthTest: false });
    this.ring.renderOrder = 8;
    this.reticle.renderOrder = 2;
    this.laser = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 5, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    this.laser.visible = false;
    this.group.add(this.beam, this.carriage, this.cable, this.claw, this.reticle, this.laser, this.ring);
    this.last = []; // what is on screen now (to tell whether anything changed)
    this.shake = 0; // seconds of wobble left (a miss, a slip)
    this.pop = 0; // the ring pops when the target changes
    this.target = 0;
    this.top = false;
    this.v = new THREE.Vector3(); this.q = new THREE.Quaternion();
  }

  azimuth(i) { return (i / CLAW.prongs) * Math.PI * 2 + Math.PI / 6; }

  style(pal) {
    for (const b of this.baked) paint(b, pal);
    this.reticle.material.color.copy(pal.neonSoft);
    this.ring.material.color.copy(pal.neonSoft);
    this.laser.material.color.copy(pal.neon);
    this.last.length = 0;
  }

  // The top view looks down past the gantry: leave the beam and the carriage out.
  setTop(on) { this.top = on; this.beam.visible = this.carriage.visible = !on; this.last.length = 0; }

  // What lies straight below a point: the height of the highest prize surface there, or the floor (0); null over the chute.
  below(game, x, z) {
    let top = overChute(x, z) ? null : 0;
    let hit = null;
    for (const b of game.pit.bodies) {
      if (b.held) continue;
      const h2 = (b.x - x) * (b.x - x) + (b.z - z) * (b.z - z);
      if (h2 >= b.r * b.r) continue;
      const y = b.y + Math.sqrt(b.r * b.r - h2);
      if (top === null || y > top) { top = y; hit = b; }
    }
    return { y: top, body: hit };
  }

  // Moves everything to where the game has it. Returns true when something on screen changed.
  update(dt, game, camera) {
    const c = game.claw;
    const hx = game.headX(); const hz = game.headZ();
    const ang = game.prongAngle();
    const ready = c.phase === 'ready';
    const under = ready ? game.under() : null;
    const spot = ready ? this.below(game, hx, hz) : null;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);
    if (this.pop > 0) this.pop = Math.max(0, this.pop - dt);
    if ((under ? under.uid : 0) !== this.target) { this.target = under ? under.uid : 0; if (under) this.pop = 0.16; }
    const now = [c.x, c.z, c.y, hx, hz, ang, ready ? 1 : 0, this.target, spot && spot.y !== null ? spot.y : -9, under ? under.x + under.y + under.z : 0, game.canDrop() ? 1 : 0, this.shake, this.pop];
    let changed = now.length !== this.last.length;
    for (let i = 0; i < now.length && !changed; i++) if (Math.abs(now[i] - this.last[i]) > EPS) changed = true;
    if (!changed) return false;
    this.last = now;

    this.beam.position.set(0, RAIL_Y, c.z);
    this.carriage.position.set(c.x, RAIL_Y, c.z);
    // the claw hangs on the cable: it leans the way the cable does
    const axis = this.v.set(c.x - hx, RAIL_Y - c.y, c.z - hz).normalize();
    this.claw.position.set(hx, c.y, hz);
    this.claw.quaternion.setFromUnitVectors(UP, axis);
    if (this.shake > 0) {
      const k = this.shake * 0.5 * Math.sin(this.shake * 48);
      this.claw.quaternion.multiply(this.q.setFromAxisAngle(FRONT, k));
    }
    for (const p of this.prongs) p.rotation.z = ang;
    const topY = RAIL_Y - 0.3;
    this.cable.position.set(hx + axis.x * HOUSING_TOP, c.y + axis.y * HOUSING_TOP, hz + axis.z * HOUSING_TOP);
    const cab = this.v.set(c.x - this.cable.position.x, topY - this.cable.position.y, c.z - this.cable.position.z);
    const len = cab.length();
    this.cable.visible = len > 0.02;
    if (this.cable.visible) { this.cable.scale.set(1, len, 1); this.cable.quaternion.setFromUnitVectors(UP, cab.divideScalar(len)); }

    // the reticle: on the top of the prize below, or on the floor
    const show = !!spot && spot.y !== null;
    this.reticle.visible = show;
    this.laser.visible = show;
    if (show) {
      const ok = game.canDrop();
      const b = spot.body;
      if (b) {
        const n = this.v.set(hx - b.x, spot.y - b.y, hz - b.z).normalize();
        this.reticle.position.set(b.x + n.x * (b.r + 0.03), b.y + n.y * (b.r + 0.03), b.z + n.z * (b.r + 0.03));
        this.reticle.quaternion.setFromUnitVectors(FRONT, n);
        this.reticle.scale.setScalar(0.74);
      } else {
        this.reticle.position.set(hx, 0.03, hz);
        this.reticle.quaternion.setFromUnitVectors(FRONT, UP);
        this.reticle.scale.setScalar(1.05);
      }
      this.reticle.material.opacity = ok ? 1 : 0.4;
      const from = c.y - CLAW.headR * 0.9;
      this.laser.position.set(hx, from, hz);
      this.laser.scale.set(1, Math.max(0.01, from - spot.y), 1);
      this.laser.material.opacity = ok ? 0.42 : 0.15;
    }
    // the ring around the prize the claw would take: always in view, facing the camera
    this.ring.visible = !!under;
    if (under) {
      this.ring.position.set(under.x, under.y, under.z);
      this.ring.quaternion.copy(camera.quaternion);
      this.ring.scale.setScalar(under.r * 3.15 * (1 + this.pop * 2.2));
    }
    return true;
  }

  // The camera moved: the ring must face it again.
  faceCamera(camera) { if (this.ring.visible) this.ring.quaternion.copy(camera.quaternion); }

  // Where the claw's head is, for effects.
  headPos(out) { return out.copy(this.claw.position); }
}
