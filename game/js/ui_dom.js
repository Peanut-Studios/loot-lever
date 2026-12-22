// Small DOM and number helpers shared by the ui_*.js modules.
import { fmt, trim } from './data.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

// Writers that touch the page only when the value changed, so a button is never rebuilt under a click.
export function text(el, v) {
  v = String(v);
  if (!el || el.__t === v) return false;
  el.__t = v; el.textContent = v;
  return true;
}
export function attr(el, name, v) {
  const key = `__a_${name}`;
  if (!el || el[key] === v) return false;
  el[key] = v;
  if (v === null || v === false) el.removeAttribute(name); else el.setAttribute(name, v === true ? '' : v);
  return true;
}
export function cls(el, name, on) {
  const key = `__c_${name}`;
  on = !!on;
  if (!el || el[key] === on) return false;
  el[key] = on; el.classList.toggle(name, on);
  return true;
}
// A style property (or a --variable), written only when it changed.
export function css(el, name, v) {
  const key = `__s_${name}`;
  if (!el || el[key] === v) return false;
  el[key] = v; el.style.setProperty(name, v);
  return true;
}
// Restarts a one-shot CSS animation class.
export function pop(el, name = 'pop') {
  if (!el) return;
  el.classList.remove(name);
  void el.offsetWidth;
  el.classList.add(name);
}

export const sprite = (id, c = '') => `<img class="spr ${c}" src="assets/sprites/${id}.png" alt="" draggable="false">`;
export const coin = '<img class="spr coin" src="assets/sprites/ic_coin.png" alt="coins" draggable="false">';
// The picture of a prize (rendered from its 3D model by tools/prize_icons.mjs).
export const prizeSrc = (id) => `assets/prizes/${id}.png`;
export const prizeImg = (id, c = '') => `<img class="pic ${c}" src="${prizeSrc(id)}" alt="" draggable="false">`;
// A heading with a chrome or gold fill and a dark outline (two stacked layers).
export const chrome = (t, c = '') => `<span class="chrome ${c}" data-t="${esc(t)}"><span>${esc(t)}</span></span>`;
// 'FLUFFY FRIENDS' -> 'Fluffy Friends', for names inside a sentence.
export const nice = (name) => name.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

// Coins that may be smaller than one hundred keep their cents: 0.35, 4.2, 37.5, then 1,234 and 12.5K.
// Rounded down, so the page never shows more than there is.
export function money(n) {
  const a = Math.abs(n);
  if (!Number.isFinite(n)) return '∞';
  if (a < 10) return trim(Math.floor(n * 100 + 1e-6) / 100, 2);
  if (a < 100) return trim(Math.floor(n * 10 + 1e-6) / 10, 1);
  return fmt(n);
}
// A price: like money, but rounded up, so what is shown is always enough.
export function price(n) {
  if (!Number.isFinite(n)) return '∞';
  if (n < 10) return trim(Math.ceil(n * 100 - 1e-6) / 100, 2);
  if (n < 100) return trim(Math.ceil(n * 10 - 1e-6) / 10, 1);
  return fmt(Math.ceil(n - 1e-6));
}
// A multiplier: x1.5, x12.4, x350, x1.20M
export function mult(n) {
  if (!Number.isFinite(n)) return 'x∞';
  return `x${n >= 10000 ? fmt(n) : n >= 100 ? Math.round(n).toLocaleString('en-US') : trim(n, n >= 10 ? 1 : 2)}`;
}
// A chance: 0.54 -> "54%", 0.0115 -> "1.15%", 0.0005 -> "0.05%"
export function pct(p) {
  const v = p * 100;
  return `${trim(v, v >= 10 ? 1 : v >= 1 ? 2 : 3)}%`;
}
export const oneIn = (p) => (p > 0 ? `1 in ${Math.max(1, Math.round(1 / p)).toLocaleString('en-US')}` : 'never');
export function timeStr(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60); const s = sec % 60;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}
// A stopwatch time for big numbers: 45:11, 1:02:45
export function clock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60); const s = sec % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s).padStart(2, '0')}`;
}
