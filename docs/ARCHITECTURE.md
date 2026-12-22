# Loot Lever: how the modules fit

This is the contract between the modules. Change it together with the code. `GAME.md` is the design.

```
data.js      every number, name and table (pure data)            no DOM
rng.js       seeded random numbers                               no DOM
logic.js     the rules: class Game                               no DOM
bot.js       the playtest bot                                    no DOM
save.js      Saver (localStorage + IndexedDB), save codes
audio.js     all sound, synthesized (Web Audio)                  + audio_engine.js (mix, limiter, voices), audio_sfx.js (the effects), audio_music.js (the groove)
backdrop.js  the liquid backdrop behind the whole page
scene.js     the machine on the stage canvas                     + scene_cabinet.js (layout, per-stage looks), scene_kit.js (paint helpers), scene_fx.js (particles)
ui.js        panels, modals, toasts, tooltips                    + ui_dom.js, ui_text.js, ui_cards.js, ui_panels.js, ui_reveal.js, ui_modals.js, ui_tips.js
main.js      wiring: the frame loop, input, saving, window.__pw
```

`main.js` is the only module that knows all the others. `scene`, `ui` and `audio` never import each other; they read the `Game` and get its events.

## The rules (`logic.js`)

`new Game(seed)`, `Game.fromJSON(obj, seed)`, `game.toJSON()`.

State worth reading: `coins`, `lifetime`, `spins`, `time`, `up[id]` (upgrade levels), `betIx`, `autoOn`, `loot[id]` (copies), `crates[id] = { bought, dryL, dryM }`, `melt = { left, mult, bet, total }`, `pot`, `spin` (`null` or `{ grid, bet, cost, free, t, dur, result }`), `ended`, `stats`, `b` (summed loot bonuses), `stage` (`STAGES[up.stage]`), `cols`, `rows`.

Questions: `bet()`, `ev()` (average return of one coin), `payMult()`, `payOf(sym, run)` (one way, 1 coin bet), `spinTime()`, `meltSpins()`, `meltMult()`, `meltChance()`, `potFeed()`, `profitPerSec()`, `upgradeCost(id)`, `canBuy(id)`, `crateUnlocked(t)`, `cratePrice(t, n)`, `bulkSizes()`, `chances()` (one crate: `{ C, U, R, E, L, M }`), `level(lootId)`, `owned(lootId)`, `distinct(t)`, `distinctAll()`, `setOf(t)` (`'full' | 'set' | null`), `wantsAuto()`.

Actions (each returns whether it happened): `pull()`, `setBet(ix)`, `toggleAuto(on?)`, `buyUpgrade(id)`, `openCrates(t, n)` (returns the drops or `null`), `applyOffline(seconds)`, and `step(dt)` which moves time.

A grid is an array of columns: `grid[col][row]`, row 0 on top, each cell a symbol id (`'cherry'` ... `'seven'`, `'wild'`, `'fire'`).

### Events
Actions and `step` push onto `game.events`. `main.js` hands the list to scene, ui and audio each frame and then empties it.

| type | fields | when |
| --- | --- | --- |
| `spin_start` | `grid, bet, cost, free, dur, meltLeft` | the lever is pulled; the result is already known, the reels must land on `grid` after `dur` seconds |
| `spin_end` | `grid, bet, cost, free, refund, wins, total, tier, fires, jackpot, lucky, meltMult` | the reels stopped and the coins are paid. `wins = [{ sym, run, ways, pay, cells: [[col,row]] }]`, `tier` is `'none' 'win' 'big' 'mega' 'insane'`, `jackpot` is the pot that was paid (0 if none), `lucky` the Loaded Die multiplier (0 if none) |
| `melt_start` | `spins, mult, fires` | 3+ FIRE landed outside a meltdown |
| `melt_more` | `add, left` | 3+ FIRE landed inside one |
| `melt_end` | `total` | the last free spin ended |
| `upgrade` | `id, level` | an upgrade was bought |
| `stage` | `stage` | BIGGER MACHINE: the grid is now `STAGES[stage]` |
| `crate` | `tier, crate, n, price, drops` | crates were opened. `drops = [{ id, rarity, isNew, twin, level, levelUp, pity }]` |
| `set` | `tier, crate, kind` | a crate's set reached `'set'` or `'full'` |
| `crate_unlock` | `tier, crate` | the next crate can be bought |
| `ending` | `time, spins` | all 78 regular loot are owned (once) |

`spin_end` comes before the `melt_*` events of the same spin.

## The frame (`main.js`)
```
dt = real seconds since the last frame (capped at 0.1)
game.step(dt)                    // not when ?manual=1
events = game.events.splice(0)
scene.handle(events, game); audio.handle(events, game); ui.handle(events, game)
scene.update(dt); backdrop.update(dt); ui.update(dt, game)
backdrop.draw(); scene.draw()
```
Player input calls a `Game` action directly, then the next frame delivers its events. Saving: every 5 seconds, after a crate or upgrade, and on `visibilitychange`/`pagehide`.

URL parameters: `?seed=N` (repeatable game), `?fresh=1` (ignore and never write saves: tests), `?manual=1` (the frame loop does not move game time; `__pw.advance(sec)` does), `?mute=1`.

## `scene.js`
```js
export async function loadSprites(ids, base = 'assets/sprites/')   // -> { id: HTMLImageElement }, decoded
export class Scene {
  constructor(canvas, sprites)   // the stage canvas; sprites holds every reel symbol
  resize(cssW, cssH, dpr)        // main.js calls it when the stage panel changes size
  sync(game)                     // jump to the game's state with no animation (load, import)
  handle(events, game)           // spin_start, spin_end, melt_*, stage, upgrade ...
  update(dt)                     // real seconds
  draw()
  hitLever(cssX, cssY)           // true when the point is on the lever (main.js pulls)
  pressLever()                   // play the lever animation (any pull, also by key or button)
  mood                           // read by main.js: 'calm' | 'win' | 'big' | 'melt' -> backdrop.setMood
}
```
The canvas is full resolution (device pixel ratio), drawn in code. The stage panel is 620x494 CSS pixels in the 1280x720 page and can be any shape down to 480x300: the machine is fitted into whatever it gets. More than 80 events in one `handle` call (a long `__pw.advance`) make the scene `sync` and animate only the last few. The scene owns: the cabinet, the reels and their symbols, the win highlight, the jackpot marquee (shows `game.pot`), the meltdown counter, the lever, particles (coins, sparks, confetti), screen shake. It must look right for every `STAGES` grid (3x1 to 6x4) and at every spin time (1.1 s down to 0.22 s: at high speed the reels blur and stop almost together).

## `backdrop.js`
```js
export class Backdrop {
  constructor(canvas)            // a fixed canvas behind the whole page (#bg)
  resize(cssW, cssH)
  setMood(mood, strength = 1)    // 'calm' | 'win' | 'big' | 'melt'
  setStill(on)                   // slow machines: stop drawing (style.css hides the canvas under body.still)
  update(dt); draw()
}
```
A slow psychedelic liquid swirl. Rendered small (about 1/5 size) and scaled up by CSS, so it costs almost nothing with a GPU. With software WebGL one frame can take a few tenths of a second (measured on the build machine), so when the lite page still drags `main.js` stops it and sets `body.still`: `style.css` hides the canvas and paints a still backdrop in the same colours (red in a meltdown). Leaving the canvas on the page without redrawing it made screenshots hang on the build machine, so it has to be hidden. Falls back to a drifting 2D gradient when WebGL is missing.

## `audio.js`
```js
export const audio = {
  unlock()                 // call on the first click or key: creates/resumes the AudioContext
  setVolume(v)             // 0..1 master
  setMusic(on)             // background loop on/off
  setMuted(on)
  handle(events, game)     // plays everything that follows from game events
  ui(name)                 // interface sounds: 'click' 'buy' 'deny' 'tab' 'open' 'close' 'lever' 'bet'
  reveal(rarity, isNew)    // the crate reveal stinger ('C' ... 'M'); ui calls it when a card flips
  deferLoot(on)            // on: handle() leaves the set / crate_unlock / ending sounds to play()
  play(name)               // 'set' 'setFull' 'unlock' 'ending'
}
```
No audio files. No sound may lag: schedule at `ctx.currentTime`. At high spin speed (4+ spins a second) sounds are thinned out so it never turns to mush. Louder, longer and sillier for bigger wins and rarer loot. `tools/audio_check.mjs` renders each sound offline and checks it is audible, starts at once and does not clip.

Two timings are copied by hand, so change both sides together: the reel stop times (`reelStops` in `audio_sfx.js` mirrors `onSpinStart` in `scene.js`), and the delay of the set / unlock / ending sounds after a crate (`audio.js` mirrors the reveal's shake time in `ui_reveal.js`). `ui_text.js` has `chancesAt(points)`, a copy of `Game.chances()` used to show LUCKY GLOVES before and after: change it with the rules.

## `ui.js`
```js
export class UI {
  constructor({ game, actions, settings, sprites, audio })   // builds the panels inside index.html; audio for ui() and reveal()
  setGame(game)                 // after a load or import
  handle(events, game)          // toasts, crate reveal, set and ending modals, panel refresh
  update(dt, game)              // cheap per-frame refresh: coins, prices you can afford, the bet
  showTitle(), showOffline({ coins, seconds }), isBlocking()   // isBlocking: a modal that should pause input is open
}
```
`actions` (given by `main.js`): `spin()`, `toggleAuto()`, `bet(delta)`, `betMax()`, `buy(id)`, `crate(t, n)`, `setSetting(key, value)`, `exportSave()`, `importSave(code)`, `reset()`. The UI never changes the game itself.

Game time waits for PLAY: the frame loop does not `step` behind the title. Events from a click reach scene, audio and ui on the next frame. Above 1280x720 the whole page is scaled up (`--s`), and `body.lite` (set by `main.js` when frames are slow) drops the glass blur.

`settings` (saved with the game): `{ volume: 0.7, music: true, muted: false, popups: 'all' | 'rare' | 'legend' | 'mythic', notices: true }`.

### Page hooks (the smoke test clicks these; keep them)
- `body[data-ready="1"]` once everything is loaded.
- `[data-act="play"]` the title button. `[data-act="spin"]` SPIN. `[data-act="auto"]` the AUTO toggle (has class `on` when on; hidden before the upgrade).
- `[data-act="bet-down"]`, `[data-act="bet-up"]`, `[data-act="bet-max"]`; `#betValue` shows the bet.
- `[data-up="<upgrade id>"]` the buy button of an upgrade (has `disabled` when it cannot be bought; `.maxed` when maxed).
- `[data-crate="<tier 0-5>"][data-n="1|10|100"]` buy and open crates (`disabled` when it cannot be bought).
- `[data-act="close"]` closes the open modal or reveal. `#modal.on` while a modal is open. The crate reveal is `#reveal.on`; its first click may only skip the shake, the next one closes it.
- `[data-set="popups"][data-val="all|rare|legend|mythic"]` in the settings modal.
- `[data-act="loot"]`, `[data-act="stats"]`, `[data-act="settings"]`, `[data-act="pays"]` open those modals.
- `#coins` shows the coins, `#rate` the coins per second, `#lootCount` like `12/78`.
- `window.__pw = { game (getter), settings, scene, ui, audio, saver, pace, advance(sec), save(), act(botAction) }`. `act` runs a bot action through the same code paths as a click. `advance(0)` sends out the events a click left waiting and refreshes the page without waiting for a frame. `pace` is the frame loop's own measure: `ms` between frames, `work` (script ms in a frame), `lite` (frames dragged for about two seconds, so `body.lite` is on) and `still` (the lite page still dragged, so `backdrop.setStill(true)` and `body.still`: a painted backdrop replaces the liquid one).
