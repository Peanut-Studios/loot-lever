// Pictures of the 3D machine in every state, to look at after a scene change, plus its cost:
//   node tools/scene_shots.mjs [name ...]     (no names: everything; names pick shots, e.g. "machine_0 top grab")
// Writes build/scene/<name>.png and prints draw calls, triangles and whether the scene goes idle.
// It drives tools/scene_demo.html (the machine without the page) with time moved by hand, so the
// pictures do not depend on how fast this computer draws (a build machine has no GPU).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
import { MACHINES } from '../game/js/data.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = 'build/scene';
const want = process.argv.slice(2);
const wanted = (name) => !want.length || want.some((w) => name.startsWith(w) || w.startsWith(name));
fs.mkdirSync(OUT, { recursive: true });
if (!want.length) for (const f of fs.readdirSync(OUT)) if (f.endsWith('.png')) fs.unlinkSync(`${OUT}/${f}`); // old pictures

const server = await serve('.');
const url = `http://127.0.0.1:${server.address().port}/tools/scene_demo.html`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = false;
const fail = (what) => { console.error(`FAIL ${what}`); failed = true; };

async function open(w, h, query = 'manual=1&seed=7') {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => fail(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') fail(m.text()); });
  await page.goto(`${url}?${query}`);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  return page;
}
// Draws one frame now and saves the picture. Returns the cost of that frame.
async function shot(page, name) {
  const stats = await page.evaluate(() => { window.demo.scene.settle(); return window.demo.scene.stats(); });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`${OUT}/${name}.png  ${stats.calls} calls, ${stats.triangles} triangles`);
  return stats;
}
const run = (page, fn, arg) => page.evaluate(fn, arg);

// ---------------------------------------------------------------- the stage of the game page (640 x 650)
const page = await open(640, 650);
let full = null;
for (let i = 0; i < MACHINES.length; i++) {
  const name = `machine_${i}_${MACHINES[i].id}`;
  if (!wanted(name)) continue;
  await run(page, (ix) => { window.demo.machine(ix); window.demo.fill(34); window.demo.view('front'); window.demo.advance(1); }, i);
  const s = await shot(page, name);
  if (!full || s.calls > full.calls) full = { ...s, name };
}
if (wanted('top')) {
  await run(page, () => { window.demo.machine(0); window.demo.fill(34); window.demo.game.aimAt(0.6, -0.4); window.demo.view('top'); window.demo.advance(2.5); });
  await shot(page, 'top');
  await run(page, () => { window.demo.view('front'); window.demo.advance(1); });
}
if (wanted('aim')) {
  // the claw over a prize, ready: reticle, light and ring
  await run(page, () => { const d = window.demo; d.machine(0); d.fill(22); d.auto(0); const t = d.game.pickTarget(); d.game.aimAt(t.x + 0.1, t.z, false); d.advance(3); });
  await shot(page, 'aim');
}
if (wanted('grab')) {
  await run(page, () => {
    const d = window.demo; d.machine(0); d.fill(22); d.auto(0); d.grip(8); d.grab();
    for (let i = 0; i < 600 && !(d.game.claw.held && d.game.claw.phase === 'up' && d.game.claw.y > 2.3); i++) d.advance(1 / 30);
  });
  await shot(page, 'grab');
  await run(page, () => { const d = window.demo; for (let i = 0; i < 600 && d.game.claw.phase !== 'back'; i++) d.advance(1 / 30); d.advance(0.45); });
  await shot(page, 'carry');
  await run(page, () => { const d = window.demo; for (let i = 0; i < 600 && !d.game.events.length && d.game.claw.phase !== 'ready'; i++) d.advance(1 / 30); d.advance(0.3); });
  await shot(page, 'win_common');
}
if (wanted('crate')) {
  await run(page, () => { const d = window.demo; d.machine(1); d.fill(12); d.auto(0); d.advance(0.5); d.crate(1); d.advance(0.62); });
  await shot(page, 'crate');
  await run(page, () => window.demo.advance(0.5));
  await shot(page, 'crate_pouring');
}
if (wanted('free')) {
  await run(page, () => { const d = window.demo; d.machine(0); d.fill(6); d.auto(0); for (let i = 0; i < 900 && !d.game.pit.bodies.some((b) => b.y > 2.6); i++) d.advance(1 / 30); d.advance(0.1); });
  await shot(page, 'free_prize');
}
if (wanted('win')) {
  for (const [r, wait] of [['E', 0.35], ['L', 0.4], ['M', 0.7]]) {
    await run(page, ([rar, w]) => { const d = window.demo; d.machine(0); d.fill(26); d.auto(0); d.advance(0.6); d.win(rar); d.advance(w); }, [r, wait]);
    await shot(page, `win_${{ E: 'epic', L: 'legendary', M: 'mythic' }[r]}`);
  }
  await run(page, () => window.demo.advance(1.1));
  await shot(page, 'win_mythic_later');
}
if (wanted('fever')) {
  await run(page, () => { const d = window.demo; d.machine(2); d.fill(24); d.auto(5); d.grip(40); d.fever(); d.advance(1.3); });
  await shot(page, 'fever');
}
if (wanted('lite')) {
  await run(page, () => { const d = window.demo; d.machine(0); d.fill(34); d.scene.setLite(true); d.advance(0.5); });
  const s = await shot(page, 'lite');
  console.log(`lite mode: ${s.calls} calls, ${s.triangles} triangles (no shadow pass)`);
  await run(page, () => window.demo.scene.setLite(false));
}
await page.close();

// ---------------------------------------------------------------- other shapes of stage
for (const [w, h] of [[1280, 720], [900, 1600]]) {
  const name = `size_${w}x${h}`;
  if (!wanted('size') && !wanted(name)) continue;
  const p = await open(w, h);
  await run(p, () => { const d = window.demo; d.machine(3); d.fill(34); d.advance(0.5); });
  await shot(p, name);
  await run(p, () => { const d = window.demo; d.view('top'); d.advance(1); });
  await shot(p, `${name}_top`);
  await p.close();
}

// ---------------------------------------------------------------- the pointer
if (wanted('pick')) {
  const p = await open(640, 650);
  const out = await run(p, () => {
    const d = window.demo; const s = d.scene; const res = {};
    d.machine(0); d.fill(34); d.auto(0); d.advance(0.5);
    for (const v of ['front', 'top']) {
      d.view(v); d.advance(1);
      // a click on the middle of every prize must point at that prize or at one in front of it, inside the box
      let own = 0; let other = 0; let bad = 0;
      for (const b of d.game.pit.bodies) {
        const at = s.project(b.x, b.y, b.z);
        const hit = at && s.prizeAt(at.x, at.y); const spot = at && s.pick(at.x, at.y);
        if (!hit || !spot || Math.abs(spot.x - hit.x) > 1e-6 || Math.abs(spot.z - hit.z) > 1e-6) bad++; else if (hit === b) own++; else other++;
      }
      // the floor: a click on an empty spot comes back near that spot
      const f = s.project(2.6, 0.5, 2.2); const fp = s.pick(f.x, f.y);
      // outside: the room, the deck, the corner of the picture
      const deck = s.project(1.2, -0.3, 3.6);
      res[v] = { own, other, bad, floor: fp && Math.hypot(fp.x - 2.6, fp.z - 2.2) < 0.6, outside: [s.pick(2, 2), s.pick(deck.x, deck.y), s.pick(-50, -50), s.prizeAt(2, 2)].every((x) => x === null) };
    }
    return res;
  });
  for (const v of ['front', 'top']) {
    const o = out[v];
    console.log(`pick (${v} view): ${o.own} prizes hit in the middle, ${o.other} hidden behind another, ${o.bad} wrong; floor ${o.floor ? 'ok' : 'WRONG'}, outside ${o.outside ? 'null' : 'NOT null'}`);
    if (o.bad || !o.floor || !o.outside || o.own < 10) fail(`pick is off in the ${v} view`);
  }
  await p.close();
}

// ---------------------------------------------------------------- cost
if (full) {
  console.log(`the costliest full machine (${full.name}, 34 prizes, shadow pass included): ${full.calls} draw calls, ${full.triangles} triangles`);
  if (full.calls >= 150) fail(`${full.calls} draw calls with a full machine (the aim is under 150)`);
  if (full.triangles >= 400000) fail(`${full.triangles} triangles with a full machine (the aim is under 400K)`);
}
if (wanted('idle')) {
  // the real frame loop: one grab with AUTO off, then nothing may be drawn any more
  const p = await open(480, 480, 'seed=7');
  await run(p, () => { const d = window.demo; d.machine(0); d.fill(34); d.auto(0); d.grip(8); d.grab(); });
  const t0 = Date.now();
  await p.waitForFunction(() => !window.demo.moving(), null, { timeout: 120000, polling: 250 });
  const moved = await run(p, () => window.demo.scene.stats().frames);
  // the cable swings out and the last effects end; then the frame count must stand still
  const t1 = Date.now();
  let a = moved; let calm = 0;
  while (calm < 4 && Date.now() - t1 < 30000) { await p.waitForTimeout(500); const f = await run(p, () => window.demo.scene.stats().frames); calm = f === a ? calm + 1 : 0; a = f; }
  const settled = (Date.now() - t1) / 1000 - 2;
  await p.waitForTimeout(3000);
  const b = await run(p, () => window.demo.scene.stats().frames);
  console.log(`idle: the grab took ${((t1 - t0) / 1000).toFixed(1)} s and ${moved} frames; the scene drew ${a - moved} more frames and fell asleep ${settled.toFixed(1)} s after the last prize came to rest; then ${b - a} frames in 3 s`);
  if (calm < 4 || b !== a) fail(`the scene kept drawing at rest (${b - a} frames in 3 s)`);
  // the frame cap: draw() is asked once for every frame of the screen and renders an even share of them
  // (rendering itself is swapped for a counter here: without a GPU a real frame takes far too long)
  const cap = await run(p, () => {
    const s = window.demo.scene; const out = {};
    const real = s.render;
    s.render = function fake() { this.dirty = false; this.frames++; };
    for (const hz of [60, 75, 100, 120, 144, 165, 240]) {
      for (const fps of [60, 30]) {
        s.setRate(hz); s.setFps(fps);
        const f0 = s.stats().frames; const gaps = new Set(); let lastDrawn = -1;
        for (let i = 0; i < hz; i++) { s.dirty = true; const f = s.stats().frames; s.draw(); if (s.stats().frames !== f) { if (lastDrawn >= 0) gaps.add(i - lastDrawn); lastDrawn = i; } }
        out[`${hz}/${fps}`] = { frames: s.stats().frames - f0, even: gaps.size === 1 };
      }
    }
    s.setRate(60); s.setFps(60); s.render = real;
    return out;
  });
  console.log(`frame cap (frames drawn in a second, screen rate/setting): ${Object.entries(cap).map(([k, v]) => `${k}: ${v.frames}`).join(', ')}`);
  for (const [k, v] of Object.entries(cap)) {
    const [hz, fps] = k.split('/').map(Number);
    if (!v.even) fail(`${k}: the drawn frames are not evenly spaced`);
    if (fps === 60 && (v.frames < 59 || v.frames > 101)) fail(`${k}: ${v.frames} frames a second (wanted 60 to 100)`);
    if (fps === 30 && (v.frames < 24 || v.frames > 34)) fail(`${k}: ${v.frames} frames a second (wanted about 30)`);
    if (v.frames > hz) fail(`${k}: more frames than the screen has`);
  }
  await p.close();
}

await browser.close();
server.close();
if (failed) process.exit(1);
