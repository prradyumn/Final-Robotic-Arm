// S1–S6: the loss, the first guess, the joints, Mk1's miss, the empathy beat, the elbow.
import * as THREE from 'three';
import gsap from 'gsap';
import { CONFIG, reach } from '../config.js';
import { h } from '../core/ui.js';
import { wait, shuffle, ik, signal, inhaler, block } from './common.js';
import { lohdaityaEntry, preloadEntry } from '../core/entry.js';
import { flashback, heroBeat } from '../core/herobeat.js';
import { twinDOF, twinReach, preloadArm } from './twin.js';

const layered = (A, base, clean, fig, anim, extra = {}) =>
  A[clean] && A[fig] ? [{ img: A[clean], depth: 0.25 }, { img: A[fig], depth: 0.9, anim, ...extra }] : [{ img: A[base], depth: 0.3, anim: 'breathe' }];

// ---------------------------------------------------------------- S1 Hook
export async function s1(g) {
  const { ui, A, audio, ev, stage } = g;
  ui.showHud(false); ui.hideLog(true);
  audio.rain(true);
  // Cold open, all in-engine: the rain-soaked mandi at night, Lohdaitya in the fog, Vajrabahu in the lane.
  const bars = h('div', { class: 'cine', style: 'pointer-events:none' }, h('i'), h('i'));
  const cap = h('div', { class: 'cine-cap', style: 'pointer-events:none' });
  ui.overlay.prepend(bars, cap);
  const caption = (t) => { cap.textContent = t; gsap.fromTo(cap, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.8 }); };
  const skip = h('button', { class: 'pill cine-skip' }, 'Skip');
  ui.overlay.append(skip);
  let skipped = false; const sk = signal();
  skip.onclick = () => { skipped = true; sk.resolve(); };
  const beat = (p) => Promise.race([p, sk]);

  await g.enterWorld('mandi');
  g.bench.visible = true; g.rig.root.visible = false;
  g.world.setThreat(12);   // closer than the game's 30 km start, for the reveal
  g.world.lohShow(false);  // not there yet: he drops out of the sky below
  preloadEntry(g);
  g.world.haze(0.00018, 0.01);
  const vajra = g.person('vajra_34', { cols: 1, rows: 1, frames: 1, pos: [-45, -90, -330], height: 182, aspect: 0.36, tint: 0x8a8fb0, rim: 0xff6a4a }, 'vajra');
  gsap.to(vajra.scale, { y: 1.012, duration: 1.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });   // breathing
  stage.cut({ pos: [180, 640, 1300], look: [0, 60, -900], fov: 46 });
  gsap.fromTo(bars.children, { scaleY: 0 }, { scaleY: 1, duration: 1.2, ease: 'power2.out' });

  if (!skipped) {
    caption('NAVNAGAR · 11:40 PM');
    await beat(stage.shot({ pos: [50, 110, 720], look: [20, 30, -1200], fov: 40 }, 6, 'sine.inOut'));
  }
  let loh = null;
  if (!skipped) {
    // Lohdaitya's entry: he falls out of the night sky onto the far end of the lane (core/entry.js).
    caption('');
    vajra.visible = false;
    loh = await lohdaityaEntry(g, beat);
  }
  if (!skipped) {
    setTimeout(() => { audio.drum(); stage.shake(0.8, 0.5); }, 1200);
    await beat(ui.say('Dr Meera', "Lohdaitya's been hacked. It's walking to the old city."));
  }
  // The memory of the bridge, then the present: his dead arm, Lohdaitya looming over the lane (core/herobeat.js).
  let hero = null;
  if (!skipped) {
    const out = await flashback(g, beat, caption);
    vajra.visible = true;
    hero = heroBeat(g, { robot: loh && loh.robot, vajra, caption });
    if (out) out();
    if (!skipped) await hero.play(beat);
  }
  if (skipped) {
    vajra.visible = true;
    hero = hero || heroBeat(g, { robot: loh && loh.robot, vajra, caption });
    hero.settle();
  }
  skip.remove();
  caption('');
  await ui.say('Vajrabahu', 'Engineer. Build me an arm.', { wait: !skipped });
  ui.showHud(true); ui.setDistance(30);
  if (hero) hero.stop();
  if (loh) loh.end();      // the landed giant and his crater go; the standing billboard takes over
  g.world.lohShow(true);
  g.world.setThreat(30);
  audio.drum();
  const go = signal();
  const b = h('button', { class: 'btn', style: 'position:absolute;right:40px;bottom:96px;z-index:8' }, "I'll build it");
  b.onclick = () => { audio.click(); go.resolve(); };
  ui.overlay.append(b);
  gsap.fromTo(b, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(2)' });
  await go;
  ev.event('mission_started');
  audio.rain(false);
  b.remove();
  await gsap.to([bars.children, cap], { scaleY: 0, opacity: 0, duration: 0.6 });
  bars.remove(); cap.remove();
  vajra.userData.dispose(); g.cast.vajra = null; g.sprites = g.sprites.filter((x) => x !== vajra);
  g.world.haze(0.00022, 0.5);
  g.startClock();
}

// ---------------------------------------------------------------- S2 Saved first guess
export async function s2(g) {
  const { ui, ev, A, stage, audio } = g;
  await ui.transition(async () => {
    const world = await g.lab({ blur: 8, dim: 0.12 });
    g.rig.root.visible = false;
    ui.hideLog(false);
    ui.setMk(null, 'No arm yet');
    if (world) { g.meera(); stage.cut({ pos: [90, 14, 430], look: [-40, -5, 18], fov: 36 }); }
    else { stage.cut({ pos: [-6, 26, 80], look: [0, 6, 0], fov: 30 }); g.addCard(A.meera_34, { h: 120, x: -62, y: -78, z: -70 }); }
  });
  if (g.inWorld) stage.shot({ pos: [60, 10, 380], look: [-40, -5, 18], fov: 34 }, 6, 'sine.inOut');
  else stage.shot({ pos: [-2, 22, 70], look: [0, 6, 0], fov: 30 }, 6, 'sine.inOut');
  await ui.say('Dr Meera', "Before we build anything, your first guess. There's no wrong answer.");
  const labels = shuffle(['More strength', 'More joints', 'Faster motors', 'Thicker metal']);
  const icons = {
    'More strength': 'M4 14c0-4 3-6 6-6l2-3h3l-1 4c3 0 6 2 6 6v3H4z',
    'More joints': 'M5 18a2 2 0 1 0 .01 0M12 11a2 2 0 1 0 .01 0M19 5a2 2 0 1 0 .01 0M6.5 16.5l4-4M13.5 9.5l4-3',
    'Faster motors': 'M4 16a8 8 0 1 1 16 0M12 16l4-5',
    'Thicker metal': 'M4 7h16v3H4zM4 12h16v3H4zM4 17h16v3H4z',
  };
  let pick = null;
  const reason = h('input', { class: 'num', style: 'width:100%;text-align:left;font:700 18px Nunito;padding:0 14px', placeholder: 'Why? (optional, one line)', maxlength: 120, 'aria-label': 'Reason' });
  const lock = h('button', { class: 'btn', disabled: true }, 'Lock it');
  const cards = labels.map((l) => {
    const b = h('button', { class: 'choice', style: 'display:flex;flex-direction:column;align-items:center;gap:10px;padding:18px 10px;font:600 18px Chakra;text-align:center' });
    b.innerHTML = `<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#23284A" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[l]}"/></svg>${l}`;
    b.onclick = () => { pick = l; cards.forEach((c) => c.classList.toggle('sel', c === b)); lock.disabled = false; audio.click(); setTimeout(() => ui.coach(lock, { key: 'lock', text: 'Happy with it? Press Lock it to save your guess.' }), 250); };
    return b;
  });
  const done = signal();
  lock.onclick = () => done.resolve();
  const c = ui.customCard(h('div', { style: 'width:720px' },
    h('h2', {}, 'Navnagar needs Vajrabahu back.'), h('p', {}, 'What should his new arm have most?'),
    h('div', { style: 'display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:18px 0' }, cards),
    h('div', { style: 'display:flex;gap:12px;align-items:center' }, reason, lock)));
  ui.speech.say('Navnagar needs Vajrabahu back. What should his new arm have most?');
  const gl2 = ui.goal('Make your first guess', ['Tap the card you think matters most', 'Press Lock it']);
  setTimeout(() => ui.coach(cards[0], { key: 'card', text: 'Tap the card you think matters most. You can change it before locking.' }), 600);
  cards.forEach((b) => b.addEventListener('click', () => gl2.tick(0)));
  await done;
  audio.good();
  await gsap.to(c.el, { scale: 0.08, x: 560, y: -300, rotate: 12, opacity: 0, duration: 0.7, ease: 'power3.in' });
  c.el.remove();
  ev.data.firstGuess = pick;
  ev.event('first_guess_saved', { card: pick, reason: reason.value.trim(), order: labels });
  ui.addLog('S2 · sealed envelope', 'Your first guess. It opens at the end.', 'need');
  ui.toast("Saved. You'll see it again.");
  await wait(1400);
}

// ---------------------------------------------------------------- S3 Count the joints
const HERO3 = { pos: [-17, 17, 40], look: [4, 9, 0], fov: 30 };
export async function s3(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  preloadArm();   // the human arm for the comparison at the end
  await ui.transition(async () => {
    g.clearSet();
    const world = await g.lab({ blur: 5 });
    rig.setMode('mk4', 8);
    rig.set({ base: 0, shoulder: 35, elbow: -45, grip: 10 });
    ui.setMk('Rig', 'Test rig · 1:10');
    if (world) { g.meera(); g.world.haze(0.0007, 0.01); } else g.addCard(A.meera_34, { h: 120, x: -70, y: -78, z: -80 });
    stage.cut({ pos: [-34, 26, 60], look: [4, 9, 0], fov: 30 });
    g.focus(true);
  });
  stage.shot(HERO3, 2.2);
  const def = ui.customCard(h('div', { style: 'width:330px' }, h('h2', { style: 'font-size:16px;letter-spacing:.08em' }, 'DEGREE OF FREEDOM (DOF)'), h('p', {}, 'Each way a joint can move on its own is one degree of freedom.')));
  def.el.style.cssText += ';left:217px;right:auto;top:250px;';
  await ui.say('Dr Meera', 'This is the test rig: one tenth size, built exactly like your kit.');

  const J = {
    base: { w: () => new THREE.Vector3(0, 1.5, 6), move: async () => { await rig.set({ base: -35 }, 0.6); await rig.set({ base: 35 }, 0.9); await rig.set({ base: 0 }, 0.6); } },
    shoulder: { w: () => rig.shoulderWorld(), move: async () => { await rig.set({ shoulder: 10 }, 0.6); await rig.set({ shoulder: 60 }, 0.8); await rig.set({ shoulder: 35 }, 0.6); } },
    elbow: { w: () => rig.elbow.getWorldPosition(new THREE.Vector3()), move: async () => { await rig.set({ elbow: -90 }, 0.6); await rig.set({ elbow: -10 }, 0.8); await rig.set({ elbow: -45 }, 0.6); } },
    gripper: { w: () => rig.tipWorld(), move: async () => { await rig.set({ grip: 80 }, 0.5); await rig.set({ grip: 0 }, 0.5); await rig.set({ grip: 10 }, 0.4); } },
  };
  const tapped = new Set();
  let gl3 = null;
  const spots = {};
  const animateJoint = async (k) => {
    const v = J[k].w();
    g.closeOn(v, 26, 0.7);
    audio.whirr(2);
    const iv = setInterval(() => audio.whirr(2), 120);
    await J[k].move();
    clearInterval(iv);
    await stage.shot(HERO3, 0.7);
  };
  const busy = { on: false };
  for (const k of Object.keys(J)) {
    spots[k] = ui.hotspot(J[k].w, async () => {
      if (busy.on) return; busy.on = true;
      await animateJoint(k);
      if (!tapped.has(k)) { tapped.add(k); spots[k].done(); ui.toast(`${k[0].toUpperCase() + k.slice(1)} · one movement · 1 DOF`, 1800); if (tapped.size === 4 && gl3) { gl3.tick(0); ui.coach(num, { key: 'count', gesture: 'type', r: 70, text: 'How many joints moved on their own? Type it or use + and −, then press Check.' }); } }
      busy.on = false;
    }, `${k} joint`);
  }
  // Worked example: Dr Meera taps the base.
  await wait(400);
  busy.on = true; await animateJoint('base'); tapped.add('base'); spots.base.done(); busy.on = false;
  await ui.say('Dr Meera', 'The base turns left and right. One movement. One DOF.');
  ui.say('Dr Meera', 'Tap the shoulder, elbow and gripper. Then type the total.', { wait: false });
  gl3 = ui.goal('Count the joints', ['Tap the 3 pulsing rings on the arm', 'Type how many joints move on their own', 'Press Check']);
  ui.coach(spots.shoulder.el, { key: 'ring', r: 40, text: 'Tap a glowing ring. Watch that joint move on its own.' });

  const num = h('input', { class: 'num', inputmode: 'numeric', 'aria-label': 'Total DOF', placeholder: '?' });
  const minus = h('button', { class: 'chip', 'aria-label': 'minus one', onclick: () => { num.value = Math.max(0, (+num.value || 0) - 1); } }, '−');
  const plus = h('button', { class: 'chip', 'aria-label': 'plus one', onclick: () => { num.value = (+num.value || 0) + 1; } }, '+');
  const check = h('button', { class: 'btn' }, 'Check');
  ui.setTray(h('div', { class: 'panelbox' }, h('b', {}, 'Total DOF'), minus, num, plus, check));
  const typed = () => { if (num.value !== '') gl3.tick(1); };
  num.addEventListener('input', typed); minus.addEventListener('click', typed); plus.addEventListener('click', typed);
  ui.tray.classList.add('right');

  g.setHints([
    { text: 'Which parts can move on their own?' },
    { text: 'Look for the rings still pulsing: those joints are not counted yet.', show: () => Object.keys(J).forEach((k) => !tapped.has(k) && rig.glow(k, true)) },
    { text: 'Watch all four move, one after another.', show: async () => { for (const k of Object.keys(J)) await animateJoint(k); } },
  ], async () => { for (const k of Object.keys(J)) await animateJoint(k); num.value = 4; });

  let attempts = 0;
  while (true) {
    await new Promise((r) => (check.onclick = r));
    attempts++;
    const v = +num.value;
    if (v === 4) break;
    audio.soft();
    if (v === 3) Object.keys(J).filter((k) => !tapped.has(k)).forEach((k) => rig.glow(k, true));
    if (v === 3 && tapped.size === 4) ui.toast('Count again: every joint you tapped moved on its own.');
    if (v >= 5) await ui.say('Dr Meera', 'Count movements, not parts. The two gripper fingers move together.');
    if (v < 3) ui.toast('More than that: count every joint that moves on its own.');
    if (await g.fail()) break;
  }
  ['base', 'shoulder', 'elbow', 'gripper'].forEach((k) => rig.glow(k, false));
  ev.event('dof_count', { value: 4, attempts });
  audio.good();
  rig.sweep();
  ui.toast('4 joints, 4 movements, 4 DOF.', 2800);
  ui.addLog('S3 · rig', '4 joints, 4 DOF: base, shoulder, elbow, gripper.', 'ok');
  await wait(2200);
  def.close(); ui.clearTray(); ui.clearPins();
  await twinDOF(g, HERO3);   // the same count on a human arm
}

// ---------------------------------------------------------------- S4 Mk1 field test
const ANAYA = { x: 11.3, y: -4 }; // 12 cm from the shoulder, in the side plane
export async function s4(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  let anayaCard;
  let world = false, meera = null;
  const PLAY = { pos: [-30, 26, 60], look: [6, 6, 0], fov: 30 };
  await ui.transition(async () => {
    g.clearSet();
    rig.setMode('mk1');
    rig.set({ base: 0, shoulder: 30, elbow: 0, grip: 0 });
    ui.setMk('Mk1', '2 DOF · stiff 20 cm beam');
    // Night market: the arm stands on Meera's handcart in the lane; Anaya is trapped by the stall.
    world = await g.lab({ blur: 4 });
    if (world) {
      g.world.haze(0.00022, 0.01); g.mood('street');   // the crane-down hero shot gets the full night street
      g.person('anaya_scared', { pos: [100, -90, -140], height: 92, aspect: 0.56, tint: 0xffd6a8, rim: 0x86c2ff }, 'anaya');
      meera = g.meera();
      stage.cut({ pos: [140, 560, 1150], look: [0, 40, -700], fov: 44 });
    } else {
      g.lab({ blur: 4 });
      g.setPlate(A.s4_mandi || A.lab, { blur: 3, dim: 0.15 });
      stage.cut(PLAY);
    }
    // On the bench, a cut-out of Anaya marks where she is, at the model's scale.
    const p = rig.planeToWorld(ANAYA.x, ANAYA.y);
    anayaCard = g.addCard(A.anaya_crouch || A.anaya_34, { h: 6.5, x: p.x, y: 0, z: 0.5 });
  });
  if (world) {
    // Hero entry: crane down out of the rain onto the lane, find Anaya, then Meera's cart.
    await stage.shot({ pos: [-70, 70, 360], look: [30, -20, -60], fov: 34 }, stage.reduced ? 0.4 : 3.6, 'power2.inOut');
    await stage.shot({ pos: [15, -38, 50], look: [100, -52, -140], fov: 30 }, 1.4, 'power3.inOut');
  }
  await ui.say('Anaya', "Vajrabahu bhaiya! I can't get out!");
  if (world) {
    stage.shot({ pos: [40, 5, 270], look: [-110, -12, 18], fov: 34 }, 1.3, 'power3.inOut');
    await ui.say('Dr Meera', 'The arm on my cart is our only way to her. This cut-out on the bench marks where she is, at the arm’s scale.');
    await stage.shot(PLAY, 1.4, 'power3.inOut');
    g.world.haze(0.0007); g.mood('lab');
  }
  ui.toast('Lab printer: 2 joints ready. The rest takes time.', 3200);
  await g.measure({ cx: 9.5, cy: 11, span: 34 }, 2.2);
  rig.arc(20, -20, 85);
  const pinA = ui.pin('Anaya · 12 cm', () => rig.planeToWorld(ANAYA.x, ANAYA.y + 3.5));
  const pinB = ui.pin('20 cm, always', () => { const a = THREE.MathUtils.degToRad(rig.angles.shoulder); return rig.planeToWorld(10 * Math.cos(a), 10 * Math.sin(a) + 1.6); });
  await ui.say('Dr Meera', 'Mk1 is two joints and one stiff 20 cm beam. Reach her.');

  // Drive: every try leaves a ghost path; the clock counts only while the arm moves.
  let active = 0, lastMove = 0, path = [], tries = 0, lastBase = 0, lastShoulder = 0, combined = false;
  const timer = h('span', { class: 'mono', style: 'min-width:150px;visibility:hidden' }, '0 tries');   // appears after the first try
  let sure = null, nudgeT, gl4 = null, best = 99, recordSaid = false;
  const nudge = (line) => { ui.say('Dr Meera', line, { wait: false }); clearTimeout(nudgeT); nudgeT = setTimeout(() => ui.hush(), 5000); };
  const sureBtn = h('button', { class: 'btn ghost', style: 'height:40px;font-size:15px;white-space:nowrap;padding:0 16px;visibility:hidden', onclick: () => sure && sure() }, "It can't reach her");
  const status = h('div', { class: 'mono', style: 'font-size:15px;min-height:18px;white-space:nowrap' }, 'TIP → ANAYA  --.- cm');
  const commit = () => {
    if (path.length > 2) {
      rig.ghostFrom(path); tries++;
      if (tries === 1) gsap.to(pinB.el, { opacity: 0, duration: 0.5 });
      status.textContent = `TRY ${tries}: MISSED BY ${best.toFixed(1)} cm`;
      if (tries >= 3) gl4.tick(1);
      gsap.fromTo(status, { color: '#ff7a5c' }, { color: '#6dffd9', duration: 1.2 });
      if (tries === 3) nudge('Try turning and lifting at the same time.');
      if (tries === 5) nudge('Look at your ghost paths. Do any of them come closer than 20 cm?');
      if (tries >= 4 || active >= 25) sureBtn.style.visibility = 'visible';
    }
    path = [];
  };
  const moved = (which) => {
    const now = performance.now();
    if (which === 'base') lastBase = now; else lastShoulder = now;
    if (Math.abs(lastBase - lastShoulder) < 600 && !combined) { combined = true; ev.event('tool_used_unprompted', { combined_joints: true }); }
    lastMove = now;
    path.push(rig.tipWorld());
    box.classList.remove('coach'); gl4 && gl4.tick(0);
    // Distance from the 20 cm beam end to Anaya, including any base turn out of the side plane.
    const tp = rig.tipPlanar(), yaw = THREE.MathUtils.degToRad(rig.angles.base);
    const d = Math.hypot(tp.x * Math.cos(yaw) - ANAYA.x, tp.y - ANAYA.y, tp.x * Math.sin(yaw));
    if (d < best - 0.25 && best < 98) gsap.fromTo(status, { scale: 1.08, color: '#ffd35a' }, { scale: 1, color: '#6dffd9', duration: 0.5, transformOrigin: '0 50%' });
    best = Math.min(best, d);
    if (best < 8.4 && !recordSaid) { recordSaid = true; audio.chime(0.2); nudge(`${best.toFixed(1)} cm: the closest Mk1 can ever get. Why can’t it get closer?`); }
    status.textContent = `TIP → ANAYA ${d.toFixed(1)} cm · BEST ${best.toFixed(1)}`;
    audio.whirr(1.5);
    clearTimeout(moved.t); moved.t = setTimeout(commit, 700);
  };
  const base = g.slider('Base (turn)', { min: -90, max: 90, value: 0, keys: 'a/d', onInput: (v) => { rig.set({ base: v }); moved('base'); } });
  const sh = g.slider('Shoulder (lift)', { min: -20, max: 85, value: 30, keys: 's/w', onInput: (v) => { rig.set({ shoulder: v }); moved('shoulder'); } });
  const box = h('div', { class: 'panelbox coach' }, base.el, sh.el, h('div', { style: 'display:flex;flex-direction:column;gap:6px;align-items:flex-start;min-width:230px' }, timer, status, sureBtn));
  ui.setTray(box);
  ui.hush();
  gl4 = ui.goal('Touch Anaya with the arm’s orange tip', ['Push the 2 levers to swing the arm (or keys A/D, W/S)', 'Try to reach her. Watch the distance.', 'Sure it can’t? Press “It can’t reach her”']);
  const target = ui.marker(() => rig.planeToWorld(ANAYA.x, ANAYA.y + 2));
  setTimeout(() => ui.coach(base.el.querySelector('input'), { key: 'lever', gesture: 'drag', dx: 90, r: 60, text: 'Drag a lever to move that joint. Each lever is one joint. Keys A/D and W/S work too.' }), 500);
  const t0 = performance.now();
  await new Promise((res) => {
    sure = () => { ev.event('mk1_gave_up_reasoned', { tries, active: Math.round(active) }); res(); };
    const loop = () => {
      const now = performance.now();
      if (now - lastMove < 1000) active += 1 / 60;
      const s = Math.min(60, Math.floor(active));
      timer.textContent = `${tries} ${tries === 1 ? 'try' : 'tries'}`; if (tries) timer.style.visibility = 'visible';
      if (active >= 25 && sureBtn.style.visibility !== 'visible') sureBtn.style.visibility = 'visible';
      if (active >= CONFIG.s4.activeSeconds || now - t0 > 150000) return res();
      requestAnimationFrame(loop);
    };
    loop();
  });
  commit();
  clearTimeout(nudgeT);
  target.remove();
  ui.clearTray();
  ev.event('mk1_attempts', { count: tries });
  // A vendor pulls Anaya clear; she is safe.
  ui.toast('A vendor pulls Anaya clear. She is safe.', 3000);
  gsap.to(anayaCard.position, { x: anayaCard.position.x + 30, duration: 1.6, ease: 'power2.in', onUpdate: () => stage.invalidate() });
  await wait(900);
  pinA.remove();
  rig.set({ shoulder: 40 }, 1.0);
  await ui.say('Vajrabahu', "It moves. It just can't get there.");
  ui.addLog('S4 · Mk1', `Tip stays on a 20 cm arc. Missed Anaya (${tries} tries).`, 'warn');
  pinB.remove();
}

// ---------------------------------------------------------------- S5 Why it missed
export async function s5(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  // After the miss: Vajrabahu in the rain by the cart, in the night world (no painted panel).
  await g.lab({ blur: 4 });
  g.rig.root.visible = true; g.bench.visible = true;
  const vaj = g.person('vajra_34', { cols: 1, rows: 1, frames: 1, pos: [-45, -90, -330], height: 182, aspect: 0.36, tint: 0x9a9cba, rim: 0x86c2ff }, 'vajra');
  if (vaj) vaj.visible = true;
  stage.cut({ pos: [75, -62, 40], look: [-45, 5, -330], fov: 31 });
  stage.shot({ pos: [45, -66, -40], look: [-45, 12, -330], fov: 29 }, 6, 'sine.inOut');
  await ui.say('Vajrabahu', "I couldn't reach her. That's what scares me now. Not the machine.");
  const replies = ['The arm failed, not you.', 'Then we make sure it can reach.', "She's safe. Let's find out why."];
  const answers = ["Then let's find out exactly how it failed.", "Good. That's all I'm asking.", 'She is. Next time, I want it to be me.'];
  const pick = signal();
  const box = h('div', { style: 'position:absolute;right:40px;bottom:90px;z-index:6;display:grid;gap:10px;width:420px' },
    replies.map((r, i) => h('button', { class: 'choice', onclick: () => { audio.click(); pick.resolve(i); } }, r)));
  ui.overlay.append(box);
  gsap.fromTo(box.children, { x: 30, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.1, duration: 0.4 });
  const i = await pick;
  box.remove();
  ev.event('empathy_reply', { choice: replies[i] });
  await ui.say('Vajrabahu', answers[i]);
  await ui.say('Vajrabahu', 'Whatever you build, it has to hold a child without hurting her.');
  ui.addLog('His need', 'Hold a child without hurting her.', 'need');
  if (vaj) vaj.visible = false;

  // Diagnosis: the ghost paths replay in side view.
  g.measure({ cx: 9.5, cy: 11, span: 34 }, 0.01);
  rig.set({ shoulder: -15 }); await rig.set({ shoulder: 80 }, 2.2); rig.set({ shoulder: 35 }, 0.8);
  const s1 = h('select', { 'aria-label': 'distance' }, ['choose', '20 cm', 'too weak', 'too slow'].map((o) => h('option', {}, o)));
  const s2 = h('select', { 'aria-label': 'where' }, ['choose', 'closer', 'heavier', 'higher'].map((o) => h('option', {}, o)));
  const check = h('button', { class: 'btn', style: 'margin-left:12px' }, 'Check');
  const builder = h('div', { class: 'panelbox builder', style: 'max-width:1040px' }, h('div', {}, 'Mk1 missed because its tip is always ', s1, ' from the shoulder, so it can’t reach anything ', s2, '.'), check);
  ui.setTray(builder);
  ui.speech.say('Mk1 missed because its tip is always blank from the shoulder, so it can’t reach anything blank.');
  const gl5 = ui.goal('Explain why Mk1 missed', ['Pick a word for each blank', 'Press Check']);
  const filled = () => gl5.mark(0, s1.value !== 'choose' && s2.value !== 'choose');
  s1.addEventListener('change', filled); s2.addEventListener('change', filled);
  const arcPin = ui.pin('radius ?', () => rig.planeToWorld(14, 15));
  g.setHints([
    { text: 'Look at where every ghost path ends.' },
    { text: 'The radius of the dashed arc is now labelled.', show: () => arcPin.set('radius 20 cm', 'warn') },
    { text: 'Watch what an elbow does to the tip.', show: async () => { rig.setMode('mk2', 10); await rig.set({ elbow: -80 }, 1); await rig.set({ elbow: 0 }, 1); rig.setMode('mk1'); } },
  ], async () => { s1.value = '20 cm'; s2.value = 'closer'; });
  let attempts = 0;
  while (true) {
    await new Promise((r) => (check.onclick = r));
    attempts++;
    if (s1.value === '20 cm' && s2.value === 'closer') break;
    audio.soft();
    if (s1.value === 'too weak' || s1.value === 'too slow') {
      ui.toast('Full power. Same arc.', 2600);
      await rig.set({ shoulder: -15 }, 0.5); await rig.set({ shoulder: 80 }, 0.9); await rig.set({ shoulder: 35 }, 0.5);
    } else ui.toast('Look at the arc again.');
    s1.value = 'choose'; s2.value = 'choose';
    if (await g.fail()) break;
  }
  ev.event('cause_named', { slots: ['20 cm', 'closer'], attempts });
  audio.good();
  rig.overlays.children.forEach((o) => o.material && o.material.color && o.material.color.set(0x1fa898));
  stage.invalidate();
  arcPin.remove();
  ui.clearTray();
  await ui.say('Dr Meera', 'A bend would change that.');
  ui.addLog('S5 · cause', 'Tip is always 20 cm away, so it can’t reach closer.', 'note');
}

// ---------------------------------------------------------------- S6 Add the elbow: Mk2
const INHALER = { x: 5.2, y: -3 }; // 6 cm from the shoulder
export async function s6(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  let inh;
  await ui.transition(() => {
    g.clearSet();
    g.lab({ blur: 4 });
    g.setPlate(A.s4_mandi || A.lab, { blur: 4, dim: 0.15 });
    rig.setMode('mk2', 16);
    rig.set({ base: 0, shoulder: 40, elbow: -30, grip: 0 });
    ui.setMk('Mk1', '+ elbow · 3 DOF');
    const pa = rig.planeToWorld(ANAYA.x, ANAYA.y);
    g.addCard(A.anaya_crouch || A.anaya_34, { h: 6.5, x: pa.x, y: 0, z: 0.5 });
    const pi = rig.planeToWorld(INHALER.x, INHALER.y);
    const shelf = block(3, pi.y - 0.2, 3, 0xc9a477); shelf.position.set(pi.x, (pi.y - 0.2) / 2, 1);
    inh = inhaler(); inh.position.set(pi.x, pi.y - 0.2, 1); inh.rotation.z = 0.3;
    g.set.add(shelf, inh);
    g.measure({ cx: 8, cy: 9, span: 34 }, 0.01);
  });
  const ringFor = (e) => { const r = reach(e, 20 - e); rig.ring(r.inner, r.outer); return r; };
  ringFor(16);
  const pinA = ui.pin('Anaya · 12 cm', () => rig.planeToWorld(ANAYA.x + 1, ANAYA.y + 7.5));
  const pinI = ui.pin('Inhaler · 6 cm', () => rig.planeToWorld(INHALER.x - 1.5, INHALER.y - 4.2));
  await ui.say('Dr Meera', "The printer's done. Here's an elbow. Slide it along the beam and watch the ring.");
  await ui.say('Dr Meera', 'At 16 cm the ring covers 12 to 20. Anaya, yes. Her inhaler, no.');
  pinI.set('⚠ Inhaler: outside', 'warn');

  let elbowAt = 16, attempts = 0, got = { a: false, i: false };
  const inRing = (p, e) => { const d = Math.hypot(p.x, p.y), r = reach(e, 20 - e); return d >= r.inner - 0.3 && d <= r.outer + 0.3; };
  let sweet = false, sweetTw = null, gl6 = null;
  const refresh = () => {
    const both = inRing(INHALER, elbowAt) && inRing(ANAYA, elbowAt);
    if (gl6) { gl6.mark(0, both); gl6.mark(1, got.a && got.i); }
    const ring = rig._ring;
    if (ring) {
      if (both && !sweet) { audio.chime(0.25); stage.shake(0.15, 0.3); }
      ring.material.color.set(both ? 0xffc83d : 0x1fa898);
      if (both && !sweetTw) sweetTw = gsap.to(ring.material, { opacity: 0.5, duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut', onUpdate: () => stage.invalidate() });
      if (!both && sweetTw) { sweetTw.kill(); sweetTw = null; ring.material.opacity = 0.34; }
      stage.invalidate();
    }
    sweet = both;
    pinI.set(inRing(INHALER, elbowAt) ? (got.i ? '✓ Inhaler' : 'Inhaler · 6 cm') : '⚠ Inhaler: outside', inRing(INHALER, elbowAt) ? (got.i ? 'ok' : '') : 'warn');
    pinA.set(got.a ? '✓ Anaya' : 'Anaya · 12 cm', got.a ? 'ok' : '');
  };
  const setElbow = (v) => { elbowAt = v; rig.setMode('mk2', v); ringFor(v); got = { a: false, i: false }; refresh(); audio.click(); };
  const place = g.slider('Elbow position', { min: 4, max: 16, step: 2, value: 16, unit: ' cm', onInput: (v) => setElbow(v) });
  // The elbow itself is a handle: drag it along the arm (the lever does the same thing).
  const app = document.querySelector('#app');
  const grab = h('button', { class: 'grab', 'aria-label': 'Elbow: drag along the arm, or use arrow keys' }, h('span', {}, 'DRAG'));
  ui.pins.append(grab);
  setTimeout(() => ui.coach(grab, { key: 'grab', gesture: 'drag', dx: -70, dy: 30, r: 46, text: 'Drag the elbow along the beam to choose where it bends.' }), 1200);
  const grabPin = { el: grab, getWorld: () => rig.elbow.getWorldPosition(new THREE.Vector3()), center: true };
  ui.pinned.push(grabPin);
  let dragging = false;
  const moveTo = (v) => { v = Math.max(4, Math.min(16, v)); if (v !== elbowAt) { place.set(v); setElbow(v); grab.querySelector('span').textContent = `${v} cm`; } };
  grab.addEventListener('pointerdown', (e) => { dragging = true; grab.setPointerCapture(e.pointerId); grab.classList.add('on'); });
  grab.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const r = app.getBoundingClientRect(), k = app.offsetWidth / r.width, px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k;
    const th = THREE.MathUtils.degToRad(rig.angles.shoulder);
    const S = stage.toScreen(rig.shoulderWorld()), E = stage.toScreen(rig.planeToWorld(20 * Math.cos(th), 20 * Math.sin(th)));
    const vx = E.x - S.x, vy = E.y - S.y, t = ((px - S.x) * vx + (py - S.y) * vy) / (vx * vx + vy * vy);
    moveTo(Math.round((t * 20) / 2) * 2);
  });
  const endDrag = () => { dragging = false; grab.classList.remove('on'); };
  grab.addEventListener('pointerup', endDrag); grab.addEventListener('pointercancel', endDrag);
  grab.addEventListener('keydown', (e) => {
    const d = ['ArrowRight', 'ArrowUp'].includes(e.key) ? 2 : ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -2 : 0;
    if (d) { e.preventDefault(); moveTo(elbowAt + d); }
  });
  const touch = () => {
    const tip = rig.tipWorld();
    const near = (p) => tip.distanceTo(rig.planeToWorld(p.x, p.y)) < 1.9;
    if (near(ANAYA) && !got.a) { got.a = true; audio.good(); }
    if (near(INHALER) && !got.i) { got.i = true; audio.good(); }
    refresh();
  };
  const sh = g.slider('Shoulder', { min: -40, max: 90, value: 40, keys: 's/w', onInput: (v) => { rig.set({ shoulder: v }); audio.whirr(); touch(); } });
  const el = g.slider('Elbow bend', { min: -160, max: 160, value: -30, keys: 'k/i', onInput: (v) => { rig.set({ elbow: v }); audio.whirr(); touch(); } });
  const test = h('button', { class: 'btn' }, 'Test reach');
  gl6 = ui.goal('Reach Anaya AND her inhaler', ['Drag the elbow along the arm until both sit inside the ring', 'Use Shoulder and Elbow bend to touch each one', 'Press Test reach']);
  const tA = ui.marker(() => rig.planeToWorld(ANAYA.x, ANAYA.y + 2)), tI = ui.marker(() => rig.planeToWorld(INHALER.x, INHALER.y));
  ui.setTray(h('div', { class: 'panelbox', style: 'gap:18px' }, place.el, sh.el, el.el), test);

  g.setHints([
    { text: 'Which target is outside the shaded ring?' },
    { text: "What happens to the ring's hole as the elbow moves toward the middle?" },
    { text: 'Watch the worked example again, with the hole size labelled.', show: async () => {
      for (const v of [16, 12, 8]) { place.set(v); elbowAt = v; rig.setMode('mk2', v); const r = ringFor(v); ui.toast(`Elbow at ${v} cm · hole ${r.inner} cm`, 1400); await wait(1500); }
    } },
  ], async () => {
    place.set(8); elbowAt = 8; rig.setMode('mk2', 8); ringFor(8);
    for (const p of [INHALER, ANAYA]) { const s = ik(8, 12, p.x, p.y); await rig.set({ shoulder: s.shoulder, elbow: s.elbow }, 1.2); touch(); await wait(400); }
  });

  let retried = false;
  while (true) {
    await new Promise((r) => (test.onclick = r));
    attempts++;
    ev.event('elbow_position', { cm: elbowAt, attempts });
    if (attempts > 1 && !retried) { retried = true; ev.event('retry_unprompted'); }
    const ok = CONFIG.s6.pass.includes(elbowAt);
    if (ok && got.a && got.i) break;
    audio.soft();
    if (!ok) { ui.addLog(`S6 · elbow ${elbowAt}`, `Ring ${reach(elbowAt, 20 - elbowAt).inner}–20 cm. Inhaler outside the ring.`, 'warn'); ui.toast('The inhaler sits outside the ring.'); }
    else ui.toast(got.a ? 'Now touch the inhaler too.' : got.i ? 'Now reach Anaya too.' : 'Drive the tip onto both targets.');
    if (await g.fail()) break;
  }
  tA.remove(); tI.remove(); grab.remove(); ui.pinned = ui.pinned.filter((p) => p !== grabPin);
  if (sweetTw) sweetTw.kill();
  ev.event('mk2_reach_success', { cm: elbowAt });
  ui.addLog(`S6 · elbow ${elbowAt}`, `Ring ${reach(elbowAt, 20 - elbowAt).inner}–20 cm. Both reached.`, 'ok');
  ui.clearTray();
  rig.hideRing(); pinA.remove(); pinI.remove();
  await g.ceremony('elbow');
  rig.sweep();
  await ui.levelUp('Mk2');
  ui.setMk('Mk2', '3 DOF · jointed');
  await ui.say('Vajrabahu', "That bend. That's what I had.");
  ui.toast('The kit uses 8 cm.', 2600);
  await wait(1600);
  await twinReach(g);   // where a human elbow sits, and which way it bends
}
