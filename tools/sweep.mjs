// Ending times of bot games over several seeds. Usage: node tools/sweep.mjs [seeds] [hours]
import { Game } from '../game/js/logic.js';
import { Bot, playOut } from '../game/js/bot.js';

const seeds = Number(process.argv[2] || 8);
const hours = Number(process.argv[3] || 4);
const mm = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const ends = [];
for (let seed = 1; seed <= seeds; seed++) {
  const g = new Game(seed * 7919);
  const log = playOut(g, new Bot(), hours * 3600);
  const marks = log.filter((e) => e.type === 'set' && e.kind === 'full').map((e) => mm(e.t));
  const auto = log.find((e) => e.type === 'upgrade');
  console.log(`seed ${seed}: auto ${auto ? mm(auto.t) : '-'}  full sets ${marks.join(' ')}  end ${g.ended ? mm(g.time) : 'no'}  spins ${g.spins}  mythics ${g.stats.rarity.M}`);
  ends.push(g.ended ? g.time : Infinity);
}
const fin = ends.filter(Number.isFinite);
console.log(`ended ${fin.length}/${seeds}  avg ${mm(fin.reduce((a, b) => a + b, 0) / fin.length)}  min ${mm(Math.min(...fin))}  max ${mm(Math.max(...fin))}`);
