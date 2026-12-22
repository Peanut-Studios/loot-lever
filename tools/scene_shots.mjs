// Renders the machine in set states (tools/scene_demo.html) to PNG files in build/scene/,
// so the art can be looked at without playing to each state.
// Usage: node tools/scene_shots.mjs [name filter] [--dpr=2] [--full]
//   node tools/scene_shots.mjs            every shot
//   node tools/scene_shots.mjs melt       only the shots with "melt" in their name
//   --full                                 the whole 1280x800 page (backdrop and all), not just the stage panel
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2);
const filter = args.find((a) => !a.startsWith('--')) || '';
const dpr = Number((args.find((a) => a.startsWith('--dpr=')) || '--dpr=2').slice(6));
const full = args.includes('--full');

const shots = [];
for (let s = 0; s < 6; s++) shots.push([`idle_${s}`, `stage=${s}&state=calm`]);
for (const s of [0, 3, 5]) shots.push([`spin_${s}`, `stage=${s}&state=spin`]);
shots.push(
  ['spin_fast_5', 'stage=5&state=spin&dur=0.22&at=0.1'],
  ['win_0', 'stage=0&state=win'],
  ['win_2', 'stage=2&state=win'],
  ['win_5', 'stage=5&state=win'],
  ['big_1', 'stage=1&state=big'],
  ['big_3', 'stage=3&state=big'],
  ['mega_4', 'stage=4&state=mega'],
  ['insane_5', 'stage=5&state=insane'],
  ['insane_0', 'stage=0&state=insane'],
  ['jackpot_2', 'stage=2&state=jackpot'],
  ['jackpot_5', 'stage=5&state=jackpot'],
  ['lucky_3', 'stage=3&state=lucky'],
  ['refund_1', 'stage=1&state=refund'],
  ['meltstart_3', 'stage=3&state=meltstart'],
  ['melt_0', 'stage=0&state=melt'],
  ['melt_2', 'stage=2&state=melt'],
  ['melt_5', 'stage=5&state=melt'],
  ['meltmore_4', 'stage=4&state=meltmore'],
  ['meltend_3', 'stage=3&state=meltend'],
  ['stage_3', 'stage=3&state=stage'],
  ['small_idle_0', 'stage=0&state=calm&w=480&h=300'],
  ['small_idle_5', 'stage=5&state=calm&w=480&h=300'],
  ['small_big_3', 'stage=3&state=big&w=480&h=300'],
  ['small_melt_5', 'stage=5&state=melt&w=480&h=300'],
  ['small_jackpot_1', 'stage=1&state=jackpot&w=480&h=300'],
  ['wide_idle_4', 'stage=4&state=calm&w=1000&h=480'],
  ['nogl_idle_2', 'stage=2&state=calm&nogl=1'],
  ['mood_big', 'stage=1&state=calm&mood=big&at=3'],
  ['mood_melt', 'stage=1&state=calm&mood=melt&at=3'],
);

const server = await serve('.');
const base = `http://127.0.0.1:${server.address().port}/tools/scene_demo.html`;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: dpr });
fs.mkdirSync('build/scene', { recursive: true });
let failed = 0;
for (const [name, query] of shots) {
  if (filter && !name.includes(filter)) continue;
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.goto(`${base}?${query}&info=0`);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
  const file = `build/scene/${name}.png`;
  if (full || name.startsWith('mood_') || name.startsWith('nogl_')) await page.screenshot({ path: file });
  else {
    const box = await page.locator('#panel').boundingBox();
    const pad = 24;
    await page.screenshot({ path: file, clip: { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: Math.min(1280, box.width + pad * 2), height: Math.min(800, box.height + pad * 2) } });
  }
  if (problems.length) { failed++; console.error(`${name}: ${problems.join(' | ')}`); } else console.log(`saved ${file}`);
  await page.close();
}

// the soak: hundreds of fast auto spins, no script errors, nothing piling up
if (!filter || 'soak'.includes(filter)) {
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.goto(`${base}?stage=5&state=soak&spins=600`);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 300000 });
  const soak = await page.evaluate(() => window.__soak);
  console.log('soak', JSON.stringify(soak));
  if (problems.length || !soak || soak.maxParts > 360) { failed++; console.error(`soak: ${problems.join(' | ')}`); }
  await page.screenshot({ path: 'build/scene/soak_end.png' });
  await page.close();
}
await browser.close();
server.close();
if (failed) { console.error(`${failed} shot(s) had errors`); process.exitCode = 1; } else console.log('scene shots done');
