// S10–S13: four faults in the fight, triumph + judgment, reflection, kit handoff.
import * as THREE from 'three';
import gsap from 'gsap';
import { CONFIG, moment, reach, SHEET_ASPECT } from '../config.js';
import { h } from '../core/ui.js';
import { saveFile } from '../core/save.js';
import { wait, ik, signal, block } from './common.js';
import { twinNerve } from './twin.js';
import { makeLoh } from '../core/loh3d.js';
import { lohCharge } from '../core/lohpower.js';
import { bookend } from '../core/beats.js';

// ---------------------------------------------------------------- S10 Faults in the fight
// One place for each kind of information (1280×720 design space):
//   left   the rig feed, a dark monitor: what the rig does, a status LCD (symptom → running → result)
//          and one instrument per fault along its bottom;
//   bottom the decision strip: the question, three short-titled cards (brief text verbatim under each title);
//   right  Lohdaitya, with Vajrabahu's climb route on his body (four checkpoints, his portrait on it).
// No toasts and no log peeks during the fight: results show on the monitor and on the card you tried.
const MON = { x: 24, y: 160, w: 620, h: 350, bar: 70 };
const SHORT = [
  ['Flip the map', 'Stronger servo', 'Move the wire'],
  ['Reach further', 'Grip closer', 'Push harder'],
  ['The joystick', 'The Nano’s map', 'The D9 → servo link'],
  ['Stronger servo', 'Longer forearm', 'Step back'],
];

export async function s10(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  const plate = document.querySelector('#plate');
  const fig = h('div', { style: `position:absolute;inset:0;background:url(${A.gate_fig || ''}) center/cover no-repeat;transform:translateY(40px)` });
  // Lohdaitya's eye (painted fallback only): flares when a wrong fix lets him fight back.
  const eye = h('div', { style: 'position:absolute;left:73.1%;top:12.2%;width:90px;height:90px;margin:-45px 0 0 -45px;border-radius:50%;background:radial-gradient(circle, rgba(255,90,60,.95) 0%, rgba(255,60,40,.45) 35%, rgba(255,40,20,0) 70%);mix-blend-mode:screen;opacity:.35;pointer-events:none' });
  fig.append(eye);
  gsap.set(fig, { scale: 0.8, transformOrigin: '100% 100%', y: 40 });
  gsap.to(eye, { opacity: 0.6, duration: 1.4, yoyo: true, repeat: -1, ease: 'sine.inOut', data: 'dom' });
  const fightBack = async () => {
    if (fight) { g.stomp(); await fight.roar(); return; }
    gsap.fromTo(eye, { scale: 1, opacity: 1 }, { scale: 2.6, opacity: 0.4, duration: 0.7, ease: 'power2.out' });
    g.stomp();
    await gsap.to(fig, { rotation: -1.4, duration: 0.08, yoyo: true, repeat: 5 });
    gsap.to(fig, { y: '+=18', duration: 0.35, ease: 'power2.in' });
  };
  const mon = monitor();
  // Lohdaitya at the gate: the rigged 3D robot (the painted figure only if it doesn't load in time).
  const L3 = await Promise.race([makeLoh({ env: stage.envRoom }), wait(4000).then(() => null)]);
  const fight = L3 && lohFight(g, L3);
  await ui.transition(() => {
    g.clearSet();
    g.setPlate(A.gate_clean || A.s10_gate || A.lab, { blur: 0, dim: 0.1 });
    if (fight) fight.show(); else if (A.gate_fig) plate.append(fig);
    // in #app (not the plate: the plate is scaled for parallax), behind the 3D canvas
    document.querySelector('#app').insertBefore(mon.el, document.querySelector('#gl'));
    g.bench.visible = false;
    rig.root.visible = true;
    rig.setMode('mk4', 8);
    rig.set({ base: 0, shoulder: 45, elbow: -50, grip: 0 });
    ui.setMk('Mk4', '4 degrees of freedom · controlled');
    // frame the rig inside the monitor (left part of the screen)
    stage.cut({ pos: [27, 3, 190], look: [27, 3, 0], fov: 12 });
  });
  if (!g.dry) audio.rain(true);   // after Mk4 the storm has broken: thunder, no rain
  mon.status('STANDBY', 'Arm online. Watching for faults.', 'ok');
  await ui.say('Meera', "He's wearing your arm now. This screen is the rig feed: we watch his arm live from the workshop.");
  await ui.say('Vajrabahu', "I'm going up. Keep the arm honest, Engineer.");
  const climb = (i) => (fight ? fight.climb(i) : gsap.to(fig, { y: 40 - i * 22, duration: 1.4, ease: 'power2.inOut' }));

  // The reach ring belongs to the feed: clip it to the monitor's picture (it used to spill over the plate).
  const clipToMonitor = (mat) => {
    // measured from the DOM, so it holds at any window size or page scale
    const c = stage.renderer.domElement.getBoundingClientRect(), r = mon.el.getBoundingClientRect(), cam = stage.camera;
    const k = c.width / (stage.renderer.domElement.clientWidth || 1280);
    const z = rig.shoulderWorld().z - 2.2;
    const toWorld = (px, py) => {
      const v = new THREE.Vector3(((px - c.left) / c.width) * 2 - 1, -(((py - c.top) / c.height) * 2 - 1), 0.5).unproject(cam).sub(cam.position);
      return cam.position.clone().addScaledVector(v, (z - cam.position.z) / v.z);
    };
    const a = toWorld(r.left + 4 * k, r.top + 4 * k), b = toWorld(r.right - 4 * k, r.bottom - MON.bar * k);
    mat.clippingPlanes = [
      new THREE.Plane(new THREE.Vector3(1, 0, 0), -a.x), new THREE.Plane(new THREE.Vector3(-1, 0, 0), b.x),
      new THREE.Plane(new THREE.Vector3(0, -1, 0), a.y), new THREE.Plane(new THREE.Vector3(0, 1, 0), -b.y),
    ];
    stage.renderer.localClippingEnabled = true;
  };

  // ---- the experiment kit: every pick runs on the rig as 1 CHANGE → 2 TEST → 3 RESULT, with labels on the rig ----
  const B = (n, kind) => mon.beat(n, kind);
  const tags = [];
  const tag = (text, get, cls = '') => { const p = ui.pin(text, get, cls); tags.push(p); gsap.fromTo(p.el, { opacity: 0 }, { opacity: 1, duration: 0.3 }); return p; };
  const clearTags = () => tags.splice(0).forEach((p) => p.remove());
  const up = (get, dx = 0, dy = 0) => () => get().add(new THREE.Vector3(dx, dy, 0));
  const SH = () => rig.shoulderWorld();
  const TIP = () => rig.tipWorld();
  const mid = (f, t, dy = 0) => () => f().lerp(t(), 0.5).add(new THREE.Vector3(0, dy, 0));
  const CORE = () => core.position.clone().add(new THREE.Vector3(0, 1.6, 0));
  // a free spot in the feed for the label of what changed (clear of the arm in every pose of that fault)
  const SLOT = (x, y) => () => rig.planeToWorld(x, y);
  // a stronger servo: that joint's housing swells and turns gold
  const beefUp = async (joint) => { rig.glow(joint, true, 0xffb000); const pt = rig.part(joint); if (pt) await gsap.to(pt.scale, { x: 1.3, y: 1.3, z: 1.3, duration: 0.6, ease: 'back.out(2)', onUpdate: () => stage.invalidate() }); else await wait(600); };
  const beefDown = (joint) => { rig.glow(joint, false); const pt = rig.part(joint); if (pt) pt.scale.setScalar(1); stage.invalidate(); };
  // the forearm growing to a new length, live
  const stretch = (to, dur = 0.9) => { const o = { L: rig.L2 }; return gsap.to(o, { L: to, duration: dur, ease: 'power2.inOut', onUpdate: () => rig.setLengths(rig.L1, o.L) }); };
  // a joint straining against its load: a fast shiver, then back where it was
  const strain = (joint, deg = 1.6) => new Promise((r) => { const a0 = rig.angles[joint]; gsap.fromTo(rig.angles, { [joint]: a0 - deg }, { [joint]: a0 + deg, duration: 0.07, repeat: 13, yoyo: true, onUpdate: () => rig.apply(), onComplete: () => { rig.angles[joint] = a0; rig.apply(); r(); } }); });
  // fault 2's hatch cover, hanging in the gripper (follows the tip while shown)
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.8, 0.4), new THREE.MeshStandardMaterial({ color: 0x8a94a8, metalness: 0.7, roughness: 0.45 }));
  hatch.visible = false; g.set.add(hatch);
  const follow = () => { if (hatch.visible) hatch.position.copy(rig.tipWorld()).add(new THREE.Vector3(0.3, -2.1, 0.6)); };
  gsap.ticker.add(follow);
  const HATCH = () => hatch.position.clone().add(new THREE.Vector3(3.6, 0.2, 0));
  const fold = (L2) => { const s = ik(8, L2, 7 * Math.cos(0.7), 7 * Math.sin(0.7)); return { shoulder: s.shoulder, elbow: s.elbow }; };

  const Q = [
    {
      inst: instDir,
      setup: async (w) => { rig.set({ shoulder: 40, elbow: -40 }); w.map('up = −2°'); w.stick('▲ up'); },
      play: async (w) => { rig.glow('elbow', true); w.set('—', ''); for (let i = 0; i < 2; i++) { w.stick('▲ up', 'ok'); const p = rig.set({ elbow: 15 }, 0.8); await wait(250); w.set('▼ down', 'bad'); await p; await rig.set({ elbow: -40 }, 0.5); } },
      seen: '⚠ Pushing the elbow’s joystick up bends the elbow down',
      q: 'Pushing the elbow’s joystick up bends the elbow down, away from the core. What should you change?',
      opts: ['Reverse the elbow’s direction in the Nano’s map (up = +2°)', 'Fit a stronger elbow servo', 'Move the joystick wire to the 5 V pin'],
      key: 0,
      run: [
        // flip the map: the Nano now reads "up" as +2° a step
        async (w) => { B(1); rig.glow('elbow', false); w.set('—', ''); const t = tag('Nano map: up = −2°', SLOT(15, -1), 'warn'); await wait(500); w.map('up = +2°', 'ok'); t.set('Nano map: up = +2°', 'ok'); await wait(900);
          B(2); w.stick('▲ up', 'ok'); const p = rig.set({ elbow: -95 }, 1.0); await wait(300); w.set('▲ up', 'ok'); await p; t.set('Up means up ✓', 'ok'); },
        // a stronger servo: same decision, just more force
        async (w) => { B(1); w.set('—', ''); const t = tag('Elbow servo · torque × 1.5', SLOT(15, -1), 'warn'); await beefUp('elbow'); await wait(500);
          B(2); w.stick('▲ up', 'ok'); const p = rig.set({ elbow: 40 }, 0.45); await wait(150); w.set('▼ harder', 'bad'); audio.buzz(); await p; t.set('Still down, only harder ✗', 'bad'); await wait(700); await rig.set({ elbow: -40 }, 0.6); },
        // the joystick's wire on 5 V: it only powers the stick, the map still says down
        async (w) => { B(1); w.set('—', ''); w.stick('5 V', 'same'); const t = tag('Joystick wire → 5 V pin', SLOT(15, -1), 'warn'); await wait(1100);
          B(2); w.stick('▲ up', 'ok'); const p = rig.set({ elbow: 15 }, 0.8); await wait(250); w.set('▼ down', 'bad'); await p; t.set('Same wrong way ✗', 'bad'); await wait(500); await rig.set({ elbow: -40 }, 0.5); }],
      why: ['', 'A stronger servo just turns the wrong way harder.', 'Same wrong way: that wire only powers the joystick. The Nano’s map decides the direction.'],
      fixed: 'Up = +2°: the elbow now bends up, toward the core.',
      hints: ['Look at the elbow.', 'Is the wire wrong, or the decision?', 'Remember S9: the Nano decides what each push means.'],
      win: 'Elbow’s back. Going higher.',
    },
    {
      inst: instMoment,
      setup: async () => { rig.glow('shoulder', false); hatch.visible = true; const s = ik(8, 12, 16, 1); await rig.set({ shoulder: s.shoulder, elbow: s.elbow, grip: 45 }, 0.8); follow();
        tag('1.5 N ↓', HATCH); tag('16 cm from the shoulder', mid(SH, TIP, 2.4)); },
      play: async (w) => { w.set(16); audio.buzz(); rig.glow('shoulder', true); const s = ik(8, 12, 16, 1); await rig.set({ shoulder: s.shoulder - 6 }, 0.4); },
      seen: `⚠ 1.5 N hatch at 16 cm · ${moment(1.5, 16)} N·cm · stalls`,
      q: 'The arm grips a 1.5 N hatch cover 16 cm from the shoulder. The shoulder stalls. Why, and what fixes it?',
      opts: ['Extend the arm so it reaches the hatch more easily', 'The moment is 24 N·cm, over the 18 N·cm limit; grip it 10 cm from the shoulder', 'Push the joystick harder'],
      key: 1,
      run: [
        // reach further: the same 1.5 N, now 20 cm out
        async (w) => { B(1); const s = ik(8, 12, 19.95, 0.8); tags[1].set('20 cm from the shoulder', 'warn'); await rig.set({ shoulder: s.shoulder - 6, elbow: s.elbow }, 1.0);
          B(2); audio.buzz(); w.set(20); await strain('shoulder'); await rig.set({ shoulder: s.shoulder - 14 }, 0.4); tags[1].set(`1.5 × 20 = ${moment(1.5, 20)} N·cm ✗`, 'bad'); await wait(700); },
        // grip closer: the same 1.5 N, 10 cm out
        async (w) => { B(1); rig.glow('shoulder', false); const s = ik(8, 12, 10, 1); tags[1].set('10 cm from the shoulder', 'warn'); await rig.set({ shoulder: s.shoulder, elbow: s.elbow }, 0.9); w.set(10);
          B(2); await rig.set({ shoulder: s.shoulder + 15 }, 0.8); tags[1].set(`1.5 × 10 = ${moment(1.5, 10)} N·cm ✓`, 'ok'); },
        // push harder: the stick says "more", the load stays where it is
        async (w) => { B(1); const t = tag('Joystick pushed to full ▲▲', up(SH, -2, 4), 'warn'); await wait(1000);
          B(2); audio.buzz(); w.set(16); await strain('shoulder', 2.2); t.set(`Still ${moment(1.5, 16)} N·cm ✗`, 'bad'); await wait(600); }],
      why: [`Extending makes the moment bigger: 1.5 N × 20 cm = ${moment(1.5, 20)} N·cm.`, '', 'The joystick only sends a number. Same stall.'],
      fixed: `1.5 N × 10 cm = ${moment(1.5, 10)} N·cm. Under the 18 N·cm limit.`,
      hints: ['Look at the moment meter numbers.', 'What’s force × distance here?', 'Remember S7: closer to the pivot, smaller moment.'],
      win: 'Hatch is off. Climbing.',
    },
    {
      inst: instChain,
      setup: async (w) => { hatch.visible = false; rig.glow('shoulder', false); w.reset(); await rig.set({ shoulder: 35, elbow: -50, grip: 0 }, 0.8); },
      play: async (w) => { rig.glow('gripper', true); await w.run(false); await wait(500); },
      seen: '⚠ Gripper won’t move, though R-X and D9 both change',
      q: 'The gripper won’t move. The trace shows the R-X signal changing and the Nano’s command on D9 changing. Where is the fault?',
      opts: ['The joystick', 'The Nano’s map', 'The connection from D9 to the gripper servo (signal or power wire)'],
      key: 2,
      run: [
        // probe each suspect: a working part shows a changing reading
        async (w) => { B(1); await w.probe(0, 'probe…', 'same'); await wait(400); B(2); await w.probe(0, 'R-X moving ✓', 'ok'); await wait(1100); },
        async (w) => { B(1); await w.probe(1, 'probe…', 'same'); await wait(400); B(2); await w.probe(1, 'D9 sending ✓', 'ok'); await wait(1100); },
        // the wire at the servo end: no signal arrives. Reseat it, then test the grip
        async (w) => { B(1); await w.probe(2, 'no signal ✗', 'bad'); const t = tag('D9 wire loose at the servo', up(TIP, 0, 2.6), 'bad'); await wait(900); await w.probe(2, 'signal ✓', 'ok'); t.set('D9 wire reseated', 'ok'); audio.click(); await wait(500);
          B(2); rig.glow('gripper', false); const p = w.run(true); await wait(700); await rig.set({ grip: 45 }, 0.6); await rig.set({ grip: 5 }, 0.5); await p; t.set('Grips ✓', 'ok'); }],
      why: ['The joystick was already sending: its number changes.', 'The Nano was already sending its command: it decides correctly.', ''],
      fixed: 'D9 → servo reconnected. The signal reaches the gripper.',
      hints: ['Look at the signal trace.', 'Where does the signal stop?', 'Remember S9: joystick → Nano → servo. Find the broken link.'],
      win: 'Grip’s alive. Nearly there.',
    },
    {
      inst: instReach,
      setup: async () => { rig.setMode('mk4', 8); rig.root.position.x = rootX + 3; const r = reach(8, 12); rig.ring(r.inner, r.outer); if (rig._ring) clipToMonitor(rig._ring.material); },
      // the core is inside the 4 cm hole: folded as far as it goes, the hand still hangs well above it
      play: async (w) => { core.visible = true; core.position.copy(rig.planeToWorld(3, 0)); stage.invalidate(); w.set(4, 20, 3); await rig.set({ ...fold(12), grip: 0 }, 1); tag('Core · 3 cm', CORE, 'bad'); tag('Hole · 4 cm', () => rig.planeToWorld(-4.6, -1.5)); await wait(800); },
      seen: '⚠ Core 3 cm from the shoulder · the hand can’t touch it',
      q: 'Vajrabahu stands right against the core. It is 3 cm from the shoulder, and the hand can’t touch it. What helps?',
      opts: ['A stronger shoulder servo', 'A longer forearm', 'Step back, so the core sits inside the reach ring'],
      key: 2,
      run: [
        // more torque, same lengths: the fold ends in the same place
        async (w) => { B(1); const t = tag('Shoulder servo · torque × 1.5', SLOT(13, 4.5), 'warn'); await beefUp('shoulder'); await wait(400);
          B(2); await rig.set({ shoulder: 60, elbow: -60 }, 0.6); await rig.set(fold(12), 0.8); w.set(4, 20, 3); t.set('Same lengths, same hole ✗', 'bad'); await wait(800); },
        // a longer forearm: the hole grows to 14 − 8 = 6 cm
        async (w) => { B(1); const t = tag('Forearm 12 → 14 cm', SLOT(13, 4.5), 'warn'); await stretch(14); rig.ring(6, 22); w.set(6, 22, 3); tags[1].set('Hole · 6 cm', 'bad');
          B(2); await rig.set({ shoulder: 60, elbow: -60 }, 0.6); await rig.set(fold(14), 0.8); t.set('Bigger hole ✗', 'bad'); await wait(900); },
        // step back: the core moves out to 10 cm, inside the ring
        async (w) => { B(1); w.set(4, 20, 10); tags[0].set('Core · 10 cm', 'warn'); await gsap.to(core.position, { x: rig.planeToWorld(10, 0).x, duration: 1, onUpdate: () => stage.invalidate() });
          B(2); const s = ik(8, 12, 10, 0); await rig.set({ shoulder: s.shoulder, elbow: s.elbow, grip: 45 }, 1); tags[0].set('Core · 10 cm ✓', 'ok'); }],
      why: ['Strength doesn’t change reach. Still out of range.', 'A longer forearm makes the hole bigger: 14 − 8 = 6 cm.', ''],
      fixed: 'Core 10 cm from the shoulder: inside the 4–20 cm ring.',
      hints: ['Look at the reach ring.', 'Is 3 cm inside the shaded ring?', 'Remember S6: the ring has a hole in the middle.'],
      win: 'In range. Reaching.',
    },
  ];
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.2, 32, 16), new THREE.MeshStandardMaterial({ color: 0xf0644a, emissive: 0xf0644a, emissiveIntensity: 1.2 }));
  // a marker in the feed: drawn on top, so the folded arm never hides where the core is
  core.material.depthTest = false; core.renderOrder = 5;
  core.visible = false; g.set.add(core);
  const rootX = rig.root.position.x;

  const gl10 = ui.goal('Fault 1 of 4', ['Watch the rig', 'Pick a fix', 'Watch it run. Wrong? Try another.']);
  for (let i = 0; i < Q.length; i++) {
    const q = Q[i];
    gl10.title(`Fault ${i + 1} of 4`); [0, 1, 2].forEach((k) => gl10.mark(k, false));
    if (fight) fight.target(i + 1);
    const w = mon.show(q.inst());
    const symptom = () => mon.status(`FAULT ${i + 1} · SYMPTOM`, q.seen.replace(/^⚠\s*/, ''), 'warn');
    const reset = () => { clearTags(); beefDown('elbow'); beefDown('shoulder'); B(0); };
    reset(); await q.setup(w);
    symptom();
    await q.play(w);
    gl10.tick(0);
    const tried = new Map();
    let attempts = 0, chosen = -1;
    g.setHints(q.hints.map((t, k) => ({ text: t, show: k === 2 ? () => ui.toast(`Replaying what ${['S9', 'S7', 'S9', 'S6'][i]} taught…`) : null })), async () => { await q.run[q.key](w); chosen = q.key; });
    while (chosen !== q.key) {
      if (fight) fight.lean(true);
      const k = await choose(ui, q, SHORT[i], tried);
      if (ui.endCoach) ui.endCoach();
      if (fight) fight.lean(false);
      attempts++;
      audio.click();
      gl10.tick(1);
      mon.status('RUNNING FIX', `${SHORT[i][k]}…`, 'run');
      await q.run[k](w);
      if (k === q.key) { chosen = k; break; }
      audio.soft();
      tried.set(k, q.why[k]);
      B(3, 'bad'); mon.status('NO FIX', q.why[k], 'bad');
      await wait(1600); await fightBack();
      // rewind: undo the change, show the fault again
      await wait(700); reset(); await q.setup(w); symptom(); await q.play(w);
      if (await g.fail()) { chosen = q.key; break; }
    }
    ev.event('fault_answer', { q: i + 1, choice: q.opts[q.key], attempts, hints: g.hints ? g.hints.used : 0 });
    gl10.tick(2);
    B(3, 'ok'); mon.status(`FAULT ${i + 1} · FIXED`, q.fixed, 'ok');
    audio.good();
    ui.addLog(`S10 · fault ${i + 1}`, q.opts[q.key], 'ok', false);
    climb(i + 1);
    await ui.say('Vajrabahu', q.win);
    // the gripper fault, as a knocked funny bone: a small scan inside the monitor, so he stays in view
    if (i === 2) { const mx = mon.el.offsetLeft; await twinNerve(g, { lens: { x: mx + MON.w - 246, y: mon.el.offsetTop + 26, size: 230, inset: true }, card: { left: mx, width: MON.w, bottom: 14 } }); }
  }
  clearTags(); B(0); gsap.ticker.remove(follow); hatch.visible = false;
  mon.show(null); mon.status('ALL CLEAR', 'Four faults fixed. The arm is honest.', 'ok');
  rig.hideRing();
  if (rig._ring) rig._ring.material.clippingPlanes = null;
  core.visible = false; rig.root.position.x = rootX; stage.invalidate();
  if (fight) await fight.end();
  mon.el.remove(); fig.remove();
  audio.rain(false);
}

// The decision strip under the monitor: the question, then three cards (a short title over the brief's
// option text). A card you already tried stays greyed with why it didn't work.
function choose(ui, q, titles, tried) {
  const pick = signal();
  const btns = q.opts.map((o, k) => {
    const no = tried.has(k);
    return h('button', { class: `choice${no ? ' tried' : ''}`, disabled: no, onclick: () => pick.resolve(k) },
      h('b', {}, titles[k]), h('span', {}, o), no ? h('em', { class: 'no' }, `✗ ${tried.get(k)}`) : h('em', {}, '▶ Run on the rig'));
  });
  const el = h('div', { class: 'decide' }, h('div', { class: 'dq' }, h('span', { class: 'tag warn' }, 'DECIDE'), h('span', {}, q.q)), h('div', { class: 'opts' }, btns));
  ui.cardLayer.append(el);
  gsap.fromTo(el, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power3.out' });
  gsap.fromTo(btns, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, stagger: 0.08, delay: 0.15 });
  // the question is read aloud by the reader once it is on screen (reader.js)
  return pick.then((k) => new Promise((r) => gsap.to(el, { opacity: 0, y: 20, duration: 0.25, onComplete: () => { el.remove(); r(k); } })));
}

// The rig feed: a dark monitor behind the 3D rig, a LIVE label, a status LCD and an instrument slot.
function monitor() {
  const label = h('b', {}, ''), text = h('span', {}, ''), slot = h('div', { class: 'mon-inst' });
  const lcd = h('div', { class: 'mon-lcd' }, label, text);
  const steps = ['1 CHANGE', '2 TEST', '3 RESULT'].map((t) => h('span', {}, t)), stepper = h('div', { class: 'mon-steps' }, steps);
  const el = h('div', { class: 'mon', style: `left:calc(50% - ${640 - MON.x}px);top:calc(50% - ${360 - MON.y}px);width:${MON.w}px;height:${MON.h}px` },
    h('div', { class: 'mon-live' }, h('i'), 'RIG FEED · LIVE'),
    stepper,
    h('div', { class: 'mon-bar', style: `height:${MON.bar}px` }, lcd, slot));
  return {
    el,
    // where a pick's experiment is: 1 the change, 2 the test, 3 the result (0 hides it)
    beat(n, kind = '') {
      stepper.classList.toggle('on', n > 0);
      steps.forEach((sp, i) => { sp.className = i < n - 1 ? 'done' : i === n - 1 ? `cur ${kind}` : ''; });
      if (n > 0) gsap.fromTo(steps[n - 1], { scale: 1.25 }, { scale: 1, duration: 0.3, ease: 'back.out(3)' });
    },
    status(l, t, kind = 'warn') { label.textContent = l; text.textContent = t; lcd.className = `mon-lcd ${kind}`; gsap.fromTo(lcd, { opacity: 0.35 }, { opacity: 1, duration: 0.35 }); },
    show(w) { slot.innerHTML = ''; if (w) { slot.append(w.el); gsap.fromTo(w.el, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35 }); } return w; },
  };
}

// Instruments, one per fault (small DOM read-outs in the monitor's bar).
// Fault 1: which way the elbow goes when the joystick is pushed up, and the Nano's map in between.
function instDir() {
  const out = h('b', {}, '—'), elb = h('div', { class: 'cell' }, h('small', {}, 'ELBOW'), out);
  const mapB = h('b', {}, 'up = −2°'), mapC = h('div', { class: 'cell' }, h('small', {}, 'NANO MAP'), mapB);
  const stickB = h('b', {}, '▲ up'), stick = h('div', { class: 'cell' }, h('small', {}, 'JOYSTICK'), stickB);
  const el = h('div', { class: 'inst dir' }, stick, h('i', { class: 'arrow' }, '→'), mapC, h('i', { class: 'arrow' }, '→'), elb);
  return {
    el,
    set(sym, kind) { out.textContent = sym; elb.className = `cell ${kind}`; gsap.fromTo(out, { scale: 1.5 }, { scale: 1, duration: 0.4, ease: 'back.out(3)' }); },
    map(t, kind = '') { gsap.fromTo(mapC, { rotateX: 90 }, { rotateX: 0, duration: 0.45, ease: 'back.out(2)' }); mapB.textContent = t; mapC.className = `cell ${kind}`; },
    stick(t = '▲ up', kind = '') { stickB.textContent = t; stick.className = `cell ${kind}`; gsap.fromTo(stick, { y: -5 }, { y: 0, duration: 0.35, ease: 'bounce.out' }); },
  };
}
// Fault 2: the shoulder's moment against its 18 N·cm limit.
function instMoment() {
  const LIM = 18, MAX = 32, txt = h('div', { class: 'mt' }), fill = h('i', { class: 'fill' });
  const el = h('div', { class: 'inst meter' }, txt, h('div', { class: 'bar' }, fill, h('u', { style: `left:${(LIM / MAX) * 100}%` }), h('em', { style: `left:${(LIM / MAX) * 100}%` }, 'LIMIT 18')));
  return { el, set(cm) {
    const m = moment(1.5, cm), bad = m > LIM;
    txt.innerHTML = `SHOULDER · 1.5 N × ${cm} cm = <b>${m} N·cm</b>`;
    el.classList.toggle('bad', bad); el.classList.toggle('ok', !bad);
    gsap.to(fill, { width: `${Math.min(100, (m / MAX) * 100)}%`, duration: 0.6, ease: 'power2.out' });
  } };
}
// Fault 3: the signal trace, joystick → Nano → gripper, with a dot running along it.
function instChain() {
  const nodes = ['JOYSTICK', 'NANO', 'GRIPPER'].map((a) => { const s = h('small', {}, '·'); return { el: h('div', { class: 'node' }, h('b', {}, a), s), s }; });
  const dot = h('i', { class: 'dot' }), probeEl = h('i', { class: 'probe' }, '▼'), links = [h('span', { class: 'link' }), h('span', { class: 'link' })];
  const el = h('div', { class: 'inst chain' }, nodes[0].el, links[0], nodes[1].el, links[1], nodes[2].el, dot, probeEl);
  const mark = (i, kind, note) => { nodes[i].el.className = `node ${kind}`; if (note != null) nodes[i].s.textContent = note; };
  return {
    el,
    async run(through) {
      nodes.forEach((n, i) => mark(i, '', '·'));
      const xs = nodes.map((n) => n.el.offsetLeft + n.el.offsetWidth / 2);
      gsap.set(dot, { x: xs[0], opacity: 1 }); mark(0, 'ok', 'R-X ✓');
      await gsap.to(dot, { x: xs[1], duration: 0.6, ease: 'none' }); mark(1, 'ok', 'D9 ✓');
      await gsap.to(dot, { x: xs[2], duration: 0.6, ease: 'none' });
      mark(2, through ? 'ok' : 'bad', through ? 'grips ✓' : 'no move ✗');
      gsap.to(dot, { opacity: 0, duration: 0.3 });
    },
    flash(i, note) { mark(i, 'same', note); gsap.fromTo(nodes[i].el, { scale: 1.12 }, { scale: 1, duration: 0.4 }); },
    // the tester's probe: slides to a node (0 joystick, 1 Nano) or onto the D9 → servo wire (2), then reads it
    async probe(i, note, kind) {
      const t = i < 2 ? nodes[i].el : links[1], x = t.offsetLeft + t.offsetWidth / 2;
      gsap.set(probeEl, { opacity: 1 });
      await gsap.to(probeEl, { x, duration: 0.6, ease: 'power2.inOut' });
      if (i < 2) mark(i, kind, note); else { links[1].className = `link ${kind === 'ok' ? 'fixed' : 'cut'}`; mark(2, kind, note); }
      gsap.fromTo(t, { scale: 1.15 }, { scale: 1, duration: 0.4 });
    },
    reset() { nodes.forEach((n, i) => mark(i, '', '·')); links[1].className = 'link'; gsap.set(probeEl, { opacity: 0, x: 0 }); },
  };
}
// Fault 4: a 0–22 cm number line with the reach ring shaded and the core as a dot.
function instReach() {
  const P = (v) => `${(v / 22) * 100}%`;
  const band = h('i', { class: 'band' }), dot = h('i', { class: 'core' }), lab = h('div', { class: 'mt' });
  const el = h('div', { class: 'inst line' }, lab, h('div', { class: 'axis' }, band, [0, 5, 10, 15, 20].map((v) => h('u', { style: `left:${P(v)}` }, String(v))), dot));
  return { el, set(inner, outer, at) {
    const ok = at >= inner && at <= outer;
    lab.innerHTML = `CORE <b>${at} cm</b> · RING ${inner}–${outer} cm ${ok ? '✓' : '✗'}`;
    el.classList.toggle('bad', !ok); el.classList.toggle('ok', ok);
    gsap.to(band, { left: P(inner), width: P(outer - inner), duration: 0.6 });
    gsap.to(dot, { left: P(at), duration: 0.8, ease: 'power2.inOut' });
  } };
}

// The 3D Lohdaitya for S10, in the rig's own scene and camera (telephoto on the bench, so ~36 units fill
// the screen's height): placed on the right, turned toward the rig feed. Vajrabahu's climb is a route on
// his right side: four checkpoints (shin, thigh, chest, head) joined by a dashed line, with Vajrabahu's
// portrait on it. A fix: he climbs a checkpoint, sparks and an armour plate fall, the eye dims, lightning.
// A wrong fix: Lohdaitya rears up and Vajrabahu slips.
function lohFight(g, R) {
  const { stage, ui, audio, rig, A } = g;
  const st = { clip: 'idle', t: 0, b: null, tb: 0, w: 0, climb: 0, slip: 0, eye: 1, eyeBase: 1 };
  const E = new THREE.Vector3(), T = new THREE.Vector3(), OFF = new THREE.Vector3(-3.5, 0, 2);
  const bone = (n) => R.root.getObjectByName(n) || R.root.getObjectByName(n.replace(/\./g, ''));
  const path = ['foot.R', 'shin.R', 'thigh.R', 'chest', 'head'].map(bone).filter(Boolean);
  const kOf = (i) => (i * (path.length - 1)) / 4;   // fault count (0..4) → position along the path
  const at = (k) => {   // a point on his right side, k along the path
    k = THREE.MathUtils.clamp(k, 0, path.length - 1.001);
    const i = Math.floor(k), f = k - i;
    return path[i].getWorldPosition(new THREE.Vector3()).lerp(path[i + 1].getWorldPosition(T), f).add(OFF);
  };
  // the eye's glow: an additive sprite in the scene, in front of the head
  const gc = document.createElement('canvas'); gc.width = gc.height = 64;
  const gx = gc.getContext('2d'), gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,120,80,1)'); gr.addColorStop(0.3, 'rgba(255,60,40,.5)'); gr.addColorStop(1, 'rgba(255,40,20,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(gc);
  const eyeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  // the climb route (DOM, re-projected with the other pins)
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'route');
  const line = document.createElementNS(NS, 'polyline'); svg.append(line);
  const cps = [1, 2, 3, 4].map((i) => ({ el: h('div', { class: 'cp' }, h('span', {}, String(i))), getWorld: () => at(kOf(i)), center: true }));
  const me = { el: h('div', { class: 'climber', style: A.vajra_front ? `background-image:url(${A.vajra_front})` : '' }), getWorld: () => at(kOf(st.climb + st.slip)), center: true };
  const route = () => {
    line.setAttribute('points', [0, 1, 2, 3, 4].map((i) => { const s = stage.toScreen(at(kOf(i))); return `${s.x.toFixed(1)},${s.y.toFixed(1)}`; }).join(' '));
  };
  const tick = (time) => {
    if (!R.group.parent) return;
    if (st.b) R.pose(st.clip, st.t, st.b, st.tb, st.w); else R.pose('idle', time % R.duration('idle'));
    R.look(-0.35 + 0.2 * Math.sin(time * 0.4), 0.12, time * 1.4);
    R.eyeWorld(E); eyeGlow.position.copy(E).z += 1.5;
    const e = st.eye * (0.85 + 0.15 * Math.sin(time * 2.4));
    eyeGlow.material.opacity = Math.min(1, 0.8 * e);
    eyeGlow.scale.setScalar(3.6 * (0.8 + 0.5 * st.eye));
    if (R.eyeMat) { const k = THREE.MathUtils.clamp(e, 0.15, 1.6); R.eyeMat.color.setRGB(3.2 * k, 0.7 * k, 0.45 * k); }
    route();
    stage.invalidate();
  };
  const blendTo = (clip, t, inD, hold, outD) => new Promise((res) => {
    st.b = clip; st.tb = t; st.clip = 'idle'; st.t = (gsap.ticker.time % R.duration('idle'));
    gsap.timeline({ onComplete: () => { st.b = null; res(); } }).to(st, { w: 1, duration: inD, ease: 'power2.out' }).to(st, { w: 1, duration: hold }).to(st, { w: 0, duration: outD, ease: 'sine.inOut' });
  });
  // lightning behind everything: the sky flashes, his rim light flares, thunder rolls in after
  const lightning = () => {
    const plate = document.querySelector('#plate'), f = h('div', { class: 'storm-flash' });
    plate.insertBefore(f, plate.firstChild);
    gsap.timeline({ onComplete: () => f.remove() }).fromTo(f, { opacity: 0 }, { opacity: 0.8, duration: 0.05 }).to(f, { opacity: 0.1, duration: 0.08 }).to(f, { opacity: 0.6, duration: 0.05 }).to(f, { opacity: 0, duration: 0.7 });
    gsap.fromTo(R.u.rimK, { value: 1.5 }, { value: 0.22, duration: 1.0, ease: 'power2.out' });
    setTimeout(() => audio.rumble && audio.rumble(1.6), 300);
  };
  // An armour plate knocked loose at the checkpoint: it cracks into shards (a Voronoi split of the plate, made
  // here, no file to load) that burst out, tumble under gravity, bounce once and cool from orange to dark.
  const SHARD_MAT = new THREE.MeshStandardMaterial({ color: 0x2a1c22, metalness: 0.7, roughness: 0.45, emissive: 0xff5a2a, emissiveIntensity: 1.4 });
  const shardGeos = (() => {
    const W2 = 1.3, H2 = 0.9, seeds = [[-0.8, -0.5], [-0.2, 0.5], [0.5, -0.3], [0.9, 0.55], [-0.95, 0.4], [0.15, -0.6], [1.0, -0.6]];
    const clip = (poly, nx, ny, c) => {   // keep the side where nx·x + ny·y <= c
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
        if (da <= 0) out.push(a);
        if ((da < 0) !== (db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      }
      return out;
    };
    return seeds.map((sd, i) => {
      let poly = [[-W2, -H2], [W2, -H2], [W2, H2], [-W2, H2]];
      seeds.forEach((o, j) => { if (j === i) return; const nx = o[0] - sd[0], ny = o[1] - sd[1]; poly = clip(poly, nx, ny, (nx * (o[0] + sd[0]) + ny * (o[1] + sd[1])) / 2); });
      const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
      const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2((x - cx) * 0.96, (y - cy) * 0.96)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false }); geo.translate(0, 0, -0.175);
      return { geo, cx, cy };
    });
  })();
  const plateOff = (p) => {
    const grp = new THREE.Group(); grp.position.copy(p); grp.rotation.y = -0.55; stage.scene.add(grp);
    const mat = SHARD_MAT.clone();
    const parts = shardGeos.map(({ geo, cx, cy }) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(cx, cy, 0); grp.add(m);
      const r = Math.hypot(cx, cy) || 1;
      return { m, x0: cx, y0: cy, vx: (cx / r) * (2.5 + Math.random() * 2) - 4, vy: (cy / r) * 2 + 4 + Math.random() * 3, vz: 2 + Math.random() * 4,
        sx: (Math.random() - 0.5) * 14, sz: (Math.random() - 0.5) * 10 };
    });
    const floor = -24 - p.y, G = 30;
    const o = { t: 0 };
    gsap.timeline({ onUpdate: () => stage.invalidate(), onComplete: () => { grp.removeFromParent(); mat.dispose(); } })
      .to(mat, { emissiveIntensity: 2.6, duration: 0.08 }, 0)   // the crack flashes
      .to(o, { t: 1.6, duration: 1.6, ease: 'none', onUpdate: () => {
        const t = Math.max(0, o.t - 0.1);   // a beat whole, then it bursts
        for (const s of parts) {
          let y = s.y0 + s.vy * t - 0.5 * G * t * t, x = s.x0 + s.vx * t, z = s.vz * t;
          if (y < floor) { const tb = (s.vy + Math.sqrt(s.vy * s.vy + 2 * G * (s.y0 - floor))) / G, dt = t - tb, v2 = 0.35 * (G * tb - s.vy);   // one bounce
            y = Math.max(floor, floor + v2 * dt - 0.5 * G * dt * dt); x = s.x0 + s.vx * (tb + dt * 0.5); }
          s.m.position.set(x, y, z); s.m.rotation.set(s.sx * t, 0, s.sz * t);
        }
      } }, 0)
      .to(mat, { emissiveIntensity: 0, duration: 1.4, ease: 'power2.in' }, 0.15);
  };
  return {
    show() {
      R.root.scale.setScalar(2.7);
      R.group.position.set(47, -17, -20);
      R.group.rotation.y = -0.55;
      // storm light: darker paint, a cold rim from the sky behind him, less of the workshop's reflections
      R.root.traverse((o) => { if (o.isMesh && o.material && o.material !== R.eyeMat && o.material.color) { o.material.color.setRGB(0.15, 0.095, 0.11); o.material.envMapIntensity = 0.12; } });
      R.u.rim.value.setRGB(0.3, 0.42, 0.8); R.rim = 0.22;
      stage.scene.add(R.group, eyeGlow);
      gsap.ticker.add(tick);
      ui.pins.prepend(svg);
      for (const p of [...cps, me]) { ui.pins.append(p.el); ui.pinned.push(p); }
      gsap.delayedCall(0.8, () => { lohCharge(g, R); gsap.fromTo(st, { eye: 2.4 }, { eye: st.eyeBase, duration: 1.4, delay: 1.3, ease: 'power2.out' }); });   // he powers up as the fight starts
    },
    target(i) {   // the checkpoint he's going for next pulses; the ones he reached glow teal
      cps.forEach((c, j) => { c.el.className = j < i - 1 ? 'cp got' : j === i - 1 ? 'cp next' : 'cp'; });
    },
    lean(on) {   // a slow push in while you decide (he leans toward the camera; the feed stays put)
      gsap.to(R.group.position, { z: on ? -9 : -20, duration: on ? 8 : 0.9, ease: on ? 'sine.inOut' : 'power2.out' });
    },
    async roar() {   // a wrong fix: he rears up, eye blazing; Vajrabahu slips and holds on
      audio.cue('loh_eye') || audio.sting();
      const edge = h('div', { class: 'edge-hit' }); ui.overlay.append(edge);
      gsap.fromTo(edge, { opacity: 1 }, { opacity: 0, duration: 1.0, ease: 'power2.in', onComplete: () => edge.remove() });
      gsap.fromTo(st, { eye: 2.2 }, { eye: st.eyeBase, duration: 1.2, ease: 'power2.out' });
      gsap.timeline().to(st, { slip: -0.45, duration: 0.25, ease: 'power2.in' }).to(st, { slip: 0, duration: 0.8, ease: 'back.out(2)' }, '+=0.45');
      me.el.classList.add('slip'); setTimeout(() => me.el.classList.remove('slip'), 1400);
      await blendTo('rise', 1.1, 0.25, 0.5, 0.6);
    },
    climb(i) {   // a fix: the arm got through. He staggers, Vajrabahu climbs to the next checkpoint
      audio.thud();
      stage.shake(0.3, 0.45);
      lightning();
      gsap.fromTo(R.group.scale, { x: 1.05, y: 1.05, z: 1.05 }, { x: 1, y: 1, z: 1, duration: 0.7, ease: 'power3.out' });
      st.eyeBase = Math.max(0.35, 1 - 0.16 * i);
      gsap.timeline().to(st, { eye: 0.1, duration: 0.06 }).to(st, { eye: 1, duration: 0.08 }).to(st, { eye: 0.1, duration: 0.06 }).to(st, { eye: st.eyeBase, duration: 0.5 });
      blendTo('land', 0.14, 0.15, 0.25, 0.7);
      return gsap.to(st, { climb: i, duration: 1.4, ease: 'power2.inOut', onComplete: () => {
        const c = cps[i - 1]; if (c) c.el.className = 'cp got';
        const p = at(kOf(i));
        rig.sparks(p, { n: 70, size: 0.9, spread: 9 }); audio.thud();
        plateOff(p);
      } });
    },
    async end() {   // beaten: he sags into a crouch, the eye dims
      await blendTo('land', 0.45, 0.6, 1.2, 0.01).then(() => { st.b = 'land'; st.tb = 0.45; st.w = 1; });
      gsap.to(st, { eye: 0.2, duration: 0.8 });
      await new Promise((r) => setTimeout(r, 800));
      gsap.ticker.remove(tick);
      for (const p of [...cps, me]) p.el.remove();
      ui.pinned = ui.pinned.filter((q) => !cps.includes(q) && q !== me);
      svg.remove();
      eyeGlow.removeFromParent(); eyeGlow.material.dispose(); glowTex.dispose();
      R.dispose();
      stage.invalidate();
    },
  };
}

// ---------------------------------------------------------------- S11 Triumph + judgment
export async function s11(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  [A.dock_shoulder, A.dock_fist].forEach((u) => { if (u) new Image().src = u; });   // the close-ups come in ~5 s
  // One 3D beat: the arm closes on the core at 45° and pulls it free.
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.3, 32, 16), new THREE.MeshStandardMaterial({ color: 0xf0644a, emissive: 0xf0644a, emissiveIntensity: 1.4 }));
  await ui.transition(() => { g.clearSet(); g.setPlate(A.gate_clean || A.s10_gate, { blur: 6, dim: 0.35 }); rig.root.visible = true; core.position.copy(rig.planeToWorld(10, 1.5)); g.set.add(core); stage.cut({ pos: [-10, 14, 34], look: [10, 8, 0], fov: 34 }); });
  const s = ik(8, 12, 10, 1.5);
  await rig.set({ shoulder: s.shoulder, elbow: s.elbow, grip: 0 }, 1.0);
  stage.shot({ pos: [-20, 30, 48], look: [8, 8, 0], fov: 32 }, 3);
  // the jaws close on the core's sides and stop there; it rides between the pads
  core.scale.setScalar(rig.jawGap(45).gap / 2.6);   // a core the jaws meet exactly at the 45° grip
  core.position.copy(rig.gripWorld(0));   // centred between the open pads before they close
  rig.hold(rig.jawGap(45).gap); audio.whirr(3); await rig.set({ grip: 45 }, 0.6);
  const follow = () => core.position.copy(rig.gripWorld());
  gsap.ticker.add(follow);
  await rig.set({ shoulder: s.shoulder + 35, elbow: s.elbow + 30 }, 1.2);
  gsap.ticker.remove(follow);
  rig.release();
  await gsap.to(core.position, { y: -30, duration: 1.0, ease: 'power2.in', onUpdate: () => stage.invalidate() });
  audio.splash();
  // Suit-up close-ups (Draft 13): the arm docks on his shoulder, then the fist closes. Then the ghat.
  const dock = A.dock_shoulder && A.dock_fist ? [
    { layers: [{ img: A.dock_shoulder, depth: 0.3 }], cam: { from: 1.2, to: 1.04, ease: 'power3.out' }, ms: 2300,
      glow: { at: '48% 42%', color: 'rgba(31,224,200,.4)', speed: 0.45, peak: 0.6 }, sfx: () => { audio.snap(); audio.drum(); } },
    { layers: [{ img: A.dock_fist, depth: 0.3 }], cam: { from: 1.0, to: 1.12, ease: 'power2.in' }, ms: 2100,
      sfx: () => { audio.whirr(3); setTimeout(() => { audio.snap(); audio.thud && audio.thud(); }, 900); } },
  ] : [];
  const P = await ui.panels([
    ...dock,
    { layers: A.ghat_clean && A.ghat_fig ? [{ img: A.ghat_clean, depth: 0.25, anim: 'cheer' }, { img: A.ghat_fig, depth: 0.9, anim: 'rise' }] : [{ img: A.s11_ghat, depth: 0.3, anim: 'breathe' }],
      glow: { at: '75% 25%', color: 'rgba(255,200,61,.5)', speed: 2 }, who: 'Vajrabahu', line: "You didn't give me my strength back, Engineer. You gave me reach.", cam: { from: 1.1, to: 1.0, y0: 20, y1: 0 }, ms: 7000, sfx: () => audio.crowd() },
  ], { skipFrom: 9 });
  await P.hide();
  g.clearSet();
  g.lab({ blur: 8, dim: 0.2 });
  rig.root.visible = false; g.bench.visible = false;

  // The judgment beat: say it out loud first, then tap.
  await ui.say('Meera', 'The arm passed 3 tests today. He wants to wear it on patrol tonight. Is that enough testing?');
  let spoken = false;
  const meter = h('div', { style: 'display:flex;gap:4px;align-items:flex-end;height:30px' }, [0, 1, 2, 3, 4, 5].map(() => h('i', { style: 'width:8px;height:6px;border-radius:2px;background:rgba(35,40,74,.2);display:block' })));
  const step1 = h('div', { class: 'panelbox', style: 'background:rgba(31,168,152,.12);box-shadow:none' }, h('b', {}, 'Step 1 · Say your answer out loud first.'), meter);
  const said = h('button', { class: 'btn ghost', style: 'height:44px;font-size:16px' }, 'I said it');
  const mic = h('button', { class: 'btn ghost', style: 'height:44px;font-size:16px' }, 'Use my mic');
  step1.append(mic, said);
  let yes = null, reason = null;
  const yn = ['Yes', 'No'].map((t) => h('button', { class: 'chip', style: 'font-family:Poppins;font-weight:800;width:110px', onclick: () => { yes = t; yn.forEach((b) => b.classList.toggle('sel', b === yn[t === 'Yes' ? 0 : 1])); } }, t));
  const R = ['It passed every test we ran', 'We never tested rain or heavier loads', 'People need him tonight', 'One more test costs nothing'];
  const rb = R.map((t) => h('button', { class: 'choice', style: 'min-height:48px;font-size:15px', onclick: () => { reason = t; rb.forEach((b) => b.classList.toggle('sel', b.textContent === t)); } }, t));
  const lock = h('button', { class: 'btn', disabled: true }, 'Lock my answer');
  const step2 = h('div', { style: 'opacity:.35;pointer-events:none;display:flex;flex-direction:column;gap:10px;margin-top:14px' }, h('b', {}, 'Step 2 · Tap your answer and one reason'), h('div', { style: 'display:flex;gap:10px' }, yn), h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:10px' }, rb), h('div', { style: 'display:flex;justify-content:flex-end' }, lock));
  const tests = h('div', { style: 'display:flex;gap:8px;margin:2px 0 12px;flex-wrap:wrap' }, ['1 · Reach: Anaya and the inhaler', '2 · Lift: the beam off the driver', '3 · Run: the inhaler to Anaya'].map((t) => h('span', { class: 'tag ok', style: 'font:800 16px Poppins;padding:4px 10px' }, `✓ ${t}`)));
  const card = ui.customCard(h('div', { style: 'width:780px' }, h('h2', { style: 'font-size:22px' }, 'Is three good tests enough to trust the arm?'), h('p', { style: 'font-size:17px;margin-bottom:6px' }, 'The tests you ran today:'), tests, step1, step2));
  card.el.style.top = '58%';
  let unlock = () => { step2.style.opacity = 1; step2.style.pointerEvents = 'auto'; step1.style.opacity = 0.7; };
  // The microphone is opened once and always closed again: when it heard enough, on "I said it", or when the
  // card closes (the browser's mic light must never stay on).
  let micOff = () => {};
  said.onclick = () => { audio.click(); micOff(); unlock(); };
  mic.onclick = async () => {
    if (mic.dataset.on) return;
    mic.dataset.on = '1';
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ac = new AudioContext(), an = ac.createAnalyser(); an.fftSize = 512;
      micOff = () => { spoken = true; st.getTracks().forEach((t) => t.stop()); ac.close().catch(() => {}); micOff = () => {}; };
      ac.createMediaStreamSource(st).connect(an);
      const buf = new Uint8Array(an.fftSize); let loud = 0;
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let sum = 0; for (const v of buf) sum += (v - 128) ** 2;
        const lvl = Math.min(1, Math.sqrt(sum / buf.length) / 30);
        [...meter.children].forEach((b, i) => { b.style.height = `${6 + lvl * 24 * (0.6 + 0.4 * Math.sin(i))}px`; b.style.background = lvl > 0.25 ? '#1FA898' : 'rgba(35,40,74,.2)'; });
        if (lvl > 0.25) loud++;
        if (loud > 20 && !spoken) { unlock(); setTimeout(micOff, 400); spoken = true; return; }
        if (!spoken) requestAnimationFrame(tick);
      };
      tick();
    } catch { delete mic.dataset.on; ui.toast('No microphone. Tap “I said it” instead.'); }
  };
  const gl11 = ui.goal('Is 3 good tests enough?', ['Say your answer out loud first', 'Tap yes or no, and one reason', 'Press Lock my answer']);
  const unlock0 = unlock;
  unlock = () => { unlock0(); gl11.tick(0); };
  const ready = () => { lock.disabled = !(yes && reason); if (yes && reason) gl11.tick(1); };
  [...yn, ...rb].forEach((b) => b.addEventListener('click', () => { audio.click(); ready(); }));
  await new Promise((r) => (lock.onclick = r));
  micOff();
  await card.close();
  ev.event('judgment_answer', { yes_no: yes, reason });
  ev.event('judgment_spoken', { spoken, viaMic: spoken });
  const reply = yes === 'No' && reason === R[1] ? "That's an engineer's answer."
    : yes === 'Yes' && reason === R[2] ? 'True. So what would you watch for tonight?'
    : yes === 'Yes' && reason === R[0] ? "It did. What hasn't it faced yet?"
    : yes === 'No' && reason === R[3] ? 'Cheap tests save heroes. Good call.'
    : "Noted. Tell me what you'd check first.";
  await ui.say('Meera', reply);
}

// ---------------------------------------------------------------- S12 Reflection
export async function s12(g) {
  const { ui, ev, audio } = g;
  await ui.transition(() => { g.clearSet(); g.lab({ blur: 10, dim: 0.3 }); g.rig.root.visible = false; g.bench.visible = false; ui.setMk('Mk4', '4 degrees of freedom · controlled'); });
  const guess = ev.data.firstGuess || 'More strength';
  ev.event('first_guess_revealed', { guess });
  const env = ui.customCard(h('div', { style: 'width:560px;text-align:center' }, h('div', { style: 'font:600 13px Chakra;letter-spacing:.1em' }, 'YOUR ENVELOPE FROM S2'), h('h2', { style: 'margin-top:8px' }, `You said the arm needed: ${guess}.`)));
  await wait(2600);
  if (guess === 'More strength') await ui.say('Vajrabahu', 'I thought so too.');
  await env.close();
  ui.log.classList.add('open');
  const W = (n = 20) => { const i = h('input', { maxlength: 160, placeholder: `up to ${n} words` }); i.addEventListener('input', () => { const w = i.value.trim().split(/\s+/).filter(Boolean); if (w.length > n) i.value = w.slice(0, n).join(' '); }); return i; };
  // Picture chips instead of drop-downs: each tool shows what it looked like, so it can be recalled.
  const ICONS = {
    ring: '<circle cx="16" cy="16" r="12" fill="none" stroke="#1FA898" stroke-width="5"/><circle cx="16" cy="16" r="4" fill="#23284A"/>',
    meter: '<rect x="11" y="3" width="10" height="26" rx="3" fill="none" stroke="#23284A" stroke-width="2.5"/><rect x="13" y="15" width="6" height="12" fill="#1FA898"/><line x1="8" y1="11" x2="24" y2="11" stroke="#F0644A" stroke-width="2" stroke-dasharray="3 2"/>',
    dial: '<path d="M4 24 A12 12 0 0 1 28 24" fill="none" stroke="#23284A" stroke-width="3"/><line x1="16" y1="24" x2="23" y2="13" stroke="#F0644A" stroke-width="3" stroke-linecap="round"/>',
    run: '<rect x="7" y="12" width="18" height="14" rx="2" fill="#C9A477" stroke="#23284A" stroke-width="2"/><path d="M7 12 l4 -6 h10 l4 6" fill="none" stroke="#23284A" stroke-width="2"/>',
    joystick: '<rect x="6" y="22" width="20" height="7" rx="3" fill="#23284A"/><line x1="16" y1="22" x2="16" y2="9" stroke="#23284A" stroke-width="3"/><circle cx="16" cy="8" r="5" fill="#F0644A"/>',
    Nano: '<rect x="5" y="9" width="22" height="14" rx="2" fill="#1f6e8c"/><g fill="#FFC83D"><rect x="8" y="5" width="2" height="4"/><rect x="13" y="5" width="2" height="4"/><rect x="18" y="5" width="2" height="4"/><rect x="23" y="5" width="2" height="4"/></g>',
    servo: '<rect x="5" y="12" width="22" height="14" rx="2" fill="#2E3462"/><circle cx="12" cy="12" r="4" fill="#C9CED8"/><rect x="10" y="4" width="14" height="4" rx="2" fill="#FFF8EC" stroke="#23284A"/>',
  };
  const NOTE = { ring: 'reach zone, S6', meter: 'moment meter, S7', dial: 'servo dial, S8', run: 'inhaler run, S9', joystick: 'you move it', Nano: 'the arm’s brain', servo: 'turns and holds' };
  const S = (opts) => {
    const wrap = h('span', { class: 'pickchips' });
    wrap.value = 'choose';
    opts.forEach((o) => {
      const b = h('button', { class: 'pickchip', type: 'button', 'aria-label': `${o} (${NOTE[o] || ''})` });
      b.innerHTML = `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">${ICONS[o] || ''}</svg><span><b>${o}</b><small>${NOTE[o] || ''}</small></span>`;
      b.onclick = () => { wrap.value = o; [...wrap.children].forEach((x) => x.classList.toggle('sel', x === b)); audio.click(); };
      wrap.append(b);
    });
    return wrap;
  };
  const lines = [
    () => { const a = W(), b = W(); return { node: h('div', {}, `At the start I thought the arm needed `, h('b', { class: 'tag warn' }, guess), `. Now I think it needed `, a, `, because `, b, '.'), val: () => [a.value, b.value] }; },
    () => { const a = W(), s = S(['ring', 'meter', 'dial', 'run']), b = W(); return { node: h('div', {}, 'The fix that made the biggest difference was ', a, '. I knew it worked because the ', s, ' showed ', b, '.'), val: () => [a.value, s.value, b.value] }; },
    () => { const s = S(['joystick', 'Nano', 'servo']), b = W(); return { node: h('div', {}, 'When the elbow went the wrong way, the problem was in the ', s, ', because ', b, '.'), val: () => [s.value, b.value] }; },
    () => { const a = W(); return { node: h('div', {}, 'Vajrabahu was afraid he couldn’t protect people. My design answered that by ', a, '.'), val: () => [a.value] }; },
  ];
  const answers = [];
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i]();
    const lockB = h('button', { class: 'btn' }, 'Lock this line');
    const c = ui.customCard(h('div', { style: 'width:760px' }, h('div', { style: 'font:600 13px Chakra;letter-spacing:.1em;margin-bottom:8px' }, `LINE ${i + 1} OF 4 · NOTHING IS MARKED`), h('div', { class: 'builder' }, L.node), h('div', { style: 'display:flex;justify-content:flex-end;margin-top:12px' }, lockB)));
    c.el.style.left = '500px';
    await new Promise((r) => (lockB.onclick = r));
    answers.push(L.val());
    audio.good();
    await gsap.to(c.el, { backgroundColor: '#1FA898', duration: 0.3 });
    await c.close();
  }
  ev.event('reflection_saved', { answers });
  ui.log.classList.remove('open');
}

// ---------------------------------------------------------------- S13 Kit handoff
export async function s13(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  // Draft 14 · the bookend: S1's bridge, the night he couldn't hold it, dissolves into the same frame at dawn.
  ui.hush();
  await bookend(g);
  await ui.transition(() => { g.clearSet(); g.lab({ blur: 5 }); rig.setMode('mk4', 8); rig.set({ base: -20, shoulder: 45, elbow: -55, grip: 10 }); stage.cut({ pos: [-26, 17, 57], look: [11, 4, 0], fov: 30 }); });
  // panned so the arm sits up and left: the kit list takes the right, the build card the bottom left
  stage.shot({ pos: [38, 15, 59], look: [11, 4, 0], fov: 30 }, 6, 'sine.inOut');
  // The painted digital twin turns into clear acrylic, like the kit.
  const acrylic = new THREE.MeshPhysicalMaterial({ color: 0xdff6ff, roughness: 0.08, transmission: g.stage.high ? 0.9 : 0, opacity: g.stage.high ? 1 : 0.55, transparent: !g.stage.high, thickness: 1.2, ior: 1.49, clearcoat: 1 });
  [rig.upper, rig.fore].forEach((m) => { const from = m.material; m.material = from.clone(); gsap.to(m.material.color, { r: 0.87, g: 0.96, b: 1, duration: 1.6, onUpdate: () => stage.invalidate(), onComplete: () => { m.material = acrylic; stage.invalidate(); } }); });
  const labels = [['Base', () => new THREE.Vector3(0, 2, 6)], ['Shoulder', () => rig.shoulderWorld()], ['Elbow', () => rig.elbow.getWorldPosition(new THREE.Vector3())], ['Gripper', () => rig.tipWorld()]].map(([t, f]) => ui.pin(t, f));
  await ui.say('Meera', 'Now build it for real.');
  await ui.say('Meera', "Next class, you'll build this arm from the kit, one joint at a time.");
  const map = (ev.data.events.filter((e) => e.name === 'map_complete').pop() || {}).map || { 'L-X': 'base', 'L-Y': 'shoulder', 'R-Y': 'elbow', 'R-X': 'gripper' };
  const pins = CONFIG.s9.axisPins, sp = CONFIG.s9.servoPins;
  const rows = Object.entries(map).map(([a, j]) => `${a} · ${pins[a.replace('-', '')]} → ${j} · ${sp[j]}`);
  const kitList = h('div', { class: 'panelbox', style: 'position:absolute;right:32px;top:150px;flex-direction:column;align-items:flex-start;gap:6px' },
    h('b', { style: 'font:600 15px Chakra;letter-spacing:.1em' }, 'IN YOUR KIT'), ...['Acrylic base plate and turntable', 'Two arm links: 8 cm and 12 cm', 'Gripper jaws', '4 servo motors', '2 joysticks', 'Arduino Nano (the brain)', 'Battery pack and jumper wires'].map((t, i) => h('div', { style: 'font-size:17px' }, `${i + 1}. ${t}`)),
    h('div', { style: 'margin-top:6px;padding:6px 10px;border-radius:8px;background:#FFF1C9;border-left:5px solid #FFC83D;font:800 16px Poppins;max-width:300px' }, '⚡ Power the servos from the battery pack, not the Nano’s 5 V pin.'));
  ui.cardLayer.append(kitList);
  const cardEl = h('div', { class: 'panelbox', style: 'background:#23284A;color:#FFF8EC;flex-direction:column;align-items:flex-start' }, h('b', { style: 'font:600 13px Chakra;letter-spacing:.1em;color:#FFC83D' }, 'MY BUILD CARD · WHICH STICK MOVES WHICH JOINT, AND ITS PINS'), ...rows.map((r) => h('div', { class: 'mono', style: 'font-size:14px' }, r)));
  const dl = h('button', { class: 'btn' }, 'Download my build card');
  const done = h('button', { class: 'btn ghost' }, 'Done');
  ui.setTray(cardEl, h('div', { style: 'display:flex;flex-direction:column;gap:10px' }, dl, done));
  ui.tray.style.left = 'calc(50% - 130px)';   // left of the kit list
  await ui.say('Meera', 'Your build card has your map and your pins. Bring it to the kit session.');
  dl.onclick = () => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 675;
    const x = c.getContext('2d');
    x.fillStyle = '#23284A'; x.fillRect(0, 0, 1200, 675);
    x.fillStyle = '#FFC83D'; x.font = '600 28px Chakra, sans-serif'; x.fillText("VAJRABAHU'S ARM · MY BUILD CARD", 60, 90);
    x.fillStyle = '#FFF8EC'; x.font = '700 26px Poppins, sans-serif'; x.fillText(ev.data.student || 'Engineer', 60, 140);
    x.font = '500 30px Mono, monospace'; rows.forEach((r, i) => x.fillText(r, 60, 230 + i * 60));
    x.font = '400 22px Poppins, sans-serif'; x.fillStyle = '#D9DCEC';
    x.fillText('Joystick axis → Nano analog pin · Nano digital pin → servo. Gripper safe close 45° (1.25 ms).', 60, 520);
    x.fillText('Power the servos from the battery pack, not the Nano’s 5 V pin.', 60, 560);
    c.toBlob((b) => saveFile('vajrabahu-build-card.png', b).then((r) => { if (r === 'saved') { ev.event('build_card_saved'); audio.good(); } else ui.toast("Couldn't save the card here. Take a screenshot instead."); }), 'image/png');
  };
  await new Promise((r) => (done.onclick = r));
  ev.event('mission_completed', { hints: g.hintsTotal, km: +g.km.toFixed(1) });
  ui.clearTray(); ui.tray.style.left = ''; ui.hush(); kitList.remove(); labels.forEach((l) => l.remove());
  g.clockOn = false;
  const end = ui.customCard(h('div', { style: 'width:620px;text-align:center' },
    h('h2', { style: 'font-size:34px' }, 'Mission complete'),
    h('p', {}, 'Navnagar is safe. Your arm reaches, lifts and obeys.'),
    h('div', { class: 'choices' }, h('button', { class: 'choice', onclick: () => ev.export() }, 'Export evidence for my teacher'), h('button', { class: 'choice', onclick: () => { ev.reset(); } }, 'Play again'))));
  // The two people the arm was built for, alive on either side of the end card.
  const cast = [];
  if (A.sheet_anaya_wave) cast.push(ui.sprite(A.sheet_anaya_wave, { aspect: SHEET_ASPECT.anaya_wave, height: 430, style: 'left:70px;bottom:60px;z-index:3' }));
  if (A.sheet_vajra_flex) cast.push(ui.sprite(A.sheet_vajra_flex, { aspect: SHEET_ASPECT.vajra_flex, height: 540, style: 'right:50px;bottom:50px;z-index:3' }));
  cast.forEach((el, i) => { ui.cardLayer.append(el); gsap.fromTo(el, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.8, delay: 0.2 + i * 0.25, ease: 'power2.out' }); });
  audio.chime();
  await new Promise(() => {});
}
