// Speech bubbles (Draft 16). One comic bubble per line, in the speaker's own style (Codex art, src/assets/bubbles,
// made by tools/ui/bubbles.py), sized to the words and placed where it covers nothing the student needs.
//
// • The skin is a 9-slice: corners and the tail never stretch, only the plain straight edges do (border-image on
//   #say::before), so any line fits without distorting the art. #say itself is the bubble's body: its padding is
//   the measured inside of the outline, so the text always sits inside, the same distance from both sides.
// • The text: 20 px, never shrunk. The narrowest of a few widths that gives the wanted lines (1 short, 2 most,
//   3 long), then the narrowest width with that many lines (balanced), shrink-wrapped to the longest, centred.
// • Where: if the speaker is in the shot (a puppet sprite whose mouth is on screen), the tail points at the mouth.
//   Otherwise a small portrait docks at the edge and the tail points into it. Every candidate spot is scored by
//   how much it would cover (HUD, goal, tray, cards, comparison circles, pins, the robot arm) and the cleanest wins.
import gsap from 'gsap';
import { SKINS } from './bubble_skins.js';

const SKIN_OF = { Meera: 'meera', Vajrabahu: 'vajra', Anaya: 'anaya' };
const WIDTHS = [300, 400, 520, 660];   // text widths tried, design px
const FACE = 76;                        // docked portrait, design px
const SAFE = { l: 14, t: 58, r: 84, b: 14 };   // clear of the SKAI frame: top strip, progress rail on the right
// What a bubble must not cover (the line's own focus and the robot arm are added by the caller).
const KEEP = '#hud .sk-exit, #hud .sk-logo, #hud .sk-keys, #hud .sk-clock, #hud .sk-rail, #hud .sk-bulb, #hud .dist, #hint:not(.hidden), '
  + '#tray > *, .card, .decide, .mon, .twin-win, .twin-ring, .twin-foot, .twin-ctl, .twin-door, #pins .pin, .panelbox, .parts-row, '
  + '.namecard, .reply-panel, .inset-panel, .part-card, .cine-cap';

export const skinFor = (who) => SKINS[SKIN_OF[who] || 'plain'];

// Lays the words out and sizes the body. `txt` holds one <span> per word. Returns { w, h } of the body.
export function fitText(say, txt, skin) {
  const lines = () => { const s = new Set(); for (const n of txt.children) s.add(n.offsetTop); return s.size; };
  // fewest lines that read well: one short line, two for most, three for long ones (four only if it must)
  const chars = txt.textContent.length, want = chars <= 34 ? 1 : chars <= 100 ? 2 : 3;
  let W = WIDTHS[WIDTHS.length - 1], n = 0;
  for (const w of WIDTHS) { txt.style.width = w + 'px'; n = lines(); W = w; if (n <= want) break; }
  // balance: the narrowest width that keeps the same number of lines
  let lo = Math.max(120, W * 0.45), hi = W;
  while (hi - lo > 4) { const m = (lo + hi) / 2; txt.style.width = m + 'px'; if (lines() <= n) hi = m; else lo = m; }
  txt.style.width = hi + 'px';
  // shrink-wrap to the longest line (same breaks: every line already fits)
  const rows = new Map();
  for (const s of txt.children) { const r = rows.get(s.offsetTop) || [Infinity, -Infinity]; r[0] = Math.min(r[0], s.offsetLeft); r[1] = Math.max(r[1], s.offsetLeft + s.offsetWidth); rows.set(s.offsetTop, r); }
  let widest = 0; for (const [a, b] of rows.values()) widest = Math.max(widest, b - a);
  txt.style.width = Math.ceil(widest + 1) + 'px';
  return { w: say.offsetWidth, h: say.offsetHeight };
}

// Overlay (design px) box of an element.
export function boxOf(n, o) {
  const b = n.getBoundingClientRect(), q = o.getBoundingClientRect(), k = o.offsetWidth / (q.width || 1);
  return { l: (b.left - q.left) * k, t: (b.top - q.top) * k, r: (b.right - q.left) * k, b: (b.bottom - q.top) * k };
}
const area = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

export function keepRects(o, extra = []) {
  const out = [];
  o.querySelectorAll(KEEP).forEach((n) => {
    if (n.closest('.hidden') || (!n.offsetParent && getComputedStyle(n).position !== 'fixed')) return;
    const r = boxOf(n, o); if (r.r - r.l > 2 && r.b - r.t > 2) out.push(r);
  });
  for (const f of extra) { const r = typeof f === 'function' ? f() : f; if (r && r.l != null) out.push(r); }
  return out;
}

// Where the tail tip lands for a body at (0, 0) of size w × h; `flip` mirrors the art (tail on the right).
export const tipOf = (skin, w, h, flip) => ({ x: flip ? w - skin.tip.x : skin.tip.x, y: h + skin.tip.y });

// Scores a body rect (plus its face, if any): covered area, and a heavy price for leaving the safe frame.
function cost(rect, keep, W, H, face) {
  let c = 0;
  const parts = face ? [rect, face] : [rect];
  for (const p of parts) {
    for (const k of keep) c += area(p, k);
    c += 40 * (Math.max(0, SAFE.l - p.l) + Math.max(0, SAFE.t - p.t) + Math.max(0, p.r - (W - SAFE.r)) + Math.max(0, p.b - (H - SAFE.b))) * (p.b - p.t + p.r - p.l);
  }
  return c;
}

// Picks the spot. anchor: {x, y} (the speaker's mouth on screen) or null for a docked portrait.
// Returns { x, y, flip, face: {x, y} | null } in design px (x, y = the body's top-left).
export function place(skin, w, h, { anchor, keep, W, H, docked }) {
  keep = keep.slice();
  const opts = [];
  if (anchor) {
    // Beside the head (right, then left) or above it, never on it: the tail points toward the mouth from there.
    const hd = anchor.head || { l: anchor.x - 40, r: anchor.x + 40, t: anchor.y - 70, b: anchor.y + 20 };
    const gap = 8;
    const at = (tx, ty, flip, bias) => { const tp = tipOf(skin, w, h, flip); return { x: tx - tp.x, y: ty - tp.y, flip, face: null, bias, tip: { x: tx, y: ty } }; };
    const ty = Math.max(hd.t + tipOf(skin, w, h, false).y + 4, anchor.y - 18);   // the tip level with the mouth/cheek
    opts.push(at(hd.r + gap, ty, false, 0));                         // right of the head, tail down-left to him
    opts.push(at(hd.l - gap, ty, true, 300));                        // left of the head (mirrored)
    opts.push(at(anchor.x + 10, hd.t - gap, false, 900));            // above the head
    opts.push(at(anchor.x - 10, hd.t - gap, true, 1200));
    keep = [...keep, ...Array(8).fill(hd)];                           // covering the head is eight times worse than anything else
  } else if (docked) {
    // the face sits under the tail: tip touches its rim up and to the right of its centre
    const R = FACE / 2, dx = R * 0.62, dy = R * 0.78;
    const tp = tipOf(skin, w, h, false);
    const at = (fx, fy, bias) => ({ x: fx + dx - tp.x, y: fy - dy - tp.y, flip: false, face: { x: fx, y: fy }, bias });
    const top = SAFE.t + 6;
    opts.push(at(SAFE.l + 8 + R, top + tp.y + dy, 0));                       // top-left
    opts.push(at(W / 2 - w / 2 + tp.x - dx, top + tp.y + dy, 2500));            // top-centre
    opts.push(at(SAFE.l + 8 + R, H - 112 - R, 6000));                         // bottom-left, above the hint bulb
    opts.push(at(W - SAFE.r - w + tp.x - dx, top + tp.y + dy, 9000));          // top-right
  } else {
    opts.push({ x: W / 2 - w / 2, y: SAFE.t + 6, flip: false, face: null, bias: 0 });
  }
  let best = null;
  for (const o of opts) {
    const rect = { l: o.x, t: o.y, r: o.x + w, b: o.y + h + skin.tip.y };
    const f = o.face && { l: o.face.x - FACE / 2, t: o.face.y - FACE / 2, r: o.face.x + FACE / 2, b: o.face.y + FACE / 2 };
    const c = cost(rect, keep, W, H, f) + o.bias;
    if (!best || c < best.c) best = { ...o, c };
  }
  // never leave the frame sideways
  best.x = Math.min(Math.max(best.x, SAFE.l), W - SAFE.r - w);
  return best;
}

// Applies a skin to #say (CSS variables read by skai.css), mirrored or not.
export function dress(say, skin, flip) {
  const k = skin.k, s = skin.slice, i = skin.inset;
  const [il, ir] = flip ? [i.r, i.l] : [i.l, i.r];
  const st = say.style;
  // absolute: a relative url() inside a custom property resolves against the stylesheet that uses it
  st.setProperty('--bi', `url("${new URL(skin.url.replace(/^src\//, '../'), import.meta.url).href}")`);
  st.setProperty('--sl', `${s.t} ${s.r} ${s.b} ${s.l}`);
  st.setProperty('--bw', `${s.t * k}px ${s.r * k}px ${s.b * k}px ${s.l * k}px`);
  st.setProperty('--it', i.t + 'px'); st.setProperty('--ib', i.b + 'px'); st.setProperty('--il', il + 'px'); st.setProperty('--ir', ir + 'px');
  st.setProperty('--px', skin.pad.x + 'px'); st.setProperty('--pt', skin.pad.t + 'px'); st.setProperty('--pb', skin.pad.b + 'px');
  st.minWidth = skin.min.w + 'px'; st.minHeight = skin.min.h + 'px';
  say.classList.toggle('flip', !!flip);
  say.dataset.skin = skin.name;
}

export { FACE, gsap };
