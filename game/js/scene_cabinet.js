// The machine itself, everything that never moves: the candy body with its control deck and prize door,
// the play box (floor, back wall, posts, glass), the chute with its fence, the glass roof with the rails
// and the lit marquee behind it. All of it is baked into a handful of meshes (one per material), coloured by vertex
// colours from the machine's palette: `style(machine)` repaints them.
//
// Metres, as in docs/ARCHITECTURE.md: the box is x -3..3, z -2.5..2.5, the floor is y = 0.

import { THREE } from './plush.js';
import { BOX } from './data.js';
import { FENCE } from './physics.js';
import { Merger, palette, paint } from './scene_kit.js';
import { Signs, SIGN_UV } from './scene_signs.js';
import { buildRoom } from './scene_room.js';

export const RAIL_Y = BOX.top + 0.9; // the rails and the carriage
export const CEIL = 4.95; // top of the glass walls
export const ROOF_Y = 5.3; // the glass roof
const W = BOX.w / 2; const DP = BOX.d / 2;
const C = BOX.chute;
const DARK = '#1d1238';
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class Cabinet {
  constructor(mats) {
    this.group = new THREE.Group();
    this.signs = new Signs();
    const m = {
      shell: new Merger(), chrome: new Merger(), glow: new Merger(), lit: new Merger(), light: new Merger(),
      sign: new Merger(), bulbA: new Merger(), bulbB: new Merger(), room: new Merger(),
    };
    this.base(m); this.deck(m); this.door(m); this.chute(m); this.box(m);
    this.roof(m);
    for (const mg of Object.values(m)) mg.lid = true; // from here on: the lid (the top view leaves it out)
    this.marquee(m);
    for (const mg of Object.values(m)) mg.lid = false;
    buildRoom(m.room, m.light);

    this.mats = {
      glow: mats.glow.clone(), sign: new THREE.MeshBasicMaterial({ map: this.signs.texture, toneMapped: false }),
      bulbA: mats.glow.clone(), bulbB: mats.glow.clone(), light: mats.light.clone(),
    };
    this.baked = {};
    const mesh = (name, material, o = {}) => {
      const b = m[name].bake(o);
      this.baked[name] = b;
      const me = new THREE.Mesh(b.geo, material);
      me.matrixAutoUpdate = false;
      me.frustumCulled = false;
      this.group.add(me);
      return me;
    };
    this.meshes = {
      room: mesh('room', mats.glow),
      lit: mesh('lit', mats.lit),
      shell: mesh('shell', mats.gloss),
      chrome: mesh('chrome', mats.chrome),
      glow: mesh('glow', this.mats.glow),
      sign: mesh('sign', this.mats.sign, { uv: true }),
      bulbA: mesh('bulbA', this.mats.bulbA),
      bulbB: mesh('bulbB', this.mats.bulbB),
      light: mesh('light', this.mats.light, { alpha: true }),
    };
    this.meshes.lit.receiveShadow = true;
    this.meshes.light.renderOrder = 5; // the glass and the glows go over everything inside the box
    this.top = false;
    this.colors = null;
  }

  // ---------------------------------------------------------------- the parts
  // The body under the floor: hollow where the chute is, so prizes can be seen falling in.
  base({ shell, chrome, glow, light }) {
    shell.rbox([0, -1.6, 0], [6.9, 3.2, 5.9], 0.3, 'body', { k: 3, skip: (nx, ny) => ny > 0.99 });
    // the rim between the body's edge and the floor of the box
    const up = { rot: [-90, 0, 0] };
    shell.quad([0, 0, DP + 0.075], [6.3, 0.15], 'body', up); shell.quad([0, 0, -DP - 0.075], [6.3, 0.15], 'body', up);
    shell.quad([W + 0.075, 0, 0], [0.15, 5], 'body', up); shell.quad([-W - 0.075, 0, 0], [0.15, 5], 'body', up);
    shell.rbox([0, -3.3, 0], [7.25, 0.5, 6.25], 0.14, DARK);
    // belts around the body: bands without a top or a bottom (a lid there would close the chute)
    const band = { skip: (nx, ny) => Math.abs(ny) > 0.99 };
    shell.rbox([0, -2.45, 0], [6.97, 0.55, 5.97], 0.12, 'trim', band);
    chrome.rbox([0, -0.5, 0], [6.99, 0.16, 5.99], 0.07, '#ffffff', band);
    glow.rbox([0, -2.98, 0], [7.0, 0.09, 6.0], 0.04, 'neonSoft', band);
    light.halo([0, -2.98, 3.02], [7.4, 0.7], 'neon', 0.4);
    light.pool([0, -3.53, 1.2], [19, 13], 'neon', 0.3, { rot: [-90, 0, 0] });
  }

  // The control deck: a joystick, the big DROP button, a coin slot with a coin in it.
  deck({ shell, chrome, glow, light }) {
    const all = [shell, chrome, glow, light];
    const place = (fn) => all.reduceRight((inner, mg) => () => mg.group([1.15, -0.6, 3.5], [10, 0, 0], 1, inner), fn)();
    place(() => {
      shell.rbox([0, 0, 0], [4.5, 0.85, 1.4], 0.24, 'bodyDark', { k: 3 });
      shell.rbox([0, 0.43, 0], [4.1, 0.07, 1.02], 0.03, DARK);
      // joystick
      chrome.cyl([-1.35, 0.5, 0], 0.3, 0.08, '#ffffff', { seg: 20 });
      shell.ball([-1.35, 0.52, 0], [0.2, 0.13, 0.2], '#15102a');
      chrome.cyl([-1.39, 0.82, 0], 0.05, 0.62, '#ffffff', { rot: [0, 0, 7], seg: 10 });
      shell.ball([-1.43, 1.16, 0], 0.18, '#ff3b5c', { seg: 16 });
      // DROP
      chrome.cyl([0.2, 0.5, 0], 0.47, 0.1, '#ffffff', { seg: 28 });
      shell.cyl([0.2, 0.58, 0], 0.39, 0.14, 'trim', { seg: 28 });
      shell.ball([0.2, 0.64, 0], [0.385, 0.13, 0.385], 'trim', { seg: 20 });
      glow.torus([0.2, 0.47, 0], 0.5, 0.025, 'neonSoft', { rot: [90, 0, 0], seg: 28 });
      // two small buttons and the coin slot
      for (const [x, col] of [[1.1, 'neon'], [1.5, '#ff3b5c']]) { chrome.cyl([x, 0.49, 0.12], 0.14, 0.06, '#ffffff'); shell.ball([x, 0.52, 0.12], [0.11, 0.07, 0.11], col); }
      chrome.rbox([1.75, 0.48, -0.02], [0.24, 0.07, 0.72], 0.03, '#ffffff');
      shell.box([1.75, 0.52, -0.02], [0.06, 0.02, 0.42], '#0b0718');
      chrome.cyl([1.75, 0.63, -0.02], 0.17, 0.035, '#ffd23e', { rot: [0, 0, 90], seg: 20 });
      // a line of light along the front edge
      glow.cyl([0, 0.02, 0.715], 0.035, 4.1, 'neonSoft', { rot: [0, 0, 90], seg: 6 });
      light.halo([0, 0.02, 0.73], [4.5, 0.45], 'neon', 0.45);
    });
  }

  // The prize door under the chute.
  door({ shell, chrome, glow, sign, light }) {
    const x = (C.x0 + C.x1) / 2 - 0.02;
    chrome.rbox([x, -1.05, 2.96], [1.95, 1.55, 0.16], 0.09, '#ffffff');
    shell.box([x, -1.05, 3.02], [1.68, 1.28, 0.06], '#120a26');
    glow.quad([x, -1.25, 3.055], [1.66, 0.86], 'neon', { rows: 2, shade: (wx, wy) => 0.06 + 0.7 * clamp01((-0.85 - wy) / 0.85) ** 1.4 });
    sign.quad([x, -0.62, 3.06], [1.36, 0.34], '#ffffff', { uv: SIGN_UV.prize });
    chrome.cyl([x, -1.62, 3.1], 0.045, 1.1, '#ffffff', { rot: [0, 0, 90], seg: 8 });
    light.halo([x, -1.05, 3.08], [2.6, 2.2], 'neon', 0.14);
  }

  // The hole in the front left corner, lit from below, and its fence.
  chute({ shell, chrome, glow, sign, lit, light }) {
    const cx = (C.x0 + C.x1) / 2; const cz = (C.z0 + C.z1) / 2; const w = C.x1 - C.x0; const d = C.z1 - C.z0; const deep = 1.7;
    const shade = (x, y) => 0.1 + 0.9 * clamp01(-y / deep) ** 1.15; // dark at the rim, glowing from below
    glow.quad([cx, -deep / 2, C.z0], [w, deep], 'neon', { rows: 3, shade });
    glow.quad([cx, -deep / 2, C.z1], [w, deep], 'neon', { rows: 3, shade, rot: [0, 180, 0] });
    glow.quad([C.x0, -deep / 2, cz], [d, deep], 'neon', { rows: 3, shade, rot: [0, 90, 0] });
    glow.quad([C.x1, -deep / 2, cz], [d, deep], 'neon', { rows: 3, shade, rot: [0, -90, 0] });
    glow.quad([cx, -deep, cz], [w, d], 'neon', { rot: [-90, 0, 0], shade: () => 0.55 });
    light.pool([cx, -deep + 0.02, cz], [w * 1.25, d * 1.25], 'neonSoft', 0.9, { rot: [-90, 0, 0] }); // the lamp at the bottom
    light.pool([cx, 0.03, cz], [w * 1.5, d * 1.5], 'neon', 0.3, { rot: [-90, 0, 0] });
    for (const f of FENCE) {
      const x0 = f[0]; const x1 = f[1]; const z0 = f[4]; const z1 = f[5];
      shell.rbox([(x0 + x1) / 2, C.wall / 2, (z0 + z1) / 2], [x1 - x0, C.wall, z1 - z0], 0.045, 'trim');
    }
    const fx = C.x1 + C.thick / 2; const fz = C.z0 - C.thick / 2;
    chrome.cyl([(C.x0 + fx) / 2, C.wall, fz], 0.075, fx - C.x0, '#ffffff', { rot: [0, 0, 90], seg: 10 });
    chrome.cyl([fx, C.wall, (fz + C.z1) / 2], 0.075, C.z1 - fz, '#ffffff', { rot: [90, 0, 0], seg: 10 });
    chrome.cyl([fx, C.wall / 2 + 0.04, fz], 0.1, C.wall + 0.08, '#ffffff', { seg: 12 });
    chrome.ball([fx, C.wall + 0.12, fz], 0.14, '#ffffff');
    sign.quad([cx - 0.02, 0.5, C.z0 + 0.006], [1.56, 0.74], '#ffffff', { uv: SIGN_UV.win });
    // chevrons on the floor pointing at the chute, from the back and from the right
    const chevron = (x, z, turn) => lit.group([x, 0.012, z], [0, turn, 0], 1, () => {
      for (const s of [-1, 1]) lit.box([s * 0.13, 0, 0], [0.4, 0.02, 0.1], 'trimDark', { rot: [0, s * 38, 0] });
    });
    for (let i = 0; i < 3; i++) { chevron(cx, C.z0 - 0.45 - i * 0.36, 180); chevron(fx + 0.4 + i * 0.36, cz, -90); }
  }

  // The play box: a tiled floor, a striped back wall with a neon star, four posts and the glass.
  box({ shell, chrome, glow, lit, light }) {
    const fx = C.x1 + C.thick; const fz = C.z0 - C.thick;
    const xs = [-3, -2.5, -2, -1.5, fx, -0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3];
    const zs = [-2.5, -2, -1.5, -1, -0.5, 0, 0.5, fz, 1, 1.5, 2, 2.5];
    for (let i = 0; i + 1 < xs.length; i++) {
      for (let k = 0; k + 1 < zs.length; k++) {
        if (xs[i + 1] <= fx + 1e-6 && zs[k] >= fz - 1e-6) continue; // the chute and its fence
        lit.quad([(xs[i] + xs[i + 1]) / 2, 0, (zs[k] + zs[k + 1]) / 2], [xs[i + 1] - xs[i], zs[k + 1] - zs[k]], (i + k) % 2 ? 'floor' : 'floorAlt', { rot: [-90, 0, 0] });
      }
    }
    for (let i = 0; i < 12; i++) lit.quad([-W + 0.25 + i * 0.5, CEIL / 2, -DP], [0.5, CEIL], i % 2 ? 'back1' : 'back2');
    // a neon ring and a star on the back wall
    const sx = 0.9; const sy = 3.05; const z = -DP + 0.09;
    glow.torus([sx, sy, z], 1.25, 0.055, 'neonSoft', { seg: 36 });
    light.pool([sx, sy, z + 0.02], [4.6, 4.6], 'neon', 0.3);
    const pts = [];
    for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5; const r = i % 2 ? 0.4 : 0.95; pts.push([sx + Math.cos(a) * r, sy + Math.sin(a) * r]); }
    for (let i = 0; i < 10; i++) {
      const [ax, ay] = pts[i]; const [bx, by] = pts[i + 1];
      glow.cyl([(ax + bx) / 2, (ay + by) / 2, z], 0.05, Math.hypot(bx - ax, by - ay) + 0.05, 'trim', { rot: [0, 0, Math.atan2(by - ay, bx - ax) * 180 / Math.PI - 90], seg: 6 });
    }
    for (const px of [-1, 1]) {
      for (const pz of [-1, 1]) {
        shell.rbox([px * 3.2, 2.5, pz * 2.7], [0.44, 5, 0.44], 0.14, 'body');
        chrome.rbox([px * 3.2, 0.13, pz * 2.7], [0.55, 0.22, 0.55], 0.08, '#ffffff');
        chrome.rbox([px * 3.2, 4.82, pz * 2.7], [0.55, 0.2, 0.55], 0.08, '#ffffff');
      }
      // a neon tube up the front of each front post
      glow.cyl([px * 3.2, 2.47, 2.93], 0.04, 4.2, 'neonSoft', { seg: 6 });
      light.halo([px * 3.2, 2.47, 2.95], [4.5, 0.5], 'neon', 0.42, { rot: [0, 0, 90] });
    }
    // glass: a breath of haze and two streaks of sheen on the front pane, never enough to hide a prize
    light.quad([0, CEIL / 2, DP], [BOX.w, CEIL], '#9fd0ff', { alpha: 0.022 });
    light.quad([-W, CEIL / 2, 0], [BOX.d, CEIL], '#9fd0ff', { alpha: 0.03, rot: [0, 90, 0] });
    light.quad([W, CEIL / 2, 0], [BOX.d, CEIL], '#9fd0ff', { alpha: 0.03, rot: [0, 90, 0] });
    light.halo([1.55, 3.0, DP + 0.01], [3.6, 0.55], '#ffffff', 0.075, { rot: [0, 0, 62] });
    light.halo([2.2, 2.75, DP + 0.01], [3.0, 0.16], '#ffffff', 0.085, { rot: [0, 0, 62] });
  }

  // The top: a glass roof in a frame, so the claw and its gantry are in view from above as well. Two fat side
  // beams carry the rails, a slim chrome bar closes the front (anything fatter would hide the claw behind it).
  roof({ shell, chrome, glow, light }) {
    for (const s of [-1, 1]) {
      shell.rbox([s * 3.2, ROOF_Y - 0.18, -0.05], [0.56, 0.38, 5.95], 0.13, 'body', { k: 3 });
      glow.cyl([s * 3.2, ROOF_Y + 0.03, 0.1], 0.04, 5.2, 'neonSoft', { rot: [90, 0, 0], seg: 6 });
      light.halo([s * 3.2, ROOF_Y + 0.05, 0.1], [5.4, 0.5], 'neon', 0.4, { rot: [-90, 90, 0] });
      chrome.cyl([s * 2.85, RAIL_Y, 0], 0.07, BOX.d, '#ffffff', { rot: [90, 0, 0], seg: 10 });
      for (const z of [-2.2, 0, 2.2]) chrome.rbox([s * 2.9, RAIL_Y + 0.2, z], [0.2, 0.46, 0.16], 0.05, '#ffffff');
      chrome.ball([s * 3.2, ROOF_Y - 0.18, 2.95], 0.2, '#ffffff', { seg: 14 });
    }
    chrome.cyl([0, ROOF_Y - 0.18, 2.72], 0.06, 5.9, '#ffffff', { rot: [0, 0, 90], seg: 8 });
    // a streak of sheen on the glass roof
    light.halo([-0.8, ROOF_Y, 0.3], [4.4, 0.5], '#ffffff', 0.05, { rot: [-90, 0, 58] });
  }

  // The marquee: a fat sign across the back of the roof with the machine's name and a border of bulbs.
  marquee({ shell, chrome, glow, sign, light, bulbA, bulbB }) {
    const y = 5.84; const z = -2.56;
    shell.rbox([0, y - 0.05, -2.98], [7.0, 1.75, 0.84], 0.3, 'bodyDark', { k: 3 });
    shell.rbox([0, y, z], [6.56, 1.42, 0.16], 0.08, 'trim');
    sign.quad([0, y, z + 0.085], [6.08, 1.04], '#ffffff', { uv: SIGN_UV.marquee });
    light.pool([0, y, z + 0.1], [9.6, 3.4], 'neon', 0.16);
    const spots = []; const w = 3.13;
    for (let i = 0; i < 15; i++) spots.push([-w + i * (2 * w / 14), y + 0.61]);
    spots.push([w, y + 0.2], [w, y - 0.2]);
    for (let i = 14; i >= 0; i--) spots.push([-w + i * (2 * w / 14), y - 0.61]);
    spots.push([-w, y - 0.2], [-w, y + 0.2]);
    spots.forEach(([bx, by], i) => (i % 2 ? bulbA : bulbB).ball([bx, by, z + 0.09], 0.075, '#fff6d8', { seg: 8 }));
    for (const s of [-1, 1]) chrome.ball([s * 3.2, y + 0.84, -2.98], 0.17, '#ffffff');
    glow.cyl([0, y + 0.86, -2.9], 0.04, 5.6, 'neonSoft', { rot: [0, 0, 90], seg: 6 });
  }

  // ---------------------------------------------------------------- looks that change
  // Repaints everything for a machine. `hue` turns all its colours (the mythic rainbow).
  style(machine, hue = 0) {
    const pal = palette(machine.colors, hue);
    for (const name of Object.keys(this.baked)) paint(this.baked[name], pal);
    if (!hue && this.name !== machine.name) { this.signs.paint(machine.name, pal); this.name = machine.name; }
    this.machine = machine;
    this.pal = pal;
    return pal;
  }

  // The top view leaves out the lid (the marquee; it is baked last into every mesh): more room for the box.
  setTop(on) {
    if (on === this.top) return;
    this.top = on;
    for (const name of Object.keys(this.baked)) {
      const b = this.baked[name];
      b.geo.setDrawRange(0, on ? b.low : b.all);
      this.meshes[name].visible = !on || b.low > 0;
    }
  }

  // How bright the neon and the marquee are (1 = normal), and the two halves of the bulbs (for a chase).
  lights(neon, a, b, sign = 1) {
    this.mats.glow.color.setScalar(neon);
    this.mats.light.color.setScalar(neon);
    this.mats.bulbA.color.setScalar(a);
    this.mats.bulbB.color.setScalar(b);
    this.mats.sign.color.setScalar(sign);
  }
}
