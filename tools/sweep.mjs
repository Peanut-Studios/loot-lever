// Bot games over several seeds: when each machine opens and when the collection is complete.
// Run: node tools/sweep.mjs [seeds=8] [crates=1]
import { Game } from '../game/js/logic.js';
import { Bot, playOut } from '../game/js/bot.js';

const seeds = Number(process.argv[2] || 8);
const ends = [];
for (let seed = 1; seed <= seeds; seed++) {
  const g = new Game(seed);
  const opens = []; let auto = null; let end = null;
  playOut(g, new Bot({ crates: process.argv[3] !== '0' }), 120 * 60, { onEvent: (e, g) => {
    if (e.type === 'unlock') opens.push((g.time / 60).toFixed(1));
    if (e.type === 'upgrade' && e.id === 'auto' && e.level === 1) auto = (g.time / 60).toFixed(1);
    if (e.type === 'ending') end = g.time / 60;
  } });
  ends.push(end ?? 120);
  const s = g.stats;
  console.log(`seed ${seed}: auto ${auto} | machines ${opens.join(' ')} | ${end ? `ending ${end.toFixed(1)}` : `no ending (${g.distinct()}/66)`} | won ${s.won} (lucky ${s.lucky}) slips ${s.slips} misses ${s.misses} crates ${s.crates} fevers ${s.fevers} mythics ${s.rarity.M}`);
}
console.log(`average ${(ends.reduce((a, b) => a + b, 0) / ends.length).toFixed(1)} min, ${Math.min(...ends).toFixed(1)} to ${Math.max(...ends).toFixed(1)}`);
