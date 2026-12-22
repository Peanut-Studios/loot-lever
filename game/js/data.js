// Loot Lever: every number, name and table of the game. Pure data, no DOM.
// The game is a claw machine: prizes are balls of plush with real physics (physics.js),
// the claw grabs them (logic.js), the plush itself is modelled in code (plush.js, looks.js).

export const SAVE_KEY = 'loot-lever.save.v2'; // v1 was the slot machine: those saves are left alone

// ---------------------------------------------------------------- the machine (metres)
// x runs left to right, z from the back (-) to the glass at the front (+), y is up. The floor is y = 0.
// The chute is the hole in the front left corner, fenced off by two low walls.
export const BOX = {
  w: 6, d: 5, // inside of the glass box: x in [-3, 3], z in [-2.5, 2.5]
  top: 3.7, // height of the claw's head when it is all the way up
  chute: { x0: -3, x1: -1.25, z0: 0.85, z1: 2.5, wall: 0.95, thick: 0.12 }, // the hole and the height of its fence
  home: { x: -2.15, z: 1.7 }, // where the claw rests and lets go: above the chute
  hatch: { x0: -0.6, x1: 2.4, z0: -2.0, z1: 0.2, y: 3.3 }, // new prizes fall in here
  reach: 0.45, // the claw's rail stops this far from the glass
};

export const CLAW = {
  headR: 0.34, prongLen: 0.82, prongR: 0.12, prongs: 3,
  open: 0.95, shut: 0.22, // angle of the prongs from straight down (radians)
  minY: 0.62, // the head never goes lower than this
  speed: 2.3, accel: 9, // the rail (m/s, m/s2)
  winch: 2.1, // going down and up (m/s)
  closeTime: 0.35, openTime: 0.3,
  grabR: 0.5, // a prize whose middle is within this of the claw's axis can be grabbed
  swayFreq: 5.2, swayDamp: 0.12, swayGain: 0.45, // the head swings on its cable when the rail speeds up or brakes
  settle: 0.05, // AUTO CLAW waits until the swing is smaller than this (m)
};

export const RULES = {
  startCoins: 0,
  dt: 1 / 60, // one physics step
  gravity: 14,
  capacity: 36, // prizes the machine holds; crates do not fit past it
  trickleEvery: 5, // seconds between free prizes from the PRIZE GUY
  trickleCap: 12, // he stops when this many prizes are inside...
  trickleNeed: 3, // ...unless fewer than this many prizes in reach are light enough to hold: nobody gets stuck
  overflow: 6, // prizes he may add past the machine's capacity for that
  startPile: 12,
  crateSize: 5,
  grip: 1.5, // the claw's grip before upgrades (a common prize of the first machine weighs 1)
  // Holding: force = grip * (holdBase + (1 - holdBase) * centering). Above the prize's weight it holds for good.
  holdBase: 0.4,
  slipRate: 3, slipFloor: 0.25, // how fast a prize that is too heavy slides out
  swayStress: 0.6, // a swinging claw holds worse: weight * (1 + swayStress * swing / 0.5 m)
  thinkTime: 0.9, // AUTO CLAW thinks this long before each go (better levels think faster)
  autoAim: [0, 0.3, 0.22, 0.15, 0.09, 0.04], // AUTO CLAW's aiming error (m) by level
  feverNeed: 200, // fever points to start a FEVER
  feverPts: { C: 4, U: 6, R: 10, E: 18, L: 40, M: 100 },
  feverTime: 12, feverMult: 2, feverGrip: 2, feverSpeed: 1.3, feverRain: 4,
  offlineRate: 0.25, offlineCap: 8 * 3600, offlineMin: 60,
  legendPity: 60, mythicPity: 1500, // crate prizes without one before the next is certain
  crateGrowth: 1.04, steepCrates: 60, slowGrowth: 1.012,
  setNeed: 7, setMult: 1.25, fullMult: 2, // of the 11 regular prizes of a machine
  maxLootLevel: 8,
};

// ---------------------------------------------------------------- upgrades
// cost of level n (0-based) = base * growth^n. `per` is what one level adds.
export const UPGRADES = [
  { id: 'grip', name: 'IRON GRIP', art: 'Mechanical arm', base: 3, growth: 1.6, max: 60, per: 1.2, text: 'Grip x1.2: holds heavier prizes' },
  { id: 'machine', name: 'NEXT MACHINE', art: 'Joystick', base: 0, growth: 1, max: 5, per: 1, text: 'A new machine with new prizes' },
  { id: 'auto', name: 'AUTO CLAW', art: 'Robot', base: 25, growth: 30, max: 5, per: 1, text: 'The claw plays by itself' },
  { id: 'speed', name: 'TURBO MOTOR', art: 'High voltage', base: 15, growth: 3, max: 10, per: 0.15, text: 'Claw moves 15% faster' },
  { id: 'value', name: 'PRICE TAGS', art: 'Label', base: 10, growth: 3.6, max: 40, per: 1.12, text: 'All prizes pay x1.12' },
  { id: 'restock', name: 'PRIZE GUY', art: 'Package', base: 15, growth: 5, max: 8, per: 0.85, text: 'Free prizes arrive faster, and more fit' },
  { id: 'wide', name: 'BIG CLAW', art: 'Lobster', base: 150, growth: 12, max: 6, per: 0.1, text: 'Wider claw: easier to grab' },
  { id: 'steady', name: 'STEADY CABLE', art: 'Anchor', base: 120, growth: 10, max: 5, per: 0.12, text: 'The claw swings less and settles sooner' },
  { id: 'luck', name: 'LUCKY STOCK', art: 'Four leaf clover', base: 2000, growth: 20, max: 10, per: 5, text: 'Rare prizes show up more' },
  { id: 'fever', name: 'FEVER TIME', art: 'Fire', base: 5000, growth: 60, max: 5, per: 1, text: 'FEVER lasts 2 s longer and pays x0.5 more' },
  { id: 'bulk', name: 'FORKLIFT', art: 'Tractor', base: 20000, growth: 1, max: 1, per: 1, text: 'Buy 3 crates at once' },
  { id: 'offline', name: 'NIGHT SHIFT', art: 'Crescent moon', base: 50e3, growth: 200, max: 3, per: 0.25, text: 'Away pay +25%' },
];
export const UPGRADE_BY_ID = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

// ---------------------------------------------------------------- rarity
// `chance` is the chance of one prize in a crate. `free` is the chance of one free prize from the PRIZE GUY.
// `value` multiplies the machine's prize value, `weight` its prize weight, `r` is the size (metres).
export const RARITIES = [
  { id: 'C', name: 'COMMON', chance: 0.54, free: 0.7, value: 1, weight: 1, r: 0.46, color: '#b8c4d6' },
  { id: 'U', name: 'UNCOMMON', chance: 0.28, free: 0.25, value: 2, weight: 1.1, r: 0.5, color: '#4be08a' },
  { id: 'R', name: 'RARE', chance: 0.124, free: 0.05, value: 5, weight: 1.25, r: 0.54, color: '#4aa8ff' },
  { id: 'E', name: 'EPIC', chance: 0.044, free: 0, value: 12, weight: 1.45, r: 0.6, color: '#c56bff' },
  { id: 'L', name: 'LEGENDARY', chance: 0.0115, free: 0, value: 40, weight: 1.7, r: 0.68, color: '#ffb52e' },
  { id: 'M', name: 'MYTHIC', chance: 0.0005, free: 0, value: 200, weight: 2, r: 0.76, color: '#ff4fd8' },
];
export const RARITY_BY_ID = Object.fromEntries(RARITIES.map((r) => [r.id, r]));
export const RANK = { C: 0, U: 1, R: 2, E: 3, L: 4, M: 5 };
// LUCKY STOCK and luck prizes multiply the chance of the rare kinds (commons shrink to fit).
export const LUCK_WEIGHT = { C: 0, U: 0, R: 0.02, E: 0.03, L: 0.03, M: 0.015 };

// ---------------------------------------------------------------- machines and their prizes
// Effect kinds of a prize you own (value v is multiplied by its level unless noted):
//  pay v       all prizes pay +v%              own v      prizes of its machine pay +v%
//  grip v      grip +v%                        speed v    the claw is v% faster
//  luck v      v luck points (LUCK_WEIGHT)     discount v crates cost v% less
//  fever v     FEVER fills v% faster           offline v  away pay +v%
//  twin v      v% chance a prize pays twice    wide v     claw v% wider
//  magnet      prizes are pulled to the middle of the claw: grabs count as better centred (v + level/20)
//  tenth v     every 10th prize pays x(v+level-1) (two of them add up)
//  refund v    v% chance a crate is free (level adds 2%)
//  feverx v    FEVER pays x(v+level-1) more
//  mega v      all prizes pay x(v+level-1)
// `hint` tells the artist (looks.js) what the plush is.
const P = (id, name, rarity, kind, v, hint, flavor) => ({ id, name, rarity, kind, v, hint, flavor });

export const MACHINES = [
  {
    id: 'pets', name: 'FLUFFY FRIENDS', series: 'Pet Shop', cost: 0, value: 1, weight: 1, crate: 3,
    colors: { body: '#ff5fa8', trim: '#ffd23e', floor: '#ffe9f4', neon: '#2ee6ff' },
    prizes: [
      P('bear', 'Beary', 'C', 'own', 6, 'brown teddy bear, round ears, cream muzzle', 'The classic. Slightly judging you.'),
      P('kitty', 'Mittens', 'C', 'own', 6, 'white cat, pointy ears, pink nose, whiskers', 'Will knock your coins off the table.'),
      P('pup', 'Biscuit', 'C', 'pay', 1.5, 'tan puppy, floppy ears, tongue out', 'Has never had a thought.'),
      P('bunny', 'Flop', 'C', 'speed', 1, 'pale pink bunny, long ears', 'Fast in theory.'),
      P('hamster', 'Nugget', 'U', 'pay', 2.5, 'orange and white hamster, stuffed cheeks', 'Cheeks at capacity.'),
      P('duck', 'Quackers', 'U', 'grip', 2, 'yellow duckling, orange beak', 'Suspiciously easy to hold.'),
      P('piglet', 'Hamlet', 'U', 'discount', 1.5, 'pink piglet, snout, curly tail', 'To buy, or not to buy.'),
      P('panda', 'Dumpling', 'R', 'pay', 4, 'panda, black ears and eye patches', 'Rolls better than it walks.'),
      P('fox', 'Ember', 'R', 'luck', 5, 'orange fox, white cheeks, big tail', 'Knows where the rare ones are.'),
      P('redpanda', 'Chai', 'E', 'twin', 4, 'red panda, striped tail, white brows', 'Two for the price of one, sometimes.'),
      P('corgi', 'Sir Loaf', 'L', 'tenth', 5, 'corgi in a tiny gold crown and red cape', 'Every tenth prize is a royal one.'),
      P('goldbear', 'Honeycomb', 'M', 'mega', 2, 'solid gold teddy bear, shiny, gem eyes', 'Twenty-four carat huggable.'),
    ],
  },
  {
    id: 'sea', name: 'DEEP SEA SNUGGLES', series: 'Aquarium', cost: 60, value: 20, weight: 3, crate: 300,
    colors: { body: '#19b8e6', trim: '#ffe05c', floor: '#dff8ff', neon: '#ff4fd8' },
    prizes: [
      P('fish', 'Blub', 'C', 'own', 6, 'orange clownfish, white stripes, fins', 'Forgot what it was doing.'),
      P('crab', 'Pinchy', 'C', 'grip', 1.5, 'red crab, two claws, eye stalks', 'Respects a good claw.'),
      P('star', 'Patrick-ish', 'C', 'pay', 1.5, 'pink starfish, five stubby arms', 'Legally distinct.'),
      P('jelly', 'Wobble', 'C', 'own', 6, 'translucent lilac jellyfish, short tentacles', 'No bones about it.'),
      P('octo', 'Inky', 'U', 'wide', 3, 'purple octopus, eight short curly arms', 'Eight ways to grab.'),
      P('turtle', 'Shelldon', 'U', 'offline', 6, 'green sea turtle, patterned shell', 'Earns while you sleep. Slowly.'),
      P('puffer', 'Spike', 'U', 'pay', 2.5, 'yellow pufferfish, little spikes, shocked face', 'Do not squeeze. Okay, squeeze.'),
      P('whale', 'Bloop', 'R', 'pay', 4, 'blue whale, pale belly, water spout', 'Biggest fan of the machine.'),
      P('seal', 'Pudding', 'R', 'speed', 2.5, 'white baby seal, black eyes and nose', 'Slides to the chute.'),
      P('narwhal', 'Stabby', 'E', 'fever', 12, 'teal narwhal, spiral horn', 'The unicorn of the sea is always excited.'),
      P('kraken', 'Kevin the Kraken', 'L', 'magnet', 0.35, 'dark red kraken, big tentacles, one angry eye, tiny ship on head', 'Pulls everything toward the claw.'),
      P('pearl', 'The Pearl', 'M', 'mega', 2, 'giant iridescent pearl in an open clam with a face', 'It was inside you all along. No, the clam.'),
    ],
  },
  {
    id: 'snack', name: 'MIDNIGHT SNACKS', series: 'Food Court', cost: 18000, value: 400, weight: 9, crate: 8.33e04,
    colors: { body: '#ff9d2e', trim: '#fff3c4', floor: '#fff4e0', neon: '#9dff3a' },
    prizes: [
      P('mochi', 'Mochi', 'C', 'own', 6, 'pink mochi blob, sleepy face, dusted', 'Squish responsibly.'),
      P('onigiri', 'Riceball', 'C', 'pay', 1.5, 'white rice ball, seaweed band, rosy cheeks', 'Triangle in spirit.'),
      P('donut', 'Glaze', 'C', 'own', 6, 'donut, pink icing, sprinkles', 'The hole is part of the charm.'),
      P('egg', 'Sunny', 'C', 'speed', 1, 'fried egg, yolk face', 'Over easy.'),
      P('dumpling', 'Gyoza', 'U', 'pay', 2.5, 'steamed dumpling, pleated top, smug face', 'Full of secrets. And pork.'),
      P('toast', 'Butters', 'U', 'discount', 1.5, 'slice of toast, pat of butter on top', 'Always lands crate side down.'),
      P('peach', 'Peachy', 'U', 'luck', 3, 'peach, leaf, blush', 'Things are looking up.'),
      P('boba', 'Tapioca', 'R', 'fever', 8, 'bubble tea cup, straw, pearls, happy face', 'Sugar rush in a cup.'),
      P('sushi', 'Nigiri', 'R', 'pay', 4, 'salmon nigiri, rice body, fish blanket', 'Raw talent.'),
      P('cake', 'Birthday', 'E', 'twin', 4, 'birthday cake slice, candle, strawberry', 'It is always somebody\'s birthday.'),
      P('ramen', 'Final Bowl', 'L', 'feverx', 2, 'ramen bowl, noodles, egg, narutomaki, steam, chopsticks', 'FEVER, but with broth.'),
      P('goldegg', 'The Golden Yolk', 'M', 'mega', 2, 'golden egg with a tiny crown, glowing', 'Laid by the machine itself.'),
    ],
  },
  {
    id: 'spooky', name: 'HAUNTED HUGS', series: 'Ghost Train', cost: 5e06, value: 8000, weight: 27, crate: 2e07,
    colors: { body: '#7a3cff', trim: '#9dff3a', floor: '#e9e0ff', neon: '#ff7a1a' },
    prizes: [
      P('ghost', 'Boo', 'C', 'own', 6, 'white sheet ghost, wavy bottom, blush', 'More scared of you.'),
      P('pumpkin', 'Jack', 'C', 'pay', 1.5, 'jack-o-lantern, carved grin, stem', 'Lit.'),
      P('bat', 'Flap', 'C', 'speed', 1, 'purple bat, little wings, fangs', 'Hangs around the top rail.'),
      P('blackcat', 'Hex', 'C', 'own', 6, 'black cat, yellow eyes, witch hat optional', 'Crossing your path on purpose.'),
      P('zombear', 'Beary (Again)', 'U', 'pay', 2.5, 'green zombie teddy bear, stitches, one button eye', 'He got better. Sort of.'),
      P('mummy', 'Wraps', 'U', 'grip', 2, 'mummy wrapped in bandages, one eye showing', 'Holds itself together.'),
      P('eyeball', 'Iris', 'U', 'luck', 3, 'big eyeball, red veins, tiny bat wings', 'Sees the rare ones coming.'),
      P('vampire', 'Count Squish', 'R', 'offline', 10, 'vampire with cape, fangs, widow peak', 'Works nights.'),
      P('witchcat', 'Morgana', 'R', 'pay', 4, 'grey cat in a purple witch hat, on a broom', 'Brews trouble, and tea.'),
      P('reaper', 'Mr. Scythe', 'E', 'refund', 8, 'grim reaper in black hood, tiny scythe, skull face, cute', 'Some crates are on the house.'),
      P('demon', 'Lil Hades', 'L', 'tenth', 6, 'red demon lord, horns, pitchfork, flame crown, grin', 'Every tenth soul, er, prize.'),
      P('bedthing', 'The Thing Under the Bed', 'M', 'mega', 2, 'black fuzzy blob, many glowing eyes, wide toothy smile', 'It only wanted a hug.'),
    ],
  },
  {
    id: 'space', name: 'COSMIC CUDDLES', series: 'Planetarium', cost: 1.2e09, value: 160e3, weight: 81, crate: 4.17e09,
    colors: { body: '#2b3cff', trim: '#2ee6ff', floor: '#e0e8ff', neon: '#ffd23e' },
    prizes: [
      P('alien', 'Zorp', 'C', 'own', 6, 'green alien, big black eyes, antennae', 'Comes in peace. Leaves in pieces of plush.'),
      P('astro', 'Major Tom Cat', 'C', 'pay', 1.5, 'cat in a white astronaut helmet', 'Ground control to Major Tom Cat.'),
      P('moon', 'Luna', 'C', 'own', 6, 'pale yellow moon, craters, sleepy face, nightcap', 'Phases through walls. Not the glass though.'),
      P('starry', 'Twinkle', 'C', 'speed', 1, 'five-point yellow star, happy face', 'Little.'),
      P('ufo', 'Saucer', 'U', 'wide', 3, 'flying saucer, glass dome, tiny alien inside, lights', 'Abducts prizes.'),
      P('robot', 'Beep', 'U', 'pay', 2.5, 'boxy silver robot, antenna, heart screen', 'Feels things now.'),
      P('rocket', 'Blastoff', 'U', 'speed', 2, 'red and white rocket, fins, window, flame', 'To the chute and beyond.'),
      P('saturn', 'Ringo', 'R', 'pay', 4, 'saturn, tan stripes, rings, calm face', 'Put a ring on it.'),
      P('comet', 'Halley', 'R', 'fever', 8, 'icy blue comet, sparkly tail, excited face', 'Comes around every 76 prizes.'),
      P('blackhole', 'Void', 'E', 'discount', 6, 'black sphere, glowing orange accretion ring, tiny eyes', 'Prices fall in.'),
      P('sun', 'Big Sunny', 'L', 'feverx', 2, 'sun, flame mane, sunglasses, big grin', 'The original FEVER.'),
      P('galaxy', 'Galaxy Brain', 'M', 'mega', 2, 'pink brain swirled with a galaxy, stars, serene face', 'Has figured the machine out.'),
    ],
  },
  {
    id: 'myth', name: 'LEGENDS ONLY', series: 'Olympus', cost: 2.5e11, value: 3.2e6, weight: 243, crate: 8.68e11,
    colors: { body: '#f4c531', trim: '#ffffff', floor: '#fff8d8', neon: '#ff4fd8' },
    prizes: [
      P('dragon', 'Smoulder', 'C', 'own', 6, 'green baby dragon, tiny wings, horns, smoke puff', 'Has a hoard. It is one coin.'),
      P('unicorn', 'Sparkle', 'C', 'pay', 1.5, 'white unicorn, rainbow mane, gold horn', 'Believes in you.'),
      P('yeti', 'Frosty', 'C', 'own', 6, 'white fluffy yeti, blue face, big feet', 'Abominably soft.'),
      P('phoenix', 'Cinder', 'C', 'speed', 1, 'orange phoenix chick, flame crest and tail', 'Keeps coming back.'),
      P('cerberus', 'Fluffy x3', 'U', 'grip', 2.5, 'three-headed black puppy, red collar', 'Three good boys.'),
      P('kitsune', 'Nine', 'U', 'luck', 4, 'white fox, nine tails with red tips, red markings', 'Nine tails, nine lives of luck.'),
      P('griffin', 'Gus', 'U', 'pay', 2.5, 'griffin, eagle head, lion body, small wings', 'Half and half.'),
      P('pegasus', 'Updraft', 'R', 'speed', 3, 'white winged horse, blue mane', 'Air mail for prizes.'),
      P('kirin', 'Qilin', 'R', 'pay', 4, 'jade dragon-horse, antlers, gold scales', 'Good fortune, guaranteed-ish.'),
      P('hydra', 'Heads Up', 'E', 'twin', 6, 'teal hydra, five small heads on one round body', 'Cut one prize, two grow back.'),
      P('golddragon', 'Emperor Long', 'L', 'magnet', 0.5, 'long golden dragon coiled into a ball, whiskers, pearl', 'The pile bows toward the claw.'),
      P('luckycat', 'Maneki, God of Luck', 'M', 'mega', 3, 'white maneki-neko lucky cat, raised paw, gold coin, halo, glowing', 'The patron saint of one more try.'),
    ],
  },
];
export const MACHINE_BY_ID = Object.fromEntries(MACHINES.map((m) => [m.id, m]));
export const PRIZES = MACHINES.flatMap((m, ix) => m.prizes.map((p) => Object.assign(p, { machine: m.id, tier: ix })));
export const PRIZE_BY_ID = Object.fromEntries(PRIZES.map((p) => [p.id, p]));
export const REGULAR_PER_MACHINE = 11;
export const TOTAL_REGULAR = MACHINES.length * REGULAR_PER_MACHINE;
// Size (m), weight and value of a prize before any bonus.
export const prizeR = (p) => RARITY_BY_ID[p.rarity].r;
export const prizeWeight = (p) => MACHINES[p.tier].weight * RARITY_BY_ID[p.rarity].weight;
export const prizeBase = (p) => MACHINES[p.tier].value * RARITY_BY_ID[p.rarity].value;

// Interface icons (Fluent Emoji 3D sprites, tools/import_art.py). Prize pictures are rendered
// from the plush models by tools/prize_icons.mjs into game/assets/prizes/<id>.png.
export const ICONS = {
  coin: 'Coin', trophy: 'Trophy', gear: 'Gear', sound: 'Speaker high volume', mute: 'Muted speaker',
  chart: 'Bar chart', sparkles: 'Sparkles', lock: 'Locked', save: 'Floppy disk', star: 'Glowing star',
  party: 'Partying face', boom: 'Collision', backpack: 'Backpack', crate: 'Package', camera: 'Movie camera',
  claw: 'Clamp', teddy: 'Teddy bear',
};
// Every sprite the game uses: { id: Fluent Emoji name }.
export function artList() {
  const out = {};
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
