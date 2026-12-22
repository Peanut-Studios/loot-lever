// LEGENDS ONLY: what each prize of this machine looks like. docs/PLUSH.md is the guide; the kit is ../plush.js.
// Look at `node tools/plush_sheet.mjs myth` (build/plush/myth.png) before calling a plush done.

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
// A little bat or dragon wing: x goes out, y up, flat in z. Three points hang from the arm.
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
// A feathered wing: x goes out, y up, flat in z. Three rows of feathers, `c` = their colours from the top row down.
function featherWing(k, pos, rot, s, c) {
  k.group(pos, rot, s, () => {
    k.ball([0.34, 0.12, 0], [0.4, 0.2, 0.09], c[0], { rot: [0, 0, 24], seg: 12 });
    k.ball([0.42, -0.06, 0.02], [0.4, 0.17, 0.08], c[1], { rot: [0, 0, 6], seg: 12 });
    k.ball([0.4, -0.24, 0.04], [0.32, 0.14, 0.07], c[2], { rot: [0, 0, -14], seg: 12 });
  });
}
// Small cheap eyes for small heads (the kit's eyes are for the body ball).
function miniEyes(k, gap, lat, size, o = {}) {
  k.mirror(() => k.face(gap, lat, o.r || 1, () => {
    if (o.style === 'sleepy') { k.stitch(0, size * 0.5, size, size * 0.3, 215, 325, INK, { z: 0.02 }); return; }
    if (o.style === 'happy') { k.stitch(0, -size * 0.5, size, size * 0.3, 35, 145, INK, { z: 0.02 }); return; }
    k.ball([0, 0, 0], [size, size * 1.12, size * 0.7], INK, { mat: 'shiny', seg: 8 });
    k.ball([size * 0.32, size * 0.42, size * 0.5], size * 0.32, '#ffffff', { mat: 'glow', seg: 6 });
    if (o.style === 'angry') k.bar(-size * 0.1, size * 1.3, size * 2.2, size * 0.26, -65, INK, { z: size * 0.55 });
  }));
}
// A puppy head of radius 1 at the origin, looking at +z (cerberus has three).
function pupHead(k, B, B2, TAN, mood, ears) {
  k.cap(0, -12, 33, TAN, { lift: 1.02 });
  for (const sx of ears) k.ball([sx * 0.8, 0.42, -0.05], [0.24, 0.42, 0.2], B2, { rot: [0, 0, sx * 16], seg: 12 });
  k.mirror(() => k.face(20, 31, 1.0, () => k.ball([0, 0, 0], [0.1, 0.075, 0.04], TAN, { seg: 8 }))); // tan brows
  if (mood === 'happy') { k.eyes('big', { gap: 21, lat: 13, size: 0.12 }); k.mouth('tongue', { lat: -12, r: 1.02, size: 0.12 }); }
  if (mood === 'sleepy') { miniEyes(k, 22, 12, 0.14, { style: 'sleepy' }); k.mouth('line', { lat: -14, r: 1.02, size: 0.09 }); }
  if (mood === 'grumpy') { miniEyes(k, 22, 12, 0.13, { style: 'angry' }); k.mouth('fangs', { lat: -13, r: 1.02, size: 0.14 }); }
  k.nose('#2a2233', { lat: 1, size: 0.1, r: 1.02 });
}

export const myth = {
  dragon(k) {
    const G = '#7fd18b'; const G2 = '#4dab68'; const BELLY = '#f8ecb0'; const HORN = '#fff0c9'; const O = '#ff9a4a';
    k.body(G);
    k.cap(0, -52, 38, BELLY);
    k.mirror(() => {
      k.cone([0.36, 0.82, 0.12], 0.15, 0.42, HORN, { rot: [0, 0, -16] }); // horns
      k.group([0.8, 0.42, 0], [0, 0, -68], [1, 1, 0.3], () => k.cone([0, 0, 0], 0.24, 0.4, G2)); // ear frills
      batWing(k, [0.6, 0.28, -0.5], [0, 24, 26], 0.78, '#b9efb4', G2);
      k.ball([0.42, -0.88, 0.5], [0.22, 0.16, 0.28], G2);
      k.face(7, 1, 1.0, () => k.ball([0, 0, 0], [0.03, 0.04, 0.02], '#2f6b45', { seg: 8 })); // nostrils
    });
    for (const [lo, la] of [[0, 78], [180, 78], [180, 52], [180, 26], [180, 0]]) spike(k, lo, la, 0.13, 0.24, O); // spikes down the back
    const tr = [-108, 0, 0];
    k.cone([0, -0.5, -0.72], 0.32, 0.58, G, { rot: tr }); // tail
    k.cone(tip([0, -0.5, -0.72], tr, 0.46), 0.1, 0.2, O, { rot: tr });
    for (const [p, r] of [[[0.24, -0.2, 0.99], 0.09], [[0.4, -0.15, 0.97], 0.13], [[0.55, -0.27, 0.9], 0.1], [[0.47, -0.02, 0.98], 0.08]]) k.ball(p, r, '#eef2f8', { seg: 10 }); // smoke puff
    k.eyes('big', { gap: 22, lat: 13, size: 0.12 });
    k.mouth('fangs', { lat: -9, size: 0.1 });
    k.blush('#ffab9a', { gap: 37, lat: -2, size: 0.13 });
  },

  unicorn(k) {
    const W = '#fff3f9'; const RAIN = ['#ff8fa3', '#ffb86b', '#ffe66b', '#8fe3a0', '#7fc8ff', '#b79cff'];
    k.body(W);
    const hr = [24, 0, 0]; const h0 = [0, 0.8, 0.42];
    k.cone(h0, 0.2, 0.6, '#ffd24d', { rot: hr, mat: 'shiny' }); // horn
    for (const f of [0.12, 0.3]) k.ring(tip(h0, hr, f), 0.2 * (1 - f / 0.6) + 0.012, 0.03, '#f2a62e', { rot: hr, mat: 'shiny' });
    k.mirror(() => {
      k.cone([0.56, 0.68, 0.05], 0.2, 0.4, W, { rot: [0, 0, -30] });
      k.cone([0.57, 0.71, 0.11], 0.11, 0.24, '#ffb3c7', { rot: [0, 0, -30] });
      k.ball([0.42, -0.88, 0.5], [0.22, 0.16, 0.28], '#d9c8f2');
    });
    RAIN.forEach((c, i) => { // rainbow mane over the top and down the back
      const f = (8 + i * 26) * D;
      k.ball([(i % 2 ? 0.08 : -0.08), Math.cos(f) * 0.96, -Math.sin(f) * 0.96], [0.3, 0.22, 0.24], c, { rot: [-(8 + i * 26), 0, 0], seg: 10 });
    });
    k.ball([-0.3, 0.84, 0.3], [0.2, 0.15, 0.17], RAIN[5], { rot: [0, 0, 24], seg: 10 }); // forelock
    k.ball([0.3, 0.84, 0.3], [0.2, 0.15, 0.17], RAIN[1], { rot: [0, 0, -24], seg: 10 });
    [RAIN[0], RAIN[2], RAIN[4]].forEach((c, i) => k.tube([0, -0.5, -0.8], 0.11, 0.46, c, { rot: [-118, (i - 1) * 28, 0] })); // tail
    k.eyes('big', { gap: 23, lat: 11, size: 0.125 });
    k.mirror(() => k.face(23, 11, 1.0, () => dash(k, 0.15, 0.1, 0.09, 0.022, -60, INK, 0.02))); // lashes
    k.mouth('smile', { lat: -8, size: 0.1 });
    k.blush('#ffb0cc', { gap: 40, lat: -6 });
  },

  yeti(k) {
    const W = '#f4f8ff'; const BLUE = '#8fc6f0'; const B2 = '#5f9fd6';
    k.body(W);
    k.cap(0, 2, 43, BLUE); // the face
    for (let i = 0; i < 12; i++) { const [lo, la] = pt(0, 2, 46, i * 30 + 15); k.ball(k.at(lo, la, 0.95), 0.17, W, { seg: 8 }); } // fluff around it
    for (const [x, z, rz] of [[0, 0, 0], [-0.2, -0.04, 22], [0.2, -0.04, -22]]) k.cone([x, 0.92, 0.1 + z], 0.14, 0.28, W, { rot: [10, 0, rz] }); // tuft
    k.mirror(() => {
      k.ball([0.5, -0.84, 0.52], [0.32, 0.2, 0.44], W); // big feet
      k.ball([0.5, -0.86, 0.9], [0.17, 0.12, 0.06], BLUE, { seg: 10 });
      for (const dx of [-0.16, 0, 0.16]) k.ball([0.5 + dx, -0.7, 0.9 - Math.abs(dx) * 0.3], 0.055, BLUE, { seg: 8 });
      k.ball([0.93, -0.18, 0.2], [0.22, 0.32, 0.24], W, { rot: [0, 0, 12] }); // arms
      k.cone([0.6, 0.72, 0], 0.11, 0.26, B2, { rot: [0, 0, -40] }); // little horns
      k.face(7, -7, 1.02, () => k.cone([0, -0.02, 0], 0.035, 0.085, '#ffffff', { mat: 'shiny' })); // underbite
    });
    k.ball([0, -0.5, -0.86], 0.2, W, { seg: 12 }); // a tuft of a tail
    k.ball([0.12, -0.38, -0.92], 0.13, W, { seg: 10 });
    k.eyes('dot', { gap: 20, lat: 13, size: 0.11 });
    k.mouth('smile', { lat: -8, size: 0.12 });
    k.blush('#ff9ac8', { gap: 33, lat: -3, size: 0.13 });
  },

  phoenix(k) {
    const O = '#ff9a3c'; const O2 = '#ff7a2a'; const R = '#ff5236'; const Y = '#ffd84d';
    k.body(O);
    k.cap(0, -54, 36, '#ffd98a'); // belly
    k.cone(k.at(0, 0, 0.96), 0.11, 0.2, '#ffc21f', { rot: [96, 0, 0], mat: 'shiny' }); // beak
    flame(k, [0, 0.9, 0.02], 0.19, 0.5, R, [-12, 0, 0], 'soft'); // flame crest
    flame(k, [0.24, 0.84, 0], 0.15, 0.34, O2, [-12, 0, -34], 'soft');
    flame(k, [-0.24, 0.84, 0], 0.15, 0.34, O2, [-12, 0, 34], 'soft');
    flame(k, [0, 0.98, 0.14], 0.09, 0.26, Y, [-12, 0, 0]);
    k.mirror(() => {
      featherWing(k, [0.78, 0.02, 0.05], [0, 20, -42], 0.86, [R, O2, Y]); // wings
      k.ball([0.3, -0.94, 0.4], [0.14, 0.08, 0.2], '#ffc21f', { seg: 10 });
    });
    for (const a of [-100, -50, 0, 50, 100]) { // flame tail, fanned out behind
      const rot = [-12, 0, -a]; const base = [Math.sin(a * D) * 0.52, -0.08 + Math.cos(a * D) * 0.52, -0.62];
      const c = Math.abs(a) === 50 ? O2 : R;
      flame(k, base, 0.22, 0.58, c, rot, 'soft');
      k.cone(tip(base, rot, 0.44), 0.085, 0.3, Y, { rot, mat: 'glow' });
    }
    k.eyes('big', { gap: 22, lat: 13, size: 0.12 });
    k.blush('#ff6a5a', { gap: 37, lat: -3, size: 0.13 });
  },

  cerberus(k) {
    const B = '#4b4562'; const B2 = '#665e8a'; const TAN = '#e7ae72'; const RED = '#e23d4f';
    k.body(B);
    pupHead(k, B, B2, TAN, 'happy', []);
    k.mirror(() => {
      k.ball([0.26, 0.93, 0.12], [0.2, 0.1, 0.17], B2, { rot: [0, 0, -30], seg: 12 }); // the middle head's ears
      k.ball([0.42, -0.88, 0.5], [0.22, 0.16, 0.28], B2);
      k.ball([0.42, -0.9, 0.72], [0.12, 0.09, 0.06], TAN, { seg: 10 });
    });
    k.group([0.8, 0.5, 0.12], [-4, 24, -20], 0.5, () => { k.ball([0, 0, 0], 1, B, { seg: 18 }); pupHead(k, B, B2, TAN, 'grumpy', [1]); });
    k.group([-0.8, 0.5, 0.12], [-4, -24, 20], 0.5, () => { k.ball([0, 0, 0], 1, B, { seg: 18 }); pupHead(k, B, B2, TAN, 'sleepy', [-1]); });
    k.band(-52, -42, RED, { lift: 1.03 }); // collar
    for (let i = 0; i < 8; i++) k.ball(k.at(i * 45 + 22.5, -47, 1.04), 0.05, '#ffd24d', { mat: 'shiny', seg: 8 });
    k.disc(k.at(0, -52, 1.06), 0.11, 0.05, '#ffd24d', { rot: [38, 0, 0], mat: 'shiny' });
    k.cap(180, 14, 40, '#5a5279'); // a lighter saddle, so the back is not one dark blob
    k.tube([0, -0.45, -0.85], 0.09, 0.4, B2, { rot: [-40, 0, 0] }); // tail
    k.ball(tip([0, -0.45, -0.85], [-40, 0, 0], 0.42), 0.1, TAN, { seg: 8 });
  },

  kitsune(k) {
    const W = '#fff3de'; const R = '#e8404a'; const GOLD = '#ffd24d';
    k.body(W);
    k.mirror(() => {
      const er = [0, 0, -24];
      k.cone([0.5, 0.68, 0], 0.32, 0.62, W, { rot: er }); // ears
      k.cone(tip([0.5, 0.68, 0], er, 0.36), 0.14, 0.28, R, { rot: er });
      k.cone([0.51, 0.72, 0.1], 0.17, 0.32, '#ffb8b8', { rot: er });
      k.ball([0.42, -0.88, 0.5], [0.22, 0.16, 0.28], W);
      k.face(41, -3, 1.012, () => { dash(k, 0, 0.05, 0.17, 0.03, 78, R); dash(k, 0, -0.05, 0.14, 0.03, 100, R); }); // cheek marks
      k.face(21, 13, 1.0, () => k.stitch(-0.02, -0.02, 0.17, 0.028, 15, 80, R, { z: 0.03 })); // eye liner
    });
    for (let i = 0; i < 9; i++) { // nine tails in a fan
      const a = -104 + i * 26; const rot = [-14, 0, -a];
      const base = [Math.sin(a * D) * 0.45, -0.14 + Math.cos(a * D) * 0.45, -0.5];
      k.ball(tip(base, rot, 0.4), [0.23, 0.46, 0.2], W, { rot, seg: 12 });
      k.ball(tip(base, rot, 0.7), [0.17, 0.2, 0.15], R, { rot, seg: 10 });
    }
    k.face(0, 38, 1.0, () => k.group([0, 0, 0], null, [1, 1, 0.3], () => { // the mark on its forehead
      k.cone([0, 0, 0], 0.08, 0.17, R); k.cone([0, 0, 0], 0.08, 0.1, R, { rot: [0, 0, 180] });
    }));
    k.cap(0, -62, 28, R, { lift: 1.02 }); // bib and bell
    k.ball(k.at(0, -42, 1.06), 0.1, GOLD, { mat: 'shiny' });
    k.eyes('dot', { gap: 21, lat: 13, size: 0.11 });
    k.nose(INK, { lat: 1, size: 0.055 });
    k.mouth('cat', { lat: -7, size: 0.1 });
  },

  griffin(k) {
    const TAN = '#e6a94f'; const TAN2 = '#c4832f'; const W = '#fffaf0'; const BEAK = '#ffc21f'; const BR = '#8a5a2e';
    k.body(TAN);
    k.cap(0, 45, 68, W, { lift: 1.02 }); // eagle in front and on top
    for (let i = 0; i < 16; i++) { const [lo, la] = pt(0, 45, 69, i * 22.5 + 11); k.ball(k.at(lo, la, 0.96), 0.15, W, { seg: 8 }); } // feather ruff
    const br = [104, 0, 0];
    k.cone(k.at(0, 0, 0.95), 0.17, 0.26, BEAK, { rot: br, mat: 'shiny', r2: 0.45 }); // hooked beak
    k.cone(tip(k.at(0, 0, 0.95), br, 0.24), 0.08, 0.16, BEAK, { rot: [158, 0, 0], mat: 'shiny' });
    k.mirror(() => {
      k.cone([0.44, 0.8, 0.02], 0.17, 0.36, W, { rot: [0, 0, -30] }); // ear tufts
      featherWing(k, [0.8, 0.0, -0.3], [0, 30, 20], 0.86, [TAN2, TAN, W]);
      k.ball([0.42, -0.88, 0.5], [0.22, 0.16, 0.28], BEAK); // talons in front
      k.ball([0.5, -0.8, -0.5], [0.24, 0.2, 0.3], TAN2); // lion paws behind
    });
    const tr = [-52, 0, 18];
    k.tube([0, -0.6, -0.78], 0.06, 0.56, TAN, { rot: tr }); // lion tail
    k.ball(tip([0, -0.6, -0.78], tr, 0.66), [0.14, 0.18, 0.14], BR, { rot: tr, seg: 10 });
    k.eyes('angry', { gap: 22, lat: 14, size: 0.11 });
    k.blush('#ffab9a', { gap: 38, lat: -3, size: 0.13 });
  },

  pegasus(k) {
    const W = '#e1ebff'; const BL = '#5aa9f0'; const BL2 = '#8fd0ff'; const GOLD = '#ffd24d';
    k.body(W);
    k.mirror(() => {
      k.cone([0.5, 0.74, 0.05], 0.2, 0.4, W, { rot: [0, 0, -24] });
      k.cone([0.51, 0.77, 0.11], 0.11, 0.24, BL2, { rot: [0, 0, -24] });
      featherWing(k, [0.64, 0.2, -0.3], [0, 24, 34], 0.98, ['#f4f8ff', '#cfe0ff', BL2]); // big wings
      k.ball([0.42, -0.88, 0.5], [0.22, 0.16, 0.28], GOLD, { mat: 'shiny' }); // gold hooves
    });
    for (let i = 0; i < 6; i++) { // blue mane
      const f = (-22 + i * 26) * D;
      k.ball([(i % 2 ? 0.1 : -0.06), Math.cos(f) * 0.96, -Math.sin(f) * 0.96], [0.27, 0.2, 0.23], i % 2 ? BL2 : BL, { rot: [-(-22 + i * 26), 0, 0], seg: 10 });
    }
    k.ball([-0.2, 0.8, 0.46], [0.2, 0.13, 0.14], BL, { rot: [0, 0, 24], seg: 12 }); // forelock
    for (const [ry, c] of [[-22, BL], [0, BL2], [22, BL]]) k.tube([0, -0.5, -0.8], 0.1, 0.46, c, { rot: [-118, ry, 0] }); // tail
    k.eyes('big', { gap: 23, lat: 11, size: 0.125 });
    k.mouth('smile', { lat: -8, size: 0.1 });
    k.blush('#ffb0cc', { gap: 40, lat: -6 });
    sparkle(k, k.at(0, 36, 1.02), 0.1, GOLD, [-36, 0, 0]); // a gold star on its brow
  },

  kirin(k) {
    const J = '#6fd0b0'; const J2 = '#3aa98c'; const GOLD = '#f2c84b'; const GD = '#c4902a'; const CREAM = '#fff3cf'; const RED = '#e8504a';
    k.body(J);
    k.cap(0, -32, 27, CREAM, { lift: 1.02 }); // muzzle
    for (const [la, n, step] of [[46, 4, 40], [24, 8, 27], [2, 7, 29], [-20, 8, 27], [-42, 4, 40]]) for (let i = 0; i < n; i++) { // gold scales on its back and sides
      k.face(180 + (i - (n - 1) / 2) * step, la, 1.0, () => { k.ball([0, 0, 0], [0.15, 0.13, 0.035], GOLD, { mat: 'shiny', seg: 8 }); });
    }
    k.mirror(() => {
      const ar = [0, 0, -20]; const a0 = [0.32, 0.84, 0.08]; // antlers
      k.tube(a0, 0.07, 0.5, GOLD, { rot: ar, mat: 'shiny' });
      k.tube(tip(a0, ar, 0.2), 0.06, 0.24, GOLD, { rot: [0, 0, -74], mat: 'shiny' });
      k.tube(tip(a0, ar, 0.42), 0.05, 0.16, GOLD, { rot: [0, 0, 34], mat: 'shiny' });
      k.group([0.74, 0.5, 0.05], [0, 0, -58], [1, 1, 0.35], () => { k.cone([0, 0, 0], 0.18, 0.34, J); k.cone([0, 0.02, 0.1], 0.1, 0.22, CREAM); }); // ears
      k.ball([0.42, -0.88, 0.5], [0.22, 0.16, 0.28], GOLD, { mat: 'shiny' }); // hooves
      k.face(6, -24, 1.03, () => k.ball([0, 0, 0], [0.028, 0.038, 0.02], '#d9a86a', { seg: 8 }));
      k.tube(k.at(15, -27, 1.0), 0.026, 0.42, RED, { rot: [58, 46, -20] }); // dragon whiskers
    });
    for (const la of [84, 62, 40, 18]) spike(k, 180, la, 0.16, 0.3, '#ffe9a8', { tilt: 25 }); // mane down the back
    spike(k, 0, 80, 0.15, 0.26, '#ffe9a8', { tilt: 10 });
    k.ball(k.at(0, 35, 1.0), [0.075, 0.09, 0.05], RED, { mat: 'shiny', rot: [-35, 0, 0], seg: 10 }); // gem
    const tr = [-112, 0, 0];
    k.tube([0, -0.5, -0.8], 0.07, 0.2, J, { rot: tr });
    flame(k, tip([0, -0.5, -0.8], tr, 0.24), 0.14, 0.22, '#ffe9a8', tr, 'soft');
    k.eyes('big', { gap: 23, lat: 11, size: 0.12 });
    k.mouth('smile', { lat: -37, size: 0.08, r: 1.03 });
    k.blush('#ff9ab0', { gap: 42, lat: -8 });
  },

  hydra(k) {
    const T = '#3fc0b5'; const T2 = '#289a98'; const BELLY = '#cdf7e2'; const SP = '#ffb347';
    k.body(T);
    k.cap(0, -30, 44, BELLY);
    for (const la of [-12, -30, -48]) arcOn(k, 0, -90, 90 + la, 0.016, '#93dcc2', 52, 128, { r: 1.014 }); // belly seams
    const moods = ['sleepy', 'dot', 'happy', 'dot', 'angry'];
    for (let i = 0; i < 5; i++) { // five heads on short necks
      const a = (i - 2) * 37; const d = [Math.sin(a * D), Math.cos(a * D), 0.16];
      k.tube([d[0] * 0.8, d[1] * 0.8, d[2] * 0.8], 0.16, 0.22, T, { rot: [8, 0, -a] });
      k.group([d[0] * 1.13, d[1] * 1.13, d[2] * 1.13 + 0.02], [12 - Math.abs(a) * 0.1, a * 0.35, -a * 0.55], 0.33, () => {
        k.ball([0, 0, 0], 1, T, { seg: 16 });
        k.cone([0, 0.86, -0.25], 0.22, 0.34, SP, { rot: [-25, 0, 0] });
        miniEyes(k, 26, 12, 0.19, { style: moods[i] });
        if (i === 2) { k.face(0, -18, 1.0, () => { k.ball([0, 0, 0], [0.24, 0.18, 0.08], '#7a1f3a', { mat: 'shiny', seg: 8 }); k.ball([0, -0.08, 0.03], [0.14, 0.08, 0.07], '#ff7a9a', { seg: 8 }); }); }
        else k.face(0, -16, 1.01, () => k.stitch(0, 0.14, 0.24, 0.05, 215, 325, INK));
        k.mirror(() => k.face(42, -8, 1.0, () => k.ball([0, 0, 0], [0.16, 0.11, 0.03], '#ff9ac8', { seg: 8 })));
      });
    }
    k.mirror(() => {
      k.ball([0.42, -0.88, 0.5], [0.22, 0.16, 0.28], T2);
      k.ball([0.88, -0.3, 0.3], [0.2, 0.15, 0.18], T2, { rot: [0, 0, -30] });
    });
    for (const la of [50, 22, -6]) spike(k, 180, la, 0.14, 0.26, SP);
    const tr = [-106, 0, 0];
    k.cone([0, -0.5, -0.72], 0.32, 0.58, T, { rot: tr });
    k.cone(tip([0, -0.5, -0.72], tr, 0.46), 0.1, 0.2, SP, { rot: tr });
  },

  golddragon(k) {
    const G = '#f7c948'; const G2 = '#e3a52a'; const RED = '#e8404a'; const CORAL = '#ff8a5a'; const CREAM = '#fff3cf';
    // no plain ball: the long body lies in three coils, and the head rests on them in front
    k.ball([0, -0.58, 0], [0.88, 0.38, 0.88], G2, { rot: [5, 0, -4] });
    k.ball([0, -0.02, 0], [1.04, 0.4, 1.04], G, { rot: [-5, 0, 5] });
    k.ball([0, 0.52, -0.06], [0.84, 0.38, 0.84], G2, { rot: [6, 0, -3] });
    k.group([0, -0.02, 0], [-5, 0, 5], 1, () => { for (let i = 0; i < 8; i++) k.cone(k.at(72 + i * 31, 0, 0.98), 0.13, 0.24, RED, { rot: [90, 72 + i * 31, 0] }); }); // fins along the middle coil
    const tr = [-34, 160, -24]; const t0 = [-0.3, 0.66, -0.42]; // the tail comes out on top, behind
    k.cone(t0, 0.26, 0.62, G, { rot: tr });
    flame(k, tip(t0, tr, 0.52), 0.13, 0.28, RED, tr, 'soft');
    k.group([0, 0.2, 0.42], null, 0.7, () => { // the head
      k.ball([0, 0, 0], 1, G);
      k.cap(0, -30, 30, CREAM, { lift: 1.02 }); // muzzle
      k.mirror(() => {
        const ar = [0, 0, -20]; const a0 = [0.36, 0.84, 0.0]; // antlers
        k.tube(a0, 0.09, 0.56, CORAL, { rot: ar });
        k.tube(tip(a0, ar, 0.22), 0.075, 0.28, CORAL, { rot: [0, 0, -74] });
        k.tube(tip(a0, ar, 0.46), 0.065, 0.2, CORAL, { rot: [0, 0, 34] });
        for (const [y, rz, h] of [[0.4, -62, 0.5], [0.08, -90, 0.44], [-0.22, -118, 0.36]]) k.group([0.86, y, -0.05], [0, 20, rz], [1, 1, 0.3], () => k.cone([0, 0, 0], 0.24, h, RED)); // mane at its cheeks
        k.face(7, -22, 1.03, () => k.ball([0, 0, 0], [0.035, 0.045, 0.02], G2, { seg: 8 }));
        k.group([0.52, -0.3, 0.92], [90, 0, 0], 1, () => k.ring([0, 0, 0], 0.3, 0.04, RED, { arc: 170, rot: [0, 358, 0] })); // long whiskers, like a moustache
        k.ball([0.82, -0.3, 0.92], 0.075, '#ffd24d', { mat: 'shiny', seg: 8 });
        k.face(22, 29, 1.0, () => k.bar(0, 0, 0.24, 0.055, 66, RED, { z: 0.02 })); // brows
      });
      for (const [la, h] of [[84, 0.36], [118, 0.3], [150, 0.26]]) k.cone([0, Math.sin(la * D) * 0.94, Math.cos(la * D) * 0.94], 0.18, h, RED, { rot: [90 - la, 0, 0] }); // crest
      k.eyes('big', { gap: 22, lat: 12, size: 0.135 });
      k.mouth('fangs', { lat: -36, size: 0.12, r: 1.03 });
      k.blush('#ff9a7a', { gap: 41, lat: -8, size: 0.17 });
    });
    k.mirror(() => k.ball([0.34, -0.66, 0.74], [0.17, 0.15, 0.17], G, { seg: 12 })); // claws around the pearl
    k.ball([0, -0.62, 0.84], 0.24, '#dff7ff', { mat: 'shiny' }); // the flaming pearl
    flame(k, [0, -0.43, 0.88], 0.07, 0.2, '#ff8a2a', [14, 0, 0]);
    flame(k, [0.16, -0.5, 0.86], 0.05, 0.14, '#ffd24d', [14, 0, -40]);
    flame(k, [-0.16, -0.5, 0.86], 0.05, 0.14, '#ffd24d', [14, 0, 40]);
  },

  luckycat(k) {
    const W = '#fffdf8'; const RED = '#e8404a'; const GOLD = '#ffcf3f'; const PINK = '#ffb3c7';
    k.body(W);
    k.mirror(() => {
      k.cone([0.5, 0.72, 0], 0.3, 0.5, W, { rot: [0, 0, -22] });
      k.cone([0.51, 0.76, 0.09], 0.17, 0.3, RED, { rot: [0, 0, -22] });
      k.ball([0.42, -0.88, 0.5], [0.22, 0.16, 0.28], W);
      k.ball([0.42, -0.9, 0.73], [0.12, 0.09, 0.06], PINK, { seg: 10 });
    });
    k.tube([0.74, 0.1, 0.34], 0.2, 0.6, W, { rot: [0, 0, -10] }); // the paw that waves luck in
    k.ball([0.85, 0.74, 0.52], [0.1, 0.11, 0.06], PINK, { seg: 10 });
    for (const dx of [-0.11, 0, 0.11]) k.ball([0.86 + dx, 0.9 - Math.abs(dx) * 0.4, 0.5], 0.045, PINK, { seg: 8 });
    k.band(-24, -16, RED, { lift: 1.03 }); // collar and bell
    k.ball(k.at(20, -23, 1.08), 0.11, GOLD, { mat: 'shiny' });
    k.face(-10, -44, 1.07, () => { // the gold coin
      k.disc([0, 0, 0], [0.33, 0.44], 0.09, GOLD, { rot: [90, 0, 0], mat: 'shiny' });
      dash(k, 0, 0.02, 0.44, 0.04, 0, '#c98a1e', 0.055);
      for (const y of [0.17, -0.13]) dash(k, 0, y, 0.28, 0.035, 90, '#c98a1e', 0.055);
      sparkle(k, [0.2, 0.3, 0.08], 0.11, '#ffffff');
    });
    k.ball([-0.62, -0.42, 0.66], [0.2, 0.17, 0.18], W); // the paw that holds it
    k.ring([0, 1.26, 0], 0.46, 0.05, '#ffe680', { rot: [8, 0, 6], mat: 'glow' }); // halo
    k.cap(-125, 48, 22, '#ffb43f'); // calico spots
    k.cap(150, -8, 18, GOLD);
    k.ball([0, -0.5, -0.88], 0.2, W); // bobtail
    k.ball([0, -0.48, -1.0], 0.13, '#ffb43f', { seg: 10 });
    k.eyes('happy', { gap: 22, lat: 11, size: 0.13 });
    k.nose(RED, { lat: 1, size: 0.055 });
    k.mouth('cat', { lat: -7, size: 0.1 });
    whiskers(k, '#e3c98f', { lat: -4, gap: 38, len: 0.36 });
    k.blush('#ff8f8f', { gap: 40, lat: -8, size: 0.14 });
    sparkle(k, [-0.66, 1.0, 0.2], 0.11, '#fff6b0');
    return { finish: 'pearl' };
  },
};
