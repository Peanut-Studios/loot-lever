// HAUNTED HUGS: what each prize of this machine looks like. docs/PLUSH.md is the guide; the kit is ../plush.js.
// Look at `node tools/plush_sheet.mjs spooky` (build/plush/spooky.png) before calling a plush done.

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
// A flame: a drop with its point up.
function flame(k, pos, r, h, color, rot = [0, 0, 0], mat = 'glow') {
  k.group(pos, rot, 1, () => {
    k.ball([0, 0, 0], r, color, { mat, seg: 10 });
    k.cone([0, r * 0.3, 0], r * 0.95, h, color, { mat });
  });
}
// A little bat wing: x goes out, y up, flat in z. Three points hang from the arm.
function batWing(k, pos, rot, s, skin, bone) {
  k.group(pos, rot, s, () => {
    k.group([0, 0, 0], null, [1, 1, 0.2], () => {
      k.cone([0.2, 0.16, 0], 0.22, 0.44, skin, { rot: [0, 0, 176] });
      k.cone([0.47, 0.25, 0], 0.22, 0.5, skin, { rot: [0, 0, 168] });
      k.cone([0.72, 0.27, 0], 0.18, 0.46, skin, { rot: [0, 0, 158] });
      k.ball([0.42, 0.2, 0], [0.44, 0.13, 0.5], skin, { rot: [0, 0, 14], seg: 10 });
    });
    k.tube([0, 0.1, 0], 0.055, 0.82, bone, { rot: [0, 0, -76] });
  });
}
// A lit eye with a dark pupil (cats, things under beds).
function litEye(k, lon, lat, size, color, o = {}) {
  k.face(lon, lat, o.r || 1, () => {
    k.ball([0, 0, 0], [size, size * 1.1, size * 0.6], color, { mat: 'glow', seg: o.seg || 12 });
    k.ball([o.look || 0, 0, size * 0.42], [size * (o.pw || 0.45), size * 0.72, size * 0.3], INK, { mat: 'shiny', seg: 8 });
    if (!o.plain) k.ball([size * 0.32, size * 0.42, size * 0.64], size * 0.2, '#ffffff', { mat: 'glow', seg: 6 });
  });
}

export const spooky = {
  ghost(k) {
    const W = '#f8f6fc'; const S = '#d9cff0';
    k.body(W);
    k.cap(0, -90, 40, S); // the shade under the sheet
    k.cone([0, -0.86, 0], 1.02, 0.7, W, { r2: 0.86 }); // the sheet flares out
    for (let i = 0; i < 9; i++) k.ball(k.at(i * 40 + 20, -50, 1.2), [0.33, 0.24, 0.33], W, { seg: 14 }); // wavy hem
    k.mirror(() => k.ball([0.92, 0.0, 0.3], [0.26, 0.17, 0.2], W, { rot: [0, 0, 30] })); // little arms
    const wr = [-30, 0, -26]; // the wisp on top
    k.cone([0.02, 0.86, -0.06], 0.3, 0.36, W, { rot: wr, r2: 0.4 });
    k.cone(tip([0.02, 0.86, -0.06], wr, 0.34), 0.125, 0.3, W, { rot: [-50, 0, -75] });
    k.mirror(() => k.face(20, 12, 1, () => { // tall ghost eyes
      k.ball([0, 0, 0], [0.12, 0.17, 0.08], INK, { mat: 'shiny' });
      k.ball([0.04, 0.07, 0.065], 0.04, '#ffffff', { mat: 'glow', seg: 8 });
    }));
    k.mouth('o', { lat: -9, size: 0.13 });
    k.blush('#ffb0cc', { gap: 37, lat: -6 });
  },

  pumpkin(k) {
    const O = '#ff9a2e'; const O2 = '#f58518'; const LIT = '#ffe680';
    k.body(O2, [0.93, 0.86, 0.93]);
    for (let i = 0; i < 6; i++) { // six fat ribs
      const a = (i * 60 + 30) * D;
      k.ball([Math.sin(a) * 0.42, 0, Math.cos(a) * 0.42], [0.62, 0.9, 0.62], O, { seg: 16 });
    }
    k.cone([0, 0.8, 0], 0.17, 0.36, '#6f9a45', { rot: [8, 0, -14], r2: 0.62 }); // stem
    k.ball([0.2, 0.9, 0.08], [0.2, 0.05, 0.13], '#7fb857', { rot: [0, 20, 18], seg: 10 }); // leaf
    arcOn(k, -30, 78, 9, 0.022, '#6f9a45', 0, 250, { r: 0.94 }); // vine curl
    k.mirror(() => k.face(23, 15, 1.035, () => k.group([0, -0.1, 0], null, [1, 1, 0.16], () => k.cone([0, 0, 0], 0.15, 0.24, LIT, { mat: 'glow' })))); // carved eyes
    k.face(0, -9, 0.955, () => {
      k.group([0, 0, 0], null, [1, 1, 0.35], () => k.stitch(0, 0.26, 0.4, 0.085, 214, 326, LIT, { mat: 'glow' }));
      k.box([-0.1, -0.085, 0], [0.09, 0.1, 0.12], O); // teeth
      k.box([0.1, -0.17, 0], [0.09, 0.1, 0.12], O);
    });
    k.blush('#ff6f3d', { gap: 40, lat: -6, r: 1.03 });
  },

  bat(k) {
    const P = '#9a76e0'; const P2 = '#4f3596'; const SKIN = '#c4aef5'; const WING = '#6a48b8';
    k.body(P);
    k.cap(0, -42, 34, SKIN); // chest fluff
    k.mirror(() => {
      k.cone([0.44, 0.7, 0], 0.32, 0.52, P, { rot: [0, 0, -20] });
      k.cone([0.45, 0.74, 0.1], 0.2, 0.34, '#f3a6d0', { rot: [0, 0, -20] });
      batWing(k, [0.68, 0.05, 0.05], [0, 8, 16], 0.96, WING, P2);
      k.ball([0.3, -0.92, 0.32], [0.16, 0.12, 0.22], P2);
    });
    k.eyes('big', { gap: 22, lat: 12, size: 0.12 });
    k.mouth('fangs', { lat: -6, size: 0.13 });
    k.blush('#ff9ac8', { gap: 38 });
  },

  blackcat(k) {
    const B = '#3f3858'; const B2 = '#544a78';
    k.body(B);
    k.mirror(() => {
      k.cone([0.5, 0.72, 0], 0.3, 0.52, B, { rot: [0, 0, -22] });
      k.cone([0.51, 0.75, 0.12], 0.19, 0.36, '#a98be0', { rot: [0, 0, -22] });
      k.ball([0.4, -0.88, 0.5], [0.22, 0.16, 0.28], B2);
      litEye(k, 23, 13, 0.14, '#ffd84a', { pw: 0.4 });
    });
    k.band(-44, -35, '#ff8a3c', { lift: 1.03 }); // collar
    k.ball(k.at(0, -42, 1.07), 0.1, '#ffd24d', { mat: 'shiny' }); // bell
    k.tube([-0.5, -0.55, -0.7], 0.11, 0.62, B2, { rot: [-38, 0, 22] }); // tail
    k.nose('#ff8fb0', { lat: 0, size: 0.06 });
    k.mouth('cat', { lat: -8, size: 0.11, color: '#d9d0f0' });
    whiskers(k, '#e9e4f7', { lat: -4, gap: 38 });
    k.blush('#b56cc0', { gap: 40, lat: -7 });
  },

  zombear(k) {
    const G = '#93cf9f'; const G2 = '#78b888'; const PALE = '#d6efcc'; const PATCH = '#b79ad8'; const TH = '#3d4a45';
    k.body(G);
    k.cap(0, -8, 34, PALE, { lift: 1.02 });
    k.ball([0.62, 0.78, 0], [0.3, 0.3, 0.2], G);
    k.ball([0.62, 0.78, 0.1], [0.17, 0.17, 0.12], PALE);
    k.ball([-0.62, 0.78, 0], [0.3, 0.3, 0.2], PATCH); // the ear that was sewn back on
    k.ball([-0.62, 0.78, 0.1], [0.17, 0.17, 0.12], '#d9c6ee');
    k.mirror(() => {
      k.tube([0.5, -0.3, 0.7], 0.17, 0.42, G2, { rot: [86, 6, 0] }); // arms straight out
      k.ball([0.42, -0.86, 0.5], [0.24, 0.18, 0.3], G2);
      k.ball([0.42, -0.88, 0.72], [0.13, 0.1, 0.06], PALE);
    });
    k.patch(62, 28, 0.44, 0.38, PATCH, { out: 0.03, turn: 12 }); // patch on the side
    for (const a of [0, 90, 180, 270]) { const [lo, la] = pt(62, 28, 13, a + 12); k.face(lo, la, 1.03, () => dash(k, 0, 0, 0.1, 0.022, a + 12 + 90, TH)); }
    k.face(-8, 44, 1.0, () => { // scar
      dash(k, 0, 0, 0.44, 0.026, 78, TH, 0.01);
      for (const x of [-0.13, 0, 0.13]) dash(k, x, x * 0.2, 0.13, 0.022, -12, TH, 0.012);
    });
    k.patch(205, -18, 0.5, 0.42, PATCH, { out: 0.03, turn: -10 }); // and one on its back
    for (const a of [0, 90, 180, 270]) { const [lo, la] = pt(205, -18, 15, a - 10); k.face(lo, la, 1.03, () => dash(k, 0, 0, 0.1, 0.022, a - 10 + 90, TH)); }
    k.face(170, 34, 1.0, () => { // a seam
      dash(k, 0, 0, 0.5, 0.026, 100, TH, 0.01);
      for (const x of [-0.16, 0, 0.16]) dash(k, x, -x * 0.18, 0.13, 0.022, 10, TH, 0.012);
    });
    k.eye('button', -21, 14, 0.13, '#4a3a5e');
    k.eye('dot', 21, 13, 0.1);
    k.nose('#4a6a55', { lat: 2, size: 0.09, r: 1.02 });
    k.face(0, -12, 1.035, () => { // stitched mouth
      dash(k, 0, 0, 0.26, 0.024, 90, TH);
      for (const x of [-0.08, 0, 0.08]) dash(k, x, 0, 0.09, 0.02, 0, TH);
    });
    k.blush('#f5a3ad', { gap: 37 });
  },

  mummy(k) {
    const SKIN = '#a48fd6'; const W = '#f3ecda'; const W2 = '#e3d8bd'; const LINE = '#cbbd9c';
    k.body(SKIN);
    const [bl, bt] = [15, -84];
    k.cap(bl, bt, 96, W, { lift: 1.02 }); // wrapped below the eyes
    k.cap(bl + 180, -bt, 61, W, { lift: 1.02 }); // and above
    k.band(4, 30, W2, { rot: [0, 0, -38], lift: 1.036 }); // one strip over an eye
    k.band(-34, -16, W2, { rot: [10, 0, 14], lift: 1.034 });
    k.band(38, 54, W2, { rot: [-14, 0, 10], lift: 1.034 });
    k.band(-62, -50, W2, { rot: [-6, 0, -12], lift: 1.034 });
    for (const [a, b, rot] of [[-13, -11, [4, 0, 4]], [-45, -43, [0, 0, -4]], [33, 35, [-6, 0, -8]], [62, 64, [-10, 0, 6]], [-72, -70, [0, 0, 8]]]) k.band(a, b, LINE, { rot, lift: 1.04 });
    k.box([-0.98, -0.42, 0.1], [0.06, 0.62, 0.26], W, { rot: [0, 0, 20] }); // loose ends
    k.box([0.3, 1.0, -0.2], [0.26, 0.5, 0.06], W2, { rot: [-24, 0, -30] });
    k.box([0.5, -0.36, -0.94], [0.26, 0.62, 0.06], W, { rot: [16, 0, 12] });
    k.eye('big', -21, 15, 0.135);
    k.mouth('smile', { lat: -9, size: 0.1, r: 1.03, color: '#6b5a48' });
    k.blush('#f5a3b5', { gap: 34, lat: -6, r: 1.03 });
  },

  eyeball(k) {
    const W = '#fbf7f5'; const RED = '#f0707a';
    k.body(W);
    k.cap(0, 12, 36, '#3aa99a');
    k.cap(0, 12, 32, '#58cdb9', { lift: 1.016 });
    k.cap(0, 12, 19, '#221a33', { lift: 1.022, mat: 'shiny' });
    k.ball(k.at(11, 26, 1.02), [0.1, 0.11, 0.05], '#ffffff', { mat: 'glow', rot: [-26, 11, 0] });
    k.ball(k.at(-9, 3, 1.02), 0.045, '#ffffff', { mat: 'glow', seg: 8 });
    k.cap(180, 0, 15, '#ffb8c2');
    for (const [phi, len] of [[10, 104], [62, 78], [118, 98], [175, 84], [232, 108], [296, 80]]) { // veins from the back, each with a fork
      k.group([0, 0, 0], [0, 0, phi], 1, () => k.ring([0, 0, 0], 1.0, 0.02, RED, { arc: len, rot: [0, 90 + len, 0] }));
      const on = (l) => [-Math.cos(phi * D) * Math.sin(l * D), -Math.sin(phi * D) * Math.sin(l * D), -Math.cos(l * D)];
      const e = on(len); const f = on(len + 8);
      const lo = Math.atan2(e[0], e[2]); const la = Math.asin(e[1]);
      const east = [Math.cos(lo), 0, -Math.sin(lo)]; const north = [-Math.sin(la) * Math.sin(lo), Math.cos(la), -Math.sin(la) * Math.cos(lo)];
      const d = [f[0] - e[0], f[1] - e[1], f[2] - e[2]]; const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
      const go = Math.atan2(dot(d, north), dot(d, east)) / D;
      k.face(lo / D, la / D, 1.0, () => { for (const t of [-32, 32]) dash(k, Math.cos((go + t) * D) * 0.08, Math.sin((go + t) * D) * 0.08, 0.16, 0.018, go + t - 90, RED); });
    }
    k.mirror(() => batWing(k, [0.72, 0.4, -0.15], [0, 10, 24], 0.76, '#a58fe6', '#6c4bb5'));
    k.mouth('smile', { lat: -33, size: 0.1 });
    k.blush('#ffa9c0', { gap: 40, lat: -24, size: 0.14 });
  },

  vampire(k) {
    const SKIN = '#ece4f5'; const DARK = '#3a3058'; const RED = '#d63a58';
    k.body(SKIN);
    k.cap(180, -12, 108, RED, { from: 96, lift: 1.03 }); // the cape, red lining at the edge
    k.cap(180, -12, 101, DARK, { lift: 1.04 });
    k.cap(0, 90, 58, DARK, { lift: 1.045 }); // hair
    k.face(0, 34, 1.03, () => k.group([0, 0.1, 0], [0, 0, 180], [1, 1, 0.14], () => k.cone([0, 0, 0], 0.22, 0.34, DARK))); // widow's peak
    k.mirror(() => {
      k.group([0.66, -0.2, -0.1], [0, 30, -33], [1, 1, 0.24], () => { // high collar
        k.cone([0, 0, 0], 0.46, 1.12, DARK);
        k.cone([0, 0.02, 0.14], 0.38, 0.96, RED);
      });
      k.cone([0.93, 0.2, 0.12], 0.13, 0.3, SKIN, { rot: [0, 0, -62] }); // pointy ears
      k.ball([0.42, -0.9, 0.42], [0.2, 0.14, 0.26], DARK);
    });
    k.face(0, -43, 1.03, () => { // bow tie
      k.mirror(() => k.cone([0.22, 0, 0.03], 0.12, 0.22, RED, { rot: [0, 0, 90] }));
      k.ball([0, 0, 0.04], 0.065, '#ffd24d', { mat: 'shiny', seg: 8 });
    });
    k.band(-64, -54, RED, { lift: 1.05 }); // sash
    k.group(k.at(180, 6, 1.045), [0, 180, 0], [0.34, 0.34, 0.1], () => { // a heart sewn on the back of the cape
      k.mirror(() => k.ball([0.25, 0.2, 0], 0.34, RED, { seg: 10 }));
      k.cone([0, 0.1, 0], 0.55, 0.74, RED, { rot: [0, 0, 180] });
    });
    k.eyes('dot', { gap: 21, lat: 10 });
    k.mouth('fangs', { lat: -8, size: 0.14 });
    k.blush('#f59ab5', { gap: 36 });
  },

  witchcat(k) {
    const G = '#bdb7cf'; const G2 = '#a59dbd'; const HAT = '#7a4fc4'; const STRAW = '#f2c765';
    k.body(G);
    k.cap(0, -55, 30, '#efedf7'); // white bib
    k.mirror(() => {
      k.cone([0.6, 0.6, 0], 0.28, 0.5, G, { rot: [0, 0, -40] });
      k.cone([0.62, 0.63, 0.09], 0.16, 0.3, '#ffb3c7', { rot: [0, 0, -40] });
      k.ball([0.3, -0.7, 0.68], [0.15, 0.13, 0.15], G2); // paws on the broom
    });
    k.group([0, 0.86, 0], [-5, 0, 7], 1.06, () => { // witch hat
      k.disc([0, 0, 0], 0.66, 0.07, HAT);
      k.cone([0, 0, 0], 0.42, 0.42, HAT, { r2: 0.42 });
      k.cone([0, 0.38, 0], 0.19, 0.28, HAT, { rot: [0, 0, -34] });
      k.ring([0, 0.07, 0], 0.42, 0.055, '#ff9a3c');
      k.box([0, 0.08, 0.44], [0.16, 0.14, 0.06], '#ffd24d', { mat: 'shiny' });
    });
    k.tube([-1.2, -0.78, 0.3], 0.055, 1.9, '#9a6b42', { rot: [0, 0, -90] }); // broom
    k.cone([1.14, -0.78, 0.3], 0.21, 0.46, STRAW, { rot: [0, 0, 90], r2: 0.45 });
    k.tube([0.66, -0.78, 0.3], 0.1, 0.06, '#d9534f', { rot: [0, 0, -90] });
    k.tube([-0.2, -0.55, -0.85], 0.1, 0.6, G, { rot: [-30, 0, -20] }); // tail
    k.eyes('big', { gap: 23, lat: 12, size: 0.12 });
    k.nose('#ff8fa8', { lat: 0, size: 0.06 });
    k.mouth('cat', { lat: -8, size: 0.11 });
    whiskers(k, '#ffffff', { lat: -4, gap: 38 });
    k.blush('#ffb0cc', { gap: 40, lat: -6 });
  },

  reaper(k) {
    const H = '#40385f'; const H2 = '#5c5088'; const BONE = '#f7f2ea'; const DK = '#2a2140';
    k.body(H);
    k.cap(0, 0, 49, BONE, { lift: 1.02 }); // the skull in the hood
    arcOn(k, 0, 0, 50, 0.1, H2); // hood rim
    arcOn(k, 0, -90, 52, 0.04, '#d9b877', -216, 36); // rope belt
    for (const la of [-44, -56]) k.ball(k.at(150, la, 1.04), [0.07, 0.1, 0.07], '#d9b877', { seg: 8 });
    k.cone([0, 0.82, -0.2], 0.42, 0.62, H, { rot: [-42, 0, 0] }); // hood point
    for (let i = 0; i < 8; i++) k.cone(k.at(i * 45 + 22.5, -50, 1.0), 0.21, 0.3, i % 2 ? H : H2, { rot: [180, 0, 0] }); // ragged hem
    k.eyes('dot', { gap: 20, lat: 10, size: 0.16, color: DK, r: 1.02 });
    k.face(0, -3, 1.035, () => k.mirror(() => dash(k, 0.022, 0, 0.06, 0.028, 22, DK)));
    k.face(0, -19, 1.035, () => { // stitched teeth
      k.stitch(0, 0.32, 0.36, 0.024, 247, 293, DK);
      for (const x of [-0.1, -0.035, 0.035, 0.1]) dash(k, x, -0.035 + Math.abs(x) * 0.12, 0.085, 0.018, 0, DK);
    });
    k.blush('#ffa9c0', { gap: 33, lat: -8, r: 1.03 });
    // the tiny scythe
    k.tube([0.88, -0.78, 0.68], 0.055, 1.66, '#9a6b42');
    k.group([0.88, 0.36, 0.68], [90, 0, 0], [1, 0.22, 1], () => k.ring([0, 0, 0], 0.5, 0.16, '#e6eefa', { arc: 84, rot: [0, 172, 0], mat: 'shiny' }));
    k.ball([0.84, -0.15, 0.72], 0.12, BONE, { seg: 10 });
    k.ball([-0.8, -0.3, 0.6], 0.13, BONE, { seg: 10 }); // and a little soul in the other hand
    flame(k, [-0.82, -0.1, 0.66], 0.13, 0.26, '#8dfff0', [0, 0, 8]);
    flame(k, [-0.82, -0.12, 0.74], 0.07, 0.14, '#ffffff', [0, 0, 8]);
  },

  demon(k) {
    const R = '#e5534b'; const R2 = '#b8323f'; const HORN = '#fff0c9'; const GOLD = '#ffcf4a'; const DK = '#6a2140';
    k.body(R);
    k.mirror(() => {
      const hr = [0, 0, -36];
      k.cone([0.52, 0.7, 0.05], 0.2, 0.4, HORN, { rot: hr, r2: 0.55 }); // horns
      k.cone(tip([0.52, 0.7, 0.05], hr, 0.38), 0.11, 0.3, HORN, { rot: [0, 0, 4] });
      batWing(k, [0.5, 0.2, -0.72], [0, 40, 14], 0.72, R2, DK);
      k.ball([0.42, -0.88, 0.48], [0.22, 0.16, 0.28], R2);
    });
    k.ring([0, 0.9, 0], 0.34, 0.05, GOLD, { mat: 'shiny' }); // flame crown
    for (let i = 0; i < 5; i++) {
      const a = i * 72 * D; const p = [Math.sin(a) * 0.34, 0.98, Math.cos(a) * 0.34];
      flame(k, p, 0.12, i === 0 ? 0.34 : 0.26, '#ff8a2a', [Math.cos(a) * 12, 0, -Math.sin(a) * 12]);
      flame(k, [p[0] * 1.08, p[1], p[2] * 1.08], 0.065, 0.2, '#ffe680', [Math.cos(a) * 12, 0, -Math.sin(a) * 12]);
    }
    const tr = [-58, 0, -24]; // tail with a spade
    k.tube([0.15, -0.66, -0.72], 0.06, 0.55, R2, { rot: tr });
    k.group(tip([0.15, -0.66, -0.72], tr, 0.56), tr, [1, 1, 0.4], () => k.cone([0, 0, 0], 0.16, 0.26, R2));
    // pitchfork
    k.tube([0.92, -0.82, 0.55], 0.055, 1.3, DK);
    k.tube([0.72, 0.48, 0.55], 0.055, 0.4, GOLD, { rot: [0, 0, -90], mat: 'shiny' });
    for (const x of [-0.2, 0, 0.2]) k.cone([0.92 + x, 0.48, 0.55], 0.08, x ? 0.34 : 0.44, GOLD, { mat: 'shiny' });
    k.ball([0.88, -0.2, 0.6], 0.13, R2, { seg: 10 });
    k.eyes('angry', { gap: 21, lat: 11, size: 0.115 });
    k.mouth('open', { lat: -8, size: 0.17 });
    k.mirror(() => k.face(6.5, -7, 1.03, () => k.cone([0, 0.02, 0], 0.045, 0.1, '#ffffff', { rot: [0, 0, 180], mat: 'shiny' })));
    k.blush('#ff9d8a', { gap: 38, lat: -6 });
  },

  bedthing(k) {
    const B = '#2f2749'; const FUR = ['#2f2749', '#3d3266', '#4d3f84']; const EYE = '#8dfff0';
    k.body(B);
    const n = 56;
    for (let i = 0; i < n; i++) { // fluff all over, but not on the face
      const y = 1 - (i + 0.5) * 2 / n; const lat = Math.asin(y) / D; const lon = (i * 137.5) % 360;
      const dz = Math.cos(lat * D) * Math.cos(lon * D);
      if (dz > 0.62 && lat < 48 && lat > -40) continue;
      k.cone(k.at(lon, lat, 0.86), 0.23, 0.26 + (i % 4) * 0.035, FUR[i % 3], { rot: [90 - lat + ((i * 53) % 41) - 20, lon + ((i * 31) % 45) - 22, 0] });
    }
    for (const [x, rz, h] of [[0, 0, 0.36], [-0.2, 24, 0.28], [0.2, -24, 0.28]]) k.cone([x, 0.94, 0.05], 0.13, h, FUR[2], { rot: [8, 0, rz] }); // bed hair
    k.mirror(() => {
      litEye(k, 21, 14, 0.15, EYE);
      k.ball([0.8, -0.32, 0.5], [0.2, 0.16, 0.24], FUR[1], { rot: [0, 30, 20] }); // arms out for a hug
      k.ball([0.4, -0.9, 0.45], [0.22, 0.15, 0.26], FUR[1]);
    });
    for (const [lo, la, s] of [[0, 40, 0.1], [-40, 36, 0.085], [42, 42, 0.075], [-57, 6, 0.07], [60, 14, 0.085], [-17, 60, 0.065],
      [150, 20, 0.09], [200, 42, 0.07], [178, -8, 0.08], [118, 44, 0.065], [248, 8, 0.08]]) litEye(k, lo, la, s, EYE, { seg: 10, plain: true });
    arcOn(k, 0, 24, 37, 0.062, '#f4fff6', 222, 318, { mat: 'glow' }); // a wide row of teeth, and they glow
    for (let i = 0; i < 7; i++) { const [lo, la] = pt(0, 24, 37, 231 + i * 13); k.face(lo, la, 1.035, () => dash(k, 0, 0, 0.11, 0.016, (i - 3) * 13, B)); }
    k.blush('#ff6fae', { gap: 40, lat: -2, size: 0.13 });
  },
};
