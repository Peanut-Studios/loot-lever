// The settings modal: sound, pop-ups, notices, click-to-drop, the frame rate, save codes and the reset.
import { $, text, pop, sprite } from './ui_dom.js';

const RESET_WORDS = ['RESET GAME', 'SURE? CLICK AGAIN', 'REALLY WIPE IT ALL?'];

// What the frame rate comes to on this screen, and what draws the machine. A browser that draws without
// the graphics card is the usual reason for a slow, hot game, so that gets said in plain words.
export function screenNote(view) {
  const sc = view && view.screen ? view.screen() : null;
  if (!sc) return '';
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rate = `Your screen shows ${sc.hz} frames a second. The machine draws ${sc.fps} of them while something moves, and none while it rests.`;
  if (sc.software) return `${rate} <b class="warn">Your browser is drawing without your graphics card (${esc(sc.name)}), so the game runs slow and hot. Turn on hardware acceleration in the browser's settings.</b>`;
  return sc.name ? `${rate} Drawn by ${esc(sc.name)}.` : rate;
}

export function settingsModal(s, view) {
  const toggle = (key, on, label) => `<button class="toggle${on ? ' on' : ''}" data-set="${key}" aria-label="${label}"><i></i></button>`;
  const seg = (key, now, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(now) === String(v) ? 'on' : ''}" data-set="${key}" data-val="${v}">${l}</button>`).join('')}</div>`;
  return {
    cls: 'm-settings',
    title: 'SETTINGS',
    body: '<div class="set-grid">'
      + `<div class="set-row"><label>VOLUME</label><input type="range" min="0" max="100" step="1" value="${Math.round(s.volume * 100)}" data-set="volume" aria-label="Volume"><b class="set-val" id="volVal">${Math.round(s.volume * 100)}%</b></div>`
      + `<div class="set-row"><label>SOUND</label>${toggle('sound', !s.muted, 'Sound')}<label class="second">MUSIC</label>${toggle('music', s.music, 'Music')}</div>`
      + `<div class="set-row"><label>POP-UPS</label>${seg('popups', s.popups, [['all', 'ALL'], ['rare', 'RARE +'], ['legend', 'LEGENDARY +'], ['mythic', 'MYTHIC']])}</div>`
      + '<p class="set-hint">Which new prizes get the big card. The others get a small notice.</p>'
      + `<div class="set-row"><label>NOTICES</label>${toggle('notices', s.notices, 'Notices')}<span class="set-side">Small notes for new prizes, level ups and lucky drops.</span></div>`
      + `<div class="set-row"><label>CLICK TO DROP</label>${toggle('clickDrop', s.clickDrop, 'Click to drop')}<span class="set-side">A click in the machine sends the claw there and drops it. Off: it only moves, and DROP drops.</span></div>`
      + `<div class="set-row"><label>FRAME RATE</label>${seg('fps', s.fps, [[60, 'SMOOTH'], [30, '30']])}<span class="set-side">30 is easier on a warm laptop.</span></div>`
      + `<p class="set-hint" id="screenNote">${screenNote(view)}</p>`
      + '</div>'
      + `<div class="set-save"><h3>${sprite('ic_save')}SAVE CODE</h3>`
      + '<p class="set-hint">The game saves by itself. A save code moves your game to another browser.</p>'
      + '<textarea id="saveCode" spellcheck="false" placeholder="EXPORT writes your code here. To load one, paste it and press LOAD."></textarea>'
      + '<div class="set-btns"><button class="jelly cyan" data-do="export">EXPORT</button><button class="jelly lime" data-do="import">LOAD</button>'
      + '<span class="grow"></span><button class="jelly red" data-do="reset">RESET GAME</button></div>'
      + '<p class="set-msg" id="setMsg"></p></div>',
  };
}

// A click on a toggle or a choice ([data-set]).
export function onSetting(ui, t) {
  const s = ui.settings;
  const key = t.dataset.set;
  if (key === 'volume') return;
  ui.audio.ui('tab');
  if (key === 'popups' || key === 'fps') {
    ui.actions.setSetting(key, key === 'fps' ? Number(t.dataset.val) : t.dataset.val);
    for (const b of t.parentElement.children) b.classList.toggle('on', String(s[key]) === b.dataset.val);
    if (key === 'fps' && $('#screenNote')) $('#screenNote').innerHTML = screenNote(ui.view);
  } else if (key === 'sound') {
    ui.actions.setSetting('muted', !s.muted);
    t.classList.toggle('on', !s.muted);
  } else if (key === 'music' || key === 'notices' || key === 'clickDrop') {
    ui.actions.setSetting(key, !s[key]);
    t.classList.toggle('on', !!s[key]);
  }
}

export function onSave(ui, t) {
  const box = $('#saveCode');
  const msg = $('#setMsg');
  const say = (m, bad = false) => { msg.textContent = m; msg.classList.toggle('bad', bad); };
  const what = t.dataset.do;
  ui.audio.ui('click');
  if (what !== 'reset' && ui.resetStep) { ui.resetStep = 0; text($('[data-do="reset"]'), RESET_WORDS[0]); }
  if (what === 'export') {
    box.value = ui.actions.exportSave();
    box.focus(); box.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { copied = false; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(box.value).catch(() => {});
    say(copied ? 'Your save code is in the box and on the clipboard.' : 'Your save code is in the box: copy it and keep it safe.');
  } else if (what === 'import') {
    const code = box.value.trim();
    if (!code) { say('Paste a save code in the box first.', true); return; }
    if (ui.actions.importSave(code)) { ui.closeModal(); ui.toasts.add('<b>SAVE LOADED</b> Welcome back.', { kind: 'good', ico: 'ic_save' }); } else say('That is not a Loot Lever save code.', true);
  } else if (what === 'reset') {
    ui.resetStep++;
    if (ui.resetStep < RESET_WORDS.length) {
      text(t, RESET_WORDS[ui.resetStep]);
      say(ui.resetStep === 1 ? 'This wipes all coins, upgrades and prizes.' : 'Last warning: there is no undo.', true);
      pop(t, 'pop');
    } else { ui.resetStep = 0; ui.actions.reset(); }
  }
}
