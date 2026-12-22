# Loot Lever: how the modules fit

This is the contract between the modules. Change it together with the code. `GAME.md` is the design.

```
data.js      every number, name and table (pure data)            no DOM
rng.js       seeded random numbers                               no DOM
physics.js   the pile of prizes: balls that fall, pile and roll  no DOM
logic.js     the rules: class Game (claw, coins, collection)     no DOM
bot.js       the playtest bot                                    no DOM
save.js      Saver (localStorage + IndexedDB), save codes
plush.js     the plush kit: builds a prize's 3D model            three.js, no DOM
looks.js     one small function per prize (what it looks like)   uses the kit only
scene.js     the 3D machine on the stage canvas (three.js)       + scene_*.js
audio.js     all sound, synthesized (Web Audio)                  + audio_engine.js, audio_sfx.js, audio_motor.js, audio_music.js
ui.js        panels, modals, toasts, tooltips                    + ui_*.js
main.js      wiring: the frame loop, input, saving, window.__pw
```

`main.js` is the only module that knows all the others. `scene`, `ui` and `audio` never import each other; they read the `Game` and get its events. three.js is vendored in `game/vendor/three` (import `../vendor/three/three.module.js`, or `THREE` from `plush.js`).

## The machine, in metres

One box, the same in the rules and on screen. x is right, y is up, z comes toward the player.

- The floor is y = 0. The play box is 6 wide (x -3..3) and 5 deep (z -2.5..2.5): `BOX.w`, `BOX.d`. The front glass is z = +2.5.
- The claw hangs from a rail carriage at y = `BOX.top + 0.9`; the claw's head rests at y = `BOX.top` (3.7) and goes down to the pile.
- The chute (where prizes must fall to be won) is the front left corner: x -3..-1.25, z 0.85..2.5 (`BOX.chute`), with a fence `BOX.chute.wall` (0.95) high on its two inner sides (`FENCE` in `physics.js` has the boxes). There is no floor there: prizes fall through and are won below y = -1.
- The claw's home is over the chute (`BOX.home`). New prizes fall in from a hatch in the ceiling (`BOX.hatch`: x -0.6..2.4, z -2..0.2, y 3.3).
- A prize is a ball: radius `b.r` 0.46 (common) to 0.76 (mythic).

## The rules (`logic.js`)

`new Game(seed)`, `Game.fromJSON(obj, seed)`, `game.toJSON()`.

State worth reading: `coins`, `lifetime`, `time`, `up[id]` (upgrade levels), `loot[id]` (copies won), `machine` (index of the machine on screen), `autoOn`, `fever = { pts, left, total }`, `crates = { bought[machine], dryL, dryM }`, `ended`, `stats`, `b` (summed prize bonuses), `input` (the stick), and:

- `game.pit.bodies`: the prizes in the machine. A body is `{ uid, id, r, x, y, z, vx, vy, vz, q: [x, y, z, w], held, asleep, squash }`. `uid` is unique for the life of the page; `q` is its rotation (a quaternion); `squash` 0..1 jumps on a hard landing and fades (flatten the plush with it); `asleep` bodies do not move.
- `game.claw`: `{ x, z }` the rail carriage, `y` the head's height, `sx, sz` how far the head has swung off the carriage, `open` 1 (open) to 0 (shut), `phase` `'ready' | 'down' | 'close' | 'up' | 'back' | 'release'`, `held` (the body it carries or `null`), `tx, tz` where it is being sent (`null`: nowhere), `slip` / `slipAt` (the prize falls when `slip` reaches `slipAt`).
- `game.headX()`, `game.headZ()`: where the head is (carriage + swing). `game.prongAngle()`: the angle of the three prongs from straight down, in radians. The prongs hang around the head at angles `i / 3 * 2π + π/6` in the xz plane, `CLAW.prongLen` long; the head is a ball of `CLAW.headR`.
- `game.queue`: prizes about to fall in.

Questions: `level(prizeId)`, `owned(prizeId)`, `distinct()` (regular prizes owned, of `TOTAL_REGULAR` 66), `distinctAll()` (of 72), `setOf(machineIx)` (regular prizes owned of that machine, of 11), `unlocked()` (machines open), `inFever()`, `feverMult()`, `feverTime()`, `grip()`, `speedMult()`, `grabR()`, `payMult(machineIx)`, `valueOf(prize)` (what it pays now), `hold(prize, c)` → `{ force, need, ratio }`, `holdWord(prize)` → `'solid' | 'tricky' | 'heavy'`, `chances('crate' | 'free')` → `{ C, U, R, E, L, M }` (the chance of ONE prize, no pity folded in), `luckPoints()`, `inside()` (prizes in the machine and on the way), `trickleCap()`, `trickleEvery()`, `cratePrice(n)`, `bulkSizes()` (`[1]` or `[1, 3]`), `crateFits(n)`, `canCrate(n)`, `upgradeCost(id)`, `blocked(id)` → `'' | 'max' | 'set' | 'grip' | 'coins'`, `canBuy(id)`, `gripNeeded(machineIx)`, `canSwitch(machineIx)`, `canDrop()`, `under()` (the body the claw would come down on, or `null`), `profitPerSec()`.

Actions (each returns whether it happened): `steer(x, z)` (the stick, -1..1 each), `aimAt(x, z, drop)` (send the claw over a spot, and down when it gets there), `drop()`, `toggleAuto()`, `buyUpgrade(id)`, `buyCrate(n)`, `setMachine(ix)`, `applyOffline(seconds)` (returns the coins paid), and `step(dt)` which moves time.

### Events
`game.events` fills up during actions and `step`; `main.js` takes them out once a frame and hands the same array to `scene.handle`, `audio.handle` and `ui.handle`.

| type | fields | when |
|---|---|---|
| `drop` | `x, z` | the claw starts down |
| `land` | `y` | the claw reached the pile (or the floor) and starts closing |
| `grab` | `uid, id, c, hold` | it closed on a prize: `c` 0..1 how well centred, `hold` ≥ 1 means it will not slip |
| `miss` | | it closed on nothing |
| `slip` | `uid, id` | the prize slid out on the way |
| `release` | | the claw opened over the chute with a prize |
| `won` | `id, rarity, value, isNew, level, levelUp, lucky, twin, tenth, x, z` | a prize fell down the chute and paid. `lucky`: it was not the one the claw carried (it rolled in) |
| `spawn` | `uid, id, from` | a prize fell in from the hatch: `from` is `'crate' | 'free' | 'fever'` |
| `crate` | `machine, n, price, free, drops: [ids]` | crates bought (their prizes follow as `spawn`s over the next seconds) |
| `upgrade` | `id, level` | |
| `unlock` | `ix` | a new machine opened (a `machine` event follows) |
| `machine` | `ix` | the machine on screen changed: the whole pit is different now |
| `set` | `machine, kind: 'set' | 'full'` | 7 of 11 regular prizes of a machine, or all 11 |
| `fever_start` | `time, mult` | |
| `fever_end` | `paid` | |
| `thud` | `uid, speed` | a prize landed hard |
| `ending` | | all 66 regular prizes owned |

## `plush.js` and `looks.js`
```js
import { makePlush, plushGeometry, Kit, THREE } from './plush.js';
makePlush(prizeId)       // a THREE.Mesh of radius 1 (scale it by body.r). Geometry and materials are shared: never dispose them
plushGeometry(prizeId)   // { geo, finish, triangles }
```
`docs/PLUSH.md` is the guide for `looks.js`. A plush faces +z. Pictures of the prizes for the interface are rendered from the models by `node tools/prize_icons.mjs` into `game/assets/prizes/<id>.png` (256x256, transparent).

## `scene.js`
```js
export class Scene {
  constructor(canvas)            // builds the renderer and the machine
  resize(w, h, dpr)              // CSS pixels of the stage and the pixel ratio to draw at (main.js caps it at 1.5)
  sync(game)                     // after a load or a machine change: rebuild what is in the pit, restyle the cabinet
  handle(events, game)           // effects for this frame's events
  update(dt, game)               // read game.pit.bodies and game.claw, move the meshes, age the effects
  draw()                         // called once for every frame of the screen: renders when something changed, an even share of those frames (see setFps)
  setView('front' | 'top')       // the camera: through the glass, or looking straight down (a short glide between them)
  setFps(60 | 30)                // 60: every frame of a screen up to 100 Hz, every second one at 120 to 165 Hz, every third at 240 Hz (60 to 100 a second); 30: the nearest whole share to 30
  setRate(hz)                    // the screen's rate, measured by main.js from the gaps between frames; `every` is the share that follows from it
  gpu()                          // { name, software }: what draws the machine as the browser names it, and whether it is the processor (no graphics card)
  setLite(on)                    // frames are slow: drop shadows, extra lights and most particles
  pick(clientX, clientY)         // { x, z } where a click points inside the machine (metres, clamped to the box), or null
  prizeAt(clientX, clientY)      // the body under the pointer ({ uid, id, ... } from game.pit.bodies), or null
  project(x, y, z)               // { x, y } client pixels of a point in the machine (for DOM effects and the tests), or null
  still(on)                      // tests: stop drawing (update still runs)
  settle()                       // tests: draw one frame now, whatever changed
  stats()                        // { calls, triangles, frames } of the last draw (the smoke test prints it)
  setPad(view, top, bottom)      // share of the stage (0..1) the page covers with overlays in that view: the machine is framed clear of them
}
```
`update` must make a mesh for every body in `game.pit.bodies` it has none for (by `uid`) and drop the meshes whose body is gone; events only add effects. So the scene is always right after `sync`, a load or a missed event.

Running light is a feature here (the player's PC fans went loud on the last two games). The rules of the scene:
- One WebGL canvas for the whole page, opaque. No post-processing, no render targets besides one shadow map (1024, updated only on frames that draw; off in lite mode).
- `draw()` does nothing when nothing changed: no body awake, the claw at rest, no effect alive, the camera still, no resize. An idle machine costs nothing.
- 60 to 100 frames a second, evenly spaced, on any screen: `draw()` counts the screen's frames and renders every `every`-th. Never a cap by the clock (16.7 ms after the last frame): that is 48 uneven frames a second on a 144 Hz screen and 37 on a 75 Hz one.
- The rules move in steps of `RULES.dt` (a sixtieth of a second). Before `scene.update`, `main.js` calls `game.blend(game.acc / RULES.dt)`: the claw and every body are moved to where they are between the last two steps, and `game.unblend()` puts them back right after. The scene just reads `game.claw` and `game.pit.bodies` as always. Without it the claw stands still on some frames of a fast screen and jumps on others.
- Everything static in the cabinet is merged into a few meshes. A plush is at most 3 draw calls. Aim for under 150 draw calls and 400K triangles with a full machine.
- Idle animation (blinking marquee bulbs and the like) must not keep the scene drawing: tie it to the game (FEVER, a win), not to the clock.

## `audio.js`
```js
export const audio = {
  unlock()                 // call on the first click or key: creates/resumes the AudioContext
  setVolume(v)             // 0..1 master
  setMusic(on)             // background loop on/off
  setMuted(on)
  handle(events, game)     // plays everything that follows from game events
  frame(game, dt)          // once a frame: the motor hum follows the claw (rail speed, winch), FEVER music
  ui(name)                 // interface sounds: 'click' 'buy' 'deny' 'tab' 'open' 'close' 'drop'
  reveal(rarity, isNew)    // the new-prize stinger ('C' ... 'M'); ui calls it when a reveal card shows
  play(name)               // 'set' 'setFull' 'unlock' 'ending'
}
```
The big fanfares have two possible owners: once the UI has called `play()` for one of the four names, `handle()` leaves those to the UI (it plays them when its notice or modal shows); a UI that never calls `play` still gets them from `handle()`. A `reveal()` while the win's own jingle is still sounding plays only a card shimmer.

No audio files. No sound may lag: schedule at `ctx.currentTime`. With a fast claw (several wins a second in FEVER) sounds are thinned out so it never turns to mush. Louder, longer and sillier for rarer prizes. `tools/audio_check.mjs` renders each sound offline and checks it is audible, starts at once and does not clip.

## `ui.js`
```js
export class UI {
  constructor({ game, actions, settings, audio, view })   // builds the panels inside index.html
  setGame(game)                 // after a load, an import or a reset
  handle(events, game)          // toasts, win pop-ups, the new-prize reveal, set and ending modals, panel refresh
  update(dt, game)              // cheap per-frame refresh: coins, prices you can afford, the FEVER meter, the hold read-out
  showTitle(), showOffline({ coins, seconds }), isBlocking(), dismiss()   // isBlocking: a modal that should pause input is open
}
```
`view` (given by `main.js`, backed by the scene): `project(x, y, z)` → client pixels or `null`, `prizeAt(clientX, clientY)` → body or `null`, `screen()` → `{ hz, fps, name, software }` (the screen's rate, the frames a second the machine draws on it, what draws them: the settings show it under FRAME RATE, with a warning when the browser draws without the graphics card). The UI uses them for the "+coins" pop-ups over the chute and the tooltip of the prize under the pointer.

`actions` (given by `main.js`): `aim(x, z)`, `drop()`, `toggleAuto()`, `buy(upgradeId)`, `crate(n)`, `machine(ix)`, `view(v?)` (toggle or set the camera), `setSetting(key, value)`, `exportSave()`, `importSave(code)`, `reset()`. The UI never changes the game itself.

Game time waits for PLAY: the frame loop does not `step` behind the title. Events from a click reach scene, audio and ui on the next frame. Above 1280x720 the whole page is scaled up (`--s`), and `body.lite` (set by `main.js` when frames are slow) calms the effects.

`settings` (saved with the game): `{ volume: 0.7, music: true, muted: false, popups: 'all' | 'rare' | 'legend' | 'mythic', notices: true, view: 'front' | 'top', clickDrop: true, fps: 60 | 30 }`. `popups` is which NEW prizes get the big reveal card (the default is `'rare'`: rare and better); the others only get a small notice. `clickDrop`: a click in the machine sends the claw there and drops it (off: it only moves, DROP drops).

The page runs light too: no `backdrop-filter`, no animated full-page backdrop, no CSS animation that runs forever on a big element. Panels are solid.

### Page hooks (the smoke test clicks these; keep them)
- `body[data-ready="1"]` once everything is loaded.
- `[data-act="play"]` the title button.
- `#scene` the canvas. A click on it sends the claw (the test clicks on prizes through `__pw.scene.project`).
- `[data-act="drop"]` DROP (has `disabled` when the claw cannot go down). `[data-act="auto"]` the AUTO toggle (class `on` when on; hidden before the upgrade). `[data-act="view"]` the camera button.
- `[data-up="<upgrade id>"]` the buy button of an upgrade (has `disabled` when it cannot be bought; `.maxed` when maxed).
- `[data-crate="1"]`, `[data-crate="3"]` buy crates for the machine on screen (`disabled` when it cannot be bought; the 3 is hidden before FORKLIFT).
- `[data-machine="<index 0-5>"]` walk to that machine (`disabled` while locked or while the claw is busy; class `on` for the one on screen).
- `[data-act="unlock"]` on the row of the next machine: buys NEXT MACHINE (the same as `[data-up="machine"]`). `[data-act="mute"]` the mute button.
- `[data-act="close"]` closes the open modal or reveal. `#modal.on` while a modal is open. The new-prize reveal is `#reveal.on`: with several new prizes waiting, close shows the next card and `.on` stays until the last one is closed.
- In the settings modal: `[data-set="popups"][data-val="all|rare|legend|mythic"]`, `[data-set="fps"][data-val="60|30"]`, `[data-set="sound|music|notices|clickDrop|volume"]`, `[data-do="export|import|reset"]`. In the collection: `[data-tab]` per machine.
- Body classes: `hot` during FEVER, `muted`, `lite`.
- `[data-act="loot"]`, `[data-act="stats"]`, `[data-act="settings"]`, `[data-act="odds"]` open those modals.
- `#coins` shows the coins, `#rate` the coins per second, `#lootCount` like `12/72`.
- `window.__pw = { game (getter), settings, scene, ui, audio, saver, pace, advance(sec), save(), act(botAction) }`. `act` runs a bot action through the same code paths as a click. `advance(0)` sends out the events a click left waiting and refreshes the page without waiting for a frame. `pace` is the frame loop's own measure: `ms` between frames, `work` (script ms in a frame) and `lite`.
- URL switches: `?seed=N` (a fixed game), `?fresh=1` (ignore and do not write saves), `?manual=1` (time only moves through `__pw.advance`), `?mute=1`.

Panels that refresh must patch their numbers in place: a button that is replaced between press and release swallows the click.
