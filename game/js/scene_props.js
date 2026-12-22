// Props that come and go at the hatch in the glass roof: the crate that lands on it and tips its prizes into
// the machine, and the little trapdoor the PRIZE GUY drops a free prize through. Each is a tiny animation with an end.

import { THREE } from './plush.js';
import { BOX } from './data.js';
import { Merger, paint } from './scene_kit.js';
import { ROOF_Y } from './scene_cabinet.js';

const H = BOX.hatch;
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const span = (t, a, b) => ease((t - a) / (b - a));
const TIP = 1.95; // radians the crate leans over to pour
const REST_Y = ROOF_Y + 0.78; // the crate lands on the glass roof, over the hatch

export class Props {
  constructor(mats) {
    this.group = new THREE.Group();
    this.baked = [];
    const mesh = (build) => {
      const mg = new Merger(); build(mg);
      const b = mg.bake(); this.baked.push(b);
      return new THREE.Mesh(b.geo, mats.gloss);
    };
    // ---- the crate: an open wooden box with painted corners, and its lid on a hinge at the back
    const WOOD = '#e0a765'; const SLAT = '#bd7b42';
    this.crateBox = mesh((m) => {
      m.rbox([0, -0.5, 0], [1.5, 0.1, 1.3], 0.04, SLAT);
      for (const s of [-1, 1]) {
        m.rbox([0, 0, s * 0.6], [1.5, 1.1, 0.1], 0.04, WOOD);
        m.rbox([s * 0.7, 0, 0], [0.1, 1.1, 1.3], 0.04, WOOD);
        for (const y of [-0.3, 0.3]) { m.box([0, y, s * 0.656], [1.42, 0.13, 0.02], SLAT); m.box([s * 0.756, y, 0], [0.02, 0.13, 1.22], SLAT); }
        m.cyl([0, 0, s * 0.665], 0.25, 0.03, 'neon', { rot: [90, 0, 0], seg: 5 });
        for (const z of [-1, 1]) m.rbox([s * 0.7, 0, z * 0.6], [0.17, 1.16, 0.17], 0.05, 'trim');
      }
      m.quad([0, -0.44, 0], [1.3, 1.1], '#4a2c16', { rot: [-90, 0, 0] });
    });
    this.crateLid = mesh((m) => {
      m.rbox([0, 0.05, 0.67], [1.58, 0.1, 1.38], 0.04, 'trim');
      m.rbox([0, 0.11, 0.67], [1.2, 0.05, 0.16], 0.02, SLAT);
    });
    this.crateLid.position.set(0, 0.55, -0.66);
    this.crate = new THREE.Group();
    this.crate.add(this.crateBox, this.crateLid);
    this.crate.visible = false;
    this.crateBox.castShadow = true; this.crateBox.layers.enable(1);
    this.crateT = -1; this.crateHold = 0; this.crateSize = 1;
    this.cx = (H.x0 + H.x1) / 2; this.cz = (H.z0 + H.z1) / 2 - 0.1;
    // ---- two trapdoors (two flaps each) for free prizes
    const flap = mesh((m) => {
      m.rbox([0.27, 0, 0], [0.54, 0.07, 1.0], 0.03, 'bodyDark');
      m.rbox([0.27, -0.04, 0], [0.4, 0.02, 0.8], 0.01, 'trim');
    });
    this.doors = [];
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      const a = new THREE.Mesh(flap.geometry, mats.gloss); a.position.x = -0.54;
      const b = new THREE.Mesh(flap.geometry, mats.gloss); b.position.x = 0.54; b.rotation.y = Math.PI;
      g.add(a, b); g.visible = false;
      this.doors.push({ g, a, b, t: -1 });
      this.group.add(g);
    }
    this.group.add(this.crate);
  }

  style(pal) { for (const b of this.baked) paint(b, pal); }

  clear() {
    this.crateT = -1; this.crate.visible = false;
    for (const d of this.doors) { d.t = -1; d.g.visible = false; }
  }

  // A crate (or three) was bought: it pours for `pour` seconds.
  startCrate(n, pour) {
    this.crateSize = n > 1 ? 1.22 : 1;
    if (this.crateT >= 0 && this.crateT < this.crateHold) { this.crateHold = this.crateT + pour; return; } // already pouring: keep going
    this.crateT = 0; this.crateHold = pour;
  }

  // Where the prizes of the crate seem to come from.
  mouth() { return { x: this.cx, y: REST_Y - 0.5, z: this.cz + 0.55 }; }

  // A free prize falls in at (x, z), through a trapdoor in the glass roof. Returns where it seems to come from.
  openDoor(x, z) {
    const d = this.doors.find((k) => k.t < 0) || this.doors[0];
    d.t = 0;
    d.g.position.set(x, ROOF_Y - 0.03, z);
    return { x, y: ROOF_Y - 0.5, z };
  }

  // Returns true while a prop is on screen.
  update(dt) {
    let alive = false;
    if (this.crateT >= 0) {
      const t = (this.crateT += dt);
      const out = t - this.crateHold; // > 0: done pouring, leaving
      if (out > 0.4) { this.crateT = -1; this.crate.visible = false; } else {
        const down = span(t, 0, 0.2); const leave = span(out, 0, 0.4);
        const tip = span(t, 0.06, 0.3) * (1 - span(out, 0, 0.25));
        const rattle = tip > 0.99 ? Math.sin(t * 34) * 0.025 : 0;
        this.crate.position.set(this.cx, REST_Y + (1 - down) * 2.2 + leave * 2.4 - Math.sin(Math.min(1, t / 0.3) * Math.PI) * 0.12, this.cz);
        this.crate.rotation.set(tip * TIP + rattle, 0, rattle);
        this.crate.scale.setScalar(this.crateSize * (1 - leave * 0.5));
        this.crateLid.rotation.x = -span(t, 0.04, 0.26) * 2.0 * (1 - span(out, 0.05, 0.3));
        this.crate.visible = true;
      }
      alive = true;
    }
    for (const d of this.doors) {
      if (d.t < 0) continue;
      d.t += dt;
      if (d.t > 0.8) { d.t = -1; d.g.visible = false; alive = true; continue; }
      const open = span(d.t, 0.03, 0.18) * (1 - span(d.t, 0.5, 0.68));
      d.a.rotation.z = -open * 1.45; d.b.rotation.z = -open * 1.45; // both hang down (b is turned around)
      d.g.scale.setScalar(span(d.t, 0, 0.08) * (1 - span(d.t, 0.7, 0.8)) || 0.001);
      d.g.visible = true;
      alive = true;
    }
    return alive;
  }
}
