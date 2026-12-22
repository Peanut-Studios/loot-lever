// Prints a bot game's timeline. Usage: node tools/balance.mjs [seed=1] [minutes=60] [nocrates]
import { Game } from '../game/js/logic.js';
import { Bot, playOut } from '../game/js/bot.js';
import { fmt } from '../game/js/data.js';

const seed = Number(process.argv[2] || 1);
const minutes = Number(process.argv[3] || 60);
const g = new Game(seed);
const every = Number(process.env.EVERY || 120);
let last = 0;
const marks = [];
const seen = {};
const mm = (t) => `${String(Math.floor(t / 60)).padStart(3)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
playOut(g, new Bot({ crates: process.argv[4] !== 'nocrates' }), minutes * 60, { onEvent: (e, x) => {
  seen[e.type] = (seen[e.type] || 0) + 1;
  if (e.type === 'unlock') marks.push(`machine ${e.ix + 1} at ${mm(x.time)}`);
  if (e.type === 'upgrade' && e.id === 'auto' && e.level === 1) marks.push(`AUTO CLAW at ${mm(x.time)}`);
  if (e.type === 'set') marks.push(`${e.kind} set of machine ${e.machine + 1} at ${mm(x.time)}`);
  if (e.type === 'won' && 'LM'.includes(e.rarity) && e.isNew) marks.push(`${e.id} (${e.rarity}) at ${mm(x.time)}`);
  if (e.type === 'ending') marks.push(`ENDING at ${mm(x.time)}`);
  if (x.time - last >= every) {
    last = x.time;
    const s = x.stats;
    console.log(`${mm(x.time)}  coins ${fmt(x.coins).padStart(8)}  ${fmt(x.profitPerSec()).padStart(7)}/s  machine ${x.machine + 1}  prizes ${x.distinct()}/66 (set ${x.setOf(x.machine)})  grip ${x.up.grip} tags ${x.up.value} turbo ${x.up.speed} auto ${x.up.auto}  won ${s.won} slips ${s.slips} misses ${s.misses}  crates ${s.crates}  inside ${x.pit.bodies.length}  fevers ${s.fevers}`);
  }
} });
for (const m of marks) console.log(m);
console.log(`end ${mm(g.time)} ended=${g.ended} coins=${fmt(g.coins)} lifetime=${fmt(g.lifetime)} prizes=${g.distinctAll()}/72 rarities=${JSON.stringify(g.stats.rarity)}`);
console.log('events', JSON.stringify(seen));
console.log('upgrades', JSON.stringify(g.up));
