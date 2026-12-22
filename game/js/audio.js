// Loot Lever: all sound. Everything is synthesized with Web Audio at the moment of the action: no audio files,
// nothing to fetch or decode, nothing that waits. The contract is docs/ARCHITECTURE.md (`audio`).
//   audio_engine.js  the mixing graph and the voices        audio_sfx.js  every effect
//   audio_music.js   the background groove                  audio.js      what plays when (this file)
// Player works on any BaseAudioContext, so tools/audio_check.mjs runs this very code in an OfflineAudioContext.
// Nothing here touches `window` or `AudioContext` until audio.unlock() is called.
import { buildGraph, duck, Kit, LIMITS } from './audio_engine.js';
import { SOUNDS, lenOf, reelStops } from './audio_sfx.js';
import { newMusic, scheduleMusic } from './audio_music.js';

export { SOUNDS, lenOf, reelStops };
export const DEFAULT_VOLUME = 0.7;
export const MUSIC_LEVEL = 0.58; // the music bus: it sits well under the effects
const LOOKAHEAD = 0.25; // seconds of music booked ahead of the clock
const TICK_MS = 70; // how often the music timer runs
const FAST = 0.4; // a spin shorter than this is "at speed": sounds are thinned out
const MID = 0.75; // shorter than this: no long whirr, two reel stops

const STEP_BACK = 0.55; // what a celebration drops to when a bigger or newer one starts over it
const RANK = { none: 0, win: 1, big: 2, mega: 3, insane: 4 };
const UI = { click: 'uiClick', buy: 'uiBuy', deny: 'uiDeny', tab: 'uiTab', open: 'uiOpen', close: 'uiClose', lever: 'uiLever', bet: 'uiBet' };

// Decides what plays when, on one audio context.
export class Player {
  constructor(ctx, { rnd = Math.random, volume = DEFAULT_VOLUME, linear = false } = {}) {
    this.ctx = ctx;
    this.g = buildGraph(ctx, rnd, { linear }); // linear: without the limiter (the check measures what the limiter changes)
    this.volume = volume;
    this.muted = false;
    this.g.out.gain.value = volume;
    this.last = {}; // sound name -> when it last played
    this.front = []; // the celebrations that are sounding: { kit, until, rank, level }
    this.spinDur = 1.1; // the length of the latest spin: how fast the machine runs
    this.hot = false; // a meltdown is on
    this.game = null;
    this.betSeen = null;
    this.leverAt = -9;
    this.buyAt = -9;
    this.popAt = -9; this.popChain = 0;
    this.spins = 0; this.wins = 0;
    this.deferLoot = false; // true: handle() leaves 'set', 'crate_unlock' and 'ending' to play(), for a UI that times them itself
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
    // tenth meltdown in five minutes is not as loud as the first of the night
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

  // Interface sounds. `arg` is optional: for 'bet', +1 or -1 (without it the direction is read off the game).
  ui(name, arg) {
    const sound = UI[name];
    if (!sound) return;
    const o = {};
    if (name === 'lever') this.leverAt = this.ctx.currentTime;
    if (name === 'buy') this.buyAt = this.ctx.currentTime;
    if (name === 'bet') {
      const ix = this.game ? this.game.betIx : null;
      o.dir = typeof arg === 'number' ? Math.sign(arg) : (ix !== null && this.betSeen !== null ? Math.sign(ix - this.betSeen) : 0);
      this.betSeen = ix;
    }
    this.play(sound, o);
  }

  // The crate reveal stinger: 'C' 'U' 'R' 'E' 'L' 'M', plus a "new!" sparkle on top.
  reveal(rarity, isNew) {
    const now = this.ctx.currentTime;
    let ok = false;
    if (rarity === 'C' || rarity === 'U') {
      // a flurry of small pops climbs the scale
      this.popChain = now - this.popAt < 0.45 ? this.popChain + 1 : 0;
      this.popAt = now;
      ok = this.play(rarity === 'C' ? 'revealC' : 'revealU', { step: this.popChain });
    } else if (rarity === 'R') ok = this.play('revealR');
    else if (rarity === 'E') ok = this.play('revealE') || this.play('revealR');
    else if (rarity === 'L') ok = this.play('revealL') || this.play('revealR', { force: true });
    else if (rarity === 'M') ok = this.play('revealM') || this.play('revealL', { force: true });
    if (isNew && ok) this.play('newTag', {}, rarity === 'C' || rarity === 'U' ? 0.03 : 0.09);
  }

  // Everything that follows from the game's events of one frame. A frame with a pile of events (a test that
  // jumps ahead, a slow frame) plays the biggest of each kind once, never the pile.
  handle(events, game) {
    if (game) {
      this.game = game;
      this.hot = !!(game.melt && (game.melt.left > 0 || (game.spin && game.spin.free)));
    }
    if (events && events.length && !this.muted) this._events(events, game || this.game || {});
    if (game) this.betSeen = game.betIx;
  }
  _events(events, game) {
    let start = null; let end = null; let endRank = -1; let lastEnd = null;
    let meltStart = false; let meltMore = false; let meltEnd = false;
    let upgrade = false; let stage = false; let crate = 0; let set = null; let unlock = false; let ending = false;
    for (const e of events) {
      switch (e && e.type) {
        case 'spin_start': start = e; break;
        case 'spin_end': {
          const rank = e.jackpot > 0 ? 5 : (RANK[e.tier] || 0);
          if (rank >= endRank) { end = e; endRank = rank; }
          lastEnd = e;
          break;
        }
        case 'melt_start': meltStart = true; this.hot = true; break;
        case 'melt_more': meltMore = true; break;
        case 'melt_end': meltEnd = true; break;
        case 'upgrade': upgrade = true; break;
        case 'stage': stage = true; break;
        case 'crate': crate = Math.max(crate, e.n || 1); break;
        case 'set': if (set !== 'full') set = e.kind; break;
        case 'crate_unlock': unlock = true; break;
        case 'ending': ending = true; break;
        default: break;
      }
    }
    if (start) this.spinDur = start.dur || this.spinDur;
    const fast = this.spinDur < FAST;
    const now = this.ctx.currentTime;

    if (end) {
      if (endRank === 5) { if (!this.play('jackpot')) this.play('jackpotMini', { fresh: 20 }); }
      else if (endRank === 4) { if (!this.play('insane') && !this.play('mega')) this.play('bigMini'); }
      else if (endRank === 3) { if (!this.play('mega', { fresh: 40 })) this.play('bigMini'); }
      else if (endRank === 2) { if (!this.play('big', fast ? { gap: 6, fresh: 30 } : {})) this.play('bigMini', fast ? { fresh: 12 } : {}); }
      else if (endRank === 1) {
        const avg = (end.bet || 1) * (typeof game.ev === 'function' ? game.ev() : 3);
        const size = Math.max(0, Math.min(1, end.total / (avg * 4)));
        const tones = this.musicOn && this.music ? this.music.tones : null;
        this.play('win', { size, fast, tones: tones ? tones.slice(0, 5) : undefined, n: this.wins++, gap: fast ? 0.16 : 0.11 });
      }
    }
    if (lastEnd) {
      const e = lastEnd;
      if (e.lucky > 0) this.play('lucky', { fast, gap: fast ? 5 : 1 });
      if (e.refund > 0) this.play('refund', { fast, gap: fast ? 2.5 : 0.4 });
      if (!meltStart && !meltMore) {
        if (e.fires === 2) this.play('fire2', { fast, gap: fast ? 2.5 : 0.3 });
        else if (e.fires === 1) this.play('fire1', { fast, gap: fast ? 3 : 0.3 });
      }
    }
    const fresh = fast ? 40 : 0; // at speed a meltdown comes every quarter of a minute
    if (meltStart) this.play('melt', { fast, fresh });
    else if (meltMore) this.play('more', { fresh: fresh / 2 });
    if (meltEnd && !meltStart) this.play('meltEnd', { fast, fresh });

    if (start) {
      const mode = fast ? 'fast' : this.spinDur < MID ? 'mid' : 'full';
      this.play('spin', { dur: start.dur, cols: game.cols || (start.grid ? start.grid.length : 3), free: !!start.free, mode, lever: now - this.leverAt > 0.25, n: this.spins++ });
    }

    if (stage) this.play('stage');
    else if (upgrade) this.play('upgrade', { gain: now - this.buyAt < 0.15 ? 0.75 : 1 }); // ui('buy') has just clicked: make room for it
    if (crate) this.play(crate >= 100 ? 'crate100' : crate >= 10 ? 'crate10' : 'crate');
    if (!this.deferLoot) {
      // After a crate these wait for the reveal: the crate shakes for about 0.8 s (longer for 10 or 100), the
      // UI plays the stinger of the best drop (audio.reveal), and then comes the jingle.
      const wait = crate >= 100 ? 2.4 : crate >= 10 ? 1.9 : crate ? 1.7 : 0;
      if (ending) this.play('ending', {}, wait);
      else {
        if (set) this.play(set === 'full' ? 'setFull' : 'set', {}, wait);
        if (unlock) this.play('unlock', {}, wait + (set ? lenOf(set === 'full' ? 'setFull' : 'set') * 0.7 : 0));
      }
    }
  }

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

const st = { ctx: null, player: null, wanted: false, volume: DEFAULT_VOLUME, music: true, muted: false, timer: null, sleep: null, asked: 0, hooked: false, defer: false };

function boot() {
  if (st.ctx || typeof window === 'undefined') return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    try { st.ctx = new AC({ latencyHint: 'interactive' }); } catch { st.ctx = new AC(); }
    // everything is built here, inside the first click, so that no sound ever waits for a buffer or a graph
    st.player = new Player(st.ctx, { volume: st.volume });
    st.player.deferLoot = st.defer;
    st.player.setMusic(st.music);
    if (!st.hooked) {
      st.hooked = true;
      document.addEventListener('visibilitychange', visibility);
    }
    st.timer = setInterval(() => { if (st.player && !document.hidden) st.player.tick(); }, TICK_MS);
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
  handle(events, game) {
    const p = live();
    if (p) safe(() => p.handle(events, game));
    else if (st.player && game) { st.player.game = game; st.player.betSeen = game.betIx; }
  },
  ui(name, arg) { const p = live(); if (p) safe(() => p.ui(name, arg)); },
  reveal(rarity, isNew) { const p = live(); if (p) safe(() => p.reveal(rarity, isNew)); },
  // Not in the contract, for a UI that wants to time a jingle itself: any name of SOUNDS ('set', 'setFull',
  // 'unlock', 'ending' ...). Set audio.deferLoot(true) and handle() leaves those four to this.
  play(name, opts) { const p = live(); return p ? p.play(name, opts) : false; },
  deferLoot(on = true) { st.defer = !!on; if (st.player) st.player.deferLoot = st.defer; },
  get debug() { return st; },
};
