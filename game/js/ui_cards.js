// Loot cards: the small one (collection, feed, bulk reveal) and the big one (crate reveal).
import { LOOT_BY_ID, RARITY_BY_ID, RARITIES, RULES } from './data.js';
import { esc, sprite } from './ui_dom.js';
import { lootEffect, copyLine, levelProgress } from './ui_text.js';

export const RANK = Object.fromEntries(RARITIES.map((r, i) => [r.id, i]));
const foil = (rarity) => (rarity === 'M' ? ' foil myth' : rarity === 'L' ? ' foil' : '');

// A small card for the collection: sprite, rarity frame, level and copies toward the next level.
export function miniCard(g, id) {
  const l = LOOT_BY_ID[id];
  const copies = g.loot[id] || 0;
  if (!copies) return `<div class="mini r-${l.rarity} unk" data-tip="@loot:${id}">${sprite(id)}<b class="q">?</b></div>`;
  const lv = g.level(id);
  const max = lv >= RULES.maxLootLevel;
  return `<div class="mini r-${l.rarity}${foil(l.rarity)}" data-tip="@loot:${id}">${sprite(id)}`
    + `<span class="mini-lv${max ? ' max' : ''}">${max ? 'MAX' : `Lv ${lv}`}</span>`
    + `<i class="mini-bar"><i style="width:${Math.round(levelProgress(copies, lv) * 100)}%"></i></i></div>`;
}

// A small card for one drop (feed and bulk reveal): the badge says what the drop did.
export function dropCard(d, extra = '') {
  const badge = d.isNew ? '<span class="mini-badge new">NEW</span>' : d.levelUp ? '<span class="mini-badge lvup">UP</span>' : '';
  return `<div class="mini drop r-${d.rarity}${foil(d.rarity)}" data-tip="@loot:${d.id}" ${extra}>${sprite(d.id)}${badge}${d.twin ? '<span class="mini-twin">x2</span>' : ''}</div>`;
}

// What a drop did, as the status line of the big card.
export function dropState(g, d) {
  const copies = g.loot[d.id] || 1;
  if (d.isNew) return { cls: 'new', text: 'NEW!' };
  if (d.levelUp) return { cls: 'lvup', text: `LEVEL UP! LV ${d.level}` };
  return { cls: '', text: copyLine(copies, d.level) };
}

// The big card of the crate reveal. It has two faces so it can flip in.
export function bigCard(g, d) {
  const l = LOOT_BY_ID[d.id];
  const r = RARITY_BY_ID[l.rarity];
  const st = dropState(g, d);
  const notes = [];
  if (d.twin) notes.push('TWIN! A bonus copy came with it.');
  if (d.pity) notes.push(`${l.rarity === 'M' ? RULES.mythicPity.toLocaleString('en-US') : RULES.legendPity} crates without one: this ${r.name.toLowerCase()} was certain.`);
  return `<div class="card r-${l.rarity}${foil(l.rarity)}" style="--rc:${r.color}"><div class="card-flip">`
    + '<div class="card-face card-back"><b>?</b></div>'
    + '<div class="card-face card-front"><i class="card-aura"></i>'
    + `<div class="card-rar">${r.name}</div>`
    + `<div class="card-art">${sprite(l.id)}</div>`
    + `<div class="card-name">${esc(l.name)}</div>`
    + `<div class="card-fx">${lootEffect(l, Math.max(1, d.level))}</div>`
    + `<div class="card-flavor">${esc(l.flavor)}</div>`
    + `<div class="card-state ${st.cls}">${st.text}</div>`
    + (notes.length ? `<div class="card-note">${notes.join('<br>')}</div>` : '')
    + '<i class="card-foil"></i></div></div></div>';
}
