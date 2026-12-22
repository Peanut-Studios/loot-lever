// FLUFFY FRIENDS: what each prize of this machine looks like. docs/PLUSH.md is the guide; the kit is ../plush.js.
// Look at `node tools/plush_sheet.mjs pets` (build/plush/pets.png) before calling a plush done.

export const pets = {
  bear(k) {
    k.body('#9a6238');
    k.cap(0, -8, 34, '#f0d9b5', { lift: 1.02 }); // muzzle and chin
    k.mirror(() => {
      k.ball([0.62, 0.78, 0], [0.3, 0.3, 0.2], '#9a6238');
      k.ball([0.62, 0.78, 0.1], [0.17, 0.17, 0.12], '#f0d9b5');
      k.ball([0.8, -0.35, 0.45], [0.2, 0.26, 0.2], '#8a5630'); // arms
      k.ball([0.42, -0.86, 0.5], [0.24, 0.18, 0.3], '#8a5630'); // feet
      k.ball([0.42, -0.88, 0.72], [0.13, 0.1, 0.06], '#f0d9b5');
    });
    k.eyes('dot', { gap: 21, lat: 14 });
    k.nose('#3a2418', { lat: 2, size: 0.09, r: 1.02 });
    k.mouth('smile', { lat: -10, r: 1.02, size: 0.11 });
    k.blush('#f2a07b');
  },
  kitty(k) {
    k.body('#fbf7f2');
    k.mirror(() => {
      k.cone([0.5, 0.72, 0], 0.3, 0.52, '#fbf7f2', { rot: [0, 0, -22] });
      k.cone([0.51, 0.76, 0.09], 0.17, 0.32, '#ffb3c7', { rot: [0, 0, -22] });
      k.ball([0.4, -0.88, 0.5], [0.22, 0.16, 0.28], '#f0e8df');
    });
    k.tube([-0.55, -0.6, -0.75], 0.11, 0.7, '#fbf7f2', { rot: [-40, 0, 25] }); // tail
    k.eyes('big', { gap: 23, lat: 12, size: 0.12 });
    k.nose('#ff8fa8', { lat: 0, size: 0.06 });
    k.mouth('cat', { lat: -8, size: 0.11 });
    k.whiskers('#d9cfc4', { lat: -4, gap: 38 });
    k.blush('#ffc2d1', { gap: 40, lat: -6 });
  },
};
