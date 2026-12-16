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
  L.open(at ? { ...at, title } : { x: W - 480, y: 150, size: 410, title });
  return L;
}

// The comparison card, bottom-left: a title, ROBOT / YOU rows, a try-it, and a button to go on.
function compare(g, title, rows, { tryit, button = 'Got it', top, left = 40, width, bottom = 32 } = {}) {
  const rowEls = rows.map(([who, text]) => {
    const t = h('span'); t.innerHTML = text;
    return { el: h('div', { class: 'row' }, h('b', { class: who === 'YOU' ? 'you' : '' }, who), t), t };
  });
  const btn = h('button', { class: 'btn', style: 'margin-top:10px' }, button);
  const tip = tryit ? h('div', { class: 'tryit' }, h('span', { class: 'tag' }, 'TRY IT'), h('span', {}, tryit)) : null;
  const el = h('div', { class: 'twin-card', style: `left:${left}px;${width ? `width:${width}px;` : ''}${top != null ? `top:${top}px` : `bottom:${bottom}px`}` }, h('h3', {}, title), rowEls.map((r) => r.el), tip, btn);
  btn.style.display = 'none';
  g.ui.overlay.append(el);
  gsap.fromTo(el, { x: -30, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4 });
  return {
    el, btn,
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

// ------------------------------------------------------------------ S3 · degrees of freedom
export async function twinDOF(g, back) {
  const { ui, rig, audio } = g;
  const L = await openLens(g, 'SCAN · A HUMAN ARM');
  if (!L) return;
  L.frame(WHOLE, 0);
  robotLeft(g, rig.shoulderWorld().add(new THREE.Vector3(6, 2, 0)), 46);
  await ui.say('Dr Meera', 'Now count the joints on an arm you already own. Tap each one.');
  L.mode('xray', 0.9);
  const card = compare(g, 'DEGREES OF FREEDOM', [['ROBOT', 'Tap a joint on the scan.'], ['YOU', '0 DOF so far']],
    { tryit: 'Hold your upper arm still with your other hand. Your elbow can only bend and straighten: one DOF.' });
  const got = {}; let busy = false;
  const sum = () => { const parts = ['shoulder', 'elbow', 'forearm', 'wrist'].filter((k) => got[k]).map((k) => ({ shoulder: 3, elbow: 1, forearm: 1, wrist: 2 }[k])); return parts.length ? `${parts.join(' + ')} = <b>${parts.reduce((a, b) => a + b, 0)} DOF</b>` : '0 DOF so far'; };
  const arm = L.arm;
  const mid = () => arm.world('J_elbow').lerp(arm.world('J_wrist'), 0.5);
  const tours = {
    shoulder: async () => {
      L.frame({ at: 'J_shoulder', dist: 0.75, yaw: -32, pitch: 16 }); L.glow('shoulder', 1);
      const t = L.tag('Ball and socket', 'J_shoulder', 'cyan');
      card.set(0, 'Base turns + shoulder lifts: <b>2 motors</b>, one movement each.');
      robotLeft(g, rig.shoulderWorld(), 30);
      rig.set({ base: -30 }, 0.7).then(() => rig.set({ base: 0 }, 0.6));
      await L.pose({ shFlex: 45 }, 0.7); t.set('1 · lift'); await L.pose({ shFlex: 0 }, 0.5);
      rig.set({ shoulder: 60 }, 0.7).then(() => rig.set({ shoulder: 35 }, 0.6));
      await L.pose({ shAway: 45 }, 0.7); t.set('2 · swing out'); await L.pose({ shAway: 0 }, 0.5);
      await L.pose({ elbow: 90 }, 0.5); await L.pose({ shRot: 55 }, 0.6); t.set('3 · twist'); await L.pose({ shRot: -30 }, 0.6); await L.pose({ shRot: 0, elbow: 0 }, 0.6);
      t.set('Ball and socket · 3 DOF', 'ok');
    },
    elbow: async () => {
      L.frame({ at: 'J_elbow', dist: 0.85, yaw: 0, pitch: 4 }); L.glow('elbow', 1);
      card.set(0, 'Elbow: a hinge, <b>1 DOF</b>. One servo turns it both ways.');
      robotLeft(g, rig.elbow.getWorldPosition(new THREE.Vector3()), 30);
      rig.set({ elbow: -90 }, 0.7).then(() => rig.set({ elbow: -10 }, 0.8)).then(() => rig.set({ elbow: -45 }, 0.6));
      await L.mode('muscle', 0.4); L.glow('elbow', 1);
      const t = L.tag('Hinge · 1 DOF', 'J_elbow', 'ok');
      const b = L.tag('Biceps pulls: it bends', 'P_biceps_insert', 'low');
      await L.pose({ elbow: 120 }, 1.0);
      b.set('Triceps pulls: it straightens', 'low');
      await L.pose({ elbow: 0 }, 1.0);
      b.set('Muscles only pull. Two of them, one each way.', 'low');
      await wait(1400); b.remove(); t.remove();
      await L.mode('xray', 0.4);
    },
    forearm: async () => {
      const m = mid(); L.frame({ at: [m.x, m.y, m.z], dist: 0.7, yaw: 0, pitch: 38 }); L.glow('radioulnar', 1);
      card.set(0, 'The rig <b>can’t twist</b> its forearm. No motor, no movement.');
      const t = L.tag('Forearm twist · 1 DOF', mid, 'ok');
      await L.pose({ pron: 80 }, 0.9); t.set('The radius rolls over the ulna');
      await L.pose({ pron: -70 }, 1.2); await L.pose({ pron: 0 }, 0.7);
    },
    wrist: async () => {
      L.frame({ at: 'J_wrist', dist: 0.6, yaw: -22, pitch: 10 }); L.glow('wrist', 1);
      card.set(0, 'No wrist. Its gripper opens and closes, like your fingers: <b>1 DOF</b>.');
      robotLeft(g, rig.tipWorld().add(new THREE.Vector3(-3, 0, 0)), 32);
      rig.set({ grip: 80 }, 0.5).then(() => rig.set({ grip: 0 }, 0.5)).then(() => rig.set({ grip: 10 }, 0.4));
      const t = L.tag('Wrist · bend', 'J_wrist', 'ok');
      await L.pose({ wristFlex: 60 }, 0.6); await L.pose({ wristFlex: -50 }, 0.8); await L.pose({ wristFlex: 0 }, 0.5);
      t.set('Wrist · side to side');
      await L.pose({ wristDev: 25 }, 0.5); await L.pose({ wristDev: -18 }, 0.6); await L.pose({ wristDev: 0 }, 0.4);
      t.set('Wrist · 2 DOF');
    },
  };
  const chips = h('div', { class: 'lens-chips' });
  let allDone;
  const done = new Promise((r) => (allDone = r));
  const chipEl = {};
  const run = async (k) => {
    if (busy || got[k]) return; busy = true; L.clearTags();
    await tours[k](); got[k] = true; chipEl[k].classList.add('done'); card.set(1, sum());
    busy = false;
    if (Object.keys(got).length === 4) allDone();
  };
  for (const k of Object.keys(tours)) {
    chipEl[k] = h('button', { class: 'chip', onclick: () => { audio.click(); run(k); } }, k[0].toUpperCase() + k.slice(1));
    chips.append(chipEl[k]);
  }
  L.el.append(chips);
  setTimeout(() => chips.isConnected && ui.coach(chips.firstChild, { key: 'twin-chip', r: 40, text: 'Tap a joint to see how many ways it moves.' }), 900);
  g.setHints([
    { text: 'Tap each joint button under the scan: shoulder, elbow, forearm, wrist.' },
    { text: 'The shoulder is a ball in a socket: it lifts, swings out and twists.' },
    { text: 'Watch the joints you haven’t tapped yet.' },
  ], async () => { for (const k of Object.keys(tours)) { while (busy) await wait(150); await run(k); } });
  await done;
  g.clearHints();
  L.clearTags(); L.frame(WHOLE, 1); Object.keys(arm.cartMats).forEach((k) => L.glow(k, 0.6));
  card.set(0, 'Base, shoulder, elbow, gripper: <b>4 DOF</b>.');
  card.set(1, '3 + 1 + 1 + 2 = <b>7 DOF</b> from shoulder to wrist (fingers not counted).');
  if (back) g.stage.shot(back, 1.2);
  await ui.say('Dr Meera', 'Seven ways to move, shoulder to wrist. The rig has four. Every movement we want costs one more motor.');
  await card.done();
  chips.remove(); card.close(); await L.close();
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
  await ui.say('Dr Meera', 'Your own elbow sits near the middle of your arm, just like the kit’s.');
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
  await ui.say('Dr Meera', 'One difference: a servo turns both ways. Your elbow only bends one way.');
  await card.done();
  rig.set({ shoulder: 40, elbow: -30 }, 0.6);
  rig.hideRing(); card.close(); await L.close();
}

// ------------------------------------------------------------------ S7 · moment at your shoulder
export async function twinMoment(g) {
  const { ui, rig, audio } = g;
  const L = await openLens(g, 'SCAN · A HUMAN ARM');
  if (!L) return;
  const arm = L.arm;
  robotLeft(g, rig.shoulderWorld().add(new THREE.Vector3(5, 0, 0)), 34);
  L.mode('muscle', 0); L.bottle(true);
  L.frame({ x: 0.3, y: -0.12, z: 0, dist: 2.1 }, 0);
  const lever = () => { const s = arm.world('J_shoulder'), p = arm.world('P_grip'); return { s, p, d: Math.hypot(p.x - s.x, p.z - s.z) }; };
  const pins = [];
  const draw = () => {
    L.clearExtras(); pins.forEach((p) => p.remove()); pins.length = 0;
    const { s, p, d } = lever(), y = Math.min(s.y, p.y) - 0.1;
    L.line([s.x, y, 0.1], [p.x, y, 0.1]); L.line([s.x, s.y, 0.1], [s.x, y - 0.02, 0.1], 0xffc83d, true); L.line([p.x, p.y, 0.1], [p.x, y - 0.02, 0.1], 0xffc83d, true);
    L.line([p.x, p.y - 0.06, 0.12], [p.x, p.y - 0.2, 0.12], 0xf0644a);
    pins.push(L.tag(`${cm(d)} cm`, [(s.x + p.x) / 2, y, 0.1], 'ok'), L.tag(`${WATER_N} N`, [p.x, p.y - 0.2, 0.12], 'warn'));
    return cm(d);
  };
  const out = { shFlex: 0, elbow: 0, hand: 1, handClip: 'grip' }, tuck = { shFlex: -90, elbow: 90, hand: 1, handClip: 'grip' };
  const card = compare(g, 'MOMENT AT YOUR SHOULDER', [
    ['ROBOT', `1.2 N × 16 cm = <b>${moment(1.2, 16)} N·cm</b>: stalls. × 14 cm = <b>${moment(1.2, 14)}</b>: lifts.`],
    ['YOU', 'Tap a pose under the scan.'],
  ], { tryit: 'Hold a full water bottle straight out, then with your elbow tucked in. Feel your shoulder.' });
  const show = async (p, which) => {
    L.clearExtras(); pins.forEach((q) => q.remove());
    await L.pose(p, 0.9);
    const d = draw(), m = moment(WATER_N, d);
    L.strain(which === 'out' ? 1 : 0.25);
    card.set(1, `${WATER_N} N × ${d} cm = <b>${m} N·cm</b> from the bottle${which === 'out' ? ': your shoulder works hard.' : ': much easier.'}`);
    return m;
  };
  await L.pose(out, 0); await show(out, 'out');
  await ui.say('Dr Meera', 'Your shoulder is a pivot too. Same rule: force times distance.');
  const tried = new Set();
  const chips = h('div', { class: 'lens-chips' });
  const both = new Promise((resolve) => {
    [['Arm straight out', out, 'out'], ['Elbow tucked in', tuck, 'tuck']].forEach(([label, p, k]) => chips.append(h('button', { class: 'chip', onclick: async (e) => {
      audio.click(); e.currentTarget.classList.add('done'); tried.add(k); await show(p, k); if (tried.size === 2) resolve();
    } }, label)));
  });
  L.el.append(chips);
  setTimeout(() => chips.isConnected && ui.coach(chips.lastChild, { key: 'twin-pose', r: 40, text: 'Try both poses. Watch the distance and the moment.' }), 900);
  await both;
  await ui.say('Dr Meera', 'Same bottle, shorter distance, smaller moment. Your shoulder has known this all along.');
  await card.done();
  chips.remove(); card.close(); L.strain(0); await L.close();
}

// ------------------------------------------------------------------ S9 · the signal chain in you
export async function twinSignal(g) {
  const { ui, audio } = g;
  const L = await openLens(g, 'SCAN · A HUMAN ARM');
  if (!L) return;
  L.mode('xray', 0); L.pose({ elbow: 25, hand: 0, handClip: 'fist' }, 0);
  L.frame({ x: 0.3, y: 0.08, z: 0, dist: 1.75 }, 0);
  const card = compare(g, 'THE SAME CHAIN IN YOU', [
    ['ROBOT', 'Joystick → <b>Nano decides</b> → wire carries the pulse → servo turns.'],
    ['YOU', 'Your <b>brain decides</b> → a nerve carries the signal → muscles pull.'],
  ], { tryit: 'Make a fist slowly. Your brain sent that signal down a nerve like this one.' });
  const send = async () => {
    L.clearTags(); L.pulseOff(); await L.pose({ hand: 0 }, 0.3);
    const b = L.tag('From your brain and spinal cord', 'J_shoulder', 'cyan');
    audio.whirr && audio.whirr(1);
    await wait(700);
    const n = L.tag('Ulnar nerve: the wire', () => L.arm.world('J_elbow').add(new THREE.Vector3(0, -0.06, 0)), 'cyan');
    await L.pulse(1.5);
    const m = L.tag('Hand muscles pull: fingers close', 'P_grip', 'ok');
    await L.pose({ hand: 1 }, 0.4);
    await wait(500);
    return [b, n, m];
  };
  await ui.say('Dr Meera', 'You already have a signal chain. Watch.');
  await send();
  const again = h('button', { class: 'btn ghost', style: 'margin:10px 0 0 8px' }, 'Send it again');
  again.onclick = () => { audio.click(); send(); };
  card.btn.after(again);
  await card.done();
  card.close(); await L.close();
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
