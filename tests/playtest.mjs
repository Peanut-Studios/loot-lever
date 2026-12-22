// Playtest: checks the rules in Node and lets the bot play whole games.
// Run: node tests/playtest.mjs
import {
  BOX, CLAW, RULES, UPGRADES, UPGRADE_BY_ID, RARITIES, MACHINES, PRIZES, PRIZE_BY_ID, REGULAR_PER_MACHINE, TOTAL_REGULAR,
  prizeR, prizeWeight, prizeBase, artList, fmt, trim, SAVE_KEY,
} from '../game/js/data.js';
import { Game, lootLevel, copiesFor } from '../game/js/logic.js';
import { Pit, overChute, FENCE } from '../game/js/physics.js';
import { Bot, act, playOut } from '../game/js/bot.js';
import { LOOKS } from '../game/js/looks.js';
import { plushGeometry } from '../game/js/plush.js';
import fs from 'node:fs';

let failed = 0;
let count = 0;
const check = (ok, what) => { count++; if (!ok) { failed++; console.log(`FAIL ${what}`); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const section = (name) => console.log(`-- ${name}`);
const rich = (seed = 1) => { const g = new Game(seed); g.coins = 1e30; return g; };
const drain = (g) => { const ev = g.events.slice(); g.events.length = 0; return ev; };
// Steps the game until `done(game)` or `max` seconds; returns every event on the way.
const run = (g, max, done = () => false) => {
  const ev = [];
  for (let t = 0; t < max && !done(g); t += 0.05) { g.step(0.05); ev.push(...drain(g)); }
  return ev;
};
// Sends the claw down on a body and waits until it is back and open. Returns the events.
const grabAt = (g, b, dx = 0) => { g.aimAt(b.x + dx, b.z, true); return run(g, 30, (x) => x.claw.phase === 'ready' && x.claw.tx === null && x.time > 0.3); };
// A game with machine `ix` open and on screen.
const at = (ix, seed = 1) => { const g = rich(seed); g.up.machine = ix; g.up.grip = g.gripNeeded(ix) + 8; g.setMachine(ix, true); drain(g); return g; };
const give = (g, id, n = 1) => { g.loot[id] = (g.loot[id] || 0) + n; g.recalc(); };

// ---------------------------------------------------------------- data
section('data');
{
  const ids = new Set();
  for (const p of PRIZES) { check(!ids.has(p.id), `prize id ${p.id} is used once`); ids.add(p.id); }
  check(MACHINES.length === 6 && PRIZES.length === 72, 'six machines, 72 prizes');
  check(TOTAL_REGULAR === 66 && REGULAR_PER_MACHINE === 11, '66 regular prizes, 11 a machine');
  const KINDS = ['pay', 'own', 'grip', 'speed', 'luck', 'discount', 'fever', 'offline', 'twin', 'wide', 'magnet', 'tenth', 'refund', 'feverx', 'mega'];
  for (const m of MACHINES) {
    const n = (r) => m.prizes.filter((p) => p.rarity === r).length;
    check(n('C') === 4 && n('U') === 3 && n('R') === 2 && n('E') === 1 && n('L') === 1 && n('M') === 1, `${m.id}: 4 common, 3 uncommon, 2 rare, 1 epic, 1 legendary, 1 mythic`);
    check(m.name && m.series && m.colors && m.colors.body && m.colors.trim && m.colors.floor && m.colors.neon, `${m.id} has a name and colours`);
    check(m.prizes.find((p) => p.rarity === 'M').kind === 'mega', `${m.id}: the mythic multiplies all pay`);
  }
  for (const p of PRIZES) {
    check(p.name && p.flavor && p.hint, `${p.id} has a name, a hint and a line of text`);
    check(KINDS.includes(p.kind) && p.v > 0, `${p.id} has a known effect`);
    check(typeof LOOKS[p.id] === 'function', `${p.id} has a look`);
  }
  check(Object.keys(LOOKS).every((id) => PRIZE_BY_ID[id]), 'every look belongs to a prize');
  for (let i = 1; i < MACHINES.length; i++) {
    check(MACHINES[i].cost > MACHINES[i - 1].cost * 50 && MACHINES[i].value === MACHINES[i - 1].value * 20 && MACHINES[i].weight === MACHINES[i - 1].weight * 3, `${MACHINES[i].id} costs much more, pays 20 times more and weighs 3 times more`);
    check(MACHINES[i].crate > MACHINES[i - 1].crate * 20, `${MACHINES[i].id}: crates cost more than the machine before`);
  }
  for (const key of ['chance', 'free']) check(near(RARITIES.reduce((a, r) => a + r[key], 0), 1, 1e-9), `rarity ${key} chances add up to 1`);
  check(RARITIES.find((r) => r.id === 'M').chance === 1 / 2000, 'a mythic is 1 in 2,000 crate prizes');
  for (let i = 1; i < RARITIES.length; i++) check(RARITIES[i].value > RARITIES[i - 1].value && RARITIES[i].weight > RARITIES[i - 1].weight && RARITIES[i].r > RARITIES[i - 1].r, `${RARITIES[i].name} is worth more, heavier and bigger`);
  check(UPGRADES.length === 12 && new Set(UPGRADES.map((u) => u.id)).size === 12, '12 upgrades');
  for (const u of UPGRADES) check(u.name && u.text && u.art && u.max >= 1, `${u.id} has a name, a text and art`);
  for (const [id, art] of Object.entries(artList())) check(fs.existsSync(`game/assets/sprites/${id}.png`), `sprite ${id} (${art}) is imported`);
  for (const p of PRIZES) check(fs.existsSync(`game/assets/prizes/${p.id}.png`), `prize picture ${p.id} is rendered`);
  check(fmt(0) === '0' && fmt(9999) === '9,999' && fmt(12345) === '12.3K' && fmt(1.5e9) === '1.50B' && fmt(999999) === '1.00M', 'numbers are short');
  check(trim(1.5) === '1.5' && trim(2) === '2' && trim(1.255, 2) === '1.25' || trim(1.255, 2) === '1.26', 'multipliers drop trailing zeros');
  check(SAVE_KEY === 'loot-lever.save.v2', 'the claw game saves under its own key (slot machine saves are left alone)');
  check(lootLevel(0) === 0 && lootLevel(1) === 1 && lootLevel(2) === 2 && lootLevel(3) === 2 && lootLevel(4) === 3 && lootLevel(1e9) === RULES.maxLootLevel, 'copies level a prize up at 2, 4, 8 ...');
  check(copiesFor(1) === 1 && copiesFor(4) === 8, 'copiesFor is the inverse');
}

// ---------------------------------------------------------------- plush models
section('plush models');
{
  let most = 0;
  for (const p of PRIZES) {
    let g = null;
    try { g = plushGeometry(p.id); } catch (e) { check(false, `${p.id} builds (${e.message})`); continue; }
    most = Math.max(most, g.triangles);
    check(g.triangles > 300 && g.triangles <= 9000, `${p.id}: ${g.triangles} triangles (at most 9,000)`);
    const pos = g.geo.attributes.position;
    let far = 0; let bad = false;
    for (let i = 0; i < pos.count; i++) { const d = Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i)); if (!(d >= 0)) bad = true; far = Math.max(far, d); }
    check(!bad && far >= 0.8 && far <= 1.62, `${p.id}: reaches ${far.toFixed(2)} from its centre (the physics ball is 1)`);
    check(['soft', 'gold', 'pearl'].includes(g.finish), `${p.id}: finish ${g.finish}`);
  }
  // a machine full of the heaviest prizes of one machine stays inside the scene's budget
  for (const m of MACHINES) {
    const tris = m.prizes.map((p) => plushGeometry(p.id).triangles).sort((a, b) => b - a);
    const avg = tris.reduce((a, b) => a + b, 0) / tris.length;
    check(avg * (RULES.capacity + RULES.overflow) < 330e3, `${m.id}: a full machine is about ${Math.round(avg * 40 / 1000)}K triangles of plush`);
  }
  console.log(`   biggest plush: ${most} triangles`);
}

// ---------------------------------------------------------------- physics
section('physics');
{
  const pit = new Pit();
  const a = pit.add('bear', 0.46, 1, 1, 3, 0);
  for (let i = 0; i < 240; i++) pit.step(1 / 60);
  check(near(a.y, 0.46, 0.03) && Math.abs(a.x - 1) < 0.05, `a prize falls and rests on the floor (y ${a.y.toFixed(2)})`);
  check(a.asleep, 'and falls asleep');
  const b = pit.add('bear', 0.46, 1, 1, 3, 0.05);
  for (let i = 0; i < 300; i++) pit.step(1 / 60);
  check(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) >= 0.9, `two prizes do not sink into each other (${Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z).toFixed(2)} apart)`);
  // a pile stays in the box and out of the walls
  const pile = new Pit();
  for (let i = 0; i < 40; i++) pile.add('bear', 0.46 + (i % 5) * 0.06, 1, -0.5 + (i % 5) * 0.6, 1 + i * 0.5, -1.5 + (i % 4) * 0.7);
  let won = 0;
  for (let i = 0; i < 900; i++) { pile.step(1 / 60); won += pile.fallen.length; }
  const inBox = pile.bodies.every((p) => Math.abs(p.x) <= BOX.w / 2 - p.r + 0.02 && Math.abs(p.z) <= BOX.d / 2 - p.r + 0.02 && p.y >= p.r - 0.03 && p.y < BOX.top + 2);
  check(inBox, '40 prizes poured in stay inside the box');
  check(pile.bodies.length + won === 40, `none is lost (${pile.bodies.length} in the box, ${won} down the chute)`);
  check(pile.bodies.filter((p) => !p.asleep).length <= 3, `the pile comes to rest (${pile.bodies.filter((p) => !p.asleep).length} still awake after 15 s)`);
  // the chute
  const ch = new Pit();
  ch.add('bear', 0.46, 1, BOX.home.x, 2.5, BOX.home.z);
  let fell = null;
  for (let i = 0; i < 240 && !fell; i++) { ch.step(1 / 60); if (ch.fallen.length) fell = ch.fallen[0]; }
  check(fell && ch.bodies.length === 0, 'a prize dropped over the chute falls through and is taken out');
  check(overChute(BOX.home.x, BOX.home.z) && !overChute(0, 0) && !overChute(-2, 0) && FENCE.length === 2, 'the chute is the front left corner, fenced on two sides');
  const fence = new Pit();
  const f = fence.add('bear', 0.46, 1, BOX.chute.x1 + 0.6, 0.46, 1.6, -3, 0, 0);
  for (let i = 0; i < 240; i++) fence.step(1 / 60);
  check(fence.bodies.length === 1 && f.x > BOX.chute.x1, 'a prize rolling along the floor is stopped by the fence');
  // same input, same result
  const sim = () => { const p = new Pit(); for (let i = 0; i < 20; i++) p.add('bear', 0.5, 1, (i % 5) * 0.5 - 1, 1 + i * 0.4, (i % 3) * 0.5 - 0.5); for (let i = 0; i < 400; i++) p.step(1 / 60); return p.bodies.map((q) => `${q.x.toFixed(6)},${q.y.toFixed(6)},${q.z.toFixed(6)}`).join(';'); };
  check(sim() === sim(), 'the physics is deterministic');
}

// ---------------------------------------------------------------- the claw
section('the claw');
{
  const g = new Game(1);
  check(g.coins === RULES.startCoins && g.machine === 0 && g.unlocked() === 1, 'a new game starts with nothing on machine 1');
  check(g.pit.bodies.length === RULES.startPile && g.pit.bodies.every((b) => PRIZE_BY_ID[b.id].tier === 0 && 'CU'.includes(PRIZE_BY_ID[b.id].rarity)), `the machine starts with ${RULES.startPile} common and uncommon prizes`);
  check(g.claw.phase === 'ready' && near(g.claw.x, BOX.home.x, 1e-9) && near(g.claw.y, BOX.top, 1e-9), 'the claw waits over the chute');
  check(!g.canDrop() && g.drop() === false, 'it may not go down into the chute');
  check(g.exposed().length >= 4, `some prizes are in reach (${g.exposed().length})`);
  const t = g.pickTarget();
  check(!!t && g.holdWord(PRIZE_BY_ID[t.id]) !== 'heavy', 'there is a prize worth going for that this claw can hold');
  const t0 = g.time;
  const ev = grabAt(g, t);
  const types = ev.map((e) => e.type);
  check(types.includes('drop') && types.includes('land') && types.includes('grab'), `the claw goes down, lands and grabs (${[...new Set(types)].join(' ')})`);
  const grab = ev.find((e) => e.type === 'grab');
  check(grab && grab.uid === t.uid && grab.c > 0.8 && grab.hold >= 1, `a centred grab holds (centring ${grab && grab.c.toFixed(2)}, hold ${grab && grab.hold.toFixed(2)})`);
  const won = ev.find((e) => e.type === 'won');
  check(won && won.id === t.id && won.isNew && !won.lucky && won.value > 0, 'the prize is carried to the chute and won');
  check(types.indexOf('release') > types.indexOf('grab') && types.indexOf('won') > types.indexOf('release'), 'grab, release, won in that order');
  check(g.coins === won.value && g.loot[t.id] === 1 && g.stats.won === 1 && g.stats.grabs === 1, 'it pays coins and joins the collection');
  check(g.claw.phase === 'ready' && g.claw.open === 1 && g.claw.held === null, 'the claw is open and ready again');
  const cycle = g.time - t0;
  check(cycle > 2.5 && cycle < 9, `one grab takes ${cycle.toFixed(1)} s`);

  // a miss
  const m = new Game(2);
  m.pit.clear();
  m.aimAt(1.5, -1, true);
  const mev = run(m, 20, (x) => x.claw.phase === 'ready' && x.claw.tx === null && x.time > 0.3).map((e) => e.type);
  check(mev.includes('miss') && !mev.includes('grab') && m.stats.misses === 1, 'closing on nothing is a miss');
  check(near(m.claw.x, BOX.home.x, 1e-6), 'and the claw comes home');

  // steering
  const s = new Game(3);
  s.steer(1, 0); run(s, 1);
  check(s.claw.x > BOX.home.x + 1 && s.claw.vx > 0, 'the stick moves the claw');
  check(Math.hypot(s.claw.sx, s.claw.sz) > 0.005, 'and the head swings behind');
  s.steer(0, 0); run(s, 6);
  check(s.claw.vx === 0 && Math.hypot(s.claw.sx, s.claw.sz) < 0.02, 'letting go stops it and the swing dies down');
  s.steer(1, -1); run(s, 6);
  check(near(s.claw.x, BOX.w / 2 - BOX.reach, 1e-6) && near(s.claw.z, -(BOX.d / 2 - BOX.reach), 1e-6), 'the rail ends before the glass');
  s.steer(0, 0);
  check(s.aimAt(0, 0, false) && s.claw.tx === 0, 'the claw can be sent to a spot');
  run(s, 6, (x) => x.claw.tx === null);
  check(Math.hypot(s.claw.x, s.claw.z) < 0.03 && s.claw.phase === 'ready', 'and stops there without going down');
  check(s.drop() && s.claw.phase === 'down' && !s.aimAt(1, 1) && !s.drop(), 'DROP sends it down; it cannot be sent anywhere on the way');

  // weight against grip
  const h = at(1, 4);
  const common = MACHINES[1].prizes.find((p) => p.rarity === 'C');
  const legend = MACHINES[1].prizes.find((p) => p.rarity === 'L');
  h.up.grip = h.gripNeeded(1);
  check(h.hold(common, 0.55).ratio >= 1 && h.holdWord(common) === 'solid', 'with the grip a machine asks for, its commons hold');
  check(h.hold(legend, 1).ratio < h.hold(common, 1).ratio, 'a legendary is heavier');
  check(h.hold(common, 1).force > h.hold(common, 0).force, 'a centred grab holds better');
  h.up.grip = 0;
  check(h.holdWord(common) === 'heavy', 'with no grip upgrades the next machine is too heavy');
  h.pit.clear();
  const body = h.pit.add(common.id, prizeR(common), prizeWeight(common), 1, 0.46, -1);
  for (let i = 0; i < 60; i++) h.pit.step(1 / 60);
  const sev = grabAt(h, body).map((e) => e.type);
  check(sev.includes('grab') && sev.includes('slip') && !sev.includes('won') && h.stats.slips === 1, 'a prize that is too heavy slides out on the way');
  check(h.pit.bodies.includes(body) && !body.held, 'and lands back in the machine');
  const before = h.grip();
  h.up.grip = 5;
  check(near(h.grip(), before * UPGRADE_BY_ID.grip.per ** 5, 1e-9), 'IRON GRIP multiplies the grip');

  // a lucky drop: a prize pushed into the chute pays too
  const l = new Game(5);
  l.pit.clear();
  l.pit.add('bear', 0.46, 1, BOX.home.x, 2, BOX.home.z);
  const lev = run(l, 4, (x) => x.stats.won > 0);
  const lw = lev.find((e) => e.type === 'won');
  check(lw && lw.lucky && l.stats.lucky === 1 && l.coins > 0, 'a prize that falls in by itself is a LUCKY DROP and pays');

  // upgrades that change the claw
  const u = rich(6);
  const sp = u.speedMult(); const gr = u.grabR(); const dmp = u.swayDamp(); const gn = u.swayGain();
  u.up.speed = 4; u.up.wide = 3; u.up.steady = 3;
  check(near(u.speedMult(), sp * (1 + 4 * UPGRADE_BY_ID.speed.per), 1e-9) && near(u.grabR(), gr * 1.3, 1e-9), 'TURBO MOTOR and BIG CLAW do what they say');
  check(u.swayDamp() > dmp && u.swayGain() < gn && u.swayGain() > 0, 'STEADY CABLE calms the swing');
  u.up.steady = UPGRADE_BY_ID.steady.max;
  check(u.swayGain() > 0, 'even a maxed cable still swings a little');
}

section('drawing between two steps');
{
  // The page draws the claw and the prizes between two physics steps (blend, draw, unblend).
  const snap = (g) => JSON.stringify([g.claw.x, g.claw.y, g.claw.z, g.claw.sx, g.claw.sz, g.claw.open, g.pit.bodies.map((b) => [b.x, b.y, b.z, ...b.q, b.squash])]);
  const g = new Game(5);
  g.blend(0.5); g.unblend();
  check(snap(g) === snap(new Game(5)), 'blending before the first step changes nothing');
  g.steer(1, -0.4);
  for (let i = 0; i < 12; i++) g.step(RULES.dt);
  const was = { x: g.claw.was.x, z: g.claw.was.z }; const now = { x: g.claw.x, z: g.claw.z };
  check(now.x - was.x > 0.005, `the claw moves in a step (${((now.x - was.x) * 1000).toFixed(1)} mm)`);
  const before = snap(g);
  g.blend(0.25);
  check(near(g.claw.x, was.x + (now.x - was.x) * 0.25, 1e-12) && near(g.claw.z, was.z + (now.z - was.z) * 0.25, 1e-12), 'a quarter of a step later the claw is drawn a quarter of the way');
  check(near(g.headX(), g.claw.x + g.claw.sx, 1e-12), 'and its head with it');
  g.unblend();
  check(snap(g) === before, 'unblend puts everything back to the bit');
  g.blend(1); check(snap(g) === before, 'at a whole step nothing is blended'); g.unblend();
  // A frame that ends right on a step: the page asks for the very start of the next one (k = 0, or a hair
  // under it), and gets where everything was, not a jump of a whole step.
  g.blend(-1e-9); check(g.claw.x === was.x && g.claw.z === was.z, 'a hair before a step the claw is drawn where it was'); g.unblend();
  check(snap(g) === before, 'and put back');
  {
    // frames of 12.5 ms: every fourth one ends exactly on a step (3 steps are 50 ms), and the claw must
    // be drawn 12.5 ms further each time, never a whole step ahead
    const f = new Game(5); f.steer(1, 0);
    for (let i = 0; i < 60; i++) f.step(RULES.dt);
    f.acc = 0;
    let worst = 0; let last = null; const top = f.claw.vx;
    for (let i = 0; i < 400; i++) {
      f.step(0.0125);
      f.blend(f.acc / RULES.dt); const x = f.claw.x; f.unblend();
      if (last !== null && f.claw.vx === top && x < 2.3) worst = Math.max(worst, Math.abs((x - last) / 0.0125 - top) / top);
      last = x;
    }
    check(top > 2 && worst < 1e-6, `frames that end right on a step draw the claw evenly (the worst is ${(worst * 100).toFixed(4)}% off its speed)`);
  }
  // a falling, turning prize: between its two places, the turn still of length 1
  const h = at(0, 3);
  h.spawn(h.pit.bodies[0].id, 'crate');
  let moving = null;
  for (let i = 0; i < 40 && !moving; i++) { h.step(RULES.dt); moving = h.pit.bodies.find((b) => b.was && Math.abs(b.y - b.was[1]) > 0.01) || null; }
  check(!!moving, 'a prize from a crate falls');
  if (moving) {
    const y1 = moving.y; const y0 = moving.was[1]; const keep = snap(h);
    h.blend(0.5);
    check(near(moving.y, (y0 + y1) / 2, 1e-12), 'halfway through the step it is drawn halfway down');
    check(near(Math.hypot(...moving.q), 1, 1e-9), 'and its turn is a clean one');
    h.unblend();
    check(snap(h) === keep, 'and it is put back to the bit');
  }
  // a machine change is a jump, not a move: nothing slides across the box
  const j = at(0, 2); j.steer(1, 0); for (let i = 0; i < 90; i++) j.step(RULES.dt);
  j.up.machine = 1; j.setMachine(1, true); const cx = j.claw.x;
  j.blend(0.5); check(j.claw.x === cx, 'after a machine change the claw is drawn where it is'); j.unblend();
  // drawing must not change the game: the same game with a blend in every step
  const a = new Game(9); const b2 = new Game(9); const botA = new Bot(); const botB = new Bot();
  for (let i = 0; i < 60 * 60; i++) {
    if (i % 20 === 0) { act(a, botA.decide(a)); act(b2, botB.decide(b2)); }
    a.step(RULES.dt); b2.step(RULES.dt * 0.4); b2.blend(b2.acc / RULES.dt); b2.unblend(); b2.step(RULES.dt * 0.6); b2.blend(0.7); b2.unblend();
  }
  check(a.count === b2.count && a.coins === b2.coins && snap(a) === snap(b2), `a minute of play is the same game with and without blending (${a.count} prizes won)`);
}

// ---------------------------------------------------------------- AUTO CLAW
section('AUTO CLAW');
{
  const g = new Game(7);
  run(g, 10);
  check(g.stats.drops === 0, 'without the upgrade the claw waits for the player');
  g.coins = 1e9; g.buyUpgrade('auto'); g.up.grip = 3; drain(g);
  check(g.up.auto === 1 && g.autoOn, 'buying AUTO CLAW turns it on');
  run(g, 60);
  check(g.stats.won >= 4, `it wins prizes by itself (${g.stats.won} in a minute)`);
  check(g.toggleAuto() && !g.autoOn, 'it can be switched off');
  const n = g.stats.drops;
  run(g, 20, (x) => x.claw.phase === 'ready' && x.claw.tx === null);
  run(g, 10);
  check(g.stats.drops <= n + 1, 'and then it stops');
  const fresh = new Game(8);
  check(!fresh.toggleAuto(), 'the toggle does nothing before the upgrade');
  // a player on the stick keeps control
  const p = new Game(9); p.coins = 1e9; p.buyUpgrade('auto'); drain(p);
  p.steer(1, 0); run(p, 2);
  check(p.stats.drops === 0, 'AUTO CLAW waits while the player steers');
  check(RULES.autoAim[1] > RULES.autoAim[5] && RULES.autoAim.length === UPGRADE_BY_ID.auto.max + 1, 'its aim gets better with every level');
}

// ---------------------------------------------------------------- crates and odds
section('crates');
{
  const g = rich(10);
  const ch = g.chances('crate');
  check(near(Object.values(ch).reduce((a, b) => a + b, 0), 1, 1e-9), 'the chances of one crate prize add up to 1');
  for (const r of RARITIES) check(near(ch[r.id], r.chance, 1e-9), `${r.name}: ${trim(ch[r.id] * 100, 3)}% before any luck`);
  const fr = g.chances('free');
  check(fr.E === 0 && fr.L === 0 && fr.M === 0 && near(fr.C + fr.U + fr.R, 1, 1e-9), 'free prizes are never epic or better');
  g.crates.dryL = RULES.legendPity - 2; g.crates.dryM = 800;
  const same = g.chances('crate');
  check(near(same.L, ch.L, 1e-12) && near(same.M, ch.M, 1e-12), 'the odds shown never have pity folded in');
  // buying
  const c = new Game(11);
  check(!c.canCrate(1) && !c.buyCrate(1), 'no coins, no crate');
  c.coins = 1000;
  const price = c.cratePrice(1);
  check(near(price, MACHINES[0].crate, 1e-9) && c.bulkSizes().join() === '1', 'the first crate costs the list price; one at a time');
  check(c.buyCrate(1), 'a crate can be bought');
  const ev = drain(c);
  const ce = ev.find((e) => e.type === 'crate');
  check(ce && ce.n === 1 && ce.drops.length === RULES.crateSize && near(ce.price, price, 1e-9) && ce.drops.every((id) => PRIZE_BY_ID[id].tier === 0), 'it holds 5 prizes of this machine');
  check(near(c.coins, 1000 - price, 1e-9) && c.crates.bought[0] === 1 && near(c.cratePrice(1), price * RULES.crateGrowth, 1e-9), 'it is paid for and the next one costs 4% more');
  check(c.inside() === RULES.startPile + RULES.crateSize, 'its prizes are on the way');
  const sp = run(c, 3).filter((e) => e.type === 'spawn' && e.from === 'crate');
  check(sp.length === RULES.crateSize && sp.map((e) => e.id).join() === ce.drops.join(), 'and fall into the machine one after the other');
  check(!c.buyCrate(3), 'three at once needs the FORKLIFT');
  c.up.bulk = 1; c.coins = 1e9;
  check(c.bulkSizes().join() === '1,3' && near(c.cratePrice(3), c.cratePrice(1) * (1 + RULES.crateGrowth + RULES.crateGrowth ** 2), 1e-9), 'three crates cost three rising prices');
  check(c.buyCrate(3) && c.crates.bought[0] === 4, 'and can be bought at once');
  // a full machine
  const f = rich(12);
  let bought = 0;
  while (f.buyCrate(1)) bought++;
  check(bought === Math.floor((RULES.capacity - RULES.startPile) / RULES.crateSize) && !f.crateFits(1), `a machine takes ${RULES.capacity} prizes: ${bought} crates fit at the start`);
  // pity
  const p = rich(13);
  p.crates.dryL = RULES.legendPity - 1;
  check(PRIZE_BY_ID[p.roll('crate')].rarity === 'L' && p.crates.dryL === 0, `a legendary is certain within ${RULES.legendPity} crate prizes`);
  p.crates.dryM = RULES.mythicPity - 1;
  check(PRIZE_BY_ID[p.roll('crate')].rarity === 'M' && p.crates.dryM === 0 && p.crates.dryL === 0, `a mythic within ${fmt(RULES.mythicPity)}`);
  p.crates.dryL = RULES.legendPity - 1;
  check(PRIZE_BY_ID[p.roll('free')].rarity !== 'L' && p.crates.dryL === RULES.legendPity - 1, 'free prizes do not touch the pity');
  // the rolls follow the odds
  const r = rich(14);
  const seen = { C: 0, U: 0, R: 0, E: 0, L: 0, M: 0 };
  const N = 60000;
  for (let i = 0; i < N; i++) { r.crates.dryL = 0; r.crates.dryM = 0; seen[PRIZE_BY_ID[r.roll('crate')].rarity]++; }
  for (const id of ['C', 'U', 'R', 'E', 'L']) check(near(seen[id] / N, ch[id], 0.012) || Math.abs(seen[id] / N - ch[id]) < ch[id] * 0.12, `${id}: rolled ${(seen[id] / N * 100).toFixed(2)}% of ${N} (odds ${(ch[id] * 100).toFixed(2)}%)`);
  check(seen.M >= 12 && seen.M <= 55, `mythic: ${seen.M} in ${N} (about 30 expected)`);
  // luck
  const k = rich(15);
  k.up.luck = UPGRADE_BY_ID.luck.max;
  const lucky = k.chances('crate');
  check(lucky.L > ch.L * 2 && lucky.M > ch.M && lucky.M < ch.M * 2.5 && lucky.C < ch.C && near(Object.values(lucky).reduce((a, b) => a + b, 0), 1, 1e-9), `LUCKY STOCK maxed: legendary ${(lucky.L * 100).toFixed(2)}%, mythic 1 in ${Math.round(1 / lucky.M)}`);
  // discounts and free crates
  const d = rich(16);
  const full = d.cratePrice(1);
  give(d, 'piglet', 1);
  check(near(d.cratePrice(1), full * (1 - 0.015), 1e-9), 'Hamlet makes crates 1.5% cheaper');
  give(d, 'reaper', 1);
  check(d.b.refund === 8, 'Mr. Scythe: 8% of crates are free');
  d.loot.reaper = 1e6; d.recalc();
  check(d.b.refund <= 50, 'free crates stop at 50%');
}

// ---------------------------------------------------------------- stock
section('stock');
{
  const g = new Game(17);
  g.pit.clear();
  const ev = run(g, RULES.trickleEvery * 3 + 1);
  const free = ev.filter((e) => e.type === 'spawn' && e.from === 'free');
  check(free.length >= 3 && g.stats.free === free.length, `an empty machine gets a free prize every ${RULES.trickleEvery} s`);
  const full = new Game(18);
  for (let i = 0; i < 6; i++) full.spawn('bear', 'free');
  drain(full);
  check(full.inside() >= full.trickleCap(), 'with enough prizes inside');
  const fev = run(full, RULES.trickleEvery * 3 + 1).filter((e) => e.type === 'spawn');
  check(fev.length === 0, 'the PRIZE GUY waits');
  const up = rich(19);
  const e0 = up.trickleEvery(); const c0 = up.trickleCap();
  up.up.restock = 4;
  check(up.trickleEvery() < e0 * 0.6 && up.trickleCap() === c0 + 4, 'PRIZE GUY upgrades: faster, and more fit');
  // never stuck: a machine with only prizes that are too heavy gets a light one
  const s = at(2, 20);
  s.up.grip = s.gripNeeded(2);
  s.pit.clear();
  const heavy = MACHINES[2].prizes.find((p) => p.rarity === 'M');
  for (let i = 0; i < s.trickleCap() + 2; i++) s.pit.add(heavy.id, prizeR(heavy), prizeWeight(heavy), -0.5 + (i % 4) * 0.9, 1 + i * 0.3, -1.5 + (i % 3) * 1.2);
  run(s, 3);
  check(s.holdable() === 0, 'a machine full of prizes this claw cannot hold');
  const sev = run(s, s.trickleEvery() * 3 + 1).filter((e) => e.type === 'spawn');
  check(sev.length >= 2 && sev.every((e) => PRIZE_BY_ID[e.id].rarity === 'C'), 'still gets light prizes, so the player is never stuck');
}

// ---------------------------------------------------------------- pay and the collection
section('pay and the collection');
{
  const g = new Game(21);
  const bear = PRIZE_BY_ID.bear;
  check(g.valueOf(bear) === 1 && prizeBase(PRIZE_BY_ID.corgi) === 40 && prizeBase(PRIZE_BY_ID.fish) === 20, 'a common of machine 1 pays 1 coin, its legendary 40, a common of machine 2 pays 20');
  g.up.value = 3;
  check(near(g.valueOf(bear), UPGRADE_BY_ID.value.per ** 3, 1e-9), 'PRICE TAGS multiply the pay');
  g.up.value = 0;
  give(g, 'bear');
  check(near(g.valueOf(bear), 1.06, 1e-9) && near(g.valueOf(PRIZE_BY_ID.fish), 20, 1e-9), 'Beary: prizes of its machine pay +6%, the others do not');
  give(g, 'bear'); // 2 copies: level 2
  check(g.level('bear') === 2 && near(g.valueOf(bear), 1.12, 1e-9), 'two copies: level 2, the bonus doubles');
  give(g, 'pup');
  check(near(g.valueOf(PRIZE_BY_ID.fish), 20 * 1.015, 1e-9), 'Biscuit: all prizes pay +1.5%');
  // sets
  const s = new Game(22);
  const reg = MACHINES[0].prizes.filter((p) => p.rarity !== 'M');
  const plain = () => { const b = s.b; return b.sets; };
  for (let i = 0; i < RULES.setNeed - 1; i++) give(s, reg[i].id);
  check(plain() === 1 && s.setOf(0) === RULES.setNeed - 1, 'six different prizes: no set yet');
  give(s, reg[RULES.setNeed - 1].id);
  check(plain() === RULES.setMult, `seven of eleven: a SET, everything pays x${RULES.setMult}`);
  for (let i = RULES.setNeed; i < reg.length; i++) give(s, reg[i].id);
  check(plain() === RULES.fullMult && s.setOf(0) === REGULAR_PER_MACHINE, `all eleven: a FULL SET, x${RULES.fullMult} instead`);
  give(s, 'goldbear');
  check(s.setOf(0) === REGULAR_PER_MACHINE && s.distinct() === 11 && s.distinctAll() === 12 && s.b.mega === 2, 'the mythic is not part of the set; it doubles all pay');
  // set events come from winning
  const w = new Game(23);
  for (let i = 0; i < RULES.setNeed - 1; i++) give(w, reg[i].id);
  w.pit.clear();
  w.pit.add(reg[RULES.setNeed - 1].id, 0.46, 1, BOX.home.x, 2, BOX.home.z);
  const wev = run(w, 4, (x) => x.stats.won > 0);
  check(wev.some((e) => e.type === 'set' && e.kind === 'set' && e.machine === 0), 'winning the seventh prize announces the SET');
  // twin, every tenth, caps
  const t = new Game(24);
  t.loot.redpanda = 1e9; t.loot.cake = 1e9; t.loot.hydra = 1e9; t.recalc();
  check(t.b.twin === 75, 'twin pay stops at 75%');
  const te = new Game(25);
  give(te, 'corgi');
  check(te.b.tenth === 5, 'Sir Loaf: every 10th prize pays x5');
  give(te, 'demon');
  check(te.b.tenth === 11, 'with Lil Hades the two add up');
  te.count = 9; te.pit.clear();
  te.pit.add('bear', 0.46, 1, BOX.home.x, 2, BOX.home.z);
  const tev = run(te, 4, (x) => x.stats.won > 0).find((e) => e.type === 'won');
  check(tev && tev.tenth && !tev.twin && near(tev.value, 11, 1e-9), 'the tenth prize is paid that way');
  const mg = new Game(26);
  give(mg, 'kraken'); give(mg, 'golddragon');
  check(mg.b.magnet > 0.8 && mg.b.magnet <= 0.9 && mg.hold(bear, 0).force > new Game(26).hold(bear, 0).force, 'magnets make an off-centre grab count as centred');
  const dc = new Game(27);
  dc.loot.piglet = 1e9; dc.loot.toast = 1e9; dc.loot.blackhole = 1e9; dc.recalc();
  check(dc.b.discount === 60, 'crate discounts stop at 60%');
}

// ---------------------------------------------------------------- FEVER
section('FEVER');
{
  const g = new Game(28);
  g.fever.pts = RULES.feverNeed - 1;
  g.pit.clear();
  g.pit.add('bear', 0.46, 1, BOX.home.x, 2, BOX.home.z);
  const ev = run(g, 4, (x) => x.stats.won > 0);
  const fs1 = ev.find((e) => e.type === 'fever_start');
  check(fs1 && g.inFever() && near(fs1.time, RULES.feverTime, 1e-9) && fs1.mult === RULES.feverMult, `a full meter starts FEVER: ${RULES.feverTime} s at x${RULES.feverMult}`);
  check(near(g.valueOf(PRIZE_BY_ID.fish), 20 * RULES.feverMult, 1e-9) && near(g.grip(), RULES.grip * RULES.feverGrip, 1e-9) && near(g.speedMult(), RULES.feverSpeed, 1e-9), 'pay, grip and speed go up');
  const rain = run(g, 2).filter((e) => e.type === 'spawn' && e.from === 'fever');
  check(rain.length === RULES.feverRain, `${RULES.feverRain} free prizes rain in`);
  const pts = g.fever.pts;
  g.pit.add('bear', 0.46, 1, BOX.home.x, 2, BOX.home.z);
  run(g, 3, (x) => x.stats.won > 1);
  check(g.fever.pts === pts, 'the meter does not fill during FEVER');
  const end = run(g, RULES.feverTime + 1, (x) => !x.inFever()).find((e) => e.type === 'fever_end');
  check(end && end.paid > 0 && !g.inFever() && g.stats.fevers === 1 && g.stats.bestFever === end.paid, 'it ends and says what it paid');
  const u = new Game(29);
  u.up.fever = 2;
  check(u.feverTime() === RULES.feverTime + 4 && u.feverMult() === RULES.feverMult + 1, 'FEVER TIME upgrades make it longer and stronger');
  check(RULES.feverPts.M > RULES.feverPts.L && RULES.feverPts.L > RULES.feverPts.C, 'rarer prizes fill the meter more');
}

// ---------------------------------------------------------------- upgrades and machines
section('upgrades and machines');
{
  const g = new Game(30);
  for (const u of UPGRADES) check(g.upgradeCost(u.id) > 0, `${u.id} has a price`);
  check(g.blocked('grip') === 'coins' && !g.buyUpgrade('grip'), 'no coins, no upgrade');
  g.coins = 3;
  check(g.buyUpgrade('grip') && g.up.grip === 1 && g.coins === 0, 'IRON GRIP costs 3 coins at first');
  check(near(g.upgradeCost('grip'), 3 * UPGRADE_BY_ID.grip.growth, 1e-9), 'and more each level');
  check(drain(g).some((e) => e.type === 'upgrade' && e.id === 'grip' && e.level === 1), 'buying says so');
  const r = rich(31);
  for (const u of UPGRADES) { if (u.id === 'machine') continue; while (r.buyUpgrade(u.id)); check(r.up[u.id] === u.max && r.blocked(u.id) === 'max', `${u.id} stops at level ${u.max}`); }
  // the next machine
  const m = rich(32);
  check(m.blocked('machine') === 'set', 'the next machine first needs 7 of 11 prizes of this one');
  for (const p of MACHINES[0].prizes.slice(0, RULES.setNeed)) give(m, p.id);
  check(m.blocked('machine') === 'grip' && m.gripNeeded(1) > 0, `then a grip that can hold its prizes (IRON GRIP level ${m.gripNeeded(1)})`);
  m.up.grip = m.gripNeeded(1);
  check(m.blocked('machine') === '' && m.upgradeCost('machine') === MACHINES[1].cost, 'then its price');
  const pile0 = m.pit.bodies.map((b) => b.id).sort().join();
  check(m.buyUpgrade('machine') && m.machine === 1 && m.unlocked() === 2, 'it opens and you stand in front of it');
  const mev = drain(m).map((e) => e.type);
  check(mev.includes('unlock') && mev.includes('machine'), 'with an unlock and a machine event');
  check(m.pit.bodies.length === RULES.startPile && m.pit.bodies.every((b) => PRIZE_BY_ID[b.id].tier === 1), 'it starts with its own prizes');
  check(m.hold(MACHINES[1].prizes[0], 0.55).ratio >= 1, 'which this claw can hold');
  check(m.canSwitch(0) && m.setMachine(0) && m.machine === 0 && m.pit.bodies.map((b) => b.id).sort().join() === pile0, 'walking back finds the old machine as it was left');
  check(!m.canSwitch(2) && !m.setMachine(2) && !m.setMachine(0), 'a locked machine, or the one on screen, cannot be picked');
  m.aimAt(1, -1, true); run(m, 8, (x) => x.claw.phase !== 'ready');
  check(m.claw.phase !== 'ready' && !m.setMachine(1), 'nor any while the claw is busy');
  const fk = rich(40); fk.up.restock = UPGRADE_BY_ID.restock.max; fk.up.bulk = 1;
  check(fk.trickleCap() + 3 * RULES.crateSize <= RULES.capacity, 'three crates fit a machine the PRIZE GUY has filled');
  for (let i = 1; i < MACHINES.length; i++) check(new Game(1).gripNeeded(i) <= UPGRADE_BY_ID.grip.max - 8, `IRON GRIP has levels to spare for machine ${i + 1} (needs ${new Game(1).gripNeeded(i)})`);
  // the last machine
  const last = at(5, 33);
  check(last.blocked('machine') === 'max' && last.upgradeCost('machine') === Infinity, 'after the sixth machine there is no next one');
}

// ---------------------------------------------------------------- the ending
section('the ending');
{
  const g = new Game(34);
  for (const p of PRIZES) if (p.rarity !== 'M' && p.id !== 'bear') give(g, p.id);
  check(g.distinct() === TOTAL_REGULAR - 1 && !g.ended, 'one prize short');
  g.pit.clear();
  g.pit.add('bear', 0.46, 1, BOX.home.x, 2, BOX.home.z);
  const ev = run(g, 4, (x) => x.ended);
  check(g.ended && ev.filter((e) => e.type === 'ending').length === 1, 'winning the last regular prize is the ending');
  g.pit.add('bear', 0.46, 1, BOX.home.x, 2, BOX.home.z);
  check(!run(g, 4, (x) => x.stats.won > 1).some((e) => e.type === 'ending'), 'it is said once; the game goes on');
  check(g.distinctAll() === 66, 'the six mythics are still out there');
}

// ---------------------------------------------------------------- saving
section('saving');
{
  const g = new Game(35);
  playOut(g, new Bot(), 8 * 60);
  const data = JSON.parse(JSON.stringify(g.toJSON()));
  const b = Game.fromJSON(data, 35);
  check(b.coins === g.coins && b.lifetime === g.lifetime && b.machine === g.machine && JSON.stringify(b.up) === JSON.stringify(g.up) && PRIZES.every((q) => (b.loot[q.id] || 0) === (g.loot[q.id] || 0)), 'coins, upgrades and the collection come back');
  check(JSON.stringify(b.stats) === JSON.stringify(g.stats) && JSON.stringify(b.crates) === JSON.stringify(g.crates) && b.count === g.count, 'so do the stats, the crate counts and the pity');
  const ids = (x) => [...x.pit.bodies.map((q) => q.id), ...x.queue.map((q) => q.id)].sort().join();
  check(ids(b) === ids(g), 'the same prizes are in the machine');
  check(b.claw.phase === 'ready' && b.claw.held === null && b.events.length === 0, 'the claw starts at rest');
  check(near(b.payMult(0), g.payMult(0) / (g.inFever() ? g.feverMult() : 1), 1e-9), 'the bonuses are worked out again');
  if (g.unlocked() > 1) { const other = g.machine === 0 ? 1 : 0; b.setMachine(other, true); g.setMachine(other, true); check(ids(b) === ids(g), 'the other machines kept their piles too'); }
  // broken and old saves
  for (const junk of [null, 5, 'x', [], {}, { coins: -5, up: { grip: 1e9, nope: 3 }, loot: { bear: -2, ghostly: 5, kitty: 2.7 }, machine: 99, piles: 'no', crates: { bought: 'x' }, stats: 7, fever: 1e9 }]) {
    let x = null;
    try { x = Game.fromJSON(junk, 1); } catch (e) { x = null; }
    check(x && x.coins >= 0 && x.machine === 0 && x.pit.bodies.length > 0 && x.up.grip <= UPGRADE_BY_ID.grip.max && !x.loot.ghostly && (x.loot.bear || 0) === 0 && !x.inFever(), `a broken save (${JSON.stringify(junk).slice(0, 24)}) loads as a sane game`);
  }
  const old = { v: 1, coins: 5000, spins: 900, up: { limit: 3, stage: 2 }, loot: { cherry: 4 }, crates: { box: { bought: 3 } }, betIx: 2 };
  let o = null;
  try { o = Game.fromJSON(old, 1); } catch (e) { o = null; }
  check(o && o.machine === 0 && o.unlocked() === 1 && o.distinctAll() === 0, 'a slot machine save does not break the claw game');
  // piles are cleaned
  const dirty = Game.fromJSON({ machine: 0, piles: [['bear', 'fish', 'nope', 'kitty']] }, 1);
  check(dirty.pit.bodies.map((q) => q.id).sort().join() === 'bear,kitty', 'a pile only keeps prizes that belong to its machine');
  // away pay
  const a = new Game(36);
  check(a.applyOffline(3600) === 0, 'no away pay before AUTO CLAW');
  a.up.auto = 1; a.ema = 10;
  check(a.applyOffline(30) === 0, 'nor for less than a minute');
  check(near(a.applyOffline(3600), 10 * 3600 * RULES.offlineRate, 1e-9), `an hour away pays ${RULES.offlineRate * 100}% of what the machine was making`);
  const c0 = a.coins;
  a.applyOffline(1e9);
  check(near(a.coins - c0, 10 * RULES.offlineCap * RULES.offlineRate, 1e-9), 'for at most 8 hours');
  a.up.offline = 2;
  check(near(a.applyOffline(3600), 10 * 3600 * (RULES.offlineRate + 2 * UPGRADE_BY_ID.offline.per), 1e-9), 'NIGHT SHIFT raises it');
}

// ---------------------------------------------------------------- the bot plays
section('the bot plays');
{
  const same = (seed) => { const g = new Game(seed); playOut(g, new Bot(), 6 * 60); return `${g.coins}|${g.stats.won}|${JSON.stringify(g.loot)}`; };
  check(same(5) === same(5), 'the same seed plays the same game');
  check(same(5) !== same(6), 'another seed plays another');
  check(act(new Game(1), null) === false && act(new Game(1), { type: 'aim', x: 0, z: 0 }) === true, 'bot actions run on the game');

  // the first minutes, by hand (no AUTO CLAW yet)
  const g = new Game(101);
  let firstUp = null; let auto = null; let m2 = null;
  playOut(g, new Bot(), 12 * 60, { onEvent: (e, x) => {
    if (e.type === 'upgrade' && firstUp === null) firstUp = x.time;
    if (e.type === 'upgrade' && e.id === 'auto' && auto === null) auto = x.time;
    if (e.type === 'unlock' && m2 === null) m2 = x.time;
  } });
  check(firstUp !== null && firstUp < 60, `the first upgrade comes in the first minute (${firstUp && firstUp.toFixed(0)} s)`);
  check(auto !== null && auto < 8 * 60, `AUTO CLAW within 8 minutes (${auto && (auto / 60).toFixed(1)} min)`);
  check(m2 !== null && m2 < 9 * 60, `the second machine within 9 minutes (${m2 && (m2 / 60).toFixed(1)} min)`);

  // whole games
  const ends = [];
  const SEEDS = [1, 2, 3, 4, 5, 6];
  for (const seed of SEEDS) {
    const x = new Game(seed);
    let low = Infinity; let gap = 0; let lastWin = 0;
    playOut(x, new Bot(), 100 * 60, { onEvent: (e, y) => { low = Math.min(low, y.coins); if (e.type === 'won') { gap = Math.max(gap, y.time - lastWin); lastWin = y.time; } } });
    ends.push(x.time / 60);
    const s = x.stats;
    check(x.ended, `seed ${seed}: the bot completes the collection (${(x.time / 60).toFixed(1)} min, ${s.won} prizes, ${s.crates} crates, ${s.fevers} fevers)`);
    check(low >= 0, `seed ${seed}: coins never go below zero`);
    check(gap < 90, `seed ${seed}: never more than 90 s without a win (longest ${gap.toFixed(0)} s)`);
    check(s.slips + s.misses < s.drops * 0.2, `seed ${seed}: the claw mostly brings something home (${s.slips} slips and ${s.misses} misses in ${s.drops} drops)`);
    check(x.unlocked() === MACHINES.length && MACHINES.every((m, i) => x.setOf(i) === REGULAR_PER_MACHINE), `seed ${seed}: all six machines open, all sets full`);
    check(s.rarity.M <= 4, `seed ${seed}: mythics stay rare (${s.rarity.M})`);
    check(s.lucky > 0 && s.lucky < s.won * 0.25, `seed ${seed}: some lucky drops, not most (${s.lucky} of ${s.won})`);
  }
  const avg = ends.reduce((a, b) => a + b, 0) / ends.length;
  console.log(`   endings: ${ends.map((e) => e.toFixed(1)).join(', ')} min; average ${avg.toFixed(1)}`);
  check(avg >= 28 && avg <= 52, `the bot completes the collection in ${avg.toFixed(1)} minutes on average (28 to 52)`);
  check(Math.min(...ends) >= 18 && Math.max(...ends) <= 80, `no game is very short or very long (${Math.min(...ends).toFixed(1)} to ${Math.max(...ends).toFixed(1)} min)`);

  // crates are the engine: a bot that never buys one cannot finish
  const no = new Game(1);
  playOut(no, new Bot({ crates: false }), 40 * 60);
  check(!no.ended && no.stats.rarity.E + no.stats.rarity.L + no.stats.rarity.M === 0, `without crates there are no epics or better (${no.distinct()}/66 after 40 minutes)`);

  // the coins per second shown is close to what the machine makes
  const p = new Game(3);
  playOut(p, new Bot(), 10 * 60);
  const bot = new Bot();
  const c0 = p.lifetime; const t0 = p.time;
  let shown = 0; let n = 0;
  playOut(p, { decide: (x) => { shown += x.profitPerSec(); n++; return bot.decide(x); } }, t0 + 180, { perSec: 3 });
  const real = (p.lifetime - c0) / (p.time - t0);
  check(shown / n > real * 0.3 && shown / n < real * 3, `coins per second: shown ${fmt(shown / n)}, measured ${fmt(real)}`);
}

console.log(failed ? `PLAYTEST FAIL: ${failed} of ${count} checks failed` : `PLAYTEST PASS (${count} checks)`);
process.exit(failed ? 1 : 0);
