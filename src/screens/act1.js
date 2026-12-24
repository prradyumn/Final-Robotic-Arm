// S1–S6: the loss, the first guess, the joints, Mk1's miss, the empathy beat, the elbow.
import * as THREE from 'three';
import gsap from 'gsap';
import { CONFIG, reach } from '../config.js';
import { h } from '../core/ui.js';
import { VOICE } from '../core/audio.js';
import { wait, shuffle, ik, signal, inhaler, block, fallenStall } from './common.js';
import { lohdaityaEntry, preloadEntry } from '../core/entry.js';
import { lohPowerUp } from '../core/lohpower.js';
import { flashback, heroBeat } from '../core/herobeat.js';
import { twinDOF, compareDOF, twinReach, twinElbowIntro, preloadArm } from './twin.js';
import { quiet, breathe, MEERA_EYE } from '../core/beats.js';

const layered = (A, base, clean, fig, anim, extra = {}) =>
  A[clean] && A[fig] ? [{ img: A[clean], depth: 0.25 }, { img: A[fig], depth: 0.9, anim, ...extra }] : [{ img: A[base], depth: 0.3, anim: 'breathe' }];

// ---------------------------------------------------------------- S1 Hook
export async function s1(g) {
  const { ui, A, audio, ev, stage, speech } = g;
  ui.showHud(false); ui.hideLog(true);
  audio.rain(true);
  // Cold open, all in-engine: the rain-soaked mandi at night, Lohdaitya in the fog, Vajrabahu in the lane.
  const bars = h('div', { class: 'cine', style: 'pointer-events:none' }, h('i'), h('i'));
  const cap = h('div', { class: 'cine-cap', style: 'pointer-events:none' });
  ui.overlay.prepend(bars, cap);
  // A caption with a recorded line (VOICE) is narrated too: the bridge memory and his arm (Draft 16).
  const caption = (t) => {
    cap.textContent = t; gsap.fromTo(cap, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.8 });
    if (t && VOICE[t] && speech.enabled) { speech.say(t); audio.duckMusic(4); audio.duckRain(0.45, 3.5); }
  };
  const skip = h('button', { class: 'pill cine-skip' }, 'Skip');
  ui.overlay.append(skip);
  let skipped = false; const sk = signal();
  skip.onclick = () => { skipped = true; speech.stop(); sk.resolve(); };
  const beat = (p) => Promise.race([p, sk]);

  preloadEntry(g);   // Lohdaitya starts downloading with the street, not after it
  // If the street can't load (network), the painted plate stands in so the opening is never an empty screen.
  if (!(await g.enterWorld('mandi'))) g.setPlate(A.s1_lohdaitya || A.s4_mandi);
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
  // He powers up: red lines burn up his body, the armour seals, the eye ignites, a threat scan (core/lohpower.js).
  let powered = false;
  if (!skipped && loh && loh.robot) powered = await lohPowerUp(g, loh.robot, beat);
  if (!skipped) {
    // Who is this? One line each, before anything else is asked of the student (the threat scan already named him).
    if (!powered) await beat(ui.nameCard('LOHDAITYA', 'A giant demolition robot', 2600));
    setTimeout(() => { audio.drum(); stage.shake(0.8, 0.5); }, 1200);
    await beat(ui.say('Meera', "Lohdaitya's been hacked. It's walking to the old city."));
    await beat(ui.say('Meera', "And Vajrabahu, our protector, can't stop it this time."));
  }
  // The memory of the bridge, then the present: his dead arm, Lohdaitya looming over the lane (core/herobeat.js).
  let hero = null;
  if (!skipped) {
    const out = await flashback(g, beat, caption);
    vajra.visible = true;
    hero = heroBeat(g, { robot: loh && loh.robot, vajra, caption });
    if (out) out();
    ui.nameCard('VAJRABAHU', 'Navnagar’s protector', 3000);
    if (!skipped) await hero.play(beat);
  }
  if (skipped) {
    vajra.visible = true;
    hero = hero || heroBeat(g, { robot: loh && loh.robot, vajra, caption });
    hero.settle();
  }
  skip.remove();
  caption('');
  // Who he is to the city, and why the arm is needed tonight (review #2): before any task.
  if (!skipped) {
    await ui.say('Vajrabahu', 'Twenty years I kept Navnagar safe. Tonight I can’t even lift a stone.');
    await ui.say('Meera', 'Lohdaitya is thirty kilometres from the old city. Without Vajrabahu, nobody can stop it.');
  }
  await ui.say('Vajrabahu', 'Engineer. Build me an arm.');
  // Meet Meera at her cart: who she is, what he needs, and the student's job.
  await ui.transition(() => {
    if (hero) hero.stop();
    if (loh) loh.end();      // the landed giant and his crater go; the standing billboard takes over
    g.world.lohShow(true);
    g.world.setThreat(30);
    vajra.visible = false;
    g.meera();
    stage.cut(MEERA_EYE);   // camera grammar: Meera at her eye level
  });
  stage.shot({ pos: [48, 48, 360], look: [-72, 34, 18], fov: 33 }, 9, 'sine.inOut');
  await gsap.to([bars.children, cap], { scaleY: 0, opacity: 0, duration: 0.6 });
  bars.remove(); cap.remove();
  ui.nameCard('MEERA', 'Robotics engineer · Vajrabahu’s friend', 4200);
  await ui.say('Meera', "I'm Meera, an engineer. I build arms for people who've lost theirs.");
  await ui.say('Meera', "We'll build him a robotic arm he can wear. It must reach far and near, lift safely and hold a child gently.");
  await ui.say('Meera', "You're the engineer. We test small versions on my bench first. Then he wears the real one.");
  ui.showHud(true); ui.setDistance(30);
  audio.drum();
  await ui.missionCard('Mk1', "I'll build it");
  ev.event('mission_started');
  audio.rain(false);
  vajra.userData.dispose(); g.cast.vajra = null; g.sprites = g.sprites.filter((x) => x !== vajra);
  g.world.haze(0.00022, 0.5);
  g.startClock();
}

// ---------------------------------------------------------------- S2 Saved first guess
export async function s2(g) {
  const { ui, ev, A, stage, audio } = g;
  setTimeout(preloadArm, 1500);   // your arm (S3's first page) downloads while S2 plays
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
  await ui.say('Meera', "Before we build anything, your first guess. There's no wrong answer.");
  const labels = shuffle(['More strength', 'More joints', 'Faster motors', 'Thicker metal']);
  const icons = {
    'More strength': 'M4 14c0-4 3-6 6-6l2-3h3l-1 4c3 0 6 2 6 6v3H4z',
    'More joints': 'M5 18a2 2 0 1 0 .01 0M12 11a2 2 0 1 0 .01 0M19 5a2 2 0 1 0 .01 0M6.5 16.5l4-4M13.5 9.5l4-3',
    'Faster motors': 'M4 16a8 8 0 1 1 16 0M12 16l4-5',
    'Thicker metal': 'M4 7h16v3H4zM4 12h16v3H4zM4 17h16v3H4z',
  };
  let pick = null;
  const reason = h('input', { class: 'num', style: 'width:100%;text-align:left;font:700 18px Poppins;padding:0 14px', placeholder: 'Why? (optional, one line)', maxlength: 120, 'aria-label': 'Reason' });
  const lock = h('button', { class: 'btn', disabled: true }, 'Lock it');
  const cards = labels.map((l) => {
    // SKAI icon card (skai.css .choice.icon): an amber line icon on the navy card, the label in white.
    const b = h('button', { class: 'choice icon' });
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[l]}"/></svg><span>${l}</span>`;
    b.onclick = () => { pick = l; cards.forEach((c) => c.classList.toggle('sel', c === b)); lock.disabled = false; audio.click(); setTimeout(() => ui.coach(lock, { key: 'lock', text: 'Happy with it? Press Lock it to save your guess.' }), 250); };
    return b;
  });
  const done = signal();
  lock.onclick = () => done.resolve();
  const c = ui.customCard(h('div', { style: 'width:720px' },
    h('h2', {}, 'Navnagar needs Vajrabahu back.'), h('p', {}, 'What should his new arm have most?'),
    h('div', { style: 'display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:18px 0' }, cards),
    h('div', { style: 'display:flex;gap:12px;align-items:center' }, reason, lock)));
  // the question is read aloud by the reader once it is on screen (reader.js)
  const gl2 = ui.goal('Make your first guess', ['Tap the card you think matters most', 'Press Lock it']);
  // No coach on a card: it put a hand on one answer of a guess with no wrong answer and dimmed the other three.
  // The nudge rings all four together if nobody taps (a question never gets a hand).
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
  preloadArm();
  // Page 1: your own arm first (twin.js). The bench and the rig wait, out of sight.
  await ui.transition(async () => {
    g.clearSet();
    const world = await g.lab({ blur: 5 });
    rig.setMode('mk4', 8);
    rig.set({ base: 0, shoulder: 35, elbow: -45, grip: 10 });
    rig.root.visible = false;
    ui.setMk(null, 'Your arm first');
    if (world) { g.meera(); g.world.haze(0.0007, 0.01); } else g.addCard(A.meera_34, { h: 120, x: -70, y: -78, z: -80 });
    stage.cut({ pos: [-34, 26, 60], look: [4, 9, 0], fov: 30 });
    g.focus(true);
  });
  // Page 2: the robot copies it, one motor for each way to move. A match cut: your arm dissolves into the robot's.
  const showRig = () => { rig.root.visible = true; ui.setMk('Rig', 'Bench model'); };
  const human = await twinDOF(g, { prep: showRig });
  if (human) {
    stage.shot(HERO3, 2.4, 'power2.inOut'); rig.set({ shoulder: 35, elbow: -45 }, 1.6);
    // Focus pull: the street (and Meera) start sharp, then go soft as the camera settles on the arm.
    if (g.inWorld) { g.world.blur(0, 0); gsap.delayedCall(0.6, () => g.world.blur(2, 1.8)); }
  }
  else { await ui.transition(() => { showRig(); stage.cut({ pos: [-34, 26, 60], look: [4, 9, 0], fov: 30 }); }); stage.shot(HERO3, 2.2); }
  // Without the human arm (it failed to load), DOF still needs its definition before the count.
  const def = human ? null : ui.customCard(h('div', { style: 'width:360px' }, h('h2', { style: 'font-size:18px;letter-spacing:.06em' }, 'DEGREE OF FREEDOM'), h('p', {}, 'Each way a joint can move on its own is one degree of freedom.')), { read: false });
  if (def) def.el.style.cssText += ';left:230px;right:auto;top:250px;';
  await ui.say('Meera', 'This is the model arm, built exactly like your kit.', { focus: () => rig.shoulderWorld() });
  await ui.say('Meera', "Your kit is the small arm you'll build in class. Each joint has its own motor.", { focus: () => rig.shoulderWorld() });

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
      if (!tapped.has(k)) { tapped.add(k); spots[k].done(); ui.toast(`${k[0].toUpperCase() + k.slice(1)} · 1 way to move · 1 degree of freedom`, 1800); if (tapped.size === 4 && gl3) { gl3.tick(0); showTotal(); } }
      busy.on = false;
    }, `${k} joint`);
  }
  // Worked example: Meera shows what the base does, but nothing is counted for you. All four rings keep pulsing
  // until you tap them yourself (Prady, 24 Dec: the base looked already done).
  await wait(400);
  busy.on = true; await animateJoint('base'); busy.on = false;
  await ui.say('Meera', 'The base turns left and right. One movement. One degree of freedom.', { focus: J.base.w });
  ui.say('Meera', 'Your turn. Tap all four rings, base to gripper. Then type the total.', { wait: false, focus: [J.base.w, J.shoulder.w, J.elbow.w, J.gripper.w] });
  gl3 = ui.goal('Count the joints', ['Tap the 4 pulsing rings on the arm', 'Type how many ways the model arm can move', 'Press Check']);
  ui.coach(spots.base.el, { key: 'ring', r: 40, text: 'Tap a glowing ring. Watch that joint move on its own.' });

  const num = h('input', { class: 'num', inputmode: 'numeric', 'aria-label': 'Total degrees of freedom', placeholder: '?' });
  const minus = h('button', { class: 'chip', 'aria-label': 'minus one', onclick: () => { num.value = Math.max(0, (+num.value || 0) - 1); } }, '−');
  const plus = h('button', { class: 'chip', 'aria-label': 'plus one', onclick: () => { num.value = (+num.value || 0) + 1; } }, '+');
  const check = h('button', { class: 'btn' }, 'Check');
  const typed = () => { if (num.value !== '') gl3.tick(1); };
  num.addEventListener('input', typed); minus.addEventListener('click', typed); plus.addEventListener('click', typed);
  // The total is only asked once every joint has moved: one task at a time.
  let totalShown = false;
  function showTotal() {
    if (totalShown) return; totalShown = true;
    ui.setTray(h('div', { class: 'panelbox' }, h('b', {}, 'Degrees of freedom'), minus, num, plus, check));
    ui.tray.classList.add('right');
    ui.coach(num, { key: 'count', gesture: 'type', r: 70, text: 'How many ways can the model arm move? Type it or use + and −, then press Check.' });
  }

  g.setHints([
    { text: 'Which parts can move on their own?' },
    { text: 'Look for the rings still pulsing: those joints are not counted yet.', show: () => Object.keys(J).forEach((k) => !tapped.has(k) && rig.glow(k, true)) },
    { text: 'Watch all four move, one after another.', show: async () => { for (const k of Object.keys(J)) await animateJoint(k); } },
  ], async () => { for (const k of Object.keys(J)) { await animateJoint(k); if (!tapped.has(k)) { tapped.add(k); spots[k].done(); } } gl3.tick(0); showTotal(); num.value = 4; });

  let attempts = 0;
  while (true) {
    await new Promise((r) => (check.onclick = r));
    attempts++;
    const v = +num.value;
    if (v === 4) break;
    audio.soft();
    if (v === 3) Object.keys(J).filter((k) => !tapped.has(k)).forEach((k) => rig.glow(k, true));
    if (v === 3 && tapped.size === 4) ui.toast('Count again: every joint you tapped moved on its own.');
    if (v >= 5) await ui.say('Meera', 'Count movements, not parts. The two gripper fingers move together.');
    if (v < 3) ui.toast('More than that: count every joint that moves on its own.');
    if (await g.fail()) break;
  }
  ['base', 'shoulder', 'elbow', 'gripper'].forEach((k) => rig.glow(k, false));
  ev.event('dof_count', { value: 4, attempts });
  audio.good();
  rig.sweep();
  ui.toast('4 joints, 4 movements, 4 degrees of freedom.', 2800);
  ui.addLog('S3 · model arm', '4 joints, 4 degrees of freedom: base, shoulder, elbow, gripper.', 'ok');
  await wait(2200);
  if (def) def.close();
  ui.clearTray(); ui.clearPins();
  ui.goal(null);
  if (human) await compareDOF(g);   // your 7 beside its 4
}

// ---------------------------------------------------------------- S4 Mk1 field test
// Meet Mk1 (Prady, 24 Dec: "explain it when we introduce it"): what it is and what each lever does, shown on the
// arm one joint at a time. It says nothing about why it will miss: that stays the student's discovery in S5.
async function meetMk1(g) {
  const { ui, rig, audio, stage } = g;
  ui.nameCard('MK1', 'Version 1 · a scrap pipe on a bicycle sprocket', 4600);
  await ui.say('Meera', 'This is Mk1: a scrap pipe on a bicycle sprocket. Only two joints are ready tonight.', { focus: () => rig.planeToWorld(9, 3) });
  const glow = (j, on) => { try { rig.glow(j, on); } catch (e) { /* a look without that part */ } stage.invalidate(); };
  const line = ui.say('Meera', 'The base turns it left and right. The shoulder lifts it up and down. Only the orange tip can touch her.', { focus: () => rig.planeToWorld(0, -4.5) });
  const pins = [];
  const show = async () => {
    const red = stage.reduced ? 0.01 : 1;
    pins.push(ui.pin('Base · turns', () => rig.planeToWorld(0, -4.8))); glow('base', true);
    audio.whirr(1.2); await rig.set({ base: 40 }, 0.8 * red); await rig.set({ base: -40 }, 1.1 * red); await rig.set({ base: 0 }, 0.7 * red);
    glow('base', false);
    pins.push(ui.pin('Shoulder · lifts', () => rig.planeToWorld(-1.5, 2.4))); glow('shoulder', true);
    audio.whirr(1.2); await rig.set({ shoulder: 62 }, 0.9 * red); await rig.set({ shoulder: 30 }, 0.9 * red);
    glow('shoulder', false);
    pins.push(ui.pin('Orange tip · this touches', () => rig.tipWorld().add(new THREE.Vector3(0, 1.8, 0)), 'ok'));
    const m = ui.marker(() => rig.tipWorld());
    await wait(2200); m.remove();
  };
  await Promise.all([line, show()]);
  pins.forEach((p) => p.remove());
}
const ANAYA = { x: 11.3, y: -4 }; // 12 cm from the shoulder, in the side plane
export async function s4(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  let anayaCard, stallSt = null;
  let world = false, meera = null;
  const PLAY = { pos: [-30, 26, 60], look: [6, 6, 0], fov: 30 };
  await ui.transition(async () => {
    g.clearSet();
    rig.setMode('mk1');
    rig.set({ base: 0, shoulder: 30, elbow: 0, grip: 0 });
    ui.setMk('Mk1', '2 degrees of freedom · stiff 20 cm beam');
    // Night market: the arm stands on Meera's handcart in the lane; Anaya is trapped by the stall.
    world = await g.lab({ blur: 4 });
    if (world) {
      g.world.haze(0.00022, 0.01); g.mood('street');   // the crane-down hero shot gets the full night street
      g.person('anaya_scared', { pos: [100, -90, -140], height: 92, aspect: 0.56, tint: 0xffd6a8, rim: 0x86c2ff }, 'anaya');
      // The stall really fell on her (Prady, 24 Dec: "make it look like she's actually stuck inside"): the roof
      // slab over her back, the awning behind her, a tipped crate; turned to face the close-up camera.
      stallSt = fallenStall({ deep: true });
      stallSt.scale.setScalar(92 / 6.5); stallSt.position.set(100, -90, -140); stallSt.rotation.y = Math.atan2(15 - 100, 50 + 140);
      g.world.group.add(stallSt);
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
    await stage.shot({ pos: [15, -36, 50], look: [106, -36, -140], fov: 40 }, 1.4, 'power3.inOut');   // a little wider: the fallen roof over her is in the shot
  }
  // Who she is first, and the inhaler she never goes without (it matters in S6 and S9).
  if (A.anaya_inhaler) {
    const pic = h('div', { class: 'inset-panel' }, h('img', { src: A.anaya_inhaler, alt: 'Anaya holding her blue inhaler' }), h('span', {}, 'Anaya · asthma · her blue inhaler'));
    ui.overlay.append(pic);
    gsap.fromTo(pic, { x: 40, opacity: 0, rotate: 3 }, { x: 0, opacity: 1, rotate: -2, duration: 0.5, ease: 'back.out(1.6)' });
    await ui.say('Vajrabahu', 'That’s Anaya from the market. She has asthma. She never goes anywhere without her inhaler.', { focus: pic });
    gsap.to(pic, { x: 40, opacity: 0, duration: 0.4, onComplete: () => pic.remove() });
  }
  ui.nameCard('ANAYA', 'Trapped under a fallen stall', 3000);
  if (stallSt && !stage.reduced) {   // the roof shifts on her as she calls out
    const sl = stallSt.userData.slab;
    setTimeout(() => { audio.thud(); gsap.fromTo(sl.position, { y: sl.position.y }, { y: sl.position.y - 0.12, duration: 0.12, yoyo: true, repeat: 1, ease: 'power2.out', onUpdate: () => stage.invalidate() }); }, 350);
  }
  await ui.say('Anaya', "Vajrabahu bhaiya! I can't get out!");
  await ui.say('Meera', "The stall fell on her. The gap is too narrow for any of us to crawl in, and his arm can't lift it.");
  if (world) {
    // Meera on the left third, her face under the caption; the cart and the little arm on the right (the line
    // is about them); the street soft behind (Draft 15). She is in the shot, so the caption drops her portrait.
    g.world.blur(3.4, 1.0);
    stage.shot({ pos: [-50, 35, 330], look: [-73, 30, 10], fov: 34 }, 1.3, 'power3.inOut');
    await ui.say('Meera', 'The arm on my cart is our only way to her. This cut-out on the bench marks where she is, at the arm’s scale.', { face: false });
    g.world.blur(1.6, 1.0);
    await stage.shot(PLAY, 1.4, 'power3.inOut');
    if (stallSt) stallSt.visible = false;   // the desk task shows only Anaya: the street stall leaves the background
    g.world.haze(0.0007); g.mood('lab');
  }
  await g.measure({ cx: 9.5, cy: 11, span: 34 }, 2.2);
  await meetMk1(g);
  rig.arc(20, -20, 85);
  const pinA = ui.pin('Anaya (bench map) · 12 cm', () => rig.planeToWorld(ANAYA.x, ANAYA.y + 3.5));
  // The miss made visible: a line from the orange tip to Anaya, with the gap written on it.
  const gapGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const gapLine = new THREE.Line(gapGeo, new THREE.LineDashedMaterial({ color: 0xff7a5c, dashSize: 0.6, gapSize: 0.4, depthTest: false }));
  gapLine.renderOrder = 6; gapLine.visible = false; g.set.add(gapLine);
  const gapPin = ui.pin('', () => gapGeo.attributes.position ? new THREE.Vector3().fromBufferAttribute(gapGeo.attributes.position, 0).lerp(new THREE.Vector3().fromBufferAttribute(gapGeo.attributes.position, 1), 0.5) : rig.tipWorld(), 'warn');
  gapPin.el.style.display = 'none';
  const showGap = (d) => {
    const a = rig.tipWorld(), b2 = rig.planeToWorld(ANAYA.x, ANAYA.y + 1);
    gapGeo.setFromPoints([a, b2]); gapLine.computeLineDistances(); gapLine.visible = true;
    gapPin.el.style.display = ''; gapPin.set(`gap ${d.toFixed(1)} cm · can’t reach`, 'warn');
  };
  const pinB = ui.pin('20 cm, always', () => { const a = THREE.MathUtils.degToRad(rig.angles.shoulder); return rig.planeToWorld(10 * Math.cos(a), 10 * Math.sin(a) + 1.6); });
  await ui.say('Meera', 'Mk1 is two joints and one stiff 20 cm beam. Reach her.');

  // Drive: every try leaves a ghost path; the clock counts only while the arm moves.
  let active = 0, lastMove = 0, path = [], tries = 0, lastBase = 0, lastShoulder = 0, combined = false;
  const timer = h('span', { class: 'mono', style: 'min-width:150px;visibility:hidden' }, '0 tries');   // appears after the first try
  let sure = null, nudgeT, gl4 = null, best = 99, recordSaid = false;
  const nudge = (line) => { ui.say('Meera', line, { wait: false }); clearTimeout(nudgeT); nudgeT = setTimeout(() => ui.hush(), 5000); };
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
    if (best < 8.4 && !recordSaid) { recordSaid = true; audio.chime(0.2); nudge('That’s the closest Mk1 can ever get. Why can’t it get closer?'); }
    status.textContent = `TIP → ANAYA ${d.toFixed(1)} cm · BEST ${best.toFixed(1)}`;
    showGap(d);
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
  const nd4 = g.nudge.expect(null, { step: () => (sureBtn.style.visibility === 'visible' && tries >= 4
    ? { target: sureBtn, gesture: 'tap', label: 'Sure it can’t? Tell Meera' }
    : { target: [base.el, sh.el], gesture: 'slide', dx: 90, label: 'Push a lever to swing the arm' }) });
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
  target.remove(); nd4.done();
  ui.clearTray();
  ev.event('mk1_attempts', { count: tries });
  gapLine.visible = false; gapPin.remove(); g.set.remove(gapLine); gapGeo.dispose();
  ui.goal(null);   // the task is over: clear it before the story goes on
  // A vendor pulls Anaya clear; she is safe. Then he speaks.
  ui.toast('A vendor pulls Anaya clear. She is safe.', 3000);
  gsap.to(anayaCard.position, { x: anayaCard.position.x + 30, duration: 1.6, ease: 'power2.in', onUpdate: () => stage.invalidate() });
  await wait(2000);
  // She is out on the street too: the trapped Anaya and the fallen stall leave the lane.
  if (stallSt) {
    stallSt.parent && stallSt.parent.remove(stallSt);
    stallSt.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    const sa = g.cast && g.cast.anaya;
    if (sa) { sa.parent && sa.parent.remove(sa); delete g.cast.anaya; g.sprites = g.sprites.filter((x) => x !== sa); }
  }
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
  // A slow push in that ends waist-up: his whole face in the shot, under the caption, him on the left third
  // and the right side free for your reply (Draft 15). He is in the shot, so his lines drop the portrait.
  g.world.blur(3.2, 0.8);
  stage.cut({ pos: [40, 30, 20], look: [-8, 50, -330], fov: 33 });
  stage.shot({ pos: [22, 38, -58], look: [-6, 56, -330], fov: 30 }, 6, 'sine.inOut');
  await ui.say('Vajrabahu', "I couldn't reach her. That's what scares me now. Not the machine.", { hold: true, face: false });
  const replies = ['The arm failed, not you.', 'Then we make sure it can reach.', "She's safe. Let's find out why."];
  const answers = ["Then let's find out exactly how it failed.", "Good. That's all I'm asking.", 'She is. Next time, I want it to be me.'];
  const pick = signal();
  // Your reply, in the story look: one cream panel, three lines to say (his line stays up while you choose).
  const box = h('div', { class: 'reply-panel' }, h('div', { class: 'tag' }, 'YOU SAY'),
    replies.map((r, i) => h('button', { class: 'reply', onclick: () => { audio.click(); pick.resolve(i); } }, r)));
  ui.overlay.append(box);
  gsap.fromTo(box, { x: 30, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, ease: 'power3.out' });
  const i = await pick;
  box.remove();
  ev.event('empathy_reply', { choice: replies[i] });
  await ui.say('Vajrabahu', answers[i], { face: false });
  await ui.say('Vajrabahu', 'Whatever you build, it has to hold a child without hurting her.', { face: false });
  g.world.blur(1.6, 0.6);
  ui.addLog('His need', 'Hold a child without hurting her.', 'need');
  if (vaj) vaj.visible = false;

  // Diagnosis: the ghost paths replay in side view.
  g.measure({ cx: 9.5, cy: 11, span: 34 }, 0.01);
  rig.set({ shoulder: -15 }); await rig.set({ shoulder: 80 }, 2.2); rig.set({ shoulder: 35 }, 0.8);
  // Which picture shows why Mk1 missed? Three small diagrams, one idea each.
  const svgPic = (inner) => { const d = document.createElement('div'); d.innerHTML = `<svg viewBox="0 0 200 130" width="200" height="130" aria-hidden="true">${inner}</svg>`; return d.firstChild; };
  const PICS = [
    { key: 'radius', label: 'Its tip is always 20 cm from the shoulder', svg: '<path d="M130 105 A90 90 0 0 0 40 15" fill="none" stroke="#F0644A" stroke-width="4" stroke-dasharray="7 6"/><line x1="40" y1="105" x2="104" y2="41" stroke="#23284A" stroke-width="8" stroke-linecap="round"/><circle cx="40" cy="105" r="7" fill="#23284A"/><circle cx="104" cy="41" r="7" fill="#F0644A"/><circle cx="90" cy="85" r="9" fill="#FFC83D" stroke="#23284A" stroke-width="2"/><text x="104" y="124" font-size="15" font-family="Poppins" font-weight="800" fill="#23284A">Anaya 12 cm</text><text x="134" y="48" font-size="15" font-family="Poppins" font-weight="800" fill="#F0644A">tip: 20 cm</text>' },
    { key: 'weak', label: 'Its motor is too weak to lift the beam', svg: '<circle cx="40" cy="70" r="7" fill="#23284A"/><line x1="40" y1="70" x2="150" y2="102" stroke="#23284A" stroke-width="8" stroke-linecap="round"/><path d="M150 102 v18" stroke="#F0644A" stroke-width="4"/><rect x="138" y="118" width="24" height="10" fill="#F0644A"/><text x="60" y="40" font-size="16" font-family="Poppins" font-weight="800" fill="#23284A">sags</text>' },
    { key: 'slow', label: 'It moves too slowly to get there in time', svg: '<circle cx="100" cy="68" r="44" fill="#fff" stroke="#23284A" stroke-width="5"/><line x1="100" y1="68" x2="100" y2="38" stroke="#23284A" stroke-width="5" stroke-linecap="round"/><line x1="100" y1="68" x2="124" y2="78" stroke="#F0644A" stroke-width="5" stroke-linecap="round"/>' },
  ];
  let chosen = null;
  const check = h('button', { class: 'btn', disabled: true }, 'Check');
  const picBtns = shuffle(PICS).map((P) => {
    const b = h('button', { class: 'choice pic', 'aria-label': P.label }, svgPic(P.svg), h('span', {}, P.label));
    b.onclick = () => { chosen = P.key; picBtns.forEach((x) => x.classList.toggle('sel', x === b)); check.disabled = false; audio.click(); };
    return b;
  });
  const qCard = ui.customCard(h('div', { style: 'width:760px' }, h('h2', {}, 'Which shows why Mk1 missed?'), h('p', {}, 'Look at where every ghost path ends.'),
    h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:16px 0' }, picBtns), h('div', { style: 'display:flex;justify-content:flex-end' }, check)));
  qCard.el.style.top = '56%';
  const gl5 = ui.goal('Explain why Mk1 missed', ['Tap the picture that shows why', 'Press Check']);
  picBtns.forEach((b) => b.addEventListener('click', () => gl5.tick(0)));
  const arcPin = ui.pin('radius ?', () => rig.planeToWorld(18, 8.7));   // on the 20 cm arc, below the banner
  const anayaDot = () => rig.planeToWorld(ANAYA.x, ANAYA.y);
  // After a wrong pick: the arc and Anaya inside it, labelled (review #7).
  const arcLesson = async () => {
    arcPin.set('Tip: always 20 cm away', 'warn');
    const ap = ui.pin('Anaya: 12 cm away', () => rig.planeToWorld(ANAYA.x, ANAYA.y + 3), 'ok');
    const tgt = ui.marker(() => anayaDot());
    rig.overlays.children.forEach((o) => o.material && o.material.color && gsap.fromTo(o.material.color, { r: 1, g: 0.78, b: 0.24 }, { r: 0.94, g: 0.39, b: 0.29, duration: 1.4, onUpdate: () => stage.invalidate() }));
    await wait(2600); ap.remove(); tgt.remove();
  };
  // Each wrong card gets its own small experiment on the arm, then points back to the arc.
  const meterBox = h('div', { class: 'panelbox', style: 'position:absolute;left:40px;top:250px;flex-direction:column;align-items:flex-start;gap:6px;display:none' });
  ui.cardLayer.append(meterBox);
  const tryWeak = async () => {
    meterBox.replaceChildren(h('b', {}, 'MOTOR STRENGTH'), h('div', { style: 'width:220px;height:16px;border-radius:8px;background:#1FA898;box-shadow:inset 0 0 0 2px #23284A' }), h('span', { class: 'tag ok' }, 'FULL · no sag'));
    meterBox.style.display = 'flex';
    rig.set({ shoulder: -15 }, 0.4);
    await Promise.all([ui.say('Meera', "The motor lifted the beam easily, so strength wasn't the problem. The tip can still only move along the 20 cm arc.", { focus: [meterBox, () => rig.tipWorld()] }),
      rig.set({ shoulder: 80 }, 1.6).then(() => rig.set({ shoulder: 35 }, 0.8))]);
    meterBox.style.display = 'none';
  };
  const trySlow = async () => {
    const clock = h('span', { class: 'mono', style: 'font-size:22px' }, '2× speed · 0.0 s');
    meterBox.replaceChildren(h('b', {}, 'REPLAY AT DOUBLE SPEED'), clock);
    meterBox.style.display = 'flex';
    const said = ui.say('Meera', "Even at double speed, the tip stays on the 20 cm path. Moving faster can't reach a spot that isn't on the path.", { focus: [meterBox, () => rig.tipWorld()] });
    const t0 = performance.now(), tk = () => { clock.textContent = `2× speed · ${((performance.now() - t0) / 1000).toFixed(1)} s`; };
    gsap.ticker.add(tk);
    for (let k = 0; k < 2; k++) { await rig.set({ shoulder: -15 }, 0.25); await rig.set({ shoulder: 80 }, 0.45); }
    await rig.set({ shoulder: 35 }, 0.25);
    gsap.ticker.remove(tk);
    await said;
    meterBox.style.display = 'none';
  };
  g.setHints([
    { text: 'Look at where every ghost path ends.' },
    { text: 'The radius of the dashed arc is now labelled.', show: () => arcPin.set('radius 20 cm', 'warn') },
    { text: 'Anaya sits inside the arc. Can the tip ever leave it?', show: () => arcLesson() },
  ], async () => { chosen = 'radius'; });
  let attempts = 0;
  while (true) {
    await new Promise((r) => (check.onclick = r));
    attempts++;
    if (chosen === 'radius') break;
    audio.soft();
    qCard.el.style.visibility = 'hidden';
    if (chosen === 'weak') await tryWeak(); else await trySlow();
    await arcLesson();
    qCard.el.style.visibility = '';
    picBtns.forEach((x) => x.classList.remove('sel')); check.disabled = true; chosen = null;
    if (await g.fail()) break;
  }
  await qCard.close();
  meterBox.remove();
  // The sentence, now that the picture made it obvious; and why the other two don't explain the miss.
  const said = ui.customCard(h('div', { style: 'width:700px' },
    h('p', { style: 'font:800 22px/1.4 Poppins;margin:0 0 10px' }, 'Mk1 missed because its tip is always ', h('b', { class: 'tag ok' }, '20 cm'), ' from the shoulder, so it can’t reach anything ', h('b', { class: 'tag ok' }, 'closer'), '.'),
    h('div', { style: 'display:grid;gap:6px;font-size:17px' },
      h('div', {}, h('b', {}, 'Not too weak: '), 'it lifted the beam all the way up with no sag.'),
      h('div', {}, h('b', {}, 'Not too slow: '), 'faster, the tip still follows the same 20 cm arc.'))), { read: false });
  said.el.style.top = '74%';
  ev.event('cause_named', { slots: ['20 cm', 'closer'], attempts });
  audio.good();
  rig.overlays.children.forEach((o) => o.material && o.material.color && o.material.color.set(0x1fa898));
  stage.invalidate();
  arcPin.remove();
  ui.clearTray();
  await wait(4200);
  await said.close();
  ui.addLog('S5 · cause', 'Tip is always 20 cm away, so it can’t reach closer.', 'note');
  await tryIdeas(g);
}

// The end of S5 (review #8): an open question, not the answer. The student tries three ideas on the arm;
// only the bend brings the tip closer, and only then is the word said.
async function tryIdeas(g) {
  const { ui, rig, audio, stage, ev } = g;
  const svgPic = (inner) => { const d = document.createElement('div'); d.innerHTML = `<svg viewBox="0 0 200 110" width="190" height="104" aria-hidden="true">${inner}</svg>`; return d.firstChild; };
  const IDEAS = [
    { key: 'long', label: 'A longer beam', svg: '<circle cx="30" cy="90" r="7" fill="#23284A"/><line x1="30" y1="90" x2="180" y2="40" stroke="#23284A" stroke-width="8" stroke-linecap="round"/><circle cx="180" cy="40" r="7" fill="#F0644A"/>' },
    { key: 'strong', label: 'A stronger motor', svg: '<circle cx="60" cy="70" r="30" fill="#2E3462"/><path d="M60 52 l-8 18 h10 l-6 18 l18 -24 h-10 l6 -12z" fill="#FFC83D"/><line x1="60" y1="70" x2="170" y2="40" stroke="#23284A" stroke-width="8" stroke-linecap="round"/>' },
    { key: 'bend', label: 'A bend in the middle', svg: '<circle cx="30" cy="90" r="7" fill="#23284A"/><line x1="30" y1="90" x2="110" y2="34" stroke="#23284A" stroke-width="8" stroke-linecap="round"/><circle cx="110" cy="34" r="8" fill="#FFC83D" stroke="#23284A" stroke-width="2"/><line x1="110" y1="34" x2="120" y2="96" stroke="#23284A" stroke-width="8" stroke-linecap="round"/><circle cx="120" cy="96" r="7" fill="#F0644A"/>' },
  ];
  // What each idea did, written under its card once tried (the three end up side by side as a comparison).
  const RESULT = { long: '✗ The arc moves farther out', strong: '✗ Same arc, still 20 cm' };
  const tried = new Set();
  let busy = false;
  const out = signal();
  const btns = IDEAS.map((I) => {
    const b = h('button', { class: 'choice pic', 'aria-label': I.label }, svgPic(I.svg), h('span', {}, I.label));
    b.onclick = async () => {
      if (busy) return; busy = true; audio.click(); tried.add(I.key); b.classList.add('sel');
      card.el.style.visibility = 'hidden';
      if (I.key === 'long') {
        const arc = rig.arc(24, -20, 85, 0xffc83d);
        const p = ui.pin('Longer beam: the arc moves farther out', () => rig.planeToWorld(23, 3), 'warn');
        await ui.say('Meera', 'A longer beam moves the arc farther out. Anaya is still inside it.', { focus: () => rig.planeToWorld(8, 6) });
        await wait(600);
        p.remove(); rig.overlays.remove(arc); stage.invalidate();
      } else if (I.key === 'strong') {
        await Promise.all([ui.say('Meera', 'A stronger motor swings the same beam. Same arc, still 20 cm.', { focus: () => rig.tipWorld() }),
          rig.set({ shoulder: -15 }, 0.3).then(() => rig.set({ shoulder: 80 }, 0.5)).then(() => rig.set({ shoulder: 35 }, 0.3))]);
      } else {
        rig.setMode('mk2', 10); rig.set({ elbow: 0 });
        await rig.set({ elbow: -110 }, 1.4);
        const p = ui.pin('The tip comes closer', () => rig.tipWorld().add(new THREE.Vector3(0, 2.4, 0)), 'ok');
        await ui.say('Meera', "That's it. A bend in the middle lets the tip come closer.", { focus: () => rig.tipWorld() });
        p.remove();
        ev.event('idea_found', { tried: [...tried] });
        busy = false; return out.resolve();
      }
      card.el.style.visibility = ''; b.classList.remove('sel'); b.disabled = true; busy = false; g.nudge.failed();
      b.append(h('em', { class: 'idea-res bad' }, RESULT[I.key]));
    };
    return b;
  });
  const card = ui.customCard(h('div', { style: 'width:680px' }, h('h2', {}, 'The tip can’t get closer than 20 cm.'), h('p', {}, 'What could we change so it can? Try an idea on the arm.'),
    h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:14px 0 4px' }, btns)));
  card.el.style.top = '60%';
  const gl = ui.goal('Find a way to come closer', ['Tap an idea and watch the arm']);
  g.setHints([{ text: 'Which idea changes the shape of the arm, not its size or power?' }, { text: 'Your own arm reaches close by bending. Where?' }, { text: 'Try the bend.', show: () => btns[2].classList.add('next') }], async () => btns[2].click());
  await out;
  gl && gl.tick(0);
  g.clearHints();
  await card.close();
}

// ---------------------------------------------------------------- S6 Add the elbow: Mk2
const INHALER = { x: 5.2, y: -3 }; // 6 cm from the shoulder
export async function s6(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  let inh, anaya6;
  await ui.transition(() => {
    g.clearSet();
    g.lab({ blur: 4 });
    g.setPlate(A.s4_mandi || A.lab, { blur: 4, dim: 0.15 });
    rig.setMode('mk2', 16);
    rig.set({ base: 0, shoulder: 40, elbow: -30, grip: 0 });
    ui.setMk('Mk1', '+ elbow · 3 degrees of freedom');
    const pa = rig.planeToWorld(ANAYA.x, ANAYA.y);
    anaya6 = g.addCard(A.anaya_crouch || A.anaya_34, { h: 6.5, x: pa.x, y: 0, z: 0.5 });
    const pi = rig.planeToWorld(INHALER.x, INHALER.y);
    const shelf = block(3, pi.y - 0.2, 3, 0xc9a477); shelf.position.set(pi.x, (pi.y - 0.2) / 2, 1);
    inh = inhaler(); inh.position.set(pi.x, pi.y - 0.2, 1); inh.rotation.z = 0.3; inh.visible = false;   // it falls in after the elbow intro
    g.set.add(shelf, inh);
    g.measure({ cx: 8, cy: 9, span: 34 }, 0.01);
  });
  // Your elbow first: where it sits and what it lets your hand do. Then the robot gets one.
  await twinElbowIntro(g);
  await ui.say('Meera', 'Mk2 is version two: Mk1 plus an elbow, so the arm can bend.', { focus: () => rig.elbow.getWorldPosition(new THREE.Vector3()) });
  // The inhaler falls onto the low shelf by the base, and Anaya starts wheezing (review #9).
  // Draft 14 · a wordless beat first: the inhaler drops, she starts to wheeze, and only then does anyone speak.
  const pi0 = rig.planeToWorld(INHALER.x, INHALER.y);
  const back6 = { pos: stage.camera.position.toArray(), look: stage.target.toArray(), fov: stage.camera.fov };
  if (!stage.reduced) { quiet(g, true); g.closeOn(pi0, 24, 0.8); await wait(700); }
  inh.position.y = pi0.y + 9; inh.visible = true;
  await gsap.to(inh.position, { y: pi0.y - 0.2, duration: 0.7, ease: 'bounce.out', onUpdate: () => stage.invalidate() });
  audio.thud(); audio.cue('wheeze', { gain: 0.8 });
  breathe(g, anaya6, 'wheeze');
  if (!stage.reduced) {
    await wait(700);
    const pa6 = rig.planeToWorld(ANAYA.x, ANAYA.y).add(new THREE.Vector3(0, 3.2, 0));
    await g.closeOn(pa6, 22, 1.1);
    await wait(1500);
    await stage.shot(back6, 0.8, 'power2.inOut');
    quiet(g, false);
  }
  await ui.say('Meera', "Anaya's wheezing. Her inhaler fell. She needs it now, and it's right by the base, much closer than she is.", { focus: () => rig.planeToWorld(INHALER.x, INHALER.y) });
  g.focus(true);   // the street steps back while the task is on
  // The zone is made by the tip: sweep it, and the yellow area fills in behind it (review #10).
  rig.set({ shoulder: -34, elbow: 0 }, 0.5);
  await wait(500);
  const sweep = rig.ringSweep(4, 20, 2.6);
  gsap.to(rig.angles, { shoulder: 214, duration: 2.6, ease: 'none', onUpdate: () => rig.set({ shoulder: rig.angles.shoulder }) });
  await sweep;
  const ringFor = (e) => { const r = reach(e, 20 - e); rig.ring(r.inner, r.outer); return r; };
  await rig.set({ shoulder: 40, elbow: -30 }, 0.8);
  ringFor(16);
  const legend = ui.pin('Yellow = where the arm can grab', () => rig.planeToWorld(-15, 5), 'legend');
  await ui.say('Meera', "The yellow area shows everywhere the tip can touch. Anything inside it can be picked up. Anything outside, it can't.", { focus: () => rig.planeToWorld(0, 6) });
  const pinA = ui.pin('Anaya · 12 cm', () => rig.planeToWorld(ANAYA.x, ANAYA.y + 2.4));
  const pinI = ui.pin('Inhaler · 6 cm', () => rig.planeToWorld(INHALER.x, INHALER.y - 1.4), 'low');
  await ui.say('Meera', "The printer's done. Here's an elbow. Slide it along the beam and watch the ring.", { focus: () => rig.elbow.getWorldPosition(new THREE.Vector3()) });
  await ui.say('Meera', 'At 16 cm the ring covers 12 to 20. Anaya, yes. Her inhaler, no.', { focus: [() => rig.planeToWorld(ANAYA.x, ANAYA.y), () => rig.planeToWorld(INHALER.x, INHALER.y)] });

  let elbowAt = 16, attempts = 0, got = { a: false, i: false };
  const inRing = (p, e) => { const d = Math.hypot(p.x, p.y), r = reach(e, 20 - e); return d >= r.inner - 0.3 && d <= r.outer + 0.3; };
  let sweet = false, sweetTw = null, gl6 = null;
  const refresh = () => {
    const both = inRing(INHALER, elbowAt) && inRing(ANAYA, elbowAt);
    if (gl6) { gl6.mark(0, both); gl6.mark(1, got.a && got.i); }
    const ring = rig._ring;
    if (ring) {
      if (both && !sweet) { audio.chime(0.25); stage.shake(0.15, 0.3); }
      ring.material.color.set(0xffc83d);
      if (both && !sweetTw) sweetTw = gsap.to(ring.material, { opacity: 0.34, duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut', onUpdate: () => stage.invalidate() });
      if (!both && sweetTw) { sweetTw.kill(); sweetTw = null; ring.material.opacity = 0.2; }
      stage.invalidate();
    }
    sweet = both;
    // Inside the zone a target glows green; outside it goes grey (the tick means touched).
    const ii = inRing(INHALER, elbowAt), ia = inRing(ANAYA, elbowAt);
    pinI.set(got.i ? '✓ Inhaler · touched' : ii ? 'Inhaler · in the zone' : 'Inhaler · outside', `low ${ii ? 'in' : 'off'}`);
    pinA.set(got.a ? '✓ Anaya · touched' : ia ? 'Anaya · in the zone' : 'Anaya · outside', ia ? 'in' : 'off');
    // One lever at a time: the elbow position first, then the two that drive the tip.
    place.el.classList.toggle('dimmed', both); sh.el.classList.toggle('dimmed', !both); el.el.classList.toggle('dimmed', !both);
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
  const moveTo = (v) => { v = Math.max(4, Math.min(16, v)); if (v !== elbowAt) { place.set(v); setElbow(v); } };   // the lever's read-out shows the cm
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
  gl6 = ui.goal('Reach Anaya AND her inhaler', ['Drag the elbow along the arm until both sit inside the reach zone', 'Use Shoulder and Elbow bend to touch each one', 'Press Test reach']);
  ui.setTray(h('div', { class: 'panelbox', style: 'gap:18px' }, place.el, sh.el, el.el), test);
  refresh();

  g.setHints([
    { text: 'Which target is outside the yellow zone?' },
    { text: 'What happens to the empty middle as the elbow moves toward the middle of the arm?' },
    { text: 'Watch the worked example again, with the empty middle labelled.', show: async () => {
      for (const v of [16, 12, 8]) { place.set(v); elbowAt = v; rig.setMode('mk2', v); const r = ringFor(v); ui.toast(`Elbow at ${v} cm · too close inside ${r.inner} cm`, 1400); await wait(1500); }
    } },
  ], async () => {
    place.set(8); elbowAt = 8; rig.setMode('mk2', 8); ringFor(8);
    for (const p of [INHALER, ANAYA]) { const s = ik(8, 12, p.x, p.y); await rig.set({ shoulder: s.shoulder, elbow: s.elbow }, 1.2); touch(); await wait(400); }
  });

  // nudge: the elbow handle first, then the two levers, then Test reach (whichever is next right now)
  const nd6 = g.nudge.expect(null, { step: () => (!sweet ? { target: grab, gesture: 'drag', dx: -70, dy: 30, label: 'Drag the elbow along the beam' }
    : !(got.a && got.i) ? { target: [sh.el, el.el], gesture: 'slide', dx: 80, label: 'Use Shoulder and Elbow bend to touch each one' }
    : { target: test, gesture: 'tap', label: 'Press Test reach' }) });
  let retried = false;
  while (true) {
    await new Promise((r) => (test.onclick = r));
    attempts++;
    ev.event('elbow_position', { cm: elbowAt, attempts });
    if (attempts > 1 && !retried) { retried = true; ev.event('retry_unprompted'); }
    const ok = CONFIG.s6.pass.includes(elbowAt);
    if (ok && got.a && got.i) break;
    audio.soft();
    if (!ok) { ui.addLog(`S6 · elbow ${elbowAt}`, `Reach zone ${reach(elbowAt, 20 - elbowAt).inner}–20 cm. Inhaler outside it.`, 'warn'); ui.toast('The inhaler sits outside the reach zone.'); }
    else ui.toast(got.a ? 'Now touch the inhaler too.' : got.i ? 'Now reach Anaya too.' : 'Drive the tip onto both targets.');
    if (await g.fail()) break;
  }
  nd6.done();
  grab.remove(); ui.pinned = ui.pinned.filter((p) => p !== grabPin); legend.remove(); g.focus(false);
  if (sweetTw) sweetTw.kill();
  ev.event('mk2_reach_success', { cm: elbowAt });
  ui.addLog(`S6 · elbow ${elbowAt}`, `Reach zone ${reach(elbowAt, 20 - elbowAt).inner}–20 cm. Both reached.`, 'ok');
  ui.clearTray();
  rig.hideRing(); pinA.remove(); pinI.remove();
  await g.ceremony('elbow');
  await ui.levelUp('Mk2');
  ui.setMk('Mk2', '3 degrees of freedom · jointed');
  await ui.say('Vajrabahu', "That bend. That's what I had.");
  ui.toast('The kit uses 8 cm.', 2600);
  await wait(1600);
  await twinReach(g);   // where a human elbow sits, and which way it bends
}
