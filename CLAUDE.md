# Game repo rules

This repo is one small game made from the studio web template (`MiBingy/web-game-template`). Read `GAME.md` first: it is the design and the scope.

## Scope
- z asked for an incremental slot machine with collecting ("mystery boxes ... collect loot with ur profit", 2026-12-21) and said "for the gambling game go crazy". One core verb (pull the lever), a 1 to 3 minute "save up, buy, new toy" loop, inside a long collection (6 crates, 84 loot). `GAME.md` is the scope.
- Cut features before cutting polish. If it is not in `GAME.md`, it is out of scope.
- `docs/ARCHITECTURE.md` is the contract between modules (state, events, page hooks). Change it together with the code.
- Coins are play money only. Never add real-money wording, purchases or ads.

## Stack and layout
- Plain JavaScript ES modules, HTML and CSS. No bundler, no framework, no build step: `game/` is the web build.
- `game/index.html` the page, `game/css/style.css` the interface, `game/js/` code, `game/assets/` sprites and fonts, `tests/` the playtest, `tools/` scripts.
- Keep the rules pure and runnable in Node (`data.js`, `logic.js`, `rng.js`, `bot.js`: no DOM). Drawing lives in `scene*.js` and `backdrop.js`, sound in `audio*.js`, the page in `index.html`, `ui*.js` and `main.js`.
- `window.__pw` and the page hooks listed in `docs/ARCHITECTURE.md` are what the browser smoke test clicks. Keep them working.
- Progress is saved in `localStorage` and IndexedDB (`save.js`, `SAVE_KEY`). Never break old saves: `Game.fromJSON` repairs missing fields, so add new state with a default there.

## Look (this game: a casino fever dream, NOT pixel art; z asked for a distinct style per game and "go crazy" for this one)
- Glossy, loud and over the top: a slow liquid psychedelic backdrop behind the whole page, dark glass panels over it, candy-gloss buttons, chrome and gold headings, chasing bulbs, sunbursts, coin fountains, confetti, screen shake. A MELTDOWN boils everything red.
- The machine is a full-resolution canvas drawn in code (`scene.js`). Reel symbols, crates, loot and icons are Fluent Emoji 3D sprites (MIT): add one by naming its Fluent name in `data.js`, then run `python3 tools/import_art.py <clone of microsoft/fluentui-emoji>`.
- Loot shows on rarity cards (common grey, uncommon green, rare blue, epic purple, legendary gold, mythic pink); legendary and mythic cards get a holographic foil.
- The interface is crisp HTML and CSS: Luckiest Guy for headings, buttons and big numbers, Rubik for text, toasts, tooltips, modals, small animations. The quality bar is still the Relic Road artifact.
- Colors: the `:root` variables in `style.css`, plus `RARITIES[].color` in `data.js` and the machine's palettes in `scene_cabinet.js` (`LOOKS`) and `scene_kit.js`.
- All sound is synthesized in `audio.js` (no files), played the moment of the action. Every action has a sound.
- Every odds number shown to the player is the chance of one crate (`Game.chances()`), never an average with pity folded in.
- Every asset not made in this repo gets a line in `CREDITS.md` with its source and license. No asset without a known license.

## Done means
- `tools/verify.sh` passes: syntax check, the playtest (rules and bot runs), the sound check, the web build (under 10 MB) and the browser smoke test, where the bot plays a whole run by clicking the real interface with no script errors.
- Look at the screenshots in `build/screens/` before calling a visual change done.
- The playtest bot (`game/js/bot.js`) still plays the real mechanic. When the mechanic changes, update the bot and keep (or add) checks. Never delete a check to get green.
- `node tools/scene_shots.mjs` renders the machine in every state to `build/scene/` (look at them after a scene change).
- `itch/cover.png` (630x500) is up to date: run `node tools/cover.mjs` after art changes. The studio PC uploads it to itch.io by itself within 15 minutes of the change reaching `main`, so never ask the person to upload it.
- `itch/embed.json` holds the itch.io embed size (default 1280x720). Keep it matching the game's layout; the studio PC applies it to the itch.io page automatically.
- `itch/page.json` is the itch.io store page: `tagline`, `genre` (action, adventure, puzzle, platformer, shooter, simulation, strategy, survival, rpg, other, ...), up to 10 `tags` (itch.io tag slugs people search, such as `roguelite` or `pixel-art`; not the genre or platform) and `description` (blank lines split paragraphs, `## ` starts a heading, `- ` lines make a list). Write it from `GAME.md` and keep it up to date with every feature change (z asked for that). The studio PC applies it automatically.
- Work on a `claude/*` branch and push it. A green build of the branch ships it: `automerge.yml` merges its PR, or opens one itself (or merges the branch straight into main) when none is open, and `main` auto-ships to itch.io. Open a PR when your session can; it is fine if it cannot. Never ask the person to click or merge. To keep a branch from shipping, open it as a draft PR or label its PR `hold`.

## Git
- Small commits with plain messages. PR description: what changed, how it was verified (paste the playtest output).

## Balance
- `node tools/balance.mjs [seed] [hours]` prints a bot game's timeline; `node tools/sweep.mjs [seeds]` prints ending times over several seeds. The playtest pins the pace (the bot completes the collection in 30 to 60 minutes on average).
- The economy runs away easily: bet, payout and set multipliers compound. After changing a cost, a multiplier or a loot effect, run the sweep before anything else.
