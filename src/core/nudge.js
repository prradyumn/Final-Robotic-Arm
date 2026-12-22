// Nudges (Draft 16, Prady: "the game should evidently make the user understand what to do next"). When a student
// hesitates or keeps clicking the wrong thing, the game shows the next action, a step at a time:
//   1 GLOW  a pulsing ring on the next control (or on every choice of a question)          ~6 s without progress
//   2 SHOW  a hand does the gesture on it (tap / drag / type), with a short label           ~14 s, or 3 stray clicks
//   3 HELP  the hint bulb lights up ("Need a hint?")                                       ~28 s, or 2 wrong answers
// Any progress puts it back to 0. It never points at the right answer: for choices it rings them all, and a
// question's ladder ends at the hint. It waits while someone speaks, during cinematics, the coach, a comparison
// zoom, a chapter card or a pop-up, so it never talks over the story.
//
// A screen says what it expects next with g.nudge.expect(target, opts) (an element, a selector, a function that
// returns an element / a 3D point / {x, y}, or a list of those: "any of these"); otherwise the nudge finds the
// obvious next control on screen itself (AUTO). expect() returns { done() }.
import gsap from 'gsap';
import { h } from './ui.js';

const T1 = 6000, T2 = 14000, T3 = 28000;
// The obvious next control, in order, when a screen didn't say. Done / disabled / hidden ones are skipped.
const AUTO = [
  ['.hot:not(.done)', 'tap'],
  ['.twin-ctl .chip.next', 'tap'],
  ['.decide .choice:not(.tried):not([disabled])', 'choose'],
  ['.reply-panel .choice:not([disabled])', 'choose'],
  ['.card .choice:not([disabled]):not(.sel)', 'choose'],
  ['.card input.num', 'type'],
  ['.card .btn:not([disabled]):not(.ghost)', 'tap'],
  ['#tray .btn:not([disabled]):not(.ghost)', 'tap'],
  ['.twin-ctl .next', 'tap'],
  ['.sk-modal .sk-actions .btn:not(.ghost)', 'tap'],
  ['.map-arrow:not([disabled])', 'drag'],
  ['#tray input[type=range]', 'slide'],
];
// Anything a student can legitimately press; a press anywhere else counts as a stray click.
const ACTIVE = 'button, input, select, textarea, label, a, [role="button"], [role="slider"], .hot, .choice, .chip, .pickchip, .spot, .grab, .drag, [draggable="true"], .lever, .knob, .pin.tap, .jt, .map-arrow, .pad, .reply, svg circle, #say';
// While any of these is on screen the nudge waits (and its clock stands still).
const BUSY = '#app.quiet, #app.suiting, #app.twinzoom, .cine, .coach-dim, .sk-modal, #chapter, #levelup:not(.hidden), .namecard, #story:not(.hidden), #title';
// Panels and controls the hand's label should not cover (same idea as the speech bubble's keep-outs).
const KEEP = '#hud .sk-exit, #hud .sk-logo, #hud .sk-keys, #hud .sk-clock, #hud .sk-rail, #hud .sk-bulb, #hint:not(.hidden), #say:not(.hidden), '
  + '#tray > *, .card, .decide, .mon, .twin-win, .twin-ring, .twin-foot, .twin-ctl > *, #pins .pin, .panelbox, .parts-row, .reply-panel, '
  + '.inset-panel, .part-card, .twin-table, .twin-try, #goal, button, .chip, .choice';
const VERB = { tap: 'TAP', drag: 'DRAG', type: 'TYPE', choose: 'CHOOSE', slide: 'SLIDE' };
const HAND = '<svg viewBox="0 0 48 48" width="54" height="54" aria-hidden="true"><path d="M18 26V9a3 3 0 0 1 6 0v12l2-.4V8a3 3 0 0 1 6 0v13l2 .3V11a3 3 0 0 1 6 0v18c0 9-5 15-13 15-6 0-9-3-12-8l-6-9a3 3 0 0 1 5-3z" fill="#fff8ec" stroke="#071848" stroke-width="2.2" stroke-linejoin="round"/></svg>';

export class Nudge {
  constructor(g) {
    this.g = g; this.ui = g.ui;
    this.level = 0; this.want = null; this.fails = 0; this.strays = [];
    this.last = performance.now();
    this.layer = h('div', { id: 'nudge', 'aria-hidden': 'true' });
    this.ui.overlay.append(this.layer);
    // every press: progress if it hit something real, a stray if not
    document.addEventListener('pointerdown', (e) => this.press(e), true);
    document.addEventListener('keydown', () => this.progress(), true);
    this.timer = setInterval(() => this.tick(), 400);
  }

  // ---- what the screen expects next
  // step: () => ({ target, gesture, dx, dy, label, question }) | null, for a task whose next action changes as it goes
  expect(target, { gesture = 'tap', dx = 90, dy = 0, label = '', question = false, step = null } = {}) {
    const want = { target, gesture, dx, dy, label, question, step };
    this.want = want; this.fails = 0; this.progress();
    return { done: () => { if (this.want === want) { this.want = null; this.progress(); } } };
  }
  // a wrong answer (g.fail): two in a row light the hint; the answer itself is never shown
  failed() { this.fails++; this.last = performance.now(); if (this.fails >= 2) this.show(3); else this.show(0); }
  // anything moved forward (a goal step ticked, a new line, a screen change): start over, quietly
  progress() { this.last = performance.now(); this.strays.length = 0; this.boost = 0; if (this.level) this.show(0); }
  reset() { this.want = null; this.fails = 0; this.progress(); }

  press(e) {
    const el = e.target instanceof Element ? e.target : null;
    if (!el || el.closest('#qa, .hudmenu, .sk-keys, .sk-exit')) { this.last = performance.now(); return; }
    const t = this.resolve();
    const onTarget = t && t.els && t.els.some((n) => n === el || n.contains(el));
    const real = el.closest(ACTIVE) && !el.closest('[disabled], .disabled');
    // a press on the 3D view is real when the next action is a drag or a point in the scene
    const scene = el.tagName === 'CANVAS' && t && (t.pts.length || this.want?.gesture === 'drag');
    if (onTarget || (real && !el.closest('[disabled]')) || scene) { this.progress(); return; }
    // stray: the background, a disabled button, the same dead spot again and again
    const now = performance.now();
    this.strays = this.strays.filter((s) => now - s < 6000); this.strays.push(now);
    this.last = now - T1 + 1200;                       // a stray press brings the glow on soon
    if (this.strays.length >= 3) { this.boost = 2; this.show(2); }   // three in a few seconds: show the gesture, and keep it until they act
  }

  busy() {
    const ui = this.ui;
    if (ui.say_ && !ui.say_.classList.contains('hidden')) return true;
    if (this.g.paused || !ui.overlay.isConnected) return true;
    return !!document.querySelector(BUSY);
  }

  tick() {
    if (this.busy()) { this.last = performance.now(); if (this.level) this.show(0); return; }
    const t = this.resolve();
    if (!t) { if (this.level) this.show(0); this.last = performance.now(); return; }
    const idle = performance.now() - this.last;
    const hints = !!(this.g.hints && this.g.hints.tiers && this.g.hints.tiers.length);
    let want = idle > T3 && hints ? 3 : idle > T2 ? 2 : idle > T1 ? 1 : 0;
    if (this.boost) want = Math.max(want, this.boost);
    if (this.level === 3 && want < 3 && this.fails >= 2) want = 3;
    if (t.question && want === 2) want = 1;            // a question: ring the choices, never a hand on one
    if (want !== this.level || (want && this.dirty(t))) this.show(want, t);
  }

  // ---- where the next action is: { els, pts, gesture, question, label }
  resolve() {
    const o = this.ui.overlay;
    const vis = (n) => n && n.isConnected && n.getClientRects().length && !n.closest('.hidden') && getComputedStyle(n).visibility !== 'hidden' && !n.matches('[disabled], .done');
    const pick = (x) => {
      if (!x) return [];
      if (Array.isArray(x)) return x.flatMap(pick);
      if (typeof x === 'string') return [...o.querySelectorAll(x)];
      if (typeof x === 'function') return pick(x());
      return [x];
    };
    let els = [], pts = [], gesture = 'tap', question = false, label = '';
    let dx = 90, dy = 0;
    if (this.want) {
      let w = this.want;
      if (w.step) { const sp = w.step(); if (!sp) return null; w = { ...w, ...sp }; }
      dx = w.dx ?? 90; dy = w.dy ?? 0;
      for (const x of pick(w.target)) {
        if (x instanceof Element) { if (vis(x)) els.push(x); }
        else if (x && x.isVector3) { const s = this.ui.toScreen(x); if (s.x > 0 && s.y > 0 && s.x < o.offsetWidth && s.y < o.offsetHeight) pts.push(s); }
        else if (x && x.x != null) pts.push(x);
      }
      gesture = w.gesture; question = w.question; label = w.label;
    } else {
      for (const [sel, g] of AUTO) {
        const found = [...o.querySelectorAll(sel)].filter(vis);
        if (!found.length) continue;
        gesture = g; question = g === 'choose';
        els = g === 'choose' ? found : [found[0]];
        break;
      }
    }
    if (!els.length && !pts.length) return null;
    if (gesture === 'choose') question = true;
    return { els, pts, gesture, question, dx, dy, label: label || this.stepText() };
  }
  stepText() {
    const s = document.querySelector('#goal .gs.now, #goal li.now, #goal .now');
    return s ? s.textContent.trim().replace(/\s+/g, ' ').slice(0, 60) : '';
  }
  // redraw when the next action changes (a slider step becomes the Test button), not every tick
  dirty(t) { const k = t.els.map((e) => e.tagName + (e.getAttribute('class') || '') + (e.textContent || '').slice(0, 16)).join('|') + ':' + t.pts.length + t.gesture; const d = k !== this._k; this._k = k; return d; }

  // ---- drawing
  show(level, t = level ? this.resolve() : null) {
    this.level = level;
    gsap.killTweensOf(this.layer.querySelectorAll('*'));
    this.layer.innerHTML = '';
    this._slotKey = null;
    this.ui.hintBtn && this.ui.hintBtn.classList.toggle('nd-bulb', level === 3);
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
    if (!level || !t) return;
    const reduced = this.g.stage && this.g.stage.reduced;
    if (level === 3) {
      const b = this.ui.hintBtn; if (!b) return;
      const tip = h('div', { class: 'nd-label nd-hint' }, h('b', {}, 'STUCK?'), 'Tap the bulb for a hint');
      this.layer.append(tip);
      const place = () => { const r = this.box(b); tip.style.left = r.r + 14 + 'px'; tip.style.top = (r.t + r.b) / 2 - 20 + 'px'; };
      place();
      if (!reduced) gsap.fromTo(tip, { x: -8, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, ease: 'back.out(2)' });
      return;
    }
    // rings around every target (one per element / point)
    const rings = [...t.els.map((el) => ({ el })), ...t.pts.map((p) => ({ p }))].slice(0, 6).map((r) => {
      r.node = h('div', { class: 'nd-ring' + (r.p ? ' pt' : '') + (reduced ? ' still' : '') });
      this.layer.append(r.node); return r;
    });
    let hand = null, tag = null;
    if (level >= 2) {
      hand = h('div', { class: 'nd-hand' }); hand.innerHTML = HAND;
      tag = h('div', { class: 'nd-label' }, h('b', {}, VERB[t.gesture] || 'TAP'), t.label || (t.gesture === 'drag' ? 'Drag it' : 'Tap here'));
      this.layer.append(hand, tag);
      this.ui.goalPeek && this.ui.goalPeek(4500);
      if (!reduced) {
        const { dx, dy } = t;
        const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.4, data: 'dom' });
        if (t.gesture === 'drag' || t.gesture === 'slide') tl.fromTo(hand, { x: 0, y: 0, scale: 1 }, { scale: 0.88, duration: 0.25 }).to(hand, { x: dx, y: dy, duration: 0.9, ease: 'power2.inOut' }).to(hand, { scale: 1, duration: 0.2 }).to(hand, { x: 0, y: 0, duration: 0.5, ease: 'power1.inOut' });
        else tl.fromTo(hand, { scale: 1, y: 0 }, { scale: 0.84, y: 4, duration: 0.22, ease: 'power2.in' }).to(hand, { scale: 1, y: 0, duration: 0.3, ease: 'back.out(3)' }).to({}, { duration: 0.5 });
      }
    }
    const o = this.ui.overlay;
    const place = () => {
      let first = null;
      for (const r of rings) {
        let b;
        if (r.el) { if (!r.el.isConnected) continue; b = this.box(r.el); const pad = 7; b = { l: b.l - pad, t: b.t - pad, r: b.r + pad, b: b.b + pad }; }
        else b = { l: r.p.x - 34, t: r.p.y - 34, r: r.p.x + 34, b: r.p.y + 34 };
        Object.assign(r.node.style, { left: b.l + 'px', top: b.t + 'px', width: b.r - b.l + 'px', height: b.b - b.t + 'px' });
        if (!first) first = b;
      }
      if (hand && first) {
        // the hand points from below-right of the first target; the label sits beside it, inside the frame
        const cx = (first.l + first.r) / 2, cy = (first.t + first.b) / 2;
        const hx = Math.min(cx + 6, o.offsetWidth - 120), hy = Math.min(cy + 4, o.offsetHeight - 70);
        hand.style.left = hx + 'px'; hand.style.top = hy + 'px';
        // the label takes the free spot (below, right, left, above) that covers the fewest panels and controls
        const key = Math.round(hx / 6) + ',' + Math.round(hy / 6), now = performance.now();
        if (key !== this._slotKey || now - this._slotT > 600) {
          this._slotKey = key; this._slotT = now;
          const W = tag.offsetWidth || 300, H = tag.offsetHeight || 40, ow = o.offsetWidth, oh = o.offsetHeight;
          const mid = (first.t + first.b) / 2 - H / 2;
          const low = Math.max(first.b + 8, hy + 58 - H);
          const slots = [[hx - 40, hy + 60], [hx + 58, mid], [first.l - W - 16, mid], [hx - 40, first.t - H - 14], [hx + 52, low], [hx - W - 6, low]];
          const own = t.els.filter((e) => e.isConnected);
          const seen = (n) => !n.checkVisibility || n.checkVisibility({ opacityProperty: true, visibilityProperty: true });
          const obs = [...o.querySelectorAll(KEEP)].filter((n) => !n.closest('#nudge') && !own.some((e) => n === e || n.contains(e)) && seen(n))
            .map((n) => this.box(n)).filter((b) => b.r - b.l > 2 && b.b - b.t > 2);
          own.forEach((e) => { const b = this.box(e); obs.push(b); });
          obs.push({ l: hx, t: hy, r: hx + 54, b: hy + 54 });
          let best = null;
          for (const [x0, y0] of slots) {
            const x = Math.max(14, Math.min(x0, ow - W - 14)), y = Math.max(70, Math.min(y0, oh - H - 10));
            let cost = (x !== x0 ? 400 : 0) + (y !== y0 ? 400 : 0);
            for (const b of obs) cost += Math.max(0, Math.min(x + W, b.r) - Math.max(x, b.l)) * Math.max(0, Math.min(y + H, b.b) - Math.max(y, b.t));
            if (!best || cost < best.cost - 1) best = { x, y, cost };
          }
          tag.style.left = best.x + 'px'; tag.style.top = best.y + 'px';
        }
      }
    };
    // follow the targets (they move with the camera and layout) only while shown
    const loop = () => { place(); this.raf = requestAnimationFrame(loop); };
    if (t.pts.length || this.want) loop(); else place();
    if (!reduced) gsap.fromTo(this.layer.children, { opacity: 0 }, { opacity: 1, duration: 0.35, stagger: 0.04 });
  }
  box(n) {
    const o = this.ui.overlay, b = n.getBoundingClientRect(), q = o.getBoundingClientRect(), k = o.offsetWidth / (q.width || 1);
    return { l: (b.left - q.left) * k, t: (b.top - q.top) * k, r: (b.right - q.left) * k, b: (b.bottom - q.top) * k };
  }
}
