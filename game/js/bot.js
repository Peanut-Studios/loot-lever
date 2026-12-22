// The playtest bot: plays the real game through the same calls the page makes.
// Before AUTO CLAW it aims the claw itself (like a player clicking a prize); after that it lets
// the claw play and only shops. Used by tests/playtest.mjs, tools/balance.mjs and the smoke test.

import { UPGRADES, MACHINES, RULES, RARITIES, REGULAR_PER_MACHINE } from './data.js';

export class Bot {
  constructor({ crates = true } = {}) { this.crates = crates; this.wait = 0; }

  // What the prizes of one crate pay over the free prizes they push out of the machine.
  crateGain(g) {
    const m = MACHINES[g.machine];
    const crate = g.chances('crate'); const free = g.chances('free');
    let gain = 0;
    for (const r of RARITIES) gain += (crate[r.id] - free[r.id]) * r.value;
    return gain * m.value * g.payMult(g.machine) * RULES.crateSize;
  }

  // What to do now, or null to wait: { type: 'aim', x, z } | 'upgrade' id | 'crate' n | 'machine' ix | 'auto'.
  decide(g) {
    if (g.up.auto && !g.autoOn) return { type: 'auto' };
    // the newest machine pays best: play there. With every machine open and its set full, go back for what is missing.
    let want = g.unlocked() - 1;
    if (want === MACHINES.length - 1 && g.setOf(want) >= REGULAR_PER_MACHINE) {
      for (let i = 0; i < MACHINES.length; i++) if (g.setOf(i) < REGULAR_PER_MACHINE) { want = i; break; }
    }
    if (g.machine !== want && g.canSwitch(want)) return { type: 'machine', ix: want };
    if (g.canBuy('machine')) return { type: 'upgrade', id: 'machine' };
    // cheapest upgrade that is worth having (bulk and away pay do nothing for a bot)
    let pick = null; let cost = Infinity;
    for (const u of UPGRADES) {
      if (u.id === 'machine' || u.id === 'bulk' || u.id === 'offline') continue;
      if (!g.canBuy(u.id)) continue;
      const c = g.upgradeCost(u.id);
      if (c < cost) { cost = c; pick = u.id; }
    }
    // saving for the next machine: do not spend more than a third of the coins on anything else
    const next = g.up.machine + 1 < MACHINES.length && g.setOf(g.up.machine) >= RULES.setNeed ? g.upgradeCost('machine') : Infinity;
    const budget = next < Infinity && g.coins > next * 0.3 ? g.coins * 0.34 : g.coins;
    // crates are for the prizes the machine is still missing; with the set full, only while they pay for themselves
    let crate = this.crates && g.canCrate(1) ? g.cratePrice(1) : Infinity;
    if (g.setOf(g.machine) >= REGULAR_PER_MACHINE && crate > this.crateGain(g)) crate = Infinity;
    if (pick && cost <= budget && cost <= crate * 3) return { type: 'upgrade', id: pick };
    if (crate <= budget) return { type: 'crate', n: 1 };
    if (pick && cost <= budget) return { type: 'upgrade', id: pick };
    if (!g.up.auto && g.claw.phase === 'ready' && g.claw.tx === null) {
      const t = g.pickTarget();
      if (t) return { type: 'aim', x: t.x, z: t.z };
    }
    return null;
  }
}

// Runs a bot action through the rules. Returns true when it did something.
export function act(g, a) {
  if (!a) return false;
  if (a.type === 'aim') return g.aimAt(a.x, a.z, true, false);
  if (a.type === 'auto') return g.toggleAuto();
  if (a.type === 'upgrade') return g.buyUpgrade(a.id);
  if (a.type === 'crate') return g.buyCrate(a.n || 1);
  if (a.type === 'machine') return g.setMachine(a.ix);
  return false;
}

// Plays `g` until the ending or `maxSeconds` of game time. The bot acts at most `perSec` times a second.
export function playOut(g, bot, maxSeconds, { dt = 0.1, perSec = 3, onEvent = null } = {}) {
  let next = 0;
  while (!g.ended && g.time < maxSeconds) {
    if (g.time >= next) {
      const a = bot.decide(g);
      if (a && act(g, a)) next = g.time + 1 / perSec;
    }
    g.step(dt);
    if (onEvent) for (const e of g.events) onEvent(e, g);
    g.events.length = 0;
  }
  return g;
}
