// QA mode: press Q anywhere (outside a text box) to open a level list and jump straight to any screen.
// A jump reloads the page and starts that screen fresh, so no half-finished screen keeps running underneath.
// The jump waits for one click: browsers only allow sound after a click, and it keeps sound on if it was on.
import { h } from './ui.js';

const KEY = 'skai_qa_jump';
const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export function installQA({ screens, current, soundOn }) {
  let panel = null;
  const close = () => { if (panel) { panel.remove(); panel = null; } };
  const jump = (id) => {
    try { sessionStorage.setItem(KEY, JSON.stringify({ id, sound: soundOn() })); } catch {}
    location.hash = '';
    location.reload();
  };
  const open = () => {
    const here = current();
    const item = (id, label) => h('button', { class: `qa-item${id === here ? ' here' : ''}`, onclick: () => jump(id) },
      h('b', {}, id === 'lohentry' ? 'FX' : id.toUpperCase()), h('span', {}, label));
    panel = h('div', { id: 'qa', role: 'dialog', 'aria-label': 'QA level jump' },
      h('div', { class: 'qa-head' }, h('span', {}, 'QA · JUMP TO LEVEL'), h('button', { class: 'qa-x', 'aria-label': 'Close', onclick: close }, '×')),
      h('div', { class: 'qa-list' },
        ...screens.map((s) => item(s.id, `${s.title}`)),
        item('lohentry', 'Lohdaitya entry only'),
        item('title', 'Title screen')),
      h('p', { class: 'qa-foot' }, 'Q or Esc to close · the level restarts fresh'));
    document.body.append(panel);
  };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    if (e.key === 'Escape' && panel) { close(); return; }
    if (e.key.toLowerCase() !== 'q' || e.repeat) return;
    e.preventDefault();
    if (panel) close(); else open();
  });
}

// On boot: if a QA jump is pending, show a one-click gate, then hand over to start(id, sound).
export function pendingQAJump(start) {
  let raw = null;
  try { raw = sessionStorage.getItem(KEY); if (raw) sessionStorage.removeItem(KEY); } catch { return false; }   // storage blocked (some LMS frames)
  if (!raw) return false;
  let jump;
  try { jump = JSON.parse(raw); } catch { return false; }
  const gate = h('div', { id: 'qa-gate' },
    h('div', {},
      h('p', {}, 'QA MODE'),
      h('h2', {}, jump.id === 'title' ? 'Title screen' : jump.id === 'lohentry' ? 'Lohdaitya entry' : `Jump to ${jump.id.toUpperCase()}`),
      h('button', { class: 'btn' }, jump.sound ? 'Start (sound on)' : 'Start'),
      h('p', { class: 'qa-foot' }, 'Press Q any time to pick another level')));
  gate.querySelector('button').onclick = () => { gate.remove(); start(jump.id, jump.sound); };
  document.body.append(gate);
  return true;
}
