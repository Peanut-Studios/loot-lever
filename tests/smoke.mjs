// Browser smoke test: serves the game and lets the playtest bot play a whole game through
// real clicks on the real page (prizes in the machine, upgrades, crates, machines, the new-prize
// card), fails on any script error, and saves screenshots. Game time is driven by the test
// (?manual=1) and the 3D scene does not draw while the bot plays (it draws for the screenshots),
// so the test does not depend on how fast the machine renders: a build machine without a GPU
// draws only a few frames a second, and Playwright's own click waits for several frames (it
// checks that the button stands still). The game's clicks are therefore `press`: the same
// checks in one step, then a real mouse click, then `__pw.advance(0)` instead of waiting for
// the next frame. A second page then plays in real time: the keyboard, the idle machine that
// draws nothing, saving and coming back.
// Run: node tests/smoke.mjs [dir]   (dir defaults to game/; verify.sh passes build/web)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from '../tools/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2] || 'game';
const OUT = 'build/screens';
fs.mkdirSync(OUT, { recursive: true });

const server = await serve(dir);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const failures = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };
const watch = (page) => {
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`));
};
// The scene draws one frame for the picture (it is stopped while the bot plays).
const shot = async (page, name) => { await page.evaluate(() => window.__pw.scene.settle()); await page.screenshot({ path: `${OUT}/${name}.png` }); };
const T = 20000; // how long a click or a wait may take on a slow machine
// A real mouse click in the middle of a button, once it is on the page, enabled and has
// nothing on top of it. Then the page sends out the click's events and refreshes.
const press = async (page, sel) => {
  const until = Date.now() + T;
  for (;;) {
    const at = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el || el.disabled) return null;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return null;
      const x = r.left + r.width / 2; const y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y);
      return top && (top === el || el.contains(top)) ? [x, y] : null;
    }, sel);
    if (at) break;
    if (Date.now() > until) throw new Error(`cannot click ${await describe(page, sel)}`);
    await page.waitForTimeout(50);
  }
  await page.mouse.click(...await page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel));
  await page.evaluate(() => window.__pw.advance(0));
};
const pace = (page) => page.evaluate(() => { const p = window.__pw.pace; return `${Math.round(p.ms)} ms a frame, ${p.work.toFixed(1)} ms of it script, ${p.lite ? 'lite page' : 'full page'}`; });
const drawn = (page) => page.evaluate(() => { const s = window.__pw.scene.stats(); return `${s.calls} draw calls, ${Math.round(s.triangles / 1000)}K triangles`; });
// Why a click could not land: the state of the button and what lies on top of it.
const describe = (page, sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  if (!el) return `${sel}: not on the page`;
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  const name = (e) => (e ? `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.className && e.className.baseVal === undefined ? `.${String(e.className).trim().replace(/\s+/g, '.')}` : ''}` : 'nothing');
  return `${sel}: disabled=${!!el.disabled}, box ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}, on top: ${name(top)}, reveal ${document.querySelector('#reveal').className || 'closed'}, modal ${document.querySelector('#modal').className || 'closed'}`;
}, sel);
const state = (page) => page.evaluate(() => {
  const g = window.__pw.game;
  return { coins: g.coins, time: g.time, ended: g.ended, loot: g.distinctAll(), regular: g.distinct(), machine: g.machine, open: g.unlocked(), auto: g.up.auto, fever: g.fever.left, won: g.stats.won, crates: g.stats.crates, inside: g.pit.bodies.length };
});
// What a click should change.
const mark = (page) => page.evaluate(() => { const g = window.__pw.game; return JSON.stringify([g.stats.drops, g.claw.tx, g.claw.phase, g.autoOn, g.up, g.crates.bought, g.machine]); });
const fits = async (page) => (await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).join('x') === '1280x720';

try {
  // ------------------------------------------------------------ a whole game by clicks
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page);
  await page.goto(`${base}?fresh=1&manual=1&mute=1&seed=4242`);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  await page.waitForTimeout(500);
  await shot(page, '01-title');
  check(await page.isVisible('[data-act="play"]'), 'the title offers PLAY');
  check(await fits(page), 'the page fits 1280x720 with nothing to scroll');
  await page.click('[data-act="play"]');
  await page.waitForFunction(() => !document.querySelector('#modal.on'), null, { timeout: T });
  console.log(`smoke: at the start ${await pace(page)}; ${await drawn(page)}`);
  await shot(page, '02-start');

  // The camera button: look from above (clicks on prizes cannot be hidden behind others there).
  await press(page, '[data-act="view"]');
  check(await page.evaluate(() => window.__pw.settings.view === 'top'), 'the camera button switches to the top view');
  await page.waitForTimeout(1500); // the camera glides
  await shot(page, '03-top-view');

  // The bot lives in the page; it decides, the test clicks. The scene rests meanwhile.
  await page.evaluate(async () => {
    const m = await import('./js/bot.js');
    const bot = new m.Bot();
    window.__pw.scene.still(true);
    // Lets game time pass until the bot wants to do something (or `maxSec` passed).
    window.__next = (maxSec) => {
      const pw = window.__pw;
      for (let t = 0; t < maxSec && !pw.game.ended; t += 0.1) {
        if (document.querySelector('#reveal.on')) return { type: 'reveal' };
        const a = bot.decide(pw.game);
        if (a) return a;
        pw.advance(0.1);
      }
      return null;
    };
    // Where on the page the prize nearest to a spot of the machine is (its top, from above).
    window.__spot = (x, z) => {
      const pw = window.__pw;
      let best = null; let d = 1e9;
      for (const b of pw.game.pit.bodies) { const h = Math.hypot(b.x - x, b.z - z); if (h < d) { d = h; best = b; } }
      return best ? pw.scene.project(best.x, best.y + best.r * 0.9, best.z) : null;
    };
  });

  const clicks = { prize: 0, upgrade: 0, crate: 0, machine: 0, reveal: 0, auto: 0 };
  const shots = new Set();
  const once = async (name, when) => { if (when && !shots.has(name)) { shots.add(name); await page.waitForTimeout(250); await shot(page, name); } };
  let stuck = 0;
  let sel = '';
  const click = (what) => { sel = what; return press(page, what); };
  const started = Date.now();
  for (let i = 0; i < 200000; i++) {
    const a = await page.evaluate(() => window.__next(20));
    const s = await state(page);
    if (s.ended) break;
    if (Date.now() - started > 9 * 60 * 1000) { failures.push('the whole game took more than 9 minutes of real time'); break; }
    if (!a) continue;
    const before = await mark(page);
    try {
      if (a.type === 'reveal') {
        // Close the first new-prize cards by hand, then let only mythics pop up (as a player would set it).
        await once('05-reveal', true);
        await click('#reveal [data-act="close"]');
        clicks.reveal++;
        if (clicks.reveal === 3) {
          for (let k = 0; k < 10 && (await page.evaluate(() => !!document.querySelector('#reveal.on'))); k++) await click('#reveal [data-act="close"]');
          await click('[data-act="settings"]');
          await page.waitForSelector('#modal.on [data-set="popups"][data-val="mythic"]', { timeout: T });
          await once('07-settings', true);
          await click('#modal.on [data-set="popups"][data-val="mythic"]');
          await click('#modal.on [data-act="close"]');
          check(await page.evaluate(() => window.__pw.settings.popups === 'mythic'), 'the popups setting can be changed on the page');
        }
        continue;
      }
      if (a.type === 'aim') {
        const at = await page.evaluate(([x, z]) => window.__spot(x, z), [a.x, a.z]);
        if (!at) throw new Error('the scene cannot say where the prize is on the page');
        sel = `#scene at ${Math.round(at.x)},${Math.round(at.y)}`;
        await page.mouse.click(at.x, at.y);
        await page.evaluate(() => window.__pw.advance(0));
        clicks.prize++;
      } else if (a.type === 'auto') { await click('[data-act="auto"]'); clicks.auto++; }
      else if (a.type === 'upgrade') { await click(a.id === 'machine' && clicks.machine % 2 ? '.mrow.next [data-act="unlock"]' : `[data-up="${a.id}"]`); clicks.upgrade++; if (a.id === 'machine') clicks.machine++; }
      else if (a.type === 'crate') { await click(`[data-crate="${a.n || 1}"]`); clicks.crate++; }
      else if (a.type === 'machine') { await click(`[data-machine="${a.ix}"]`); clicks.machine++; }
    } catch (e) {
      failures.push(`click failed for ${JSON.stringify(a)}: ${String(e).split('\n')[0]} (${await describe(page, sel).catch(() => sel)}; ${await pace(page).catch(() => '')})`);
      await shot(page, 'failed-click').catch(() => {});
      break;
    }
    const after = await mark(page);
    stuck = after === before ? stuck + 1 : 0;
    if (stuck > 5) { failures.push(`a click did nothing: ${JSON.stringify(a)} (${sel})`); await shot(page, 'failed-click').catch(() => {}); break; }
    if (s.auto && !shots.has('auto')) { // AUTO CLAW switched itself on when bought: switch it off and on again
      shots.add('auto');
      await click('[data-act="auto"]');
      const off = await page.evaluate(() => !window.__pw.game.autoOn && !document.querySelector('[data-act="auto"]').classList.contains('on'));
      await click('[data-act="auto"]');
      const on = await page.evaluate(() => window.__pw.game.autoOn && document.querySelector('[data-act="auto"]').classList.contains('on'));
      check(off && on, 'the AUTO button switches the auto claw off and on');
      clicks.auto += 2;
      // back to the view through the glass for the rest of the game
      await click('[data-act="view"]');
      await page.waitForTimeout(1500);
    }
    await once('04-early', s.won >= 5);
    await once('06-crate', s.crates >= 2 && s.inside >= 16);
    await once('08-machine-2', s.open >= 2 && s.machine === 1 && s.inside >= 14);
    await once('09-fever', s.fever > 3 && s.open >= 2);
    await once('10-machine-4', s.open >= 4 && s.machine === 3 && s.inside >= 20);
    await once('11-machine-6', s.open >= 6 && s.machine === 5 && s.inside >= 24);
  }
  await page.waitForTimeout(600);
  const end = await state(page);
  console.log(`smoke: ${Math.round(end.time / 60)} game minutes, ${end.won} prizes won, ${JSON.stringify(clicks)}, ${Math.round((Date.now() - started) / 1000)} s`);
  check(end.ended && end.regular === 66, 'the bot completes the collection by clicking the real page');
  check(clicks.prize >= 10 && clicks.upgrade > 60 && clicks.crate > 30 && clicks.reveal >= 3 && clicks.auto === 2 && clicks.machine >= 5, 'it clicked prizes, upgrades, crates, machines, AUTO and the new-prize card');
  check(end.open === 6, 'all six machines are open');
  await page.waitForSelector('#modal.on', { timeout: T }).catch(() => {});
  for (let k = 0; k < 10 && (await page.evaluate(() => !!document.querySelector('#reveal.on'))); k++) await press(page, '#reveal [data-act="close"]');
  await shot(page, '12-ending');
  check(await page.isVisible('#modal.on [data-act="close"]'), 'the ending shows and offers to keep playing');
  check((await page.textContent('#lootCount')).replace(/\s/g, '').startsWith(`${end.loot}/72`), `the top bar counts ${end.loot}/72 prizes`);
  check((await page.textContent('#coins')).trim().length > 1, 'the top bar shows the coins');
  await page.click('#modal.on [data-act="close"]', { timeout: T });
  for (const [name, act] of [['13-collection', 'loot'], ['14-odds', 'odds'], ['15-stats', 'stats']]) {
    await page.click(`[data-act="${act}"]`);
    await page.waitForSelector('#modal.on', { timeout: T });
    await page.waitForTimeout(350);
    await shot(page, name);
    check(await page.isVisible('#modal.on [data-act="close"]'), `the ${act} page opens`);
    await page.click('#modal.on [data-act="close"]');
    await page.waitForFunction(() => !document.querySelector('#modal.on'), null, { timeout: T });
  }
  // Play on after the ending: three crates at once into a full show, drawn for real.
  await page.evaluate(() => { const pw = window.__pw; pw.game.coins = 1e40; pw.settings.popups = 'all'; pw.scene.still(false); pw.advance(0.2); });
  if (await page.isVisible('[data-up="bulk"]:not([disabled])')) await press(page, '[data-up="bulk"]');
  await page.evaluate(() => { const pw = window.__pw; for (let i = 0; i < 400 && !pw.game.crateFits(3); i++) pw.advance(0.5); });
  await press(page, '[data-crate="3"]');
  await page.evaluate(() => window.__pw.advance(1.2));
  await page.waitForTimeout(400);
  await shot(page, '16-three-crates');
  await page.evaluate(() => window.__pw.advance(6));
  await page.waitForTimeout(400);
  await shot(page, '17-late');
  console.log(`smoke: a full machine: ${await drawn(page)}; ${await pace(page)}`);
  const st = await page.evaluate(() => window.__pw.scene.stats());
  check(st.calls > 20 && st.calls <= 170 && st.triangles <= 450e3, `the scene stays light with a full machine (${st.calls} draw calls, ${Math.round(st.triangles / 1000)}K triangles)`);
  check(await fits(page), 'the late game still fits 1280x720');
  await page.setViewportSize({ width: 420, height: 850 });
  await page.waitForTimeout(700);
  await shot(page, '18-phone');
  await page.close();

  // ------------------------------------------------------------ real time: the keyboard, the idle machine, saving and coming back
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p2 = await ctx.newPage();
  watch(p2);
  await p2.goto(`${base}?mute=1&seed=7`);
  await p2.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  await p2.click('[data-act="play"]');
  await p2.waitForFunction(() => !document.querySelector('#modal.on'), null, { timeout: T });
  await p2.keyboard.down('ArrowRight');
  await p2.waitForFunction(() => window.__pw.game.claw.x > 0, null, { timeout: 60000 });
  await p2.keyboard.up('ArrowRight');
  await p2.keyboard.press('Space');
  await p2.waitForFunction(() => window.__pw.game.stats.drops >= 1, null, { timeout: T });
  check(true, 'the arrow keys move the claw and Space drops it, in real time');
  await p2.waitForFunction(() => { const g = window.__pw.game; return g.claw.phase === 'ready' && g.stats.drops >= 1; }, null, { timeout: 120000 });
  // Nothing moves now (no AUTO CLAW yet): the scene must stop drawing.
  let idle = false; let frames = -1;
  for (let k = 0; k < 40 && !idle; k++) {
    const a = await p2.evaluate(() => window.__pw.scene.stats().frames);
    await p2.waitForTimeout(1500);
    const b = await p2.evaluate(() => window.__pw.scene.stats().frames);
    frames = b - a;
    idle = frames === 0;
  }
  check(idle, `an idle machine draws nothing (${frames} frames in the last 1.5 s)`);
  console.log(`smoke: in real time ${await pace(p2)}`);
  // The frame cap counts the screen's frames: an even share of them on any screen (drawing is swapped for a counter).
  const cap = await p2.evaluate(() => {
    const s = window.__pw.scene; const out = {};
    const real = s.render; const hz0 = s.hz; const fps0 = s.fps;
    s.render = function fake() { this.dirty = false; this.frames++; };
    for (const hz of [60, 75, 100, 120, 144, 165, 240]) {
      for (const fps of [60, 30]) {
        s.setRate(hz); s.setFps(fps);
        const f0 = s.frames; const gaps = new Set(); let lastDrawn = -1;
        for (let i = 0; i < hz; i++) { s.dirty = true; const f = s.frames; s.draw(); if (s.frames !== f) { if (lastDrawn >= 0) gaps.add(i - lastDrawn); lastDrawn = i; } }
        out[`${hz}/${fps}`] = { frames: s.frames - f0, even: gaps.size <= 1 };
      }
    }
    s.setRate(hz0); s.setFps(fps0); s.render = real; s.dirty = true;
    return out;
  });
  const capBad = Object.entries(cap).filter(([k, v]) => { const [hz, fps] = k.split('/').map(Number); return !v.even || v.frames > hz || (fps === 60 ? v.frames < 59 || v.frames > 101 : v.frames < 24 || v.frames > 34); });
  check(capBad.length === 0, `frames are spread evenly on any screen (${Object.entries(cap).filter(([k]) => k.endsWith('/60')).map(([k, v]) => `${k.split('/')[0]} Hz: ${v.frames}`).join(', ')})${capBad.length ? `; wrong: ${capBad.map(([k, v]) => `${k} drew ${v.frames}`).join(', ')}` : ''}`);
  await p2.click('[data-act="settings"]');
  await p2.waitForSelector('#modal.on #screenNote', { timeout: T });
  const note = await p2.evaluate(() => ({ text: document.querySelector('#screenNote').textContent, warn: !!document.querySelector('#screenNote .warn'), software: window.__pw.scene.gpu().software }));
  check(/Your screen shows \d+ frames a second\. The machine draws \d+ of them/.test(note.text) && note.warn === note.software, `the settings tell the screen's rate and what draws the machine ("${note.text.slice(0, 150)}")`);
  await p2.waitForTimeout(350);
  await shot(p2, '19-settings');
  await p2.click('#modal.on [data-act="close"]');
  await p2.waitForFunction(() => !document.querySelector('#modal.on'), null, { timeout: T });
  await p2.evaluate(() => { const pw = window.__pw; pw.game.coins = 5000; pw.game.up.grip = 4; pw.act({ type: 'upgrade', id: 'auto' }); });
  const wonBefore = await p2.evaluate(() => window.__pw.game.stats.won);
  await p2.waitForFunction((n) => window.__pw.game.stats.won > n, wonBefore, { timeout: 180000 });
  check(await p2.evaluate(() => window.__pw.game.autoOn), 'AUTO CLAW wins a prize by itself in real time');
  const saved = await p2.evaluate(() => { const pw = window.__pw; pw.save(); return { won: pw.game.stats.won, loot: pw.game.distinctAll(), where: pw.saver.where }; });
  await p2.reload();
  await p2.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  const back = await p2.evaluate(() => ({ won: window.__pw.game.stats.won, loot: window.__pw.game.distinctAll(), auto: window.__pw.game.up.auto }));
  check(back.won >= saved.won && back.loot === saved.loot && back.auto === 1, `progress is saved and loaded (${saved.where})`);
  check((await p2.textContent('[data-act="play"]')).includes('CONTINUE'), 'a saved game offers CONTINUE');
  await ctx.close();

  // ------------------------------------------------------------ a 144 Hz screen
  // The rules move 60 times a second, this screen shows 144 frames: the claw must still move evenly, and
  // the scene must draw every second frame. (The page's frames come from a timer here, one every 7 ms.)
  const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p3 = await ctx3.newPage();
  watch(p3);
  await p3.addInitScript(() => {
    window.requestAnimationFrame = (cb) => setTimeout(() => { const now = performance.now(); window.__now = now; cb(now); }, 7); // (timers count whole milliseconds: 7 ms is 143 frames a second)
  });
  await p3.goto(`${base}?fresh=1&mute=1&seed=7`);
  await p3.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  await p3.click('[data-act="play"]');
  await p3.waitForFunction(() => !document.querySelector('#modal.on'), null, { timeout: T });
  await p3.evaluate(() => {
    const pw = window.__pw; const sc = pw.scene;
    sc.still(true); // only the places the scene would draw are read
    const log = window.__moves = [];
    const real = sc.update;
    sc.update = function watched(...a) { const r = real.apply(this, a); log.push([window.__now, this.claw.carriage.position.x, pw.game.claw.vx]); return r; };
  });
  await p3.waitForTimeout(700);
  await p3.keyboard.down('ArrowRight');
  await p3.waitForTimeout(1100);
  await p3.keyboard.up('ArrowRight');
  const even = await p3.evaluate(() => {
    const log = window.__moves;
    const top = Math.max(...log.map((m) => m[2]));
    const speeds = [];
    // frames between two samples at full speed (the steps before them were at full speed too)
    for (let i = 3; i < log.length; i++) {
      if (log[i][2] < top - 1e-9 || log[i - 1][2] < top - 1e-9 || log[i - 2][2] < top - 1e-9 || log[i - 3][2] < top - 1e-9) continue;
      const dt = (log[i][0] - log[i - 1][0]) / 1000;
      if (dt > 0 && dt < 0.4) speeds.push((log[i][1] - log[i - 1][1]) / dt);
    }
    const worst = speeds.reduce((w, v) => Math.max(w, Math.abs(v - top) / top), 0);
    const sc = window.__pw.scene;
    return { n: speeds.length, top, worst, hz: sc.hz, every: sc.every };
  });
  check(even.n >= 20 && even.worst < 0.03, `on a 144 Hz screen the claw moves evenly from frame to frame (${even.n} frames at ${even.top.toFixed(2)} m/s, the worst is ${(even.worst * 100).toFixed(1)}% off)`);
  check(even.hz > 100 && even.hz < 150 && even.every === 2, `the page measures that screen (${even.hz.toFixed(0)} Hz) and draws every second frame`);
  await ctx3.close();
} catch (e) {
  failures.push(String(e));
  console.log(`FAIL ${e}`);
}
check(errors.length === 0, `no script errors${errors.length ? `: ${errors.slice(0, 5).join(' | ')}` : ''}`);
await browser.close();
server.close();
if (failures.length) { for (const f of failures) console.log(`  failed: ${f}`); console.log('SMOKE FAIL'); process.exit(1); }
console.log(`SMOKE PASS (screenshots in ${OUT}/)`);
