// Browser smoke test: serves the game and lets the playtest bot play a whole game through
// real clicks on the real page (SPIN, the bet, upgrades, crates, the crate reveal), fails on
// any script error, and saves screenshots. Game time is driven by the test (?manual=1), so
// it does not depend on how fast the machine renders: a build machine without a GPU draws
// only two or three frames a second, and Playwright's own click waits for several frames
// (it checks that the button stands still). The game's clicks are therefore `press`: the
// same checks in one step, then a real mouse click, then `__pw.advance(0)` instead of
// waiting for the next frame.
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
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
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
// How long a frame takes with parts of the page switched off (printed on a slow machine).
const costs = async (page) => {
  const out = [];
  for (const [name, rule] of [['whole page', ''], ['without the backdrop', '#bg { display: none !important; }'], ['without the machine canvas', '#stage canvas { display: none !important; }'], ['without both', '#bg, #stage canvas { display: none !important; }'], ['without both and without animations', '#bg, #stage canvas { display: none !important; } *, *::before, *::after { animation: none !important; }']]) {
    const tag = rule ? await page.addStyleTag({ content: rule }) : null;
    const ms = await page.evaluate(() => new Promise((done) => {
      let n = -1; let t0 = 0;
      const f = (now) => { if (n < 0) t0 = now; n++; if (now - t0 > 2500 && n >= 3) done((now - t0) / n); else requestAnimationFrame(f); };
      requestAnimationFrame(f);
    }));
    if (tag) await tag.evaluate((e) => e.remove());
    out.push(`${name} ${Math.round(ms)} ms`);
  }
  return out.join(', ');
};
const pace = (page) => page.evaluate(() => { const p = window.__pw.pace; return `${Math.round(p.ms)} ms a frame, ${p.work.toFixed(1)} ms of it script, ${p.still ? 'lite page with a still backdrop' : p.lite ? 'lite page' : 'full page'}`; });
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
  return { coins: g.coins, spins: g.spins, time: g.time, ended: g.ended, loot: g.distinctAll(), stage: g.up.stage, auto: g.autoOn, melt: g.melt.left };
});

try {
  // ------------------------------------------------------------ a whole game by clicks
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page);
  await page.goto(`${base}?fresh=1&manual=1&mute=1&seed=4242`);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await page.waitForTimeout(500);
  await shot(page, '1-title');
  check(await page.isVisible('[data-act="play"]'), 'the title offers PLAY');
  check((await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).join('x') === '1280x720', 'the page fits 1280x720 with nothing to scroll');
  await page.click('[data-act="play"]');
  await page.waitForFunction(() => !document.querySelector('#modal.on'), null, { timeout: T });

  // The bot lives in the page; it decides, the test clicks.
  await page.evaluate(async () => {
    const m = await import('./js/bot.js');
    const bot = new m.Bot();
    // Lets game time pass until the bot wants to do something (or `maxSec` passed).
    window.__next = (maxSec) => {
      const pw = window.__pw;
      for (let t = 0; t < maxSec && !pw.game.ended; t += 0.1) {
        const a = bot.decide(pw.game);
        if (a) return a;
        pw.advance(0.1);
      }
      return null;
    };
  });

  const clicks = { spin: 0, auto: 0, bet: 0, upgrade: 0, crate: 0, reveal: 0 };
  const shots = new Set();
  const once = async (name, when) => { if (when && !shots.has(name)) { shots.add(name); await page.waitForTimeout(350); await shot(page, name); } };
  const closeReveal = async () => {
    if (!(await page.evaluate(() => !!document.querySelector('#reveal.on')))) return false;
    await once('3-reveal', true);
    // The first click may only skip the shake; the next one closes.
    for (let k = 0; k < 3 && (await page.evaluate(() => !!document.querySelector('#reveal.on'))); k++) {
      await press(page, '#reveal [data-act="close"]');
    }
    await page.waitForFunction(() => !document.querySelector('#reveal.on'), null, { timeout: T });
    clicks.reveal++;
    return true;
  };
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
    const before = JSON.stringify(await page.evaluate(() => { const g = window.__pw.game; return [g.spins, g.autoOn, g.betIx, g.up, g.crates]; }));
    try {
      if (a.type === 'spin') { await click('[data-act="spin"]'); clicks.spin++; }
      else if (a.type === 'auto') { await click('[data-act="auto"]'); clicks.auto++; }
      else if (a.type === 'bet') { await click('[data-act="bet-max"]'); clicks.bet++; }
      else if (a.type === 'upgrade') { await click(`[data-up="${a.id}"]`); clicks.upgrade++; }
      else if (a.type === 'crate') {
        await click(`[data-crate="${a.tier}"][data-n="${a.n}"]`);
        clicks.crate++;
        // Close the first reveals by hand, then let only mythics pop up (as a player would set it).
        if (clicks.reveal < 4) await closeReveal();
        if (clicks.reveal === 4 && !shots.has('popups')) {
          shots.add('popups');
          await click('[data-act="settings"]');
          await page.waitForSelector('#modal.on [data-set="popups"][data-val="mythic"]', { timeout: T });
          await once('6-settings', true);
          await click('#modal.on [data-set="popups"][data-val="mythic"]');
          await click('#modal.on [data-act="close"]');
          check(await page.evaluate(() => window.__pw.settings.popups === 'mythic'), 'the popups setting can be changed on the page');
        }
        await closeReveal(); // a mythic still pops
      }
    } catch (e) {
      failures.push(`click failed for ${JSON.stringify(a)}: ${String(e).split('\n')[0]} (${await describe(page, sel).catch(() => sel)}; ${await pace(page).catch(() => '')})`);
      await shot(page, 'failed-click').catch(() => {});
      break;
    }
    const after = JSON.stringify(await page.evaluate(() => { const g = window.__pw.game; return [g.spins, g.autoOn, g.betIx, g.up, g.crates]; }));
    stuck = after === before ? stuck + 1 : 0;
    if (stuck > 5) { failures.push(`a click did nothing: ${JSON.stringify(a)}`); break; }
    if (i === 0) {
      console.log(`smoke: at the start ${await pace(page)}`);
      if (await page.evaluate(() => window.__pw.pace.ms > 100)) console.log(`smoke: slow frames here: ${await costs(page)}`);
    }
    if (s.auto && !shots.has('auto')) { // AUTO SPIN switched itself on when bought: switch it off and on again
      shots.add('auto');
      await page.click('[data-act="auto"]');
      const off = await page.evaluate(() => !window.__pw.game.autoOn && !document.querySelector('[data-act="auto"]').classList.contains('on'));
      await page.click('[data-act="auto"]');
      const on = await page.evaluate(() => window.__pw.game.autoOn && document.querySelector('[data-act="auto"]').classList.contains('on'));
      check(off && on, 'the AUTO button switches auto spin off and on');
      clicks.auto += 2;
    }
    await once('2-early', s.spins >= 12 && s.loot >= 1);
    await once('4-triple', s.stage >= 1 && s.time > 0);
    await once('5-meltdown', s.melt > 2);
    await once('7-mega', s.stage >= 3);
    await once('8-omega', s.stage >= 5);
  }
  // A modal (set bonus, ending) may be waiting behind the last reveal.
  await closeReveal().catch(() => {});
  await page.waitForTimeout(600);
  const end = await state(page);
  console.log(`smoke: ${Math.round(end.time / 60)} game minutes, ${end.spins} spins, ${JSON.stringify(clicks)}, ${Math.round((Date.now() - started) / 1000)} s; at the end ${await pace(page)}`);
  check(end.ended && end.loot === 78, 'the bot completes the collection by clicking the real page');
  check(clicks.spin > 20 && clicks.upgrade > 40 && clicks.crate > 150 && clicks.reveal >= 4 && clicks.auto === 2, 'it clicked SPIN, AUTO, upgrades, crates and the reveal');
  check(end.stage === 5, 'it built the OMEGA MACHINE');
  await page.waitForSelector('#modal.on', { timeout: T }).catch(() => {});
  await shot(page, '9-ending');
  check(await page.isVisible('#modal.on [data-act="close"]'), 'the ending shows and offers to keep playing');
  check((await page.textContent('#lootCount')).replace(/\s/g, '') === '78/78', 'the top bar counts 78/78 loot');
  check((await page.textContent('#coins')).trim().length > 1, 'the top bar shows the coins');
  await page.click('#modal.on [data-act="close"]', { timeout: T });
  for (const [name, act] of [['10-loot', 'loot'], ['11-pays', 'pays'], ['12-stats', 'stats']]) {
    await page.click(`[data-act="${act}"]`);
    await page.waitForSelector('#modal.on', { timeout: T });
    await page.waitForTimeout(350);
    await shot(page, name);
    check(await page.isVisible('#modal.on [data-act="close"]'), `the ${act} page opens`);
    await page.click('#modal.on [data-act="close"]');
    await page.waitForFunction(() => !document.querySelector('#modal.on'), null, { timeout: T });
  }
  // Play on after the ending: 10 crates at once and a few seconds of spins.
  await page.evaluate(() => { window.__pw.game.coins = 1e40; window.__pw.settings.popups = 'all'; window.__pw.advance(0.2); });
  if (await page.isVisible('[data-up="bulk"]:not([disabled])')) await page.click('[data-up="bulk"]');
  await page.click('[data-crate="5"][data-n="10"]', { timeout: T });
  await page.waitForSelector('#reveal.on', { timeout: T });
  await page.waitForTimeout(1500);
  await shot(page, '13-ten-crates');
  await page.click('#reveal [data-act="close"]');
  await page.evaluate(() => window.__pw.advance(5));
  await page.waitForTimeout(400);
  await shot(page, '14-late');
  check((await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).join('x') === '1280x720', 'the late game still fits 1280x720');
  await page.setViewportSize({ width: 900, height: 720 });
  await page.waitForTimeout(500);
  await shot(page, '15-narrow');
  await page.close();

  // ------------------------------------------------------------ real time, saving and coming back
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p2 = await ctx.newPage();
  watch(p2);
  await p2.goto(`${base}?mute=1&seed=7`);
  await p2.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await p2.click('[data-act="play"]');
  await p2.keyboard.press('Space');
  await p2.waitForFunction(() => window.__pw.game.spins >= 1 && !window.__pw.game.spin, null, { timeout: 60000 });
  check(true, 'Space pulls the lever and the spin ends in real time');
  await p2.evaluate(() => { const pw = window.__pw; pw.game.coins = 5000; pw.act({ type: 'upgrade', id: 'auto' }); pw.act({ type: 'crate', tier: 0, n: 1 }); });
  await p2.waitForSelector('#reveal.on', { timeout: T });
  await p2.keyboard.press('Escape');
  await p2.waitForFunction(() => window.__pw.game.spins >= 4, null, { timeout: 60000 });
  check(await p2.evaluate(() => window.__pw.game.autoOn), 'AUTO SPIN keeps the lever moving in real time');
  const saved = await p2.evaluate(() => { const pw = window.__pw; pw.save(); return { spins: pw.game.spins, loot: pw.game.distinctAll(), where: pw.saver.where }; });
  await p2.reload();
  await p2.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  const back = await p2.evaluate(() => ({ spins: window.__pw.game.spins, loot: window.__pw.game.distinctAll(), auto: window.__pw.game.up.auto }));
  check(back.spins >= saved.spins && back.loot === saved.loot && back.auto === 1, `progress is saved and loaded (${saved.where})`);
  check((await p2.textContent('[data-act="play"]')).includes('CONTINUE'), 'a saved game offers CONTINUE');
  await ctx.close();
} catch (e) {
  failures.push(String(e));
  console.log(`FAIL ${e}`);
}
check(errors.length === 0, `no script errors${errors.length ? `: ${errors.slice(0, 5).join(' | ')}` : ''}`);
await browser.close();
server.close();
if (failures.length) { for (const f of failures) console.log(`  failed: ${f}`); console.log('SMOKE FAIL'); process.exit(1); }
console.log(`SMOKE PASS (screenshots in ${OUT}/)`);
