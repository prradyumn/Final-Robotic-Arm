// DOM layer over the canvas: HUD, dialogue, tray, design log, hints, story panels, transitions.
import gsap from 'gsap';

const $ = (sel, root = document) => root.querySelector(sel);
export const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
};
import { skinFor, fitText, keepRects, place, dress, tipOf, boxOf, FACE } from './bubble.js';
const SKAI = 'src/assets/skai/';   // the SKAI template's art (Figma "Structures & Mechanical")
const BUBBLE_FONT = '600 20px Poppins';   // the bubble text: preloaded, and a bubble re-fits if it lands late
const ICON = {
  bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="#FFC83D" stroke-width="2" stroke-linecap="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/></svg>',
  speak: '<svg viewBox="0 0 24 24" fill="none" stroke="#FFF8EC" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
  music: '<svg viewBox="0 0 24 24" fill="none" stroke="#FFF8EC" stroke-width="2" stroke-linecap="round"><path d="M9 18V6l10-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="#FFF8EC" stroke-width="2.4" stroke-linecap="round"><path d="M5 7h14M5 12h14M5 17h14"/></svg>',
  steps: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#FFC83D" stroke-width="2"><path d="M7 4c2 0 3 2 3 5s-1 4-3 4-3-1-3-4 1-5 3-5z"/><path d="M17 9c2 0 3 2 3 5s-1 4-3 4-3-1-3-4 1-5 3-5z"/></svg>',
};

export class UI {
  constructor(app, { audio, speech }) {
    this.app = app; this.audio = audio; this.speech = speech;
    this.faces = {};
    if (document.fonts) document.fonts.load(BUBBLE_FONT).catch(() => {});
    this.overlay = $('#overlay', app);
    this.pins = h('div', { class: 'layer', id: 'pins' });
    this.overlay.append(this.pins);
    this.buildHud();
    this.say_ = h('div', { id: 'say', class: 'hidden', role: 'status', 'aria-live': 'polite' });
    this.tray = h('div', { id: 'tray' });
    this.toast_ = h('div', { id: 'toast', class: 'hidden', role: 'status' });
    this.hintBox = h('div', { id: 'hint', class: 'hidden', role: 'note' });
    this.cardLayer = h('div', { class: 'layer' });
    this.goalEl = h('div', { id: 'goal', class: 'hidden', role: 'status', 'aria-live': 'polite' });
    this.spotEl = h('div', { id: 'spot', 'aria-hidden': 'true' });
    this.buildLog();
    this.story = h('div', { id: 'story', class: 'hidden' });
    this.wipe = h('div', { id: 'wipe' });
    this.levelup = h('div', { id: 'levelup', class: 'hidden' });
    this.overlay.append(this.spotEl, this.say_, this.tray, this.goalEl, this.cardLayer, this.log, this.hintBox, this.toast_, this.story, this.levelup, this.wipe, this.hud);
    this.pinned = [];
    addEventListener('pointerdown', (e) => { this.lastTap = { x: e.clientX, y: e.clientY }; }, true);
    // Idle: the goal tucks itself away while the student is busy and comes back when they stop.
    this.lastInput = performance.now();
    const busy = () => { this.lastInput = performance.now(); if (this._goalIdle) { this._goalIdle = false; this.goalPeek(1200); } };
    addEventListener('pointerdown', busy, true); addEventListener('keydown', busy, true);
    setInterval(() => {
      const g = this.goalEl;
      // listening to a line (or a beat with the chrome away) is not being stuck: the 7 s count starts after it
      if (!this.say_.classList.contains('hidden') || document.querySelector('#app.quiet')) { this.lastInput = performance.now(); return; }
      if (!g || g.classList.contains('hidden') || !g.classList.contains('mini')) return;
      if (performance.now() - this.lastInput > 7000) { this._goalIdle = true; clearTimeout(this._goalT); g.classList.remove('mini'); gsap.fromTo(g, { y: -4 }, { y: 0, duration: 0.4, ease: 'back.out(3)' }); }
    }, 1000);
  }

  // The mission shell, from the SKAI "Structures & Mechanical" Figma template: exit + SKAI panel top-left;
  // sound, info and the mission clock top-right; the progress rail on the right edge; the hint bulb
  // bottom-left. The Lohdaitya threat chip stays at the top centre. #hud covers the screen but only its
  // pieces take taps, so hiding #hud (S1 cold open, wordless beats, suit-ups, comparisons) hides them all.
  buildHud() {
    const img = (f, cls) => h('img', { src: SKAI + f, alt: '', class: cls, draggable: 'false' });
    this.hud = h('div', { id: 'hud', class: 'hidden' });
    this.mkHex = h('div', { class: 'hex none' }, '—');
    this.mkName = h('b', {}, "VAJRABAHU'S ARM");
    this.mkSub = h('small', {}, 'No arm yet');
    // top left
    const exit = h('button', { class: 'sk-exit', 'aria-label': 'Leave the mission', title: 'Leave the mission' }, img('exit.svg'));
    exit.onclick = () => { this.audio.click(); this.confirmExit(); };
    const logo = h('div', { class: 'sk-logo', role: 'img', 'aria-label': 'SKAI Space' }, img('logo_panel.svg', 'pn'), img('logo_skai.svg', 'sk'), img('logo_space.svg', 'sp'));
    // top right: two blue keys and the clock; each key opens a small cream popover under it
    this.soundBtn = h('button', { class: `sk-key snd${this.audio && this.audio.on ? '' : ' off'}`, 'aria-label': 'Sound', title: 'Sound', 'aria-haspopup': 'true', 'aria-expanded': 'false' }, img('icon_sound.svg'));
    this.infoBtn = h('button', { class: 'sk-key inf', 'aria-label': 'Mission and design log', title: 'Mission and design log', 'aria-haspopup': 'true', 'aria-expanded': 'false' }, 'i');
    this.timeTxt = h('b', {}, '00:00');
    const clock = h('div', { class: 'sk-clock', role: 'timer', 'aria-label': 'Mission time' }, img('icon_timer.svg'), this.timeTxt);
    this.readBtn = h('button', { class: 'sk-pi', role: 'menuitem' }, img('icon_replay.svg'), h('span', {}, 'Replay', h('br'), 'Narration'));
    this.readBtn.onclick = () => this.speech.repeat();
    this.muteTxt = h('span', {}, 'Mute All', h('br'), 'Sounds');
    const muteBtn = h('button', { class: 'sk-pi', role: 'menuitem' }, h('i', { class: 'mu' }, img('icon_mute_b.svg'), img('icon_mute_a.svg')), this.muteTxt);
    muteBtn.onclick = () => { const on = this.audio.toggle(); this.soundBtn.classList.toggle('off', !on); this.speech.enabled = on; if (!on) this.speech.stop(); };
    this.logCount = h('span', { class: 'count' }, '0');
    this.missionBtn = h('button', { class: 'sk-pi', role: 'menuitem' }, h('i', { class: 'ic' }, '★'), h('span', {}, 'Mission'));
    this.missionBtn.onclick = () => { this.audio.click(); this.missionCard(); };
    this.logBtn = h('button', { class: 'sk-pi', role: 'menuitem' }, h('i', { class: 'ic' }, '✎'), h('span', {}, 'Design', h('br'), 'log'), this.logCount);
    this.logBtn.onclick = () => this.log.classList.toggle('open');
    this.logBtn.style.display = 'none';   // shown once the log has an entry
    const pop = (btn, ...items) => {
      const p = h('div', { class: 'sk-pop hidden', role: 'menu' }, ...items);
      const shut = () => { p.classList.add('hidden'); btn.setAttribute('aria-expanded', 'false'); };
      btn.onclick = (e) => {
        e.stopPropagation(); this.audio.click();
        if (btn === this.soundBtn) this.muteTxt.replaceChildren(...(this.audio.on ? ['Mute All', h('br'), 'Sounds'] : ['Turn Sounds', h('br'), 'On']));
        const open = p.classList.toggle('hidden'); btn.setAttribute('aria-expanded', String(!open));
      };
      p.addEventListener('click', () => setTimeout(shut, 120));
      addEventListener('pointerdown', (e) => { if (!p.contains(e.target) && !btn.contains(e.target)) shut(); }, true);
      return p;
    };
    const keys = h('div', { class: 'sk-keys' },
      h('div', { class: 'sk-anchor' }, this.soundBtn, pop(this.soundBtn, this.readBtn, muteBtn)),
      h('div', { class: 'sk-anchor' }, this.infoBtn, pop(this.infoBtn, this.missionBtn, this.logBtn)),
      clock);
    // No distance chip (Prady, 24 Dec: "not needed"): Lohdaitya's approach is shown by the robot himself on the
    // skyline (setDistance → onKm) and by Meera's lines, not by a gauge.
    // progress rail: one segment per screen, filled from the bottom
    this.railN = h('b', {}, '0/13');
    this.railSegs = h('div', { class: 'segs' });
    const rail = h('div', { class: 'sk-rail', role: 'progressbar', 'aria-label': 'Mission progress' }, img('rail.svg', 'bg'), this.railN, this.railSegs);
    this.rail = rail;
    // hint bulb
    this.hintBtn = h('button', { class: 'sk-bulb', 'aria-label': 'Hint', title: 'Hint' }, img('hint_disc.svg', 'd'), img('hint_rays.svg', 'r'), img('hint_bulb.svg', 'b'));
    this.mkBox = h('div', { class: 'mk' }, this.mkHex, h('div', { class: 'mktxt' }, this.mkName, this.mkSub));
    this.hud.append(this.mkBox, exit, logo, keys, rail, this.hintBtn);
    this.setProgress(0, 13);
  }
  // Rail: done screens out of total, filled from the bottom (the template's slanted segments, one per screen).
  setProgress(done, total = 13) {
    if (this.railSegs.childElementCount !== total) {
      // the template's 10 segments overlap along the rail by their slant; keep that look for any count
      const H = 334, p = H / (total - 1 + 1.37), L = p * 1.37;
      this.railSegs.replaceChildren(...Array.from({ length: total }, (_, i) => h('i', { style: `bottom:${(i * p).toFixed(1)}px;height:${L.toFixed(1)}px` })));
    }
    [...this.railSegs.children].forEach((s, i) => s.classList.toggle('on', i < done));
    this.railN.textContent = `${done}/${total}`;
    this.rail.setAttribute('aria-valuenow', String(done)); this.rail.setAttribute('aria-valuemax', String(total));
  }
  setTime(secs) {
    const s = Math.max(0, Math.floor(secs)), t = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    if (this.timeTxt.textContent !== t) this.timeTxt.textContent = t;
  }
  // The SKAI pop-up: the slanted navy panel with the cream ✕ tab. Resolves with the action's value (null on ✕).
  modal(body, actions = [], { label = 'Dialog', close = true } = {}) {
    return new Promise((res) => {
      const panel = h('div', { class: 'sk-modal-panel' }, h('img', { class: 'bg', src: SKAI + 'modal_panel.svg', alt: '' }), h('div', { class: 'in' }, body));
      const x = close ? h('button', { class: 'sk-x', 'aria-label': 'Close' }, h('img', { src: SKAI + 'modal_close.svg', alt: '' })) : null;
      const row = h('div', { class: 'sk-actions' });
      const el = h('div', { class: 'sk-modal', role: 'dialog', 'aria-label': label }, panel);
      if (x) panel.append(x);
      if (actions.length) panel.querySelector('.in').append(row);
      const end = (v) => { this.audio.click(); el.style.pointerEvents = 'none'; gsap.to(el, { opacity: 0, duration: 0.25, onComplete: () => { el.remove(); res(v); } }); };
      actions.forEach(([text, v, cls = '']) => row.append(h('button', { class: `btn ${cls}`, onclick: () => end(v) }, text)));
      if (x) x.onclick = () => end(null);
      this.overlay.append(el);
      // The template draws the panel upright and turns it 90°: size the art to the panel, swapped.
      const fit = () => { const bg = panel.firstChild; bg.style.width = panel.offsetHeight + 'px'; bg.style.height = panel.offsetWidth + 'px'; };
      fit(); requestAnimationFrame(fit);   // again once a class set after this call (e.g. .mission) has laid out
      gsap.fromTo(panel, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power3.out' });
      if (x) gsap.fromTo(x, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, delay: 0.15, ease: 'back.out(2)' });
    });
  }
  // Exit (top-left): progress is saved per screen, so leaving goes back to the title, which offers Resume.
  async confirmExit() {
    if (this.overlay.querySelector('.sk-modal')) return;
    const v = await this.modal(h('div', { class: 'sk-ask' }, h('h2', {}, 'Leave the mission?'), h('p', {}, 'The mission will start again from the beginning.')),
      [['Stay', false, 'ghost'], ['Leave', true]], { label: 'Leave the mission' });
    if (v) { location.hash = ''; location.reload(); }
  }
  showHud(on = true) { this.hud.classList.toggle('hidden', !on); }
  setMk(mk, sub) {
    this.audio.music({ Rig: 1, Mk1: 1, Mk2: 2, Mk3: 3, Mk4: 4 }[mk] || 0);   // the score grows with the arm
    if (mk && /^Mk\d/.test(mk)) this._mkNow = mk;
    this.mkHex.textContent = mk === 'Rig' ? 'Model' : mk || '—';   // the bench model arm (internally 'Rig')
    this.mkHex.classList.toggle('none', !mk); this.mkHex.classList.toggle('long', mk === 'Rig');
    if (sub) this.mkSub.textContent = sub;
    if (this.onMk) this.onMk(mk);   // the arm wears its own Mk stamp (game.js)
    if (mk && mk !== this._mk) {
      gsap.fromTo(this.mkHex, { scale: 1.6, rotate: -20 }, { scale: 1, rotate: 0, duration: 0.6, ease: 'back.out(2)' });
      // The name and stats only show when the arm changes; the rest of the time, just the hex.
      this.mkBox.classList.add('show'); clearTimeout(this._mkT); this._mkT = setTimeout(() => this.mkBox.classList.remove('show'), 4000);
    }
    this._mk = mk;
  }
  // The distance has no gauge on screen; it still moves the robot on the skyline.
  setDistance(km) { if (this.onKm) this.onKm(km); }
  // The HUD jolts when Lohdaitya stomps.
  hudHit() {
    gsap.fromTo(this.hud, { y: 0 }, { y: 3, duration: 0.05, yoyo: true, repeat: 7, clearProps: 'y' });
  }
  setHintPips(n) { [...this.hintBtn.querySelectorAll('.pips i')].forEach((p, i) => p.classList.toggle('on', i < n)); }

  buildLog() {
    this.log = h('div', { id: 'log' });
    this.logRows = h('div', { class: 'rows' });
    this.log.append(h('div', { class: 'lt' }, 'DESIGN LOG'), this.logRows);
    this.logN = 0;
  }
  addLog(key, text, kind = 'note', peek = true) {
    const icon = kind === 'ok' ? '✓ ' : kind === 'warn' ? '⚠ ' : kind === 'need' ? '📌 ' : '• ';
    const row = h('div', { class: `row ${kind}` }, h('div', { class: 'k' }, key), h('div', {}, h('b', {}, icon), text));
    this.logRows.prepend(row);
    this.logCount.textContent = String(++this.logN);
    if (this.log.style.display !== 'none') this.logBtn.style.display = '';
    gsap.fromTo(this.logCount, { scale: 1.5 }, { scale: 1, duration: 0.4, ease: 'back.out(3)' });
    if (peek && !this.log.classList.contains('open')) {
      this.log.classList.add('open');
      clearTimeout(this._peek);
      this._peek = setTimeout(() => this.log.classList.remove('open'), 2200);
    }
  }
  // The Log button only appears once there is something in the log.
  hideLog(hidden) { this.log.style.display = hidden ? 'none' : ''; this.logBtn.style.display = hidden || !this.logN ? 'none' : ''; }

  // Dialogue: speaker + one line, read aloud, revealed word by word. Resolves after a beat (or a tap).
  // focus: what the line is about (see spot()); it stays sharp while the rest of the screen softens.
  // A line of dialogue as a speech bubble (Draft 16, core/bubble.js). The tail points at the speaker's mouth when
  // they are in the shot (speakerAt, set by the game, or `at`); otherwise a portrait docks at the edge.
  // face: false = the speaker is in the shot (no portrait). The bubble leaves ~1 s after the voice ends.
  say(who, text, { wait = true, face, hold = false, focus, at } = {}) {
    const tok = (this._sayTok = (this._sayTok || 0) + 1);
    if (this.endCoach && this._coachKey === 'hint') this.endCoach();   // the "Stuck? Tap Hint" tip never sits over an explanation
    this.spot(focus || null);
    if (this._follow) { gsap.ticker.remove(this._follow); this._follow = null; }
    const say = this.say_;
    gsap.killTweensOf(say);
    say.classList.remove('hidden', 'flip');
    say.innerHTML = '';
    say.style.cssText = 'visibility:hidden;left:0;top:0';
    const skin = skinFor(who);
    dress(say, skin, false);
    const txt = h('div', { class: 'txt' });
    text.split(' ').forEach((w) => txt.append(h('span', {}, w), ' '));
    say.append(txt);   // no name tag: the bubble's colour, tail and face say who is talking (Prady, 22 Dec)
    const o = this.overlay, W = o.offsetWidth, H = o.offsetHeight;
    const mouth = () => (typeof at === 'function' ? at() : at) || (this.speakerAt ? this.speakerAt(who) : null);
    // Measure, choose a spot, dress and place. Runs again if the bubble font arrives after the first layout.
    const lay = () => {
      say.querySelector('.face')?.remove();
      dress(say, skin, false); say.style.left = '0px'; say.style.top = '0px';
      const { w, h: bh } = fitText(say, txt, skin);
      const anchor = mouth();
      const faceUrl = face === false || anchor ? null : face || this.faces[who];
      const heads = this.headRects ? this.headRects() : [];
      const keep = keepRects(o, [...(this.spotKeep || []), ...this._focusRects(focus), ...heads, ...heads, ...heads, ...heads]);   // a face counts 4×
      const spot = place(skin, w, bh, { anchor, keep, W, H, docked: !!faceUrl });
      dress(say, skin, spot.flip);
      const tp = tipOf(skin, w, bh, spot.flip);
      say.style.left = spot.x + 'px'; say.style.top = spot.y + 'px';
      say.style.transformOrigin = `${tp.x}px ${tp.y}px`;
      if (faceUrl && spot.face) say.append(h('div', { class: 'face', style: `background-image:url(${faceUrl});left:${spot.face.x - spot.x - FACE / 2}px;top:${spot.face.y - spot.y - FACE / 2}px` }));
      // a speaker in the shot may move (a slow push, a lean): the bubble follows the mouth, same side
      if (this._follow) { gsap.ticker.remove(this._follow); this._follow = null; }
      if (anchor && !at) {
        const ox = spot.x - anchor.x, oy = spot.y - anchor.y;   // keeps its place beside the head as the shot moves
        this._follow = () => { const m = mouth(); if (!m || this._sayTok !== tok) return; say.style.left = Math.min(Math.max(m.x + ox, 14), W - 84 - w) + 'px'; say.style.top = Math.max(58, m.y + oy) + 'px'; };
        gsap.ticker.add(this._follow);
      }
    };
    lay();
    say.style.visibility = '';
    if (document.fonts && !document.fonts.check(BUBBLE_FONT)) document.fonts.load(BUBBLE_FONT).then(() => { if (this._sayTok === tok) lay(); });
    gsap.fromTo(say, { scale: 0.82, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.24, ease: 'back.out(2.2)' });
    gsap.to(txt.querySelectorAll('span'), { opacity: 1, y: 0, duration: 0.25, stagger: 0.035, ease: 'power2.out', delay: 0.08 });
    this.speech.say(text);
    const ms = Math.max(1800, text.split(' ').length * 330 + 900);
    if (this.onSay) this.onSay(who, ms);
    const lift = () => { if (this._sayTok === tok) this.spot(null); };
    // Once heard (and read), the bubble pops away: about a second after the voice, never over the next line.
    const leave = () => {
      if (this._sayTok !== tok) return;
      gsap.to(say, { scale: 0.9, opacity: 0, duration: 0.3, ease: 'power2.in', onComplete: () => {
        if (this._sayTok !== tok) return;
        say.classList.add('hidden');
        if (this._follow) { gsap.ticker.remove(this._follow); this._follow = null; }
      } });
    };
    if (!hold) setTimeout(() => this.speech.whenDone().then(() => setTimeout(leave, 1100)), ms);
    if (!wait) { setTimeout(() => this.speech.whenDone().then(lift), ms); return Promise.resolve(); }
    return new Promise((res) => {
      const done = () => { clearTimeout(t); say.removeEventListener('click', done); lift(); res(); };
      const t = setTimeout(() => this.speech.whenDone().then(done), ms);   // a voiced line is never cut off
      say.addEventListener('click', done);
    });
  }
  // The boxes a line's focus points at (elements only; scene points are handled by the camera lean).
  _focusRects(focus) {
    if (!focus) return [];
    return (Array.isArray(focus) ? focus : [focus]).filter((f) => f && f.nodeType === 1).map((n) => boxOf(n, this.overlay));
  }
  // ---- Tutorial coach ---------------------------------------------------------
  // The first time each kind of action is needed, the screen dims around the exact control,
  // a hand shows the gesture (tap or drag), and one short line says what it does. It ends the
  // moment the player does it (or calls done()). Each lesson shows once per student.
  coach(target, { key, text, gesture = 'tap', dx = 110, dy = 0, r = 54, place = 'above' } = {}) {
    const seen = (this.coached = this.coached || new Set());
    if (key && seen.has(key)) return { done() {} };
    if (key) seen.add(key);
    this.endCoach && this.endCoach();
    this.hush();   // one voice at a time: the coach line replaces any dialogue on screen (and its spotlight)
    const el = typeof target === 'function' ? null : target;
    // Everything is measured in overlay (design) pixels.
    const o = this.overlay;
    const box = (n) => { const b = n.getBoundingClientRect(), q = o.getBoundingClientRect(), k = o.offsetWidth / (q.width || 1); return { l: (b.left - q.left) * k, t: (b.top - q.top) * k, r: (b.right - q.left) * k, b: (b.bottom - q.top) * k }; };
    const where = () => {
      if (typeof target === 'function') { const p = target(); return p && { x: p.x, y: p.y, l: p.x - r, t: p.y - r, r: p.x + r, b: p.y + r, big: false }; }
      const b = box(el), w = b.r - b.l, hgt = b.b - b.t;
      return { ...b, x: (b.l + b.r) / 2, y: (b.t + b.b) / 2, big: w > 2 * r + 12 || hgt > 2 * r + 12 };
    };
    // What the tip must never cover: the question and the choices around the control, the mission
    // banner, the dialogue, the HUD. The control's own panel counts only for its text and controls.
    const KEEP = '#hud, #goal, #say, #hint, .card h2, .card p, .card .choice, .card button, .card input, .decide .q, .decide .choice, .panelbox, #tray > *, .mon, #pins .pin, .twin-card, .twin-card h3, .twin-card .row, .twin-card .tryit, .parts-row';
    const cont = el && el.closest('.card, .decide, .panelbox, .twin-card, #tray > *');
    const keepClear = () => {
      const out = [];
      document.querySelectorAll(KEEP).forEach((n) => {
        if (n === el || (el && n.contains(el)) || n.closest('.hidden') || !n.offsetParent && n.id !== 'hud') return;
        const b = box(n); if (b.r - b.l > 2 && b.b - b.t > 2) out.push(b);
      });
      return out;
    };
    const dim = h('div', { class: 'coach-dim', style: 'pointer-events:none' });
    const hand = h('div', { class: 'coach-hand', style: 'pointer-events:none' });
    hand.innerHTML = '<svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><path d="M18 26V9a3 3 0 0 1 6 0v12l2-.4V8a3 3 0 0 1 6 0v13l2 .3V11a3 3 0 0 1 6 0v18c0 9-5 15-13 15-6 0-9-3-12-8l-6-9a3 3 0 0 1 5-3z" fill="#fff8ec" stroke="#23284a" stroke-width="2.2" stroke-linejoin="round"/></svg>';
    const tip = h('div', { class: 'coach-tip', style: 'pointer-events:none' }, h('b', {}, gesture === 'drag' ? 'DRAG' : gesture === 'type' ? 'TYPE' : 'TAP'), text);
    o.append(dim, hand, tip);
    const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.35, data: 'dom' });
    if (gesture === 'drag') tl.fromTo(hand, { x: 0, y: 0, scale: 1 }, { scale: 0.9, duration: 0.25 }).to(hand, { x: dx, y: dy, duration: 0.8, ease: 'power2.inOut' }).to(hand, { x: -dx * 0.6, y: -dy * 0.6, duration: 1.0, ease: 'power2.inOut' }).to(hand, { x: 0, y: 0, scale: 1, duration: 0.5 });
    else tl.fromTo(hand, { scale: 1 }, { scale: 0.82, duration: 0.22, ease: 'power2.in' }).to(hand, { scale: 1, duration: 0.3, ease: 'back.out(3)' }).to({}, { duration: 0.6 });
    // Candidate spots for the tip, tried against what must stay readable; the least covering wins.
    const TW = 320, G = 16;
    const spots = (p, th) => {
      const c = cont && box(cont), x0 = p.x - TW / 2, hangs = p.big ? 52 : 40;   // the hand hangs below the control
      const s = { above: [x0, p.t - G - th], below: [x0, p.b + hangs], right: [p.r + 22, p.y - th / 2], left: [p.l - 22 - TW, p.y - th / 2] };
      if (c) { s.aboveBox = [x0, c.t - 12 - th]; s.belowBox = [x0, c.b + 12]; }
      if (place === 'below') { const b = s.below; delete s.below; return { below: b, ...s }; }
      return s;
    };
    let side = null, tick = -1e9;
    const choose = (p, th) => {
      const W = o.clientWidth, H = o.clientHeight, keep = keepClear();
      const me = { l: p.l - 6, t: p.t - 6, r: p.r + 6, b: p.b + 6 };
      let best = null, bestS = Infinity, cur = Infinity;
      for (const [name, [x, y]] of Object.entries(spots(p, th))) {
        const X = Math.max(16, Math.min(W - TW - 16, x)), R = { l: X, t: y, r: X + TW, b: y + th };
        let sc = (y < 70 || y + th > H - 10) ? 1e7 : 0;
        for (const k of [me, ...keep]) sc += Math.max(0, Math.min(R.r, k.r) - Math.max(R.l, k.l)) * Math.max(0, Math.min(R.b, k.b) - Math.max(R.t, k.t));
        if (name === side) cur = sc;
        if (sc < bestS) { bestS = sc; best = name; }
      }
      if (side == null || bestS < cur * 0.7 - 200) side = best;   // a little hysteresis: no flip-flopping
    };
    // The panel the control sits in (its question, its other choices) only gets a light dim, so
    // the question stays readable; the rest of the screen gets the full dim, with the panel cut
    // out of it (an even-odd clip path, no masks).
    const inner = cont ? h('div', { class: 'coach-dim', style: 'pointer-events:none;inset:auto' }) : null;
    if (inner) { inner.style.borderRadius = getComputedStyle(cont).borderRadius; o.insertBefore(inner, hand); }
    let cb = null, clip = '';
    const relight = () => {
      if (!cont) return;
      cb = box(cont);
      const W = o.clientWidth, H = o.clientHeight, f = (v) => Math.round(v);
      const c = `path(evenodd, 'M0 0H${W}V${H}H0Z M${f(cb.l + 2)} ${f(cb.t + 2)}H${f(cb.r - 2)}V${f(cb.b - 2)}H${f(cb.l + 2)}Z')`;
      if (c !== clip) { clip = c; dim.style.clipPath = c; }
      Object.assign(inner.style, { left: cb.l + 'px', top: cb.t + 'px', width: (cb.r - cb.l) + 'px', height: (cb.b - cb.t) + 'px' });
    };
    const place_ = () => {
      if (el && !el.isConnected) { done(); return; }   // its control went away: so does the coach
      const p = where(); if (!p) return;
      // Spotlight shaped to the control: an ellipse around a card or button, a circle around a point.
      let spot;
      if (p.big) {
        const ex = ((p.r - p.l) / 2 + 10) * 1.42, ey = ((p.b - p.t) / 2 + 10) * 1.42, f = 34;
        spot = (ox, oy, a) => `radial-gradient(ellipse ${ex + f}px ${ey + f}px at ${p.x - ox}px ${p.y - oy}px, transparent ${(ex / (ex + f)) * 100}%, rgba(5,6,16,${a}) 100%)`;
      } else spot = (ox, oy, a) => `radial-gradient(circle at ${p.x - ox}px ${p.y - oy}px, transparent ${r}px, rgba(5,6,16,${a}) ${r + 34}px)`;
      const bg = spot(0, 0, 0.55);
      if (bg !== dim._bg) { dim._bg = bg; dim.style.background = bg; }
      if (inner && cb) { const ib = spot(cb.l, cb.t, 0.22); if (ib !== inner._bg) { inner._bg = ib; inner.style.background = ib; } }
      // The fingertip rests on the control's lower edge, so its label stays readable.
      const fx = p.big ? Math.min(p.r - 22, p.x + (p.r - p.l) * 0.28) : p.x + 10, fy = p.big ? p.b - 10 : p.y + 11;
      hand.style.left = (fx - 24) + 'px'; hand.style.top = (fy - 7) + 'px';
      const th = tip.offsetHeight || 80;
      relight();
      const now = performance.now();
      if (now - tick > 300) { tick = now; choose(p, th); }
      const [x, y] = spots(p, th)[side] || spots(p, th).above;
      tip.style.left = Math.max(16, Math.min(o.clientWidth - TW - 16, x)) + 'px';
      tip.style.top = y + 'px'; tip.style.bottom = 'auto';
    };
    place_();
    gsap.ticker.add(place_);
    gsap.fromTo([dim, inner, tip].filter(Boolean), { opacity: 0 }, { opacity: 1, duration: 0.4 });
    let over = false;
    const done = () => {
      if (over) return; over = true;
      gsap.ticker.remove(place_); tl.kill();
      document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey, true);
      const all = [dim, inner, hand, tip].filter(Boolean);
      gsap.to(all, { opacity: 0, duration: 0.3, onComplete: () => all.forEach((n) => n.remove()) });
      if (this.endCoach === done) this.endCoach = null;
    };
    const onDown = (e) => { if (!el || el.contains(e.target)) done(); };
    const onKey = (e) => { if (gesture === 'drag' && /^(a|d|w|s|arrow)/i.test(e.key)) done(); if (gesture === 'type' && el && el.contains(e.target)) done(); };
    document.addEventListener('pointerdown', onDown, true); document.addEventListener('keydown', onKey, true);
    this.endCoach = done; this._coachKey = key;
    return { done };
  }

  hush() { this._sayTok = (this._sayTok || 0) + 1; this.say_.classList.add('hidden'); this.spot(null); if (this._follow) { gsap.ticker.remove(this._follow); this._follow = null; } }

  // ---- Spotlight -------------------------------------------------------------
  // While something is explained, only the part being talked about stays sharp; the rest of the screen
  // blurs a little and dims (dims only on the low tier: no backdrop blur there). focus is an element, a
  // function giving a 3D point (projected each frame), {x, y, r} in overlay px, or a list of up to three.
  // The robot is never softened: spotKeep (set by the game) adds the whole arm's outline as one more hole.
  spot(focus, { pad = 16, r = 80 } = {}) {
    const el = this.spotEl;
    if (this._spotTick) { gsap.ticker.remove(this._spotTick); this._spotTick = null; }
    if (this._spotOff) { removeEventListener('pointerdown', this._spotOff, true); removeEventListener('keydown', this._spotOff, true); this._spotOff = null; }
    if (!focus) { el.classList.remove('on'); if (this.lean) this.lean(null); return; }
    // The student is acting (a tap, a drag, a key): the spotlight steps aside at once.
    this._spotOff = () => this.spot(null);
    addEventListener('pointerdown', this._spotOff, true); addEventListener('keydown', this._spotOff, true);
    const raw = (Array.isArray(focus) ? focus : [focus]).slice(0, 3);
    // Draft 14 · only points in the scene: the camera leans toward them, no dimming at all.
    if (this.lean && !raw.some((f) => f && f.nodeType)) {
      const pts = raw.map((f) => (typeof f === 'function' ? f : () => f));
      const c = { x: 0, y: 0, z: 0 };
      this.lean(() => { let n = 0; c.x = c.y = c.z = 0; for (const f of pts) { const v = f(); if (v && v.isVector3) { c.x += v.x; c.y += v.y; c.z += v.z; n++; } } return n ? this._leanV.set(c.x / n, c.y / n, c.z / n) : null; });
      el.classList.remove('on');
      return;
    }
    if (this.lean) this.lean(null);
    const o = this.overlay;
    const box = (n) => { const b = n.getBoundingClientRect(), q = o.getBoundingClientRect(), k = o.offsetWidth / (q.width || 1); return { l: (b.left - q.left) * k, t: (b.top - q.top) * k, r: (b.right - q.left) * k, b: (b.bottom - q.top) * k }; };
    const list = [...(Array.isArray(focus) ? focus : [focus]).slice(0, 3), ...(this.spotKeep || [])];
    const hole = (f) => {
      let q = null;
      if (f && f.nodeType) { if (!f.isConnected || !f.getClientRects().length || f.closest('.hidden')) return null; /* getClientRects: works for SVG too (no offsetParent) */ const b = box(f); q = { l: b.l - pad, t: b.t - pad, r: b.r + pad, b: b.b + pad }; }
      else if (typeof f === 'function') { const v = f(); if (!v) return null; if (v.l != null) q = v; else { const s = v.isVector3 ? this.toScreen(v) : v; const rr = s.r || r; q = { l: s.x - rr, t: s.y - rr, r: s.x + rr, b: s.y + rr }; } }
      else if (f && f.x != null) { const rr = f.r || r; q = { l: f.x - rr, t: f.y - rr, r: f.x + rr, b: f.y + rr }; }
      if (!q) return null;
      // The ellipse that holds the box, with a soft edge.
      const ex = ((q.r - q.l) / 2) * 1.42 + 36, ey = ((q.b - q.t) / 2) * 1.42 + 36, f0 = Math.max(0, (1 - 44 / Math.min(ex, ey)) * 100).toFixed(1);
      return `radial-gradient(ellipse ${ex.toFixed(0)}px ${ey.toFixed(0)}px at ${((q.l + q.r) / 2).toFixed(0)}px ${((q.t + q.b) / 2).toFixed(0)}px, transparent ${f0}%, #000 100%)`;
    };
    const tick = () => {
      const m = list.map(hole).filter(Boolean).join(', ');
      if (!m) { el.classList.remove('on'); return; }
      if (m !== el._m) { el._m = m; el.style.webkitMaskImage = m; el.style.maskImage = m; }
      el.classList.add('on');
    };
    tick();
    this._spotTick = tick; gsap.ticker.add(tick);
  }

  toast(text, ms = 2600) {
    this.toast_.textContent = text;
    this.toast_.classList.remove('hidden');
    this.enter(this.toast_);
    clearTimeout(this._toast);
    this._toast = setTimeout(() => gsap.to(this.toast_, { opacity: 0, duration: 0.3, onComplete: () => this.toast_.classList.add('hidden') }), ms);
  }
  // The template's compact hint card, docked over the bulb so the scene it points at stays in view.
  showHint(tier, text) {
    const box = this.hintBox;
    const x = h('button', { class: 'hx', 'aria-label': 'Close hint' }, h('img', { src: SKAI + 'hintmini_close.svg', alt: '' }));
    box.replaceChildren(
      h('div', { class: 'tab' }, h('img', { class: 'c', src: SKAI + 'hintmini_corner.svg', alt: '' }), h('img', { class: 'r', src: SKAI + 'hintmini_rays.svg', alt: '' }), h('img', { class: 'b', src: SKAI + 'hintmini_bulb.svg', alt: '' })),
      h('div', { class: 't' }, `HINT ${tier} OF 3 · −0.5 km`), x, h('p', {}, text));
    box.classList.remove('hidden');
    const close = () => { clearTimeout(this._hint); gsap.to(box, { opacity: 0, y: 8, duration: 0.25, onComplete: () => box.classList.add('hidden') }); };
    x.onclick = () => { this.audio.click(); close(); };
    gsap.fromTo(box, { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: 'power3.out' });
    this.speech.say(text);
    clearTimeout(this._hint);
    this._hint = setTimeout(close, 12000);
  }

  setTray(...nodes) {
    this.tray.className = '';
    this.tray.innerHTML = '';
    nodes.flat().forEach((n) => n && this.tray.append(n));
    if (nodes.length) gsap.fromTo(this.tray.children, { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, stagger: 0.05, ease: 'power3.out' });
  }
  clearTray() { this.tray.innerHTML = ''; }
  button(label, onClick, cls = '') { return h('button', { class: `btn ${cls}`, onclick: onClick }, label); }
  waitButton(label, cls = '') {
    return new Promise((res) => this.setTray(this.button(label, () => { this.audio.click(); res(); }, cls)));
  }

  // Centered card with choices; resolves with the picked index.
  card(title, body, options, { cls = '' } = {}) {
    return new Promise((res) => {
      const card = h('div', { class: `card ${cls}` });
      if (title) card.append(h('h2', {}, title));
      if (body) card.append(typeof body === 'string' ? h('p', {}, body) : body);
      const list = h('div', { class: 'choices' });
      options.forEach((o, i) => list.append(h('button', { class: 'choice', onclick: () => { this.audio.click(); close(i); } }, o)));
      if (options.length) card.append(list);
      this.cardLayer.append(card);
      gsap.fromTo(card, { opacity: 0, y: 20, xPercent: -50, yPercent: -50 }, { opacity: 1, y: 0, xPercent: -50, yPercent: -50, duration: 0.4, ease: 'power3.out' });
      card.style.transform = 'none';
      const close = (i) => gsap.to(card, { opacity: 0, y: -10, duration: 0.25, onComplete: () => { card.remove(); res(i); } });
      if (title || body) this.speech.say([title, typeof body === 'string' ? body : ''].join('. '));
    });
  }
  customCard(node, { read = true } = {}) {
    const card = h('div', { class: 'card', style: 'max-width:none' }, node);
    // A question card can be read aloud, but only when the student asks (the speaker button).
    const q = read && node.querySelector && node.querySelector('h2');
    if (q) {
      const sp = h('button', { class: 'say-btn', 'aria-label': 'Read this aloud', title: 'Read aloud' }); sp.innerHTML = ICON.speak;
      sp.onclick = () => { this.audio.click(); const p = q.nextElementSibling && q.nextElementSibling.tagName === 'P' ? ' ' + q.nextElementSibling.textContent : ''; this.speech.enabled = true; this.speech.speak(q.textContent + p); };
      card.append(sp);
    }
    this.cardLayer.append(card);
    gsap.fromTo(card, { opacity: 0, y: 20, xPercent: -50, yPercent: -50 }, { opacity: 1, y: 0, xPercent: -50, yPercent: -50, duration: 0.4, ease: 'power3.out' });
    card.style.transform = 'none';
    return { el: card, close: () => new Promise((r) => { card.style.pointerEvents = 'none'; /* a fading card never eats a tap meant for the next one */ gsap.to(card, { opacity: 0, duration: 0.25, onComplete: () => { card.remove(); r(); } }); }) };
  }

  // Lower-third name card: who is this, in one line. Resolves when it has gone.
  nameCard(name, role, ms = 3600) {
    const el = h('div', { class: 'namecard', style: 'pointer-events:none' }, h('b', {}, name), h('span', {}, role));
    this.overlay.append(el);
    gsap.fromTo(el, { x: -40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, ease: 'power3.out' });
    return new Promise((r) => setTimeout(() => gsap.to(el, { x: -20, opacity: 0, duration: 0.4, onComplete: () => { el.remove(); r(); } }), ms));
  }
  // The mission in one card: who, what he needs, your job, and the four versions. Opens again from the HUD.
  // The mission in three short steps (Prady, 23 Dec: "too much text… one by one, click click click"): who he is,
  // what he needs (three chips, one at a time), your job with the four versions arriving card by card. All steps
  // share one grid cell, so the panel keeps its size; the modal's own button is the last step's.
  missionCard(now, button = 'Got it') {
    if (now) this._mkNow = now;
    const cur = this._mkNow || 'Mk1';
    this.mission = true;
    const old = this.overlay.querySelector('.sk-modal.mission'); if (old) old.remove();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const V = [['Mk1', 'Reach', 'Can a stiff arm reach her?'], ['Mk2', 'Reach near and far', 'Add an elbow'], ['Mk3', 'Lift safely', 'Hold the load close'], ['Mk4', 'Hold gently, obey you', 'Servos + joysticks']];
    const ver = V.map(([k, t, s], i) => h('div', { class: `mv${k === cur ? ' now' : ''}` }, h('b', {}, k), h('span', {}, t), h('small', {}, s), i < 3 ? h('i', {}, '→') : null));
    const needs = ['Reach far and near', 'Lift safely', 'Hold a child gently'].map((t, i) => h('div', { class: 'mneed' }, h('em', {}, String(i + 1)), h('span', {}, t)));
    const pages = [
      h('div', { class: 'mpage' }, h('div', { class: 'mk-k' }, 'YOUR MISSION · WHO'), h('h2', { class: 'big' }, 'Vajrabahu protects Navnagar.'),
        h('p', { class: 'mlead' }, 'Saving a bus on the falling bridge, he lost the use of his right arm.')),
      h('div', { class: 'mpage' }, h('div', { class: 'mk-k' }, 'YOUR MISSION · HE NEEDS'), h('h2', { class: 'big' }, 'An arm he can wear, that can…'), h('div', { class: 'mneeds' }, needs)),
      h('div', { class: 'mpage' }, h('div', { class: 'mk-k' }, 'YOUR MISSION · YOUR JOB'), h('h2', {}, 'You are the engineer.'),
        h('p', { class: 'mlead' }, 'We test small versions on Meera’s bench first, then he wears the real one.'),
        h('div', { class: 'mk-k mk-sub' }, 'FOUR VERSIONS · “Mk” MEANS MARK, A VERSION NUMBER'), h('div', { class: 'mvers' }, ver)),
    ];
    const body = h('div', { class: 'mcard' }, h('div', { class: 'mpages' }, pages));
    const p = this.modal(body, [[button, true]], { label: 'Your mission' });
    const el = this.overlay.lastElementChild; el.classList.add('mission');   // modal() appends synchronously
    const row = el.querySelector('.sk-actions'), done = row.querySelector('.btn');
    const dots = h('div', { class: 'mdots', 'aria-hidden': 'true' }, pages.map(() => h('i')));
    const next = h('button', { class: 'btn mnext' }, 'Next');
    row.prepend(dots); row.insertBefore(next, done);
    let at = -1;
    const show = (n) => {
      if (n === at || n < 0 || n >= pages.length) return;
      const prev = pages[at], pg = pages[n], dir = n > at ? 1 : -1;
      at = n;
      [...dots.children].forEach((d, k) => d.classList.toggle('on', k === n));
      next.hidden = n === pages.length - 1; done.hidden = !next.hidden;
      (next.hidden ? done : next).focus({ preventScroll: true });
      if (prev) {
        if (reduced) prev.classList.remove('on');
        else gsap.fromTo(prev, { x: 0, opacity: 1 }, { x: -28 * dir, opacity: 0, duration: 0.2, ease: 'power2.in', data: 'dom', onComplete: () => { if (pages[at] !== prev) prev.classList.remove('on'); gsap.set(prev, { clearProps: 'transform,opacity' }); } });
      }
      pg.classList.add('on');
      if (reduced) return;
      gsap.fromTo(pg, { x: 28 * dir, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, delay: prev ? 0.12 : 0, ease: 'power3.out', data: 'dom', clearProps: 'transform' });
      const items = pg.querySelectorAll('.mneed, .mv');   // the list arrives one by one
      if (items.length) gsap.fromTo(items, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, stagger: 0.28, delay: prev ? 0.35 : 0.25, ease: 'back.out(1.6)', data: 'dom', clearProps: 'transform' });
    };
    next.onclick = () => { this.audio.click(); show(at + 1); };
    [...dots.children].forEach((d, k) => (d.onclick = () => { if (k < at) { this.audio.click(); show(k); } }));   // back, never ahead
    show(0);
    return p.then(() => {});
  }
  // Labels pinned to 3D points, re-projected every render.
  pin(text, getWorld, cls = '') {
    const el = h('div', { class: `pin ${cls}` }, text);
    this.pins.append(el);
    const p = { el, getWorld };
    this.pinned.push(p);
    return { el, set: (t, c) => { el.textContent = t; if (c != null) el.className = `pin ${c}`; }, remove: () => { el.remove(); this.pinned = this.pinned.filter((q) => q !== p); } };
  }
  // What to do right now. Steps tick off as the player does them; the next step is highlighted.
  goal(title, steps = []) {
    this.goalEl.innerHTML = '';
    if (!title) { this.goalEl.classList.add('hidden'); return null; }
    const items = steps.map((t, i) => h('li', { 'data-n': String(i + 1) }, t));
    const gk = h('div', { class: 'gk' }, 'GOAL');
    this.goalEl.append(gk, h('div', { class: 'gt' }, title));
    if (items.length) this.goalEl.append(h('ol', {}, items));
    this.goalEl.classList.remove('hidden');
    this.goalEl.classList.toggle('steps', items.length > 0);
    this.enter(this.goalEl);
    this.goalPeek(4500);
    const mark = (i, on = true) => {
      const li = items[i];
      if (li && li.classList.contains('done') !== on) { li.classList.toggle('done', on); if (on) gsap.fromTo(li, { x: -6 }, { x: 0, duration: 0.35, ease: 'back.out(3)' }); }
      const next = items.find((x) => !x.classList.contains('done'));
      items.forEach((x) => x.classList.toggle('now', x === next));
      // Only the current step shows; the label says where you are.
      gk.textContent = items.length > 1 ? (next ? `STEP ${items.indexOf(next) + 1}/${items.length}` : 'DONE') : 'GOAL';
      if (on && i >= 0 && next) { gsap.fromTo(next, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35 }); this.goalPeek(3500); }
      if (on && i >= 0 && this.onProgress) this.onProgress();   // a step done: the nudge starts over
    };
    mark(-1);
    return { mark, tick: (i) => mark(i, true), title: (t) => { this.goalEl.querySelector('.gt').textContent = t; } };
  }
  // The goal opens in full (title + current step) for a moment, then tucks into its tag and step.
  goalPeek(ms = 4000) {
    const g = this.goalEl; if (!g) return;
    g.classList.remove('mini'); clearTimeout(this._goalT);
    this._goalT = setTimeout(() => { if (!this._goalIdle) g.classList.add('mini'); }, ms);
  }
  // One way in, one way out, for every panel (Draft 14 motion grammar).
  enter(el, { y = 10, dur = 0.35 } = {}) { return gsap.fromTo(el, { y, opacity: 0 }, { y: 0, opacity: 1, duration: dur, ease: 'power3.out', clearProps: 'transform' }); }
  leave(el, { dur = 0.25 } = {}) { return gsap.to(el, { opacity: 0, y: -6, duration: dur, ease: 'power2.in' }); }
  // A spinning target ring pinned to a point in the 3D scene (not clickable).
  marker(getWorld) {
    const el = h('div', { class: 'target' });
    this.pins.append(el);
    const p = { el, getWorld, center: true };
    this.pinned.push(p);
    return { el, remove: () => { el.remove(); this.pinned = this.pinned.filter((q) => q !== p); } };
  }
  hotspot(getWorld, onClick, label) {
    const el = h('button', { class: 'hot', 'aria-label': label, onclick: onClick });
    this.pins.append(el);
    const p = { el, getWorld, center: true };
    this.pinned.push(p);
    return { el, done: () => el.classList.add('done'), remove: () => { el.remove(); this.pinned = this.pinned.filter((q) => q !== p); } };
  }
  updatePins(stage) {
    for (const p of this.pinned) {
      const s = stage.toScreen(p.getWorld()), x = s.x.toFixed(1) + 'px', y = s.y.toFixed(1) + 'px';
      if (p._x !== x || p._y !== y) { p.el.style.left = p._x = x; p.el.style.top = p._y = y; }   // write only on change
    }
  }
  clearPins() { this.pins.innerHTML = ''; this.pinned = []; }

  // Full-screen story panels in 2.5D: each panel is a stack of layers (clean plate, cut-out characters, FX)
  // that move at different depths under a slow camera move, with idle motion so the scene feels alive.
  async panels(list, { skipFrom = 1 } = {}) {
    const st = this.story;
    st.classList.remove('hidden');
    st.innerHTML = '';
    const cam = h('div', { style: 'position:absolute;inset:-6%;will-change:transform' });
    const rain = h('canvas', { class: 'rain', width: 640, height: 360 });
    const glow = h('div', { style: 'position:absolute;inset:0;z-index:1;pointer-events:none;mix-blend-mode:screen;opacity:0' });
    const bars = h('div', { class: 'bars' });
    const box = h('div', { class: 'box' });
    const capTxt = h('span');
    const dots = h('span', { class: 'dots' }, list.map(() => h('i')));
    const skip = h('button', { class: 'pill', style: 'height:38px' }, 'Skip');
    const cap = h('div', { class: 'cap' }, capTxt, h('span', { style: 'display:flex;gap:16px;align-items:center' }, dots, skip));
    st.append(cam, glow, rain, bars, box, cap);
    let skipped = false;
    skip.onclick = () => { skipped = true; };
    const stopRain = this.rain(rain);
    let px = 0, py = 0;
    const move = (e) => { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; };
    addEventListener('pointermove', move);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (let i = 0; i < list.length && !skipped; i++) {
      const p = list[i];
      skip.style.visibility = i >= skipFrom ? 'visible' : 'hidden';
      [...dots.children].forEach((d, j) => d.classList.toggle('on', j === i));
      if (p.flash) { if (p.sfx) p.sfx(); await this.flash(); continue; }
      cam.querySelectorAll('div').forEach((d) => gsap.killTweensOf(d));
      cam.innerHTML = '';
      const layers = (p.layers || [{ img: p.img, depth: 0 }]).filter((L) => L.img || L.sprite).map((L) => {
        const el = L.sprite
          ? this.sprite(L.sprite, { height: L.height || 640, aspect: L.aspect || 0.64, fps: L.fps || 10, style: L.style || `left:calc(50% - ${Math.round((L.height || 640) * (L.aspect || 0.64) / 2)}px);bottom:4%` })
          : h('div', { style: `position:absolute;inset:0;background:url(${L.img}) ${p.pos || 'center'} / cover no-repeat;transform-origin:${L.origin || '50% 100%'}` });
        cam.append(el);
        return { el, L };
      });
      rain.style.display = p.rain ? 'block' : 'none';
      glow.style.background = p.glow ? `radial-gradient(circle at ${p.glow.at || '80% 30%'}, ${p.glow.color || 'rgba(242,163,58,.55)'}, transparent 45%)` : 'none';
      box.style.display = p.box ? 'block' : 'none';
      box.textContent = p.box || '';
      capTxt.innerHTML = '';
      if (p.who) capTxt.append(p.line);   // the speaker is in the panel: no name tag
      const ms = p.ms || 8000, dur = ms / 1000;
      gsap.fromTo(cam, { opacity: 0 }, { opacity: 1, duration: 0.6 });
      const c0 = p.cam || {};
      gsap.fromTo(cam, { scale: c0.from || 1.0, x: c0.x0 || 0, y: c0.y0 || 0 }, { scale: c0.to || 1.07, x: c0.x1 || 0, y: c0.y1 || 0, duration: dur, ease: c0.ease || 'sine.inOut' });
      if (p.glow && !reduced) gsap.fromTo(glow, { opacity: 0.25 }, { opacity: p.glow.peak || 0.7, duration: p.glow.speed || 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut', data: 'dom' });
      if (!reduced) layers.forEach(({ el, L }) => this.animate(el, L, dur));
      // depth parallax from the pointer
      const par = () => layers.forEach(({ el, L }) => { el.style.translate = `${(-px * 30 * (L.depth || 0)).toFixed(1)}px ${(-py * 16 * (L.depth || 0)).toFixed(1)}px`; });
      if (p.line) this.speech.say(p.line);
      if (p.sfx) p.sfx();
      await new Promise((res) => {
        const t0 = performance.now();
        const tick = () => { if (!reduced) par(); if (skipped || performance.now() - t0 > ms) return res(); requestAnimationFrame(tick); };
        tick();
      });
    }
    removeEventListener('pointermove', move);
    stopRain();
    gsap.killTweensOf(glow);
    return { hide: () => new Promise((r) => gsap.to(st, { opacity: 0, duration: 0.6, onComplete: () => { st.classList.add('hidden'); st.style.opacity = 1; r(); } })), el: st, cap, capTxt, skipped };
  }
  // A looping sprite-sheet character (Ludo sheets: cols × rows, transparent). Steps frames at fps,
  // ping-pong so loops never pop. Returns the element; it stops itself when removed from the page.
  sprite(url, { cols = 4, rows = 4, frames = cols * rows, fps = 10, height = 420, aspect = 0.64, style = '', pingpong = true } = {}) {
    const el = h('div', { class: 'sprite', style: `position:absolute;height:${height}px;width:${Math.round(height * aspect)}px;background:url(${url}) 0 0 / ${cols * 100}% ${rows * 100}% no-repeat;pointer-events:none;${style}` });
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let f = 0, dir = 1, last = 0;
    const show = (i) => { el.style.backgroundPosition = `${((i % cols) / (cols - 1)) * 100}% ${(Math.floor(i / cols) / (rows - 1)) * 100}%`; };
    show(0);
    if (reduced) return el;
    const tick = (t) => {
      if (!el.isConnected && last) return;
      if (t - last >= 1000 / fps) {
        last = t;
        f += dir;
        if (f >= frames) { if (pingpong) { dir = -1; f = frames - 2; } else f = 0; }
        if (f < 0) { dir = 1; f = 1; }
        show(f);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return el;
  }
  // Idle motion presets for a layer.
  animate(el, L, dur) {
    const a = L.anim;
    if (!a) return;
    if (a === 'breathe') gsap.to(el, { scaleY: 1.008, duration: 2.2, yoyo: true, repeat: -1, ease: 'sine.inOut', data: 'dom' });
    if (a === 'strain') gsap.to(el, { scaleY: 1.007, scaleX: 0.997, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut', data: 'dom' });
    if (a === 'sway') gsap.to(el, { rotate: 0.6, duration: 2.6, yoyo: true, repeat: -1, ease: 'sine.inOut', data: 'dom' });
    if (a === 'drive') gsap.fromTo(el, { x: 0 }, { x: L.dx || -120, duration: dur, ease: 'power1.inOut' });
    if (a === 'step') { gsap.to(el, { y: -10, rotate: -0.7, duration: 0.8, yoyo: true, repeat: -1, ease: 'power2.inOut', data: 'dom' }); }
    if (a === 'climb') gsap.fromTo(el, { y: 40 }, { y: -30, duration: dur, ease: 'power1.inOut' });
    if (a === 'rise') gsap.fromTo(el, { y: 26 }, { y: 0, duration: dur * 0.6, ease: 'power2.out' });
    if (a === 'cheer') gsap.to(el, { y: -6, duration: 0.45, yoyo: true, repeat: -1, ease: 'sine.inOut', data: 'dom' });
  }
  flash() {
    const f = h('div', { style: 'position:absolute;inset:0;background:#fff;z-index:5' });
    this.story.append(f);
    return new Promise((r) => gsap.fromTo(f, { opacity: 1 }, { opacity: 0, duration: 1.4, ease: 'power2.in', onComplete: () => { f.remove(); r(); } }));
  }
  rain(canvas) {
    const g = canvas.getContext('2d');
    const drops = Array.from({ length: 140 }, () => ({ x: Math.random() * 700, y: Math.random() * 360, v: 6 + Math.random() * 6 }));
    let on = true;
    const loop = () => {
      if (!on) return;
      g.clearRect(0, 0, 640, 360);
      g.strokeStyle = 'rgba(190,210,255,0.45)'; g.lineWidth = 1;
      g.beginPath();
      for (const d of drops) { g.moveTo(d.x, d.y); g.lineTo(d.x - 3, d.y + 12); d.y += d.v; d.x -= 1.5; if (d.y > 370) { d.y = -10; d.x = Math.random() * 700; } }
      g.stroke();
      requestAnimationFrame(loop);
    };
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) loop();
    return () => { on = false; };
  }

  // Screen change: a navy panel sweeps across with a teal edge.
  async transition(mid) {
    this.audio.whoosh();
    this.wipe.style.visibility = 'visible';
    // A comic slash: a slanted ink panel with a yellow leading edge sweeps across, the scene changes behind it.
    await gsap.fromTo(this.wipe, { xPercent: -125, skewX: -14 }, { xPercent: 0, skewX: -14, duration: 0.42, ease: 'power3.in' });
    if (mid) await mid();
    await gsap.to(this.wipe, { xPercent: 125, skewX: -14, duration: 0.48, ease: 'power3.out' });
    this.wipe.style.visibility = 'hidden';
  }
  // Comic sparks where the player last tapped: a quick, cheap reward for a right answer (DOM, ~14 nodes, gone in 0.7 s).
  burst(color = '#ffc83d') {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const o = this.overlay.getBoundingClientRect(), k = this.overlay.offsetWidth / (o.width || 1);
    const p = this.lastTap || { x: innerWidth / 2, y: innerHeight / 2 };
    const x = (p.x - o.left) * k, y = (p.y - o.top) * k;
    const box = h('div', { class: 'burst', style: `left:${x}px;top:${y}px` });
    const ring = h('i', { class: 'ring', style: `border-color:${color}` });
    box.append(ring);
    gsap.fromTo(ring, { scale: 0.2, opacity: 1 }, { scale: 1.6, opacity: 0, duration: 0.55, ease: 'power2.out' });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3, d = 46 + Math.random() * 40;
      const sp = h('i', { class: i % 3 ? 'dot' : 'ray', style: `background:${i % 4 ? color : '#fff8ec'};transform:rotate(${a}rad)` });
      box.append(sp);
      gsap.fromTo(sp, { x: 0, y: 0, opacity: 1, scale: 1 }, { x: Math.cos(a) * d, y: Math.sin(a) * d, opacity: 0, scale: 0.4, duration: 0.6 + Math.random() * 0.15, ease: 'power3.out' });
    }
    this.overlay.append(box);
    setTimeout(() => box.remove(), 800);
  }
  // Between acts: a comic chapter card with only the chapter number and the screen's title (the design-process
  // stages stay behind the scenes). Gone after ~2.2 s or on any click, so it never holds the mission up.
  async chapter(n, title) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const card = h('div', { class: 'chcard' }, h('div', { class: 'ck' }, `CHAPTER ${n}`), h('div', { class: 'cn' }, title));
    const box = h('div', { id: 'chapter' }, card);
    this.overlay.append(box);
    this.audio.whoosh && this.audio.whoosh();
    if (!reduced) gsap.fromTo(card, { xPercent: -40, skewX: -12, opacity: 0 }, { xPercent: 0, skewX: -4, opacity: 1, duration: 0.45, ease: 'back.out(1.6)' });
    await new Promise((res) => { const t = setTimeout(res, 2200); box.addEventListener('pointerdown', () => { clearTimeout(t); res(); }, { once: true }); });
    await gsap.to(card, { xPercent: 40, opacity: 0, duration: reduced ? 0.01 : 0.3, ease: 'power2.in' });
    gsap.to(box, { opacity: 0, duration: 0.2, onComplete: () => box.remove() });
  }
  async levelUp(mk, line) {
    this.levelup.innerHTML = '';
    const b = h('div', { class: 'badge' }, h('div', {}, h('b', {}, mk), h('small', {}, 'LEVEL UP')));
    const rays = h('div', { class: 'rays' });
    this.levelup.append(rays, b);
    gsap.fromTo(rays, { scale: 0.3, opacity: 0, rotate: 0 }, { scale: 1, opacity: 1, rotate: 40, duration: 1.3, ease: 'power2.out' });
    gsap.to(rays, { opacity: 0, duration: 0.5, delay: 1.2 });
    this.levelup.classList.remove('hidden');
    this.audio.chime();
    await gsap.fromTo(b, { scale: 2.4, rotate: -25, opacity: 0 }, { scale: 1, rotate: 0, opacity: 1, duration: 0.55, ease: 'back.out(1.8)' });
    await gsap.to(b, { scale: 0.4, x: -560, y: -300, opacity: 0, duration: 0.6, delay: 0.7, ease: 'power3.in' });
    this.levelup.classList.add('hidden');
  }
}
