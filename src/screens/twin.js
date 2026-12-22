// Your arm beside the robot's (Draft 13: one layout everywhere). At each concept the robot sits in a circle on
// the left (the main camera aimed into a hole in a dimming mask) and a human arm (src/core/human.js) in the
// scanner lens on the right, the same size, at the same height, lying the same way (shoulder left, arm right).
// Labels come in pairs at matching places, one control moves both, and a table under both reads across:
// ROBOT · concept · YOU. Every number comes from the model's measured markers or CONFIG, never typed in.
// If the arm can't load, the moment is skipped and the screen carries on.
import * as THREE from 'three';
import gsap from 'gsap';
import { h } from '../core/ui.js';
import { Lens, preloadArm, unclash } from '../core/human.js';
import { CONFIG, moment } from '../config.js';
import { wait } from './common.js';

export { preloadArm };
const WATER_N = 4.9;   // a 500 ml bottle (arm_measure.json)
const cm = (m) => Math.round(m * 100);
// Always the full name on screen (Prady, 18 Dec): never the abbreviation.
export const dof = (n) => `${n} degree${n === 1 ? '' : 's'} of freedom`;
const WHOLE = { x: 0.34, y: 0.02, z: 0, dist: 1.8, yaw: 0, pitch: 0 };

// ------------------------------------------------------------------ the layout
// opts: robot / you (circle names), solo (your arm only, centred), inset ({ x, y, size } for the lens and
// foot: { left, width, bottom } for the table: S10 puts both inside its monitor, no mask), size (circle px).
async function twinLayout(g, { robot = 'ROBOT', you = 'YOU', solo = false, inset = null, foot = null, size = 300, rows: rowsWanted } = {}) {
  const { ui, stage } = g;
  const L = g.lens || (g.lens = new Lens(ui.overlay, { high: stage.high }));
  const arm = await Promise.race([L.load(), wait(15000).then(() => null)]);   // slow devices: S3 preloads it long before
  if (!arm) return null;
  L.reset();
  const W = ui.overlay.offsetWidth || 1280, H = ui.overlay.offsetHeight || 720;
  let S = size;   // the circle size; focus() grows it for a result beat and puts it back
  const gap = 60, cy = Math.round(H / 2 - 8);
  const R = solo || inset ? null : { cx: W / 2 - gap / 2 - S / 2, cy, size: S };
  const Y = inset ? { cx: inset.x + inset.size / 2, cy: inset.y + inset.size / 2, size: inset.size } : { cx: solo ? W / 2 : W / 2 + gap / 2 + S / 2, cy, size: S };
  L.el.classList.add('twin'); L.el.classList.toggle('inset', !!inset);
  // A comparison shows two arms and nothing else (Draft 15): the story cut-outs and the screen rain step out
  // of the robot circle, and the top goes quiet (no goal: the button below says what to do; the threat chip
  // keeps only its eye). Not in the S10 inset: the fight keeps its HUD.
  const app = document.getElementById('app');
  const hiddenCards = inset ? [] : g.set.children.filter((o) => o.userData.card && o.visible);
  hiddenCards.forEach((o) => (o.visible = false));
  if (!inset) app.classList.add('twinning');
  const unhide = () => { hiddenCards.forEach((o) => (o.visible = true)); hiddenCards.length = 0; app.classList.remove('twinning'); stage.invalidate(); };
  L.open({ x: Y.cx - Y.size / 2, y: Y.cy - Y.size / 2, size: Y.size, title: you });

  const made = [];
  const add = (el) => { ui.overlay.append(el); made.push(el); return el; };
  const cam = { pos: stage.camera.position.toArray(), look: stage.target.toArray(), fov: stage.camera.fov };
  const par = stage.parallax.on; stage.parallax.on = false;
  if (!inset) {
    const mask = add(h('div', { class: 'twin-mask' }));
    if (R) { const m = `radial-gradient(circle ${S / 2}px at ${R.cx}px ${R.cy}px, transparent ${S / 2 - 1}px, #000 ${S / 2 + 1}px)`; mask.style.webkitMaskImage = m; mask.style.maskImage = m; }
    requestAnimationFrame(() => mask.classList.add('on'));
  }
  if (R) {
    const win = add(h('div', { class: 'twin-win', style: `left:${R.cx - S / 2}px;top:${R.cy - S / 2}px;width:${S}px;height:${S}px` }, h('div', { class: 'twin-ring' }), h('div', { class: 'twin-who' }, robot)));
    gsap.fromTo(win, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(1.6)' });
  }

  // Robot labels: pinned to world points, styled like the lens's, so a pair reads as a pair.
  const tagLayer = add(h('div', { class: 'twin-tags' }));
  const rtags = [];
  // A robot label whose point is outside the circle is hidden: it would sit on the blurred mask or on your lens.
  const place = () => { for (const t of rtags) { const s = stage.toScreen(t.at()); t.el.style.left = `${s.x}px`; t.el.style.top = `${s.y}px`; t.el.style.visibility = R && Math.hypot(s.x - R.cx, s.y - R.cy) > S / 2 + 6 ? 'hidden' : ''; } unclash(rtags.map((t) => t.el)); };
  gsap.ticker.add(place);
  const rtag = (text, at, cls = '') => {
    const el = h('div', { class: `twin-tag ${cls}` }, text); tagLayer.append(el);
    const t = { el, at, set: (tx, c) => { el.textContent = tx; if (c !== undefined) el.className = `twin-tag ${c}`; return t; }, remove: () => { el.remove(); const i = rtags.indexOf(t); if (i >= 0) rtags.splice(i, 1); } };
    rtags.push(t); place(); gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.3 });
    return t;
  };
  const clearR = () => { rtags.slice().forEach((t) => t.remove()); tagLayer.querySelectorAll('.twin-dot').forEach((d) => d.remove()); };
  // A signal dot travelling along the robot (world points), stopping part-way if the link is broken.
  const rdot = (pts, dur = 1.4, stopAt = 1) => new Promise((res) => {
    const el = h('div', { class: 'twin-dot' }); tagLayer.append(el);
    const o = { t: 0 }, n = pts.length - 1;
    const at = () => { const f = Math.min(o.t, 0.9999) * n, i = Math.floor(f); const v = pts[i]().lerp(pts[i + 1](), f - i); const s = stage.toScreen(v); el.style.left = `${s.x}px`; el.style.top = `${s.y}px`; };
    at();
    gsap.to(o, { t: stopAt, duration: dur * stopAt, ease: 'none', onUpdate: at, onComplete: () => { if (stopAt < 1) el.classList.add('stop'); res(el); } });
  });

  // The robot into its circle: the world point P at the circle's centre (dx, dy in px), `span` cm across it.
  // The first framing is a cut, hidden by the circle popping in: a tween would show the robot spilling out of
  // its circle under the blur while it travels.
  let framed = false, lastAim = null;
  const aimShot = (P, span, dx, dy) => {
    const el = stage.renderer.domElement, w = el.clientWidth || W, hh = el.clientHeight || H, c = stage.camera;
    const fov = 24, tn = Math.tan(THREE.MathUtils.degToRad(fov / 2)), ppu = S / span;
    const D = (hh * c.zoom) / (2 * ppu * tn);
    const x = P.x - (R.cx + dx - w / 2) / ppu, y = P.y + (R.cy + dy - hh / 2) / ppu;
    return { pos: [x, y, P.z + D], look: [x, y, P.z], fov };
  };
  const aim = (P, span, dur = 1, dx = 0, dy = 0) => {
    if (!R) return null;
    if (!framed) { framed = true; dur = 0; }
    lastAim = { P: P.clone(), span, dx, dy };
    const s = aimShot(P, span, dx, dy);
    if (dur <= 0.05) { stage.cut(s); return null; }
    return stage.shot(s, dur, 'power2.inOut');
  };

  // Focus: for a result beat both circles grow together (same size, same height, still side by side), the
  // table and the chrome step back and the room goes darker; when the beat is over they settle back and the
  // table, already filled in, returns. Both stay sharp: the robot circle is a hole over the live scene (the
  // camera moves with it), the lens is laid out at the big size once and scaled with a transform, then
  // re-rendered at its new size. who: [robot, you] swaps the two circle labels while it is big (a function is
  // read after the beat, for labels that show its result).
  const winEl = () => made.find((e) => e.classList.contains('twin-win'));
  const maskEl = () => made.find((e) => e.classList.contains('twin-mask'));
  const drawR = () => {
    const win = winEl(), mask = maskEl();
    if (win) Object.assign(win.style, { left: `${R.cx - S / 2}px`, top: `${R.cy - S / 2}px`, width: `${S}px`, height: `${S}px` });
    if (mask) { const m = `radial-gradient(circle ${S / 2}px at ${R.cx}px ${R.cy}px, transparent ${S / 2 - 1}px, #000 ${S / 2 + 1}px)`; mask.style.webkitMaskImage = m; mask.style.maskImage = m; }
    if (lastAim) stage.cut(aimShot(lastAim.P, lastAim.span, lastAim.dx * S / size, lastAim.dy * S / size));
  };
  let zoomed = false;
  const focus = async (fn, { hold = 600, who } = {}) => {
    if (inset || zoomed || stage.reduced) { await fn(); return; }
    zoomed = true;
    // the big frame: under the caption strip (a line may play while it is big), clear of the edges
    const top = 182, gapB = 90;
    const SB = Math.max(S, Math.round(solo ? Math.min(H - top - 46, 560) : Math.min(H - top - 46, (W - 140 - gapB) / 2, 560)));
    const cyB = top + SB / 2;
    const A = { s: S, rx: R ? R.cx : 0, ry: R ? R.cy : 0, yx: Y.cx, yy: Y.cy };
    const B = { s: SB, rx: W / 2 - gapB / 2 - SB / 2, ry: cyB, yx: solo ? W / 2 : W / 2 + gapB / 2 + SB / 2, yy: cyB };
    const st = { ...A };
    const lensBig = () => Object.assign(L.el.style, { left: `${B.yx - SB / 2}px`, top: `${B.yy - SB / 2}px`, width: `${SB}px`, height: `${SB}px` });
    const lensSmall = () => Object.assign(L.el.style, { left: `${A.yx - A.s / 2}px`, top: `${A.yy - A.s / 2}px`, width: `${A.s}px`, height: `${A.s}px` });
    const apply = () => {
      if (R) { S = st.s; R.cx = st.rx; R.cy = st.ry; R.size = S; drawR(); }
      gsap.set(L.el, { x: st.yx - B.yx, y: st.yy - B.yy, scale: st.s / SB });
    };
    const whoEl = winEl() && winEl().querySelector('.twin-who');
    const was = [whoEl && whoEl.textContent, L.titleEl.textContent];
    // out (the lens's own resize watcher waits: it would re-size the canvas to the scaled box on every frame)
    L.ro.unobserve(L.glass);
    lensBig(); apply();
    app.classList.add('twinzoom');
    gsap.to(footEl, { opacity: 0, duration: 0.25 }); footEl.style.pointerEvents = 'none';
    if (g.audio.whoosh) g.audio.whoosh();
    await gsap.to(st, { ...B, duration: 0.55, ease: 'power3.out', onUpdate: apply });
    gsap.set(L.el, { x: 0, y: 0, scale: 1 }); L.resize(); L.invalidate();
    const setWho = (w) => { if (!w) return; if (whoEl && w[0]) whoEl.innerHTML = w[0]; if (w[1]) L.titleEl.innerHTML = w[1]; };
    if (Array.isArray(who)) setWho(who);
    try { await fn(); if (typeof who === 'function') setWho(who()); await wait(hold); } finally {
      // back
      if (who) { if (whoEl && was[0] != null) whoEl.textContent = was[0]; L.titleEl.textContent = was[1]; }
      await gsap.to(st, { ...A, duration: 0.6, ease: 'power2.inOut', onUpdate: apply });
      lensSmall(); gsap.set(L.el, { x: 0, y: 0, scale: 1 }); L.resize(); L.invalidate();
      L.ro.observe(L.glass);
      Y.cx = A.yx; Y.cy = A.yy;
      app.classList.remove('twinzoom');
      footEl.style.pointerEvents = ''; gsap.to(footEl, { opacity: 1, duration: 0.35 });
      zoomed = false;
    }
  };

  // The table and the controls, under both circles.
  const footEl = add(h('div', { class: 'twin-foot' }));
  if (foot) Object.assign(footEl.style, { left: `${foot.left}px`, width: `${foot.width}px`, bottom: `${foot.bottom}px` });
  else { const fw = solo ? 640 : 2 * S + gap + 260; Object.assign(footEl.style, { left: `${W / 2 - fw / 2}px`, width: `${fw}px`, top: `${cy + S / 2 + 28}px` }); }
  const table = h('div', { class: `twin-table${solo ? ' solo' : ''}` });
  const ctl = h('div', { class: 'twin-ctl' });
  footEl.append(table, ctl);
  gsap.fromTo(footEl, { opacity: 0 }, { opacity: 1, duration: 0.4, delay: 0.15 });
  const rows = {};
  const cell = (cls, html) => { const d = h('div', { class: cls }); d.innerHTML = html; return d; };
  if (inset) table.append(cell('h r first', robot), cell('h k first', ''), cell('h y first', you));
  const row = (key, label, r, y) => {
    const first = !table.children.length ? ' first' : '';
    const c = solo ? { k: cell(`k${first}`, label), y: cell(`y${first}`, y) } : { r: cell(`r${first}`, r), k: cell(`k${first}`, label), y: cell(`y${first}`, y) };
    Object.values(c).forEach((e) => table.append(e));
    rows[key] = c; return c;
  };
  const set = (key, side, html) => { const c = rows[key] && rows[key][side]; if (!c) return; c.innerHTML = html; gsap.fromTo(c, { backgroundColor: '#ffe08a' }, { backgroundColor: 'rgba(255,240,196,0)', duration: 1.2, clearProps: 'backgroundColor' }); };
  const on = (key) => Object.entries(rows).forEach(([k, c]) => Object.values(c).forEach((e) => e.classList.toggle('on', k === key)));
  if (rowsWanted) rowsWanted.forEach((r) => row(...r));

  const clearCtl = () => { ctl.innerHTML = ''; };
  // One button; resolves on tap. The handler is live before anyone talks about it.
  const button = (label, { cls = 'btn' } = {}) => new Promise((res) => {
    clearCtl(); const b = h('button', { class: cls }, label); ctl.append(b);
    b.onclick = () => { g.audio.click(); b.disabled = true; res(); };
  });
  // Chips lit one at a time (the next one pulses); run(k) for each; resolves when all are done.
  const tapper = {};
  const chips = (list, run) => new Promise((res) => {
    clearCtl(); const el = {}; const got = []; let busy = false;
    const light = () => { const nx = list.find(([k]) => !got.includes(k)); list.forEach(([k]) => { el[k].disabled = !nx || k !== nx[0]; el[k].classList.toggle('next', !!nx && k === nx[0]); }); };
    const go = async (k) => { if (busy || got.includes(k)) return; busy = true; g.audio.click(); el[k].classList.remove('next'); await run(k); got.push(k); el[k].classList.add('done'); busy = false; light(); if (got.length === list.length) res(); };
    list.forEach(([k, label]) => { el[k] = h('button', { class: 'chip', onclick: () => go(k) }, label); ctl.append(el[k]); });
    tapper.tap = go; tapper.busy = () => busy;
    light();
  });
  // The last beat: a one-line classroom action (or the key idea) and the button to go on.
  const next = (label = 'Next', tryit, tag = 'TRY IT') => new Promise((res) => {
    clearCtl();
    if (tryit) ctl.append(h('div', { class: 'twin-try' }, h('span', { class: 'tag' }, tag), h('span', {}, tryit)));
    const b = h('button', { class: 'btn' }, label); ctl.append(b);
    gsap.fromTo(ctl.children, { opacity: 0 }, { opacity: 1, duration: 0.35, stagger: 0.1 });
    b.onclick = () => { g.audio.click(); res(); };
  });

  // Match cut (S3, page 1 → 2): the robot arm, lying straight, is placed behind your arm at the same screen
  // spot and size (shoulder on shoulder, tip on wrist); your arm dissolves into it, then the circle irises open.
  // prep() shows the rig. Resolves once the frame is open; the caller moves the camera on.
  const matchCut = async (prep) => {
    const { rig } = g;
    gsap.ticker.remove(place);
    made.filter((e) => !e.classList.contains('twin-mask')).forEach((e) => gsap.to(e, { opacity: 0, duration: 0.3, onComplete: () => e.remove() }));
    L.clearTags(); Object.keys(arm.cartMats || {}).forEach((k) => L.glow(k, 0));
    await L.mode('skin', 0.3);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const gl = L.glass || L.el;
    const sp = (n) => { const v = arm.world(n).project(L.camera); return { x: L.el.offsetLeft + gl.offsetLeft + (v.x * 0.5 + 0.5) * gl.offsetWidth, y: L.el.offsetTop + gl.offsetTop + (-v.y * 0.5 + 0.5) * gl.offsetHeight }; };
    const a = sp('J_shoulder'), b = sp('J_wrist');
    prep && prep();
    rig.set({ base: 0, shoulder: 0, elbow: 0, grip: 10 });
    const P = rig.shoulderWorld(), len = rig.tipWorld().distanceTo(P);
    const el = stage.renderer.domElement, w = el.clientWidth || W, hh = el.clientHeight || H, c = stage.camera;
    const fov = 24, ppu = Math.hypot(b.x - a.x, b.y - a.y) / len;
    const D = (hh * c.zoom) / (2 * ppu * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
    const x = P.x - (a.x - w / 2) / ppu, y = P.y + (a.y - hh / 2) / ppu;
    stage.cut({ pos: [x, y, P.z + D], look: [x, y, P.z], fov });
    // a hole in the dark mask exactly under the lens, then your arm fades into the robot's
    const mask = made.find((e) => e.classList.contains('twin-mask'));
    const hole = { r: Y.size / 2 };
    const cut = () => { if (!mask) return; const m = `radial-gradient(circle ${hole.r}px at ${Y.cx}px ${Y.cy}px, transparent ${hole.r - 1}px, #000 ${hole.r + 1}px)`; mask.style.webkitMaskImage = m; mask.style.maskImage = m; };
    cut();
    g.audio.whoosh();
    await gsap.to(L.el, { opacity: 0, duration: 0.8, ease: 'sine.inOut' });
    L.el.classList.remove('on', 'twin', 'inset'); L.on = false; gsap.ticker.remove(L.tick); L.clearExtras();
    gsap.set(L.el, { opacity: 1 });
    await gsap.to(hole, { r: Math.hypot(W, H), duration: 0.9, ease: 'power2.in', onUpdate: cut });
    if (mask) mask.remove();
    stage.parallax.on = par;
    unhide();
  };
  const close = async ({ camera = true } = {}) => {
    gsap.ticker.remove(place);
    made.forEach((e) => gsap.to(e, { opacity: 0, duration: 0.3, onComplete: () => e.remove() }));
    await L.close(); L.el.classList.remove('twin', 'inset');
    stage.parallax.on = par;
    unhide();
    if (camera && R) stage.shot(cam, 0.8, 'power2.inOut');
  };
  return { L, arm, R, Y, aim, focus, rtag, clearR, rdot, row, set, on, rows, table, ctl, button, chips, tapper, next, clearCtl, close, matchCut };
}

// ------------------------------------------------------------------ S3 · degrees of freedom, your arm first
// Page 1 of S3: before any robot, the student looks at their own arm (the review asked for the human arm
// first). Same frame as every comparison, your circle only: one joint at a time (elbow, wrist, forearm,
// shoulder); the word DOF is only given after they have watched the elbow move one way.
// Resolves true when done, false if the arm could not load (S3 then explains DOF on the robot alone).
const TOURS = {
  elbow: { ways: 1, frame: { at: 'J_elbow', dist: 0.85, yaw: 0, pitch: 4 }, glow: 'elbow' },
  wrist: { ways: 2, frame: { at: 'J_wrist', dist: 0.6, yaw: -22, pitch: 10 }, glow: 'wrist' },
  forearm: { ways: 1, glow: 'radioulnar' },
  shoulder: { ways: 3, frame: { at: 'J_shoulder', dist: 0.75, yaw: -32, pitch: 16 }, glow: 'shoulder' },
};
// Your joint, moved through each of its ways; tag() names what is happening. Used on page 1 and in the compare.
async function moveYours(L, k, tag) {
  if (k === 'elbow') { await L.pose({ elbow: 120 }, 1.0); tag('bends'); await L.pose({ elbow: 0 }, 1.0); tag('straightens'); }
  if (k === 'wrist') { tag('way 1: up and down'); await L.pose({ wristFlex: 60 }, 0.6); await L.pose({ wristFlex: -50 }, 0.8); await L.pose({ wristFlex: 0 }, 0.5); tag('way 2: side to side'); await L.pose({ wristDev: 25 }, 0.5); await L.pose({ wristDev: -18 }, 0.6); await L.pose({ wristDev: 0 }, 0.4); }
  if (k === 'forearm') { tag('twists'); await L.pose({ pron: 80 }, 0.9); await L.pose({ pron: -70 }, 1.2); await L.pose({ pron: 0 }, 0.7); }
  if (k === 'shoulder') { tag('way 1 · lift'); await L.pose({ shFlex: 45 }, 0.7); await L.pose({ shFlex: 0 }, 0.5); tag('way 2 · swing out'); await L.pose({ shAway: 45 }, 0.7); await L.pose({ shAway: 0 }, 0.5); tag('way 3 · twist'); await L.pose({ elbow: 90 }, 0.5); await L.pose({ shRot: 55 }, 0.6); await L.pose({ shRot: -30 }, 0.6); await L.pose({ shRot: 0, elbow: 0 }, 0.6); }
}

export async function twinDOF(g, { prep } = {}) {
  const { ui } = g;
  const T = await twinLayout(g, { solo: true, you: 'YOUR ARM', rows: [['joint', 'JOINT', null, '<span class="dim">Tap the lit joint below.</span>'], ['count', 'COUNT', null, '0 ways to move so far']] });
  if (!T) return false;
  const { L, arm } = T;
  L.frame(WHOLE, 0); L.mode('xray', 0.9);
  const mid = () => arm.world('J_elbow').lerp(arm.world('J_wrist'), 0.5);
  const got = [];
  const sum = () => `${got.map((k) => TOURS[k].ways).join(' + ')} = <b>${dof(got.reduce((a, k) => a + TOURS[k].ways, 0))}</b>`;
  const NAME = { elbow: 'Your <b>elbow</b>', wrist: 'Your <b>wrist</b>', forearm: 'Your <b>forearm</b>', shoulder: 'Your <b>shoulder</b>' };
  const DONE = {
    elbow: 'Your elbow moves <b>one way</b>: bend and straighten. One way to move = <b>1 degree of freedom</b>.',
    wrist: 'Your wrist moves <b>2 ways</b>: up and down, side to side. <b>2 degrees of freedom</b>.',
    forearm: 'Your forearm <b>twists</b>: one way to move, <b>1 degree of freedom</b>.',
    shoulder: 'Your shoulder is <b>one joint</b> that moves <b>3 ways</b>: lift, swing out, twist. <b>3 degrees of freedom</b>.',
  };
  const tour = async (k) => {
    L.clearTags();
    const tr = TOURS[k];
    if (k === 'forearm') { const m = mid(); L.frame({ at: [m.x, m.y, m.z], dist: 0.7, yaw: 0, pitch: 38 }); } else L.frame(tr.frame);
    L.glow(tr.glow, 1);
    T.set('joint', 'y', `${NAME[k]}: watch it move.`);
    const t = L.tag(k[0].toUpperCase() + k.slice(1), k === 'forearm' ? mid : tr.frame.at, 'ok');
    const watch = async () => {
      if (k === 'elbow') await L.mode('muscle', 0.4);
      await moveYours(L, k, (s) => t.set(s));
      t.set(`${tr.ways} way${tr.ways > 1 ? 's' : ''} to move · ${dof(tr.ways)}`, 'ok');
      if (k === 'elbow') await ui.say('Meera', 'One way a joint can move on its own is one degree of freedom.');
    };
    // the first joint is the idea itself: one joint, one way to move, seen big
    if (k === 'elbow') await T.focus(watch, { hold: 300 }); else await watch();
    T.set('joint', 'y', DONE[k]);
    got.push(k); T.set('count', 'y', sum());
    if (k === 'elbow') await L.mode('xray', 0.4);
    if (k === 'shoulder') await ui.say('Meera', 'Your shoulder is one joint that moves three ways. So it has three degrees of freedom.');
    L.glow(tr.glow, 0);
  };
  const ORDER = ['elbow', 'wrist', 'forearm', 'shoulder'];
  const gl = ui.goal('Look at your own arm', ['Tap the lit joint under your arm', 'Watch how many ways it moves', 'Press “Now the robot”']);
  const all = T.chips(ORDER.map((k) => [k, k[0].toUpperCase() + k.slice(1)]), tour);
  await ui.say('Meera', 'Before we build his arm, look at your own. Tap a joint and watch how it moves.');
  g.setHints([
    { text: 'Tap the lit joint button under your arm.' },
    { text: 'Count the ways each joint moves: one way is one degree of freedom.' },
    { text: 'Watch the joints you haven’t tapped yet.' },
  ], async () => { for (const k of ORDER) { while (T.tapper.busy()) await wait(150); if (!got.includes(k)) await T.tapper.tap(k); } });
  await all;
  g.clearHints(); if (gl) { gl.tick(0); gl.tick(1); }
  L.clearTags(); L.frame(WHOLE, 1); Object.keys(arm.cartMats).forEach((k) => L.glow(k, 0.6));
  T.set('joint', 'y', 'Shoulder 3 + elbow 1 + forearm 1 + wrist 2.');
  T.set('count', 'y', '<b>7 degrees of freedom</b> from shoulder to wrist (fingers not counted).');
  await ui.say('Meera', 'Seven ways to move, shoulder to wrist. Now let’s see how many the robot has.');
  await T.next('Now the robot', 'Hold your upper arm still with your other hand. Bend your elbow: it only bends and straightens.');
  ui.goal(null);
  if (prep) await T.matchCut(prep); else await T.close({ camera: false });
  return true;
}

// The end of S3: the robot's count beside yours, joint by joint (shoulder, elbow, hand), one tap moves both.
export async function compareDOF(g) {
  const { ui, rig, audio } = g;
  const T = await twinLayout(g, { robot: 'MODEL ARM', rows: [['joint', 'JOINT', '<span class="dim">Tap the lit joint below.</span>', '<span class="dim">Tap the lit joint below.</span>'], ['total', 'WAYS TO MOVE', '0', '0']] });
  if (!T) return;
  const { L } = T;
  rig.set({ base: 0, shoulder: 35, elbow: -45, grip: 10 }, 0.6);
  T.aim(rig.planeToWorld(8, -1), 31, 1.2);
  L.frame(WHOLE, 0); L.mode('xray', 0.9);
  ui.goal('Your arm and the model arm', ['Tap the lit joint: both arms move it']);
  const tot = { r: 0, y: 0 };
  const whirr = () => { audio.whirr(2); const iv = setInterval(() => audio.whirr(2), 120); return () => clearInterval(iv); };
  const ROBOT = {
    shoulder: async () => {
      rig.glow('base', true); const b = T.rtag('base · turns', () => rig.planeToWorld(0, -7), 'ok low');
      await rig.set({ base: -35 }, 0.6); await rig.set({ base: 35 }, 0.9); await rig.set({ base: 0 }, 0.6); rig.glow('base', false);
      rig.glow('shoulder', true); const s = T.rtag('shoulder · lifts', () => rig.shoulderWorld(), 'ok');
      await rig.set({ shoulder: 10 }, 0.6); await rig.set({ shoulder: 60 }, 0.8); await rig.set({ shoulder: 35 }, 0.6); rig.glow('shoulder', false);
      b.set('base · 1 way'); s.set('shoulder · 1 way');
    },
    elbow: async () => { rig.glow('elbow', true); const e = T.rtag('elbow · bends', () => rig.elbow.getWorldPosition(new THREE.Vector3()), 'ok'); await rig.set({ elbow: -90 }, 0.6); await rig.set({ elbow: -10 }, 0.8); await rig.set({ elbow: -45 }, 0.6); rig.glow('elbow', false); e.set('elbow · 1 way'); },
    hand: async () => { rig.glow('gripper', true); const p = T.rtag('gripper · opens, closes', () => rig.tipWorld(), 'ok'); await rig.set({ grip: 80 }, 0.5); await rig.set({ grip: 0 }, 0.5); await rig.set({ grip: 10 }, 0.4); rig.glow('gripper', false); p.set('gripper · 1 way'); },
  };
  const YOURS = {
    shoulder: async () => { L.glow('shoulder', 1); const t = L.tag('Shoulder', 'J_shoulder', 'ok'); await moveYours(L, 'shoulder', (s) => t.set(s)); t.set('shoulder · 3 ways'); L.glow('shoulder', 0); },
    elbow: async () => { L.glow('elbow', 1); const t = L.tag('Elbow', 'J_elbow', 'ok'); await moveYours(L, 'elbow', (s) => t.set(s)); t.set('elbow · 1 way'); L.glow('elbow', 0); },
    hand: async () => {
      L.glow('radioulnar', 1); const mid = () => L.arm.world('J_elbow').lerp(L.arm.world('J_wrist'), 0.5);
      const f = L.tag('Forearm', mid, 'ok'); await moveYours(L, 'forearm', (s) => f.set(s)); f.set('forearm · 1 way'); L.glow('radioulnar', 0);
      L.glow('wrist', 1); const w = L.tag('Wrist', 'J_wrist', 'ok'); await moveYours(L, 'wrist', (s) => w.set(s)); w.set('wrist · 2 ways'); L.glow('wrist', 0);
    },
  };
  const ROW = {
    shoulder: ['SHOULDER', 'base turns + shoulder lifts: <b>2</b>', 'lifts, swings out, twists: <b>3</b>', 2, 3],
    elbow: ['ELBOW', 'bends: <b>1</b>', 'bends: <b>1</b>', 1, 1],
    hand: ['HAND', 'gripper opens and closes: <b>1</b>', 'forearm twists 1 + wrist 2: <b>3</b>', 1, 3],
  };
  const run = async (k) => {
    T.clearR(); L.clearTags();
    const [label, r, y, nr, ny] = ROW[k];
    T.rows.joint.k.textContent = label;
    T.set('joint', 'r', '<span class="dim">watch…</span>'); T.set('joint', 'y', '<span class="dim">watch…</span>');
    const stop = whirr();
    await Promise.all([ROBOT[k](), YOURS[k]()]);
    stop();
    tot.r += nr; tot.y += ny;
    T.set('joint', 'r', r); T.set('joint', 'y', y);
    T.set('total', 'r', `<b>${tot.r}</b>`); T.set('total', 'y', `<b>${tot.y}</b>`);
  };
  const all = T.chips([['shoulder', 'Shoulder'], ['elbow', 'Elbow'], ['hand', 'Hand']], run);
  await all;
  T.clearR(); L.clearTags();
  // The count, big: every joint moving at once on both arms, four ways against seven.
  await T.focus(async () => {
    const stop = whirr();
    const RJ = ['base', 'shoulder', 'elbow', 'gripper'], YJ = ['shoulder', 'elbow', 'radioulnar', 'wrist'];
    RJ.forEach((j) => rig.glow(j, true)); YJ.forEach((j) => L.glow(j, 1));
    await Promise.all([
      rig.set({ base: -30, shoulder: 60, elbow: -90, grip: 70 }, 1.3),
      L.pose({ shFlex: 40, shAway: 30, shRot: 20, elbow: 80, pron: 60, wristFlex: 40, wristDev: 15 }, 1.3, 'sine.inOut'),
    ]);
    await Promise.all([
      rig.set({ base: 0, shoulder: 35, elbow: -45, grip: 10 }, 1.1),
      L.pose({ shFlex: 0, shAway: 0, shRot: 0, elbow: 0, pron: 0, wristFlex: 0, wristDev: 0 }, 1.1, 'sine.inOut'),
    ]);
    stop();
    RJ.forEach((j) => rig.glow(j, false)); YJ.forEach((j) => L.glow(j, 0));
  }, { hold: 1300, who: ['MODEL ARM · <b>4</b> ways', 'YOU · <b>7</b> ways'] });
  T.rows.joint.k.textContent = 'JOINTS';
  T.set('joint', 'r', 'base, shoulder, elbow, gripper'); T.set('joint', 'y', 'shoulder 3, elbow 1, forearm 1, wrist 2');
  T.set('total', 'r', '<b>4 degrees of freedom</b>'); T.set('total', 'y', '<b>7 degrees of freedom</b>');
  T.on('total');
  await ui.say('Meera', 'Your arm can move seven ways. The model arm moves four. Each way to move needs its own motor.');
  await T.next('Next', 'Each way to move is one degree of freedom, and each one needs its own motor. So 4 ways = 4 motors.', 'KEY IDEA');
  ui.goal(null);
  await T.close();
}

// ------------------------------------------------------------------ S6 · your elbow first
// Before the robot gets an elbow: Mk1 (one straight pipe) beside your straight arm. "Bend both": yours folds,
// your hand comes near; Mk1 can't, its tip stays 20 cm out.
export async function twinElbowIntro(g) {
  const { ui, rig } = g;
  const mk1 = CONFIG.rig.mk1Beam;
  const T = await twinLayout(g, { robot: 'ROBOT · Mk1' });
  if (!T) return;
  const { L, arm } = T;
  const was = { mode: rig.mode, L1: rig.L1, angles: { ...rig.angles } };
  rig.setMode('mk1'); rig.set({ base: 0, shoulder: 0 });
  T.aim(rig.planeToWorld(10, -1), 28, 1.2);
  const up = arm.world('J_shoulder').distanceTo(arm.world('J_elbow')), fore = arm.world('J_elbow').distanceTo(arm.world('J_wrist'));
  L.frame({ x: 0.3, y: 0.06, z: 0, dist: 1.7, yaw: 0, pitch: 0 }, 0);
  L.mode('xray', 0);
  T.row('elbow', 'ELBOW', '<b>none</b> · one pipe', `<b>middle</b> · ${cm(up)} + ${cm(fore)} cm`);
  T.row('reach', 'REACH', `<b>${mk1} cm</b>`, `<b>${cm(up + fore)} cm</b>`);
  ui.goal('Where the elbow sits', ['Press “Bend both”']);
  // one label per circle names the part; the numbers live in the table
  const rt = T.rtag('No elbow', () => rig.planeToWorld(9, 1.6), 'warn');
  const e = L.tag('Elbow · middle', () => L.arm.world('J_elbow').add(new THREE.Vector3(0, 0.06, 0)), 'ok');
  let w = null;
  const bend = T.button('▶ Bend both');
  await ui.say('Meera', "Look where your own elbow sits: near the middle of your arm. That's how your hand reaches near and far.");
  await bend;
  // The result, big: Mk1 tries (a shiver, nothing folds) while your arm folds and reaches out again.
  await T.focus(async () => {
    gsap.to(rig.angles, { shoulder: 3, duration: 0.12, yoyo: true, repeat: 5, onUpdate: () => rig.apply() });
    rt.set('can’t bend', 'warn');
    await L.pose({ elbow: 140 }, 2.2, 'sine.inOut');
    w = L.tag('hand comes near', 'J_wrist', 'good low');
    await wait(1200);
    await L.pose({ elbow: 0 }, 1.4); w.set('hand goes far', 'ok low');
  }, { hold: 400 });
  T.set('reach', 'r', `<b>${mk1} cm</b> only`); T.set('reach', 'y', '<b>far</b> and <b>near</b>');
  T.on('reach');
  await T.next('Give it an elbow', 'Reach out far, then touch your shoulder. Your elbow does both.');
  ui.goal(null);
  e.remove();
  await T.close();
  rig.setMode(was.mode, was.L1); rig.set(was.angles);
}

// ------------------------------------------------------------------ S6 · where the elbow sits, both arms
// The kit arm (8 + 12) and yours (30 + 26), each with its reach zone. "Fold both" finds the closest point;
// "Bend the other way" shows the one difference: a servo turns both ways, your elbow locks straight.
export async function twinReach(g) {
  const { ui, rig } = g;
  const { upper: u, fore: f } = CONFIG.rig;
  const T = await twinLayout(g, { robot: 'ROBOT · Mk2' });
  if (!T) return;
  const { L, arm } = T;
  rig.setMode('mk2', u); rig.set({ base: 0, shoulder: 0, elbow: 0 }); rig.ring(Math.abs(f - u), u + f);
  T.aim(rig.shoulderWorld(), 44, 1.2);
  const up = arm.world('J_shoulder').distanceTo(arm.world('J_elbow')), fore = arm.world('J_elbow').distanceTo(arm.world('J_wrist'));
  // Where the wrist really stops: the elbow's own limit (145°), measured on the model.
  L.pose({ elbow: 145 }, 0); const stopAt = arm.world('J_shoulder').distanceTo(arm.world('J_wrist')); L.pose({ elbow: 0 }, 0);
  const Sh = arm.world('J_shoulder');
  L.frame({ x: Sh.x, y: Sh.y, z: 0, dist: 2.55, yaw: 0, pitch: 0 }, 0);
  L.mode('xray', 0);
  const band = L.ring(stopAt, up + fore); band.position.x = Sh.x; band.position.y = Sh.y;
  T.row('arm', 'ARM', `${u} cm + ${f} cm`, `${cm(up)} cm + ${cm(fore)} cm`);
  T.row('close', 'CLOSEST', '<span class="dim">—</span>', '<span class="dim">—</span>');
  T.row('bends', 'BENDS', '<span class="dim">—</span>', '<span class="dim">—</span>');
  ui.goal('Two elbows', ['Press “Fold both”']);
  const rt = T.rtag('tip', () => rig.tipWorld(), 'ok');
  const w = L.tag('wrist', 'J_wrist', 'ok');
  const fold = T.button('▶ Fold both');
  await ui.say('Meera', 'Your own elbow sits near the middle of your arm, just like the kit’s.');
  await fold;
  await T.focus(async () => {
    rig.set({ elbow: -165 }, 2.6);
    await L.pose({ elbow: 145 }, 2.6, 'sine.inOut');
    rt.set(`closest ${f} − ${u} = ${Math.abs(f - u)} cm`, 'ok');
    w.set(`wrist · ${cm(stopAt)} cm out`, 'warn');
  }, { hold: 1400 });
  T.on('close');
  T.set('close', 'r', `${f} − ${u} = <b>${Math.abs(f - u)} cm</b>`);
  T.set('close', 'y', `elbow stops at 145°: wrist <b>${cm(stopAt)} cm</b> out`);
  ui.goal('Two elbows', ['Press “Bend the other way”']);
  await T.button('▶ Bend the other way');
  await T.focus(async () => {
    rig.set({ elbow: 50 }, 1.6);
    await L.pose({ elbow: 0 }, 1.2);
    L.glow('elbow', 1, 0xff6a4a);
    rt.set('bends back too', 'good');
    w.set('elbow locks straight at 0°', 'warn');
    await wait(400);
  }, { hold: 1200 });
  T.on('bends');
  T.set('bends', 'r', '<b>both</b> ways'); T.set('bends', 'y', '<b>one</b> way only');
  await ui.say('Meera', 'One difference: a servo turns both ways. Your elbow only bends one way.');
  await T.next('Next', 'Try to bend your elbow backwards. It stops when your arm is straight.');
  ui.goal(null);
  L.glow('elbow', 0);
  await T.close();
  rig.set({ shoulder: 40, elbow: -30 }, 0.6);
  rig.hideRing();
}

// ------------------------------------------------------------------ S7 · moment, then robot and you
// Step by step (review #12, #13): what a moment is (a door near its hinge vs at the handle), then the model
// arm with its load beside your arm with a bottle: pivot, force and distance labelled the same on both, and
// one toggle (out / tucked in) that moves both. Same force, shorter distance, smaller moment.
function doorPic() {
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const svg = sv('svg', { width: '100%', height: 122, viewBox: '0 0 340 122', role: 'img', 'aria-label': 'A door seen from above: pushed near the hinge it barely turns, pushed at the handle it swings' });
  const panel = (x0, label) => {
    const gr = sv('g', {}); svg.append(gr);
    gr.append(sv('line', { x1: x0, y1: 30, x2: x0 + 150, y2: 30, stroke: '#c9c2b0', 'stroke-width': 3, 'stroke-dasharray': '6 5' }));
    const door = sv('g', {}); gr.append(door);
    door.append(sv('rect', { x: x0, y: 24, width: 140, height: 12, rx: 3, fill: '#b9773e', stroke: '#23284A', 'stroke-width': 2.5 }));
    gr.append(sv('circle', { cx: x0, cy: 30, r: 7, fill: '#FFC83D', stroke: '#23284A', 'stroke-width': 2.5 }));
    const push = sv('g', { opacity: 0 }); door.append(push);
    const t = sv('text', { x: x0 + 70, y: 98, 'text-anchor': 'middle', 'font-family': 'Nunito', 'font-weight': 800, 'font-size': 14, fill: '#23284A' }); t.textContent = label; gr.append(t);
    const r = sv('text', { x: x0 + 70, y: 116, 'text-anchor': 'middle', 'font-family': 'Nunito', 'font-weight': 800, 'font-size': 14, fill: '#C2410C' }); gr.append(r);
    return { door, push, x0, t: r };
  };
  const A = panel(14, 'near the hinge'), B = panel(184, 'at the handle');
  const arrow = (P, at) => { P.push.innerHTML = ''; P.push.append(sv('path', { d: `M${P.x0 + at} 84 V44`, stroke: '#F0644A', 'stroke-width': 5, 'stroke-linecap': 'round' }), sv('path', { d: `M${P.x0 + at - 8} 54 L${P.x0 + at} 42 L${P.x0 + at + 8} 54`, fill: 'none', stroke: '#F0644A', 'stroke-width': 5, 'stroke-linejoin': 'round' })); };
  arrow(A, 22); arrow(B, 132);
  const play = async () => {
    for (const [P, deg, lbl] of [[A, -6, 'barely turns'], [B, -55, 'it swings']]) {
      P.door.setAttribute('transform', ''); P.t.textContent = lbl;
      gsap.set(P.push, { opacity: 1 });
      await gsap.to(P.door, { rotation: deg, svgOrigin: `${P.x0} 30`, duration: 1.1, ease: 'power2.out' });
      gsap.to(P.push, { opacity: 0.25, duration: 0.3 });
    }
  };
  return { el: svg, play };
}

export async function twinMoment(g) {
  const { ui, rig, stage, audio } = g;
  // 1 · The idea on its own, before any arm: a door.
  const W = ui.overlay.offsetWidth || 1280, H = ui.overlay.offsetHeight || 720;
  g.focus(true);
  const door = doorPic();
  const doorBtn = h('button', { class: 'btn', style: 'margin-top:10px' }, 'Now the arms');
  const lead = h('p'); lead.innerHTML = 'How strongly a <b>force</b> turns something around a <b>pivot</b>.';
  const dc = h('div', { class: 'twin-door', style: `left:${W / 2 - 280}px;top:${H / 2 - 150}px` }, h('h3', {}, 'WHAT IS A MOMENT?'), lead, door.el, doorBtn);
  doorBtn.style.visibility = 'hidden';
  ui.overlay.append(dc); gsap.fromTo(dc, { opacity: 0 }, { opacity: 1, duration: 0.4 });
  const doorGo = new Promise((r) => (doorBtn.onclick = () => { audio.click(); r(); }));
  const playing = door.play();
  await ui.say('Meera', 'A moment is how strongly a force turns something around a pivot.', { focus: dc });
  await playing;
  await ui.say('Meera', 'Push a door near its hinge and it barely turns. Push at the handle and it swings.', { focus: dc });
  doorBtn.style.visibility = '';
  await doorGo;
  gsap.to(dc, { opacity: 0, duration: 0.25, onComplete: () => dc.remove() });

  // 2 · The model arm and its load beside your arm and a bottle.
  const T = await twinLayout(g, { robot: 'ROBOT · Mk2' });
  if (!T) { g.focus(false); return; }
  const { L, arm } = T;
  const F = CONFIG.s7.load;
  const was = { L1: rig.L1, L2: rig.L2, angles: { ...rig.angles }, vis: rig.root.visible };
  rig.root.visible = true;
  rig.setLengths(CONFIG.rig.upper, CONFIG.rig.fore); rig.set({ base: 0, shoulder: 0, elbow: 0, grip: 45 });
  T.aim(rig.planeToWorld(10, -4), 29, 1.2);
  L.mode('muscle', 0); L.bottle(true);
  L.frame({ x: 0.3, y: -0.12, z: 0, dist: 2.1 }, 0);
  // Robot guides: the distance under the arm and the drop lines, drawn in the scene (removed at the end).
  const guides = new THREE.Group(); g.set.add(guides);
  const seg = (a, b, color, dashed) => {
    const m = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.6, gapSize: 0.4, depthTest: false, transparent: true }) : new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true });
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), m); if (dashed) l.computeLineDistances(); l.renderOrder = 20; guides.add(l);
  };
  const RY = -9.5;   // the distance line, cm below the shoulder
  const rDist = () => +rig.tipPlanar().x.toFixed(1);
  const drawR = () => {
    guides.children.slice().forEach((o) => { o.geometry.dispose(); o.material.dispose(); guides.remove(o); });
    const d = rDist(), tp = rig.tipPlanar();
    seg(rig.planeToWorld(0, RY), rig.planeToWorld(d, RY), 0xffc83d);
    seg(rig.planeToWorld(0, 0), rig.planeToWorld(0, RY - 0.4), 0xffc83d, true); seg(rig.planeToWorld(d, tp.y), rig.planeToWorld(d, RY - 0.4), 0xffc83d, true);
    stage.invalidate(); return d;
  };
  const lever = () => { const s = arm.world('J_shoulder'), p = arm.world('P_grip'); return { s, p, d: Math.hypot(p.x - s.x, p.z - s.z) }; };
  const drawY = () => {
    L.clearExtras();
    const { s, p, d } = lever(), y = Math.min(s.y, p.y) - 0.1;
    L.line([s.x, y, 0.1], [p.x, y, 0.1]); L.line([s.x, s.y, 0.1], [s.x, y - 0.02, 0.1], 0xffc83d, true); L.line([p.x, p.y, 0.1], [p.x, y - 0.02, 0.1], 0xffc83d, true);
    L.line([p.x, p.y - 0.06, 0.12], [p.x, p.y - 0.2, 0.12], 0xf0644a);
    return { d: cm(d), s, p, y };
  };
  // Paired labels: pivot (blue), force (coral), distance (yellow), the same on both sides.
  const rP = T.rtag('pivot: shoulder', () => rig.shoulderWorld(), 'pivot');
  const rF = T.rtag(`force ${F} N ↓`, () => rig.tipWorld().add(new THREE.Vector3(0.8, -4, 0)), 'force right');
  const rD = T.rtag('distance', () => rig.planeToWorld(rDist() / 2, RY), 'dist low');
  let yD, yF, yP, last = null;
  const show = async (which) => {
    const out = which === 'out';
    await Promise.all([
      rig.set(out ? { shoulder: 0, elbow: 0 } : { shoulder: 0, elbow: -90 }, 0.9),
      L.pose(out ? { shFlex: 0, elbow: 0, hand: 1, handClip: 'grip' } : { shFlex: -90, elbow: 90, hand: 1, handClip: 'grip' }, 0.9),
    ]);
    const dr = drawR(), Y = drawY(), mr = moment(F, dr), my = moment(WATER_N, Y.d);
    [yD, yF, yP].forEach((t) => t && t.remove());
    yD = L.tag(`distance ${Y.d} cm`, [(Y.s.x + Y.p.x) / 2, Y.y, 0.1], 'dist low');
    yF = L.tag(`force ${WATER_N} N ↓`, [Y.p.x + 0.02, Y.p.y - 0.14, 0.12], 'force right');
    yP = L.tag('pivot: shoulder', 'J_shoulder', 'pivot');
    rD.set(`distance ${dr} cm`);
    L.strain(out ? 1 : 0.25);
    T.set('dist', 'r', `<b>${dr} cm</b>`); T.set('dist', 'y', `<b>${Y.d} cm</b>`);
    T.set('moment', 'r', `${F} × ${dr} = <b>${mr} N·cm</b>`); T.set('moment', 'y', `${WATER_N} × ${Y.d} = <b>${my} N·cm</b>`);
    const was = last; last = { mr, my };
    return was;
  };
  T.row('force', 'FORCE', `load <b>${F} N</b>`, `500 g bottle <b>${WATER_N} N</b>`);
  T.row('dist', 'DISTANCE', '—', '—');
  T.row('moment', 'MOMENT', '—', '—');
  ui.goal('A moment on both arms', ['Watch the pivot, the force and the distance']);
  await show('out');
  L.glow('shoulder', 1);
  T.on('force');
  await ui.say('Meera', 'Your shoulder is the pivot. A 500 gram bottle pulls down with about 4.9 newtons.');
  T.on('moment');
  await ui.say('Meera', 'Force times distance gives the moment, in newton-centimetres.');
  ui.goal('A moment on both arms', ['Tap “Tucked in”: both arms bring the load closer']);
  const k = { out: true };
  await new Promise((res) => {
    T.clearCtl();
    [['out', 'Straight out'], ['tuck', 'Tucked in']].forEach(([key, label]) => {
      const b = h('button', { class: `chip${key === 'out' ? ' done' : ' next'}` }, label);
      b.onclick = async () => {
        audio.click(); T.ctl.querySelectorAll('.chip').forEach((c) => c.classList.remove('next', 'done')); b.classList.add('done'); T.on('moment');
        // the first tuck is the result: big, with the moment dropping on both circles
        if (key === 'tuck' && !k.tuck) {
          let was;
          await T.focus(async () => { was = await show(key); }, { hold: 2200, who: () => was && [`moment ${was.mr} → <b>${last.mr} N·cm</b>`, `moment ${was.my} → <b>${last.my} N·cm</b>`] });
        } else await show(key);
        k[key] = true; if (k.tuck) res();
      };
      T.ctl.append(b);
    });
  });
  T.on('moment');
  await ui.say('Meera', 'Same bottle, shorter distance, smaller moment. Your shoulder has known this all along.');
  await ui.say('Meera', 'The arm’s motor has to beat this moment to lift something.');
  await T.next('Now the beam', 'Hold a full water bottle straight out, then with your elbow tucked in. Feel your shoulder.');
  ui.goal(null);
  L.strain(0); L.glow('shoulder', 0); rP.remove(); rF.remove(); rD.remove();
  await T.close();
  guides.children.slice().forEach((o) => { o.geometry.dispose(); o.material.dispose(); }); g.set.remove(guides);
  rig.setLengths(was.L1, was.L2); rig.set(was.angles); rig.root.visible = was.vis;
  g.focus(false); stage.invalidate();
}

// ------------------------------------------------------------------ S9 · the signal chain, both arms
// The same three steps on both (review #19): decides → carries → moves. One "Send a signal" sends a dot down
// the robot (Nano at the base → wire → servo, the gripper closes) and a pulse down your arm (brain → nerve →
// muscle, your fingers close), lighting the table row by row.
export async function twinSignal(g) {
  const { ui, rig, stage, audio } = g;
  const T = await twinLayout(g, { robot: 'ROBOT · Mk3' });
  if (!T) return;
  const { L } = T;
  g.focus(true);
  const was = { vis: rig.root.visible, mode: rig.mode, L1: rig.L1, angles: { ...rig.angles } };
  rig.root.visible = true;
  if (rig.mode !== 'mk4') rig.setMode('mk4', CONFIG.rig.upper);
  rig.set({ base: 0, shoulder: 10, elbow: -20, grip: 0 });
  T.aim(rig.planeToWorld(9, -2), 29, 0);
  L.mode('xray', 0); L.pose({ elbow: 25, hand: 0, handClip: 'fist' }, 0);
  L.frame({ x: 0.3, y: 0.08, z: 0, dist: 1.75 }, 0);
  T.row('decide', '1 · DECIDES', 'Nano (controller)', 'brain');
  T.row('carry', '2 · CARRIES', 'wire', 'nerve');
  T.row('move', '3 · MOVES', 'servo motor: gripper closes', 'muscles: fingers close');
  ui.goal('The signal chain, both arms', ['Press “Send a signal”']);
  const P = { base: () => rig.planeToWorld(0, -7), sh: () => rig.shoulderWorld(), el: () => rig.elbow.getWorldPosition(new THREE.Vector3()), tip: () => rig.tipWorld() };
  const send = async (talk) => {
    T.clearR(); L.clearTags(); L.pulseOff();
    await Promise.all([L.pose({ hand: 0 }, 0.3), rig.set({ grip: 0 }, 0.3)]);
    T.on('decide');
    T.rtag('Nano decides', P.base, 'pivot low'); L.tag('Brain decides', 'J_shoulder', 'pivot');
    if (audio.whirr) audio.whirr(1);
    if (talk) await ui.say('Meera', 'One: your brain decides.'); else await wait(700);
    T.on('carry');
    T.rtag('Wire carries', () => P.sh().lerp(P.el(), 0.5), 'pivot low');
    L.tag('Nerve carries', () => L.arm.world('J_elbow').add(new THREE.Vector3(0, -0.06, 0)), 'pivot low');
    const go = Promise.all([T.rdot([P.base, P.sh, P.el, P.tip], 1.5), L.pulse(1.5)]);
    if (talk) await ui.say('Meera', 'Two: a nerve carries the signal down your arm.');
    await go;
    T.on('move');
    T.rtag('Servo turns: gripper closes', P.tip, 'good');
    L.tag('Muscles pull: fingers close', 'P_grip', 'good');
    await Promise.all([L.pose({ hand: 1 }, 0.4), rig.set({ grip: 80 }, 0.4)]);
    if (talk) await ui.say('Meera', 'Three: your muscles pull, and your fingers close.'); else await wait(500);
  };
  await T.button('▶ Send a signal');
  await T.focus(() => send(true), { hold: 900 });
  T.on(null);
  await ui.say('Meera', 'Vajrabahu’s new arm works the same way: the controller decides, a wire carries the signal, and the motor turns.');
  // Again (optional), then on.
  let busy = false;
  const go = T.next('Now the robot’s parts', 'Make a fist slowly. Your brain sent that signal down a nerve like this one.');
  const again = h('button', { class: 'chip' }, '↻ Send again');
  again.onclick = async () => { if (busy) return; busy = true; audio.click(); await send(false); T.on(null); busy = false; };
  T.ctl.insertBefore(again, T.ctl.lastChild);
  await go;
  ui.goal(null);
  T.clearR();
  await T.close();
  rig.setMode(was.mode, was.L1); rig.set(was.angles); rig.root.visible = was.vis;
  g.focus(false); stage.invalidate();
}

// ------------------------------------------------------------------ S10 · a broken link, both arms
// Inside the S10 monitor (so Lohdaitya stays in view): the rig feed is the robot, the lens sits small at the
// monitor's right, the table runs along the bottom. The signal stops on both (D9 → gripper servo; the nerve at
// your elbow), then "Fix both" lets it through and both hands close.
export async function twinNerve(g, { lens, card: at } = {}) {
  const { ui, rig, audio } = g;
  const T = await twinLayout(g, lens ? { inset: lens, foot: at, robot: 'ROBOT (FEED)', you: 'YOU' } : { robot: 'ROBOT' });
  if (!T) return;
  const { L } = T;
  const grip0 = rig.angles.grip;
  if (!lens) { rig.set({ base: 0, shoulder: 10, elbow: -20, grip: 0 }); T.aim(rig.planeToWorld(8, -2), 34, 0.8); }
  L.mode('xray', 0); L.pose({ elbow: 25, hand: 0, handClip: 'fist' }, 0);
  L.frame({ x: 0.3, y: 0.08, z: 0, dist: 1.75 }, 0);
  T.row('stop', 'WHERE IT STOPS', '<span class="dim">—</span>', '<span class="dim">—</span>');
  T.row('fix', 'FIXED', '<span class="dim">—</span>', '<span class="dim">—</span>');
  const P = { base: () => rig.planeToWorld(0, -7), sh: () => rig.shoulderWorld(), el: () => rig.elbow.getWorldPosition(new THREE.Vector3()), tip: () => rig.tipWorld() };
  const run = async (broken) => {
    T.clearR(); L.clearTags(); L.pulseOff();
    await Promise.all([L.pose({ hand: 0 }, 0.3), rig.set({ grip: 0 }, 0.3)]);
    T.rtag('Nano sends ✓', P.base, 'pivot low'); L.tag('Brain sends ✓', 'J_shoulder', 'pivot');
    await Promise.all([T.rdot([P.base, P.sh, P.el, P.tip], 1.3, broken ? 0.86 : 1), L.pulse(1.3, broken ? L.nerveU('J_elbow') : 2)]);
    if (broken) {
      if (audio.soft) audio.soft();
      L.glow('elbow', 1, 0xff6a4a);
      T.rtag('D9 → servo ✗', P.tip, 'warn'); L.tag('nerve at the elbow ✗', 'J_elbow', 'warn low');
      T.set('stop', 'r', 'D9 → gripper servo <b>✗</b>'); T.set('stop', 'y', 'nerve at the elbow <b>✗</b>');
      T.on('stop');
    } else {
      L.glow('elbow', 0);
      T.rtag('gripper closes ✓', P.tip, 'good'); L.tag('fingers close ✓', 'P_grip', 'good');
      await Promise.all([L.pose({ hand: 1 }, 0.4), rig.set({ grip: 80 }, 0.4)]);
      T.set('fix', 'r', 'link fixed: gripper closes <b>✓</b>'); T.set('fix', 'y', 'link heals: fingers close <b>✓</b>');
      T.on('fix');
    }
  };
  await run(true);
  await T.button('▶ Fix both');
  await run(false);
  await T.next('Back to the fight');
  T.clearR();
  await T.close({ camera: !lens });
  rig.set({ grip: grip0 });
}
