# Loot Lever

A claw machine incremental. Grab round plush prizes with a real claw (real physics, in 3D), spend the winnings on a stronger claw, new machines and mystery crates of rarer prizes, and collect all 72.

Play it: https://mibingy.itch.io/loot-lever

- `GAME.md`: the design and the scope.
- `docs/ARCHITECTURE.md`: how the modules fit (state, events, page hooks).
- `docs/PLUSH.md`: how a plush prize is modelled.
- `CLAUDE.md`: the repo rules.

## Run it
```
npm run dev        # serves game/ on http://127.0.0.1:8080
npm run verify     # syntax, playtest, sound check, web build, browser smoke test
node tools/balance.mjs 1 45        # a bot game's timeline (seed, minutes)
node tools/sweep.mjs 8             # ending times over 8 seeds
node tools/plush_sheet.mjs pets    # contact sheet of a machine's prizes (build/plush/)
node tools/prize_icons.mjs         # the prize pictures of the interface, from the models
node tools/scene_shots.mjs         # the 3D machine in every state (build/scene/)
node tools/cover.mjs               # the itch.io cover
```
Useful page parameters: `?fresh=1` (no save), `?seed=7`, `?manual=1` (tests drive the clock), `?mute=1`.

## Shipping
Push a `claude/*` branch. A green build merges it into `main`, and `main` ships to itch.io.

3D: three.js (MIT). Icons: Fluent Emoji 3D by Microsoft (MIT). Fonts: Luckiest Guy (Apache 2.0), Rubik (OFL). See `CREDITS.md`.
