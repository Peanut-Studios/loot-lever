// COSMIC CUDDLES: what each prize of this machine looks like. docs/PLUSH.md is the guide; the kit is ../plush.js.
// Look at `node tools/plush_sheet.mjs space` (build/plush/space.png) before calling a plush done.

const D = Math.PI / 180;
const INK = '#1b1420';

// Where a part that starts at `pos` and goes `h` along its own up (+y) ends after `rot` (the kit's rotation order).
function tip(pos, rot, h) {
  const [x, y, z] = rot.map((a) => a * D);
  const vx = -Math.sin(z) * h; const vy = Math.cos(z) * h;
  const y2 = vy * Math.cos(x); const z2 = vy * Math.sin(x);
  return [pos[0] + vx * Math.cos(y) + z2 * Math.sin(y), pos[1] + y2, pos[2] - vx * Math.sin(y) + z2 * Math.cos(y)];
}
// The point (lon, lat) that lies `ang` degrees away from (lon0, lat0) in the direction `a` (0 = right, 90 = up).
function pt(lon0, lat0, ang, a) {
  const lat = Math.asin(Math.sin(lat0 * D) * Math.cos(ang * D) + Math.cos(lat0 * D) * Math.sin(ang * D) * Math.sin(a * D));
  const lon = lon0 * D + Math.atan2(Math.cos(a * D) * Math.sin(ang * D) * Math.cos(lat0 * D), Math.cos(ang * D) - Math.sin(lat0 * D) * Math.sin(lat));
  return [lon / D, lat / D];
}
// A cord lying ON the body: (part of) the circle `ang` degrees around the direction (lon, lat), from angle a0 to a1
// (0 = right, 90 = up, like k.stitch). `o.r` is the radius of the ball it lies on.
function arcOn(k, lon, lat, ang, th, color, a0 = 0, a1 = 360, o = {}) {
  const R = o.r || 1;
  k.group([0, 0, 0], [90 - lat, lon, 0], 1, () => {
    k.ring([0, Math.cos(ang * D) * R, 0], Math.sin(ang * D) * R, th, color, { arc: a1 - a0, rot: [0, a1, 0], mat: o.mat });
  });
}
// A short straight stitch in a face: like k.bar, but less than half the triangles (a sliver of a big circle, not a capsule).
function dash(k, cx, cy, len, thick, angle, color, z = 0) {
  const R = thick * 50; const d = len / 2 / R / D;
  k.stitch(cx - R * Math.cos(angle * D), cy - R * Math.sin(angle * D), R, thick, angle - d, angle + d, color, { z });
}
// Three whiskers a side, tapered (cones: a third of the triangles of k.whiskers).
function whiskers(k, color, o = {}) {
  const len = o.len || 0.42;
  k.mirror(() => k.face(o.gap || 30, o.lat == null ? -2 : o.lat, (o.r || 1) - 0.005, () => { for (const a of [-16, 0, 16]) k.cone([0, 0, 0], 0.02, len, color, { rot: [0, 0, a - 90] }); }));
}
// A cone or tuft standing straight out of the body at (lon, lat).
function spike(k, lon, lat, r, h, color, o = {}) {
  k.cone(k.at(lon, lat, o.base || 0.93), r, h, color, { rot: [90 - lat + (o.tilt || 0), lon, 0], mat: o.mat, r2: o.r2 });
}
// A flame: a drop with its point up.
function flame(k, pos, r, h, color, rot = [0, 0, 0], mat = 'glow') {
  k.group(pos, rot, 1, () => {
    k.ball([0, 0, 0], r, color, { mat, seg: 10 });
    k.cone([0, r * 0.3, 0], r * 0.95, h, color, { mat });
  });
}
// A four-point sparkle that lights up.
function sparkle(k, pos, s, color, rot = null) {
  k.group(pos, rot, [s, s, s * 0.4], () => { for (const a of [0, 90, 180, 270]) k.cone([0, 0, 0], 0.3, 1, color, { rot: [0, 0, a], mat: 'glow' }); });
}
// A heart, flat, facing +z.
function heart(k, pos, s, color, mat = 'glow') {
  k.group(pos, null, [s, s, s * 0.4], () => {
    k.mirror(() => k.ball([0.25, 0.2, 0], 0.34, color, { mat, seg: 10 }));
    k.cone([0, 0.1, 0], 0.55, 0.74, color, { rot: [0, 0, 180], mat });
  });
}
// Big black alien eyes: slanted almonds with a shine.
function alienEyes(k, gap, lat, size, r = 1) {
  k.mirror(() => k.face(gap, lat, r, () => {
    k.ball([0, 0, 0], [size * 0.72, size, size * 0.4], INK, { mat: 'shiny', rot: [0, 0, -24] });
    k.ball([size * 0.28, size * 0.42, size * 0.34], size * 0.2, '#ffffff', { mat: 'glow', seg: 8 });
  }));
}

export const space = {
  alien(k) {
    const G = '#8fe28a'; const G2 = '#5fc470';
    k.body(G);
    k.cap(0, -52, 32, '#cdf7bd'); // belly
    for (const [lo, la, sz] of [[150, 32, 13], [205, -6, 11], [168, -42, 8], [118, -14, 7], [232, 40, 8]]) k.cap(lo, la, sz, G2); // spots on its back
    k.mirror(() => {
      const ar = [0, 0, -26];
      k.tube([0.3, 0.9, 0], 0.045, 0.34, G2, { rot: ar }); // antennae
      k.ball(tip([0.3, 0.9, 0], ar, 0.42), 0.12, '#ff8ad0', { mat: 'shiny' });
      k.ball([0.88, -0.22, 0.3], [0.2, 0.15, 0.18], G2, { rot: [0, 0, -30] });
      k.ball([0.4, -0.9, 0.45], [0.2, 0.14, 0.26], G2);
    });
    alienEyes(k, 24, 13, 0.24);
    k.mouth('smile', { lat: -12, size: 0.09 });
    k.blush('#ff9ac8', { gap: 38, lat: -12, size: 0.13 });
  },

  astro(k) {
    const W = '#f4f6fb'; const FUR = '#f7a85a'; const BLUE = '#5b8def'; const RED = '#ff5a5a'; const GREY = '#aab4d0';
    k.body(W);
    k.cap(0, 4, 50, FUR); // the cat in the visor
    arcOn(k, 0, 4, 51, 0.075, GREY);
    arcOn(k, 0, 4, 43, 0.022, '#ffffff', 112, 152, { mat: 'glow', r: 1.02 }); // glass shine
    k.mirror(() => {
      k.cone([0.5, 0.72, 0], 0.3, 0.5, W, { rot: [0, 0, -22] }); // the helmet has ears
      k.cone([0.51, 0.76, 0.09], 0.17, 0.3, '#ffb3c7', { rot: [0, 0, -22] });
      k.disc([0.97, 0.02, 0], 0.22, 0.14, BLUE, { rot: [0, 0, 90] }); // ear pieces
      k.ball([0.42, -0.88, 0.5], [0.22, 0.16, 0.28], W);
      k.ball([0.42, -0.86, 0.34], [0.24, 0.18, 0.16], BLUE);
      k.face(13, 36, 1.016, () => dash(k, 0, 0, 0.13, 0.03, 0, '#e0843a')); // tabby stripes
    });
    k.face(0, 39, 1.016, () => dash(k, 0, 0, 0.16, 0.03, 0, '#e0843a'));
    k.band(-66, -56, BLUE, { lift: 1.03 }); // neck ring
    k.box([0, -0.05, -0.88], [0.86, 0.8, 0.34], GREY); // life support pack
    k.ball([-0.2, 0.12, -1.04], 0.07, RED, { mat: 'shiny', seg: 8 });
    k.ball([0.2, 0.12, -1.04], 0.07, '#ffd24d', { mat: 'shiny', seg: 8 });
    k.box([0, -0.2, -1.04], [0.5, 0.12, 0.06], BLUE);
    k.tube([-0.62, -0.72, -0.45], 0.1, 0.46, FUR, { rot: [-50, -30, 40] }); // tail
    k.eyes('big', { gap: 21, lat: 12, size: 0.115 });
    k.nose('#ff8fa8', { lat: 1, size: 0.055 });
    k.mouth('cat', { lat: -7, size: 0.1 });
    whiskers(k, '#ffffff', { lat: -4, gap: 30, len: 0.26 });
    k.blush('#ff8f7a', { gap: 33, lat: -6, size: 0.13 });
  },

  moon(k) {
    const Y = '#f8ebb0'; const C = '#e4d08a'; const C2 = '#d6bf74'; const BLUE = '#6f8fe8';
    k.body(Y);
    for (const [lo, la, s] of [[60, 34, 13], [-58, -30, 11], [78, -22, 8], [140, 18, 16], [200, -32, 12], [235, 34, 9], [185, 58, 10], [-98, 12, 12], [120, -55, 10]]) {
      k.cap(lo, la, s, C); if (s > 10) k.cap(lo, la, s * 0.6, C2, { lift: 1.016 }); // craters
    }
    k.group([-0.06, 0.79, 0], [0, 0, 12], 0.88, () => { // nightcap
      k.cone([0, 0, 0], 0.56, 0.42, BLUE, { r2: 0.52 });
      k.ball([0.02, 0.4, 0], 0.3, BLUE);
      const fr = [0, 0, -84];
      k.cone([0.06, 0.42, 0], 0.28, 0.56, BLUE, { rot: fr });
      k.ball(tip([0.06, 0.42, 0], fr, 0.56), 0.13, '#ffffff');
      k.ring([0, 0.02, 0], 0.57, 0.1, '#ffffff');
      for (const a of [20, 140, 260]) k.ball([Math.sin(a * D) * 0.47, 0.24, Math.cos(a * D) * 0.47], 0.06, '#ffe680', { seg: 8 });
    });
    k.eyes('sleepy', { gap: 21, lat: 12, size: 0.12 });
    k.mouth('smile', { lat: -8, size: 0.08 });
    k.blush('#ffb3a0', { gap: 36, lat: -6 });
  },

  starry(k) {
    const Y = '#ffd84d'; const Y2 = '#ffc93a';
    k.group([0, 0, 0], null, [1, 1, 0.9], () => {
      k.body(Y);
      k.eyes('happy', { gap: 20, lat: 12, size: 0.12 });
      k.mouth('open', { lat: -8, size: 0.12 });
      k.blush('#ff9a5a', { gap: 37, lat: -5 });
    });
    k.group([0, 0, 0], null, [1, 1, 0.72], () => {
      for (let i = 0; i < 5; i++) { // five fat points
        const a = (90 + i * 72) * D;
        k.cone([Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0], 0.52, 0.86, Y2, { rot: [0, 0, 90 + i * 72 - 90] });
        k.ball([Math.cos(a) * 1.4, Math.sin(a) * 1.4, 0], 0.075, Y2, { seg: 8 });
      }
    });
  },

  ufo(k) {
    const M = '#c3c8e0'; const M2 = '#8f96bd'; const DOME = '#c6f0f8'; const G = '#8fe28a';
    k.body(DOME, 1, { mat: 'shiny' }); // the glass dome
    k.cap(0, 8, 40, G, { lift: 1.006 }); // the tiny alien looking out
    k.band(-90, -18, M2);
    k.ball([0, -0.42, 0], [1.45, 0.2, 1.45], M, { seg: 28 }); // the saucer
    k.ring([0, -0.42, 0], 1.4, 0.06, M2);
    for (let i = 0; i < 8; i++) { const a = (i * 45 + 22.5) * D; k.ball([Math.sin(a) * 1.15, -0.3, Math.cos(a) * 1.15], 0.085, i % 2 ? '#ffe680' : '#ff8ad0', { mat: 'glow', seg: 8 }); }
    k.disc([0, -0.96, 0], 0.4, 0.08, '#8dfff0', { mat: 'glow' }); // the beam hatch
    k.ring([0, -0.93, 0], 0.42, 0.05, M);
    k.tube([0, 0.95, 0], 0.035, 0.2, M2);
    k.ball([0, 1.22, 0], 0.09, '#ff8ad0', { mat: 'glow', seg: 10 });
    arcOn(k, 0, 8, 62, 0.025, '#ffffff', 105, 150, { mat: 'glow', r: 1.01 }); // glass shine
    k.cap(180, 16, 17, '#9fd6e8', { mat: 'shiny' }); // a porthole at the back
    arcOn(k, 180, 16, 18, 0.035, M2);
    alienEyes(k, 17, 15, 0.19, 1.01);
    k.mouth('smile', { lat: -2, size: 0.075, r: 1.01 });
  },

  robot(k) {
    const S = '#cfd6e6'; const S2 = '#98a3c4'; const SCREEN = '#232a4a'; const CY = '#7df5ff';
    k.box([0, 0, 0], [1.72, 1.62, 1.6], S); // a box, not a ball
    k.box([0, 0.12, 0.74], [1.3, 0.96, 0.2], SCREEN, { mat: 'shiny' });
    k.mirror(() => {
      k.ball([0.3, 0.22, 0.85], [0.1, 0.12, 0.04], CY, { mat: 'glow' }); // eyes on the screen
      k.disc([0.9, 0.12, 0], 0.24, 0.16, S2, { rot: [0, 0, 90] }); // bolts for ears
      k.ball([0.99, 0.12, 0], 0.1, '#ff8ad0', { mat: 'shiny', seg: 8 });
      k.tube([0.84, -0.42, 0.25], 0.1, 0.26, S2, { rot: [60, 0, -40] }); // arms
      k.box([0.42, -0.84, 0.15], [0.46, 0.24, 0.7], S2); // feet
      k.ball([0.5, -0.5, 0.82], 0.055, S2, { mat: 'shiny', seg: 8 });
    });
    heart(k, [0, -0.06, 0.86], 0.24, '#ff6fae');
    for (const [x, c] of [[-0.16, '#ff5a5a'], [0, '#ffd24d'], [0.16, '#6fe08a']]) k.ball([x, -0.55, 0.81], 0.055, c, { mat: 'shiny', seg: 8 });
    k.tube([0, 0.8, 0], 0.04, 0.24, S2); // antenna
    k.ball([0, 1.14, 0], 0.11, '#ff5a5a', { mat: 'glow', seg: 10 });
    k.tube([0, 0, -0.8], 0.05, 0.22, '#ffd24d', { rot: [-90, 0, 0], mat: 'shiny' }); // wind-up key
    k.mirror(() => k.ring([0.17, 0, -1.08], 0.15, 0.045, '#ffd24d', { rot: [90, 0, 0], mat: 'shiny' }));
    for (const y of [-0.45, -0.57]) k.box([0, y, -0.8], [0.8, 0.05, 0.04], S2);
  },

  rocket(k) {
    const W = '#f6f4f8'; const R = '#ff5a5a'; const B = '#8fd3ff'; const GREY = '#98a3c4';
    k.body(W);
    k.cap(0, 90, 54, R, { lift: 1.02 }); // nose cone
    k.cone([0, 0.66, 0], 0.74, 0.76, R);
    k.ball([0, 1.38, 0], 0.1, R, { seg: 8 });
    k.band(-52, -42, R, { lift: 1.02 });
    k.cap(0, 2, 33, B, { lift: 1.016, mat: 'shiny' }); // the window, with the face in it
    arcOn(k, 0, 2, 34, 0.06, GREY);
    for (const lon of [45, 135, 225, 315]) k.group([0, 0, 0], [0, lon, 0], 1, () => k.ball([0, -0.66, 0.93], [0.09, 0.4, 0.32], R, { rot: [-38, 0, 0] })); // fins
    k.cone([0, -1.1, 0], 0.4, 0.28, GREY, { r2: 0.65 }); // nozzle
    flame(k, [0, -1.12, 0], 0.27, 0.32, '#ff9a2e', [180, 0, 0]);
    flame(k, [0, -1.2, 0], 0.15, 0.22, '#ffe680', [180, 0, 0]);
    k.eyes('dot', { gap: 14, lat: 9, size: 0.1, r: 1.016 });
    k.mouth('smile', { lat: -7, size: 0.09, r: 1.02 });
    k.blush('#ff9ac8', { gap: 21, lat: -5, size: 0.1, r: 1.016 });
  },

  saturn(k) {
    const T = '#edc88f';
    k.body(T);
    for (const [a, b, c] of [[54, 66, '#e0b074'], [28, 38, '#d9a468'], [-24, -14, '#f6dfb4'], [-46, -32, '#d39a5e'], [-72, -60, '#e6bb80']]) k.band(a, b, c);
    const tilt = [15, 0, -10];
    k.group([0, 0, 0], tilt, [1, 0.2, 1], () => { // the rings
      k.ring([0, 0, 0], 1.2, 0.08, '#c9a7e8');
      k.ring([0, 0, 0], 1.37, 0.1, '#f9e7bd');
    });
    k.group([0, 0, 0], tilt, 1, () => k.ball([-0.98, 0.04, 0.86], 0.12, '#dfe6f5', { seg: 10 })); // a little moon riding the ring
    k.eyes('dot', { gap: 20, lat: 15, size: 0.1 });
    k.mouth('smile', { lat: 0, size: 0.08 });
    k.blush('#ff9a8a', { gap: 35, lat: 2, size: 0.13 });
  },

  comet(k) {
    const ICE = '#93d6ff'; const ICE2 = '#c4ecff'; const W = '#f4fdff'; const DEEP = '#5aa8f0';
    // a comet is a drop: a smaller head low in the ball, and the tail runs out up, back and to one side
    const c = [0.22, -0.2, 0.12]; const R = 0.8;
    k.group(c, null, R, () => {
      k.body(ICE);
      k.eyes('big', { gap: 22, lat: 10, size: 0.14 });
      k.mouth('open', { lat: -10, size: 0.15 });
      k.blush('#ff9ac8', { gap: 39, lat: -7, size: 0.18 });
    });
    for (const [rot, r, len, cols] of [[[-30, 0, 39], 0.56, 1.7, [DEEP, ICE2, W]], [[-22, 0, 66], 0.42, 1.34, [ICE2, W, W]], [[-52, 0, 24], 0.42, 1.34, [ICE2, W, W]], [[-8, 0, 30], 0.38, 1.22, [DEEP, ICE2, W]]]) {
      const t0 = 0.5; const h = len - t0;
      k.cone(tip(c, rot, t0), r, h, cols[0], { rot });
      [[0.45, cols[1]], [0.75, cols[2]]].forEach(([f, col]) => k.cone(tip(c, rot, t0 + h * f), r * (1 - f) + 0.02, h * (1 - f) + 0.02, col, { rot }));
    }
    sparkle(k, tip(c, [-30, 0, 39], 1.72), 0.14, '#fff6b0', [0, -10, 10]); // sparkles at the tips
    sparkle(k, tip(c, [-22, 0, 66], 1.36), 0.1, '#ffffff', [0, -10, 0]);
    sparkle(k, tip(c, [-52, 0, 24], 1.36), 0.11, '#ffffff', [0, 200, 0]);
  },

  blackhole(k) {
    const B = '#1c1730';
    k.body(B);
    k.cap(0, 90, 60, '#2a2147'); // a hint of purple on top so it is not a hole in the picture
    const tilt = [16, 0, -12];
    k.group([0, 0, 0], tilt, [1, 0.14, 1], () => { // the accretion ring
      k.ring([0, 0, 0], 1.14, 0.07, '#fff3c4', { mat: 'glow' });
      k.ring([0, 0, 0], 1.28, 0.1, '#ffb347', { mat: 'glow' });
      k.ring([0, 0, 0], 1.42, 0.07, '#ff6f3d', { mat: 'glow' });
    });
    k.group([0, 0, 0], tilt, 1, () => {
      k.ring([0, 0, 0], 1.035, 0.022, '#ffb347', { rot: [90, 0, 0], mat: 'glow' }); // the light bent over the top
      k.ball([0.9, 0.06, 0.92], 0.06, '#ffffff', { mat: 'glow', seg: 8 });
      k.ball([-1.2, 0.06, -0.5], 0.05, '#ffffff', { mat: 'glow', seg: 8 });
    });
    k.eyes('glow', { gap: 13, lat: 16, size: 0.065, color: '#ffffff' });
    k.mouth('smile', { lat: 5, size: 0.06, color: '#ffd9a0' });
    k.blush('#7a3f8f', { gap: 26, lat: 6, size: 0.1 });
  },

  sun(k) {
    const Y = '#ffd23f'; const O = '#ff9a2e'; const O2 = '#ff7a2a';
    k.body(Y);
    for (let i = 0; i < 10; i++) { // the mane, around the face
      const a = i * 36 * D; const big = i % 2 === 0;
      k.cone([Math.cos(a) * 0.84, Math.sin(a) * 0.84, -0.02], big ? 0.27 : 0.2, big ? 0.6 : 0.42, big ? O : '#ffe066', { rot: [-8, 0, i * 36 - 90], mat: big ? 'soft' : 'glow' });
    }
    for (let i = 0; i < 8; i++) { // and a second row behind
      const a = (i * 45 + 22.5) * D;
      k.cone([Math.cos(a) * 0.68, Math.sin(a) * 0.68, -0.52], 0.26, 0.5, O2, { rot: [-38, 0, i * 45 + 22.5 - 90] });
    }
    for (const [lo, la] of [[180, 0], [180, 48], [180, -48], [132, 0], [228, 0]]) spike(k, lo, la, 0.24, 0.42, la || lo === 180 ? O : O2, { base: 0.88 });
    k.mirror(() => { // sunglasses
      k.face(21, 13, 1.0, () => {
        k.ball([0, -0.03, 0.03], [0.25, 0.2, 0.08], INK, { mat: 'shiny' });
        k.bar(0, 0.13, 0.5, 0.035, 90, INK, { z: 0.05 });
        k.bar(0.07, 0.0, 0.15, 0.026, -40, '#ffffff', { z: 0.11, mat: 'glow' });
      });
      arcOn(k, 0, 90, 76, 0.028, INK, -52, 0, { r: 1.02 });
    });
    k.face(0, -13, 1.012, () => { // big grin
      const s = 0.24;
      k.ball([0, -s * 0.15, -0.02], [s, s * 0.72, s * 0.3], '#7a1f3a', { mat: 'shiny' });
      k.ball([0, s * 0.2, 0.0], [s * 0.82, s * 0.24, s * 0.3], '#ffffff', { mat: 'shiny' });
      k.ball([0, -s * 0.55, 0.0], [s * 0.5, s * 0.28, s * 0.3], '#ff7a9a');
    });
    k.blush('#ff8a5a', { gap: 42, lat: -8 });
  },

  galaxy(k) {
    const P = '#ff9fd0'; const P2 = '#e05fa6'; const V = '#6a4fd0'; const V2 = '#3f2f9a';
    k.body(P);
    k.group([0, 0, 0], [0, 0, 90], 1, () => k.ring([0, 0, 0], 1.0, 0.035, P2, { arc: 62, rot: [0, 8, 0] })); // the groove between the halves
    k.mirror(() => { // folds
      arcOn(k, 13, 47, 8, 0.045, P2, 250, 470);
      arcOn(k, 34, 60, 14, 0.045, P2, 20, 250);
      arcOn(k, 47, 36, 9, 0.045, P2, 60, 280);
      arcOn(k, 72, 44, 13, 0.045, P2, 130, 350);
      arcOn(k, 70, 72, 9, 0.045, P2, 200, 420);
      arcOn(k, 84, 14, 12, 0.045, P2, 20, 240);
      arcOn(k, 98, -12, 10, 0.045, P2, 150, 330);
    });
    k.cap(180, 20, 58, V, { lift: 1.014 }); // the galaxy at the back of its mind
    k.cap(180, 20, 36, V2, { lift: 1.018 });
    for (let arm = 0; arm < 2; arm++) for (let j = 0; j < 11; j++) {
      const [lo, la] = pt(180, 20, 9 + j * 6.5, arm * 180 + 60 + j * 27);
      k.ball(k.at(lo, la, 1.02), 0.08 - j * 0.003, ['#ffffff', '#bfe9ff', '#ff9ad8'][Math.floor(j / 4)], { mat: 'glow', seg: 8 });
    }
    k.ball(k.at(180, 20, 1.01), [0.14, 0.14, 0.06], '#fff6d8', { mat: 'glow', rot: [-20, 180, 0] });
    sparkle(k, k.at(0, 33, 1.03), 0.12, '#fff6b0', [-33, 0, 0]); // a bright idea
    sparkle(k, k.at(-50, 20, 1.03), 0.08, '#bfe9ff', [-20, -50, 20]);
    sparkle(k, k.at(140, -32, 1.03), 0.1, '#fff6b0', [32, 140, 0]);
    sparkle(k, k.at(228, -36, 1.03), 0.08, '#bfe9ff', [36, 228, 0]);
    k.eyes('sleepy', { gap: 21, lat: 10, size: 0.12 });
    k.mouth('smile', { lat: -9, size: 0.09 });
    k.blush('#ff6fae', { gap: 37, lat: -6 });
    return { finish: 'pearl' };
  },
};
