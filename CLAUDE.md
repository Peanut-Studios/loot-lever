# Game repo rules

This repo is one small game made from the studio web template (`MiBingy/web-game-template`). Read `GAME.md` first: it is the design and the scope.

## Scope
- z asked for an incremental slot machine with collecting ("mystery boxes ... collect loot with ur profit", 2026-12-21, "for the gambling game go crazy"), then after playing it: "the slot machine game is just alright. change it to a claw machine game. i like the pachinko game" and "the performance of the slot machine is also not so great" (2026-12-22). So this is a claw machine incremental: one core verb (grab a prize with the claw), real physics, a 1 to 3 minute "save up, buy, new toy" loop, inside a long collection (6 machines, 72 plush prizes, crates). `GAME.md` is the scope.
- Cut features before cutting polish. If it is not in `GAME.md`, it is out of scope.
- `docs/ARCHITECTURE.md` is the contract between modules (state, events, page hooks). Change it together with the code.
- Coins are play money only. Never add real-money wording, purchases or ads.

## Stack and layout
- Plain JavaScript ES modules, HTML and CSS. No bundler, no framework, no build step: `game/` is the web build. three.js is vendored in `game/vendor/three`.
- `game/index.html` the page, `game/css/style.css` the interface, `game/js/` code, `game/assets/` sprites, prize pictures and fonts, `tests/` the playtest, `tools/` scripts.
- Keep the rules pure and runnable in Node (`data.js`, `physics.js`, `logic.js`, `rng.js`, `bot.js`: no DOM). The 3D machine lives in `scene*.js`, the prizes' models in `plush.js` and `looks/`, sound in `audio*.js`, the page in `index.html`, `ui*.js` and `main.js`.
- The physics must stay deterministic (same seed, same game): the tests and the bot rely on it.
- `window.__pw` and the page hooks listed in `docs/ARCHITECTURE.md` are what the browser smoke test clicks. Keep them working.
- Progress is saved in `localStorage` and IndexedDB (`save.js`, `SAVE_KEY`). Never break old saves: `Game.fromJSON` repairs missing fields, so add new state with a default there.

## Runs light (z's PC fans went loud on the slot machine and the pachinko game)
- One WebGL canvas (the machine), opaque, no post-processing. The scene draws only when something on it changed, and an even share of the screen's frames: 60 to 100 a second (every frame up to 100 Hz, every second one at 120 to 165 Hz; about 30 as a setting). Never cap frames by the clock: that made an uneven 48 a second on a 144 Hz screen, and z found it laggy. The pixel ratio is capped at 1.5.
- The rules move in sixtieths of a second and the screen at its own rate, so the page draws the claw and the prizes between two steps (`game.blend`, `game.unblend` in `main.js`). Keep that: anything the rules move must be blended, or it stutters on fast screens. The smoke test has a 144 Hz page for it.
- No `backdrop-filter`, no animated full-page backdrop, no CSS animation that runs forever on a big element.
- The smoke test prints draw calls, triangles and frame times. Look at them after a scene change.

## Look (this game: a loud glossy arcade at night, NOT pixel art; z asked for a distinct style per game and "go crazy" for this one)
- The machine is the star, in 3D (`scene.js`, three.js): a chunky candy-coloured cabinet with chrome trim and a marquee, a three-pronged chrome claw on a cable, each machine in its own colours (`MACHINES[].colors`).
- Prizes are round squishy plush with faces, modelled in code (`plush.js`, one function per prize in `game/js/looks/`): follow `docs/PLUSH.md`, and look at `node tools/plush_sheet.mjs <machine>` before calling a plush done. After changing a look run `node tools/prize_icons.mjs` (the prize pictures of the interface).
- Prizes show on rarity cards (common grey, uncommon green, rare blue, epic purple, legendary gold, mythic pink); legendary and mythic cards get a holographic foil.
- The interface is crisp HTML and CSS: solid dark panels with neon edges, candy-gloss buttons, Luckiest Guy for headings, buttons and big numbers, Rubik for text, toasts, tooltips, modals, small animations. Icons of upgrades are Fluent Emoji 3D sprites (MIT): name one in `data.js`, then run `python3 tools/import_art.py <clone of microsoft/fluentui-emoji>`. The quality bar is still the Relic Road artifact.
- Colors: the `:root` variables in `style.css`, plus `RARITIES[].color` and `MACHINES[].colors` in `data.js`.
- All sound is synthesized in `audio.js` (no files), played the moment of the action. Every action has a sound.
- Every odds number shown to the player is the chance of one crate prize (`Game.chances()`), never an average with pity folded in.
- Every asset not made in this repo gets a line in `CREDITS.md` with its source and license. No asset without a known license.

## Done means
- `tools/verify.sh` passes: syntax check, the playtest (rules and bot runs), the sound check, the web build (under 10 MB) and the browser smoke test, where the bot plays a whole run by clicking the real interface with no script errors.
- Look at the screenshots in `build/screens/` before calling a visual change done.
- The playtest bot (`game/js/bot.js`) still plays the real mechanic. When the mechanic changes, update the bot and keep (or add) checks. Never delete a check to get green.
- `itch/cover.png` (630x500) is up to date: run `node tools/cover.mjs` after art changes. The studio PC uploads it to itch.io by itself within 15 minutes of the change reaching `main`, so never ask the person to upload it.
- `itch/screenshots/` holds the store page's screenshots (1920x1080): run `node tools/store_shots.mjs` after a change of the look and look at them. No job uploads them yet: they go up from the studio PC by hand, and only after z said yes (a live page).
- `itch/embed.json` holds the itch.io embed size (default 1280x720). Keep it matching the game's layout; the studio PC applies it to the itch.io page automatically.
- `itch/page.json` is the itch.io store page: `tagline`, `genre` (action, adventure, puzzle, platformer, shooter, simulation, strategy, survival, rpg, other, ...), up to 10 `tags` (itch.io tag slugs people search, such as `roguelite` or `pixel-art`; not the genre or platform) and `description` (blank lines split paragraphs, `## ` starts a heading, `- ` lines make a list). Write it from `GAME.md` and keep it up to date with every feature change (z asked for that). The studio PC applies it automatically.
- `itch/devlog/YYYY-MM-DD-short-name.md` tells players about an update. Add one in the same change whenever the game is public on itch.io and a player would notice what is new or fixed. Leave it out for internal, docs or store page work and before the game is public. The studio PC publishes it as an itch.io devlog by itself once that build is live, so never post by hand. The file starts with a `---` line, `title: ...`, `type: general` (`major` only for real new content, never for fixes) and another `---` line, then the text (same markup as the `page.json` description, plus `**bold**`). Keep it short and in plain words for players: what changed and what they had complained about. Only claim what this update contains and you have checked, and name known problems that are still open. One file per update; a posted file is never posted again.
- Work on a `claude/*` branch and push it. A green build of the branch ships it: `automerge.yml` merges its PR, or opens one itself (or merges the branch straight into main) when none is open, and `main` auto-ships to itch.io. Open a PR when your session can; it is fine if it cannot. Never ask the person to click or merge. To keep a branch from shipping, open it as a draft PR or label its PR `hold`.

## Git
- Small commits with plain messages. PR description: what changed, how it was verified (paste the playtest output).

## Balance
- `node tools/balance.mjs [seed] [minutes]` prints a bot game's timeline; `node tools/sweep.mjs [seeds]` prints ending times over several seeds. The playtest pins the pace (the bot completes the collection in about 40 minutes on average).
- The economy runs away easily: machine value, PRICE TAGS, sets, FEVER and rare prizes compound, and one lucky legendary can pay for the next machine. After changing a cost, a multiplier or a prize effect, run the sweep before anything else.
- Crates are priced against the NEXT machine's cost (about a sixtieth), so they stay a real spend.
