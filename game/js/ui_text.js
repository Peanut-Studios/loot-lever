// What things do, in plain words and numbers: prize effects, upgrade lines and the tooltips.
import {
  RULES, UPGRADE_BY_ID, RARITIES, RARITY_BY_ID, LUCK_WEIGHT, MACHINES, PRIZES, PRIZE_BY_ID, REGULAR_PER_MACHINE,
  prizeWeight, fmt, trim,
} from './data.js';
import { copiesFor } from './logic.js';
import { esc, coin, nice, money, price, mult, pct, oneIn } from './ui_dom.js';

const num = (n) => (n < 100 ? trim(n, n < 10 ? 2 : 1) : fmt(n));
const row = (label, value, c = '') => `<span class="tip-row ${c}"><i>${label}</i><em>${value}</em></span>`;
export const HOLD = {
  solid: { word: 'SOLID', text: 'Holds even when the grab is off centre.' },
  tricky: { word: 'TRICKY', text: 'Holds only when the claw comes down right on the middle.' },
  heavy: { word: 'HEAVY', text: 'Too heavy for this claw: it will slide out. IRON GRIP fixes that.' },
};

// ---------------------------------------------------------------- prizes
// The effect of owning `p` at level `lv` (1 or more), as one short line. logic.js recalc() is the truth.
export function effectText(p, lv = 1) {
  lv = Math.max(1, lv);
  const n = trim(p.v * lv, 1);
  switch (p.kind) {
    case 'pay': return `All prizes pay +${n}%`;
    case 'own': return `${nice(MACHINES[p.tier].name)} prizes pay +${n}%`;
    case 'grip': return `Claw grip +${n}%`;
    case 'speed': return `The claw is ${n}% faster`;
    case 'luck': return `Luck +${n}: legendaries ${trim(p.v * lv * LUCK_WEIGHT.L * 100, 1)}% more likely`;
    case 'discount': return `Crates cost ${n}% less`;
    case 'fever': return `FEVER fills ${n}% faster`;
    case 'offline': return `Away pay +${n}%`;
    case 'twin': return `${n}% chance a prize pays twice`;
    case 'wide': return `The claw is ${n}% wider`;
    case 'magnet': return `Prizes lean into the claw: every grab ${Math.round((p.v + lv / 20) * 100)}% better centred`;
    case 'tenth': return `Every 10th prize pays x${p.v + lv - 1}`;
    case 'refund': return `${p.v + 2 * (lv - 1)}% chance a crate is on the house`;
    case 'feverx': return `FEVER multiplier +${p.v + lv - 1}`;
    case 'mega': return `ALL prizes pay x${p.v + lv - 1}`;
    default: return '';
  }
}
// "3 of 4 copies to level 3", or the max level note.
export function copyLine(copies, level) {
  if (level >= RULES.maxLootLevel) return `Max level · ${fmt(copies)} copies`;
  return `${copies} of ${copiesFor(level + 1)} copies to level ${level + 1}`;
}
// 0..1: how far the copies are toward the next level.
export function levelProgress(copies, level) {
  if (level >= RULES.maxLootLevel) return 1;
  const a = copiesFor(level); const b = copiesFor(level + 1);
  return Math.max(0, Math.min(1, (copies - a) / (b - a)));
}
export const setLabel = (n) => (n >= REGULAR_PER_MACHINE ? `FULL SET x${trim(RULES.fullMult)}` : n >= RULES.setNeed ? `SET x${trim(RULES.setMult)}` : '');
// Where a prize you do not own comes from.
export const sourceLine = (p) => (RARITY_BY_ID[p.rarity].free > 0 ? 'Falls in for free, and comes in crates' : 'Only comes out of crates');

// The tooltip of a prize: on a collection card, or (`inPit`) of one lying in the machine.
export function prizeTip(g, id, inPit = false) {
  const p = PRIZE_BY_ID[id];
  const r = RARITY_BY_ID[p.rarity];
  const m = MACHINES[p.tier];
  const copies = g.loot[id] || 0;
  const lv = g.level(id);
  const head = `<span class="tip-rar" style="color:${r.color}">${r.name}</span><span class="tip-rar">&nbsp;·&nbsp;${m.name}</span><br>`;
  if (!copies && !inPit) {
    const one = g.chances('crate')[p.rarity] / m.prizes.filter((x) => x.rarity === p.rarity).length;
    return `<b class="tip-h">???</b>${head}${sourceLine(p)}.${row('One crate prize is this', `${pct(one)} · ${oneIn(one)}`)}`;
  }
  const hold = g.holdWord(p);
  let out = `<b class="tip-h" style="color:${r.color}">${esc(p.name)}</b>${head}`
    + row('Pays', `${coin}${money(g.valueOf(p))}`)
    + row('For this claw', `<span class="hold-${hold}">${HOLD[hold].word}</span>`)
    + row('Weighs', `${num(prizeWeight(p))} · your grip ${num(g.grip())}`, 'dim');
  if (!copies) return `${out}<span class="tip-sep">NOT IN YOUR COLLECTION YET</span>${row('Owning it', effectText(p, 1))}<q>${esc(p.flavor)}</q>`;
  out += `<span class="tip-sep">YOURS: LEVEL ${lv} · ${copyLine(copies, lv).toUpperCase()}</span>${row(`Lv ${lv}`, effectText(p, lv))}`;
  if (lv < RULES.maxLootLevel) out += row(`Lv ${lv + 1}`, effectText(p, lv + 1), 'dim');
  return `${out}<q>${esc(p.flavor)}</q>`;
}

// ---------------------------------------------------------------- upgrades
// The chance of each rarity with `pts` luck points (the same sum as Game.chances()).
function chancesAt(pts, key = 'chance') {
  const out = {};
  let rare = 0;
  for (const r of RARITIES) if (r.id !== 'C') { out[r.id] = r[key] * (1 + LUCK_WEIGHT[r.id] * pts); rare += out[r.id]; }
  if (rare > 0.9) { for (const id of Object.keys(out)) out[id] *= 0.9 / rare; rare = 0.9; }
  out.C = 1 - rare;
  return out;
}
// Why the next machine is still locked, as one line ('' when only coins are missing).
export function lockLine(g, long = true) {
  const why = g.blocked('machine');
  const at = g.up.machine;
  if (why === 'set') {
    return long ? `Needs ${RULES.setNeed} of ${REGULAR_PER_MACHINE} ${nice(MACHINES[at].name)} prizes (${g.setOf(at)}/${RULES.setNeed})`
      : `Needs ${RULES.setNeed} of ${REGULAR_PER_MACHINE} prizes (${g.setOf(at)}/${RULES.setNeed})`;
  }
  if (why === 'grip') return `Needs IRON GRIP level ${g.gripNeeded(at + 1)}`;
  return '';
}

// What the next level of upgrade `u` does: { fx: one short line, more: an extra tooltip line or '' }.
export function upgradeInfo(g, u) {
  const lv = g.up[u.id];
  const max = lv >= u.max;
  const step = (a, b) => (max ? `${a}` : `${a} → ${b}`);
  switch (u.id) {
    case 'grip': {
      const f = (n) => RULES.grip * u.per ** n * (1 + g.b.grip / 100);
      const solid = RULES.holdBase + (1 - RULES.holdBase) * 0.55;
      return { fx: `Grip ${step(num(f(lv)), num(f(lv + 1)))}`, more: `SOLID up to a weight of ${num(f(lv) * solid)}${max ? '' : ` (next: ${num(f(lv + 1) * solid)})`}. The prizes of each new machine weigh 3 times more.` };
    }
    case 'machine': {
      if (max) return { fx: 'All 6 machines are open', more: '' };
      const a = MACHINES[lv]; const b = MACHINES[lv + 1];
      return { fx: lockLine(g) || `Opens ${nice(b.name)}`, more: `${b.prizes.length} new prizes that pay ${fmt(b.value / a.value)} times more and weigh ${trim(b.weight / a.weight)} times more.` };
    }
    case 'auto': {
      const cm = (n) => Math.round(RULES.autoAim[n] * 100);
      const more = 'It goes for the prize worth the most that it can hold, and new prizes first. Also needed for away pay.';
      if (lv === 0) return { fx: 'The claw plays by itself', more };
      return { fx: `Aims off by ${step(`${cm(lv)} cm`, `${cm(lv + 1)} cm`)}`, more: `${more} Every level also thinks faster.` };
    }
    case 'speed': return { fx: `Speed ${step(mult(1 + u.per * lv), mult(1 + u.per * (lv + 1)))}`, more: 'The rail, the winch and the fingers.' };
    case 'value': return { fx: `Prizes pay ${step(mult(u.per ** lv), mult(u.per ** (lv + 1)))}`, more: '' };
    case 'restock': {
      const t = (n) => `${trim(RULES.trickleEvery * u.per ** n, 1)}s`;
      const cap = (n) => RULES.trickleCap + 2 * n;
      return { fx: `Free one every ${step(t(lv), t(lv + 1))}`, more: `He keeps going until ${cap(lv)} prizes are inside${max ? '' : ` (next: ${cap(lv + 1)})`}.` };
    }
    case 'wide': return { fx: `Claw width ${step(`+${Math.round(u.per * lv * 100)}%`, `+${Math.round(u.per * (lv + 1) * 100)}%`)}`, more: 'A wider claw catches prizes further from its middle.' };
    case 'steady': {
      const k = (n) => `${Math.round((1 - u.per * n * 0.6) * 100)}%`;
      return { fx: `Swing ${step(k(lv), k(lv + 1))}`, more: 'The claw swings less when the rail brakes, and settles faster. A swinging claw holds worse.' };
    }
    case 'luck': {
      const a = chancesAt(g.luckPoints()); const b = chancesAt(g.luckPoints() + u.per);
      const rows = ['R', 'E', 'L', 'M'].map((id) => row(`<span style="color:${RARITY_BY_ID[id].color}">${RARITY_BY_ID[id].name}</span>`, max ? pct(a[id]) : `${pct(a[id])} → ${pct(b[id])}`)).join('');
      return { fx: `Legendary ${step(pct(a.L), pct(b.L))}`, more: `The chance of one crate prize:${rows}` };
    }
    case 'fever': {
      const f = (n) => `${RULES.feverTime + 2 * n}s ${mult(RULES.feverMult + 0.5 * n + g.b.feverx)}`;
      return { fx: step(f(lv), f(lv + 1)), more: 'How long a FEVER lasts and what it multiplies every prize by.' };
    }
    case 'bulk': return { fx: max ? 'Buys 1 or 3 crates' : 'Buy 3 crates at once', more: 'Fifteen prizes in one go. The machine must have room for them.' };
    case 'offline': {
      const r = (n) => pct((RULES.offlineRate + u.per * n) * (1 + g.b.offline / 100));
      return { fx: `Away pay ${step(r(lv), r(lv + 1))}`, more: `The share of what the machine was making that it pays while the game is closed, for up to ${RULES.offlineCap / 3600} hours. Needs AUTO CLAW.` };
    }
    default: return { fx: u.text, more: '' };
  }
}
export function upgradeTip(g, id) {
  const u = UPGRADE_BY_ID[id];
  const lv = g.up[id];
  const max = lv >= u.max;
  const info = upgradeInfo(g, u);
  const cost = g.upgradeCost(id);
  return `<b class="tip-h">${u.name}</b><span class="tip-rar">${max ? 'MAX LEVEL' : `Level ${lv} of ${u.max}`}</span><br>`
    + row(max ? 'Now' : 'Next', info.fx)
    + (info.more ? `<span class="tip-sub">${info.more}</span>` : '')
    + (max ? '' : `<span class="tip-cost">${coin}${price(cost)}${g.coins >= cost ? '' : ` <i>(${price(cost - g.coins)} to go)</i>`}</span>`);
}

// ---------------------------------------------------------------- machines and crates
export function machineTip(g, ix) {
  const m = MACHINES[ix];
  const open = ix < g.unlocked();
  const n = g.setOf(ix);
  let out = `<b class="tip-h">${m.name}</b><span class="tip-rar">${esc(m.series)} · machine ${ix + 1} of ${MACHINES.length}</span><br>`
    + row('Prizes pay', `${mult(m.value)} the first machine`) + row('Prizes weigh', mult(m.weight));
  if (open) {
    out += `<span class="tip-sep">YOUR SET: ${n} OF ${REGULAR_PER_MACHINE}</span>`
      + row(`${RULES.setNeed} different`, `all prizes pay x${trim(RULES.setMult)}`, n >= RULES.setNeed ? '' : 'dim')
      + row(`All ${REGULAR_PER_MACHINE}`, `x${trim(RULES.fullMult)} instead`, n >= REGULAR_PER_MACHINE ? '' : 'dim')
      + `<span class="tip-sub">${ix === g.machine ? 'You are playing here.' : 'Click to walk over. Every machine keeps its pile.'}</span>`;
  } else if (ix === g.unlocked()) {
    const prev = MACHINES[ix - 1];
    const need = g.gripNeeded(ix);
    const tick = (ok) => (ok ? '<u>✓</u>' : '✗');
    out += '<span class="tip-sep">TO OPEN IT</span>'
      + row(`${tick(g.setOf(ix - 1) >= RULES.setNeed)} ${RULES.setNeed} of ${REGULAR_PER_MACHINE} ${nice(prev.name)} prizes`, `${Math.min(g.setOf(ix - 1), RULES.setNeed)}/${RULES.setNeed}`)
      + row(`${tick(g.up.grip >= need)} IRON GRIP level ${need}`, `now ${g.up.grip}`)
      + row(`${tick(g.coins >= m.cost)} Coins`, `${coin}${price(m.cost)}`);
  } else out += `<span class="tip-sub">Opens after ${nice(MACHINES[ix - 1].name)}, for ${price(m.cost)} coins.</span>`;
  return out;
}
export function pityTip(g) {
  const left = (dry, cap) => fmt(Math.max(1, cap - dry));
  return '<b class="tip-h">ONE CRATE PRIZE</b><span class="tip-rar">every prize is rolled by itself</span><br>'
    + 'These are the chances of each of the 5 prizes in a crate. Luck moves them; nothing else does.'
    + `<span class="tip-sep">AND ON TOP OF THE ODDS</span>A LEGENDARY is certain within <em>${left(g.crates.dryL, RULES.legendPity)}</em> more crate prizes, a MYTHIC within <em>${left(g.crates.dryM, RULES.mythicPity)}</em>.`;
}
export function fillTip(g) {
  return `<b class="tip-h">${g.inside()} OF ${RULES.capacity} PRIZES</b><br>A crate needs room for its ${RULES.crateSize} prizes.`
    + `<span class="tip-sub">The PRIZE GUY drops a free one every ${trim(g.trickleEvery(), 1)}s while fewer than ${g.trickleCap()} are inside.</span>`;
}
export function feverTip(g) {
  return '<b class="tip-h">FEVER</b><br>Every prize you win fills the meter; rarer ones fill more.'
    + row('When it is full', `${g.feverTime()}s of ${mult(g.feverMult())} pay`)
    + '<span class="tip-sub">Plus a stronger, faster claw and a rain of free prizes.</span>';
}
export const holdTip = () => `<b class="tip-h">CAN THE CLAW HOLD IT?</b>${Object.entries(HOLD).map(([k, h]) => `<span class="tip-row wrap"><i class="hold-${k}">${h.word}</i><span>${h.text}</span></span>`).join('')}`;

// ---------------------------------------------------------------- the whole collection
export const mythicsOwned = (g) => PRIZES.reduce((n, p) => n + (p.rarity === 'M' && g.owned(p.id) ? 1 : 0), 0);
// What all owned prizes add up to, as short chips: [{ label, value, hot }]
export function collectionSummary(g) {
  const b = g.b;
  const out = [{ label: 'ALL PRIZES PAY', value: mult(b.sets * b.mega * (1 + b.pay / 100)), hot: true }];
  const add = (on, label, value) => { if (on) out.push({ label, value }); };
  add(b.sets > 1, 'FROM SETS', mult(b.sets));
  add(b.grip, 'GRIP', `+${trim(b.grip, 1)}%`);
  add(b.speed, 'SPEED', `+${trim(b.speed, 1)}%`);
  add(b.wide, 'CLAW WIDTH', `+${trim(b.wide, 1)}%`);
  add(b.luck, 'LUCK', `+${trim(b.luck, 1)}`);
  add(b.discount, 'CRATES', `-${trim(b.discount, 1)}%`);
  add(b.refund, 'FREE CRATE', `${trim(b.refund, 1)}%`);
  add(b.twin, 'PAYS TWICE', `${trim(b.twin, 1)}%`);
  add(b.tenth > 1, 'EVERY 10TH', mult(b.tenth));
  add(b.fever, 'FEVER FILL', `+${trim(b.fever, 1)}%`);
  add(b.feverx, 'FEVER', `+x${trim(b.feverx)}`);
  add(b.magnet, 'MAGNET', `+${Math.round(b.magnet * 100)}%`);
  add(b.offline, 'AWAY PAY', `+${trim(b.offline, 1)}%`);
  return out;
}
export function lootChipTip(g) {
  const b = g.b;
  return '<b class="tip-h">YOUR PRIZES</b><span class="tip-rar">click to open the collection</span><br>'
    + row('Regular prizes', `${g.distinct()} of ${PRIZES.length - MACHINES.length}`)
    + row('Mythics', `${mythicsOwned(g)} of ${MACHINES.length}`)
    + row('All prizes pay', mult(b.sets * b.mega * (1 + b.pay / 100)));
}
export function coinsTip(g) {
  return '<b class="tip-h">COINS</b><span class="tip-rar">play money</span><br>'
    + row('Won so far', money(g.lifetime)) + row('Biggest prize', money(g.stats.biggest));
}
export function rateTip(g) {
  return `<b class="tip-h">COINS PER SECOND</b><br>What the machine has been paying lately.${g.up.auto ? '' : '<span class="tip-sub">AUTO CLAW keeps it going while you watch.</span>'}`;
}
