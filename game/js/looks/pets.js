// FLUFFY FRIENDS: what each prize of this machine looks like. docs/PLUSH.md is the guide; the kit is ../plush.js.
// Look at `node tools/plush_sheet.mjs pets` (build/plush/pets.png) before calling a plush done.

const D = Math.PI / 180;
const INK = '#1b1420';
const GOLD = '#ffc832';

// A flat pointy ear on the +x side (call it inside k.mirror): the outer cone, the inner ear showing in front, a tip colour.
// `tilt` leans it outward, `o.pitch` forward, `o.flat` is how thin it is front to back.
function ear(k, pos, w, h, tilt, outer, inner, o = {}) {
  k.group(pos, [o.pitch || 0, o.yaw || 0, -tilt], [1, 1, o.flat || 0.45], () => {
    k.cone([0, 0, 0], w, h, outer);
    if (inner) k.cone([0, h * 0.1, w * 0.42], w * 0.62, h * 0.6, inner);
    if (o.tip) k.cone([0, h * 0.6, 0], w * 0.44, h * 0.43, o.tip);
  });
}

// A round teddy ear with its inner patch (inside k.mirror).
function roundEar(k, outer, inner, o = {}) {
  const x = o.x || 0.62; const y = o.y || 0.78; const r = o.r || 0.3;
  k.ball([x, y, 0], [r, r, r * 0.66], outer);
  if (inner) k.ball([x, y, r * 0.36], [r * 0.57, r * 0.57, r * 0.4], inner);
}

// Sitting feet with a pad (inside k.mirror).
function feet(k, color, pad, x = 0.42) {
  k.ball([x, -0.86, 0.5], [0.24, 0.18, 0.3], color);
  if (pad) k.ball([x, -0.88, 0.72], [0.13, 0.1, 0.06], pad);
}

// A tiny crown: a gold band, five points with pearls, a red cushion and a gem in front.
function crown(k, pos, rot, s, gem = '#ff3d6a') {
  k.group(pos, rot, s, () => {
    k.ball([0, 0.1, 0], [0.25, 0.2, 0.25], '#d7263d');
    k.cone([0, 0, 0], 0.29, 0.2, GOLD, { r2: 1.1, mat: 'shiny' });
    k.ring([0, 0.02, 0], 0.3, 0.05, '#ffe27a', { mat: 'shiny' });
    for (let i = 0; i < 5; i++) {
      const a = (i * 72 + 36) * D; const x = Math.sin(a) * 0.29; const z = Math.cos(a) * 0.29;
      k.cone([x, 0.16, z], 0.1, 0.22, GOLD, { mat: 'shiny' });
      k.ball([x, 0.39, z], 0.05, '#fff6d8', { mat: 'shiny' });
    }
    k.ball([0, 0.11, 0.31], [0.07, 0.08, 0.05], gem, { mat: 'shiny' });
  });
}

export const pets = {
  bear(k) {
    const fur = '#9a6238'; const dark = '#8a5630'; const cream = '#f0d9b5';
    k.body(fur);
    k.cap(0, -8, 34, cream, { lift: 1.02 }); // muzzle and chin
    k.mirror(() => {
      roundEar(k, fur, cream);
      k.ball([0.8, -0.35, 0.45], [0.2, 0.26, 0.2], dark); // arms
      feet(k, dark, cream);
    });
    k.ball([0, -0.42, -0.93], 0.2, dark); // tail
    k.eyes('dot', { gap: 21, lat: 14 });
    k.nose('#3a2418', { lat: 2, size: 0.09, r: 1.02 });
    k.mouth('smile', { lat: -10, r: 1.02, size: 0.11 });
    k.blush('#f2a07b');
  },

  kitty(k) {
    const fur = '#fbf7f2'; const shade = '#f0e8df'; const pink = '#ffa3bb';
    k.body(fur);
    k.mirror(() => {
      ear(k, [0.5, 0.7, 0], 0.32, 0.56, 22, fur, pink);
      feet(k, shade, '#ffc2d1', 0.4);
    });
    k.tube([-0.5, -0.62, -0.72], 0.12, 0.5, fur, { rot: [-38, 0, 28] }); // tail
    k.ball([-0.74, -0.26, -1.0], 0.135, shade);
    k.band(-40, -31, '#ff5a6e', { lift: 1.02 }); // collar
    k.ball(k.at(0, -37, 1.06), 0.1, GOLD, { mat: 'shiny' }); // bell
    k.eyes('big', { gap: 23, lat: 12, size: 0.12 });
    k.nose('#ff8fa8', { lat: 0, size: 0.06 });
    k.mouth('cat', { lat: -8, size: 0.11 });
    k.whiskers('#d9cfc4', { lat: -4, gap: 38 });
    k.blush('#ffc2d1', { gap: 40, lat: -6 });
  },

  pup(k) {
    const tan = '#e8b877'; const brown = '#8b5a33'; const cream = '#fff3dc';
    k.body(tan);
    k.cap(0, -10, 29, cream, { lift: 1.02 }); // muzzle
    k.cap(-22, 15, 17, brown, { lift: 1.014 }); // a patch over one eye
    k.mirror(() => {
      k.ball([0.88, 0.28, 0.08], [0.17, 0.5, 0.32], brown, { rot: [0, 0, 14] }); // floppy ears
      feet(k, tan, cream);
    });
    k.tube([0, -0.5, -0.82], 0.11, 0.42, brown, { rot: [-50, 0, 0] }); // tail, wagging up
    k.eyes('dot', { gap: 22, lat: 15, size: 0.115, r: 1.01 });
    k.nose(INK, { lat: 3, size: 0.1, r: 1.02 });
    k.mouth('tongue', { lat: -9, r: 1.02, size: 0.13 });
    k.blush('#ff9d8a', { gap: 37, lat: -5 });
  },

  bunny(k) {
    const fur = '#ffdde8'; const inner = '#ff9fbb'; const white = '#fffafc';
    k.body(fur);
    k.cap(0, -12, 22, white, { lift: 1.015 }); // muzzle
    // one ear up
    k.ball([0.34, 1.06, -0.05], [0.18, 0.44, 0.11], fur, { rot: [0, 0, -8] });
    k.ball([0.35, 1.06, 0.03], [0.1, 0.32, 0.06], inner, { rot: [0, 0, -8] });
    // one ear flopped over
    k.ball([-0.34, 0.98, -0.05], [0.18, 0.34, 0.11], fur, { rot: [0, 0, 16] });
    k.ball([-0.66, 1.06, 0.0], [0.19, 0.36, 0.12], fur, { rot: [0, 0, 128] });
    k.ball([-0.7, 1.03, 0.08], [0.1, 0.25, 0.06], inner, { rot: [0, 0, 128] });
    k.mirror(() => {
      k.ball([0.42, -0.88, 0.52], [0.22, 0.16, 0.36], white); // long feet
      k.ball([0.42, -0.9, 0.8], [0.11, 0.09, 0.06], inner);
    });
    k.ball([0, -0.45, -0.93], 0.25, white); // cotton tail
    k.eyes('dot', { gap: 22, lat: 13 });
    k.nose('#ff7fa3', { lat: 1, size: 0.055, r: 1.015 });
    k.mouth('cat', { lat: -7, size: 0.09, r: 1.015 });
    k.box(k.at(0, -13, 1.02), [0.11, 0.1, 0.04], '#ffffff', { rot: [13, 0, 0] }); // teeth
    k.blush('#ff9fbb', { gap: 37, lat: -5 });
  },

  hamster(k) {
    const fur = '#f6ad5b'; const white = '#fff6e8'; const pink = '#ffa9b5';
    k.body(fur);
    k.cap(0, -52, 60, white, { lift: 1.015 }); // white tummy and chin
    k.patch(0, 32, 0.24, 0.5, white, { out: 0.02 }); // blaze
    k.patch(180, 30, 0.34, 0.9, '#d98a3d', { out: 0.03 }); // stripe down the back
    k.mirror(() => {
      k.ball([0.46, -0.2, 0.68], [0.42, 0.36, 0.36], white); // stuffed cheeks
      k.ball([0.52, 0.84, 0.02], [0.2, 0.2, 0.11], fur); // ears
      k.ball([0.52, 0.84, 0.08], [0.12, 0.12, 0.07], pink);
      k.ball([0.13, -0.6, 0.8], [0.1, 0.08, 0.08], pink); // paws
      k.ball([0.36, -0.92, 0.5], [0.17, 0.1, 0.2], pink); // feet
    });
    k.ball([0, -0.55, -0.9], 0.12, white); // tail
    k.eyes('dot', { gap: 19, lat: 16 });
    k.nose('#ff8fa8', { lat: 5, size: 0.05 });
    k.mouth('cat', { lat: -4, size: 0.08 });
    k.blush('#ff9db0', { gap: 36, lat: -11, r: 1.18, size: 0.14 });
  },

  duck(k) {
    const yel = '#ffd94f'; const wing = '#ffc530'; const org = '#ff8f2b';
    k.body(yel);
    k.ball([0, -0.03, 0.98], [0.27, 0.1, 0.22], org); // beak
    k.ball([0, -0.11, 0.94], [0.2, 0.07, 0.16], '#f07a1c');
    k.mirror(() => {
      k.ball([0.9, -0.12, -0.08], [0.15, 0.36, 0.48], wing, { rot: [18, 0, -12] }); // wings
      k.ball([0.36, -0.94, 0.48], [0.25, 0.08, 0.34], org); // feet
      k.tube([0.1, 0.9, -0.02], 0.065, 0.24, yel, { rot: [-18, 0, -32] }); // tuft
    });
    k.tube([0, 0.93, -0.05], 0.07, 0.3, yel, { rot: [-24, 0, 0] });
    k.cone([0, -0.3, -0.82], 0.32, 0.5, wing, { rot: [-62, 0, 0] }); // tail
    k.eyes('dot', { gap: 22, lat: 15 });
    k.blush('#ff9d7a', { gap: 38, lat: -2 });
  },

  piglet(k) {
    const pink = '#ffadc4'; const deep = '#f5809f'; const dark = '#c4506f';
    k.body(pink);
    k.ball([0, -0.04, 0.93], [0.31, 0.24, 0.22], '#ff93b0'); // snout
    k.mirror(() => {
      k.ball([0.11, -0.03, 1.13], [0.05, 0.08, 0.035], dark); // nostrils
      ear(k, [0.52, 0.72, 0.1], 0.3, 0.46, 30, deep, null, { pitch: 38, flat: 0.5 }); // ears folded forward
      k.ball([0.42, -0.88, 0.5], [0.2, 0.16, 0.26], deep); // trotters
      k.ball([0.42, -0.9, 0.7], [0.12, 0.09, 0.06], dark);
    });
    // curly tail
    k.group([0, -0.3, -0.98], [0, 32, 0], 1, () => {
      k.ring([0, 0, 0], 0.15, 0.055, deep, { rot: [90, 0, 0] });
      k.ring([0.05, 0.03, -0.1], 0.1, 0.05, deep, { rot: [90, 0, 0] });
      k.ball([0.05, 0.03, -0.16], 0.06, deep);
    });
    k.eyes('dot', { gap: 25, lat: 15 });
    k.mouth('smile', { lat: -21, size: 0.09 });
    k.blush('#ff6f9c', { gap: 40, lat: -6 });
  },

  panda(k) {
    const white = '#fdfbf7'; const black = '#2c2630';
    k.body(white);
    k.mirror(() => {
      roundEar(k, black, null, { r: 0.28 });
      k.patch(21, 12, 0.36, 0.47, black, { out: 0.02, turn: 24 }); // eye patches
      k.ball([0.8, -0.35, 0.45], [0.21, 0.27, 0.21], black); // arms
      feet(k, black, '#5a5260');
    });
    k.ball([0, -0.45, -0.93], 0.17, white); // tail
    // a bamboo stalk to chew on
    k.group(k.at(52, -40, 1.04), [10, 0, -12], 1, () => {
      for (let i = 0; i < 3; i++) {
        k.tube([0, i * 0.3, 0], 0.065, 0.27, i % 2 ? '#8fd45a' : '#7cc74a');
        k.ring([0, i * 0.3 + 0.29, 0], 0.07, 0.025, '#4f9a32');
      }
      k.ball([0.14, 0.86, 0], [0.2, 0.07, 0.05], '#5fb53c', { rot: [0, 0, 28] });
      k.ball([-0.12, 0.74, 0.02], [0.17, 0.06, 0.05], '#5fb53c', { rot: [0, 0, -34] });
    });
    k.eyes('dot', { gap: 21, lat: 12, size: 0.1, r: 1.025 });
    k.nose(black, { lat: 1, size: 0.075 });
    k.mouth('smile', { lat: -9, size: 0.1 });
    k.blush('#ffb3c7', { gap: 38, lat: -8 });
  },

  fox(k) {
    const org = '#f5822a'; const white = '#fff8ee'; const dark = '#4a2a1c';
    k.body(org);
    k.cap(0, -42, 52, white, { lift: 1.015 }); // white chin and chest
    k.mirror(() => {
      ear(k, [0.5, 0.68, 0], 0.34, 0.66, 20, org, white, { tip: dark });
      k.cone(k.at(54, -18, 0.86), 0.2, 0.3, white, { rot: [0, 0, -105] }); // cheek tufts
      feet(k, dark, null);
    });
    // big brush of a tail, curling up the side
    k.ball([-0.52, -0.5, -0.74], 0.3, org);
    k.ball([-0.86, -0.12, -0.72], [0.31, 0.46, 0.31], org, { rot: [0, 0, 18] });
    k.ball([-0.99, 0.3, -0.7], [0.24, 0.3, 0.24], white, { rot: [0, 0, 14] });
    k.eyes('big', { gap: 23, lat: 13, size: 0.115 });
    k.nose(INK, { lat: 1, size: 0.065, r: 1.015 });
    k.mouth('smile', { lat: -9, size: 0.1, r: 1.015 });
    k.blush('#ff9d7a', { gap: 38, lat: -6, r: 1.015 });
  },

  redpanda(k) {
    const rust = '#c9532b'; const dark = '#4a2218'; const white = '#fff6ea'; const cream = '#f6c98c';
    k.body(rust);
    k.cap(0, -90, 62, dark, { lift: 1.015 }); // dark tummy
    k.cap(0, -12, 25, white, { lift: 1.02 }); // muzzle
    k.mirror(() => {
      ear(k, [0.55, 0.66, 0], 0.36, 0.5, 30, white, rust, { flat: 0.5 });
      k.patch(21, 30, 0.2, 0.14, white, { out: 0.03, turn: 20 }); // white brows
      k.patch(41, -6, 0.3, 0.34, white, { out: 0.02 }); // white cheeks
      feet(k, dark, null);
      k.ball([0.27, -0.5, 0.86], [0.13, 0.11, 0.11], dark); // paws on the cup
    });
    // ringed tail, wrapped around its side
    [168, 138, 108, 78, 50].forEach((lon, i) => {
      k.ball(k.at(lon, -30 - i * 1.5, 1.1), 0.27 - i * 0.022, i % 2 ? cream : rust);
    });
    // a cup of chai
    k.group([0, -0.66, 0.84], [22, 0, 0], 1.45, () => {
      k.cone([0, 0, 0], 0.11, 0.2, '#ffffff', { r2: 1.5, mat: 'shiny' });
      k.disc([0, 0.19, 0], 0.145, 0.03, '#b9763f', { mat: 'shiny' });
      k.ring([0.17, 0.1, 0], 0.06, 0.02, '#ffffff', { rot: [90, 0, 0], mat: 'shiny' });
    });
    k.eyes('big', { gap: 21, lat: 13, size: 0.11 });
    k.nose(INK, { lat: -1, size: 0.07, r: 1.02 });
    k.mouth('cat', { lat: -11, size: 0.09, r: 1.02 });
    k.blush('#ff8f7a', { gap: 40, lat: -8, r: 1.03, size: 0.12 });
  },

  corgi(k) {
    const tan = '#f2a654'; const white = '#fffaf0'; const red = '#d7263d';
    k.body(tan);
    k.cap(0, -34, 48, white, { lift: 1.015 }); // white muzzle and chest
    k.patch(0, 26, 0.22, 0.6, white, { out: 0.025 }); // blaze
    k.mirror(() => {
      ear(k, [0.56, 0.6, 0], 0.4, 0.72, 28, tan, '#ffb9b4');
      k.ball([0.4, -0.9, 0.52], [0.2, 0.14, 0.24], white); // stubby feet
    });
    // the royal cape, with an ermine collar and a gold clasp
    k.cap(180, -38, 66, red, { lift: 1.05 });
    k.ball([0, -0.45, -0.58], [1.02, 0.62, 0.6], red);
    k.band(-9, 3, white, { rot: [32, 0, 0], lift: 1.06 });
    for (const lon of [-150, -110, -70, -35, 35, 70, 110, 150, 180]) {
      const p = k.at(lon, -3, 1.085); const c = Math.cos(32 * D); const s = Math.sin(32 * D);
      k.ball([p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c], 0.04, INK);
    }
    k.ball(k.at(0, -36, 1.09), 0.1, GOLD, { mat: 'shiny' });
    crown(k, [0, 0.93, 0.08], [8, 0, -10], 0.95);
    k.eyes('big', { gap: 22, lat: 12, size: 0.115 });
    k.nose(INK, { lat: 1, size: 0.08, r: 1.015 });
    k.mouth('tongue', { lat: -10, size: 0.12, r: 1.015 });
    k.blush('#ff9d8a', { gap: 38, lat: -6, r: 1.015 });
  },

  goldbear(k) {
    const gold = '#ffc93c'; const deep = '#f0a81e'; const pale = '#fff0b0';
    k.body(gold);
    k.cap(0, -8, 34, pale, { lift: 1.02 });
    k.mirror(() => {
      roundEar(k, gold, pale);
      k.ball([0.8, -0.35, 0.45], [0.2, 0.26, 0.2], deep);
      feet(k, deep, pale);
      // gem eyes: a glowing cut stone in a dark setting
      k.face(21, 14, 1.0, () => {
        k.disc([0, 0, 0.02], 0.15, 0.05, '#8a5a00', { rot: [90, 0, 0], mat: 'shiny' });
        k.ball([0, 0, 0.03], [0.12, 0.13, 0.08], '#3fe0ff', { mat: 'glow' });
        k.bar(0.03, 0.03, 0.13, 0.022, 0, '#ffffff', { z: 0.1, mat: 'glow' });
        k.bar(0.03, 0.03, 0.13, 0.022, 90, '#ffffff', { z: 0.1, mat: 'glow' });
      });
    });
    k.ball([0, -0.42, -0.93], 0.2, deep);
    k.band(-31, -25, '#fff0b0', { lift: 1.02 }); // a gold collar with a glowing heart gem
    k.group(k.at(0, -40, 1.03), [40, 0, 0], [1.25, 1.25, 0.5], () => {
      k.mirror(() => k.ball([0.075, 0.05, 0], 0.1, '#ff4d8d', { mat: 'glow' }));
      k.cone([0, 0.03, 0], 0.165, 0.2, '#ff4d8d', { rot: [0, 0, 180], mat: 'glow' });
    });
    k.nose('#d7263d', { lat: 2, size: 0.09, r: 1.02 });
    k.mouth('smile', { lat: -10, r: 1.02, size: 0.11, color: '#7a4a00' });
    k.blush('#ff9d5c');
    return { finish: 'gold' };
  },
};
