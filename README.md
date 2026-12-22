# Loot Lever

An incremental slot machine with a loot collection. Pull the lever, win big, blow it all on mystery crates full of ridiculous loot that makes the machine pay even more.

Play it: https://mibingy.itch.io/loot-lever

- `GAME.md`: the design and the scope.
- `docs/ARCHITECTURE.md`: how the modules fit (state, events, page hooks).
- `CLAUDE.md`: the repo rules.

## Run it
```
npm run dev        # serves game/ on http://127.0.0.1:8080
npm run verify     # syntax, playtest, sound check, web build, browser smoke test
node tools/balance.mjs 1 3    # a bot game's timeline
node tools/sweep.mjs 8        # ending times over 8 seeds
```
Useful page parameters: `?fresh=1` (no save), `?seed=7`, `?manual=1` (tests drive the clock), `?mute=1`.

## Shipping
Push a `claude/*` branch. A green build merges it into `main`, and `main` ships to itch.io.

Art: Fluent Emoji 3D by Microsoft (MIT). Fonts: Luckiest Guy (Apache 2.0), Rubik (OFL). See `CREDITS.md`.
