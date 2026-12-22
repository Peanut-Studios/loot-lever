// Contact sheets of the plush prizes, to look at them: node tools/plush_sheet.mjs [machine id | prize id ...]
// Writes build/plush/<machine id>.png: every prize of the machine from the front, three quarters, the side and the back.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
import { MACHINES, PRIZE_BY_ID } from '../game/js/data.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2);
const sets = [];
if (!args.length) for (const m of MACHINES) sets.push({ name: m.id, ids: m.prizes.map((p) => p.id) });
else if (args.every((a) => PRIZE_BY_ID[a])) sets.push({ name: args.join('_').slice(0, 40), ids: args });
else for (const a of args) { const m = MACHINES.find((x) => x.id === a); if (!m) { console.error(`no machine or prize "${a}"`); process.exit(1); } sets.push({ name: m.id, ids: m.prizes.map((p) => p.id) }); }

const server = await serve('.');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
page.on('pageerror', (e) => { console.error(String(e)); process.exitCode = 1; });
page.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/tools/plush_sheet.html`);
await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
fs.mkdirSync('build/plush', { recursive: true });
const VIEWS = [[0, 8], [-35, 16], [-90, 8], [180, 8]];
const S = 240;
for (const set of sets) {
  const cells = [];
  for (const id of set.ids) {
    const shots = [];
    for (const [yaw, pitch] of VIEWS) shots.push(await page.evaluate(([i, s, y, p]) => window.shot(i, s, y, p, 0x2a2238), [id, S, yaw, pitch]));
    const info = await page.evaluate((i) => window.info(i), id);
    cells.push({ id, shots, info, p: PRIZE_BY_ID[id] });
  }
  const sheet = await browser.newPage({ viewport: { width: 2 * (VIEWS.length * S + 150), height: Math.ceil(cells.length / 2) * S } });
  await sheet.setContent(`<body style="margin:0;background:#2a2238;color:#fff;font:13px sans-serif;display:grid;grid-template-columns:1fr 1fr">${cells.map((c) => `<div style="display:flex;align-items:center;height:${S}px"><div style="width:150px;padding:0 8px;box-sizing:border-box"><b>${c.id}</b><br>${c.p.name} (${c.p.rarity})<br><span style="opacity:.7">${c.p.hint}</span><br>${c.info.triangles} tris</div>${c.shots.map((s) => `<img src="${s}" width="${S}" height="${S}">`).join('')}</div>`).join('')}</body>`);
  await sheet.screenshot({ path: `build/plush/${set.name}.png` });
  await sheet.close();
  console.log(`build/plush/${set.name}.png: ${cells.map((c) => `${c.id} ${c.info.triangles}`).join(', ')}`);
}
await browser.close();
server.close();
