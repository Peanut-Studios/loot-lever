// Playtest: checks the rules in Node and lets the bot play whole games.
// Run: node tests/playtest.mjs
import {
  SYMBOLS, WILD, FIRE, STAGES, RULES, BETS, UPGRADES, RARITIES, CRATES, LOOT, LOOT_BY_ID,
  REGULAR_PER_CRATE, TOTAL_REGULAR, SYMBOL_BY_ID, artList, fmt,
} from '../game/js/data.js';
import { Game, rawEV, STAGE_PAY, fireChance, lootLevel, copiesFor } from '../game/js/logic.js';
import { Bot, act, playOut } from '../game/js/bot.js';
import fs from 'node:fs';

let failed = 0;
let count = 0;
const check = (ok, what) => { count++; if (!ok) { failed++; console.log(`FAIL ${what}`); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const section = (name) => console.log(`-- ${name}`);
const rich = (seed = 1) => { const g = new Game(seed); g.coins = 1e30; return g; };
const drain = (g) => { const ev = g.events.slice(); g.events.length = 0; return ev; };
// Forces the next grids. Each is an array of columns.
const force = (g, ...grids) => { const real = g.rollGrid.bind(g); let i = 0; g.rollGrid = () => (i < grids.length ? grids[i++] : real()); };
const endSpin = (g) => { g.step(g.spin.dur + 0.001); return drain(g); };
// Opens crates in a test without the price ever mattering.
const open = (g, t, n) => { g.crates[CRATES[t].id].bought = 0; g.coins = 1e30; return g.openCrates(t, n); };

// ---------------------------------------------------------------- data
section('data');
{
  const ids = new Set();
  for (const l of LOOT) { check(!ids.has(l.id), `loot id ${l.id} is used once`); ids.add(l.id); }
  check(LOOT.length === CRATES.length * 14, 'every crate holds 14 loot');
  check(TOTAL_REGULAR === 78, 'there are 78 regular loot');
  for (const c of CRATES) {
    const n = (r) => c.loot.filter((l) => l.rarity === r).length;
    check(n('C') === 5 && n('U') === 4 && n('R') === 2 && n('E') === 1 && n('L') === 1 && n('M') === 1, `${c.id}: 5 common, 4 uncommon, 2 rare, 1 epic, 1 legendary, 1 mythic`);
    check(c.loot.filter((l) => l.rarity !== 'M').length === REGULAR_PER_CRATE, `${c.id}: 13 regular loot`);
  }
  for (const l of LOOT) {
    check(l.name && l.flavor && l.art, `${l.id} has a name, a line of text and art`);
    check(l.kind !== 'sym' || SYMBOLS.some((s) => s.id === l.sym), `${l.id} names a real symbol`);
  }
  check(near(RARITIES.reduce((a, r) => a + r.chance, 0), 1, 1e-9), 'rarity chances add up to 1');
  for (let i = 1; i < CRATES.length; i++) check(CRATES[i].base > CRATES[i - 1].base * 50, `${CRATES[i].id} costs far more than the crate before it`);
  for (let i = 1; i < STAGES.length; i++) {
    check(STAGES[i].cost > STAGES[i - 1].cost && STAGES[i].rtp > STAGES[i - 1].rtp, `machine ${STAGES[i].id} costs more and pays better`);
    check(STAGES[i].cols * STAGES[i].rows > STAGES[i - 1].cols * STAGES[i - 1].rows, `machine ${STAGES[i].id} is bigger`);
  }
  for (let i = 1; i < BETS.length; i++) check(BETS[i] > BETS[i - 1], `bet ${i} is bigger than the one before`);
  // Sprites: every art id has a file once tools/import_art.py ran.
  const art = artList();
  check(Object.keys(art).length > 100, 'the art list covers symbols, crates, loot, upgrades and icons');
  const missing = [...Object.keys(art), 'seven'].filter((id) => !fs.existsSync(`game/assets/sprites/${id}.png`));
  check(missing.length === 0, `every sprite file exists${missing.length ? ` (missing: ${missing.slice(0, 8).join(', ')})` : ''}`);
  check(fmt(999) === '999' && fmt(9999) === '9,999' && fmt(12345) === '12.3K' && fmt(1.5e9) === '1.50B' && fmt(999999) === '1.00M', 'numbers are written short');
}

// ---------------------------------------------------------------- pay table
section('pay table');
{
  for (let i = 0; i < STAGES.length; i++) {
    const st = STAGES[i];
    check(near(rawEV(i, WILD.w, st.fire), st.rtp, 1e-9), `${st.id}: the pay table returns its rtp (${st.rtp})`);
    const g = rich(11 + i);
    g.up.stage = i;
    g.recalc();
    check(near(g.ev(), st.rtp, 1e-9), `${st.id}: a new game's average return is the rtp`);
    let won = 0;
    let hits = 0;
    const n = 150000;
    for (let k = 0; k < n; k++) { const t = g.evaluate(g.rollGrid(), 1).reduce((a, w) => a + w.pay, 0); won += t; if (t > 0) hits++; }
    check(near(won / n, st.rtp, 0.06), `${st.id}: ${n} simulated spins return ${(won / n).toFixed(3)}, close to ${st.rtp}`);
    check(hits / n > 0.12 && hits / n < 0.8, `${st.id}: ${(100 * hits / n).toFixed(0)}% of spins win something`);
    for (const s of SYMBOLS) check(STAGE_PAY[i][s.id] > 0, `${st.id}: ${s.id} pays`);
    const p = SYMBOLS.map((s) => g.payOf(s.id, st.cols));
    check(p.every((v, k) => k === 0 || v > p[k - 1]), `${st.id}: rarer symbols pay more`);
    check(g.payOf('cherry', st.minRun - 1) === 0 && g.payOf('cherry', st.minRun) > 0, `${st.id}: the shortest paying run is ${st.minRun}`);
  }
  const g = rich(5);
  g.up.stage = 3;
  g.recalc();
  let wildFirst = 0;
  const seen = new Set();
  for (let k = 0; k < 4000; k++) { const grid = g.rollGrid(); for (const x of grid[0]) if (x === WILD.id) wildFirst++; for (const col of grid) for (const x of col) seen.add(x); }
  check(wildFirst === 0, 'WILD never lands on the first reel');
  check(seen.size === SYMBOLS.length + 2, 'every symbol, WILD and FIRE can land');
  check(g.rollGrid().length === 5 && g.rollGrid()[0].length === 3, 'the grid has the size of the machine');
}

// ---------------------------------------------------------------- evaluating a grid
section('wins');
{
  const g = rich(2);
  g.up.stage = 3; // 5x3, runs of 3+
  g.recalc();
  // Grids are written as columns (reels), top to bottom.
  const A = 'cherry'; const W = 'wild'; const F = 'fire';
  let wins = g.evaluate([[A, 'lemon', 'grapes'], [A, 'melon', 'bell'], [A, 'clover', 'gem'], ['crown', 'seven', 'bell'], ['gem', 'crown', 'seven']], 10);
  check(wins.length === 1 && wins[0].sym === A && wins[0].run === 3 && wins[0].ways === 1, 'three cherries from the left are one way');
  check(near(wins[0].pay, 10 * g.payOf(A, 3), 1e-9), 'a way pays bet * value');
  wins = g.evaluate([[A, A, 'lemon'], [A, A, 'melon'], ['bell', 'clover', A], ['crown', 'seven', 'bell'], ['gem', 'crown', 'seven']], 1);
  check(wins.length === 1 && wins[0].ways === 4 && wins[0].run === 3, 'ways multiply: 2 x 2 x 1 cherries = 4 ways');
  check(wins[0].cells.length === 5, 'a win lists every cell in it');
  wins = g.evaluate([[A, 'lemon', 'grapes'], [W, 'melon', 'bell'], [A, 'clover', 'gem'], [A, 'seven', 'bell'], ['gem', 'crown', 'seven']], 1);
  check(wins.length === 1 && wins[0].sym === A && wins[0].run === 4, 'WILD continues a run');
  wins = g.evaluate([[A, 'lemon', 'grapes'], [A, 'melon', 'bell'], ['clover', 'gem', 'crown'], [A, A, A], [A, A, A]], 1);
  check(wins.length === 0, 'two in a row do not pay on a big machine');
  wins = g.evaluate([['lemon', 'grapes', 'melon'], [A, 'bell', 'clover'], [A, 'gem', 'crown'], [A, 'seven', 'bell'], [A, 'gem', 'crown']], 1);
  check(wins.length === 0, 'a run must start on the first reel');
  wins = g.evaluate([[A, 'lemon', 'grapes'], [W, W, 'bell'], [A, 'lemon', 'gem'], ['crown', 'seven', 'bell'], ['gem', 'crown', 'seven']], 1);
  check(wins.length === 2 && wins.every((w) => w.ways === 2 && w.run === 3) && wins.some((w) => w.sym === A) && wins.some((w) => w.sym === 'lemon'), 'WILD helps two symbols at once');
  check(g.evaluate([[F, F, F], [F, F, F], [F, F, F], [F, F, F], [F, F, F]], 1).length === 0, 'FIRE itself pays nothing');
  const B = 'lemon';
  const g0 = rich(3); // 3x1 machine: pairs pay
  wins = g0.evaluate([[A], [A], [B]], 1);
  check(wins.length === 1 && wins[0].run === 2, 'on the first machine a pair pays');
  check(g0.evaluate([[A], [B], [A]], 1).length === 0, 'the pair must be on reels 1 and 2');
}

// ---------------------------------------------------------------- spinning
section('spinning');
{
  const g = new Game(4);
  check(g.coins === RULES.startCoins && g.bet() === 1 && g.cols === 3 && g.rows === 1, 'a new game: start coins, bet 1, a 3x1 machine');
  force(g, [['cherry'], ['lemon'], ['bell']]);
  check(g.pull() === true && g.coins === RULES.startCoins - 1, 'a pull takes the bet');
  check(g.pull() === false, 'no second pull while the reels turn');
  let ev = drain(g);
  check(ev.length === 1 && ev[0].type === 'spin_start' && ev[0].grid.length === 3 && ev[0].dur > 0, 'spin_start carries the grid and the duration');
  g.step(0.5);
  check(g.spin && drain(g).length === 0, 'the spin takes time');
  ev = endSpin(g);
  check(!g.spin && ev.some((e) => e.type === 'spin_end' && e.total === 0 && e.tier === 'none'), 'a dead spin ends with no win');
  check(g.coins === RULES.startCoins - 1, 'a dead spin pays nothing');
  force(g, [['cherry'], ['cherry'], ['cherry']]);
  g.pull();
  drain(g);
  const before = g.coins;
  ev = endSpin(g);
  const end = ev.find((e) => e.type === 'spin_end');
  check(end.total > 0 && near(g.coins, before + end.total, 1e-9) && end.wins[0].run === 3, 'three cherries pay when the reels stop');
  check(g.stats.wins === 1 && g.lifetime === end.total, 'wins are counted');
  // Out of coins: the house spots the smallest bet.
  g.coins = 0;
  force(g, [['bell'], ['lemon'], ['cherry']]);
  check(g.pull() === true && g.coins === 0 && g.spin.cost === 0, 'with no coins the pull is free');
  endSpin(g);
  // The bet falls to what the player can afford.
  const h = rich(6);
  for (let i = 0; i < 5; i++) h.buyUpgrade('limit');
  check(h.betIx === 5 && h.bet() === BETS[5], 'the bet follows the table limit up');
  h.coins = BETS[3] + 1;
  check(h.bet() === BETS[3], 'the bet falls to the biggest one the player can pay');
  h.setBet(1);
  check(h.bet() === BETS[1] && h.setBet(99) === 5, 'the player picks the bet, up to the limit');
  // Auto spin.
  const a = new Game(8);
  check(a.toggleAuto(true) === false, 'no auto spin before the upgrade');
  a.coins = 1000;
  a.buyUpgrade('auto');
  check(a.autoOn === true, 'buying AUTO SPIN turns it on');
  a.step(30);
  check(a.spins > 10, `auto spin pulls by itself (${a.spins} spins in 30 s)`);
  a.toggleAuto(false);
  const n = a.spins;
  a.step(10);
  check(a.spins <= n + 1, 'auto spin can be turned off');
  // Win tiers compare a win with the average win.
  const t = rich(9);
  force(t, [['seven'], ['seven'], ['seven']]);
  t.pull();
  const big = endSpin(t).find((e) => e.type === 'spin_end');
  check(big.tier === 'insane' || big.tier === 'mega', `three sevens are a huge win (${big.tier})`);
}

// ---------------------------------------------------------------- meltdown and jackpot
section('meltdown and jackpot');
{
  const g = rich(10);
  g.buyUpgrade('stage');
  drain(g);
  const fire3 = [['fire', 'cherry', 'bell'], ['fire', 'lemon', 'gem'], ['fire', 'bell', 'crown']];
  const dud = [['cherry', 'lemon', 'bell'], ['gem', 'crown', 'seven'], ['cherry', 'lemon', 'bell']];
  const hit = [['cherry', 'lemon', 'bell'], ['cherry', 'crown', 'seven'], ['cherry', 'lemon', 'bell']];
  force(g, fire3, hit, dud, fire3);
  g.pull();
  let ev = endSpin(g);
  const start = ev.find((e) => e.type === 'melt_start');
  check(start && start.spins === RULES.meltSpins && start.mult === RULES.meltMult, '3 FIRE start a MELTDOWN of free spins');
  check(g.wantsAuto(), 'meltdown spins run by themselves');
  const coins = g.coins;
  g.pull();
  check(g.coins === coins && g.spin.free, 'a meltdown spin is free');
  ev = endSpin(g);
  const e2 = ev.find((e) => e.type === 'spin_end');
  check(e2.meltMult === RULES.meltMult && near(e2.total, e2.wins[0].pay * RULES.meltMult, 1e-9), 'meltdown wins are multiplied');
  check(g.melt.left === RULES.meltSpins - 1, 'the meltdown counts down');
  g.pull();
  endSpin(g);
  g.pull();
  ev = endSpin(g);
  check(ev.some((e) => e.type === 'melt_more') && g.melt.left === RULES.meltSpins - 3 + RULES.meltRetrigger, '3 FIRE during a meltdown add spins');
  let guard = 0;
  let ended = null;
  g.rollGrid = () => dud;
  while (g.melt.left > 0 && guard++ < 100) { g.pull(); ended = endSpin(g).find((e) => e.type === 'melt_end') || ended; }
  check(ended && ended.total > 0 && g.melt.left === 0 && g.stats.meltdowns === 1, 'the meltdown ends and reports what it paid');
  check(!g.wantsAuto(), 'after the meltdown the lever waits for the player again');
  const more = fireChance(STAGES[1], 4, STAGES[1].fire * 1.4) / fireChance(STAGES[1], 4, STAGES[1].fire);
  check(more > 1.5, 'more FIRE weight means more meltdowns');
  for (const st of STAGES.slice(1)) { const p = fireChance(st, WILD.w, st.fire); check(p > 1 / 200 && p < 1 / 50, `${st.id}: a meltdown about every ${(1 / p).toFixed(0)} spins`); }

  const j = rich(12);
  const pot0 = j.pot;
  force(j, [['bell'], ['lemon'], ['cherry']]);
  j.pull();
  endSpin(j);
  check(j.pot > pot0, 'every spin feeds the JACKPOT pot');
  const pot1 = j.pot;
  force(j, [['seven'], ['seven'], ['bell']]);
  j.pull();
  const je = endSpin(j).find((e) => e.type === 'spin_end');
  check(je.jackpot > pot1 && j.stats.jackpots === 1 && je.total > je.jackpot, 'a win with sevens also pays the pot');
  check(j.pot < je.jackpot, 'the pot starts over');
}

// ---------------------------------------------------------------- upgrades
section('upgrades');
{
  const g = new Game(13);
  check(!g.canBuy('stage') && g.buyUpgrade('stage') === false, 'no upgrade without the coins');
  g.coins = 1e40;
  for (const u of UPGRADES) {
    const c0 = g.upgradeCost(u.id);
    check(c0 > 0 && Number.isFinite(c0), `${u.id} has a price`);
    check(g.buyUpgrade(u.id) === true && g.up[u.id] === 1, `${u.id} can be bought`);
    if (u.max > 1) check(g.upgradeCost(u.id) > c0, `${u.id} costs more each level`);
  }
  const ev = drain(g);
  check(ev.filter((e) => e.type === 'upgrade').length === UPGRADES.length && ev.some((e) => e.type === 'stage'), 'upgrades and the new machine are announced');
  check(g.cols === STAGES[1].cols && g.rows === STAGES[1].rows, 'BIGGER MACHINE changes the grid');
  const h = rich(14);
  const t0 = h.spinTime();
  const ev0 = h.ev();
  const m0 = h.meltChance();
  h.buyUpgrade('speed');
  h.buyUpgrade('juice');
  h.buyUpgrade('wild');
  check(h.spinTime() < t0, 'GREASED REELS make spins faster');
  check(h.ev() > ev0 * 1.1, 'JUICIER FRUIT and WILDER WILDS raise the return');
  h.buyUpgrade('stage');
  const m1 = h.meltChance();
  h.buyUpgrade('fire');
  check(h.meltChance() > m1 && m1 > m0, 'HOT SAUCE means more meltdowns');
  const s0 = h.meltSpins(); const x0 = h.meltMult(); const p0 = h.potFeed();
  h.buyUpgrade('fuse'); h.buyUpgrade('heat'); h.buyUpgrade('pot');
  check(h.meltSpins() > s0 && h.meltMult() > x0 && h.potFeed() > p0, 'meltdown and pot upgrades work');
  for (const u of UPGRADES) while (h.up[u.id] < u.max) h.buyUpgrade(u.id);
  check(UPGRADES.every((u) => h.upgradeCost(u.id) === Infinity && !h.canBuy(u.id)), 'a maxed upgrade cannot be bought');
  check(h.spinTime() >= RULES.minSpinTime, 'spins never get faster than the floor');
}

// ---------------------------------------------------------------- crates
section('crates');
{
  const g = new Game(15);
  check(g.crateUnlocked(0) && !g.crateUnlocked(1), 'only the first crate is open at the start');
  check(g.openCrates(1, 1) === null, 'a locked crate cannot be opened');
  check(g.openCrates(0, 10) === null, 'opening 10 at once needs the CROWBAR');
  g.coins = CRATES[0].base;
  const p0 = g.cratePrice(0);
  const drops = g.openCrates(0, 1);
  check(drops && drops.length === 1 && g.coins === 0, 'a crate costs its price and drops one loot');
  check(g.cratePrice(0) > p0, 'the next crate costs more');
  { const z = rich(1); z.crates.box.bought = 200; const a = z.cratePrice(0, 1); z.crates.box.bought = 201; const r = z.cratePrice(0, 1) / a; check(r > 1 && r < 1.02, 'after the first ' + RULES.steepCrates + ' crates the price climbs slowly'); z.crates.box.bought = 58; check(near(z.cratePrice(0, 5), [58, 59, 60, 61, 62].reduce((sum, n) => { z.crates.box.bought = n; return sum + z.cratePrice(0, 1); }, 0), 0.02), 'a bulk price is the sum of single prices'); }
  check(g.owned(drops[0].id) && drops[0].isNew && LOOT_BY_ID[drops[0].id].crate === 'box', 'the loot comes from that crate and is kept');
  const ev = drain(g);
  check(ev.length >= 1 && ev[0].type === 'crate' && ev[0].drops === drops, 'the crate is announced with its drops');
  check(g.openCrates(0, 1) === null, 'no crate without the coins');

  // Chances shown are the chance of one crate.
  const h = rich(16);
  h.up.bulk = 2;
  const ch = h.chances();
  check(near(Object.values(ch).reduce((a, b) => a + b, 0), 1, 1e-9), 'the chances of one crate add up to 1');
  const seen = Object.fromEntries(RARITIES.map((r) => [r.id, 0]));
  let pityL = 0;
  let total = 0;
  const kept = {};
  for (let i = 0; i < 400; i++) {
    for (const d of open(h, 0, 100)) { total++; if (d.pity) pityL++; else seen[d.rarity]++; }
    for (const [id, n] of Object.entries(h.loot)) kept[id] = (kept[id] || 0) + n;
    h.loot = {}; // luck loot would shift the chances while counting
    h.recalc();
  }
  h.loot = kept;
  h.recalc();
  for (const r of ['C', 'U', 'R', 'E']) check(near(seen[r] / total, ch[r], 0.08), `${r}: ${(100 * seen[r] / total).toFixed(2)}% of crates, shown ${(100 * ch[r]).toFixed(2)}%`);
  check(seen.L / total > ch.L * 0.6 && seen.L / total < ch.L * 1.2, `legendary by chance: ${(100 * seen.L / total).toFixed(2)}%, shown ${(100 * ch.L).toFixed(2)}%`);
  check(pityL > 0, 'the legendary pity fires sometimes');
  check(h.distinct(0) === REGULAR_PER_CRATE && h.setOf(0) === 'full', 'many crates complete the set');
  check(h.stats.rarity.M >= 1 && h.owned('toilet'), 'the mythic shows up within thousands of crates');
  check(h.stats.luckiest && h.stats.luckiest.chance <= ch.L, 'the luckiest drop is remembered');
  check(h.level('paperclip') === RULES.maxLootLevel, 'copies level loot up, to the cap');
  check(lootLevel(1) === 1 && lootLevel(2) === 2 && lootLevel(3) === 2 && lootLevel(4) === 3 && copiesFor(4) === 8, 'levels double: 1, 2, 4, 8 copies');

  // Pity: a legendary within 60 crates of one kind, however bad the luck.
  const p = rich(17);
  p.rng.next = () => 0.999;
  let gotL = -1;
  for (let i = 1; i <= RULES.legendPity && gotL < 0; i++) if (open(p, 0, 1)[0].rarity === 'L') gotL = i;
  check(gotL === RULES.legendPity, `the worst luck still finds the legendary on crate ${RULES.legendPity}`);
  p.crates.box.dryM = RULES.mythicPity - 1;
  check(open(p, 0, 1)[0].rarity === 'M', 'the mythic pity works too');

  // Sets and the next crate.
  const s = rich(18);
  const evs = [];
  while (s.distinct(0) < REGULAR_PER_CRATE) { open(s, 0, 1); evs.push(...drain(s)); }
  const sets = evs.filter((e) => e.type === 'set').map((e) => e.kind);
  check(sets[0] === 'set' && sets[1] === 'full' && sets.length === 2, 'SET at 7 loot, FULL SET at 13');
  check(evs.filter((e) => e.type === 'crate_unlock').length === 1 && s.crateUnlocked(1) && !s.crateUnlocked(2), '7 different loot unlock the next crate');
  check(s.b.sets === RULES.setFullMult, 'a FULL SET multiplies payouts');
  // LUCKY GLOVES.
  const l = rich(19);
  const c0 = l.chances();
  for (let i = 0; i < 10; i++) l.buyUpgrade('luck');
  const c1 = l.chances();
  check(c1.L > c0.L * 1.5 && c1.M > c0.M * 1.5 && c1.C < c0.C && near(Object.values(c1).reduce((a, b) => a + b, 0), 1, 1e-9), 'LUCKY GLOVES raise the rare chances');
  // The ending.
  const e = rich(20);
  e.up.bulk = 2;
  let ending = 0;
  for (let t = 0; t < CRATES.length; t++) { let guard = 0; while (e.distinct(t) < REGULAR_PER_CRATE && guard++ < 50) { check(e.crateUnlocked(t), `crate ${t} is open when its turn comes`); open(e, t, 100); ending += drain(e).filter((x) => x.type === 'ending').length; } }
  check(e.ended && ending === 1 && e.distinctAll() === TOTAL_REGULAR, 'all 78 regular loot end the game, once');
  open(e, 0, 100);
  check(drain(e).every((x) => x.type !== 'ending'), 'the ending is not announced twice');
}

// ---------------------------------------------------------------- loot effects
section('loot effects');
{
  const give = (id, n = 1) => { const g = rich(21); g.loot[id] = n; g.recalc(); return g; };
  const base = rich(21);
  check(near(give('soap').payMult(), 1.05, 1e-9), 'pay loot raises every payout');
  check(near(give('soap', 4).payMult(), 1.15, 1e-9), 'a level 3 loot counts three times');
  check(give('paperclip').payOf('cherry', 3) > base.payOf('cherry', 3) * 1.2 && give('paperclip').payOf('lemon', 3) === base.payOf('lemon', 3), 'symbol loot raises one symbol');
  check(give('battery').spinTime() < base.spinTime(), 'speed loot makes spins faster');
  check(give('key').cratePrice(2) < base.cratePrice(2) * 0.99, 'discount loot makes crates cheaper');
  check(give('magnet').ev() > base.ev(), 'wild loot raises the return');
  check(give('flashlight').chances().L > base.chances().L, 'luck loot raises rare chances');
  check(give('plunger').potFeed() > base.potFeed(), 'pot loot fills the pot faster');
  check(give('sparkler').meltSpins() === base.meltSpins() + 1 && give('comet').meltMult() === base.meltMult() + 1, 'fuse and heat loot change the meltdown');
  check(give('mirrorball').meltMult() === base.meltMult() * 2, 'the Mirror Ball doubles the meltdown multiplier');
  check(give('toilet').payMult() === 2 && give('milkyway').payMult() === 3, 'mythics double and the Milky Way triples every payout');
  const two = give('toilet'); two.loot.unicorn = 1; two.recalc();
  check(two.payMult() === 4, 'two mythics multiply together');
  const st = base.up.stage;
  const jk = give('joker'); jk.up.stage = 3; jk.recalc();
  const nj = rich(21); nj.up.stage = 3; nj.recalc();
  check(jk.ev() > nj.ev() * 1.3, 'the Ace Up The Sleeve makes WILD count double');
  const G = [['cherry', 'bell', 'gem'], ['wild', 'lemon', 'crown'], ['cherry', 'seven', 'lemon'], ['bell', 'gem', 'crown'], ['bell', 'gem', 'crown']];
  check(jk.evaluate(G, 1)[0].ways === 2 && nj.evaluate(G, 1)[0].ways === 1, 'a doubled WILD doubles the ways');
  check(st === 0, 'a new game starts on the first machine');
  // Stone Face: a dead spin gives the bet back.
  const mo = give('moai'); mo.coins = 100;
  force(mo, [['bell'], ['lemon'], ['cherry']]);
  mo.pull();
  const me = endSpin(mo).find((x) => x.type === 'spin_end');
  check(mo.coins === 100 && me.refund === 1, 'the Stone Face refunds a dead spin');
  // Loaded Die: every 7th spin pays triple.
  const di = give('die');
  di.rollGrid = () => [['cherry'], ['cherry'], ['cherry']];
  const pays = [];
  for (let i = 0; i < 7; i++) { di.pull(); pays.push(endSpin(di).find((x) => x.type === 'spin_end')); }
  check(pays[6].lucky === 3 && near(pays[6].total, pays[0].total * 3, 1e-9) && pays[5].lucky === 0, 'the Loaded Die triples every 7th spin');
  // Twins.
  const tw = give('pinata', 64); tw.up.bulk = 2;
  const tdrops = []; for (let i = 0; i < 20; i++) tdrops.push(...open(tw, 0, 100));
  const share = tdrops.filter((d) => d.twin).length / tdrops.length;
  check(near(share, tw.b.twin / 100, 0.25), `twin loot gives a bonus copy ${(100 * share).toFixed(0)}% of the time`);
  // Every loot does something.
  for (const l of LOOT) {
    const g = give(l.id);
    const b = g.b; const z = base.b;
    const changed = b.pay !== z.pay || Object.keys(b.sym).length > 0 || b.wild !== z.wild || b.fire !== z.fire || b.speed !== z.speed || b.pot !== z.pot || b.luck !== z.luck
      || b.discount !== z.discount || b.twin !== z.twin || b.offline !== z.offline || b.fuse !== z.fuse || b.heat !== z.heat || b.meltx !== z.meltx || b.seventh !== z.seventh
      || b.refund !== z.refund || b.wildFactor !== z.wildFactor || b.mega !== z.mega;
    check(changed, `${l.id} changes something`);
  }
}

// ---------------------------------------------------------------- saving and time away
section('saving');
{
  const g = new Game(22);
  const bot = new Bot();
  playOut(g, bot, 600);
  const copy = Game.fromJSON(JSON.parse(JSON.stringify(g.toJSON())), 5);
  const sorted = (o) => (o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).sort()) : o);
  const same = (k) => JSON.stringify(sorted(copy[k])) === JSON.stringify(sorted(g[k]));
  check(['lifetime', 'spins', 'up', 'betIx', 'autoOn', 'loot', 'crates', 'pot', 'stats', 'ended'].every(same), 'a save brings back coins, upgrades, loot and stats');
  check(near(copy.payMult(), g.payMult(), 1e-9) && near(copy.ev(), g.ev(), 1e-9), 'a loaded game pays the same');
  const m = new Game(23);
  m.pull();
  check(m.toJSON().coins === RULES.startCoins, 'a save made in the middle of a spin keeps the bet');
  const broken = Game.fromJSON({ coins: 'lots', up: { limit: 999, stage: -3, juice: 2.7 }, loot: { soap: 3, nonsense: 9, key: -1 }, stats: null, melt: { left: 5 } }, 1);
  check(broken.coins === RULES.startCoins && broken.up.limit === BETS.length - 1 && broken.up.stage === 0 && broken.up.juice === 2, 'a broken save is repaired');
  check(broken.loot.soap === 3 && !('nonsense' in broken.loot) && !('key' in broken.loot) && broken.melt.left === 0 && broken.stats.wins === 0, 'unknown loot and bad numbers are dropped');
  check(Game.fromJSON(null, 1).coins === RULES.startCoins && Game.fromJSON({}, 1).spins === 0, 'an empty save is a new game');
  // An old save without a field added later still loads.
  const old = g.toJSON(); delete old.pot; delete old.deadEma; delete old.stats.tiers;
  const o = Game.fromJSON(old, 1);
  check(o.pot === RULES.potSeed && o.stats.tiers.big === 0 && o.coins === old.coins, 'a save that lacks newer fields loads with defaults');
  // Away.
  check(new Game(1).applyOffline(3600) === null, 'no offline pay before AUTO SPIN');
  const before = copy.coins;
  const off = copy.applyOffline(3600);
  check(off && off.coins > 0 && near(copy.coins, before + off.coins, 1e-9), 'an hour away pays coins');
  const off2 = Game.fromJSON(g.toJSON(), 1).applyOffline(1e9);
  check(off2.seconds === RULES.offlineCap, 'offline pay is capped');
  check(copy.applyOffline(30) === null, 'a short break pays nothing');
}

// ---------------------------------------------------------------- bot games
section('bot games');
{
  const mm = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const ends = [];
  let lastGame = null;
  for (let seed = 1; seed <= 6; seed++) {
    const g = new Game(seed * 7919);
    let bad = 0;
    let spinEnds = 0;
    const kinds = new Set();
    const log = playOut(g, new Bot(), 2 * 3600, {
      onEvent: (e) => {
        kinds.add(e.type);
        if (!(g.coins >= 0) || !Number.isFinite(g.coins)) bad++;
        if (e.type === 'spin_end') { spinEnds++; if (!(e.total >= 0) || !Number.isFinite(e.total)) bad++; }
      },
    });
    check(g.ended, `seed ${seed}: the bot completes the collection`);
    check(bad === 0, `seed ${seed}: coins and wins stay sane`);
    check(spinEnds >= g.spins - 1, `seed ${seed}: every spin ends`);
    check(g.time >= 20 * 60 && g.time <= 80 * 60, `seed ${seed}: the game takes ${mm(g.time)} (20 to 80 minutes)`);
    const auto = log.find((e) => e.type === 'upgrade' && e.id === 'auto');
    check(auto && auto.t < 6 * 60, `seed ${seed}: AUTO SPIN within 6 minutes (${auto ? mm(auto.t) : 'never'})`);
    const first = log.find((e) => e.type === 'crate_unlock');
    check(first && first.t < 10 * 60, `seed ${seed}: the second crate opens within 10 minutes (${first ? mm(first.t) : 'never'})`);
    check(g.up.stage === STAGES.length - 1, `seed ${seed}: the bot builds the biggest machine`);
    check(['spin_start', 'spin_end', 'melt_start', 'melt_end', 'upgrade', 'stage', 'crate', 'set', 'crate_unlock', 'ending'].every((k) => kinds.has(k)), `seed ${seed}: every kind of event happens`);
    check(g.stats.meltdowns > 3 && g.stats.jackpots > 0 && g.stats.tiers.big > 10, `seed ${seed}: meltdowns, jackpots and big wins happen`);
    ends.push(g.time);
    lastGame = g;
  }
  const avg = ends.reduce((a, b) => a + b, 0) / ends.length;
  console.log(`   bot endings: ${ends.map(mm).join(' ')} (average ${mm(avg)})`);
  check(avg >= 30 * 60 && avg <= 60 * 60, `the average bot game takes ${mm(avg)} (30 to 60 minutes)`);

  // The estimate shown in the top bar is close to what the machine really earns.
  {
    const g = Game.fromJSON(lastGame.toJSON(), 99);
    g.toggleAuto(true);
    const est = g.profitPerSec();
    const c0 = g.coins;
    g.step(1200);
    const real = (g.coins - c0) / 1200;
    check(real > est * 0.4 && real < est * 2.5, `coins per second: shown ${fmt(est)}, measured ${fmt(real)}`);
  }

  // Loot is the engine: a bot that never opens a crate is far behind.
  const a = new Game(4242);
  const b = new Game(4242);
  playOut(a, new Bot(), 25 * 60);
  playOut(b, new Bot({ crates: false }), 25 * 60);
  check(a.lifetime > b.lifetime * 20, `after 25 minutes the crate bot has won ${fmt(a.lifetime)}, the no-crate bot ${fmt(b.lifetime)}`);
  check(!b.ended && b.distinctAll() === 0, 'without crates there is no collection');

  // A bot that only pulls the lever by hand never goes broke.
  const c = new Game(77);
  let low = Infinity;
  for (let i = 0; i < 600; i++) { c.pull(); c.step(c.spinTime() + 0.01); low = Math.min(low, c.coins); c.events.length = 0; }
  check(low >= 0 && c.coins > RULES.startCoins, `600 pulls by hand: ${fmt(c.coins)} coins, never below 0`);
  check(act(c, { type: 'spin' }) === true && act(c, null) === false, 'bot actions run on the game');
  check(SYMBOL_BY_ID.wild === WILD && SYMBOL_BY_ID.fire === FIRE, 'WILD and FIRE are listed with the symbols');
}

console.log(failed ? `PLAYTEST FAIL: ${failed} of ${count} checks failed` : `PLAYTEST PASS (${count} checks)`);
process.exit(failed ? 1 : 0);
