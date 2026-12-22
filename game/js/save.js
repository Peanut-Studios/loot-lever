// Saving: localStorage plus an IndexedDB mirror, newest wins. itch.io runs games in an
// iframe where one of the two stores can be blocked, so both are tried on every save.
// Also: save codes (export / import) and the time away for offline pay.
import { SAVE_KEY } from './data.js';
import { Game } from './logic.js';

const DB_NAME = 'loot-lever';
const STORE = 'saves';

function lsOk() {
  try {
    const k = `${SAVE_KEY}.probe`;
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch { return false; }
}

function openDb() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
}

function parse(text) {
  if (!text || typeof text !== 'string') return null;
  try {
    const rec = JSON.parse(text);
    if (!rec || typeof rec !== 'object' || !rec.game || !Number.isFinite(rec.savedAt)) return null;
    return rec;
  } catch { return null; }
}

export class Saver {
  // enabled = false (the ?fresh=1 page): nothing is read or written.
  constructor({ enabled = true } = {}) {
    this.enabled = enabled;
    this.local = enabled && lsOk();
    this.db = null;
    this.lastSavedAt = 0;
    this.memory = null;
  }

  // 'both' | 'local' | 'idb' | 'memory': where saves go.
  get where() {
    if (this.local && this.db) return 'both';
    if (this.local) return 'local';
    if (this.db) return 'idb';
    return 'memory';
  }

  // Reads both stores. Returns { game, savedAt, settings } from the newer one, or null.
  async load(seed) {
    if (!this.enabled) return null;
    this.db = await openDb();
    let a = null;
    if (this.local) { try { a = parse(localStorage.getItem(SAVE_KEY)); } catch { a = null; } }
    let b = null;
    if (this.db) {
      b = await new Promise((resolve) => {
        try {
          const req = this.db.transaction(STORE, 'readonly').objectStore(STORE).get(SAVE_KEY);
          req.onsuccess = () => resolve(parse(req.result));
          req.onerror = () => resolve(null);
        } catch { resolve(null); }
      });
    }
    const recs = [a, b].filter(Boolean).sort((x, y) => y.savedAt - x.savedAt);
    for (const rec of recs) {
      try { return { game: Game.fromJSON(rec.game, seed), savedAt: rec.savedAt, settings: rec.settings || {} }; } catch { /* try the other store */ }
    }
    return null;
  }

  // Writes the game (and the player's settings) to every store that works.
  save(game, settings = {}) {
    const rec = { savedAt: Date.now(), game: game.toJSON(), settings };
    this.memory = rec;
    this.lastSavedAt = rec.savedAt;
    if (!this.enabled) return false;
    const text = JSON.stringify(rec);
    let ok = false;
    if (this.local) { try { localStorage.setItem(SAVE_KEY, text); ok = true; } catch { /* full or blocked */ } }
    if (this.db) {
      try { this.db.transaction(STORE, 'readwrite').objectStore(STORE).put(text, SAVE_KEY); ok = true; } catch { /* closed */ }
    }
    return ok;
  }

  wipe() {
    this.memory = null;
    if (!this.enabled) return;
    if (this.local) { try { localStorage.removeItem(SAVE_KEY); } catch { /* blocked */ } }
    if (this.db) { try { this.db.transaction(STORE, 'readwrite').objectStore(STORE).delete(SAVE_KEY); } catch { /* closed */ } }
  }
}

// A save code the player can copy out and paste back in.
export function exportCode(game, settings = {}) {
  const text = JSON.stringify({ savedAt: Date.now(), game: game.toJSON(), settings });
  return `LL1.${btoa(unescape(encodeURIComponent(text)))}`;
}
// Returns { game, settings } or null when the code is not a Loot Lever save.
export function importCode(code, seed) {
  try {
    const m = /^LL1\.([A-Za-z0-9+/=]+)$/.exec(String(code).trim());
    if (!m) return null;
    const rec = parse(decodeURIComponent(escape(atob(m[1]))));
    if (!rec) return null;
    return { game: Game.fromJSON(rec.game, seed), settings: rec.settings || {} };
  } catch { return null; }
}
