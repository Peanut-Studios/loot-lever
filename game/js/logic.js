// Loot Lever: the rules of the claw machine. Pure and runnable in Node (no DOM).
// A Game owns the pit of prizes (physics.js), the claw, the coins and the collection.
// `step(dt)` moves time; what happened is pushed to `events` (main.js hands them to scene, audio, ui).
//
// Events: drop { x, z }, land { y }, grab { uid, id, c, hold }, miss, slip { uid, id }, release { uid },
//   won { id, rarity, value, isNew, level, levelUp, lucky, twin, tenth, x, z }, spawn { uid, id, from },
//   crate { machine, n, price, free, drops: [ids] }, upgrade { id, level }, machine { ix }, unlock { ix },
//   set { machine, kind: 'set' | 'full' }, fever_start, fever_end { paid }, thud { uid, speed }, ending.

import {
  BOX, CLAW, RULES, UPGRADES, UPGRADE_BY_ID, RARITIES, RARITY_BY_ID, RANK, LUCK_WEIGHT, MACHINES, PRIZES, PRIZE_BY_ID,
  REGULAR_PER_MACHINE, TOTAL_REGULAR, prizeR, prizeWeight, prizeBase,
} from './data.js';
import { makeRng } from './rng.js';
import { Pit, overChute } from './physics.js';

export const lootLevel = (copies) => (copies > 0 ? Math.min(RULES.maxLootLevel, 1 + Math.floor(Math.log2(copies))) : 0);
export const copiesFor = (level) => 2 ** (level - 1); // copies needed to reach `level`

const blankStats = () => ({
  won: 0, drops: 0, grabs: 0, misses: 0, slips: 0, lucky: 0, crates: 0, free: 0, fevers: 0, bestFever: 0,
  biggest: 0, biggestId: null, spentCrates: 0, spentUpgrades: 0,
  rarity: Object.fromEntries(RARITIES.map((r) => [r.id, 0])),
  machines: Object.fromEntries(MACHINES.map((m) => [m.id, 0])),
});

const RAIL = { x: BOX.w / 2 - BOX.reach, z: BOX.d / 2 - BOX.reach };
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const NO_DROP = 0.55; // the claw may not go down this close to the chute's fence

export class Game {
  constructor(seed) {
    this.rng = makeRng(seed);
    this.coins = RULES.startCoins;
    this.lifetime = 0;
    this.time = 0;
    this.up = Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));
    this.loot = {}; // prize id -> copies won
    this.machine = 0; // the machine on screen
    this.piles = MACHINES.map(() => null); // prize ids inside each machine that is not on screen (null: never opened)
    this.crates = { bought: MACHINES.map(() => 0), dryL: 0, dryM: 0 };
    this.fever = { pts: 0, left: 0, total: 0 };
    this.autoOn = true;
    this.input = { x: 0, z: 0 }; // the stick: -1..1 each way (z: -1 is away from the player)
    this.claw = {
      x: BOX.home.x, z: BOX.home.z, vx: 0, vz: 0, y: BOX.top, sx: 0, sz: 0, svx: 0, svz: 0, open: 1,
      phase: 'ready', t: 0, held: null, c: 0, slip: 0, slipAt: 1, tx: null, tz: null, dropAt: false, calmDrop: false, shut: CLAW.shut,
    };
    this.pit = new Pit();
    this.kin = Array.from({ length: 1 + CLAW.prongs * 2 }, () => ({ x: 0, y: 9, z: 0, r: CLAW.prongR, on: false }));
    this.kin[0].r = CLAW.headR; this.kin[0].on = true;
    this.pit.kin = this.kin;
    this.queue = []; // prizes on their way in: { id, at, from }
    this.trickle = RULES.trickleEvery;
    this.idle = 9; // seconds since the player last touched the stick
    this.think = 0;
    this.aimUid = 0; // the prize AUTO CLAW is going for
    this.missed = {}; // uid -> time until which AUTO CLAW leaves that prize alone (it just failed on it)
    this.count = 0; // prizes won, for "every 10th"
    this.acc = 0;
    this.ended = false;
    this.ema = 0; this.emaBag = 0; this.emaT = 0;
    this.stats = blankStats();
    this.events = [];
    this.recalc();
    this.fill(this.startPile(0));
  }

  // ---------------------------------------------------------------- collection and bonuses
  level(id) { return lootLevel(this.loot[id] || 0); }
  owned(id) { return (this.loot[id] || 0) > 0; }
  distinct() { return PRIZES.reduce((n, p) => n + (p.rarity !== 'M' && this.owned(p.id) ? 1 : 0), 0); }
  distinctAll() { return PRIZES.reduce((n, p) => n + (this.owned(p.id) ? 1 : 0), 0); }
  // Regular (not mythic) prizes owned of one machine.
  setOf(ix) { return MACHINES[ix].prizes.reduce((n, p) => n + (p.rarity !== 'M' && this.owned(p.id) ? 1 : 0), 0); }
  unlocked() { return this.up.machine + 1; }

  recalc() {
    const b = {
      pay: 0, own: MACHINES.map(() => 0), grip: 0, speed: 0, luck: 0, discount: 0, fever: 0, offline: 0, twin: 0, wide: 0,
      magnet: 0, tenth: 1, refund: 0, feverx: 0, mega: 1, sets: 1,
    };
    for (const p of PRIZES) {
      const lv = this.level(p.id);
      if (!lv) continue;
      if (p.kind === 'own') b.own[p.tier] += p.v * lv;
      else if (p.kind === 'magnet') b.magnet += p.v + lv / 20;
      else if (p.kind === 'tenth') b.tenth = (b.tenth > 1 ? b.tenth : 0) + p.v + lv - 1;
      else if (p.kind === 'refund') b.refund += p.v + 2 * (lv - 1);
      else if (p.kind === 'feverx') b.feverx += p.v + lv - 1;
      else if (p.kind === 'mega') b.mega *= p.v + lv - 1;
      else b[p.kind] += p.v * lv;
    }
    b.discount = Math.min(60, b.discount);
    b.twin = Math.min(75, b.twin);
    b.refund = Math.min(50, b.refund);
    b.magnet = Math.min(0.9, b.magnet);
    for (let i = 0; i < MACHINES.length; i++) {
      const n = this.setOf(i);
      if (n >= REGULAR_PER_MACHINE) b.sets *= RULES.fullMult;
      else if (n >= RULES.setNeed) b.sets *= RULES.setMult;
    }
    this.b = b;
  }

  inFever() { return this.fever.left > 0; }
  feverMult() { return RULES.feverMult + 0.5 * this.up.fever + this.b.feverx; }
  feverTime() { return RULES.feverTime + 2 * this.up.fever; }
  grip() { return RULES.grip * UPGRADE_BY_ID.grip.per ** this.up.grip * (1 + this.b.grip / 100) * (this.inFever() ? RULES.feverGrip : 1); }
  speedMult() { return (1 + UPGRADE_BY_ID.speed.per * this.up.speed) * (1 + this.b.speed / 100) * (this.inFever() ? RULES.feverSpeed : 1); }
  grabR() { return CLAW.grabR * (1 + UPGRADE_BY_ID.wide.per * this.up.wide) * (1 + this.b.wide / 100); }
  swayDamp() { return CLAW.swayDamp * (1 + 1.2 * this.up.steady); }
  swayGain() { return CLAW.swayGain * (1 - UPGRADE_BY_ID.steady.per * this.up.steady); }
  // What a prize pays right now (before twin and every-10th luck).
  payMult(tier) {
    const b = this.b;
    return UPGRADE_BY_ID.value.per ** this.up.value * (1 + (b.pay + b.own[tier]) / 100) * b.sets * b.mega * (this.inFever() ? this.feverMult() : 1);
  }
  valueOf(p) { return prizeBase(p) * this.payMult(p.tier); }
  // Can the claw hold this prize? ratio >= 1 holds for good at that centring (0 = edge of the claw, 1 = dead centre).
  hold(p, c = 1) {
    const force = this.grip() * (RULES.holdBase + (1 - RULES.holdBase) * clamp(c + this.b.magnet, 0, 1));
    const need = prizeWeight(p);
    return { force, need, ratio: force / need };
  }
  // 'solid' holds even off centre, 'tricky' needs a good grab, 'heavy' slips.
  holdWord(p) { return this.hold(p, 0.55).ratio >= 1 ? 'solid' : this.hold(p, 0.95).ratio >= 1 ? 'tricky' : 'heavy'; }

  // ---------------------------------------------------------------- stock
  luckPoints() { return UPGRADE_BY_ID.luck.per * this.up.luck + this.b.luck; }
  // The chance of each rarity for one prize: `kind` is 'crate' or 'free'. No pity folded in.
  chances(kind = 'crate') {
    const pts = this.luckPoints();
    const key = kind === 'crate' ? 'chance' : 'free';
    const out = {};
    let rare = 0;
    for (const r of RARITIES) if (r.id !== 'C') { out[r.id] = r[key] * (1 + LUCK_WEIGHT[r.id] * pts); rare += out[r.id]; }
    if (rare > 0.9) { for (const id of Object.keys(out)) out[id] *= 0.9 / rare; rare = 0.9; }
    out.C = 1 - rare;
    return out;
  }

  roll(kind) {
    const ch = this.chances(kind);
    let rarity = 'C';
    if (kind === 'crate' && this.crates.dryM + 1 >= RULES.mythicPity) rarity = 'M';
    else if (kind === 'crate' && this.crates.dryL + 1 >= RULES.legendPity) rarity = 'L';
    else {
      let x = this.rng.next();
      for (const id of ['M', 'L', 'E', 'R', 'U', 'C']) { if (x < ch[id]) { rarity = id; break; } x -= ch[id]; }
    }
    if (kind === 'crate') {
      this.crates.dryM = rarity === 'M' ? 0 : this.crates.dryM + 1;
      this.crates.dryL = rarity === 'L' || rarity === 'M' ? 0 : this.crates.dryL + 1;
    }
    return this.rng.pick(MACHINES[this.machine].prizes.filter((p) => p.rarity === rarity)).id;
  }

  startPile(ix) {
    const m = MACHINES[ix];
    const ids = [];
    const commons = m.prizes.filter((p) => p.rarity === 'C');
    const unc = m.prizes.filter((p) => p.rarity === 'U');
    for (let i = 0; i < RULES.startPile; i++) ids.push((i % 4 === 3 ? unc[(i >> 2) % unc.length] : commons[i % commons.length]).id);
    return ids;
  }

  // Empties the pit and puts these prizes in, already at rest (no events).
  fill(ids) {
    this.pit.clear();
    this.queue.length = 0;
    const h = BOX.hatch;
    ids.forEach((id, i) => {
      const p = PRIZE_BY_ID[id];
      const col = i % 4; const row = Math.floor(i / 4) % 3; const layer = Math.floor(i / 12);
      const x = -0.9 + col * 1.15 + (row % 2) * 0.3 + (this.rng.next() - 0.5) * 0.2;
      const z = -1.9 + row * 1.2 + (this.rng.next() - 0.5) * 0.2;
      this.pit.add(id, prizeR(p), prizeWeight(p), clamp(x, h.x0 - 0.6, 2.4), 0.6 + layer * 1.3 + (i % 3) * 0.1, clamp(z, -2, 1.9));
    });
    this.kin[0].on = false;
    for (let i = 0; i < 240; i++) this.pit.step(RULES.dt);
    this.kin[0].on = true;
    this.pit.thuds.length = 0;
    for (const b of this.pit.fallen.splice(0)) this.pit.add(b.id, b.r, b.m, 1 + this.rng.next(), 2, -1); // one rolled into the chute: back in
  }

  inside() { return this.pit.bodies.length + this.queue.length; }
  trickleCap() { return RULES.trickleCap + this.up.restock; }
  trickleEvery() { return RULES.trickleEvery * UPGRADE_BY_ID.restock.per ** this.up.restock; }

  spawn(id, from) {
    const p = PRIZE_BY_ID[id];
    const h = BOX.hatch;
    const x = h.x0 + this.rng.next() * (h.x1 - h.x0); const z = h.z0 + this.rng.next() * (h.z1 - h.z0);
    const b = this.pit.add(id, prizeR(p), prizeWeight(p), x, h.y + this.rng.next() * 0.4, z, (this.rng.next() - 0.5) * 0.6, -1, (this.rng.next() - 0.5) * 0.6);
    this.events.push({ type: 'spawn', uid: b.uid, id, from });
    return b;
  }

  // ---------------------------------------------------------------- crates
  crateBase(ix = this.machine) { return MACHINES[ix].crate; }
  cratePrice(n = 1, ix = this.machine) {
    let total = 0;
    for (let i = 0; i < n; i++) {
      const k = this.crates.bought[ix] + i;
      const growth = RULES.crateGrowth ** Math.min(k, RULES.steepCrates) * RULES.slowGrowth ** Math.max(0, k - RULES.steepCrates);
      total += this.crateBase(ix) * growth * (1 - this.b.discount / 100);
    }
    return total;
  }
  bulkSizes() { return this.up.bulk ? [1, 3] : [1]; }
  crateFits(n = 1) { return this.inside() + n * RULES.crateSize <= RULES.capacity; }
  canCrate(n = 1) { return this.bulkSizes().includes(n) && this.crateFits(n) && this.coins >= this.cratePrice(n); }

  buyCrate(n = 1) {
    if (!this.canCrate(n)) return false;
    let price = 0; let free = 0;
    const drops = [];
    for (let i = 0; i < n; i++) {
      const one = this.cratePrice(1);
      if (this.rng.next() * 100 < this.b.refund) free++; else price += one;
      this.crates.bought[this.machine]++;
      for (let k = 0; k < RULES.crateSize; k++) drops.push(this.roll('crate'));
    }
    this.coins -= price;
    this.stats.spentCrates += price;
    this.stats.crates += n;
    drops.forEach((id, i) => this.queue.push({ id, at: this.time + 0.25 + i * 0.14, from: 'crate' }));
    this.events.push({ type: 'crate', machine: this.machine, n, price, free, drops });
    return true;
  }

  // ---------------------------------------------------------------- upgrades and machines
  upgradeCost(id) {
    const u = UPGRADE_BY_ID[id];
    if (id === 'machine') return this.up.machine + 1 < MACHINES.length ? MACHINES[this.up.machine + 1].cost : Infinity;
    return u.base * u.growth ** this.up[id];
  }
  // IRON GRIP level that holds the common prizes of machine `ix` without a perfect grab (the next machine asks for it).
  gripNeeded(ix) {
    const need = MACHINES[ix].weight / (RULES.grip * (1 + this.b.grip / 100) * (RULES.holdBase + (1 - RULES.holdBase) * 0.55));
    return Math.max(0, Math.ceil(Math.log(need) / Math.log(UPGRADE_BY_ID.grip.per) - 1e-9));
  }
  // Why an upgrade cannot be bought: 'max', 'set' (the next machine needs a set of this one), 'grip' (and a claw
  // that can hold its prizes), 'coins', or '' when it can.
  blocked(id) {
    const u = UPGRADE_BY_ID[id];
    if (this.up[id] >= u.max) return 'max';
    if (id === 'machine' && this.setOf(this.up.machine) < RULES.setNeed) return 'set';
    if (id === 'machine' && this.up.grip < this.gripNeeded(this.up.machine + 1)) return 'grip';
    return this.coins >= this.upgradeCost(id) ? '' : 'coins';
  }
  canBuy(id) { return this.blocked(id) === ''; }
  buyUpgrade(id) {
    if (!this.canBuy(id)) return false;
    const cost = this.upgradeCost(id);
    this.coins -= cost;
    this.stats.spentUpgrades += cost;
    this.up[id]++;
    if (id === 'auto' && this.up.auto === 1) this.autoOn = true;
    this.events.push({ type: 'upgrade', id, level: this.up[id] });
    if (id === 'machine') { this.events.push({ type: 'unlock', ix: this.up.machine }); this.setMachine(this.up.machine, true); }
    return true;
  }

  // Walk over to another machine. Only when the claw is at rest (or `force`: a new machine opens).
  canSwitch(ix) { return ix !== this.machine && ix >= 0 && ix < this.unlocked() && this.claw.phase === 'ready' && !this.claw.held; }
  setMachine(ix, force = false) {
    if (!force && !this.canSwitch(ix)) return false;
    if (ix === this.machine) return false;
    this.piles[this.machine] = [...this.pit.bodies.map((b) => b.id), ...this.queue.map((q) => q.id)];
    this.machine = ix;
    const c = this.claw;
    Object.assign(c, { x: BOX.home.x, z: BOX.home.z, vx: 0, vz: 0, y: BOX.top, sx: 0, sz: 0, svx: 0, svz: 0, open: 1, phase: 'ready', t: 0, held: null, tx: null, tz: null, dropAt: false });
    this.fill(this.piles[ix] || this.startPile(ix));
    this.piles[ix] = null;
    this.think = 0;
    this.events.push({ type: 'machine', ix });
    return true;
  }

  toggleAuto() { if (!this.up.auto) return false; this.autoOn = !this.autoOn; return true; }

  // ---------------------------------------------------------------- the claw
  // The head hangs under the rail and swings a little.
  headX() { return this.claw.x + this.claw.sx; }
  headZ() { return this.claw.z + this.claw.sz; }
  canDrop() {
    const c = this.claw;
    return c.phase === 'ready' && !overChute(this.headX(), this.headZ(), NO_DROP);
  }
  // Send the claw over a spot; with `drop` it goes down when it gets there (`calm`: once it stopped swinging).
  aimAt(x, z, drop = false, calm = false) {
    const c = this.claw;
    if (c.phase !== 'ready') return false;
    this.aimUid = 0;
    c.tx = clamp(x, -RAIL.x, RAIL.x); c.tz = clamp(z, -RAIL.z, RAIL.z);
    if (drop && overChute(c.tx, c.tz, NO_DROP + 0.05)) drop = false;
    c.dropAt = drop; c.calmDrop = calm;
    return true;
  }
  // The stick. Any push cancels a spot the claw was sent to.
  steer(x, z) {
    this.input.x = clamp(x, -1, 1); this.input.z = clamp(z, -1, 1);
    if (x || z) { this.idle = 0; this.aimUid = 0; this.claw.tx = null; this.claw.dropAt = false; }
  }
  drop() {
    if (!this.canDrop()) return false;
    const c = this.claw;
    c.phase = 'down'; c.tx = null; c.dropAt = false; c.t = 0;
    this.stats.drops++;
    this.events.push({ type: 'drop', x: this.headX(), z: this.headZ() });
    return true;
  }

  // The prize the claw would come down on from where it hangs now (or null).
  under(x = this.headX(), z = this.headZ()) {
    let best = null; let top = -1;
    for (const b of this.pit.bodies) {
      const h = Math.hypot(b.x - x, b.z - z);
      if (h > this.grabR()) continue;
      const y = b.y + b.r - h * 0.5;
      if (y > top) { top = y; best = b; }
    }
    return best;
  }

  // Prizes nothing sits on, that the claw can reach and is allowed to go down on.
  exposed() {
    const out = [];
    const bodies = this.pit.bodies;
    for (const a of bodies) {
      if (Math.abs(a.x) > RAIL.x + 0.2 || Math.abs(a.z) > RAIL.z + 0.2 || overChute(a.x, a.z, NO_DROP + 0.05)) continue;
      if (a.vx * a.vx + a.vy * a.vy + a.vz * a.vz > 0.6 || a.y > BOX.top - 1 || this.missed[a.uid] > this.time) continue;
      let covered = false;
      for (const b of bodies) {
        if (b === a || b.y < a.y + 0.2) continue;
        if (Math.hypot(b.x - a.x, b.z - a.z) < 0.7 * (a.r + b.r)) { covered = true; break; }
      }
      if (!covered) out.push(a);
    }
    return out;
  }

  // How many prizes in reach the claw can hold without a perfect grab.
  holdable() { return this.exposed().reduce((n, b) => n + (this.hold(PRIZE_BY_ID[b.id], 0.55).ratio >= 1 ? 1 : 0), 0); }

  // The prize worth going for: what it pays, whether the claw can hold it, how far it is. New loot counts triple.
  pickTarget() {
    let best = null; let score = 0;
    for (const b of this.exposed()) {
      const p = PRIZE_BY_ID[b.id];
      const ratio = this.hold(p, 0.8).ratio;
      const chance = ratio >= 1 ? 1 : ratio ** 5 * 0.5;
      const far = Math.hypot(b.x - this.claw.x, b.z - this.claw.z) + Math.hypot(b.x - BOX.home.x, b.z - BOX.home.z);
      const s = prizeBase(p) * (this.owned(p.id) ? 1 : 3) * chance / (3 + far / (CLAW.speed * this.speedMult()));
      if (s > score) { score = s; best = b; }
    }
    return best;
  }

  stepClaw(dt) {
    const c = this.claw;
    const sp = this.speedMult();
    const vmax = CLAW.speed * sp; const acc = CLAW.accel * sp;
    // where the rail wants to go
    let wx = 0; let wz = 0;
    if (c.phase === 'ready') {
      if (this.input.x || this.input.z) { wx = this.input.x * vmax; wz = this.input.z * vmax; }
      else if (c.tx !== null) [wx, wz] = this.toward(c.tx, c.tz, vmax, acc);
    } else if (c.phase === 'back') [wx, wz] = this.toward(BOX.home.x, BOX.home.z, vmax, acc);
    const ovx = c.vx; const ovz = c.vz;
    const dvx = wx - c.vx; const dvz = wz - c.vz;
    const dv = Math.hypot(dvx, dvz);
    const lim = acc * dt;
    if (dv <= lim) { c.vx = wx; c.vz = wz; } else { c.vx += dvx / dv * lim; c.vz += dvz / dv * lim; }
    c.x += c.vx * dt; c.z += c.vz * dt;
    if (c.x < -RAIL.x) { c.x = -RAIL.x; c.vx = 0; } else if (c.x > RAIL.x) { c.x = RAIL.x; c.vx = 0; }
    if (c.z < -RAIL.z) { c.z = -RAIL.z; c.vz = 0; } else if (c.z > RAIL.z) { c.z = RAIL.z; c.vz = 0; }
    // the swing of the head: a damped pendulum kicked by the rail speeding up and braking
    const w = CLAW.swayFreq; const damp = this.swayDamp(); const gain = this.swayGain();
    c.svx += (-w * w * c.sx - 2 * damp * w * c.svx) * dt - gain * (c.vx - ovx);
    c.svz += (-w * w * c.sz - 2 * damp * w * c.svz) * dt - gain * (c.vz - ovz);
    c.sx += c.svx * dt; c.sz += c.svz * dt;
    const hx = this.headX(); const hz = this.headZ();
    const winch = CLAW.winch * sp;

    if (c.phase === 'ready') {
      if (c.tx !== null && !this.input.x && !this.input.z && Math.hypot(c.tx - c.x, c.tz - c.z) < 0.02 && Math.hypot(c.vx, c.vz) < 0.05) {
        const calm = !c.calmDrop || Math.hypot(c.sx, c.sz) < CLAW.settle;
        if (c.dropAt && calm) this.drop(); else if (!c.dropAt) c.tx = null;
      }
    } else if (c.phase === 'down') {
      let stop = CLAW.minY;
      for (const b of this.pit.bodies) {
        if (b.y > c.y) continue;
        const h = Math.hypot(b.x - hx, b.z - hz); const rr = CLAW.headR + b.r;
        if (h < 0.8 * rr) stop = Math.max(stop, b.y + Math.sqrt(rr * rr - h * h) - 0.07);
      }
      if (overChute(hx, hz, 0.3)) stop = Math.max(stop, BOX.chute.wall + CLAW.headR + 0.5);
      c.y -= winch * dt;
      if (c.y <= stop) { c.y = stop; c.phase = 'close'; c.t = 0; this.events.push({ type: 'land', y: c.y }); }
    } else if (c.phase === 'close') {
      c.t += dt * sp;
      c.open = Math.max(0, 1 - c.t / CLAW.closeTime);
      if (c.t >= CLAW.closeTime) { this.grab(); c.phase = 'up'; }
    } else if (c.phase === 'up') {
      c.y = Math.min(BOX.top, c.y + winch * dt);
      if (c.y >= BOX.top) c.phase = 'back';
    } else if (c.phase === 'back') {
      if (Math.hypot(BOX.home.x - c.x, BOX.home.z - c.z) < 0.03 && Math.hypot(c.vx, c.vz) < 0.05) {
        c.x = BOX.home.x; c.z = BOX.home.z; c.vx = c.vz = 0; c.phase = 'release'; c.t = 0;
        if (c.held) { this.letGo(); this.events.push({ type: 'release' }); }
      }
    } else if (c.phase === 'release') {
      c.t += dt * sp;
      c.open = Math.min(1, c.t / CLAW.openTime);
      if (c.t >= CLAW.openTime + 0.1) { c.phase = 'ready'; c.open = 1; this.think = 0; }
    }

    // a prize in the claw: it hangs under the head, and slides out if it is too heavy
    const b = c.held;
    if (b) {
      b.px = b.x; b.py = b.y; b.pz = b.z;
      const ty = c.y - CLAW.headR * 0.55 - b.r;
      b.x += (this.headX() - b.x) * 0.45; b.y += (ty - b.y) * 0.45; b.z += (this.headZ() - b.z) * 0.45;
      const p = PRIZE_BY_ID[b.id];
      const force = this.grip() * (RULES.holdBase + (1 - RULES.holdBase) * c.c);
      const need = prizeWeight(p) * (1 + RULES.swayStress * Math.min(1, Math.hypot(c.sx, c.sz) / 0.5));
      if (need > force) {
        c.slip += dt * Math.min(6, (need / force - 1) * RULES.slipRate + RULES.slipFloor);
        if (c.slip >= c.slipAt) {
          const uid = b.uid;
          this.letGo(); this.stats.slips++;
          if (this.aimUid === uid) this.missed[uid] = this.time + 10;
          this.events.push({ type: 'slip', uid, id: b.id });
        }
      }
    }
    this.placeKin();
  }

  toward(tx, tz, vmax, acc) {
    const dx = tx - this.claw.x; const dz = tz - this.claw.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-4) return [0, 0];
    const v = Math.min(vmax, Math.sqrt(2 * acc * d) * 0.9, d / RULES.dt);
    return [dx / d * v, dz / d * v];
  }

  // The claw has closed: take the prize nearest its axis, if one is in reach.
  grab() {
    const c = this.claw;
    const hx = this.headX(); const hz = this.headZ();
    const reach = this.grabR();
    let best = null; let bh = reach;
    for (const b of this.pit.bodies) {
      const dy = c.y - b.y;
      if (dy < 0.1 || dy > CLAW.headR + b.r + 0.4) continue;
      const h = Math.hypot(b.x - hx, b.z - hz);
      if (h < bh) { bh = h; best = b; }
    }
    if (!best) {
      this.stats.misses++; c.shut = CLAW.shut;
      if (this.aimUid) this.missed[this.aimUid] = this.time + 20;
      this.events.push({ type: 'miss' });
      return;
    }
    const p = PRIZE_BY_ID[best.id];
    c.held = best; best.held = true; best.asleep = false; best.calm = 0;
    c.c = clamp(1 - bh / reach + this.b.magnet, 0, 1);
    c.slip = 0; c.slipAt = 0.85 + this.rng.next() * 0.3;
    // the prongs close until they touch the prize
    c.shut = clamp(Math.asin(Math.min(1, (best.r + CLAW.prongR) / CLAW.prongLen)) * 0.92, CLAW.shut, CLAW.open);
    this.pit.wakeNear(best.x, best.y, best.z, best.r + 1.2);
    this.stats.grabs++;
    this.events.push({ type: 'grab', uid: best.uid, id: best.id, c: c.c, hold: this.grip() * (RULES.holdBase + (1 - RULES.holdBase) * c.c) / prizeWeight(p) });
  }

  letGo() {
    const c = this.claw;
    const b = c.held;
    if (!b) return;
    b.held = false; b.vx = c.vx + c.svx; b.vz = c.vz + c.svz; b.vy = Math.min(0, b.vy);
    c.held = null;
  }

  // Where the head and the prongs are, for the physics and the scene.
  placeKin() {
    const c = this.claw;
    const hx = this.headX(); const hz = this.headZ();
    const head = this.kin[0];
    head.x = hx; head.y = c.y; head.z = hz;
    const ang = c.shut + (CLAW.open - c.shut) * c.open;
    const solid = c.phase === 'down'; // the prongs only shove prizes on the way down
    for (let i = 0; i < CLAW.prongs; i++) {
      const a = (i / CLAW.prongs) * Math.PI * 2 + Math.PI / 6;
      for (let k = 0; k < 2; k++) {
        const s = this.kin[1 + i * 2 + k];
        const l = CLAW.prongLen * (k ? 1 : 0.55);
        s.x = hx + Math.cos(a) * Math.sin(ang) * l; s.z = hz + Math.sin(a) * Math.sin(ang) * l; s.y = c.y - Math.cos(ang) * l;
        s.on = solid;
      }
    }
  }
  prongAngle() { return this.claw.shut + (CLAW.open - this.claw.shut) * this.claw.open; }

  // ---------------------------------------------------------------- winning
  win(body, lucky) {
    const p = PRIZE_BY_ID[body.id];
    const before = this.level(p.id);
    const isNew = !this.owned(p.id);
    const twin = this.rng.next() * 100 < this.b.twin;
    this.count++;
    const tenth = this.b.tenth > 1 && this.count % 10 === 0;
    const value = this.valueOf(p) * (twin ? 2 : 1) * (tenth ? this.b.tenth : 1);
    const setBefore = this.setOf(p.tier);
    this.loot[p.id] = (this.loot[p.id] || 0) + 1;
    this.coins += value; this.lifetime += value; this.emaBag += value;
    if (this.inFever()) this.fever.total += value;
    const st = this.stats;
    st.won++; st.rarity[p.rarity]++; st.machines[p.machine]++;
    if (lucky) st.lucky++;
    if (value > st.biggest) { st.biggest = value; st.biggestId = p.id; }
    const level = this.level(p.id);
    if (level !== before) this.recalc();
    this.events.push({ type: 'won', id: p.id, rarity: p.rarity, value, isNew, level, levelUp: level > before && !isNew, lucky, twin, tenth, x: body.x, z: body.z });
    const setNow = this.setOf(p.tier);
    if (setNow !== setBefore) {
      if (setNow === RULES.setNeed) this.events.push({ type: 'set', machine: p.tier, kind: 'set' });
      if (setNow === REGULAR_PER_MACHINE) this.events.push({ type: 'set', machine: p.tier, kind: 'full' });
    }
    if (!this.inFever()) {
      this.fever.pts += RULES.feverPts[p.rarity] * (1 + this.b.fever / 100);
      if (this.fever.pts >= RULES.feverNeed) this.startFever();
    }
    if (!this.ended && this.distinct() >= TOTAL_REGULAR) { this.ended = true; this.events.push({ type: 'ending' }); }
  }

  startFever() {
    this.fever.pts = 0; this.fever.left = this.feverTime(); this.fever.total = 0;
    this.stats.fevers++;
    this.events.push({ type: 'fever_start', time: this.fever.left, mult: this.feverMult() });
    const room = Math.min(RULES.feverRain, RULES.capacity - this.inside());
    for (let i = 0; i < room; i++) this.queue.push({ id: this.roll('free'), at: this.time + 0.3 + i * 0.2, from: 'fever' });
  }

  // ---------------------------------------------------------------- time
  step(dt) {
    this.acc += dt;
    let guard = 0;
    while (this.acc >= RULES.dt - 1e-9 && guard++ < 600) { this.acc -= RULES.dt; this.tick(RULES.dt); }
  }

  // ---------------------------------------------------------------- drawing between two steps
  // The rules move in steps of RULES.dt, a screen shows frames at its own rate (60, 75, 144 a second...).
  // Drawn as they are, the claw and the prizes would stand still on some frames and jump two steps on
  // others. So every step remembers where everything was (`was`), and the page draws them `k` of the
  // way from there to where they are now (k = game.acc / RULES.dt, the share of the next step that has
  // passed): blend(k), draw, unblend(). Nothing else may run in between; the rules never read `was`.
  remember() {
    const c = this.claw;
    const w = c.was || (c.was = {});
    w.x = c.x; w.y = c.y; w.z = c.z; w.sx = c.sx; w.sz = c.sz; w.open = c.open;
    for (const b of this.pit.bodies) {
      const m = b.was || (b.was = new Float64Array(8));
      m[0] = b.x; m[1] = b.y; m[2] = b.z; m[3] = b.q[0]; m[4] = b.q[1]; m[5] = b.q[2]; m[6] = b.q[3]; m[7] = b.squash;
    }
  }

  blend(k) {
    this.blended = false;
    if (!(k < 1)) return;
    // step() leaves `acc` a hair under zero when a frame ends right on a step (it counts a step from
    // 1e-9 short of one): that is the start of the step, not a whole one
    if (k < 0) k = 0;
    this.blended = true;
    const c = this.claw; const w = c.was;
    // (a jump of more than 0.5 m in one step is not a move: a new machine, a load)
    if (w && Math.abs(c.x - w.x) + Math.abs(c.y - w.y) + Math.abs(c.z - w.z) < 0.5) {
      const n = c.now || (c.now = {});
      n.x = c.x; n.y = c.y; n.z = c.z; n.sx = c.sx; n.sz = c.sz; n.open = c.open;
      c.x = w.x + (c.x - w.x) * k; c.y = w.y + (c.y - w.y) * k; c.z = w.z + (c.z - w.z) * k;
      c.sx = w.sx + (c.sx - w.sx) * k; c.sz = w.sz + (c.sz - w.sz) * k; c.open = w.open + (c.open - w.open) * k;
      c.mixed = true;
    } else c.mixed = false;
    for (const b of this.pit.bodies) {
      const m = b.was; const q = b.q;
      b.mixed = false;
      if (!m) continue; // made in this step: it has no before
      if (m[0] === b.x && m[1] === b.y && m[2] === b.z && m[3] === q[0] && m[4] === q[1] && m[5] === q[2] && m[6] === q[3] && m[7] === b.squash) continue;
      if (Math.abs(b.x - m[0]) + Math.abs(b.y - m[1]) + Math.abs(b.z - m[2]) >= 0.5) continue;
      const n = b.now || (b.now = new Float64Array(8));
      n[0] = b.x; n[1] = b.y; n[2] = b.z; n[3] = q[0]; n[4] = q[1]; n[5] = q[2]; n[6] = q[3]; n[7] = b.squash;
      b.x = m[0] + (b.x - m[0]) * k; b.y = m[1] + (b.y - m[1]) * k; b.z = m[2] + (b.z - m[2]) * k;
      b.squash = m[7] + (b.squash - m[7]) * k;
      // the short way round between the two turns, then back to length 1
      const sign = m[3] * q[0] + m[4] * q[1] + m[5] * q[2] + m[6] * q[3] < 0 ? -1 : 1;
      const qx = m[3] + (sign * q[0] - m[3]) * k; const qy = m[4] + (sign * q[1] - m[4]) * k;
      const qz = m[5] + (sign * q[2] - m[5]) * k; const qw = m[6] + (sign * q[3] - m[6]) * k;
      const len = Math.hypot(qx, qy, qz, qw) || 1;
      q[0] = qx / len; q[1] = qy / len; q[2] = qz / len; q[3] = qw / len;
      b.mixed = true;
    }
  }

  unblend() {
    if (!this.blended) return;
    this.blended = false;
    const c = this.claw;
    if (c.mixed) { const n = c.now; c.x = n.x; c.y = n.y; c.z = n.z; c.sx = n.sx; c.sz = n.sz; c.open = n.open; c.mixed = false; }
    for (const b of this.pit.bodies) {
      if (!b.mixed) continue;
      const n = b.now; const q = b.q;
      b.x = n[0]; b.y = n[1]; b.z = n[2]; q[0] = n[3]; q[1] = n[4]; q[2] = n[5]; q[3] = n[6]; b.squash = n[7];
      b.mixed = false;
    }
  }

  tick(dt) {
    this.remember();
    this.time += dt;
    this.idle += dt;
    const c = this.claw;
    // AUTO CLAW: when the player leaves the stick alone, it picks a prize and goes for it
    if (this.autoOn && this.up.auto && c.phase === 'ready' && c.tx === null && this.idle > 1.5 && !this.input.x && !this.input.z) {
      this.think += dt;
      if (this.think >= RULES.thinkTime / (0.6 + 0.4 * this.up.auto) / this.speedMult()) {
        this.think = 0;
        const t = this.pickTarget();
        if (t) {
          const err = RULES.autoAim[this.up.auto];
          const a = this.rng.next() * Math.PI * 2; const r = err * Math.sqrt(this.rng.next());
          this.aimAt(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r, true, true);
          this.aimUid = t.uid;
        }
      }
    }
    this.stepClaw(dt);
    // prizes on their way in
    for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].at <= this.time) { const q = this.queue.splice(i, 1)[0]; this.spawn(q.id, q.from); }
    this.trickle -= dt;
    if (this.trickle <= 0) {
      this.trickle = this.trickleEvery();
      if (this.inside() < this.trickleCap()) { this.queue.push({ id: this.roll('free'), at: this.time, from: 'free' }); this.stats.free++; }
      else if (this.inside() < RULES.capacity + RULES.overflow && this.holdable() < RULES.trickleNeed) {
        // everything in reach is too heavy for this claw: a light one comes in, whatever the count
        const light = MACHINES[this.machine].prizes.filter((p) => p.rarity === 'C');
        this.queue.push({ id: this.rng.pick(light).id, at: this.time, from: 'free' }); this.stats.free++;
      }
    }
    this.pit.step(dt);
    for (const t of this.pit.thuds) if (t.speed > 3.5) this.events.push({ type: 'thud', uid: t.uid, speed: t.speed });
    for (const b of this.pit.fallen) this.win(b, b.uid !== this.lastHeld);
    if (c.held) this.lastHeld = c.held.uid;
    if (this.fever.left > 0) {
      this.fever.left -= dt;
      if (this.fever.left <= 0) {
        this.fever.left = 0;
        this.stats.bestFever = Math.max(this.stats.bestFever, this.fever.total);
        this.events.push({ type: 'fever_end', paid: this.fever.total });
      }
    }
    this.emaT += dt;
    if (this.emaT >= 5) { this.ema += (this.emaBag / this.emaT - this.ema) * 0.2; this.emaBag = 0; this.emaT = 0; }
  }

  profitPerSec() { return this.ema; }

  // Away pay: a share of what the machine was making, for at most 8 hours. Returns the coins paid.
  applyOffline(seconds) {
    if (!(seconds >= RULES.offlineMin) || !this.up.auto) return 0;
    const rate = (RULES.offlineRate + UPGRADE_BY_ID.offline.per * this.up.offline) * (1 + this.b.offline / 100);
    const paid = this.ema * Math.min(seconds, RULES.offlineCap) * rate;
    if (!(paid > 0)) return 0;
    this.coins += paid; this.lifetime += paid;
    return paid;
  }

  // ---------------------------------------------------------------- saving
  toJSON() {
    const piles = this.piles.map((p) => (p ? p.slice() : null));
    piles[this.machine] = [...this.pit.bodies.map((b) => b.id), ...this.queue.map((q) => q.id)];
    return {
      v: 2, coins: this.coins, lifetime: this.lifetime, time: this.time, up: { ...this.up }, loot: { ...this.loot },
      machine: this.machine, piles, crates: { bought: this.crates.bought.slice(), dryL: this.crates.dryL, dryM: this.crates.dryM },
      fever: this.fever.pts, autoOn: this.autoOn, count: this.count, ended: this.ended, ema: this.ema, stats: JSON.parse(JSON.stringify(this.stats)),
    };
  }

  // Builds a game from saved data; anything missing or broken gets its default.
  static fromJSON(data, seed) {
    const g = new Game(seed);
    if (!data || typeof data !== 'object') return g;
    const num = (v, d) => (Number.isFinite(v) && v >= 0 ? v : d);
    g.coins = num(data.coins, g.coins); g.lifetime = num(data.lifetime, 0); g.time = num(data.time, 0);
    for (const u of UPGRADES) g.up[u.id] = Math.min(u.max, Math.floor(num(data.up && data.up[u.id], 0)));
    for (const p of PRIZES) { const n = Math.floor(num(data.loot && data.loot[p.id], 0)); if (n > 0) g.loot[p.id] = n; }
    const cr = data.crates || {};
    g.crates.bought = MACHINES.map((m, i) => Math.floor(num(cr.bought && cr.bought[i], 0)));
    g.crates.dryL = Math.floor(num(cr.dryL, 0)); g.crates.dryM = Math.floor(num(cr.dryM, 0));
    g.fever.pts = Math.min(RULES.feverNeed - 1, num(data.fever, 0));
    g.autoOn = data.autoOn !== false;
    g.count = Math.floor(num(data.count, 0));
    g.ended = !!data.ended;
    g.ema = num(data.ema, 0);
    const st = data.stats || {};
    for (const k of Object.keys(g.stats)) {
      if (typeof g.stats[k] === 'number') g.stats[k] = num(st[k], 0);
      else if (k === 'biggestId') g.stats[k] = PRIZE_BY_ID[st[k]] ? st[k] : null;
      else for (const kk of Object.keys(g.stats[k])) g.stats[k][kk] = num(st[k] && st[k][kk], 0);
    }
    const okPile = (list, ix) => (Array.isArray(list) ? list.filter((id) => PRIZE_BY_ID[id] && PRIZE_BY_ID[id].tier === ix).slice(0, RULES.capacity) : null);
    g.piles = MACHINES.map((m, i) => okPile(data.piles && data.piles[i], i));
    g.machine = Math.min(g.unlocked() - 1, Math.floor(num(data.machine, 0)));
    g.recalc();
    g.fill(g.piles[g.machine] || g.startPile(g.machine));
    g.piles[g.machine] = null;
    g.events.length = 0;
    return g;
  }
}

export { RANK };
