// Screenshots for the itch.io page (itch/screenshots/, 1920x1080): the playtest bot plays a game on the
// real page and the script takes a picture at five moments: the claw lifting a prize, a FEVER, the card
// of a legendary prize, crates tipping into a late machine, and the collection.
// Game time is driven from here (?manual=1) and the scene draws only for the pictures, at full quality
// (the page's own "frames are slow" mode is kept off), so this also works without a graphics card.
// Run: node tools/store_shots.mjs [seed]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = 'itch/screenshots';
const seed = Number(process.argv[2]) || 4242;
fs.mkdirSync(OUT, { recursive: true });

const server = await serve('game');
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
page.on('pageerror', (e) => { console.log(`page error: ${e}`); process.exitCode = 1; });

await page.goto(`${base}?fresh=1&manual=1&mute=1&seed=${seed}`);
await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
await page.click('[data-act="play"]');
await page.waitForFunction(() => !document.querySelector('#modal.on'));
await page.mouse.move(1, 1);

await page.evaluate(async () => {
  const pw = window.__pw;
  const { Bot } = await import('./js/bot.js');
  const bot = new Bot();
  pw.pace.lite = true; // the page thinks it has already gone easy on a slow machine, and stays at full quality
  pw.settings.popups = 'legend';
  pw.scene.still(true);
  // Plays until one of the moments in `wants` comes (or a card opens, or the game ends) and names it.
  window.__play = (wants) => {
    for (let n = 0; n < 400000; n++) {
      const g = pw.game;
      if (g.ended) return 'ended';
      if (document.querySelector('#reveal.on')) return 'reveal';
      const a = bot.decide(g);
      if (a) {
        const ok = pw.act(a);
        if (ok && a.type === 'crate' && wants.includes('crates') && g.machine >= 3 && g.pit.bodies.length >= 14) return 'crates';
      }
      pw.advance(0.05);
      const c = g.claw;
      const lifting = c.held && c.phase === 'up' && c.y > 2.2 && c.y < 3.0;
      if (wants.includes('claw') && g.machine === 0 && g.stats.won >= 5 && lifting && !g.inFever()) return 'claw';
      if (wants.includes('fever') && g.machine >= 1 && g.inFever() && g.fever.left > 4 && lifting) return 'fever';
    }
    return 'timeout';
  };
});

// One frame at full quality, then the picture.
const shot = async (name) => {
  await page.waitForTimeout(450); // toasts and cards finish coming in
  await page.evaluate(() => window.__pw.scene.settle());
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`${name}.png  (${await page.evaluate(() => { const g = window.__pw.game; return `machine ${g.machine + 1}, ${(g.time / 60).toFixed(1)} game minutes, ${g.distinctAll()}/72 prizes`; })})`);
};
const click = async (sel) => {
  const box = await page.locator(sel).first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.evaluate(() => window.__pw.advance(0));
  await page.mouse.move(1, 1);
};

const wants = ['claw', 'fever', 'crates'];
let legendary = false;
for (let guard = 0; guard < 400; guard++) {
  const what = await page.evaluate((w) => window.__play(w), wants);
  if (what === 'reveal') {
    const rarity = await page.evaluate(() => (document.querySelector('#reveal').className.match(/r-([A-Z])/) || [])[1]);
    if (rarity === 'L' && !legendary) { legendary = true; await page.waitForTimeout(700); await shot('3-legendary'); }
    await click('#reveal [data-act="close"]');
    await page.waitForFunction(() => !document.querySelector('#reveal.on') || document.querySelector('#reveal .rv-card'));
    continue;
  }
  if (what === 'claw') { wants.splice(wants.indexOf('claw'), 1); await shot('1-claw'); continue; }
  if (what === 'fever') { wants.splice(wants.indexOf('fever'), 1); await shot('2-fever'); continue; }
  if (what === 'crates') {
    wants.splice(wants.indexOf('crates'), 1);
    await page.evaluate(() => window.__pw.advance(0.85)); // the crate has tipped, its prizes are in the air
    await shot('4-crates');
    await click('[data-act="loot"]');
    await page.waitForSelector('#modal.on');
    await shot('5-collection');
    await click('#modal.on [data-act="close"]');
    await page.waitForFunction(() => !document.querySelector('#modal.on'));
    continue;
  }
  console.log(`stopped: ${what}`);
  break;
}
const missing = [...wants, ...(legendary ? [] : ['legendary'])];
if (missing.length) { console.log(`MISSING: ${missing.join(', ')}`); process.exitCode = 1; }
await browser.close();
server.close();
