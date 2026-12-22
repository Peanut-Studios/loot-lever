// Loot Lever: all sound. Everything is synthesized with Web Audio at the moment of the action: no audio files,
// nothing to fetch or decode, nothing that waits. The contract is docs/ARCHITECTURE.md (`audio`).
//   audio_engine.js  the mixing graph and the voices        audio_sfx.js    every effect
//   audio_motor.js   the motors' hum and whirr              audio_music.js  the background groove
//   audio.js         what plays when (this file)
// Player works on any BaseAudioContext, so tools/audio_check.mjs runs this very code in an OfflineAudioContext.
// Nothing here touches `window` or `AudioContext` until audio.unlock() is called.
import { buildGraph, duck, Kit, LIMITS } from './audio_engine.js';
import { SOUNDS, lenOf } from './audio_sfx.js';
import { newMusic, scheduleMusic } from './audio_music.js';
import { Motor } from './audio_motor.js';
import { CLAW } from './data.js';

export { SOUNDS, lenOf };
export const DEFAULT_VOLUME = 0.7;
export const MUSIC_LEVEL = 0.7; // the music bus: it sits well under the effects, and carries the quiet seconds between grabs
const LOOKAHEAD = 0.25; // seconds of music booked ahead of the clock
const TICK_MS = 70; // how often the music timer runs
const JINGLE_GAP = 0.08; // seconds: win jingles closer together than this are thinned out
const PILE = 40; // more events than this in one call is a jump in time: the machine's own noises are stale

const STEP_BACK = 0.55; // what a celebration drops to when a bigger or newer one starts over it
const RANK = { C: 0, U: 1, R: 2, E: 3, L: 4, M: 5 };
const JINGLES = ['wonC', 'wonU', 'wonR', 'wonE', 'wonL', 'wonM']; // by rank
const UI = { click: 'uiClick', buy: 'uiBuy', deny: 'uiDeny', tab: 'uiTab', open: 'uiOpen', close: 'uiClose', drop: 'uiDrop' };
const LOOT = new Set(['set', 'setFull', 'unlock', 'ending']); // what audio.play() is for
const CLOSE_TIME = (CLAW && CLAW.closeTime) || 0.35;

// Decides what plays when, on one audio context.
export class Player {
  constructor(ctx, { rnd = Math.random, volume = DEFAULT_VOLUME, linear = false } = {}) {
    this.ctx = ctx;
    this.g = buildGraph(ctx, rnd, { linear }); // linear: without the limiter (the check measures what the limiter changes)
    this.motor = new Motor(this.g);
    this.volume = volume;
    this.muted = false;
    this.g.out.gain.value = volume;
    this.last = {}; // sound name -> when it last played
    this.front = []; // the celebrations that are sounding: { kit, until, rank, level }
    this.hot = false; // a FEVER is on
    this.game = null;
    this.buyAt = -9; // when ui('buy') last clicked
    this.mechAt = -9; // when the claw last clunked by itself (drop, release): the motor's brake keeps quiet then
    this.spawnAt = -9; this.chain = 0; // the run of prizes popping out of the hatch
    this.wins = 0;
    this.jingle = null; // the latest win jingle: { at, rank (of the prize), until (about when it has rung out) }
    this.deferLoot = false; // true: handle() leaves 'set', 'unlock' and 'ending' to play(), for a UI that times them all itself
    this.uiLoot = false; // the UI has called audio.play() for one of those: it plays the finale itself, when its modal opens
    this.musicOn = false;
    this.paused = false; // the tab is hidden
    this.playing = false; // the groove is being booked
    this.everPlayed = false;
    this.music = null; // the state of the groove (kept through a pause)
    this.musicKit = null;
    this.stats = { played: 0, dropped: 0 };
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v) || 0));
    this._gain();
  }
  setMuted(on) {
    this.muted = !!on;
    if (this.muted) this.motor.silence(this.ctx.currentTime);
    this._gain();
    this._musicBus();
  }
  _gain() {
    const p = this.g.out.gain;
    const now = this.ctx.currentTime;
    p.cancelScheduledValues(now);
    p.setTargetAtTime(this.muted ? 0 : this.volume, now, 0.015);
  }

  // Plays the sound `name` now (or `delay` seconds from now). Returns false when it was dropped: played too
  // soon after itself (its `gap`, or o.gap), or too many voices are booked for a sound of its priority.
  play(name, o = {}, delay = 0) {
    const def = SOUNDS[name];
    if (!def || this.muted) return false;
    const g = this.g;
    const t = this.ctx.currentTime + delay;
    const last = this.last[name];
    if (!o.force && last !== undefined && t - last < (o.gap ?? def.gap) && t > last - 1) { this.stats.dropped += 1; return false; }
    if (def.pri < 2 && g.live >= (def.pri ? LIMITS.normal : LIMITS.low)) { this.stats.dropped += 1; return false; }
    // o.fresh (seconds): a sound that comes round again sooner than that is played softer, down to 55%, so the
    // tenth FEVER in five minutes is not as loud as the first of the night
    const stale = o.fresh && last !== undefined ? Math.max(0.55, Math.min(1, (t - last) / o.fresh)) : 1;
    this.last[name] = t;
    this.stats.played += 1;
    let level = def.level * (o.gain ?? 1) * stale;
    const len = lenOf(name, o);
    let front = null;
    if (def.pri === 2) {
      // Two celebrations at once: the bigger (or, between equals, the newer) one stays in front and the other
      // steps back, so a pile of fanfares never adds up to a wall.
      const rank = def.rank || 1;
      this.front = this.front.filter((f) => f.until > t);
      for (const f of this.front) {
        if (rank < f.rank) { level *= STEP_BACK; continue; }
        f.level *= STEP_BACK;
        f.kit.dry.gain.setTargetAtTime(f.level, t, 0.03);
        f.kit.wet.gain.setTargetAtTime(f.level, t, 0.03);
      }
      front = { until: t + len * 0.85, rank, level };
      this.front.push(front);
    }
    const kit = new Kit(g, def.pri === 2 ? g.hi : g.lo, level);
    if (front) front.kit = kit;
    def.fn(kit, t, o);
    kit.seal();
    if (def.duck) {
      if (def.duck[0] < 1) duck(g, 'mu', t, len * 0.8, def.duck[0]);
      if (def.duck[1] < 1) duck(g, 'lo', t, len * 0.8, def.duck[1]);
    }
    return true;
  }

  // Interface sounds: 'click' 'buy' 'deny' 'tab' 'open' 'close' 'drop'.
  ui(name) {
    const sound = UI[name];
    if (!sound) return;
    if (name === 'buy') this.buyAt = this.ctx.currentTime;
    this.play(sound);
  }

  // The jingle of a prize of `rank` (0 common .. 5 mythic). One that comes too soon after itself plays the next
  // size down instead (a second legendary within seconds gets the epic fanfare), and wins that come faster than
  // twelve a second are thinned out: only a bigger one gets through. Returns the rank that played, or -1.
  _jingle(rank, o = {}) {
    const now = this.ctx.currentTime;
    const j = this.jingle;
    if (j && now - j.at < JINGLE_GAP && rank <= j.rank) { this.stats.dropped += 1; return -1; }
    let got = -1;
    if (rank >= 5 && this.play('wonM', o)) got = 5;
    if (got < 0 && rank >= 4 && this.play('wonL', o)) got = 4;
    if (got < 0 && rank >= 3 && this.play('wonE', { ...o, fresh: 12 })) got = 3;
    if (got < 0 && rank >= 2 && this.play('wonR', { ...o, fresh: 4 })) got = 2;
    if (got < 0 && rank >= 1 && this.play('wonU', o)) got = 1;
    if (got < 0 && this.play('wonC', o)) got = 0;
    if (got >= 0) this.jingle = { at: now, rank, until: Math.max(now + lenOf(JINGLES[got], o) * 0.8, j && j.rank >= rank ? j.until : 0) };
    return got;
  }

  // The new-prize stinger, when a reveal card shows: 'C' 'U' 'R' 'E' 'L' 'M', plus a "new!" sparkle on top.
  // While the win's own jingle is still playing (the card came up with the win) only the card flips, with a
  // shimmer; a card that shows later gets the whole jingle of its rarity.
  reveal(rarity, isNew) {
    const rank = RANK[rarity];
    if (rank === undefined) return;
    const j = this.jingle;
    const ok = j && j.until > this.ctx.currentTime && j.rank >= rank ? this.play('card', { rank }) : this._jingle(rank, { card: true, n: this.wins++ }) >= 0;
    if (isNew && ok) this.play('newTag', {}, rank < 2 ? 0.03 : 0.09);
  }

  // Everything that follows from the game's events of one frame. A call with a pile of events (a test that
  // jumps ahead, a slow frame) plays the biggest of each kind once, never the pile; a sound that comes again
  // too soon is dropped by its `gap`.
  handle(events, game) {
    if (game) {
      this.game = game;
      if (typeof game.inFever === 'function') this.hot = !!game.inFever();
    }
    if (events && events.length && !this.muted) this._events(events, game || this.game || {});
  }
  _events(events, game) {
    let drops = 0; let land = false; let grab = null; let miss = false; let slip = false; let release = false;
    let won = null; let wonRank = -1; let lucky = false; let twin = false; let tenth = false; let isNew = false; let levelUp = false;
    let spawns = 0; let spawnFrom = 'free';
    let crate = null; let upgrade = null; let auto = false; let unlock = false; let machine = false; let set = null;
    let feverStart = false; let feverEnd = false; let thud = null; let ending = false;
    for (const e of events) {
      switch (e && e.type) {
        case 'drop': drops += 1; break;
        case 'land': land = true; break;
        case 'grab': grab = e; break;
        case 'miss': miss = true; break;
        case 'slip': slip = true; break;
        case 'release': release = true; break;
        case 'won': {
          const rank = RANK[e.rarity] ?? 0;
          if (rank > wonRank) { won = e; wonRank = rank; }
          lucky = lucky || !!e.lucky; twin = twin || !!e.twin; tenth = tenth || !!e.tenth; isNew = isNew || !!e.isNew; levelUp = levelUp || !!e.levelUp;
          break;
        }
        case 'spawn':
          spawns += 1;
          if (e.from === 'crate' || (e.from === 'fever' && spawnFrom !== 'crate')) spawnFrom = e.from;
          break;
        case 'crate': if (!crate || (e.n || 1) > (crate.n || 1)) crate = e; break;
        case 'upgrade':
          if (e.id === 'auto') auto = true;
          if (e.id !== 'machine') upgrade = e; // NEXT MACHINE is silent here: its 'unlock' follows
          break;
        case 'unlock': unlock = true; break;
        case 'machine': machine = true; break;
        case 'set': if (set !== 'full') set = e.kind === 'full' ? 'full' : 'set'; break;
        case 'fever_start': feverStart = true; this.hot = true; break;
        case 'fever_end': feverEnd = true; break;
        case 'thud': if (!thud || e.speed > thud.speed) thud = e; break;
        case 'ending': ending = true; break;
        default: break;
      }
    }
    const pile = drops > 1 || events.length > PILE;
    const now = this.ctx.currentTime;
    const loot = !this.deferLoot;
    const finale = ending && loot && !this.uiLoot; // the finale plays here, with the last prize

    // ----- the big ones first: when voices run short the small sounds give way
    if (finale) this.play('ending');
    let wait = 0; // a set's fanfare waits for the win's own jingle
    if (won) {
      const tones = this.playing && this.music ? this.music.tones.slice(0, 5) : undefined;
      const got = this._jingle(finale ? Math.min(wonRank, 2) : wonRank, { n: this.wins++, tones });
      if (got >= 0) wait = Math.min(0.9, lenOf(JINGLES[got]) * 0.55); // under a second: a play('set') from the UI in this frame is still its double
      // the extras ride on it, a moment apart
      if (tenth) this.play('tenth', {}, 0.06);
      if (isNew) this.play('newTag', {}, got < 2 ? 0.05 : 0.12);
      if (twin) this.play('twin', {}, 0.16);
      if (lucky) this.play('lucky', {}, 0.24);
      if (levelUp) this.play('levelUp', {}, 0.3);
    }
    if (set && loot && !finale) this.play(set === 'full' ? 'setFull' : 'set', {}, wait);
    if (unlock && loot) this.play('unlock');
    else if (machine && !unlock && !pile) this.play('machine');
    if (feverStart) this.play('feverStart', { fresh: 40 });
    else if (feverEnd) this.play('feverEnd', { fresh: 40 });
    if (crate) {
      this.play('crate', { n: crate.n || 1 });
      if (crate.free > 0) this.play('crateFree', {}, 0.32);
      this.chain = 0; // its prizes tumble out from the first step
      this.spawnAt = now;
    }
    if (upgrade) {
      this.play('upgrade', { level: upgrade.level, gain: now - this.buyAt < 0.15 ? 0.75 : 1 }); // ui('buy') has just clicked: make room for it
      if (auto) this.play('robot', {}, 0.12);
    }
    if (pile) return;

    // ----- the machine's own noises
    if (drops) { if (this.play('drop')) this.mechAt = now; }
    if (land) this.play('land', { dur: CLOSE_TIME / this._speed(game) });
    if (grab) this.play('grab', { c: grab.c, hold: grab.hold });
    else if (miss) this.play('miss');
    if (slip) this.play('slip');
    if (release) { if (this.play('release')) this.mechAt = now; }
    if (spawns) {
      this.chain = now - this.spawnAt < 0.6 ? this.chain + 1 : 0;
      this.spawnAt = now;
      this.play('spawn', { from: spawnFrom, step: this.chain });
    }
    if (thud) this.play('thud', { speed: thud.speed, pan: this._pan(game, thud.uid) });
  }
  _speed(game) {
    const sp = game && typeof game.speedMult === 'function' ? game.speedMult() : 1;
    return sp > 0 ? sp : 1;
  }
  // Where a prize is, left to right (-0.6 .. 0.6), or 0 when it is gone.
  _pan(game, uid) {
    const bodies = game && game.pit && game.pit.bodies;
    if (!bodies) return 0;
    for (const b of bodies) if (b.uid === uid) return Math.max(-0.6, Math.min(0.6, b.x / 5));
    return 0;
  }

  // Once a frame: the motors follow the claw, and the music follows FEVER (also in a game that was loaded in one).
  frame(game) {
    if (!game || this.muted) return;
    this.game = game;
    if (typeof game.inFever === 'function') this.hot = !!game.inFever();
    const now = this.ctx.currentTime;
    const what = this.motor.update(game, now);
    if (what === 'start') this.play('motorStart');
    else if (what === 'stop') { if (now - this.mechAt > 0.1) this.play('motorStop'); }
    else if (what === 'top') this.play('winchTop');
  }
  // The frames stopped coming (a hidden tab, a page that froze): the motors must not hum on.
  idle() { this.motor.silence(this.ctx.currentTime); }

  // ----- music
  setMusic(on) {
    this.musicOn = !!on;
    this._musicBus();
  }
  // Starts or stops the groove to match the switches. Call tick() from a timer while it plays.
  _musicBus() {
    const play = this.musicOn && !this.muted && !this.paused;
    const now = this.ctx.currentTime;
    const p = this.g.mu.gain;
    p.cancelScheduledValues(now);
    if (play) {
      if (!this.musicKit) this.musicKit = new Kit(this.g, this.g.mu, 1, true);
      if (!this.music) this.music = newMusic(now + 0.06);
      else if (!this.playing) this.music.next = now + 0.06; // back from a pause: rejoin the clock, mid-tune
      this.musicKit.rev = 0.1;
      p.setTargetAtTime(MUSIC_LEVEL, now, this.everPlayed ? 0.15 : 0.4);
      this.everPlayed = true;
    } else p.setTargetAtTime(0, now, 0.06);
    this.playing = play;
    if (play) this.tick();
  }
  // Pauses the music (the tab is hidden) without forgetting the switch.
  pause(on) {
    this.paused = !!on;
    if (this.paused) this.motor.silence(this.ctx.currentTime);
    this._musicBus();
  }
  // Books the next notes. Safe to call at any rate; a late call skips ahead instead of catching up.
  tick() {
    if (!this.playing || !this.music) return 0;
    const now = this.ctx.currentTime;
    return scheduleMusic(this.musicKit, this.music, now, now + LOOKAHEAD, this.hot);
  }
}

// ---------------------------------------------------------------- the game's `audio` (real time)

const st = { ctx: null, player: null, wanted: false, volume: DEFAULT_VOLUME, music: true, muted: false, timer: null, sleep: null, asked: 0, hooked: false, defer: false, uiLoot: false, frameAt: 0 };

function boot() {
  if (st.ctx || typeof window === 'undefined') return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    try { st.ctx = new AC({ latencyHint: 'interactive' }); } catch { st.ctx = new AC(); }
    // everything is built here, inside the first click, so that no sound ever waits for a buffer or a graph
    st.player = new Player(st.ctx, { volume: st.volume });
    st.player.deferLoot = st.defer;
    st.player.uiLoot = st.uiLoot;
    st.player.setMusic(st.music);
    if (!st.hooked) {
      st.hooked = true;
      document.addEventListener('visibilitychange', visibility);
    }
    st.timer = setInterval(() => {
      if (!st.player || document.hidden) return;
      st.player.tick();
      if (performance.now() - st.frameAt > 300) st.player.idle(); // no frame for a while: the motors rest
    }, TICK_MS);
  } catch { st.ctx = null; st.player = null; }
}
function wake(again = false) {
  if (!st.ctx || st.ctx.state === 'running' || st.ctx.state === 'closed') return;
  if (!again) st.asked = Date.now();
  try { const p = st.ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* not allowed yet */ }
}
// A hidden tab or a muted game makes no sound: the music stops being booked and the context goes to sleep.
function rest() {
  clearTimeout(st.sleep);
  if (!st.ctx) return;
  const off = st.muted || document.hidden;
  st.player.pause(document.hidden);
  if (off) st.sleep = setTimeout(() => { if (st.ctx && (st.muted || document.hidden) && st.ctx.state === 'running') st.ctx.suspend().catch(() => {}); }, 300);
  else wake();
}
function visibility() { rest(); }
// The player, when it can make sound right now. A context that the browser keeps asleep (no click yet) takes
// no new sounds after a moment, so they cannot pile up and burst out later.
function live() {
  if (!st.player || st.muted) return null;
  if (st.ctx.state !== 'running') {
    if (typeof document !== 'undefined' && document.hidden) return null;
    if (Date.now() - st.asked > 400) { wake(true); return null; }
  }
  return st.player;
}
const safe = (fn) => { try { fn(); } catch { /* sound must never break the game */ } };

export const audio = {
  // Call on the first click or key: creates (or resumes) the AudioContext.
  unlock() {
    st.wanted = true;
    if (st.muted) return; // a muted game makes no context at all; un-muting makes it
    safe(() => { boot(); wake(); });
  },
  setVolume(v) {
    st.volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (st.player) safe(() => st.player.setVolume(st.volume));
  },
  setMusic(on) {
    st.music = !!on;
    if (st.player) safe(() => st.player.setMusic(st.music));
  },
  setMuted(on) {
    st.muted = !!on;
    safe(() => {
      if (!st.muted && st.wanted && !st.ctx) boot();
      if (st.player) { st.player.setMuted(st.muted); rest(); }
    });
  },
  // Plays everything that follows from this frame's game events.
  handle(events, game) {
    const p = live();
    if (p) safe(() => p.handle(events, game));
  },
  // Once a frame (main.js also passes dt; the audio clock is all this needs): the motors' hum follows the claw,
  // the music follows FEVER. Does nothing before unlock() or when muted.
  frame(game) {
    if (!st.player) return;
    const p = live();
    if (!p) return;
    st.frameAt = performance.now();
    safe(() => p.frame(game));
  },
  ui(name) { const p = live(); if (p) safe(() => p.ui(name)); },
  reveal(rarity, isNew) { const p = live(); if (p) safe(() => p.reveal(rarity, isNew)); },
  // 'set' 'setFull' 'unlock' 'ending' (any name of SOUNDS works): the same sounds handle() plays for those events,
  // for a UI that shows a banner or a modal with them. A call in the same frame as the event (or within the
  // sound's `gap`, 2 to 3 s) is dropped, so nothing doubles. The ending's modal can open much later than its event
  // (after a reveal card): once the UI has called play() for any of the four, handle() leaves the finale to it.
  // audio.deferLoot(true) makes handle() leave all of them to play().
  play(name, opts) {
    if (LOOT.has(name)) { st.uiLoot = true; if (st.player) st.player.uiLoot = true; }
    const p = live();
    let ok = false;
    if (p) safe(() => { ok = p.play(name, opts); });
    return ok;
  },
  deferLoot(on = true) { st.defer = !!on; if (st.player) st.player.deferLoot = st.defer; },
  get debug() { return st; },
};
