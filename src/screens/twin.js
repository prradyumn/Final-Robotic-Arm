// Your arm beside the robot's: at each concept the robot joint is framed on the left and a human arm
// (src/core/human.js) opens in a scanner lens on the right, driven to the same idea, with a comparison
// card and a "try it" for the classroom. Every number comes from the model's measured markers or
// CONFIG, never typed in. If the arm can't load, the moment is skipped and the screen carries on.
import * as THREE from 'three';
import gsap from 'gsap';
import { h } from '../core/ui.js';
import { Lens, preloadArm } from '../core/human.js';
import { moment } from '../config.js';
import { wait } from './common.js';

export { preloadArm };
const WATER_N = 4.9;   // a 500 ml bottle (arm_measure.json)
const cm = (m) => Math.round(m * 100);

async function openLens(g, title, at) {
  const L = g.lens || (g.lens = new Lens(g.ui.overlay, { high: g.stage.high }));
  const arm = await Promise.race([L.load(), wait(6000).then(() => null)]);
  if (!arm) return null;
  L.reset();
  const W = g.ui.app.offsetWidth || 1280;
  const p = at ? { ...at } : { x: W - 480, y: 150, size: 410 };
  // Keep the lens title (40 px above the lens) below the mission banner: same bottom edge, a little smaller.
  const TOP = 188;
  if (!p.inset && p.y < TOP) { const s = Math.max(320, p.y + p.size - TOP + 10); p.x += (p.size - s) / 2; p.y = TOP; p.size = s; }
  L.open({ ...p, title });
  return L;
}

// The comparison card, top-left under the HUD: a title, labelled rows, an optional extra (a diagram), a
// tagged box (TRY IT for a classroom action, KEY IDEA for the point), and a button to go on.
// While a card is up the dialogue docks at the bottom-left (style.css), so the two never cover each other.
function compare(g, title, rows, { tryit, tag = 'TRY IT', extra, button = 'Got it', top = 84, left = 32, width, bottom } = {}) {
  const rowEls = rows.map(([who, text]) => {
    const t = h('span'); t.innerHTML = text;
    return { el: h('div', { class: 'row' }, h('b', { class: who === 'YOU' ? 'you' : '' }, who), t), t };
  });
  const btn = h('button', { class: 'btn', style: 'margin-top:10px' }, button);
  const tip = tryit ? h('div', { class: 'tryit' }, h('span', { class: 'tag' }, tag), h('span', {}, tryit)) : null;
  const el = h('div', { class: 'twin-card', style: `left:${left}px;${width ? `width:${width}px;` : ''}${bottom != null ? `bottom:${bottom}px` : `top:${top}px`}` }, h('h3', {}, title), rowEls.map((r) => r.el), extra || null, tip, btn);
  btn.style.display = 'none';
  g.ui.overlay.append(el);
  gsap.fromTo(el, { x: -30, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4 });
  return {
    el, btn, rows: rowEls,
    set: (i, text) => { rowEls[i].t.innerHTML = text; gsap.fromTo(rowEls[i].el, { backgroundColor: '#ffe9a8' }, { backgroundColor: 'rgba(0,0,0,0)', duration: 1.2 }); },
    tryit: (text) => { if (tip) tip.lastChild.textContent = text; },
    done: () => new Promise((r) => { btn.style.display = ''; g.ui.coach && setTimeout(() => btn.isConnected && g.ui.coach(btn, { key: 'twin-go', r: 46, text: 'When you’ve compared them, go on.' }), 2500); btn.onclick = () => { g.audio.click(); r(); }; }),
    close: () => gsap.to(el, { opacity: 0, x: -20, duration: 0.3, onComplete: () => el.remove() }),
  };
}

// The robot joint, framed on the left half of the screen (the lens owns the right).
function robotLeft(g, v, dist = 24, dur = 1) {
  const s = dist * 0.26;
  return g.stage.shot({ pos: [v.x - dist * 0.35 + s, v.y + dist * 0.22, v.z + dist], look: [v.x + s, v.y, v.z], fov: 30 }, dur, 'power2.inOut');
}
const WHOLE = { x: 0.34, y: 0.02, z: 0, dist: 1.8, yaw: 0, pitch: 0 };

// ------------------------------------------------------------------ S3 · degrees of freedom, your arm first
// Page 1 of S3: before any robot, the student looks at their own arm. One joint at a time (elbow, wrist,
// forearm, shoulder); the word DOF is only given after they have watched the elbow move one way.
// Resolves true when done, false if the arm could not load (S3 then explains DOF on the robot alone).
export async function twinDOF(g) {
  const { ui, audio } = g;
  const W = g.ui.app.offsetWidth || 1280;
  const L = await openLens(g, 'SCAN · YOUR ARM', { x: W - 540, y: 160, size: 420 });
  if (!L) return false;
  L.frame(WHOLE, 0); L.mode('xray', 0.9);
  const card = compare(g, 'YOUR ARM FIRST', [['WATCH', 'Tap the glowing joint under the scan.'], ['COUNT', '0 ways to move so far']],
    { tryit: 'Hold your upper arm still with your other hand. Bend your elbow: it only bends and straightens.', button: 'Now the robot' });
  await ui.say('Meera', 'Before we build his arm, look at your own. Tap a joint and watch how it moves.');
  const gl = ui.goal('Look at your own arm', ['Tap the lit joint under the scan', 'Watch how many ways it moves', 'Press “Now the robot”']);
  const arm = L.arm;
  const mid = () => arm.world('J_elbow').lerp(arm.world('J_wrist'), 0.5);
  const WAYS = { elbow: 1, wrist: 2, forearm: 1, shoulder: 3 };
  const ORDER = ['elbow', 'wrist', 'forearm', 'shoulder'];
  const got = [];
  const sum = () => (got.length ? `${got.map((k) => WAYS[k]).join(' + ')} = <b>${got.reduce((a, k) => a + WAYS[k], 0)} DOF</b>` : '0 ways to move so far');
  const tours = {
    elbow: async () => {
      L.frame({ at: 'J_elbow', dist: 0.85, yaw: 0, pitch: 4 }); L.glow('elbow', 1);
      card.set(0, 'Your <b>elbow</b>: watch it move.');
      const t = L.tag('Elbow', 'J_elbow', 'ok');
      await L.mode('muscle', 0.4); L.glow('elbow', 1);
      await L.pose({ elbow: 120 }, 1.0); t.set('bends');
      await L.pose({ elbow: 0 }, 1.0); t.set('straightens');
      await wait(500); t.set('1 way to move · 1 DOF', 'ok');
      card.set(0, 'Your elbow moves <b>one way</b>: bend and straighten.<br>One way to move = <b>1 degree of freedom (DOF)</b>.');
      await ui.say('Meera', 'One way a joint can move on its own is one degree of freedom. One DOF.');
      await L.mode('xray', 0.4);
    },
    wrist: async () => {
      L.frame({ at: 'J_wrist', dist: 0.6, yaw: -22, pitch: 10 }); L.glow('wrist', 1);
      card.set(0, 'Your <b>wrist</b>: count the ways it moves.');
      const t = L.tag('Wrist · way 1: up and down', 'J_wrist', 'ok');
      await L.pose({ wristFlex: 60 }, 0.6); await L.pose({ wristFlex: -50 }, 0.8); await L.pose({ wristFlex: 0 }, 0.5);
      t.set('way 2: side to side');
      await L.pose({ wristDev: 25 }, 0.5); await L.pose({ wristDev: -18 }, 0.6); await L.pose({ wristDev: 0 }, 0.4);
      t.set('Wrist · 2 ways · 2 DOF', 'ok');
      card.set(0, 'Your wrist moves <b>2 ways</b>: up and down, side to side. <b>2 DOF</b>.');
    },
    forearm: async () => {
      const m = mid(); L.frame({ at: [m.x, m.y, m.z], dist: 0.7, yaw: 0, pitch: 38 }); L.glow('radioulnar', 1);
      card.set(0, 'Your <b>forearm</b>: watch it twist.');
      const t = L.tag('Forearm · twists', mid, 'ok');
      await L.pose({ pron: 80 }, 0.9); await L.pose({ pron: -70 }, 1.2); await L.pose({ pron: 0 }, 0.7);
      t.set('Forearm · 1 way · 1 DOF', 'ok');
      card.set(0, 'Your forearm <b>twists</b>: one way to move, <b>1 DOF</b>.');
    },
    shoulder: async () => {
      L.frame({ at: 'J_shoulder', dist: 0.75, yaw: -32, pitch: 16 }); L.glow('shoulder', 1);
      card.set(0, 'Your <b>shoulder</b>: one joint. Count its ways.');
      const t = L.tag('way 1 · lift', 'J_shoulder', 'cyan');
      await L.pose({ shFlex: 45 }, 0.7); await L.pose({ shFlex: 0 }, 0.5);
      t.set('way 2 · swing out');
      await L.pose({ shAway: 45 }, 0.7); await L.pose({ shAway: 0 }, 0.5);
      t.set('way 3 · twist');
      await L.pose({ elbow: 90 }, 0.5); await L.pose({ shRot: 55 }, 0.6); await L.pose({ shRot: -30 }, 0.6); await L.pose({ shRot: 0, elbow: 0 }, 0.6);
      t.set('1 joint · 3 ways · 3 DOF', 'ok');
      card.set(0, 'Your shoulder is <b>one joint</b> that moves <b>3 ways</b>: lift, swing out, twist. So <b>3 DOF</b>.');
      await ui.say('Meera', 'Your shoulder is one joint that moves three ways. So it has three DOF.');
    },
  };
  const chips = h('div', { class: 'lens-chips' });
  const chipEl = {};
  let busy = false, allDone;
  const done = new Promise((r) => (allDone = r));
  // Only the next joint is lit, so there is one thing to do at a time.
  const light = () => { const next = ORDER.find((k) => !got.includes(k)); ORDER.forEach((k) => { chipEl[k].disabled = k !== next; chipEl[k].classList.toggle('next', k === next); }); };
  const run = async (k) => {
    if (busy || got.includes(k)) return; busy = true; L.clearTags();
    await tours[k](); got.push(k); chipEl[k].classList.add('done'); card.set(1, sum());
    busy = false; light(); if (gl) gl.tick(0);
    if (got.length === 4) { if (gl) gl.tick(1); allDone(); }
  };
  for (const k of ORDER) {
    chipEl[k] = h('button', { class: 'chip', onclick: () => { audio.click(); run(k); } }, k[0].toUpperCase() + k.slice(1));
    chips.append(chipEl[k]);
  }
  light();
  L.el.append(chips);
  setTimeout(() => chips.isConnected && ui.coach(chips.firstChild, { key: 'twin-chip', r: 40, text: 'Tap the glowing joint to watch how it moves.' }), 600);
  g.setHints([
    { text: 'Tap the lit joint button under the scan.' },
    { text: 'Count the ways each joint moves: one way is one DOF.' },
    { text: 'Watch the joints you haven’t tapped yet.' },
  ], async () => { for (const k of ORDER) { while (busy) await wait(150); await run(k); } });
  await done;
  g.clearHints();
  L.clearTags(); L.frame(WHOLE, 1); Object.keys(arm.cartMats).forEach((k) => L.glow(k, 0.6));
  card.set(0, 'Shoulder 3 + elbow 1 + forearm 1 + wrist 2.');
  card.set(1, '<b>7 DOF</b> from shoulder to wrist (fingers not counted).');
  await ui.say('Meera', 'Seven ways to move, shoulder to wrist. Now let’s see how many the robot has.');
  await card.done();
  ui.goal(null);
  chips.remove(); card.close(); await L.close();
  return true;
}

// The end of S3: the robot's count beside yours (review #6: plain words, degrees of freedom spelled out).
export async function compareDOF(g) {
  const card = compare(g, 'YOU AND THE ROBOT', [['YOU', 'Your arm can move <b>7 ways</b> (shoulder to wrist).'], ['ROBOT', 'The robot arm can move <b>4 ways</b> (base, shoulder, elbow, gripper).']],
    { tag: 'KEY IDEA', tryit: 'Each way to move is one degree of freedom (DOF), and each one needs its own motor. So 4 ways = 4 motors.' });
  await g.ui.say('Meera', 'Your arm can move seven ways. The model arm moves four. Each way to move needs its own motor.', { focus: card.el });
  await card.done();
  card.close();
}

// ------------------------------------------------------------------ S6 · your elbow first
// Before the robot gets an elbow: where yours sits, and what it lets your hand do (reach far, then near).
export async function twinElbowIntro(g) {
  const { ui } = g;
  const W = g.ui.app.offsetWidth || 1280;
  const L = await openLens(g, 'SCAN · YOUR ARM', { x: W - 540, y: 160, size: 420 });
  if (!L) return;
  const arm = L.arm;
  const up = arm.world('J_shoulder').distanceTo(arm.world('J_elbow')), fore = arm.world('J_elbow').distanceTo(arm.world('J_wrist'));
  L.frame({ x: 0.3, y: 0.06, z: 0, dist: 2.05, yaw: 0, pitch: 0 }, 0);
  L.mode('xray', 0);
  const card = compare(g, 'YOUR ELBOW', [
    ['WHERE', `Upper arm <b>${cm(up)} cm</b>, forearm <b>${cm(fore)} cm</b>: your elbow sits near the <b>middle</b>.`],
    ['WHY', 'Watch your hand reach far, then come right back in.'],
  ], { button: 'Now the robot' });
  const e = L.tag('Elbow · near the middle', () => L.arm.world('J_elbow').add(new THREE.Vector3(0, 0.1, 0)), 'ok');
  await ui.say('Meera', "Look where your own elbow sits: near the middle of your arm. That's how your hand reaches near and far.");
  const w = L.tag(`hand far · ${cm(up + fore)} cm out`, 'J_wrist', 'ok');
  await wait(700);
  await L.pose({ elbow: 140 }, 2.2, 'sine.inOut');
  w.set('hand near · right back in', 'ok');
  card.set(1, 'Bend at the middle and your hand comes <b>near</b>; straighten and it goes <b>far</b>. Mk1 had no elbow, so it could only reach one distance.');
  await wait(900);
  await L.pose({ elbow: 0 }, 1.4);
  await card.done();
  e.remove(); w.remove();
  card.close(); await L.close();
}

// ------------------------------------------------------------------ S6 · where the elbow sits
export async function twinReach(g) {
  const { ui, rig } = g;
  const L = await openLens(g, 'SCAN · A HUMAN ARM');
  if (!L) return;
  const arm = L.arm;
  rig.setMode('mk2', 8); rig.set({ shoulder: 40, elbow: -30 }); rig.ring(4, 20);
  g.measure({ cx: 15, cy: 2, span: 74 }, 1.2);
  const up = arm.world('J_shoulder').distanceTo(arm.world('J_elbow')), fore = arm.world('J_elbow').distanceTo(arm.world('J_wrist'));
  // Where the wrist really stops: the elbow's own limit (145°), measured on the model.
  L.pose({ elbow: 145 }, 0); const stopAt = arm.world('J_shoulder').distanceTo(arm.world('J_wrist')); L.pose({ elbow: 0 }, 0);
  L.frame({ x: 0.1, y: 0.04, z: 0, dist: 2.9, yaw: 0, pitch: 0 }, 0);
  L.mode('xray', 0);
  const S = arm.world('J_shoulder');
  const band = L.ring(stopAt, up + fore); band.position.x = S.x; band.position.y = S.y;
  const paper = L.circle(Math.abs(up - fore)); paper.position.set(S.x, S.y, 0.02);
  const card = compare(g, 'WHERE THE ELBOW SITS', [
    ['ROBOT', `8 cm + 12 cm. Hole: 12 − 8 = <b>4 cm</b>.`],
    ['YOU', `${cm(up)} cm + ${cm(fore)} cm. Hole on paper: ${cm(up)} − ${cm(fore)} = <b>${cm(Math.abs(up - fore))} cm</b>.`],
  ], { tryit: 'Touch your shoulder with your fingertips. Your hand comes right back in.' });
  await ui.say('Meera', 'Your own elbow sits near the middle of your arm, just like the kit’s.');
  const w = L.tag(`wrist · ${cm(up + fore)} cm out`, 'J_wrist', 'ok');
  rig.set({ elbow: -150 }, 2.6);
  await L.pose({ elbow: 145 }, 2.6, 'sine.inOut');
  w.set(`wrist · ${cm(stopAt)} cm out`, 'warn');
  card.set(1, `${cm(up)} + ${cm(fore)} cm. On paper the hole is <b>${cm(Math.abs(up - fore))} cm</b>, but your elbow stops at <b>145°</b>, so your wrist stops <b>${cm(stopAt)} cm</b> out. Your hand reaches the rest.`);
  await wait(900);
  // One way only: the servo turns both ways, your elbow locks straight.
  rig.set({ elbow: 50 }, 1.2);
  await L.pose({ elbow: 0 }, 1.2);
  L.glow('elbow', 1, 0xff6a4a);
  w.set('elbow locks straight at 0°', 'warn');
  card.set(0, `8 cm + 12 cm. Hole: <b>4 cm</b>. Its servo bends <b>both ways</b>.`);
  await ui.say('Meera', 'One difference: a servo turns both ways. Your elbow only bends one way.');
  await card.done();
  rig.set({ shoulder: 40, elbow: -30 }, 0.6);
  rig.hideRing(); card.close(); await L.close();
}

// ------------------------------------------------------------------ S7 · moment at your shoulder
// One focus, the scan (review #12, #13): the robot arm steps out and the street dims. The idea is built
// before any number: what a moment is (a door near its hinge vs at the handle), the pivot, force and
// distance on your own arm, then force × distance for two poses side by side, then the link to the motor.
function doorPic() {
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const svg = sv('svg', { width: '100%', height: 118, viewBox: '0 0 340 118', role: 'img', 'aria-label': 'A door seen from above: pushed near the hinge it barely turns, pushed at the handle it swings' });
  const panel = (x0, label) => {
    const gr = sv('g', {}); svg.append(gr);
    gr.append(sv('line', { x1: x0, y1: 30, x2: x0 + 150, y2: 30, stroke: '#c9c2b0', 'stroke-width': 3, 'stroke-dasharray': '6 5' }));
    const door = sv('g', {}); gr.append(door);
    door.append(sv('rect', { x: x0, y: 24, width: 140, height: 12, rx: 3, fill: '#b9773e', stroke: '#23284A', 'stroke-width': 2.5 }));
    gr.append(sv('circle', { cx: x0, cy: 30, r: 7, fill: '#FFC83D', stroke: '#23284A', 'stroke-width': 2.5 }));
    const push = sv('g', { opacity: 0 }); door.append(push);
    const t = sv('text', { x: x0 + 70, y: 108, 'text-anchor': 'middle', 'font-family': 'Nunito', 'font-weight': 800, 'font-size': 14, fill: '#23284A' }); t.textContent = label; gr.append(t);
    return { door, push, x0, t };
  };
  const A = panel(14, 'near the hinge'), B = panel(184, 'at the handle');
  const arrow = (P, at) => { P.push.innerHTML = ''; P.push.append(sv('path', { d: `M${P.x0 + at} 84 V44`, stroke: '#F0644A', 'stroke-width': 5, 'stroke-linecap': 'round' }), sv('path', { d: `M${P.x0 + at - 8} 54 L${P.x0 + at} 42 L${P.x0 + at + 8} 54`, fill: 'none', stroke: '#F0644A', 'stroke-width': 5, 'stroke-linejoin': 'round' })); };
  arrow(A, 22); arrow(B, 132);
  const play = async () => {
    for (const [P, deg, lbl] of [[A, -6, 'near the hinge: barely turns'], [B, -55, 'at the handle: it swings']]) {
      P.door.setAttribute('transform', ''); P.t.textContent = lbl;
      gsap.set(P.push, { opacity: 1 });
      await gsap.to(P.door, { rotation: deg, svgOrigin: `${P.x0} 30`, duration: 1.1, ease: 'power2.out' });
      gsap.to(P.push, { opacity: 0.25, duration: 0.3 });
    }
  };
  return { el: svg, play };
}

export async function twinMoment(g) {
  const { ui, rig, audio } = g;
  const W = g.ui.app.offsetWidth || 1280;
  const L = await openLens(g, 'SCAN · YOUR ARM', { x: W - 540, y: 160, size: 420 });
  if (!L) return;
  const arm = L.arm;
  const robotWas = rig.root.visible;
  rig.root.visible = false; g.focus(true); g.stage.invalidate();   // one focus: the scan
  L.mode('muscle', 0); L.bottle(true);
  L.frame({ x: 0.3, y: -0.12, z: 0, dist: 2.1 }, 0);
  const lever = () => { const s = arm.world('J_shoulder'), p = arm.world('P_grip'); return { s, p, d: Math.hypot(p.x - s.x, p.z - s.z) }; };
  const pins = [];
  const draw = () => {
    L.clearExtras(); pins.forEach((p) => p.remove()); pins.length = 0;
    const { s, p, d } = lever(), y = Math.min(s.y, p.y) - 0.1;
    L.line([s.x, y, 0.1], [p.x, y, 0.1]); L.line([s.x, s.y, 0.1], [s.x, y - 0.02, 0.1], 0xffc83d, true); L.line([p.x, p.y, 0.1], [p.x, y - 0.02, 0.1], 0xffc83d, true);
    L.line([p.x, p.y - 0.06, 0.12], [p.x, p.y - 0.2, 0.12], 0xf0644a);
    pins.push(L.tag(`distance ${cm(d)} cm`, [(s.x + p.x) / 2, y, 0.1], 'ok'), L.tag(`force ${WATER_N} N ↓`, [p.x, p.y - 0.2, 0.12], 'warn'), L.tag('pivot: shoulder', 'J_shoulder', 'cyan'));
    return cm(d);
  };
  const out = { shFlex: 0, elbow: 0, hand: 1, handClip: 'grip' }, tuck = { shFlex: -90, elbow: 90, hand: 1, handClip: 'grip' };
  const door = doorPic();
  // Two bars, one per pose: a shorter distance makes a smaller moment.
  const bar = (label) => { const fill = h('i', { style: 'display:block;height:14px;width:0;border-radius:7px;background:#F0644A;transition:width .6s' }), v = h('b', { class: 'mono' }, '—'); return { fill, v, el: h('div', { style: 'display:grid;grid-template-columns:110px 1fr 92px;gap:8px;align-items:center;font-size:15px' }, h('span', {}, label), h('div', { style: 'background:#eee3cc;border-radius:7px' }, fill), v) }; };
  const bars = { out: bar('Arm out'), tuck: bar('Elbow tucked') };
  const barBox = h('div', { style: 'display:none;gap:6px;margin-top:8px' }, bars.out.el, bars.tuck.el);
  const extra = h('div', {}, door.el, barBox);
  const card = compare(g, 'WHAT IS A MOMENT?', [
    ['IDEA', 'A <b>moment</b> is how strongly a force turns something around a <b>pivot</b>.'],
    ['YOU', 'Watch the door first.'],
  ], { extra, tryit: 'Hold a full water bottle straight out, then with your elbow tucked in. Feel your shoulder.', button: 'Now the beam' });
  card.el.style.width = '400px';
  const focus = [card.el, L.el];
  const playing = door.play();
  await ui.say('Meera', 'A moment is how strongly a force turns something around a pivot.', { focus: card.el });
  await playing;
  await ui.say('Meera', 'Push a door near its hinge and it barely turns. Push at the handle and it swings.', { focus: card.el });
  // The three parts on your own arm.
  door.el.style.display = 'none';
  await L.pose(out, 0); L.glow('shoulder', 1); const d0 = draw(); L.strain(1);
  card.set(1, `Pivot: your <b>shoulder</b>. Force: a 500 g bottle pulls down <b>${WATER_N} N</b>. Distance: <b>${d0} cm</b>.`);
  await ui.say('Meera', 'Your shoulder is the pivot. A 500 gram bottle pulls down with about 4.9 newtons.', { focus });
  const show = async (p, which) => {
    L.clearExtras(); pins.forEach((q) => q.remove());
    await L.pose(p, 0.9);
    const d = draw(), m = moment(WATER_N, d);
    L.strain(which === 'out' ? 1 : 0.25);
    card.set(1, `${WATER_N} N × ${d} cm = <b>${m} N·cm</b>${which === 'out' ? ': your shoulder works hard.' : ': much easier.'}`);
    bars[which].v.textContent = `${m} N·cm`; bars[which].fill.style.width = `${Math.min(100, (m / 320) * 100)}%`;
    barBox.style.display = 'grid';
    return m;
  };
  await show(out, 'out');
  await ui.say('Meera', 'Force times distance gives the moment, in newton-centimetres.', { focus });
  // The pose buttons arrive with the instruction to use them.
  const tried = new Set(['out']);
  const chips = h('div', { class: 'lens-chips' });
  const both = new Promise((resolve) => {
    [['Arm straight out', out, 'out'], ['Elbow tucked in', tuck, 'tuck']].forEach(([label, p, k]) => chips.append(h('button', { class: `chip${k === 'out' ? ' done' : ''}`, onclick: async (e) => {
      audio.click(); e.currentTarget.classList.add('done'); tried.add(k); await show(p, k); if (tried.size === 2) resolve();
    } }, label)));
  });
  L.el.append(chips);
  card.rows[0].t.innerHTML = 'Now tap <b>Elbow tucked in</b> under the scan. Watch the distance and the moment.';
  ui.coach(chips.lastChild, { key: 'twin-pose', r: 40, text: 'Tuck your elbow in. Watch the distance and the moment.' });
  await both;
  card.rows[0].t.innerHTML = 'Same force, <b>shorter distance</b>, <b>smaller moment</b>.';
  await ui.say('Meera', 'Same bottle, shorter distance, smaller moment. Your shoulder has known this all along.', { focus: card.el });
  await ui.say('Meera', 'The arm’s motor has to beat this moment to lift something.', { focus: card.el });
  await card.done();
  chips.remove(); card.close(); L.strain(0); L.glow('shoulder', 0); pins.forEach((q) => q.remove());
  await L.close();
  rig.root.visible = robotWas; g.focus(false); g.stage.invalidate();
}

// ------------------------------------------------------------------ S9 · the signal chain in you
// Three numbered steps light up in order as the signal travels (review #19), each said aloud; then the
// robot's match side by side: brain → controller, nerve → wire, muscle → motor.
export async function twinSignal(g) {
  const { ui, audio } = g;
  const W = g.ui.app.offsetWidth || 1280;
  const L = await openLens(g, 'SCAN · YOUR ARM', { x: W - 500, y: 170, size: 380 });
  if (!L) return;
  g.focus(true);
  L.mode('xray', 0); L.pose({ elbow: 25, hand: 0, handClip: 'fist' }, 0);
  L.frame({ x: 0.3, y: 0.08, z: 0, dist: 1.75 }, 0);
  const STEPS = ['Your <b>brain decides</b>', 'A <b>nerve carries</b> the signal', 'Your <b>muscles pull</b>: fingers close'];
  const stepEls = STEPS.map((t, i) => { const sp = h('span'); sp.innerHTML = t; return h('div', { class: 'chain-step' }, h('i', {}, String(i + 1)), sp); });
  const match = h('div', { class: 'chain-match', style: 'display:none' },
    ...[['Brain', 'Controller (Nano)'], ['Nerve', 'Wire'], ['Muscle', 'Motor (servo)']].map(([a, b]) => h('div', {}, h('span', {}, a), h('b', {}, '→'), h('span', {}, b))));
  const card = compare(g, 'YOUR SIGNAL CHAIN', [], { extra: h('div', {}, ...stepEls, match), tryit: 'Make a fist slowly. Your brain sent that signal down a nerve like this one.', button: 'Now the robot', width: 380 });
  const lit = (i) => stepEls.forEach((e, j) => { e.classList.toggle('on', j === i); e.classList.toggle('past', j < i); });
  const send = async (talk) => {
    L.clearTags(); L.pulseOff(); await L.pose({ hand: 0 }, 0.3);
    lit(0); const b = L.tag('Brain and spinal cord', 'J_shoulder', 'cyan'); audio.whirr && audio.whirr(1);
    if (talk) await ui.say('Meera', 'One: your brain decides.', { focus: [stepEls[0], L.el] }); else await wait(700);
    lit(1); const n = L.tag('Nerve: the wire', () => L.arm.world('J_elbow').add(new THREE.Vector3(0, -0.06, 0)), 'cyan');
    const pulse = L.pulse(1.5);
    if (talk) await ui.say('Meera', 'Two: a nerve carries the signal down your arm.', { focus: [stepEls[1], L.el] });
    await pulse;
    lit(2); L.tag('Muscles pull: fingers close', 'P_grip', 'ok');
    await L.pose({ hand: 1 }, 0.4);
    if (talk) await ui.say('Meera', 'Three: your muscles pull, and your fingers close.', { focus: [stepEls[2], L.el] }); else await wait(500);
    lit(3);
  };
  await send(true);
  match.style.display = '';
  gsap.fromTo(match.children, { x: -12, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.25, duration: 0.35 });
  await ui.say('Meera', 'Vajrabahu’s new arm works the same way: the controller decides, a wire carries the signal, and the motor turns.', { focus: match });
  const again = h('button', { class: 'btn ghost', style: 'margin:10px 0 0 8px' }, 'Send it again');
  again.onclick = () => { audio.click(); send(false); };
  card.btn.after(again);
  await card.done();
  card.close(); await L.close(); g.focus(false);
}

// ------------------------------------------------------------------ S10 · a broken link, in you
// In S10 the lens opens small inside the rig monitor and the card runs along the bottom ({ lens, card }),
// so Lohdaitya stays in view.
export async function twinNerve(g, { lens, card: at } = {}) {
  const { ui, audio } = g;
  const L = await openLens(g, 'SCAN · LIKE A FUNNY BONE', lens);
  if (!L) return;
  L.mode('xray', 0); L.pose({ elbow: 25, hand: 0, handClip: 'fist' }, 0);
  L.frame({ x: 0.3, y: 0.08, z: 0, dist: 1.75 }, 0);
  const card = compare(g, 'A BROKEN LINK', [
    ['ROBOT', 'Joystick ✓ → Nano ✓ → <b>D9 to servo ✗</b> → no grip.'],
    ['YOU', 'Knock your funny bone: brain ✓ → <b>nerve at the elbow ✗</b> → the hand can’t answer.'],
  ], { button: 'Back to the fight', ...(at || { top: 380 }) });
  const atElbow = L.nerveU('J_elbow');
  const t = L.tag('Brain sends ✓', 'J_shoulder', 'cyan');
  await L.pulse(1.3, atElbow);
  audio.soft && audio.soft();
  L.glow('elbow', 1, 0xff6a4a);
  const x = L.tag('Signal stops here ✗', 'J_elbow', 'warn');
  await wait(1600);
  card.set(1, 'Fix the link and the same signal gets through. <b>Find where it stops.</b>');
  L.glow('elbow', 0); x.set('Link fixed ✓', 'ok'); t.remove();
  await L.pulse(1.1);
  await L.pose({ hand: 1 }, 0.4);
  L.tag('Fingers close', 'P_grip', 'ok');
  await card.done();
  card.close(); await L.close();
}
