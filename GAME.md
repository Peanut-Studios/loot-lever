# Loot Lever

- **Title:** Loot Lever
- **One-line pitch:** Pull the lever, win big, blow it all on mystery crates full of ridiculous loot that makes the machine pay even more.
- **Asked for by z (2026-12-21):** "incremental slot machine game. there needs to be a collecting aspect to it. maybe you can buy almost like mystery boxes to try and collect loot with ur profit." Style: "for the gambling game go crazy".
- **Core mechanic (the one verb):** pull the lever. Everything else feeds the lever.

## Loop
1. Pull (click the lever, the SPIN button or Space). A spin costs the bet and pays for matching symbols.
2. Spend the profit: upgrades make the machine bigger, faster and richer; crates drop loot.
3. Loot makes every spin pay more, completes sets (big multipliers) and unlocks the next crate.
4. The machine grows from a 3x1 "Rusty Bandit" to a 6x4 "Omega Machine"; numbers go from 1 coin bets to quintillions.
- One "save up, buy, new toy" beat takes 1 to 3 minutes. The whole collection takes the playtest bot about 40 minutes.

## The machine
- Reels x rows grows with the BIGGER MACHINE upgrade: 3x1, 3x3, 4x3, 5x3, 5x4, 6x4.
- **Ways, not lines:** a symbol pays when it sits on neighbouring reels starting from the first reel, at any height. Ways = the product of how many of it are on each reel. The first machine pays for a pair; bigger ones need 3 reels.
- 9 symbols (cherries, lemon, grapes, melon, bell, clover, gem, crown, Lucky 7), from common and cheap to rare and huge.
- **WILD** (the zany face) stands in for any symbol; never on reel 1.
- **FIRE:** 3 or more anywhere start a **MELTDOWN**: 8 free spins, wins x3 (upgrades and loot push both). 3 FIRE inside a meltdown add 4 spins.
- **JACKPOT pot:** every spin feeds it; any win with Lucky 7s also pays the whole pot.
- Win sizes are judged against the average win: BIG (4x), MEGA (15x), INSANE (50x). Each gets a louder party.
- The bet: 1, 2, 5, 10 ... The TABLE LIMIT upgrade unlocks the next one. Out of coins? The pull is free: nobody goes broke.
- Every machine returns more than it takes (2.5x at the start, 5x at the end, before bonuses). It is an incremental, not a casino.

## Upgrades (coins)
TABLE LIMIT, BIGGER MACHINE, AUTO SPIN, GREASED REELS (speed), JUICIER FRUIT (payouts), WILDER WILDS, HOT SAUCE (more FIRE), LONGER FUSE and HOTTER MELTDOWN, FAT POT, LUCKY GLOVES (crate luck), CROWBAR (open 10 or 100 crates), NIGHT SHIFT (offline pay).

## Crates and loot (the collection)
- 6 crates, each with its own set of 14 loot: CARDBOARD BOX (Junk Drawer), GIFT BOX (Party Supplies), LOST LUGGAGE (Tourist Trap), SHADY BRIEFCASE (High Roller), ANCIENT URN (Cursed Relics), ABDUCTION POD (Not From Here). 84 loot in all.
- Rarities per crate: 5 common, 4 uncommon, 2 rare, 1 epic, 1 legendary, 1 mythic. Chances for one crate: 54% / 28% / 12.4% / 4.4% / 1.15% / 0.05% (1 in 2,000). LUCKY GLOVES and luck loot raise the rare ones. Every number shown to the player is the chance of one crate.
- Pity: a legendary is certain within 60 crates of one kind, a mythic within 1,500.
- A crate's price climbs 4.5% with each of the first 60 bought, then 1.2%.
- Every loot has an effect (payouts, one symbol's payouts, speed, luck, discounts, meltdown, jackpot, bonus copies, offline pay). Copies level it up: 2, 4, 8 ... copies, to level 8, and the effect grows with the level.
- Legendaries bend the rules: Loaded Die (every 7th spin pays triple), Mirror Ball (meltdown multiplier doubled), Stone Face (a dead spin refunds the bet), Ace Up The Sleeve (WILD counts double), Pet Dragon (Lucky 7 pays 7x), The Milky Way (all payouts x3).
- Mythics double every payout. They are the long chase and not needed for the ending.
- **Sets:** 7 different loot of a crate = SET, payouts x1.5, and the next crate unlocks. All 13 regular loot = FULL SET, payouts x3.
- **Ending:** all 78 regular loot. The game goes on after it (mythics, levels).

## Also in
- Saving: localStorage plus IndexedDB, autosave, save codes (export and import), offline pay (needs AUTO SPIN; 25% of the machine's rate, up to 8 hours).
- STATS page: spins, biggest win, jackpots, meltdowns, crates by kind, loot by rarity, luckiest drop.
- Settings: volume, music, which drops pop up (all / rare and up / legendary and up / mythic only), save codes, reset.
- PAYS page: what every symbol pays now, at the current bet, and the rules in a few lines.

## Screen (1280x720 on itch.io)
Top bar: name, coins, coins per second, loot count, buttons. Left: upgrades. Middle: the machine (canvas) with the bet and SPIN controls under it. Right: crates. Modals: crate opening, collection, stats, settings, pays, away pay, ending.

## Look: a casino fever dream (z: "go crazy")
- A slow liquid, psychedelic backdrop behind everything; glass panels over it; glossy candy buttons; chrome and gold headings.
- The machine is drawn in code: chrome and candy cabinet, chasing bulbs, a jackpot marquee, a lever. It gets bigger and gaudier with every BIGGER MACHINE.
- Symbols, crates and loot are Fluent Emoji 3D sprites (MIT). Loot shows on rarity cards; legendary and mythic cards have a holographic foil.
- Everything overreacts: coin fountains, screen shake, sunbursts, confetti, the backdrop boils red in a MELTDOWN.
- Fonts: Luckiest Guy (headings, buttons, big numbers), Rubik (text).
- All sound is synthesized (Web Audio), played the moment of the action.

## Out of scope
Real money or anything that looks like it, ads, accounts, a leaderboard, prestige or rebirth, more than one machine on screen, a bonus mini-game, mobile portrait layout.

## Playtest bot
`game/js/bot.js` plays through the real actions: it pulls the lever, keeps the bet at the limit, saves for AUTO SPIN, then buys the cheapest useful upgrade or crate it can afford. The playtest checks the pay-table math against 150,000 simulated spins per machine, every rule above, saving, and six whole bot games (each ends in 20 to 80 minutes, 30 to 60 on average; a bot that never opens a crate falls far behind). The browser smoke test has the same bot click the real page.
