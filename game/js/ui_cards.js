// Prize cards: the collection (6 machines x 12 cards, built once and patched in place while the game
// plays on behind it) and the big card of the new-prize reveal.
import { MACHINES, PRIZES, PRIZE_BY_ID, RARITY_BY_ID, RULES, REGULAR_PER_MACHINE, trim } from './data.js';
import { copiesFor } from './logic.js';
import { $, $$, esc, text, cls, css, sprite, prizeImg, mult } from './ui_dom.js';
import { effectText, levelProgress, setLabel, sourceLine, collectionSummary } from './ui_text.js';

const foil = (rarity) => (rarity === 'M' ? ' foil myth' : rarity === 'L' ? ' foil' : '');

// ---------------------------------------------------------------- the collection
function card(p) {
  const r = RARITY_BY_ID[p.rarity];
  return `<div class="pcard r-${p.rarity}${foil(p.rarity)}${p.name.length > 15 ? ' long' : ''}" data-card="${p.id}" data-tip="@prize:${p.id}">`
    + `<span class="pc-rar">${r.name}</span>`
    + `<div class="pc-pic">${prizeImg(p.id)}<b class="pc-q">?</b></div>`
    + '<b class="pc-name"></b>'
    + '<div class="pc-lv"><span class="pc-lvn"></span><i class="bar"><i></i></i><span class="pc-cop"></span></div>'
    + '<p class="pc-fx"></p></div>';
}
function patchCard(el, g, p) {
  const copies = g.loot[p.id] || 0;
  const lv = g.level(p.id);
  const max = lv >= RULES.maxLootLevel;
  const parts = el.__p || (el.__p = { name: $('.pc-name', el), lvn: $('.pc-lvn', el), bar: $('.bar i', el), cop: $('.pc-cop', el), fx: $('.pc-fx', el) });
  cls(el, 'unk', !copies);
  cls(el, 'max', max);
  text(parts.name, copies ? p.name : '???');
  text(parts.lvn, copies ? (max ? 'MAX' : `LV ${lv}`) : 'NOT WON YET');
  text(parts.cop, !copies ? '' : max ? `${copies}` : `${copies}/${copiesFor(lv + 1)}`);
  css(parts.bar, 'width', `${Math.round(levelProgress(copies, lv) * 100)}%`);
  text(parts.fx, copies ? effectText(p, lv) : sourceLine(p));
}

// { title, head, body, cls } for UI.openModal. All six machines are in it; the tabs only show and hide.
export function collectionModal(g) {
  const tabs = MACHINES.map((m, i) => `<button class="ctab" data-tab="${i}" style="--mc:${m.colors.body};--mt:${m.colors.trim}">`
    + `${sprite('ic_lock', 'ctab-lock')}<b>${m.name}</b><span class="ctab-n"></span></button>`).join('');
  const secs = MACHINES.map((m, i) => `<section class="cset" data-sec="${i}" style="--mc:${m.colors.body};--mt:${m.colors.trim}">`
    + `<header><b class="cset-name">${m.name}</b><span class="cset-series">${esc(m.series)} · prizes pay ${mult(m.value)}</span><span class="grow"></span>`
    + `<span class="goal" data-goal="set"><i>SET · ${RULES.setNeed} OF ${REGULAR_PER_MACHINE}</i><b>ALL PRIZES x${trim(RULES.setMult)}</b></span>`
    + `<span class="goal" data-goal="full"><i>FULL SET · ALL ${REGULAR_PER_MACHINE}</i><b>x${trim(RULES.fullMult)} INSTEAD</b></span></header>`
    + `<div class="cset-cards">${m.prizes.map(card).join('')}</div></section>`).join('');
  return {
    cls: 'm-loot',
    title: 'COLLECTION',
    head: '<span class="head-n" id="colCount"></span>',
    body: `<div class="col-tabs">${tabs}</div><div class="col-sum" id="colSum"></div>${secs}`,
  };
}
export function showTab(root, ix) {
  for (const t of $$('[data-tab]', root)) t.classList.toggle('on', Number(t.dataset.tab) === ix);
  for (const s of $$('[data-sec]', root)) s.classList.toggle('on', Number(s.dataset.sec) === ix);
}
export function patchCollection(root, g) {
  text($('#colCount', root), `${g.distinctAll()} OF ${PRIZES.length} PRIZES`);
  const sum = collectionSummary(g).map((c) => `<span class="sum-chip${c.hot ? ' hot' : ''}"><i>${c.label}</i><b>${c.value}</b></span>`).join('');
  const sumEl = $('#colSum', root);
  if (sumEl.__h !== sum) { sumEl.__h = sum; sumEl.innerHTML = sum; }
  MACHINES.forEach((m, i) => {
    const n = g.setOf(i);
    const open = i < g.unlocked();
    const tab = $(`[data-tab="${i}"]`, root);
    cls(tab, 'locked', !open);
    cls(tab, 'set', n >= RULES.setNeed);
    cls(tab, 'full', n >= REGULAR_PER_MACHINE);
    text($('.ctab-n', tab), n >= RULES.setNeed ? `${n}/${REGULAR_PER_MACHINE} · ${setLabel(n)}` : `${n}/${REGULAR_PER_MACHINE}`);
    const sec = $(`[data-sec="${i}"]`, root);
    cls($('[data-goal="set"]', sec), 'done', n >= RULES.setNeed);
    cls($('[data-goal="full"]', sec), 'done', n >= REGULAR_PER_MACHINE);
    for (const p of m.prizes) patchCard($(`[data-card="${p.id}"]`, sec), g, p);
  });
}

// ---------------------------------------------------------------- the reveal
// The big card of a prize that was just won for the first time (`ev` is the `won` event).
export function bigCard(g, ev) {
  const p = PRIZE_BY_ID[ev.id];
  const r = RARITY_BY_ID[p.rarity];
  const m = MACHINES[p.tier];
  return `<div class="card r-${p.rarity}${foil(p.rarity)}" style="--rc:${r.color}">`
    + '<i class="card-aura"></i>'
    + `<div class="card-rar">${r.name}</div>`
    + `<div class="card-art">${prizeImg(p.id)}</div>`
    + `<div class="card-name">${esc(p.name)}</div>`
    + `<div class="card-from">${m.name}</div>`
    + `<div class="card-fx">${effectText(p, Math.max(1, g.level(p.id)))}</div>`
    + `<div class="card-flavor">${esc(p.flavor)}</div>`
    + '<div class="card-state">NEW!</div>'
    + '<i class="card-foil"></i></div>';
}
