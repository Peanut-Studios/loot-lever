// Prints a bot game's timeline. Usage: node tools/balance.mjs [seed] [hours] [nocrates]
import { Game } from '../game/js/logic.js';
import { Bot, playOut } from '../game/js/bot.js';
import { CRATES, BETS, fmt } from '../game/js/data.js';

const seed = Number(process.argv[2] || 1);
const hours = Number(process.argv[3] || 3);
const g = new Game(seed);
const bot = new Bot({ crates: process.argv[4] !== 'nocrates' });
const mm = (t) => `${String(Math.floor(t / 60)).padStart(3)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const every = Number(process.env.EVERY || 120);
let nextMark = every;
const log = playOut(g, bot, hours * 3600, {
  onEvent: () => {
    if (g.time >= nextMark) {
      console.log(`${mm(g.time)}  coins ${fmt(g.coins).padStart(8)}  bet ${fmt(BETS[g.up.limit]).padStart(6)}  x${g.payMult().toFixed(1).padStart(8)}  rtp ${g.ev().toFixed(1).padStart(8)}  ${fmt(g.profitPerSec())}/s  spin ${g.spinTime().toFixed(2)}s  loot ${g.distinctAll()}/78  crates ${CRATES.map((c) => g.crates[c.id].bought).join(',')}`);
      nextMark += every;
    }
  },
});
for (const e of log) console.log(mm(e.t), e.type, e.id || e.crate || e.stage || '', e.kind || '');
console.log(`end ${mm(g.time)} ended=${g.ended} spins=${g.spins} coins=${fmt(g.coins)} lifetime=${fmt(g.lifetime)} loot=${g.distinctAll()}/78 tiers=${JSON.stringify(g.stats.tiers)} jackpots=${g.stats.jackpots} melts=${g.stats.meltdowns} mythics=${g.stats.rarity.M}`);
console.log('upgrades', JSON.stringify(g.up));
