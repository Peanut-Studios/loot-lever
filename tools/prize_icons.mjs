// Renders the picture of every prize from its 3D model into game/assets/prizes/<id>.png (256x256, transparent).
// Run after changing a look: node tools/prize_icons.mjs [prize id ...]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
import { PRIZES } from '../game/js/data.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const ids = process.argv.length > 2 ? process.argv.slice(2) : PRIZES.map((p) => p.id);
const server = await serve('.');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 300, height: 300 } });
page.on('pageerror', (e) => { console.error(String(e)); process.exitCode = 1; });
await page.goto(`http://127.0.0.1:${server.address().port}/tools/plush_sheet.html`);
await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
fs.mkdirSync('game/assets/prizes', { recursive: true });
let bytes = 0;
for (const id of ids) {
  const url = await page.evaluate((i) => window.shot(i, 256, -18, 12), id);
  const buf = Buffer.from(url.split(',')[1], 'base64');
  fs.writeFileSync(`game/assets/prizes/${id}.png`, buf);
  bytes += buf.length;
}
await browser.close();
server.close();
console.log(`${ids.length} prize pictures in game/assets/prizes (${Math.round(bytes / 1024)} KB)`);
