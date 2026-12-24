// Reads on-screen text aloud when it has a recording (VOICE, audio.js): a card's question, a result, a toast, a
// comparison's "try it", the fight monitor's verdict (Prady, 24 Dec: "the user is not able to understand many
// things without voiceover"). Which text is voiced is decided only by the line list: any visible text block whose
// exact words have a recording is read when it appears or changes. A card's question and the line under it are
// one clip (key "<h2> <p>"). Reads queue behind character lines (Speech.read) and never cut one off.
// Not read here: the speech bubble (ui.say speaks it), the hint card (showHint speaks it), buttons and labels.
import { VOICE } from './audio.js';

const SKIP = '#say, #hud, #hint, .pin, .twin-tag, .tag, button, svg, .lcd, .stamp, #title, #boot, .nudge-label';
const norm = (t) => t.replace(/\s+/g, ' ').trim();
const shown = (el) => el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';

export function startReader(root, speech) {
  const done = new WeakMap();   // element → the text last queued for it (a changed text reads again)
  let pending = new Set(), timer = 0;

  const consider = (el) => {
    if (!el || el.nodeType !== 1 || el.closest(SKIP)) return;
    let t = norm(el.textContent);
    // a card's question: read with the line under it when that pair is one recording
    if (el.tagName === 'H2') {
      const p = el.nextElementSibling;
      const pair = p && p.tagName === 'P' ? norm(el.textContent + ' ' + p.textContent) : '';
      if (pair && VOICE[pair]) { t = pair; done.set(p, norm(p.textContent)); }
    }
    // a sentence after a leading tag ("TAP", "TRY IT", "DECIDE") is keyed without the tag
    const lead = el.firstChild && el.firstChild.nodeType === 1 ? el.firstChild : null;
    if (!VOICE[t] && lead && /^(B|SPAN|I)$/.test(lead.tagName)) t = norm(el.textContent.slice(lead.textContent.length));
    if (!VOICE[t] || done.get(el) === t) return;
    done.set(el, t);
    speech.read(t, () => shown(el) && (norm(el.textContent) === t || t.startsWith(norm(el.textContent))));
  };
  // the text blocks inside an added or changed node, in reading order (a question before its answer)
  const flush = () => {
    timer = 0;
    if (!speech.enabled) { pending.clear(); return; }
    const blocks = [];
    for (const n of pending) {
      if (!n.isConnected) continue;
      const el = n.nodeType === 3 ? n.parentElement : n;
      if (!el) continue;
      blocks.push(el.closest('h2, p, li, b, div, span') || el);
      if (el.querySelectorAll) blocks.push(...el.querySelectorAll('h2, p, li, b, div, span'));
    }
    pending = new Set();
    const key = (el) => { const t = norm(el.textContent), lead = el.firstChild && el.firstChild.nodeType === 1 ? el.firstChild : null; return VOICE[t] ? t : lead ? norm(el.textContent.slice(lead.textContent.length)) : t; };
    const leaf = blocks.filter((el, i) => blocks.indexOf(el) === i && (el.tagName === 'H2' || VOICE[key(el)]));
    leaf.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    // h2 first: it may claim the line under it
    for (const el of leaf.filter((e) => e.tagName === 'H2')) consider(el);
    for (const el of leaf.filter((e) => e.tagName !== 'H2')) consider(el);
  };
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') pending.add(m.target);
      else m.addedNodes.forEach((n) => pending.add(n.nodeType === 3 ? n.parentElement || n : n));
      if (m.type === 'childList' && !m.addedNodes.length) continue;
      if (m.type === 'childList' && m.target && m.target.nodeType === 1) pending.add(m.target);   // textContent = '…' replaces the text node
    }
    if (!timer) timer = setTimeout(flush, 180);
  });
  mo.observe(root, { childList: true, subtree: true, characterData: true });
  return { stop: () => mo.disconnect() };
}
