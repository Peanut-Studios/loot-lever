// What goes inside #modal: title, away pay, ending, odds, stats.
// Each function returns { title, head, body, cls } for UI.openModal. (The collection is in ui_cards.js, the settings in ui_settings.js.)
import { MACHINES, PRIZES, RARITIES, RULES, PRIZE_BY_ID, TOTAL_REGULAR, fmt } from './data.js';
import { esc, sprite, prizeImg, chrome, coin, money, pct, oneIn, timeStr, clock } from './ui_dom.js';
import { mythicsOwned } from './ui_text.js';

export function titleModal(g, hasSave) {
  const touch = window.matchMedia && window.matchMedia('(hover: none)').matches;
  const fan = ['ic_star', 'ic_crate', 'ic_teddy', 'ic_claw', 'ic_coin', 'ic_trophy', 'ic_sparkles'];
  return {
    cls: 'm-title',
    body: `<div class="title-fan">${fan.map((id, i) => `<span style="--i:${i - 3}">${sprite(id)}</span>`).join('')}</div>`
      + `<h1 class="logo">${chrome('LOOT', '')}${chrome('LEVER', 'pinkc')}</h1>`
      + '<p class="title-pitch">Grab plush prizes with a real claw. Blow your winnings on <b>mystery crates</b> of rarer ones. Collect all 72.</p>'
      + `<button class="drop play" data-act="play"><span class="drop-word">${hasSave ? 'CONTINUE' : 'PLAY'}</span></button>`
      + (hasSave ? `<p class="title-save">${coin}<b>${money(g.coins)}</b><i>·</i>${g.distinctAll()} of ${PRIZES.length} prizes<i>·</i>${timeStr(g.time)} played</p>`
        : `<p class="title-save">Play coins only. ${touch ? 'Tap a prize and the claw goes for it.' : 'Click a prize, or steer with the arrows and drop with <kbd>Space</kbd>'}</p>`),
  };
}

export function offlineModal(res) {
  return {
    cls: 'm-small m-offline',
    title: 'WHILE YOU WERE AWAY',
    body: `<div class="hero-ico">${sprite('up_offline')}</div>`
      + `<p>The claw kept at it for <b>${timeStr(Math.min(res.seconds, RULES.offlineCap))}</b>.</p>`
      + `<div class="bigwin">${coin}<b data-count="${res.coins}">+${money(res.coins)}</b></div>`
      + '<button class="jelly gold wide" data-act="close">COLLECT</button>',
  };
}

export function endingModal(g) {
  const m = mythicsOwned(g);
  return {
    cls: 'm-small m-ending',
    title: 'EVERY LAST ONE!',
    body: `<div class="confetti">${Array.from({ length: 28 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--t:${1.8 + ((i * 13) % 20) / 10}s;--h:${(i * 47) % 360}"></i>`).join('')}</div>`
      + `<div class="hero-ico">${sprite('ic_trophy')}</div>`
      + `<p>All <b>${TOTAL_REGULAR}</b> regular prizes from all <b>${MACHINES.length}</b> machines are yours. The claw salutes you.</p>`
      + `<div class="end-stats"><span><i>TIME</i><b>${clock(g.time)}</b></span><span><i>PRIZES WON</i><b>${fmt(g.stats.won)}</b></span><span><i>MYTHICS</i><b>${m}/${MACHINES.length}</b></span></div>`
      + `<p class="dim">${m < MACHINES.length ? `${MACHINES.length - m === 1 ? 'One mythic is' : 'The mythics are'} still hiding in the crates, and every prize can reach level ${RULES.maxLootLevel}.` : 'Even the mythics. There is nothing left but more.'} The arcade never closes.</p>`
      + '<button class="jelly pink wide" data-act="close">KEEP PLAYING</button>',
  };
}

// The odds of one prize, and (apart from them) the pity counters.
export function oddsModal(g) {
  const crate = g.chances('crate'); const free = g.chances('free');
  const cell = (p) => (p > 0 ? `<td><b>${pct(p)}</b><span>${p < 0.2 ? oneIn(p) : ''}</span></td>` : '<td class="never"><b>never</b><span></span></td>');
  const rows = RARITIES.map((r) => `<tr style="--rc:${r.color}"><th><i></i>${r.name}</th>${cell(crate[r.id])}${cell(free[r.id])}</tr>`).join('');
  const pity = (name, color, dry, cap) => {
    const left = Math.max(1, cap - dry);
    return `<div class="pity" style="--rc:${color}"><div class="pity-h"><b>${name}</b><span>certain within <em>${fmt(cap)}</em> crate prizes without one</span></div>`
      + `<i class="bar"><i style="width:${Math.min(100, (dry / cap) * 100).toFixed(1)}%"></i></i>`
      + `<div class="pity-n"><span>${fmt(dry)} since the last one</span><span>at the latest in <em>${fmt(left)}</em> more</span></div></div>`;
  };
  const luck = g.luckPoints();
  return {
    cls: 'm-odds',
    title: 'ODDS',
    head: `<span class="head-n">LUCK +${fmt(luck)}</span>`,
    body: '<div class="odds-wrap"><div class="odds-left">'
      + '<p class="odds-cap">The chance of <b>one prize</b>, rolled by itself every time. Luck moves these numbers; nothing else does.</p>'
      + `<table class="odds"><thead><tr><th></th><td>${sprite('ic_crate')}CRATE PRIZE</td><td>${sprite('up_restock')}FREE PRIZE</td></tr></thead><tbody>${rows}</tbody></table>`
      + `<p class="dim">A crate holds ${RULES.crateSize} prizes of the machine you are at. Free prizes come from the PRIZE GUY and from FEVER.</p></div>`
      + '<div class="odds-right"><h3 class="mini-h">ON TOP OF THE ODDS</h3>'
      + '<p class="odds-cap">Two promises for crate prizes. They are not part of the numbers on the left.</p>'
      + pity('LEGENDARY', 'var(--r-L)', g.crates.dryL, RULES.legendPity)
      + pity('MYTHIC', 'var(--r-M)', g.crates.dryM, RULES.mythicPity)
      + `<div class="odds-luck">${sprite('up_luck')}<p><b>LUCK +${fmt(luck)}</b> comes from LUCKY STOCK and from lucky prizes. It makes rare prizes and better more likely; commons make room.</p></div>`
      + '</div></div>',
  };
}

export function statsModal(g) {
  const st = g.stats;
  const tile = (label, value, sub = '', c = '') => `<div class="stat ${c}"><i>${label}</i><b>${value}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  const big = st.biggestId && PRIZE_BY_ID[st.biggestId];
  const rar = RARITIES.map((r) => `<span class="st-rar" style="--rc:${r.color}"><i>${r.name}</i><b>${fmt(st.rarity[r.id])}</b></span>`).join('');
  const mach = MACHINES.map((m, i) => `<span class="st-rar${i < g.unlocked() ? '' : ' off'}" style="--rc:${m.colors.body}"><i>${m.name}</i><b>${fmt(st.machines[m.id])}</b></span>`).join('');
  const hit = st.drops ? `${Math.round((st.grabs / st.drops) * 100)}% found a prize` : 'not yet';
  return {
    cls: 'm-stats',
    title: 'STATS',
    head: `<span class="head-n">${timeStr(g.time)} PLAYED</span>`,
    body: '<div class="stat-grid">'
      + tile('PRIZES WON', fmt(st.won), `${fmt(st.lucky)} lucky ${st.lucky === 1 ? 'drop' : 'drops'}`)
      + `<div class="stat gold big">${big ? prizeImg(big.id) : ''}<i>BIGGEST PRIZE</i><b>${money(st.biggest)}</b><span>${big ? esc(big.name) : 'not yet'}</span></div>`
      + tile('COINS WON', money(g.lifetime), 'all time')
      + tile('COLLECTION', `${g.distinctAll()}/${PRIZES.length}`, `${mythicsOwned(g)} of ${MACHINES.length} mythics`, 'pink')
      + tile('CLAW DROPS', fmt(st.drops), hit)
      + tile('GRABS', fmt(st.grabs), `${fmt(st.slips)} slipped out`)
      + tile('MISSES', fmt(st.misses), 'closed on thin air')
      + tile('FEVERS', fmt(st.fevers), st.fevers ? `best paid ${money(st.bestFever)}` : 'fill the meter', 'hot')
      + tile('CRATES', fmt(st.crates), `${money(st.spentCrates)} coins spent`)
      + tile('FREE PRIZES', fmt(st.free), 'from the PRIZE GUY')
      + tile('UPGRADES', money(st.spentUpgrades), 'coins spent')
      + tile('TIME PLAYED', clock(g.time), g.ended ? 'collection complete' : `${g.distinct()} of ${TOTAL_REGULAR} regular prizes`)
      + `<div class="stat wide2"><i>WON BY RARITY</i><div class="st-row">${rar}</div></div>`
      + `<div class="stat wide2"><i>WON BY MACHINE</i><div class="st-row">${mach}</div></div>`
      + '</div>',
  };
}
