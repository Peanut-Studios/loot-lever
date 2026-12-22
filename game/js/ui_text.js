// What things do, in plain words and numbers: loot effects, upgrade lines, tooltips.
import {
  SYMBOLS, SYMBOL_BY_ID, WILD, STAGES, RULES, BETS, UPGRADE_BY_ID, RARITIES, RARITY_BY_ID, LUCK_WEIGHT,
  CRATES, LOOT_BY_ID, REGULAR_PER_CRATE, TOTAL_REGULAR, fmt, trim,
} from './data.js';
import { fireChance, copiesFor } from './logic.js';
import { esc, short, mult, pct, oneIn, coin, money } from './ui_dom.js';

const SYM_W = SYMBOLS.reduce((a, s) => a + s.w, 0);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------- loot
// The effect of `loot` at `lv` (1 or more), as one plain sentence.
export function lootEffect(l, lv = 1) {
  const v = l.v * lv;
  switch (l.kind) {
    case 'pay': return `All payouts +${fmt(v)}%`;
    case 'sym': return `${SYMBOL_BY_ID[l.sym].name} pays +${fmt(v)}%`;
    case 'wild': return `WILD lands ${v}% more often`;
    case 'fire': return `FIRE lands ${v}% more often`;
    case 'speed': return `Spins ${v}% faster`;
    case 'pot': return `JACKPOT pot fills ${v}% faster`;
    case 'luck': return `Rare loot ${v}% more likely, legendary and mythic ${v * 2}%`;
    case 'discount': return `Crates cost ${trim((1 - (1 - l.v / 100) ** lv) * 100, 1)}% less`;
    case 'twin': return `${v}% chance of a bonus copy in every crate`;
    case 'offline': return `The machine earns ${v}% more while you are away`;
    case 'fuse': return `A MELTDOWN lasts ${plural(v, 'more spin')}`;
    case 'heat': return `MELTDOWN multiplier +${v}`;
    case 'meltx': return `MELTDOWN multiplier x${l.v + lv - 1}`;
    case 'seventh': return `Every 7th spin pays x${l.v + lv - 1}`;
    case 'refund': return 'A spin that wins nothing gives the bet back';
    case 'wild2': return 'Every WILD counts as 2 symbols';
    case 'mega': return `ALL payouts x${l.v + lv - 1}`;
    default: return '';
  }
}
// "copy 3 of 4 to level 3", or the max level note.
export function copyLine(copies, level) {
  if (level >= RULES.maxLootLevel) return `MAX LEVEL · ${fmt(copies)} copies`;
  return `copy ${copies} of ${copiesFor(level + 1)} to level ${level + 1}`;
}
// 0..1: how far the copies are toward the next level.
export function levelProgress(copies, level) {
  if (level >= RULES.maxLootLevel) return 1;
  const a = copiesFor(level); const b = copiesFor(level + 1);
  return Math.max(0, Math.min(1, (copies - a) / (b - a)));
}

export function lootTip(g, id) {
  const l = LOOT_BY_ID[id];
  const r = RARITY_BY_ID[l.rarity];
  const crate = CRATES[l.tier];
  const head = `<span class="tip-rar" style="color:${r.color}">${r.name}</span> · ${esc(crate.set)}`;
  const copies = g.loot[id] || 0;
  if (!copies) {
    const pool = crate.loot.filter((x) => x.rarity === l.rarity).length;
    const p = g.chances()[l.rarity] / pool;
    return `<b class="tip-h">???</b>${head}<br>Hides in the <u>${esc(crate.name)}</u>.<br>Chance in one crate: <em>${pct(p)}</em> (${oneIn(p)})`;
  }
  const lv = g.level(id);
  const now = lootEffect(l, lv);
  const next = lv < RULES.maxLootLevel ? lootEffect(l, lv + 1) : now;
  return `<b class="tip-h" style="color:${r.color}">${esc(l.name)}</b>${head}<br>`
    + `<span class="tip-row"><i>Lv ${lv}</i><em>${now}</em></span>`
    + (next !== now ? `<span class="tip-row dim"><i>Lv ${lv + 1}</i><span>${next}</span></span>` : '')
    + `<span class="tip-sub">${copyLine(copies, lv)}</span>`
    + `<q>${esc(l.flavor)}</q>`;
}

// ---------------------------------------------------------------- upgrades
// The chance of each rarity with `pts` luck points (the same sum as Game.chances()).
function chancesAt(pts) {
  const out = {};
  let rest = 1;
  for (const r of RARITIES) {
    if (r.id === 'C') continue;
    out[r.id] = r.chance * (1 + LUCK_WEIGHT[r.id] * pts);
    rest -= out[r.id];
  }
  if (rest < 0.1) { const k = 0.9 / (1 - rest); for (const id of Object.keys(out)) out[id] *= k; rest = 0.1; }
  out.C = rest;
  return out;
}

// What the next level of upgrade `u` does: { fx: one short line, more: an extra tooltip line or '' }.
export function upgradeInfo(g, u) {
  const lv = g.up[u.id];
  const max = lv >= u.max;
  const step = (a, b, tail = '') => (max ? `${a}${tail}` : `${a} → ${b}${tail}`);
  switch (u.id) {
    case 'limit': return { fx: step(`Bet limit ${short(BETS[lv])}`, short(BETS[Math.min(lv + 1, u.max)])), more: 'A bigger bet wins bigger, in step.' };
    case 'stage': {
      const a = STAGES[lv]; const b = STAGES[Math.min(lv + 1, u.max)];
      return {
        fx: step(`${a.cols}x${a.rows}`, `${b.cols}x${b.rows}`, ' reels'),
        more: max ? `${a.name}: ${fmt(a.rows ** a.cols)} ways.` : `${b.name}: ${fmt(b.rows ** b.cols)} ways to win, and it returns x${trim(b.rtp)} instead of x${trim(a.rtp)}.`,
      };
    }
    case 'auto': return { fx: 'The lever pulls itself', more: 'Also needed to earn while you are away.' };
    case 'speed': {
      const t = (n) => Math.max(RULES.minSpinTime, (RULES.spinTime * (1 - u.per) ** n) / (1 + g.b.speed / 100));
      const fast = t(lv) <= RULES.minSpinTime + 1e-9;
      return { fx: max || fast ? `Spin ${t(lv).toFixed(2)}s${fast ? ' (fastest)' : ''}` : `Spin ${t(lv).toFixed(2)}s → ${t(lv + 1).toFixed(2)}s`, more: `No spin is shorter than ${RULES.minSpinTime}s.` };
    }
    case 'juice': return { fx: max ? `All payouts ${mult(u.per ** lv)}` : `All payouts x${trim(u.per)}`, more: `From this upgrade so far: ${mult(u.per ** lv)}.` };
    case 'wild': {
      const p = (n) => { const w = (WILD.w + n * u.per) * (1 + g.b.wild / 100); return w / (SYM_W + w + g.fireW); };
      return { fx: step(`WILD cells ${pct(p(lv))}`, pct(p(lv + 1))), more: 'The share of cells on reels 2 and up that land WILD.' };
    }
    case 'fire': {
      const w = (n) => g.stage.fire * (1 + n * u.per) * (1 + g.b.fire / 100);
      const p = (n) => w(n) / (SYM_W + g.wildW + w(n));
      const m = (n) => oneIn(fireChance(g.stage, g.wildW, w(n)));
      return { fx: step(`FIRE cells ${pct(p(lv))}`, pct(p(lv + 1))), more: max ? `A MELTDOWN starts ${m(lv)} spins.` : `A MELTDOWN starts ${m(lv)} spins now, ${m(lv + 1)} after.` };
    }
    case 'fuse': return { fx: step(`Meltdown ${g.meltSpins()}`, g.meltSpins() + u.per, ' spins'), more: '' };
    case 'heat': return { fx: step(`Meltdown ${mult(g.meltMult())}`, mult((RULES.meltMult + (lv + 1) * u.per + g.b.heat) * g.b.meltx)), more: 'Every win of a MELTDOWN is multiplied by it.' };
    case 'pot': {
      const f = (n) => `${trim(RULES.potFeed * (1 + n * u.per + g.b.pot / 100) * 100, 1)}%`;
      return { fx: step(`Pot feed ${f(lv)}`, f(lv + 1)), more: 'The share of every bet that goes into the JACKPOT pot.' };
    }
    case 'luck': {
      const base = g.b.luck / 5;
      const a = chancesAt(base + lv * u.per); const b = chancesAt(base + (lv + 1) * u.per);
      const row = (id) => `<span class="tip-row"><i style="color:${RARITY_BY_ID[id].color}">${RARITY_BY_ID[id].name}</i><span>${max ? pct(a[id]) : `${pct(a[id])} → ${pct(b[id])}`}</span></span>`;
      return { fx: step(`Legendary ${pct(a.L)}`, pct(b.L)), more: `The chance of one crate:${['R', 'E', 'L', 'M'].map(row).join('')}` };
    }
    case 'bulk': return { fx: lv === 0 ? 'Open 10 crates at once' : lv === 1 ? 'Open 100 crates at once' : 'Opens 1, 10 or 100', more: 'Every crate is still rolled one by one.' };
    case 'offline': {
      const r = (n) => `${Math.round((RULES.offlineRate + n * u.per) * 100)}%`;
      return { fx: step(`Away pay ${r(lv)}`, r(lv + 1)), more: `The share of the machine's rate it earns while the game is closed, up to ${RULES.offlineCap / 3600} hours. Needs AUTO SPIN.` };
    }
    default: return { fx: u.desc, more: '' };
  }
}
export function upgradeTip(g, id) {
  const u = UPGRADE_BY_ID[id];
  const lv = g.up[id];
  const info = upgradeInfo(g, u);
  const cost = g.upgradeCost(id);
  return `<b class="tip-h">${u.name}</b><span class="tip-rar">${lv >= u.max ? 'MAX LEVEL' : `Level ${lv} of ${u.max}`}</span><br>${esc(u.desc)}`
    + `<span class="tip-row"><i>${lv >= u.max ? 'Now' : 'Next'}</i><em>${info.fx}</em></span>`
    + (info.more ? `<span class="tip-sub">${info.more}</span>` : '')
    + (lv >= u.max ? '' : `<span class="tip-cost">${coin}${fmt(cost)}${g.coins >= cost ? '' : ` <i>(${fmt(cost - g.coins)} to go)</i>`}</span>`);
}

// ---------------------------------------------------------------- crates
export function setLabel(kind) { return kind === 'full' ? `FULL SET x${RULES.setFullMult}` : kind === 'set' ? `SET x${RULES.setSmallMult}` : ''; }

export function crateTip(g, t) {
  const c = CRATES[t];
  if (!g.crateUnlocked(t)) {
    const prev = CRATES[t - 1];
    return `<b class="tip-h">${c.name}</b><span class="tip-rar">LOCKED</span><br>Collect <em>${RULES.unlockNeed} different loot</em> from the <u>${prev.name}</u> to unlock it (${Math.min(g.distinct(t - 1), RULES.unlockNeed)} of ${RULES.unlockNeed}).<br>Inside: the ${REGULAR_PER_CRATE + 1} loot of ${esc(c.set)}.`;
  }
  const ch = g.chances();
  const st = g.crates[c.id];
  const rows = RARITIES.map((r) => `<span class="tip-row"><i style="color:${r.color}">${r.name}</i><span><em>${pct(ch[r.id])}</em>${ch[r.id] < 0.05 ? ` · ${oneIn(ch[r.id])}` : ''}</span></span>`).join('');
  const n = g.distinct(t);
  const kind = g.setOf(t);
  const setLine = kind === 'full' ? `<em>FULL SET: all payouts x${RULES.setFullMult}</em>`
    : kind === 'set' ? `<em>SET: all payouts x${RULES.setSmallMult}</em>. All ${REGULAR_PER_CRATE}: x${RULES.setFullMult}`
      : `${RULES.setSmall} different: payouts x${RULES.setSmallMult}. All ${REGULAR_PER_CRATE}: x${RULES.setFullMult}`;
  return `<b class="tip-h">${c.name}</b><span class="tip-rar">${esc(c.set)} · ${n} of ${REGULAR_PER_CRATE}</span><br>${setLine}`
    + `<span class="tip-sep">ODDS OF ONE CRATE</span>${rows}`
    + `<span class="tip-sub">A LEGENDARY is certain in ${plural(Math.max(1, RULES.legendPity - st.dryL), 'more crate')}, a MYTHIC in ${fmt(Math.max(1, RULES.mythicPity - st.dryM))}.</span>`
    + `<span class="tip-sub">Opened: ${fmt(st.bought)}. Next one: ${fmt(g.cratePrice(t, 1))} coins.</span>`;
}

// ---------------------------------------------------------------- top bar
// What the whole collection does now, as short chips: [{ label, value, tip }]
export function collectionSummary(g) {
  const b = g.b;
  const out = [];
  const all = b.sets * b.mega * (1 + b.pay / 100);
  out.push({ label: 'ALL PAYOUTS', value: mult(all), hot: true, tip: `<b class="tip-h">ALL PAYOUTS ${mult(all)}</b><span class="tip-row"><i>Sets</i><em>${mult(b.sets)}</em></span><span class="tip-row"><i>Mythics, The Milky Way</i><em>${mult(b.mega)}</em></span><span class="tip-row"><i>Other loot</i><em>+${fmt(b.pay)}%</em></span>` });
  const sets = CRATES.map((_, t) => g.setOf(t));
  const nSet = sets.filter((s) => s === 'set').length; const nFull = sets.filter((s) => s === 'full').length;
  out.push({ label: 'SETS', value: [nSet ? `${nSet} SET${nSet > 1 ? 'S' : ''}` : '', nFull ? `${nFull} FULL` : ''].filter(Boolean).join(' · ') || 'NONE YET', tip: `${RULES.setSmall} different loot of a crate: x${RULES.setSmallMult}. All ${REGULAR_PER_CRATE}: x${RULES.setFullMult}.` });
  if (b.speed) out.push({ label: 'SPEED', value: `+${b.speed}%` });
  if (b.luck) out.push({ label: 'RARE LOOT', value: `+${b.luck}%` });
  if (b.discount < 1) out.push({ label: 'CRATES', value: `-${trim((1 - b.discount) * 100, 1)}%` });
  if (b.twin) out.push({ label: 'BONUS COPY', value: `${b.twin}%` });
  if (b.wild) out.push({ label: 'WILD', value: `+${b.wild}%` });
  if (b.fire) out.push({ label: 'FIRE', value: `+${b.fire}%` });
  if (b.pot) out.push({ label: 'POT', value: `+${b.pot}%` });
  if (b.offline) out.push({ label: 'AWAY PAY', value: `+${b.offline}%` });
  return out;
}

export function lootChipTip(g) {
  const myth = CRATES.reduce((n, c) => n + (g.owned(c.loot[c.loot.length - 1].id) ? 1 : 0), 0);
  const b = g.b;
  return `<b class="tip-h">YOUR LOOT</b><span class="tip-rar">click to open the collection</span><br>`
    + `<span class="tip-row"><i>Regular loot</i><em>${g.distinctAll()} of ${TOTAL_REGULAR}</em></span>`
    + `<span class="tip-row"><i>Mythics</i><em>${myth} of ${CRATES.length}</em></span>`
    + `<span class="tip-row"><i>All payouts</i><em>${mult(b.sets * b.mega * (1 + b.pay / 100))}</em></span>`;
}

export function machineTip(g) {
  const s = g.stage;
  return `<b class="tip-h">${s.name}</b><span class="tip-rar">${s.cols} reels x ${s.rows} ${s.rows === 1 ? 'row' : 'rows'}</span><br>`
    + `${s.rows === 1 ? 'One line.' : `${fmt(s.rows ** s.cols)} ways to win.`} A run of ${s.minRun} or more reels from the left pays.`
    + `<span class="tip-row"><i>Average return</i><em>${mult(g.ev())} the bet</em></span>`
    + `<span class="tip-row"><i>One spin</i><em>${g.spinTime().toFixed(2)}s</em></span>`
    + `<span class="tip-row"><i>MELTDOWN</i><em>${oneIn(g.meltChance())} spins</em></span>`
    + `<span class="tip-row"><i>JACKPOT pot</i><em>${money(g.pot)}</em></span>`;
}
