// The room behind the machine: a dark arcade at night, painted once with a few flat shapes.
// Everything goes into two mergers (one opaque mesh, plus soft light in the shared additive mesh).
// Nothing here moves, so it never asks for a frame.

import { THREE } from './plush.js';

export const FLOOR_Y = -3.55;
const WALL_Z = -16;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Another machine in the dark: a body, a lit window with a few blobs of plush, a glowing marquee.
function otherMachine(room, light, x, z, turn, sign, glass, blobs) {
  const place = (fn) => room.group([x, FLOOR_Y, z], [0, turn, 0], 1, () => light.group([x, FLOOR_Y, z], [0, turn, 0], 1, fn));
  place(() => {
    room.box([0, 4.6, 0], [5.6, 9.2, 4.6], '#120a26');
    room.box([0, 1.4, 2.32], [5.7, 2.9, 0.1], '#1c1038');
    room.quad([0, 5.1, 2.31], [4.9, 3.9], glass, { rows: 2, shade: (wx, wy) => 0.45 + 0.55 * clamp01((wy - FLOOR_Y - 3.1) / 4) });
    blobs.forEach(([bx, by, r, color]) => room.add(circle(), [bx, 3.2 + by, 2.33], [r, r, 1], color));
    room.box([0, 8.3, 2.0], [5.9, 1.5, 1.2], '#1c1038');
    room.quad([0, 8.3, 2.62], [5.2, 1.0], sign);
    room.box([-1.2, 2.6, 2.5], [0.5, 0.1, 0.4], sign); // a lit button on its deck
    light.pool([0, 8.3, 2.7], [10, 5], sign, 0.3);
    light.pool([0, 5, 2.4], [9, 7], glass, 0.22);
    light.pool([0, 0.03, 4.4], [9, 6], sign, 0.2, { rot: [-90, 0, 0] });
  });
}
let circleGeo = null;
function circle() { if (!circleGeo) circleGeo = new THREE.CircleGeometry(0.5, 14); return circleGeo; }

// A neon tube bent through points on the wall, with its glow.
function neon(room, light, pts, color, r = 0.11) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i]; const [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay); const ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
    room.cyl([(ax + bx) / 2, (ay + by) / 2, WALL_Z + 0.3], r, len + r, color, { rot: [0, 0, ang - 90], seg: 6 });
    light.halo([(ax + bx) / 2, (ay + by) / 2, WALL_Z + 0.32], [len + 1.2, 1.5], color, 0.3, { rot: [0, 0, ang] });
  }
}

export function buildRoom(room, light) {
  // the back wall: purple haze near the floor, black above
  room.quad([0, FLOOR_Y + 15, WALL_Z], [110, 30], '#4a1f8a', { rows: 10, shade: (x, y) => 0.1 + 0.9 * (1 - clamp01((y - FLOOR_Y) / 11)) ** 1.6 });
  // the floor: dark and shiny, lighter toward the wall, with a faint glowing grid
  room.quad([0, FLOOR_Y, 0], [110, 44], '#3a1870', { rot: [-90, 0, 0], rows: 8, shade: (x, y, z) => 0.16 + 0.6 * clamp01((6 - z) / 22) ** 1.5 });
  for (let x = -52; x <= 52; x += 4) room.quad([x, FLOOR_Y + 0.01, -2], [0.07, 28], '#7a3ad0', { rot: [-90, 0, 0], shade: () => 0.55 });
  for (let z = -14; z <= 10; z += 4) room.quad([0, FLOOR_Y + 0.01, z], [104, 0.07], '#7a3ad0', { rot: [-90, 0, 0], shade: () => 0.55 });
  // a skirting line of light where wall and floor meet
  room.quad([0, FLOOR_Y + 0.12, WALL_Z + 0.05], [110, 0.14], '#ff4fd8', { shade: () => 0.8 });
  light.halo([0, FLOOR_Y + 0.2, WALL_Z + 0.1], [110, 3], '#ff4fd8', 0.22);

  // neon on the wall: a ring, a triangle, a bolt, a wave
  room.torus([-12.5, 4.6, WALL_Z + 0.3], 2.3, 0.12, '#2ee6ff', { seg: 28 });
  light.pool([-12.5, 4.6, WALL_Z + 0.32], [9, 9], '#2ee6ff', 0.3);
  room.torus([-12.5, 4.6, WALL_Z + 0.3], 1.3, 0.1, '#ff4fd8', { seg: 20 });
  neon(room, light, [[10.4, 2.4], [13, 7], [15.6, 2.4], [10.4, 2.4]], '#ffd23e');
  neon(room, light, [[-1.6, 12.6], [0.5, 10.6], [-0.5, 10.6], [1.6, 8.4]], '#9dff3a');
  neon(room, light, [[19, 6.5], [20.5, 8], [22, 6.5], [23.5, 8], [25, 6.5]], '#ff4fd8');
  neon(room, light, [[-25, 2.5], [-23.5, 4], [-22, 2.5], [-20.5, 4], [-19, 2.5]], '#ffd23e');

  // other machines down the hall
  otherMachine(room, light, -10.2, -8.5, 16, '#2ee6ff', '#3b2a9a', [[-1.4, 0, 0.75, '#ff7ab8'], [0, -0.1, 0.8, '#ffd76a'], [1.3, 0, 0.7, '#7ae0ff'], [-0.6, 0.9, 0.65, '#b78cff'], [0.7, 0.85, 0.7, '#8cf0a0']]);
  otherMachine(room, light, 10.2, -8.5, -16, '#ff9d2e', '#7a2a7a', [[-1.3, 0, 0.75, '#9dff9d'], [0.1, -0.1, 0.8, '#ff8a8a'], [1.4, 0, 0.7, '#ffe27a'], [-0.5, 0.9, 0.7, '#8ad0ff'], [0.8, 0.9, 0.6, '#ffa6e6']]);
  otherMachine(room, light, -21, -11.5, 24, '#9dff3a', '#22507a', [[-1.2, 0, 0.8, '#ffd76a'], [0.4, 0, 0.8, '#ff9ad0'], [1.5, 0.1, 0.6, '#c0a0ff']]);
  otherMachine(room, light, 21, -11.5, -24, '#ff4fd8', '#2a3a9a', [[-1.2, 0, 0.8, '#8cf0e0'], [0.4, 0, 0.8, '#ffb07a'], [1.5, 0.1, 0.6, '#fff0a0']]);
}
