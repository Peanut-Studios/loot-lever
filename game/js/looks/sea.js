// DEEP SEA SNUGGLES: what each prize of this machine looks like. docs/PLUSH.md is the guide; the kit is ../plush.js.
// Look at `node tools/plush_sheet.mjs sea` (build/plush/sea.png) before calling a plush done.

const D = Math.PI / 180;
const INK = '#1b1420';

// The rot that points a cone or tube (their +y) straight out of the body at (lon, lat).
const out = (lon, lat) => [90 - lat, lon, 0];

// The [lon, lat] of the point `ang` degrees away from (lon0, lat0), in the direction `az` (0 = up, 90 = to its right seen from outside).
function around(lon0, lat0, ang, az) {
  const cl = Math.cos(lat0 * D); const sl = Math.sin(lat0 * D); const so = Math.sin(lon0 * D); const co = Math.cos(lon0 * D);
  const p = [so * cl, sl, co * cl]; const up = [-so * sl, cl, -co * sl]; const right = [co, 0, -so];
  const ca = Math.cos(ang * D); const sa = Math.sin(ang * D); const cz = Math.cos(az * D); const sz = Math.sin(az * D);
  const v = [0, 1, 2].map((i) => ca * p[i] + sa * (cz * up[i] + sz * right[i]));
  return [Math.atan2(v[0], v[2]) / D, Math.asin(Math.max(-1, Math.min(1, v[1]))) / D];
}

// An arm that leaves the body low at `lon`, rolls outward and curls back up against it. Both ends are inside the body.
function curl(k, lon, color, o = {}) {
  const R = o.R || 0.2; const r = o.r || 0.115;
  k.group([0, 0, 0], [0, lon, 0], 1, () => {
    k.ring([0, o.y == null ? -0.66 : o.y, o.h || 0.64], R, r, color, { arc: o.arc || 290, rot: [60, 0, -90] });
  });
}

// A fin: a flat oval with a darker rim showing around it.
function fin(k, pos, s, rot, color, rim) {
  if (rim) k.ball(pos, [s[0] * 0.6, s[1] * 1.13, s[2] * 1.13], rim, { rot });
  k.ball(pos, s, color, { rot });
}

// Tail flukes of a whale (both lobes) on a short stem at the back.
function flukes(k, color, y = -0.15, s = 1) {
  k.ball([0, y, -0.98], [0.2 * s, 0.17 * s, 0.3 * s], color);
  k.mirror(() => k.ball([0.27 * s, y + 0.2 * s, -1.17], [0.34 * s, 0.085 * s, 0.2 * s], color, { rot: [-28, -24, 14] }));
}

export const sea = {
  fish(k) {
    const org = '#ff8a2b'; const white = '#fffaf2'; const ink = '#33222e';
    k.body(org);
    for (const [a, b] of [[8, 25], [-46, -29]]) {
      k.band(a - 3, b + 3, ink, { rot: [90, 0, 0], lift: 1.012 });
      k.band(a, b, white, { rot: [90, 0, 0], lift: 1.02 });
    }
    fin(k, [0, 0.93, -0.12], [0.07, 0.3, 0.46], [-12, 0, 0], org, ink); // back fin
    fin(k, [0, 0.2, -1.12], [0.08, 0.36, 0.27], [22, 0, 0], org, ink); // tail, two lobes
    fin(k, [0, -0.2, -1.12], [0.08, 0.36, 0.27], [-22, 0, 0], org, ink);
    k.mirror(() => {
      fin(k, [0.97, -0.25, 0.12], [0.07, 0.24, 0.3], [20, 25, -40], org, ink); // side fins
      k.ball([0.2, -0.93, 0.1], [0.07, 0.2, 0.26], org, { rot: [0, 0, -20] }); // belly fins
    });
    k.eyes('big', { gap: 27, lat: 12, size: 0.13 });
    k.mouth('o', { lat: -8, size: 0.12 });
    k.blush('#ff6f6f', { gap: 42, lat: -7, size: 0.13 });
  },

  crab(k) {
    const red = '#f2503f'; const deep = '#d4382f'; const pale = '#ffd7c2';
    const s = [1.08, 0.9, 1];
    k.body(red, s);
    k.cap(0, -90, 52, pale, { s });
    k.mirror(() => {
      // eye stalks
      k.tube([0.3, 0.72, 0.3], 0.085, 0.3, deep);
      k.ball([0.3, 1.17, 0.32], 0.21, '#ffffff');
      k.ball([0.3, 1.17, 0.49], [0.11, 0.12, 0.06], INK, { mat: 'shiny' });
      k.ball([0.34, 1.22, 0.535], 0.035, '#ffffff', { mat: 'glow' });
      // claws
      k.ball([0.96, -0.02, 0.36], 0.18, deep);
      k.group([1.03, 0.3, 0.4], [0, 0, -20], 0.92, () => {
        k.ball([0, -0.08, 0], [0.24, 0.24, 0.2], red);
        k.ball([0.08, 0.16, 0], [0.16, 0.34, 0.16], red, { rot: [0, 0, -10] });
        k.ball([-0.15, 0.13, 0], [0.11, 0.25, 0.13], red, { rot: [0, 0, 30] });
      });
      // legs
      for (const lon of [96, 126, 156]) k.cone(k.at(lon, -36, 0.8), 0.13, 0.5, deep, { rot: out(lon, -34) });
    });
    k.mouth('smile', { lat: 2, size: 0.13 });
    k.blush('#ffb09a', { gap: 30, lat: 6, size: 0.15 });
  },

  star(k) {
    const pink = '#ff8fb3'; const pale = '#ffc6d8'; const s = [1, 1, 0.86];
    k.body(pink, s);
    k.cap(180, 0, 62, pale, { s }); // the pale underside
    for (let i = 0; i < 5; i++) {
      const a = i * 72; const x = Math.sin(a * D); const y = Math.cos(a * D);
      k.ball([x * 0.93, y * 0.93, 0], [0.35, 0.54, 0.32], pink, { rot: [0, 0, -a] });
      k.ball([x * 1.02, y * 1.02, 0.27], [0.1, 0.1, 0.05], pale);
      k.ball([x * 0.98, y * 0.98, -0.2], [0.24, 0.42, 0.14], pale, { rot: [0, 0, -a] });
    }
    k.eyes('dot', { gap: 21, lat: 11, r: 0.9 });
    k.mouth('open', { lat: -9, size: 0.12, r: 0.89 });
    k.blush('#ff5f8f', { gap: 36, lat: -6, r: 0.92 });
  },

  jelly(k) {
    const lilac = '#d9c6ff'; const deep = '#b596f2'; const pale = '#f4ecff';
    k.body(lilac, 1, { mat: 'shiny' });
    k.cap(0, -90, 46, deep, { mat: 'shiny' });
    for (const [lon, lat, w] of [[150, 55, 0.32], [-120, 40, 0.24], [100, 30, 0.2], [-40, 62, 0.22], [35, 50, 0.16]]) k.patch(lon, lat, w, w, pale, { out: 0.015, mat: 'shiny' });
    for (let i = 0; i < 10; i++) { // the frilly rim of the bell
      const a = i * 36 * D;
      k.ball([Math.sin(a) * 0.8, -0.6, Math.cos(a) * 0.8], [0.27, 0.19, 0.27], lilac, { mat: 'shiny' });
    }
    for (let i = 0; i < 6; i++) { // short wavy tentacles
      const lon = i * 60 + 30; const a = lon * D; const x = Math.sin(a) * 0.48; const z = Math.cos(a) * 0.48;
      k.group([x, -0.85, z], [0, lon, 0], 1, () => {
        k.tube([0, -0.3, 0.05], 0.085, 0.32, deep, { rot: [-18, 0, 0], mat: 'shiny' });
        k.tube([0, -0.56, 0], 0.075, 0.28, deep, { rot: [16, 0, 0], mat: 'shiny' });
      });
    }
    k.eyes('dot', { gap: 22, lat: 10 });
    k.mouth('smile', { lat: -8, size: 0.1 });
    k.blush('#ff9fd0', { gap: 37, lat: -6 });
  },

  octo(k) {
    const pur = '#a86bea'; const pale = '#f3c9ff';
    k.body(pur);
    k.cap(0, -90, 40, pale);
    for (let i = 0; i < 8; i++) curl(k, 22.5 + i * 45, pur);
    for (const [lon, lat, w] of [[150, 50, 0.3], [-130, 35, 0.22], [-160, 68, 0.18], [110, 25, 0.18]]) k.patch(lon, lat, w, w, '#c392f5', { out: 0.015 });
    k.eyes('big', { gap: 24, lat: 14, size: 0.125 });
    k.mouth('o', { lat: -7, size: 0.11 });
    k.blush('#ff8fd0', { gap: 40, lat: -5 });
  },

  turtle(k) {
    const green = '#9bdc7c'; const shell = '#3f9a63'; const scute = '#62bd78'; const pale = '#f6f1b5';
    const P = [180, 40]; const p = k.at(P[0], P[1]);
    k.body(green);
    k.cap(0, -90, 48, pale); // tummy
    k.ball(p.map((v) => v * 0.2), 0.95, shell); // the shell: a dome over the top and the back
    k.ring(p.map((v) => v * 0.345), 0.94, 0.07, pale, { rot: out(P[0], P[1]) });
    k.group(p.map((v) => v * 0.2), [0, 0, 0], 1, () => {
      k.patch(P[0], P[1], 0.5, 0.5, scute, { r: 0.95, out: 0.03 });
      for (let i = 0; i < 6; i++) { const [lon, lat] = around(P[0], P[1], 42, i * 60 + 30); k.patch(lon, lat, 0.4, 0.4, scute, { r: 0.95, out: 0.03 }); }
    });
    k.mirror(() => {
      k.ball([0.98, -0.42, 0.38], [0.42, 0.1, 0.22], green, { rot: [0, -25, -24] }); // front flippers
      k.ball([0.62, -0.68, -0.6], [0.26, 0.09, 0.17], green, { rot: [0, 40, -20] }); // back flippers
    });
    k.cone([0, -0.5, -0.8], 0.13, 0.3, green, { rot: [-100, 0, 0] }); // tail
    k.eyes('dot', { gap: 22, lat: 12 });
    k.mouth('smile', { lat: -8, size: 0.12 });
    k.blush('#ff9d9d', { gap: 37, lat: -5 });
  },

  puffer(k) {
    const yel = '#ffd95a'; const white = '#fffbe8'; const tip = '#f0a13a';
    k.body(yel);
    k.cap(0, -72, 56, white);
    const spikes = [[0, 90]];
    for (let i = 0; i < 6; i++) spikes.push([i * 60, 62]);
    for (const lon of [62, 100, 140, 180, 220, 260, 298]) spikes.push([lon, 30]);
    for (const lon of [68, 122, 180, 238, 292]) spikes.push([lon, 0]);
    for (const lon of [58, 98, 140, 180, 220, 262, 302]) spikes.push([lon, -30]);
    for (let i = 0; i < 6; i++) spikes.push([i * 60 + 30, -62]);
    for (const [lon, lat] of spikes) k.cone(k.at(lon, lat, 0.97), 0.075, 0.18, lat < -20 ? '#f3e6c0' : tip, { rot: out(lon, lat) });
    k.mirror(() => k.ball([0.98, -0.12, 0.05], [0.07, 0.2, 0.24], tip, { rot: [15, 20, -30] })); // fins
    k.ball([0, 0, -1.05], [0.06, 0.26, 0.2], tip); // tail
    k.eyes('big', { gap: 24, lat: 16, size: 0.14 });
    k.ring(k.at(0, -9, 1.0), 0.085, 0.04, '#ff8f8f', { rot: [81, 0, 0] }); // shocked lips
    k.mouth('o', { lat: -9, size: 0.13 });
    k.blush('#ff9d7a', { gap: 40, lat: -6 });
  },

  whale(k) {
    const blue = '#4f8fe6'; const deep = '#3d76cc'; const pale = '#e3f3ff'; const water = '#a8e6ff';
    k.body(blue);
    k.cap(0, -82, 62, pale, { lift: 1.015 }); // pale belly
    k.face(0, -48, 1.02, () => { for (const x of [-0.3, -0.15, 0, 0.15, 0.3]) k.bar(x, 0, 0.42 - Math.abs(x) * 0.5, 0.022, 0, '#b9d6f0'); });
    flukes(k, blue);
    k.mirror(() => k.ball([0.95, -0.42, 0.2], [0.3, 0.08, 0.2], deep, { rot: [0, -15, -32] })); // flippers
    // the spout
    k.tube([0, 0.9, 0], 0.09, 0.22, water, { mat: 'shiny' });
    k.ball([0, 1.36, 0], 0.11, water, { mat: 'shiny' });
    k.mirror(() => {
      k.tube([0.04, 1.08, 0], 0.07, 0.22, water, { rot: [0, 0, -50], mat: 'shiny' });
      k.ball([0.34, 1.16, 0], 0.09, water, { mat: 'shiny' });
    });
    k.eyes('dot', { gap: 30, lat: 6, size: 0.1 });
    k.mouth('smile', { lat: -10, size: 0.2 });
    k.blush('#ff9fc0', { gap: 43, lat: -9, size: 0.14 });
  },

  seal(k) {
    const white = '#f6faff'; const shade = '#d5e2f2'; const grey = '#8a93a8';
    k.body(white);
    k.mirror(() => {
      k.ball([0.12, -0.15, 0.93], [0.16, 0.13, 0.12], white); // whisker pads
      k.patch(21, 31, 0.1, 0.08, grey, { out: 0.02 }); // brow dots
      k.ball([0.88, -0.5, 0.36], [0.32, 0.09, 0.2], shade, { rot: [0, -20, -30] }); // flippers
      k.ball([0.22, -0.5, -1.0], [0.19, 0.08, 0.32], shade, { rot: [-25, 22, 0] }); // tail flippers
      for (const y of [-0.12, -0.18]) k.ball([0.15 + (y + 0.18), y, 1.04], 0.016, grey);
    });
    k.ball([0, -0.42, -0.9], [0.24, 0.2, 0.2], white);
    for (const [lon, lat, w] of [[160, 40, 0.3], [-140, 20, 0.22], [-170, 62, 0.2]]) k.patch(lon, lat, w, w * 0.8, shade, { out: 0.015 });
    k.eyes('big', { gap: 22, lat: 12, size: 0.135 });
    k.nose(INK, { lat: -4, size: 0.075, r: 1.03 });
    k.mouth('smile', { lat: -16, size: 0.07, r: 1.01 });
    k.whiskers(grey, { lat: -10, gap: 22, len: 0.34, r: 1.03 });
    k.blush('#ffb3c7', { gap: 40, lat: -7 });
  },

  narwhal(k) {
    const teal = '#3ec6c2'; const deep = '#2ba6ab'; const pale = '#eafffb'; const horn = '#fff1cf';
    k.body(teal);
    k.cap(0, -82, 60, pale, { lift: 1.015 });
    k.group(k.at(0, 60, 0.85), out(0, 60), 1, () => { // the horn, with a twist of gold around it
      k.cone([0, 0, 0], 0.155, 0.66, horn, { mat: 'shiny' });
      k.ball([0, 0.66, 0], 0.04, '#fff6c0', { mat: 'glow' });
      for (let i = 0; i < 4; i++) { const y = 0.08 + i * 0.13; k.ring([0, y, 0], 0.155 * (1 - y / 0.66) + 0.006, 0.022, '#ffc832', { rot: [20, 0, 0], mat: 'shiny' }); }
    });
    for (const [lon, lat, w] of [[150, 55, 0.2], [-130, 42, 0.16], [-165, 30, 0.14], [120, 28, 0.15], [-100, 60, 0.13], [175, 5, 0.16]]) k.patch(lon, lat, w, w, deep, { out: 0.015 });
    flukes(k, teal);
    k.mirror(() => k.ball([0.95, -0.42, 0.2], [0.28, 0.08, 0.19], deep, { rot: [0, -15, -32] }));
    k.eyes('big', { gap: 24, lat: 10, size: 0.12 });
    k.mouth('open', { lat: -8, size: 0.12 });
    k.blush('#ff9fc0', { gap: 40, lat: -7 });
  },

  kraken(k) {
    const red = '#a3223a'; const deep = '#7c152b'; const pale = '#ffb5bd'; const eye = '#ffe75c';
    k.body(red);
    k.cap(0, -90, 42, pale);
    for (const [lon, lat, w] of [[160, 45, 0.3], [-130, 28, 0.24], [-170, 68, 0.2]]) k.patch(lon, lat, w, w, '#c63a52', { out: 0.015 });
    // one big angry eye
    k.face(0, 13, 1.0, () => {
      k.ball([0, 0, -0.05], [0.36, 0.35, 0.13], eye, { mat: 'glow' });
      k.ball([0, -0.02, 0.03], [0.12, 0.24, 0.07], INK, { mat: 'shiny' });
      k.ball([0.07, 0.1, 0.09], 0.045, '#ffffff', { mat: 'glow' });
      k.mirror(() => k.bar(0.2, 0.3, 0.5, 0.11, -68, deep, { z: 0.06 }));
    });
    k.mouth('fangs', { lat: -22, size: 0.13 });
    k.blush('#ff6f7f', { gap: 34, lat: -14, size: 0.13 });
    // two big arms raised, the rest curled around
    k.mirror(() => {
      const path = [[0.78, -0.55, 0.3, 0.22], [1.02, -0.42, 0.33, 0.2], [1.2, -0.2, 0.35, 0.18], [1.27, 0.06, 0.36, 0.16], [1.24, 0.32, 0.36, 0.14], [1.12, 0.53, 0.35, 0.12], [0.96, 0.6, 0.34, 0.1], [0.86, 0.5, 0.34, 0.08]];
      for (const [x, y, z, r] of path) k.ball([x, y, z], r, red, { seg: 10 });
      for (const [x, y, z, r] of path.slice(2, 6)) k.ball([x - r * 0.55, y + r * 0.2, z + r * 0.6], r * 0.42, pale, { seg: 8 });
      for (const lon of [100, 148]) curl(k, lon, red, { R: 0.26, r: 0.15, h: 0.66, y: -0.6 });
      curl(k, 24, red, { R: 0.19, r: 0.12, h: 0.6, y: -0.72, arc: 270 });
    });
    // a tiny ship it caught
    k.group([-0.08, 0.9, 0.12], [8, 28, 12], 1.2, () => {
      k.ball([0, 0.05, 0], [0.3, 0.13, 0.13], '#8a5a34');
      k.box([0, 0.14, 0], [0.5, 0.07, 0.2], '#b9834d');
      k.tube([0, 0.12, 0], 0.025, 0.33, '#5a3a22');
      k.ball([0.01, 0.34, 0.03], [0.17, 0.13, 0.05], '#ffffff');
      k.box([-0.07, 0.46, 0], [0.13, 0.08, 0.02], '#ffd23e');
    });
  },

  pearl(k) {
    const R = 0.84; const pearl = '#fff3fb'; const shell = '#ff9ed0'; const inside = '#ffe1f0'; const rim = '#ff7fc0';
    k.body(pearl, R);
    // the clam: a bowl under the pearl and the lid standing open behind it
    k.ball([0, -0.62, 0.04], [1.1, 0.4, 1.0], shell);
    k.ball([0, -0.54, 0.04], [1.0, 0.36, 0.92], inside);
    for (let a = -100; a <= 100; a += 25) k.ball([Math.sin(a * D) * 1.02, -0.56, 0.04 + Math.cos(a * D) * 0.93], 0.15, rim);
    k.group([0, 0.28, -0.62], [-18, 0, 0], 1, () => {
      k.ball([0, 0, 0], [1.0, 0.85, 0.25], shell);
      k.ball([0, 0, 0.06], [0.9, 0.76, 0.22], inside);
      for (let a = -75; a <= 75; a += 25) k.ball([Math.sin(a * D) * 0.93, Math.cos(a * D) * 0.79, 0.02], 0.14, rim);
    });
    k.ball([0, -0.5, -0.85], [0.3, 0.2, 0.2], rim); // hinge
    // sparkles
    for (const [lon, lat, s] of [[-32, 44, 1], [38, 38, 0.6]]) {
      k.face(lon, lat, R + 0.01, () => { for (const a of [0, 90]) k.bar(0, 0, 0.2 * s, 0.035 * s, a, '#ffffff', { mat: 'glow' }); });
    }
    k.eyes('happy', { gap: 22, lat: 10, r: R, size: 0.1 });
    k.mouth('smile', { lat: -8, r: R, size: 0.09 });
    k.blush('#ff8fc0', { gap: 38, lat: -6, r: R, size: 0.13 });
    return { finish: 'pearl' };
  },
};
