// MIDNIGHT SNACKS: what each prize of this machine looks like. docs/PLUSH.md is the guide; the kit is ../plush.js.
// Look at `node tools/plush_sheet.mjs snack` (build/plush/snack.png) before calling a plush done.

const D = Math.PI / 180;
const INK = '#1b1420';
const GOLD = '#ffc832';

// The rot that points a cone or tube (their +y) straight out of the body at (lon, lat).
const out = (lon, lat) => [90 - lat, lon, 0];

// A face on a flat or odd surface: `pos` is where its middle is, `rot` turns it (z points out of the surface).
// eyes: style, half the distance between them, how far above the middle, size. mouth: style, how far below, size.
function flatFace(k, pos, rot, o) {
  k.group(pos, rot, 1, () => {
    k.mirror(() => {
      k.group([o.gap, o.up, 0], [0, 0, 0], 1, () => k.eye(o.eyes || 'dot', 0, 0, o.size || 0.11, INK, 0.001));
      if (o.blush) k.ball([o.gap * 1.75, o.up - 0.17, 0], [0.13, 0.085, 0.02], o.blush);
    });
    if (o.mouth) k.group([0, -o.down, 0], [0, 0, 0], 1, () => k.mouth(o.mouth, { lat: 0, r: 0.001, size: o.msize || 0.1 }));
  });
}

// A tiny crown: a gold band, five points with pearls, a red cushion and a gem in front.
function crown(k, pos, rot, s, gem = '#ff3d6a') {
  k.group(pos, rot, s, () => {
    k.ball([0, 0.1, 0], [0.25, 0.2, 0.25], '#d7263d', { mat: 'shiny' });
    k.cone([0, 0, 0], 0.29, 0.2, GOLD, { r2: 1.1, mat: 'shiny' });
    k.ring([0, 0.02, 0], 0.3, 0.05, '#ffe27a', { mat: 'shiny' });
    for (let i = 0; i < 5; i++) {
      const a = (i * 72 + 36) * D; const x = Math.sin(a) * 0.29; const z = Math.cos(a) * 0.29;
      k.cone([x, 0.16, z], 0.1, 0.22, GOLD, { mat: 'shiny' });
      k.ball([x, 0.39, z], 0.05, '#fff6d8', { mat: 'shiny' });
    }
    k.ball([0, 0.11, 0.31], [0.07, 0.08, 0.05], gem, { mat: 'glow' });
  });
}

// A four-point sparkle sewn on the body.
function sparkle(k, lon, lat, r, s, color = '#ffffff') {
  k.face(lon, lat, r, () => { for (const a of [0, 90]) k.bar(0, 0, 0.22 * s, 0.04 * s, a, color, { mat: 'glow' }); });
}

export const snack = {
  mochi(k) {
    const pink = '#ffc0d3'; const dust = '#fff7fa'; const s = [1.1, 0.86, 1.07];
    k.body(pink, s);
    k.mirror(() => k.ball([0.5, -0.42, 0.05], [0.66, 0.46, 0.9], pink)); // it sags where it sits
    k.cap(0, 90, 30, dust, { s }); // dusted with rice flour
    for (const [lon, lat, w] of [[20, 52, 0.2], [80, 48, 0.16], [140, 50, 0.22], [200, 46, 0.15], [255, 52, 0.2], [310, 47, 0.17], [50, 34, 0.1], [170, 32, 0.12], [285, 33, 0.1], [-20, 40, 0.09]]) {
      k.patch(lon, lat, w, w, dust, { out: 0.012, r: lat > 45 ? 0.93 : 0.99 });
    }
    k.eyes('sleepy', { gap: 22, lat: 7, r: 1.075, size: 0.12 });
    k.mouth('smile', { lat: -7, r: 1.07, size: 0.075 });
    k.blush('#ff7fa6', { gap: 38, lat: -6, r: 1.085, size: 0.17 });
  },

  onigiri(k) {
    const rice = '#fffdf6'; const nori = '#27362c';
    k.body(rice);
    k.ball([0, 0.56, 0], [0.62, 0.7, 0.72], rice); // the three corners of the triangle
    k.mirror(() => k.ball([0.56, -0.47, 0], [0.62, 0.54, 0.8], rice));
    k.band(-24, 24, nori, { rot: [0, 0, 90], lift: 1.03 }); // the seaweed goes under it
    k.cap(0, 90, 104, rice, { lift: 1.045 }); // rice above the seaweed
    for (const [lon, lat] of [[-50, 40], [60, 55], [150, 30], [-140, 50], [100, 5], [-100, 10], [180, 60]]) k.ball(k.at(lon, lat, 1.04), [0.07, 0.04, 0.04], '#ffffff', { rot: [0, lon, lat * 3] });
    k.eyes('dot', { gap: 21, lat: 14, r: 1.045 });
    k.mouth('smile', { lat: -3, r: 1.045, size: 0.1 });
    k.blush('#ff8fa8', { gap: 37, lat: 0, r: 1.045, size: 0.17 });
  },

  donut(k) {
    const dough = '#e9b26c'; const icing = '#ff8fbe'; const R = 0.6;
    k.group([0, 0, 0], [-14, 0, 0], [1, 1, 1.25], () => {
      k.ring([0, 0, 0], R, 0.44, dough, { rot: [90, 0, 0] });
      k.ring([0, 0, 0.1], R, 0.4, icing, { rot: [90, 0, 0] });
      for (const [a, s] of [[20, 0.17], [75, 0.14], [130, 0.18], [185, 0.13], [235, 0.17], [290, 0.14], [335, 0.16]]) { // drips
        k.ball([Math.sin(a * D) * 0.97, Math.cos(a * D) * 0.97, 0.1], [s, s, 0.14], icing, { rot: [0, 0, -a] });
      }
      const colors = ['#fff275', '#7fe3ff', '#ffffff', '#a4f06a', '#ffb347'];
      [[8, 0.06], [38, -0.12], [62, 0.1], [95, -0.05], [-22, -0.1], [-52, 0.08], [-84, -0.08], [-110, 0.07], [122, 0.1], [-128, -0.1]].forEach(([a, d], i) => {
        const rr = R + d; const z = 0.1 + Math.sqrt(0.4 * 0.4 - d * d);
        k.bar(Math.sin(a * D) * rr, Math.cos(a * D) * rr, 0.13, 0.036, a * 2.3 + i * 50, colors[i % 5], { z });
      });
      flatFace(k, [0, -0.56, 0.5], [0, 0, 0], { gap: 0.31, up: 0.1, down: 0.09, eyes: 'dot', mouth: 'smile', size: 0.1, msize: 0.085 });
    });
  },

  egg(k) {
    const yolk = '#ffbe2e'; const white = '#fffdf6'; const R = 0.86;
    k.body(yolk, R);
    // the white: a wobbly flat blob, tipped up so it shows from the front too
    k.group([0, -0.12, -0.18], [46, 0, 0], 1, () => {
      k.ball([0, 0, 0], [1.2, 0.26, 1.18], white);
      for (const [a, d, s] of [[10, 0.95, 0.4], [70, 0.92, 0.46], [128, 0.98, 0.36], [185, 0.9, 0.44], [240, 0.96, 0.4], [300, 0.9, 0.46]]) {
        k.ball([Math.sin(a * D) * d, 0, Math.cos(a * D) * d], [s, 0.22, s], white);
      }
    });
    k.patch(-28, 46, 0.26, 0.16, '#fff3c4', { r: R, out: 0.012, turn: 30, mat: 'glow' }); // the shine on the yolk
    k.eyes('dot', { gap: 22, lat: 10, r: R, size: 0.1 });
    k.mouth('open', { lat: -8, r: R, size: 0.1 });
    k.blush('#ff8f5c', { gap: 38, lat: -6, r: R, size: 0.14 });
  },

  dumpling(k) {
    const dough = '#fff3da'; const fold = '#f6e2bd'; const fried = '#e8ae66'; const s = [1.1, 0.9, 0.94];
    k.body(dough, s);
    k.cap(0, -90, 54, fried, { s });
    k.cap(0, -90, 36, '#d6934a', { s, lift: 1.02 }); // pan-fried underneath
    for (let i = -5; i <= 5; i++) { // the pleated seam over the top
      const a = i * 13.5 * D;
      k.ball([Math.sin(a) * 1.1, Math.cos(a) * 0.92, 0], [0.12, 0.22, 0.15], i % 2 ? fold : dough, { rot: [0, 30, -i * 13.5] });
    }
    k.mirror(() => {
      k.ball([1.02, 0.12, 0], [0.26, 0.19, 0.2], dough); // the pinched ends
      // smug half-closed eyes
      k.face(21, 11, 1.0, () => {
        k.ball([0, 0, 0], [0.11, 0.12, 0.075], INK, { mat: 'shiny' });
        k.ball([0.035, -0.02, 0.06], 0.03, '#ffffff', { mat: 'glow' });
        k.bar(0, 0.085, 0.28, 0.1, 90, dough, { z: 0.04 });
        k.bar(0, 0.012, 0.27, 0.028, 90, INK, { z: 0.075 });
      });
    });
    k.face(4, -8, 1.012, () => k.stitch(0, 0.07, 0.1, 0.022, 215, 330, INK)); // a smirk
    k.blush('#ff9d8a', { gap: 38, lat: -7 });
  },

  toast(k) {
    const crust = '#b9773a'; const crumb = '#f9e2ae'; const toasted = '#f0c078'; const butter = '#ffe35a';
    k.body(toasted, [0.9, 0.9, 0.98]); // the soft middle, bulging out of both sides of the slice
    k.box([0, -0.14, 0], [1.96, 1.72, 0.74], crust);
    k.box([0, -0.14, 0], [1.76, 1.52, 0.8], crumb);
    k.mirror(() => {
      k.ball([0.52, 0.72, 0], [0.56, 0.46, 0.37], crust); // the two bumps of the top
      k.ball([0.51, 0.7, 0], [0.46, 0.37, 0.4], crumb);
    });
    // a pat of butter, melting
    k.patch(0, 50, 0.6, 0.5, '#fff0a0', { r: 0.93, out: 0.03 });
    k.box(k.at(0, 50, 0.99), [0.36, 0.14, 0.34], butter, { rot: [40, 12, 0], mat: 'shiny' });
    k.eyes('dot', { gap: 22, lat: 8, r: 0.97 });
    k.mouth('smile', { lat: -10, r: 0.96, size: 0.11 });
    k.blush('#ff8f6a', { gap: 37, lat: -8, r: 0.965 });
  },

  peach(k) {
    const peach = '#ffb78c'; const leaf = '#6cc45a';
    k.body(peach);
    k.cap(0, 90, 68, '#ffa88f', { lift: 1.006 });
    k.cap(0, 90, 50, '#ff9a94', { lift: 1.012 });
    k.cap(0, 90, 32, '#ff8c9a', { lift: 1.018 }); // riper at the top
    k.ring([0, 0, 0], 0.99, 0.035, '#f27f7c', { arc: 215, rot: [-32, 180, 90] }); // the cleft, over the top and down the back
    k.tube([0, 0.93, 0], 0.05, 0.2, '#7a5230');
    k.ball([0.28, 1.08, 0.02], [0.32, 0.06, 0.17], leaf, { rot: [0, 10, 22] });
    k.ball([-0.22, 1.05, -0.03], [0.24, 0.05, 0.13], '#58b04a', { rot: [0, -15, -30] });
    k.eyes('dot', { gap: 22, lat: 10 });
    k.mouth('smile', { lat: -8, size: 0.1 });
    k.blush('#ff6f8f', { gap: 38, lat: -6, size: 0.19 });
  },

  boba(k) {
    const tea = '#e6bd8e'; const pearl = '#4a2b22'; const lid = '#f2fbff'; const pink = '#ff7fb0';
    k.body(tea);
    k.band(30, 50, '#fff3e0'); // milk foam
    k.cap(0, 90, 41, lid, { mat: 'shiny', lift: 1.03 }); // the dome lid
    k.ring([0, 0.775, 0], 0.69, 0.065, pink, { mat: 'shiny' });
    for (const lon of [0, 36, 72, 108, 144, 180, 216, 252, 288, 324]) k.ball(k.at(lon, lon % 72 ? -36 : -44, 0.95), 0.14, pearl, { mat: 'shiny', seg: 10 });
    for (const lon of [18, 70, 125, 180, 235, 290, 342]) k.ball(k.at(lon, -60, 0.95), 0.14, pearl, { mat: 'shiny', seg: 10 });
    for (const lon of [0, 120, 240]) k.ball(k.at(lon, -80, 0.95), 0.14, pearl, { mat: 'shiny', seg: 10 });
    // the fat straw
    k.group([0.22, 0.78, -0.05], [-8, 0, -22], 1, () => {
      k.tube([0, 0, 0], 0.11, 0.6, pink);
      for (const y of [0.28, 0.44, 0.6]) k.ring([0, y, 0], 0.112, 0.03, '#ffffff');
    });
    k.eyes('happy', { gap: 22, lat: 10, size: 0.12 });
    k.mouth('open', { lat: -8, size: 0.11 });
    k.blush('#ff8f8f', { gap: 38, lat: -7 });
  },

  sushi(k) {
    const rice = '#fffdf7'; const salmon = '#ff8a5c'; const fat = '#ffd9c2'; const s = [0.96, 0.92, 1.04];
    k.body(rice, s);
    k.ball([0, 0.6, 0], [0.8, 0.5, 1.2], salmon); // the fish, tucked over it like a blanket
    for (const z of [-0.84, -0.48, -0.12, 0.24, 0.6, 0.93]) {
      const f = Math.sqrt(1 - (z * z) / 1.44);
      k.ball([0, 0.6, z], [0.8 * f + 0.012, 0.5 * f + 0.012, 0.04], fat, { rot: [0, 24, 0] });
    }
    k.eyes('dot', { gap: 22, lat: 4, r: 1.03 });
    k.mouth('smile', { lat: -12, r: 1.02, size: 0.1 });
    k.blush('#ff9d8a', { gap: 38, lat: -11, r: 1.02 });
  },

  cake(k) {
    const sponge = '#ffe1a0'; const cream = '#fffaf2'; const icing = '#ffa3c4'; const berry = '#f0364f';
    const A = 26; const ca = Math.cos(A * D); const sa = Math.sin(A * D); const TIP = 1.15; const LEN = 2.0;
    // One layer of the slice (tip at +z, the round side at -z): two wall slabs and two fillers between them.
    const layer = (y0, y1, color, grow = 0, fill = true) => {
      const h = y1 - y0; const y = (y0 + y1) / 2; const t = 0.5;
      k.mirror(() => k.box([LEN / 2 * sa / ca - ca * (t / 2 - grow), y, TIP - LEN / 2 - sa * (t / 2 - grow)], [t, h, LEN / ca + grow * 2], color, { rot: [0, -A, 0] }));
      k.box([0, y, -0.6 - grow / 2], [1.75 + grow * 2, h, 0.5 + grow], color);
      if (fill) k.box([0, y, -0.1], [0.95, h, 0.8], color);
    };
    k.group([-0.08, 0, 0], [0, A - 90, 0], 1, () => {
      layer(-0.8, 0.02, sponge);
      layer(-0.04, 0.14, cream, 0.035, false);
      layer(0.08, 0.4, sponge, 0, false);
      layer(0.34, 0.58, icing, 0.045);
      k.mirror(() => { // icing running down the cut sides
        for (const [u, s] of [[0.24, 0.1], [0.47, 0.14], [0.68, 0.09], [0.86, 0.13]]) {
          k.ball([LEN * u * sa / ca + ca * 0.03, 0.36, TIP - LEN * u + sa * 0.03], [0.07, s * 1.5, s], icing, { rot: [0, -A, 0] });
        }
        k.ball([0.5, 0.62, -0.62], [0.2, 0.17, 0.2], cream); // cream puffs along the back
      });
      k.ball([0, 0.62, -0.68], [0.2, 0.17, 0.2], cream);
      // strawberry
      k.ball([0, 0.6, -0.2], [0.3, 0.1, 0.3], cream);
      k.ball([0, 0.78, -0.2], [0.2, 0.17, 0.2], berry, { mat: 'shiny' });
      k.cone([0, 0.8, -0.2], 0.185, 0.28, berry, { mat: 'shiny' });
      for (const a of [0, 90, 180, 270]) k.ball([Math.sin(a * D) * 0.15, 0.86, -0.2 + Math.cos(a * D) * 0.15], 0.022, '#ffe27a');
      // candle
      k.tube([0, 0.56, 0.42], 0.055, 0.34, '#7fd6ff');
      for (const y of [0.66, 0.8]) k.ring([0, y, 0.42], 0.056, 0.02, '#ffffff', { rot: [25, 0, 0] });
      k.ball([0, 1.07, 0.42], [0.07, 0.11, 0.07], '#ffb02e', { mat: 'glow' });
      k.ball([0, 1.05, 0.42], [0.04, 0.06, 0.04], '#fff6b0', { mat: 'glow' });
      // the face, on the cut side that looks at you
      const u = 0.5;
      flatFace(k, [LEN * u * sa / ca + ca * 0.012, -0.36, TIP - LEN * u + sa * 0.012], [0, 90 - A, 0], { gap: 0.27, up: 0.08, down: 0.1, eyes: 'big', mouth: 'open', size: 0.11, msize: 0.09, blush: '#ff9d8a' });
    });
  },

  ramen(k) {
    const bowl = '#dc3d3a'; const rim = '#fff1d0'; const soup = '#f6c765'; const noodle = '#ffeaa5'; const nori = '#24382c'; const steam = '#f4fbff';
    k.body(bowl);
    k.band(9, 25, rim, { lift: 1.012 }); // the pattern band under the rim
    k.band(15, 19, bowl, { lift: 1.02 });
    k.cap(0, 90, 62, soup); // an overfull dome of soup and noodles
    k.ring([0, 0.47, 0], 0.93, 0.075, '#ffd23e', { mat: 'shiny' });
    for (const [lon, lat, ang, arc, turn] of [[20, 72, 26, 290, 0], [150, 60, 22, 300, 90], [-110, 58, 24, 280, 40], [80, 50, 16, 300, 0], [-170, 78, 30, 240, 200]]) {
      const p = k.at(lon, lat, Math.cos(ang * D) * 1.0);
      k.group(p, out(lon, lat), 1, () => k.ring([0, 0, 0], Math.sin(ang * D) * 1.02, 0.05, noodle, { arc, rot: [0, turn, 0] }));
    }
    // toppings: half an egg, a narutomaki, pork, seaweed, spring onion
    k.patch(-34, 50, 0.46, 0.54, '#ffffff', { out: 0.09 });
    k.patch(-34, 50, 0.25, 0.27, '#ffb02e', { out: 0.12, mat: 'shiny' });
    k.patch(32, 46, 0.44, 0.44, '#ffffff', { out: 0.08 });
    k.face(32, 46, 1.09, () => k.stitch(0.01, 0, 0.09, 0.034, 30, 330, '#ff6fa5'));
    k.patch(118, 55, 0.5, 0.42, '#c98f62', { out: 0.07 });
    k.box([0.22, 0.98, -0.5], [0.62, 0.66, 0.06], nori, { rot: [-14, 14, 6] });
    for (const [lon, lat] of [[0, 70], [-78, 58], [72, 72], [-140, 52], [170, 42], [-10, 40]]) k.disc(k.at(lon, lat, 1.03), 0.055, 0.03, '#7fd45a', { rot: out(lon, lat) });
    // chopsticks, resting in the bowl
    for (const dx of [0, 0.12]) k.tube([-0.12 + dx, 0.74, 0.12], 0.04, 0.82, '#8a5a30', { rot: [-24, 0, 50] });
    // steam: two wisps
    for (const [x, z, f] of [[-0.1, -0.15, 1], [0.36, 0.15, -1]]) {
      k.group([x, 0.96, z], [0, 20 * f, 0], [f, 1, 1], () => {
        k.stitch(0, 0.12, 0.115, 0.05, -90, 90, steam);
        k.stitch(0, 0.35, 0.115, 0.05, 90, 270, steam);
        k.ball([0, 0.465, 0], 0.05, steam, { seg: 8 });
        k.ball([0, 0.005, 0], 0.05, steam, { seg: 8 });
      });
    }
    k.eyes('dot', { gap: 22, lat: -5, size: 0.12 });
    k.mouth('open', { lat: -23, size: 0.11 });
    k.blush('#ffb09a', { gap: 38, lat: -21 });
  },

  goldegg(k) {
    const gold = '#ffcf40'; const deep = '#f0a41c'; const s = [0.93, 1, 0.93];
    k.body(gold, s);
    k.ball([0, 0.27, 0], [0.8, 0.9, 0.8], gold); // the pointed end of the egg
    k.ring([0, 0.5, 0], 0.795, 0.04, deep);
    k.band(-43, -31, deep, { s, lift: 1.02 }); // a jewelled belt
    for (let i = 0; i < 10; i++) k.ball(k.at(i * 36 + 18, -37, 0.95), [0.075, 0.075, 0.075], i % 2 ? '#3fe0ff' : '#ff4d8d', { mat: 'glow' });
    crown(k, [0, 1.1, 0], [0, 0, -9], 0.78, '#3fe0ff');
    sparkle(k, -34, 44, 0.98, 1, '#fffbe0');
    sparkle(k, 42, 30, 0.97, 0.6, '#fffbe0');
    sparkle(k, 160, 35, 0.98, 0.9, '#fffbe0');
    sparkle(k, -120, 10, 0.96, 0.7, '#fffbe0');
    k.eyes('happy', { gap: 22, lat: 8, r: 0.945, size: 0.12, color: '#6b3d00' });
    k.mouth('smile', { lat: -8, r: 0.94, size: 0.1, color: '#6b3d00' });
    k.blush('#ff8f5c', { gap: 38, lat: -7, r: 0.945 });
    return { finish: 'gold' };
  },
};
