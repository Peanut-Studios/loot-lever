// Loot Lever: every number, name and table of the game. Pure data, no DOM.
// `art` is the Fluent Emoji name a sprite is imported from (tools/import_art.py);
// the sprite file is game/assets/sprites/<id>.png.

export const SAVE_KEY = 'loot-lever.save.v1';

// ---------------------------------------------------------------- reel symbols
// `w` is the chance weight of one reel cell. `share` is the part (in %) of all payouts that
// comes from that symbol: logic.js works out each machine's pay table from it, so rare
// symbols pay a fortune on the big machines.
export const SYMBOLS = [
  { id: 'cherry', name: 'Cherries', art: 'Cherries', w: 20, share: 20 },
  { id: 'lemon', name: 'Lemon', art: 'Lemon', w: 18, share: 17 },
  { id: 'grapes', name: 'Grapes', art: 'Grapes', w: 15, share: 14 },
  { id: 'melon', name: 'Melon', art: 'Watermelon', w: 13, share: 12 },
  { id: 'bell', name: 'Bell', art: 'Bell', w: 9, share: 10 },
  { id: 'clover', name: 'Clover', art: 'Four leaf clover', w: 7, share: 9 },
  { id: 'gem', name: 'Gem', art: 'Gem stone', w: 5, share: 7 },
  { id: 'crown', name: 'Crown', art: 'Crown', w: 3.5, share: 6 },
  { id: 'seven', name: 'Lucky 7', art: null, w: 2.5, share: 5 }, // drawn by tools/import_art.py
];
// WILD stands in for any symbol but never lands on the first reel.
export const WILD = { id: 'wild', name: 'WILD', art: 'Zany face', w: 4 };
// 3 or more FIRE anywhere start a MELTDOWN (free spins with a multiplier).
export const FIRE = { id: 'fire', name: 'FIRE', art: 'Fire', w: 4 }; // each stage has its own FIRE weight (STAGES[].fire)
export const SYMBOL_BY_ID = Object.fromEntries([...SYMBOLS, WILD, FIRE].map((s) => [s.id, s]));

// A run of `k` matching reels from the left pays the symbol's value * LEN_PAY[k] * ways.
export const LEN_PAY = { 2: 1, 3: 4, 4: 12, 5: 40, 6: 150 };

// ---------------------------------------------------------------- the machine
// The machine grows. `rtp` is the average return of one coin bet at that size
// before any bonus: logic.js scales the pay table of each stage to hit it.
export const STAGES = [
  { id: 'bandit', name: 'RUSTY BANDIT', cols: 3, rows: 1, minRun: 2, rtp: 2.5, fire: 4, cost: 0 },
  { id: 'triple', name: 'TRIPLE DECKER', cols: 3, rows: 3, minRun: 3, rtp: 2.8, fire: 5.2, cost: 300 },
  { id: 'wide', name: 'WIDE LOAD', cols: 4, rows: 3, minRun: 3, rtp: 3.1, fire: 3.9, cost: 300e3 },
  { id: 'mega', name: 'MEGA MACHINE', cols: 5, rows: 3, minRun: 3, rtp: 3.6, fire: 3.1, cost: 300e6 },
  { id: 'giga', name: 'GIGA MACHINE', cols: 5, rows: 4, minRun: 3, rtp: 4.2, fire: 2.3, cost: 300e9 },
  { id: 'omega', name: 'OMEGA MACHINE', cols: 6, rows: 4, minRun: 3, rtp: 5, fire: 1.9, cost: 300e12 },
];

export const RULES = {
  startCoins: 30,
  spinTime: 1.1, // seconds for one spin before upgrades
  minSpinTime: 0.22,
  autoGap: 0.12, // pause between automatic spins
  fireNeed: 3,
  meltSpins: 8,
  meltMult: 3,
  meltExtraPerFire: 2, // extra free spins for each FIRE past the third
  meltRetrigger: 4, // free spins added by 3 FIRE during a meltdown
  potFeed: 0.25, // share of every bet that goes into the JACKPOT pot
  potSeed: 10, // the pot restarts at this many bets
  winTiers: [ // win compared with the average win of a spin
    { id: 'insane', at: 50 },
    { id: 'mega', at: 15 },
    { id: 'big', at: 4 },
  ],
  offlineRate: 0.25,
  offlineCap: 8 * 3600,
  legendPity: 60, // a LEGENDARY is certain within this many crates of one kind
  mythicPity: 1500,
  steepCrates: 60, // a crate's price climbs by its `growth` for this many crates, then by `slowGrowth`
  slowGrowth: 1.012,
  setSmall: 7, // different loot of one crate for the SET bonus
  setSmallMult: 1.5,
  setFullMult: 3, // all 13 regular loot of one crate
  unlockNeed: 7, // different loot of a crate that unlock the next crate
  maxLootLevel: 8, // copies double per level: 1, 2, 4, 8 ...
  bulk: [1, 10, 100],
};

// Bets: 1, 2, 5, 10, 20, 50 ... The TABLE LIMIT upgrade unlocks the next one.
export const BETS = [];
for (let e = 0; e <= 9; e++) for (const m of [1, 2, 5]) BETS.push(m * 10 ** e);
export const LIMIT_COST = { base: 6, power: 2.75 }; // cost of a bet = base * bet^power

// ---------------------------------------------------------------- upgrades
// cost of the next level = base * growth^level. `limit` and `stage` use their own tables.
export const UPGRADES = [
  { id: 'limit', name: 'TABLE LIMIT', art: 'Chart increasing', max: BETS.length - 1,
    desc: 'Unlocks the next, bigger bet.' },
  { id: 'stage', name: 'BIGGER MACHINE', art: 'Slot machine', max: STAGES.length - 1,
    desc: 'More reels and rows: more ways to win, and it pays better.' },
  { id: 'auto', name: 'AUTO SPIN', art: 'Robot', max: 1, base: 60, growth: 1,
    desc: 'The lever pulls itself.' },
  { id: 'speed', name: 'GREASED REELS', art: 'Oil drum', max: 10, base: 100, growth: 8,
    desc: 'Spins are 15% faster.', per: 0.15 },
  { id: 'juice', name: 'JUICIER FRUIT', art: 'Tropical drink', max: 40, base: 20, growth: 3.6,
    desc: 'All payouts x1.12.', per: 1.12 },
  { id: 'wild', name: 'WILDER WILDS', art: 'Zany face', max: 6, base: 3000, growth: 25,
    desc: 'WILD lands more often.', per: 0.3 },
  { id: 'fire', name: 'HOT SAUCE', art: 'Hot pepper', max: 5, base: 8000, growth: 30,
    desc: 'FIRE lands 8% more often.', per: 0.08 },
  { id: 'fuse', name: 'LONGER FUSE', art: 'Firecracker', max: 4, base: 20e3, growth: 80,
    desc: 'A MELTDOWN lasts 2 more spins.', per: 2 },
  { id: 'heat', name: 'HOTTER MELTDOWN', art: 'Volcano', max: 5, base: 100e3, growth: 150,
    desc: 'MELTDOWN multiplier +1.', per: 1 },
  { id: 'pot', name: 'FAT POT', art: 'Honey pot', max: 5, base: 2000, growth: 25,
    desc: 'The JACKPOT pot fills 50% faster.', per: 0.5 },
  { id: 'luck', name: 'LUCKY GLOVES', art: 'Gloves', max: 10, base: 5000, growth: 20,
    desc: 'Crates roll rare loot more often.', per: 1 },
  { id: 'bulk', name: 'CROWBAR', art: 'Hammer and wrench', max: 2, base: 20e3, growth: 5000,
    desc: 'Open 10 crates at once, then 100.' },
  { id: 'offline', name: 'NIGHT SHIFT', art: 'Crescent moon', max: 3, base: 50e3, growth: 200,
    desc: 'The machine earns 25% more while you are away.', per: 0.25 },
];
export const UPGRADE_BY_ID = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

// ---------------------------------------------------------------- loot
export const RARITIES = [
  { id: 'C', name: 'COMMON', chance: 0.54, color: '#b8c4d6' },
  { id: 'U', name: 'UNCOMMON', chance: 0.28, color: '#4be08a' },
  { id: 'R', name: 'RARE', chance: 0.124, color: '#4aa8ff' },
  { id: 'E', name: 'EPIC', chance: 0.044, color: '#c56bff' },
  { id: 'L', name: 'LEGENDARY', chance: 0.0115, color: '#ffb52e' },
  { id: 'M', name: 'MYTHIC', chance: 0.0005, color: '#ff4fd8' },
];
export const RARITY_BY_ID = Object.fromEntries(RARITIES.map((r) => [r.id, r]));
// LUCKY GLOVES and luck loot multiply the chance of the rare kinds (commons shrink to fit).
export const LUCK_WEIGHT = { C: 0, U: 0, R: 0.05, E: 0.08, L: 0.1, M: 0.1 };

// Effect kinds (value v is multiplied by the loot's level unless noted):
//  pay v        all payouts +v%                sym v (sym)  that symbol pays +v%
//  wild v       WILD lands v% more often       fire v       FIRE lands v% more often
//  speed v      spins v% faster                pot v        JACKPOT pot fills v% faster
//  luck v       rare loot v% more likely       discount v   crates cost v% less
//  twin v       v% chance of a bonus copy      offline v    offline earnings +v%
//  fuse v       MELTDOWN lasts v more spins    heat v       MELTDOWN multiplier +v
//  meltx v      MELTDOWN multiplier x(v+level-1)
//  seventh v    every 7th spin pays x(v+level-1)
//  refund       a spin that wins nothing gives the bet back (level does nothing)
//  wild2        each WILD counts as 2 symbols (level does nothing)
//  mega v       all payouts x(v+level-1)
const L = (id, name, art, rarity, kind, v, flavor, sym) => ({ id, name, art, rarity, kind, v, flavor, sym });

export const CRATES = [
  {
    id: 'box', name: 'CARDBOARD BOX', art: 'Package', set: 'JUNK DRAWER', base: 12, growth: 1.045,
    loot: [
      L('paperclip', 'Paperclip', 'Paperclip', 'C', 'sym', 25, 'Holds the cherries together.', 'cherry'),
      L('sock', 'Lone Sock', 'Socks', 'C', 'sym', 25, 'Its twin is in another box.', 'lemon'),
      L('battery', 'Half a Battery', 'Battery', 'C', 'speed', 3, 'Still has some zap.'),
      L('key', 'Spare Key', 'Key', 'C', 'discount', 2, 'Opens something. Probably.'),
      L('soap', 'Hotel Soap', 'Soap', 'C', 'pay', 5, 'Clean money.'),
      L('yoyo', 'Yo-Yo', 'Yo-yo', 'U', 'sym', 40, 'What goes down comes back up.', 'grapes'),
      L('magnet', 'Fridge Magnet', 'Magnet', 'U', 'wild', 3, 'Attracts weirdos.'),
      L('bulb', 'Bright Idea', 'Light bulb', 'U', 'pay', 10, 'Bet more. Genius.'),
      L('tp', 'Emergency Roll', 'Roll of paper', 'U', 'sym', 40, 'For when the melons hit.', 'melon'),
      L('flashlight', 'Flashlight', 'Flashlight', 'R', 'luck', 6, 'Finds the good stuff at the bottom.'),
      L('teddy', 'Mr. Buttons', 'Teddy bear', 'R', 'pay', 20, 'He believes in you.'),
      L('plunger', 'Jackpot Plunger', 'Plunger', 'E', 'pot', 60, 'Unclogs the jackpot.'),
      L('die', 'Loaded Die', 'Game die', 'L', 'seventh', 3, 'Every 7th spin pays triple. Do not ask how.'),
      L('toilet', 'Porcelain Throne', 'Toilet', 'M', 'mega', 2, 'Flush with cash. ALL payouts doubled.'),
    ],
  },
  {
    id: 'gift', name: 'GIFT BOX', art: 'Wrapped gift', set: 'PARTY SUPPLIES', base: 15e3, growth: 1.045,
    loot: [
      L('balloon', 'Balloon', 'Balloon', 'C', 'pay', 8, 'Payouts go up.'),
      L('candy', 'Mystery Candy', 'Candy', 'C', 'sym', 40, 'Cherry flavour. Mostly.', 'cherry'),
      L('lollipop', 'Lollipop', 'Lollipop', 'C', 'sym', 40, 'Sour at first.', 'lemon'),
      L('cupcake', 'Cupcake', 'Cupcake', 'C', 'sym', 40, 'Frosted with grape jelly.', 'grapes'),
      L('popper', 'Party Popper', 'Party popper', 'C', 'fire', 3, 'A small, legal explosion.'),
      L('confetti', 'Confetti Ball', 'Confetti ball', 'U', 'pay', 16, 'You will find it for years.'),
      L('sparkler', 'Sparkler', 'Sparkler', 'U', 'fuse', 1, 'Keeps the meltdown lit.'),
      L('firecracker', 'Firecracker', 'Firecracker', 'U', 'fire', 5, 'Hold it. Hold it...'),
      L('cake', 'Birthday Cake', 'Birthday cake', 'U', 'sym', 60, 'Watermelon filling.', 'melon'),
      L('pinata', 'Piñata', 'Piñata', 'R', 'twin', 5, 'Sometimes there is a second one inside.'),
      L('maracas', 'Maracas', 'Maracas', 'R', 'speed', 6, 'Shake the reels faster.'),
      L('champagne', 'Champagne', 'Bottle with popping cork', 'E', 'pay', 50, 'Pop!'),
      L('mirrorball', 'Mirror Ball', 'Mirror ball', 'L', 'meltx', 2, 'MELTDOWN multiplier doubled. Disco inferno.'),
      L('unicorn', 'Party Unicorn', 'Unicorn', 'M', 'mega', 2, 'Showed up uninvited. ALL payouts doubled.'),
    ],
  },
  {
    id: 'luggage', name: 'LOST LUGGAGE', art: 'Luggage', set: 'TOURIST TRAP', base: 8e6, growth: 1.045,
    loot: [
      L('sunglasses', 'Shades', 'Sunglasses', 'C', 'pay', 12, 'The future is bright.'),
      L('flipflop', 'Flip-Flop', 'Thong sandal', 'C', 'speed', 3, 'Just the left one.'),
      L('camera', 'Tourist Camera', 'Camera', 'C', 'sym', 60, 'Full of bell tower photos.', 'bell'),
      L('compass', 'Compass', 'Compass', 'C', 'luck', 3, 'Points at the nearest legendary.'),
      L('coconut', 'Coconut', 'Coconut', 'C', 'sym', 60, 'Lucky, according to the vendor.', 'clover'),
      L('dolls', 'Nesting Dolls', 'Nesting dolls', 'U', 'twin', 4, 'There is always another one.'),
      L('cactus', 'Tiny Cactus', 'Cactus', 'U', 'wild', 4, 'Hug at your own risk.'),
      L('drink', 'Tiny Umbrella Drink', 'Tropical drink', 'U', 'pay', 25, 'Tastes like profit.'),
      L('map', 'Treasure Map', 'World map', 'U', 'discount', 4, 'X marks the discount.'),
      L('flamingo', 'Lawn Flamingo', 'Flamingo', 'R', 'sym', 150, 'Rings every bell in town.', 'bell'),
      L('liberty', 'Souvenir Statue', 'Statue of liberty', 'R', 'pay', 45, 'Made somewhere else.'),
      L('island', 'Timeshare Island', 'Desert island', 'E', 'offline', 100, 'It earns while you are away.'),
      L('moai', 'Stone Face', 'Moai', 'L', 'refund', 1, 'Never flinches: a spin that wins nothing gives the bet back.'),
      L('dodo', 'Living Dodo', 'Dodo', 'M', 'mega', 2, 'Not extinct, just hiding. ALL payouts doubled.'),
    ],
  },
  {
    id: 'case', name: 'SHADY BRIEFCASE', art: 'Briefcase', set: 'HIGH ROLLER', base: 6e9, growth: 1.045,
    loot: [
      L('banknote', 'Crisp Bill', 'Dollar banknote', 'C', 'pay', 20, 'Smells like a new car.'),
      L('card', 'Somebody\'s Card', 'Credit card', 'C', 'discount', 3, 'No limit. Not yours.'),
      L('necktie', 'Power Tie', 'Necktie', 'C', 'sym', 80, 'Gem-studded, tasteless.', 'gem'),
      L('cocktail', 'Dry Martini', 'Cocktail glass', 'C', 'fire', 4, 'Shaken. Flammable.'),
      L('watch', 'Loud Watch', 'Watch', 'C', 'speed', 4, 'Time is money.'),
      L('wings', 'Flying Money', 'Money with wings', 'U', 'pay', 40, 'It flies toward you, for once.'),
      L('tophat', 'Top Hat', 'Top hat', 'U', 'sym', 120, 'Fits over a crown.', 'crown'),
      L('lipstick', 'Lucky Lipstick', 'Lipstick', 'U', 'wild', 5, 'Kiss the dice.'),
      L('heel', 'Glass Slipper', 'High-heeled shoe', 'U', 'sym', 150, 'Four leaves, one shoe.', 'clover'),
      L('car', 'Getaway Car', 'Racing car', 'R', 'speed', 10, 'Engine always running.'),
      L('ring', 'Pinky Ring', 'Ring', 'R', 'sym', 300, 'Heavier than the hand.', 'gem'),
      L('moneybag', 'Unmarked Bag', 'Money bag', 'E', 'pay', 130, 'Do not ask. Just count.'),
      L('joker', 'Ace Up The Sleeve', 'Joker', 'L', 'wild2', 1, 'Every WILD counts as two symbols.'),
      L('pocketslot', 'Pocket Slot Machine', 'Slot machine', 'M', 'mega', 2, 'It plays while you play. ALL payouts doubled.'),
    ],
  },
  {
    id: 'urn', name: 'ANCIENT URN', art: 'Amphora', set: 'CURSED RELICS', base: 10e12, growth: 1.045,
    loot: [
      L('bone', 'Lucky Bone', 'Bone', 'C', 'pay', 30, 'Lucky for you. Not for him.'),
      L('candle', 'Eternal Candle', 'Candle', 'C', 'fuse', 1, 'Burns one more spin.'),
      L('scroll', 'Fine Print', 'Scroll', 'C', 'luck', 4, 'Nobody reads it.'),
      L('oldkey', 'Skeleton Key', 'Old key', 'C', 'discount', 3, 'Opens crates the cheap way.'),
      L('feather', 'Phoenix Feather', 'Feather', 'C', 'speed', 4, 'Tickles the reels.'),
      L('dagger', 'Royal Dagger', 'Dagger', 'U', 'sym', 200, 'Every crown needs one behind it.', 'crown'),
      L('skull', 'Yorick', 'Skull', 'U', 'pay', 60, 'Alas, poor losses.'),
      L('nazar', 'Evil Eye', 'Nazar amulet', 'U', 'luck', 8, 'Stares down bad rolls.'),
      L('hourglass', 'Slow Hourglass', 'Hourglass done', 'U', 'fuse', 1, 'The sand takes its time.'),
      L('wand', 'Wild Wand', 'Magic wand', 'R', 'wild', 8, 'Turns anything zany.'),
      L('crystal', 'Crystal Ball', 'Crystal ball', 'R', 'pot', 120, 'It sees a jackpot in your future.'),
      L('lamp', 'Genie Lamp', 'Diya lamp', 'E', 'pay', 220, 'Three wishes. All money.'),
      L('dragon', 'Pet Dragon', 'Dragon', 'L', 'sym', 600, 'Hoards sevens. Lucky 7 pays 7 times more.', 'seven'),
      L('phoenix', 'Phoenix', 'Phoenix bird', 'M', 'mega', 2, 'Rises from every bust. ALL payouts doubled.'),
    ],
  },
  {
    id: 'pod', name: 'ABDUCTION POD', art: 'Flying saucer', set: 'NOT FROM HERE', base: 12e15, growth: 1.045,
    loot: [
      L('rock', 'Moon Rock', 'Rock', 'C', 'pay', 50, 'Worth its weight in moon.'),
      L('dish', 'Space Dish', 'Satellite antenna', 'C', 'fire', 5, 'Picks up heat from orbit.'),
      L('telescope', 'Telescope', 'Telescope', 'C', 'luck', 5, 'Spots rare loot light years away.'),
      L('invader', 'Space Invader', 'Alien monster', 'C', 'sym', 100, 'Comes in sevens.', 'seven'),
      L('rocket', 'Rocket', 'Rocket', 'C', 'speed', 5, 'Strapped to the reels.'),
      L('satellite', 'Stolen Satellite', 'Satellite', 'U', 'pay', 100, 'Beams money down.'),
      L('comet', 'Pet Comet', 'Comet', 'U', 'heat', 1, 'Meltdowns burn hotter.'),
      L('planet', 'Ringed Planet', 'Ringed planet', 'U', 'sym', 400, 'The rings are solid gems.', 'gem'),
      L('robot', 'Copy Bot', 'Robot', 'U', 'twin', 6, 'Beep. One more. Beep.'),
      L('alien', 'Greg', 'Alien', 'R', 'wild', 10, 'Greg is wild.'),
      L('star', 'Fallen Star', 'Shooting star', 'R', 'pay', 180, 'You wished for money.'),
      L('dna', 'Luck Gene', 'Dna', 'E', 'pay', 380, 'It runs in the family now.'),
      L('milkyway', 'The Milky Way', 'Milky way', 'L', 'mega', 3, 'All of it. ALL payouts tripled.'),
      L('blackhole', 'Pocket Black Hole', 'Hole', 'M', 'mega', 2, 'Coins fall in. More fall out. ALL payouts doubled.'),
    ],
  },
];
export const CRATE_BY_ID = Object.fromEntries(CRATES.map((c) => [c.id, c]));
export const LOOT = CRATES.flatMap((c, ix) => c.loot.map((l) => Object.assign(l, { crate: c.id, tier: ix })));
export const LOOT_BY_ID = Object.fromEntries(LOOT.map((l) => [l.id, l]));
export const REGULAR_PER_CRATE = 13;
export const TOTAL_REGULAR = CRATES.length * REGULAR_PER_CRATE;

// Interface icons that are not symbols, crates, loot or upgrades.
export const ICONS = {
  coin: 'Coin', trophy: 'Trophy', gear: 'Gear', sound: 'Speaker high volume', mute: 'Muted speaker',
  chart: 'Bar chart', sparkles: 'Sparkles', lock: 'Locked', save: 'Floppy disk', star: 'Glowing star',
  moneyface: 'Money-mouth face', party: 'Partying face', boom: 'Collision', backpack: 'Backpack',
};

// Every sprite the game uses: { id: Fluent Emoji name }. Read by tools/import_art.py.
export function artList() {
  const out = {};
  for (const s of [...SYMBOLS, WILD, FIRE]) if (s.art) out[s.id] = s.art;
  for (const c of CRATES) { out[`crate_${c.id}`] = c.art; for (const l of c.loot) out[l.id] = l.art; }
  for (const u of UPGRADES) out[`up_${u.id}`] = u.art;
  for (const [id, art] of Object.entries(ICONS)) out[`ic_${id}`] = art;
  return out;
}

// ---------------------------------------------------------------- numbers
const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'UDc', 'DDc', 'TDc', 'QaDc', 'QiDc'];
// 1234 -> "1,234", 12345 -> "12.3K", 1.5e9 -> "1.50B". Whole numbers under 10,000 stay whole.
export function fmt(n) {
  if (!Number.isFinite(n)) return '∞';
  const sign = n < 0 ? '-' : '';
  n = Math.abs(n);
  if (n < 10000) return sign + Math.floor(n + 1e-9).toLocaleString('en-US');
  let u = Math.min(UNITS.length - 1, Math.floor(Math.log10(n) / 3));
  let v = n / 10 ** (u * 3);
  if (v >= 999.5 && u < UNITS.length - 1) { u++; v /= 1000; }
  return `${sign}${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)}${UNITS[u]}`;
}
// A multiplier or percent with no trailing zeros: 1.5 -> "1.5", 2 -> "2".
export function trim(n, digits = 2) { return String(Number(n.toFixed(digits))); }
