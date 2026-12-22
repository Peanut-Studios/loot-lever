// What goes inside #modal: title, away pay, collection, pays, stats, settings, ending.
// Each function returns { title, body, cls } for UI.openModal.
import {
  SYMBOLS, CRATES, RARITIES, RULES, LOOT_BY_ID, REGULAR_PER_CRATE, TOTAL_REGULAR, fmt, trim,
} from './data.js';
import { esc, sprite, chrome, coin, short, money, mult, pct, oneIn, timeStr, clock } from './ui_dom.js';
import { collectionSummary, setLabel } from './ui_text.js';
import { miniCard } from './ui_cards.js';

const mythics = (g) => CRATES.reduce((n, c) => n + (g.owned(c.loot[c.loot.length - 1].id) ? 1 : 0), 0);

export function titleModal(g, hasSave) {
  const fan = ['crate_gift', 'die', 'crate_box', 'seven', 'crate_pod', 'unicorn', 'crate_case'];
  return {
    cls: 'm-title',
    body: `<div class="title-fan">${fan.map((id, i) => `<span style="--i:${i - 3}">${sprite(id)}</span>`).join('')}</div>`
      + `<h1 class="logo">${chrome('LOOT', 'gold')}${chrome('LEVER', 'pinkc')}</h1>`
      + '<p class="title-pitch">Pull the lever. Win big. Blow it all on <b>mystery crates</b> full of ridiculous loot that makes the machine pay even more.</p>'
      + `<button class="spin play" data-act="play"><span class="spin-word">${hasSave ? 'CONTINUE' : 'PLAY'}</span></button>`
      + (hasSave ? `<p class="title-save">${coin}<b>${fmt(g.coins)}</b><i>·</i>${g.distinctAll()} of ${TOTAL_REGULAR} loot<i>·</i>${timeStr(g.time)} played</p>`
        : '<p class="title-save">Play coins only. <kbd>Space</kbd> pulls the lever.</p>'),
  };
}

export function offlineModal(res) {
  return {
    cls: 'm-small m-offline',
    title: 'WHILE YOU WERE AWAY',
    body: `<div class="hero-ico">${sprite('up_offline')}</div>`
      + `<p>The machine kept pulling for <b>${timeStr(res.seconds)}</b>.</p>`
      + `<div class="bigwin">${coin}<b data-count="${res.coins}">+${fmt(res.coins)}</b></div>`
      + '<button class="jelly gold wide" data-act="close">COLLECT</button>',
  };
}

export function endingModal(g, ev) {
  const m = mythics(g);
  return {
    cls: 'm-small m-ending',
    title: 'THE WHOLE LOT!',
    body: `<div class="confetti">${Array.from({ length: 28 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--t:${1.8 + ((i * 13) % 20) / 10}s;--h:${(i * 47) % 360}"></i>`).join('')}</div>`
      + `<div class="hero-ico">${sprite('ic_trophy')}</div>`
      + `<p>All <b>${TOTAL_REGULAR}</b> regular loot from all <b>${CRATES.length}</b> crates. The collection is complete.</p>`
      + `<div class="end-stats"><span><i>TIME</i><b>${clock(ev.time)}</b></span><span><i>SPINS</i><b>${fmt(ev.spins)}</b></span><span><i>MYTHICS</i><b>${m}/${CRATES.length}</b></span></div>`
      + `<p class="dim">${m < CRATES.length ? 'The mythics are still out there, and every loot can reach level 8.' : 'Even the mythics. There is nothing left but more.'} The machine never closes.</p>`
      + '<button class="jelly pink wide" data-act="close">KEEP PLAYING</button>',
  };
}

export function lootModal(g) {
  const chips = collectionSummary(g).map((c) => `<span class="sum-chip${c.hot ? ' hot' : ''}"${c.tip ? ` data-tip="${esc(c.tip)}"` : ''}><i>${c.label}</i><b>${c.value}</b></span>`);
  const sets = CRATES.map((c, t) => {
    const n = g.distinct(t);
    const kind = g.setOf(t);
    const open = g.crateUnlocked(t);
    const hint = !open ? 'LOCKED'
      : kind === 'full' ? 'COMPLETE'
        : kind === 'set' ? `${REGULAR_PER_CRATE - n} more for FULL SET x${RULES.setFullMult}`
          : `${RULES.setSmall - n} more for SET x${RULES.setSmallMult}`;
    return `<section class="cset${kind ? ` ${kind}` : ''}${open ? '' : ' locked'}">`
      + `<header>${sprite(`crate_${c.id}`)}<b>${c.set}</b><span class="cset-n">${n}/${REGULAR_PER_CRATE}</span>`
      + `${kind ? `<i class="setbadge">${setLabel(kind)}</i>` : ''}<span class="cset-hint">${hint}</span></header>`
      + `<div class="cset-cards">${c.loot.map((l) => miniCard(g, l.id)).join('')}</div></section>`;
  }).join('');
  return {
    cls: 'm-loot',
    title: 'COLLECTION',
    head: `<span class="head-n">${g.distinctAll()}/${TOTAL_REGULAR}</span>${chips[0]}`,
    body: `<div class="col-sum">${chips.slice(1).join('')}</div><div class="col-grid">${sets}</div>`,
  };
}

export function paysModal(g) {
  const s = g.stage;
  const bet = g.melt.left > 0 ? g.melt.bet : g.bet();
  const runs = [];
  for (let k = s.minRun; k <= s.cols; k++) runs.push(k);
  const rows = SYMBOLS.slice().reverse().map((sym) => {
    const bonus = g.symMult[sym.id] > 1 ? `<i class="pay-bonus">+${fmt((g.symMult[sym.id] - 1) * 100)}%</i>` : '';
    return `<tr><th>${sprite(sym.id)}<span>${sym.name}</span>${bonus}</th>${runs.map((k) => `<td>${money(g.payOf(sym.id, k) * bet)}</td>`).join('')}</tr>`;
  }).join('');
  const ways = s.rows ** s.cols;
  const rule = (ico, head, body) => `<div class="rule">${sprite(ico)}<div><b>${head}</b><p>${body}</p></div></div>`;
  const rules = rule('ic_sparkles', 'WAYS', `A symbol pays when it sits on <em>${s.minRun} or more</em> neighbouring reels from the first reel, at any height. ${s.rows === 1 ? 'This machine has one row.' : `This machine has <em>${fmt(ways)} ways</em>: two of it on a reel pays twice.`}`)
    + rule('wild', 'WILD', `Stands in for any symbol. Never on the first reel.${g.b.wildFactor > 1 ? ' <em>Ace Up The Sleeve: each one counts double.</em>' : ''}`)
    + rule('fire', 'FIRE AND MELTDOWN', `${RULES.fireNeed} or more FIRE anywhere start a MELTDOWN: <em>${g.meltSpins()} free spins</em>, wins <em>${mult(g.meltMult())}</em>. Chance per spin: <em>${pct(g.meltChance())}</em> (${oneIn(g.meltChance())}).`)
    + rule('seven', 'JACKPOT', `Every spin feeds the pot <em>${trim(g.potFeed() * 100, 1)}%</em> of the bet. Any win with Lucky 7s also pays the whole pot: <em>${money(g.pot)}</em> now.`);
  return {
    cls: 'm-pays',
    title: 'PAYS',
    head: `<span class="head-n">${s.name}</span>`,
    body: '<div class="pays-wrap"><div class="pays-left">'
      + `<p class="pays-cap">One way pays this, at a bet of <b>${coin}${short(bet)}</b>:</p>`
      + `<table class="pays"><thead><tr><th></th>${runs.map((k) => `<td>${k} REELS</td>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`
      + `<div class="pays-right">${rules}`
      + `<div class="pays-ev"><span>THIS MACHINE RETURNS</span><b>${mult(g.ev())}</b><span>the bet, on average</span></div></div></div>`,
  };
}

export function statsModal(g) {
  const st = g.stats;
  const tile = (label, value, sub = '', c = '') => `<div class="stat ${c}"><i>${label}</i><b>${value}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  const lucky = st.luckiest && LOOT_BY_ID[st.luckiest.id];
  const crates = CRATES.map((c) => `<span class="st-crate" data-tip="${c.name}">${sprite(`crate_${c.id}`)}<b>${fmt(st.crates[c.id])}</b></span>`).join('');
  const rar = RARITIES.map((r) => `<span class="st-rar" style="--rc:${r.color}"><i>${r.name}</i><b>${fmt(st.rarity[r.id])}</b></span>`).join('');
  const totalCrates = CRATES.reduce((n, c) => n + st.crates[c.id], 0);
  return {
    cls: 'm-stats',
    title: 'STATS',
    head: `<span class="head-n">${timeStr(g.time)} played</span>`,
    body: '<div class="stat-grid">'
      + tile('SPINS', fmt(g.spins), `${fmt(st.wins)} wins${g.spins ? ` · ${Math.round((st.wins / g.spins) * 100)}%` : ''}`)
      + tile('BIGGEST WIN', money(st.biggestWin), st.biggestX ? `${mult(st.biggestX)} the bet` : 'not yet', 'gold')
      + tile('COINS WON', money(g.lifetime), `${money(st.wagered)} bet`)
      + tile('JACKPOTS', fmt(st.jackpots), st.jackpots ? `biggest ${money(st.biggestJackpot)}` : 'needs Lucky 7s', 'gold')
      + tile('BIG WINS', fmt(st.tiers.big), '4x the average win')
      + tile('MEGA WINS', fmt(st.tiers.mega), '15x the average win')
      + tile('INSANE WINS', fmt(st.tiers.insane), '50x the average win', 'pink')
      + tile('MELTDOWNS', fmt(st.meltdowns), st.meltdowns ? `best ${money(st.bestMeltdown)}` : '3 FIRE start one', 'hot')
      + tile('SPENT ON CRATES', money(st.spentCrates), `${fmt(totalCrates)} opened`)
      + tile('SPENT ON UPGRADES', money(st.spentUpgrades))
      + `<div class="stat lucky wide2"><i>LUCKIEST DROP</i>${lucky ? `<div class="lucky-row">${miniCard(g, lucky.id)}<div><b>${esc(lucky.name)}</b><span>${oneIn(st.luckiest.chance)} crates</span></div></div>` : '<b>-</b><span>open a crate</span>'}</div>`
      + `<div class="stat wide2"><i>CRATES OPENED</i><div class="st-row">${crates}</div></div>`
      + `<div class="stat wide2"><i>LOOT BY RARITY</i><div class="st-row">${rar}</div></div>`
      + '</div>',
  };
}

export function settingsModal(settings) {
  const toggle = (key, on, label) => `<button class="toggle${on ? ' on' : ''}" data-set="${key}" aria-label="${label}"><i></i></button>`;
  const seg = [['all', 'ALL'], ['rare', 'RARE +'], ['legend', 'LEGENDARY +'], ['mythic', 'MYTHIC']]
    .map(([v, l]) => `<button class="${settings.popups === v ? 'on' : ''}" data-set="popups" data-val="${v}">${l}</button>`).join('');
  return {
    cls: 'm-settings',
    title: 'SETTINGS',
    body: '<div class="set-grid">'
      + `<div class="set-row"><label>VOLUME</label><input type="range" min="0" max="100" step="1" value="${Math.round(settings.volume * 100)}" data-set="volume"><b class="set-val" id="volVal">${Math.round(settings.volume * 100)}%</b></div>`
      + `<div class="set-row"><label>SOUND</label>${toggle('sound', !settings.muted, 'Sound')}<label class="second">MUSIC</label>${toggle('music', settings.music, 'Music')}</div>`
      + `<div class="set-row"><label>CRATE POP-UPS</label><div class="seg">${seg}</div></div>`
      + '<p class="set-hint">Which drops open the big reveal. The rest go to the LATEST DROPS strip.</p>'
      + `<div class="set-row"><label>DROP NOTES</label>${toggle('notices', settings.notices, 'Drop notes')}<span class="set-side">A small note for drops that do not pop up.</span></div>`
      + '</div>'
      + `<div class="set-save"><h3>${sprite('ic_save')}SAVE CODE</h3>`
      + '<p class="set-hint">The game saves by itself. A save code moves your game to another browser.</p>'
      + '<textarea id="saveCode" spellcheck="false" placeholder="EXPORT writes your code here. To load one, paste it and press LOAD."></textarea>'
      + '<div class="set-btns"><button class="jelly cyan" data-do="export">EXPORT</button><button class="jelly lime" data-do="import">LOAD</button>'
      + '<span class="grow"></span><button class="jelly red" data-do="reset">RESET GAME</button></div>'
      + '<p class="set-msg" id="setMsg"></p></div>',
  };
}
