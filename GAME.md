# Loot Lever

**Grab plush prizes with a real claw, spend your winnings on crates of rarer ones, collect all 72.**

A claw machine incremental. z asked first for an incremental slot machine with collecting ("mystery boxes ... collect loot with ur profit", 2026-12-21, "go crazy" on the style), then, after playing it: "the slot machine game is just alright. change it to a claw machine game. i like the pachinko game" and "the performance of the slot machine is also not so great" (2026-12-22). So: one physical machine with real physics that is fun to watch and poke, the collecting and the crates kept, and it must run light.

## The core verb: grab
- The machine is a glass box full of round plush prizes, in 3D. Prizes are real balls: they pile up, roll, get shoved by the claw and fall.
- Click a prize (or steer with the arrow keys / WASD and press Space): the claw rides over, comes down, closes, lifts, carries the prize to the chute and lets go. A prize that falls down the chute is won: it pays coins and joins the collection.
- The claw has a grip and every prize has a weight. A well centred grab holds better. A prize that is too heavy slides out on the way; the swing of the claw makes it worse. The tooltip of a prize says SOLID, TRICKY or HEAVY for this claw.
- Prizes that get knocked or roll into the chute count too (a LUCKY DROP).
- One grab is about 4 seconds; the loop "save up, buy, new toy" is 1 to 3 minutes.

## Where prizes come from
- The PRIZE GUY drops a free prize in every few seconds while the machine is nearly empty (commons, uncommons and a few rares).
- **Crates** are the mystery boxes: pay coins, a crate tips 5 prizes into the machine from the hatch, and they are the only way to epic, legendary and mythic prizes. The odds of one crate prize are shown and never have pity folded in: common 54%, uncommon 28%, rare 12.4%, epic 4.4%, legendary 1.15%, mythic 1 in 2,000. A legendary is certain within 60 crate prizes, a mythic within 1,500. You still have to grab what the crate dropped.
- Each crate of a machine costs 4% more than the last.

## Getting stronger (the incremental)
12 upgrades bought with coins: IRON GRIP (hold heavier prizes), AUTO CLAW (the claw plays by itself, better aim per level), TURBO MOTOR, PRICE TAGS (prizes pay more), PRIZE GUY (free prizes faster), BIG CLAW, STEADY CABLE, LUCKY STOCK, FEVER TIME, FORKLIFT (3 crates at once), NIGHT SHIFT (away pay) and NEXT MACHINE.

- **6 machines**, each with 12 prizes of its own (4 common, 3 uncommon, 2 rare, 1 epic, 1 legendary, 1 mythic): FLUFFY FRIENDS, DEEP SEA SNUGGLES, MIDNIGHT SNACKS, HAUNTED HUGS, COSMIC CUDDLES, LEGENDS ONLY. Prizes of the next machine pay 20 times more and weigh 3 times more. A machine opens for coins once you own 7 of the 11 regular prizes of the one before and your grip can hold its prizes. You can walk back to any open machine; each keeps its pile.
- **Collection**: every prize you own gives a small permanent bonus (pay, grip, speed, luck, cheaper crates, twin pay ...), and copies level it up (2, 4, 8 ... copies, to level 8). 7 of 11 regular prizes of a machine is a SET (all prizes pay x1.25), all 11 a FULL SET (x2 instead).
- **FEVER**: wins fill a meter (rarer prizes fill more). Full: 12 seconds of a stronger, faster claw, x2 pay and a rain of free prizes.
- **AUTO CLAW** makes it an idle game: it picks the prize worth the most that it can hold. Away pay covers up to 8 hours.

## Goal
Own all 66 regular prizes (the 6 mythics are the long chase after it). The bot gets there in about 40 minutes. Progress is saved in the browser (localStorage and IndexedDB, with save codes).

## Look and sound
- "Go crazy": a loud, glossy arcade at night. The machine is the star: chunky candy-coloured cabinet with chrome trim and a marquee, a three-pronged chrome claw on a cable, prizes as round squishy plush with faces, modelled in code. Each machine has its own colours. Rare prizes glint; gold and pearl finishes for mythics.
- The interface around it is crisp HTML and CSS: solid dark panels with neon edges, candy-gloss buttons, Luckiest Guy for headings and numbers, Rubik for text.
- All sound is synthesized: motor hum that follows the claw, clamp, squeaks and thuds of plush, the chute, a win jingle per rarity, crate tumble, FEVER.
- It runs light: one 3D canvas, no blur, no animated backdrop, the scene only draws when something moves, 60 frames a second at most (30 as a setting).

## Out of scope
Real money of any kind (coins are play money), multiplayer, a leaderboard, more than one claw, skins for the claw, prestige resets.
