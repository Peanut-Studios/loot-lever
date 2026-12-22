// Loot Lever rules. Pure: no DOM, runs in Node (tests/playtest.mjs) and in the page.
// docs/ARCHITECTURE.md describes the state, the actions and the events.
import {
  SYMBOLS, WILD, FIRE, LEN_PAY, STAGES, RULES, BETS, LIMIT_COST, UPGRADES, UPGRADE_BY_ID,
  RARITIES, LUCK_WEIGHT, CRATES, LOOT, LOOT_BY_ID, REGULAR_PER_CRATE, TOTAL_REGULAR,
} from './data.js';
import { makeRng } from './rng.js';

const SYM_W = SYMBOLS.reduce((a, s) => a + s.w, 0);
const SHARE_SUM = SYMBOLS.reduce((a, s) => a + s.share, 0);

// ---------------------------------------------------------------- pay-table math
// Every cell is drawn on its own from the weights; WILD never lands on reel 1.
// A symbol pays for a run of k reels from the left: value * LEN_PAY[k] * ways, where
// ways = the product of its count on each reel (a WILD counts as `wildFactor` symbols).
// symRuns() is the average of LEN_PAY[k] * ways for one symbol on one spin.
export function symRuns(stage, sym, wildW, fireW, wildFactor = 1) {
  const { cols, rows, minRun } = stage;
  const W = SYM_W + wildW + fireW;
  const p = sym.w / W;
  const q = wildW / W;
  const first = rows * (sym.w / (SYM_W + fireW)); // expected count on reel 1
  const more = rows * (p + wildFactor * q); // expected count on a later reel
  const none = (1 - p - q) ** rows; // chance a later reel has neither
  let sum = 0;
  for (let k = minRun; k <= cols; k++) sum += LEN_PAY[k] * first * more ** (k - 1) * (k < cols ? none : 1);
  return sum;
}
// The value of each symbol on each machine, set so that before any bonus the machine
// returns its `rtp` and every symbol brings in its `share` of it.
export const STAGE_PAY = STAGES.map((st) => Object.fromEntries(
  SYMBOLS.map((s) => [s.id, (st.rtp * s.share) / SHARE_SUM / symRuns(st, s, WILD.w, st.fire)]),
));
// Average return of a 1 coin bet on machine `ix` (no bonus multiplier).
export function rawEV(ix, wildW, fireW, wildFactor = 1, symMult = null) {
  let ev = 0;
  for (const s of SYMBOLS) ev += STAGE_PAY[ix][s.id] * (symMult ? symMult[s.id] || 1 : 1) * symRuns(STAGES[ix], s, wildW, fireW, wildFactor);
  return ev;
}

// Chance of `need` or more FIRE on a cols x rows grid.
export function fireChance(stage, wildW, fireW, need = RULES.fireNeed) {
  const f1 = fireW / (SYM_W + fireW);
  const f = fireW / (SYM_W + wildW + fireW);
  const binom = (n, p) => {
    const out = [];
    let c = 1;
    for (let k = 0; k <= n; k++) { out.push(c * p ** k * (1 - p) ** (n - k)); c = (c * (n - k)) / (k + 1); }
    return out;
  };
  const a = binom(stage.rows, f1);
  const b = binom(stage.rows * (stage.cols - 1), f);
  let below = 0;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) if (i + j < need) below += a[i] * b[j];
  return 1 - below;
}

export const lootLevel = (copies) => (copies > 0 ? Math.min(RULES.maxLootLevel, 1 + Math.floor(Math.log2(copies))) : 0);
// Copies needed to reach `level`.
export const copiesFor = (level) => 2 ** (level - 1);

const blankStats = () => ({
  wins: 0, biggestWin: 0, biggestX: 0, jackpots: 0, biggestJackpot: 0, meltdowns: 0, bestMeltdown: 0,
  crates: Object.fromEntries(CRATES.map((c) => [c.id, 0])),
  rarity: Object.fromEntries(RARITIES.map((r) => [r.id, 0])),
  spentCrates: 0, spentUpgrades: 0, wagered: 0, luckiest: null, tiers: { big: 0, mega: 0, insane: 0 },
});

export class Game {
  constructor(seed) {
    this.rng = makeRng(seed);
    this.coins = RULES.startCoins;
    this.lifetime = 0; // all coins ever won
    this.spins = 0;
    this.time = 0; // seconds played
    this.up = Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));
    this.betIx = 0;
    this.autoOn = false;
    this.loot = {}; // loot id -> copies
    this.crates = Object.fromEntries(CRATES.map((c) => [c.id, { bought: 0, dryL: 0, dryM: 0 }]));
    this.melt = { left: 0, mult: 1, bet: 0, total: 0 };
    this.pot = RULES.potSeed;
    this.spin = null; // the spin in the air: { grid, bet, cost, free, t, dur, result }
    this.gap = 0;
    this.ended = false;
    this.deadEma = 0.5; // recent share of spins that won nothing
    this.stats = blankStats();
    this.events = [];
    this.recalc();
  }

  // ------------------------------------------------------------ bonuses
  level(id) { return lootLevel(this.loot[id] || 0); }
  owned(id) { return (this.loot[id] || 0) > 0; }
  // Different regular (not MYTHIC) loot owned from crate `t`.
  distinct(t) { return CRATES[t].loot.reduce((n, l) => n + (l.rarity !== 'M' && this.owned(l.id) ? 1 : 0), 0); }
  distinctAll() { return CRATES.reduce((n, _, t) => n + this.distinct(t), 0); }
  // 'full' | 'set' | null
  setOf(t) {
    const n = this.distinct(t);
    return n >= REGULAR_PER_CRATE ? 'full' : n >= RULES.setSmall ? 'set' : null;
  }

  // Adds up every loot effect. Call after loot or upgrades change.
  recalc() {
    const b = {
      pay: 0, sym: {}, wild: 0, fire: 0, speed: 0, pot: 0, luck: 0, discount: 1, twin: 0, offline: 0,
      fuse: 0, heat: 0, meltx: 1, seventh: 0, refund: false, wildFactor: 1, mega: 1, sets: 1,
    };
    for (const l of LOOT) {
      const lv = this.level(l.id);
      if (!lv) continue;
      switch (l.kind) {
        case 'sym': b.sym[l.sym] = (b.sym[l.sym] || 0) + l.v * lv; break;
        case 'discount': b.discount *= (1 - l.v / 100) ** lv; break;
        case 'meltx': b.meltx *= l.v + lv - 1; break;
        case 'seventh': b.seventh = l.v + lv - 1; break;
        case 'refund': b.refund = true; break;
        case 'wild2': b.wildFactor = 2; break;
        case 'mega': b.mega *= l.v + lv - 1; break;
        default: b[l.kind] += l.v * lv;
      }
    }
    b.discount = Math.max(0.25, b.discount);
    b.twin = Math.min(60, b.twin);
    for (let t = 0; t < CRATES.length; t++) {
      const s = this.setOf(t);
      if (s === 'full') b.sets *= RULES.setFullMult;
      else if (s === 'set') b.sets *= RULES.setSmallMult;
    }
    this.b = b;
    this.symMult = Object.fromEntries(SYMBOLS.map((s) => [s.id, 1 + (b.sym[s.id] || 0) / 100]));
    this.wildW = (WILD.w + this.up.wild * UPGRADE_BY_ID.wild.per) * (1 + b.wild / 100);
    this.fireW = this.stage.fire * (1 + this.up.fire * UPGRADE_BY_ID.fire.per) * (1 + b.fire / 100);
    this._ev = null;
  }

  get stage() { return STAGES[this.up.stage]; }
  get cols() { return this.stage.cols; }
  get rows() { return this.stage.rows; }
  // Everything that multiplies every payout.
  payMult() {
    return UPGRADE_BY_ID.juice.per ** this.up.juice * (1 + this.b.pay / 100) * this.b.sets * this.b.mega;
  }
  // What one way of `sym` in a run of `k` pays for a 1 coin bet.
  payOf(sym, k) {
    if (k < this.stage.minRun || k > this.cols) return 0;
    return STAGE_PAY[this.up.stage][sym] * LEN_PAY[k] * this.symMult[sym] * this.payMult();
  }
  // Average return of a normal spin for a 1 coin bet (no MELTDOWN, JACKPOT or loot rules).
  ev() {
    if (this._ev === null || this._evKey !== `${this.up.stage}|${this.up.juice}`) {
      this._ev = rawEV(this.up.stage, this.wildW, this.fireW, this.b.wildFactor, this.symMult);
      this._evKey = `${this.up.stage}|${this.up.juice}`;
    }
    return this._ev * this.payMult();
  }
  spinTime() {
    const t = RULES.spinTime * (1 - UPGRADE_BY_ID.speed.per) ** this.up.speed / (1 + this.b.speed / 100);
    return Math.max(RULES.minSpinTime, t);
  }
  meltSpins() { return RULES.meltSpins + this.up.fuse * UPGRADE_BY_ID.fuse.per + this.b.fuse; }
  meltMult() { return (RULES.meltMult + this.up.heat * UPGRADE_BY_ID.heat.per + this.b.heat) * this.b.meltx; }
  meltChance() { return fireChance(this.stage, this.wildW, this.fireW); }
  potFeed() { return RULES.potFeed * (1 + this.up.pot * UPGRADE_BY_ID.pot.per + this.b.pot / 100); }

  // The bet the next spin uses: the chosen one, or the biggest the player can afford.
  bet() {
    if (this.melt.left > 0) return this.melt.bet;
    let ix = Math.min(this.betIx, this.up.limit);
    while (ix > 0 && BETS[ix] > this.coins) ix--;
    return BETS[ix];
  }
  setBet(ix) {
    this.betIx = Math.max(0, Math.min(this.up.limit, ix));
    return this.betIx;
  }

  // Average coins per second with the lever always moving (used for the top bar and offline pay).
  profitPerSec() {
    const bet = this.melt.left > 0 ? BETS[Math.min(this.betIx, this.up.limit)] : this.bet();
    const pm = this.meltChance();
    const melts = Math.min(60, this.meltSpins() / Math.max(0.2, 1 - RULES.meltRetrigger * pm)) * pm; // free spins per paid spin
    const seventh = this.b.seventh ? (6 + this.b.seventh) / 7 : 1;
    const win = this.ev() * seventh * (1 + melts * this.meltMult()) + this.potFeed() * this.payMult() * (1 + melts);
    const cost = this.b.refund ? 1 - this.deadEma : 1;
    return (bet * (win - cost)) / ((1 + melts) * (this.spinTime() + RULES.autoGap));
  }

  // ------------------------------------------------------------ spinning
  canSpin() { return !this.spin; }

  rollGrid() {
    const grid = [];
    const { cols, rows } = this;
    for (let c = 0; c < cols; c++) {
      const col = [];
      const wildW = c === 0 ? 0 : this.wildW;
      const total = SYM_W + wildW + this.fireW;
      for (let r = 0; r < rows; r++) {
        let x = this.rng.next() * total;
        let id = null;
        if (x < this.fireW) id = FIRE.id;
        else {
          x -= this.fireW;
          if (x < wildW) id = WILD.id;
          else {
            x -= wildW;
            for (const s of SYMBOLS) { if (x < s.w) { id = s.id; break; } x -= s.w; }
            if (!id) id = SYMBOLS[0].id;
          }
        }
        col.push(id);
      }
      grid.push(col);
    }
    return grid;
  }

  // The wins on a grid for `bet` (no MELTDOWN multiplier): [{ sym, run, ways, pay, cells:[[col,row]] }]
  evaluate(grid, bet) {
    const wins = [];
    const wf = this.b.wildFactor;
    for (const s of SYMBOLS) {
      let ways = grid[0].filter((x) => x === s.id).length;
      if (!ways) continue;
      let run = 1;
      for (let c = 1; c < grid.length; c++) {
        let n = 0;
        for (const x of grid[c]) n += x === s.id ? 1 : x === WILD.id ? wf : 0;
        if (!n) break;
        ways *= n;
        run++;
      }
      if (run < this.stage.minRun) continue;
      const cells = [];
      for (let c = 0; c < run; c++) grid[c].forEach((x, r) => { if (x === s.id || x === WILD.id) cells.push([c, r]); });
      wins.push({ sym: s.id, run, ways, pay: bet * this.payOf(s.id, run) * ways, cells });
    }
    return wins;
  }

  // Starts a spin. Returns false while one is in the air.
  pull() {
    if (this.spin) return false;
    const free = this.melt.left > 0;
    const bet = this.bet();
    const cost = free || this.coins < bet ? 0 : bet; // out of coins: the house spots the smallest bet
    this.coins -= cost;
    this.stats.wagered += cost;
    this.spins++;
    if (free) this.melt.left--;
    const grid = this.rollGrid();
    const wins = this.evaluate(grid, bet);
    let total = wins.reduce((a, w) => a + w.pay, 0);
    const base = total;
    const meltMult = free ? this.melt.mult : 1;
    total *= meltMult;
    let lucky = 0;
    if (this.b.seventh && this.spins % 7 === 0 && total > 0) { lucky = this.b.seventh; total *= lucky; }
    let fires = 0;
    for (const col of grid) for (const x of col) if (x === FIRE.id) fires++;
    const avg = bet * this.ev();
    const ratio = avg > 0 ? base / avg : 0;
    let tier = total > 0 ? 'win' : 'none';
    for (const t of RULES.winTiers) if (ratio >= t.at) { tier = t.id; break; }
    const result = { wins, total, fires, tier, lucky, meltMult, jackpot: 0, hitSeven: wins.some((w) => w.sym === 'seven') };
    this.spin = { grid, bet, cost, free, t: 0, dur: this.spinTime(), result };
    this.events.push({ type: 'spin_start', grid, bet, cost, free, dur: this.spin.dur, meltLeft: this.melt.left });
    return true;
  }

  finishSpin() {
    const { grid, bet, cost, free, result } = this.spin;
    this.spin = null;
    this.gap = RULES.autoGap;
    this.pot += bet * this.potFeed() * this.payMult();
    if (result.hitSeven) {
      result.jackpot = this.pot;
      result.total += this.pot;
      this.stats.jackpots++;
      this.stats.biggestJackpot = Math.max(this.stats.biggestJackpot, this.pot);
      this.pot = RULES.potSeed * bet * this.payMult();
    }
    const dead = result.total <= 0;
    this.deadEma += ((dead ? 1 : 0) - this.deadEma) * 0.02;
    let refund = 0;
    if (dead && this.b.refund && cost > 0) { refund = cost; this.coins += cost; }
    if (!dead) {
      this.coins += result.total;
      this.lifetime += result.total;
      this.stats.wins++;
      if (result.total > this.stats.biggestWin) this.stats.biggestWin = result.total;
      const x = result.total / bet;
      if (x > this.stats.biggestX) this.stats.biggestX = x;
      if (this.stats.tiers[result.tier] !== undefined) this.stats.tiers[result.tier]++;
    }
    if (free) this.melt.total += result.total;
    this.events.push({
      type: 'spin_end', grid, bet, cost, free, refund, wins: result.wins, total: result.total, tier: result.tier,
      fires: result.fires, jackpot: result.jackpot, lucky: result.lucky, meltMult: result.meltMult,
    });
    if (result.fires >= RULES.fireNeed) {
      const extra = RULES.meltExtraPerFire * (result.fires - RULES.fireNeed);
      if (free || this.melt.left > 0) {
        const add = RULES.meltRetrigger + extra;
        this.melt.left += add;
        this.events.push({ type: 'melt_more', add, left: this.melt.left });
      } else {
        this.melt = { left: this.meltSpins() + extra, mult: this.meltMult(), bet, total: 0 };
        this.stats.meltdowns++;
        this.events.push({ type: 'melt_start', spins: this.melt.left, mult: this.melt.mult, fires: result.fires });
      }
    }
    if (free && this.melt.left <= 0) {
      this.stats.bestMeltdown = Math.max(this.stats.bestMeltdown, this.melt.total);
      this.events.push({ type: 'melt_end', total: this.melt.total });
      this.melt = { left: 0, mult: 1, bet: 0, total: 0 };
    }
  }

  wantsAuto() { return this.melt.left > 0 || (this.autoOn && this.up.auto > 0); }
  toggleAuto(on = !this.autoOn) {
    if (!this.up.auto) return false;
    this.autoOn = !!on;
    return this.autoOn;
  }

  // Moves time forward. Spins end, and automatic spins start, inside.
  step(dt) {
    this.time += dt;
    let left = dt;
    for (let guard = 0; left > 0 && guard < 200000; guard++) {
      if (this.spin) {
        const need = this.spin.dur - this.spin.t;
        if (left < need) { this.spin.t += left; left = 0; } else { left -= need; this.finishSpin(); }
      } else if (this.wantsAuto()) {
        if (this.gap > left) { this.gap -= left; left = 0; } else { left -= this.gap; this.gap = 0; this.pull(); }
      } else left = 0;
    }
  }

  // ------------------------------------------------------------ upgrades
  upgradeCost(id) {
    const u = UPGRADE_BY_ID[id];
    const lv = this.up[id];
    if (lv >= u.max) return Infinity;
    if (id === 'limit') return Math.ceil(LIMIT_COST.base * BETS[lv + 1] ** LIMIT_COST.power);
    if (id === 'stage') return STAGES[lv + 1].cost;
    return Math.ceil(u.base * u.growth ** lv);
  }
  canBuy(id) { return this.coins >= this.upgradeCost(id); }
  buyUpgrade(id) {
    const cost = this.upgradeCost(id);
    if (!(this.coins >= cost)) return false;
    this.coins -= cost;
    this.stats.spentUpgrades += cost;
    const wasMax = this.betIx >= this.up.limit;
    this.up[id]++;
    if (id === 'limit' && wasMax) this.betIx = this.up.limit;
    if (id === 'auto') this.autoOn = true;
    this.recalc();
    this.events.push({ type: 'upgrade', id, level: this.up[id] });
    if (id === 'stage' && this.melt.left > 0) this.melt.left = Math.max(1, this.melt.left); // a meltdown carries over
    if (id === 'stage') this.events.push({ type: 'stage', stage: this.up.stage });
    return true;
  }

  // ------------------------------------------------------------ crates
  crateUnlocked(t) { return t === 0 || this.distinct(t - 1) >= RULES.unlockNeed; }
  // Price of crate number `k` (from 0) of kind `t`, before discounts.
  crateBase(t, k) {
    const c = CRATES[t];
    const steep = Math.min(k, RULES.steepCrates);
    return c.base * c.growth ** steep * RULES.slowGrowth ** (k - steep);
  }
  // Price of the next `n` crates of kind `t`.
  cratePrice(t, n = 1) {
    const from = this.crates[CRATES[t].id].bought;
    let sum = 0;
    for (let k = from; k < from + n; k++) sum += this.crateBase(t, k);
    return Math.ceil(sum * this.b.discount);
  }
  bulkSizes() { return RULES.bulk.slice(0, 1 + this.up.bulk); }
  luckPoints() { return this.up.luck * UPGRADE_BY_ID.luck.per + this.b.luck / 5; }
  // The chance of each rarity from ONE crate (pity not counted): { C, U, R, E, L, M }
  chances() {
    const pts = this.luckPoints();
    const out = {};
    let rest = 1;
    for (const r of RARITIES) {
      if (r.id === 'C') continue;
      out[r.id] = r.chance * (1 + LUCK_WEIGHT[r.id] * pts);
      rest -= out[r.id];
    }
    if (rest < 0.1) { // commons never vanish: squeeze the others
      const k = 0.9 / (1 - rest);
      for (const id of Object.keys(out)) out[id] *= k;
      rest = 0.1;
    }
    out.C = rest;
    return out;
  }

  // Buys and opens `n` crates of kind `t`. Returns the drops, or null when it cannot.
  openCrates(t, n = 1) {
    if (!this.crateUnlocked(t) || !this.bulkSizes().includes(n)) return null;
    const price = this.cratePrice(t, n);
    if (!(this.coins >= price)) return null;
    this.coins -= price;
    this.stats.spentCrates += price;
    const crate = CRATES[t];
    const st = this.crates[crate.id];
    const ch = this.chances();
    const setBefore = this.setOf(t);
    const nextWasOpen = t + 1 < CRATES.length && this.crateUnlocked(t + 1);
    const drops = [];
    for (let i = 0; i < n; i++) {
      st.bought++;
      st.dryL++;
      st.dryM++;
      let rar = 'C';
      let pity = false;
      if (st.dryM >= RULES.mythicPity) { rar = 'M'; pity = true; }
      else if (st.dryL >= RULES.legendPity) { rar = 'L'; pity = true; }
      else {
        let x = this.rng.next();
        for (const id of ['M', 'L', 'E', 'R', 'U']) { if (x < ch[id]) { rar = id; break; } x -= ch[id]; }
      }
      if (rar === 'M') st.dryM = 0;
      if (rar === 'L') st.dryL = 0;
      const pool = crate.loot.filter((l) => l.rarity === rar);
      const item = pool[Math.floor(this.rng.next() * pool.length)];
      const before = this.loot[item.id] || 0;
      const twin = this.rng.next() * 100 < this.b.twin;
      this.loot[item.id] = before + (twin ? 2 : 1);
      const levelBefore = lootLevel(before);
      const level = this.level(item.id);
      this.stats.crates[crate.id]++;
      this.stats.rarity[rar]++;
      const chance = ch[rar] / pool.length;
      if (!pity && (!this.stats.luckiest || chance < this.stats.luckiest.chance)) this.stats.luckiest = { id: item.id, chance };
      drops.push({ id: item.id, rarity: rar, isNew: before === 0, twin, level, levelUp: level > levelBefore && before > 0, pity });
    }
    this.recalc();
    this.events.push({ type: 'crate', tier: t, crate: crate.id, n, price, drops });
    const setAfter = this.setOf(t);
    if (setAfter !== setBefore) this.events.push({ type: 'set', tier: t, crate: crate.id, kind: setAfter });
    if (t + 1 < CRATES.length && !nextWasOpen && this.crateUnlocked(t + 1)) this.events.push({ type: 'crate_unlock', tier: t + 1, crate: CRATES[t + 1].id });
    if (!this.ended && this.distinctAll() >= TOTAL_REGULAR) {
      this.ended = true;
      this.endedAt = this.time;
      this.events.push({ type: 'ending', time: this.time, spins: this.spins });
    }
    return drops;
  }

  // ------------------------------------------------------------ away and saving
  // Pays for `seconds` away (needs AUTO SPIN). Returns { coins, seconds } or null.
  applyOffline(seconds) {
    if (!this.up.auto || !(seconds > 60)) return null;
    const secs = Math.min(seconds, RULES.offlineCap);
    const rate = RULES.offlineRate + this.up.offline * UPGRADE_BY_ID.offline.per;
    const coins = Math.floor(Math.max(0, this.profitPerSec()) * secs * rate * (1 + this.b.offline / 100));
    if (!(coins > 0)) return null;
    this.coins += coins;
    this.lifetime += coins;
    return { coins, seconds: secs };
  }

  toJSON() {
    return {
      v: 1, coins: this.coins + (this.spin ? this.spin.cost : 0), lifetime: this.lifetime, spins: this.spins, time: this.time,
      up: { ...this.up }, betIx: this.betIx, autoOn: this.autoOn, loot: { ...this.loot },
      crates: JSON.parse(JSON.stringify(this.crates)), melt: { ...this.melt }, pot: this.pot,
      ended: this.ended, endedAt: this.endedAt || 0, deadEma: this.deadEma, stats: JSON.parse(JSON.stringify(this.stats)),
    };
  }

  // Rebuilds a game from a save. Missing or broken fields fall back to a new game's values.
  static fromJSON(o, seed) {
    const g = new Game(seed);
    if (!o || typeof o !== 'object') return g;
    const num = (v, d, min = 0) => (Number.isFinite(v) && v >= min ? v : d);
    g.coins = num(o.coins, g.coins);
    g.lifetime = num(o.lifetime, 0);
    g.spins = Math.floor(num(o.spins, 0));
    g.time = num(o.time, 0);
    for (const u of UPGRADES) g.up[u.id] = Math.min(u.max, Math.floor(num(o.up && o.up[u.id], 0)));
    g.betIx = Math.min(g.up.limit, Math.floor(num(o.betIx, 0)));
    g.autoOn = !!o.autoOn && g.up.auto > 0;
    for (const l of LOOT) { const n = Math.floor(num(o.loot && o.loot[l.id], 0)); if (n > 0) g.loot[l.id] = n; }
    for (const c of CRATES) {
      const s = (o.crates && o.crates[c.id]) || {};
      g.crates[c.id] = { bought: Math.floor(num(s.bought, 0)), dryL: Math.floor(num(s.dryL, 0)), dryM: Math.floor(num(s.dryM, 0)) };
    }
    const m = o.melt || {};
    if (num(m.left, 0) > 0 && num(m.bet, 0) > 0) g.melt = { left: Math.floor(m.left), mult: num(m.mult, 1, 1), bet: m.bet, total: num(m.total, 0) };
    g.pot = num(o.pot, g.pot);
    g.ended = !!o.ended;
    g.endedAt = num(o.endedAt, 0);
    g.deadEma = Math.min(1, num(o.deadEma, 0.5));
    const st = o.stats || {};
    const fresh = blankStats();
    for (const k of Object.keys(fresh)) {
      if (typeof fresh[k] === 'number') g.stats[k] = num(st[k], 0);
      else if (k === 'luckiest') g.stats.luckiest = st.luckiest && LOOT_BY_ID[st.luckiest.id] && Number.isFinite(st.luckiest.chance) ? { id: st.luckiest.id, chance: st.luckiest.chance } : null;
      else for (const kk of Object.keys(fresh[k])) g.stats[k][kk] = num(st[k] && st[k][kk], 0);
    }
    g.recalc();
    return g;
  }
}
