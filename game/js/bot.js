// The playtest bot. It plays the real game through the same actions the page offers:
// pull the lever, pick the bet, buy upgrades, open crates. It plays like a steady
// player: it buys the cheapest useful thing it can afford and never stops spinning.
// decide(game) returns one action or null:
//   { type: 'spin' } | { type: 'auto' } | { type: 'bet', ix } | { type: 'upgrade', id } | { type: 'crate', tier, n }
import { UPGRADES, CRATES, REGULAR_PER_CRATE } from './data.js';

export class Bot {
  // opts.crates = false: a bot that never opens a crate (the playtest proves loot matters).
  constructor(opts = {}) { this.opts = { crates: true, ...opts }; }

  decide(g) {
    if (g.up.auto > 0 && !g.autoOn) return { type: 'auto' };
    if (g.betIx !== g.up.limit) return { type: 'bet', ix: g.up.limit };
    const buy = this.shop(g);
    if (buy) return buy;
    if (!g.spin && !g.wantsAuto()) return { type: 'spin' };
    return null;
  }

  // The cheapest affordable purchase that helps, keeping a few bets in hand.
  shop(g) {
    // Before AUTO SPIN it saves up: only small buys until the lever pulls itself.
    const saving = g.up.auto === 0;
    if (saving && g.canBuy('auto')) return { type: 'upgrade', id: 'auto' };
    const spare = saving ? g.coins * 0.35 : g.coins - g.bet() * 4;
    let best = null;
    for (const u of UPGRADES) {
      if (g.up[u.id] >= u.max) continue;
      if (u.id === 'bulk' || u.id === 'offline') continue; // comfort, not speed
      const cost = g.upgradeCost(u.id);
      if (cost <= spare && (!best || cost < best.cost)) best = { cost, act: { type: 'upgrade', id: u.id } };
    }
    if (this.opts.crates) {
      for (let t = 0; t < CRATES.length; t++) {
        if (!g.crateUnlocked(t) || g.distinct(t) >= REGULAR_PER_CRATE) continue;
        const cost = g.cratePrice(t, 1);
        if (cost <= spare && (!best || cost < best.cost)) best = { cost, act: { type: 'crate', tier: t, n: 1 } };
      }
    }
    return best ? best.act : null;
  }
}

// Carries out a bot action on a game (Node runs; the browser test clicks the page instead).
export function act(g, a) {
  if (!a) return false;
  if (a.type === 'spin') return g.pull();
  if (a.type === 'auto') return g.toggleAuto(true);
  if (a.type === 'bet') return g.setBet(a.ix) === a.ix;
  if (a.type === 'upgrade') return g.buyUpgrade(a.id);
  if (a.type === 'crate') return !!g.openCrates(a.tier, a.n);
  return false;
}

// Plays `g` until the ending or `maxSeconds`. Returns a timeline of what happened when.
export function playOut(g, bot, maxSeconds, { dt = 0.1, clicksPerSec = 4, onEvent = null } = {}) {
  const log = [];
  let nextAct = 0;
  while (g.time < maxSeconds && !g.ended) {
    if (g.time >= nextAct) {
      for (let i = 0; i < 6; i++) { // a person does a few things per quarter second
        const a = bot.decide(g);
        if (!a || !act(g, a)) break;
        if (a.type === 'spin') break;
      }
      nextAct = g.time + 1 / clicksPerSec;
    }
    g.step(dt);
    for (const ev of g.events) {
      if (ev.type === 'stage' || ev.type === 'set' || ev.type === 'crate_unlock' || ev.type === 'ending' || (ev.type === 'upgrade' && ev.id === 'auto')) log.push({ t: g.time, ...ev });
      if (onEvent) onEvent(ev);
    }
    g.events.length = 0;
  }
  return log;
}
