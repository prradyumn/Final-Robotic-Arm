import gsap from 'gsap';
import { Stage } from './core/stage.js';
import { Rig, loadArm } from './core/rig.js';
import { UI, h } from './core/ui.js';
import { Audio, Speech } from './core/audio.js';
import { Evidence } from './core/log.js';
import { Game } from './core/game.js';
import { SCREENS, DAWN } from './config.js';
import { s1, s2, s3, s4, s5, s6 } from './screens/act1.js';
import { s7, s8, s9 } from './screens/act3.js';
import { s10, s11, s12, s13 } from './screens/act4.js';
import { lohdaityaEntry, preloadEntry } from './core/entry.js';
import { lohPowerUp } from './core/lohpower.js';
import { bookend } from './core/beats.js';
import { installQA, pendingQAJump } from './core/qa.js';
import { Lens } from './core/human.js';
import * as TWIN from './screens/twin.js';

// Every image in src/assets, by file name. Adding art: put the file in src/assets and list it here
// (tools/process.py output names). Art that is not listed degrades to simpler layers, never a crash.
const IMAGES = [
  'anaya_34.webp', 'anaya_crouch.webp', 'anaya_front.webp', 'floor_clean.webp', 'floor_fig.webp',
  'gate_clean.webp', 'gate_fig.webp', 'ghat_clean.webp', 'ghat_fig.webp', 'hold_clean.webp',
  'hold_fig.webp', 'hospital_clean.webp', 'hospital_fig.webp', 'lab.webp', 'lohdaitya_clean.webp',
  'lohdaitya_cut.webp', 'lohdaitya_fig.webp', 'mandi_far_lm.webp', 'mandi_near_lm.webp', 'meera_34.webp',
  'meera_front.webp', 's10_gate.webp', 's11_ghat.webp', 's1_bridge.webp', 's1_hold.webp', 's13_hold.webp',
  's1_hospital.webp', 's1_lohdaitya.webp', 's4_mandi.webp', 's7_rickshaw.webp', 's9_clinic.webp',
  'sheet_anaya_scared.webp', 'sheet_anaya_wave.webp', 'sheet_loh_land.webp', 'sheet_vajra_flex.webp',
  'vajra_34.webp', 'vajra_floor.webp', 'vajra_front.webp', 'vajra_mk4.webp',
  'anaya_inhaler.webp', 'part_joystick.webp', 'part_nano.webp', 'part_servo.webp',
  'dock_shoulder.webp', 'dock_fist.webp',
  'fit_mk2_a.webp', 'fit_mk2_b.webp', 'fit_mk3_a.webp', 'fit_mk3_b.webp', 'fit_mk4_a.webp', 'fit_mk4_b.webp',
];
const A = {};
for (const f of IMAGES) A[f.replace(/\.\w+$/, '')] = new URL(`./assets/${f}`, import.meta.url).href;

const app = document.getElementById('app');
// Responsive full screen: the app is a design space at least 1280×720, stretched to the window's shape
// (wider screens get more width, taller ones more height) and scaled to fill it exactly. No bands, no crop.
const fit = () => {
  const s = innerWidth / innerHeight >= 16 / 9 ? innerHeight / 720 : innerWidth / 1280;
  app.style.width = `${Math.round(innerWidth / s)}px`; app.style.height = `${Math.round(innerHeight / s)}px`;
  app.style.transform = `translate(-50%, -50%) scale(${s})`;
  app.style.left = '50%'; app.style.top = '50%';
  app.dataset.scale = s;
};
fit();
addEventListener('resize', fit);
// The game area never scrolls: a focused control near the edge must not shift the whole view (overflow: clip
// does this in current browsers; this catches older ones).
for (const el of [app, document.getElementById('overlay')]) el && el.addEventListener('scroll', () => { el.scrollTop = 0; el.scrollLeft = 0; });
app.style.transformOrigin = '50% 50%';

const audio = new Audio();
const speech = new Speech();
const ev = new Evidence();
const stage = new Stage(document.getElementById('gl'));
app.classList.toggle('lowfx', !stage.high);   // low tier: the spotlight dims instead of blurring
// Render at true screen resolution even though the app is scaled with CSS.
const resetDpr = () => { stage.renderer.setPixelRatio(Math.min(devicePixelRatio * (+app.dataset.scale || 1), stage.high ? 2 : 1.25)); stage.resize(); };
resetDpr();
addEventListener('resize', resetDpr);
const rig = new Rig(stage);
const ui = new UI(app, { audio, speech });
ui.faces = { 'Meera': A.meera_front, Vajrabahu: A.vajra_front, Anaya: A.anaya_front };
const g = new Game({ stage, rig, ui, audio, speech, ev, A });
// Feedback: a right answer sparks where you tapped; a stalling servo gives the camera a small jolt.
{ const good = audio.good, buzz = audio.buzz;
  audio.good = (...a) => { good(...a); ui.burst(); };
  audio.buzz = (...a) => { buzz(...a); stage.shake(0.25, 0.3); }; }
window.__game = g; window.__gsap = gsap;

addEventListener('unhandledrejection', (e) => console.error('UNHANDLED', e.reason && (e.reason.stack || e.reason)));
const RUN = { s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12, s13 };

// Each act has its own colour: cool tension while we learn the problem, warm lamp-light while we build,
// red danger in the fight, saffron gold at the end. A soft-light layer over the scene, under the interface.
const GRADE = {
  'Research & Understand': 'radial-gradient(ellipse at 50% 40%, rgba(90,130,255,.20), rgba(40,60,160,.34))',
  Make: 'radial-gradient(ellipse at 40% 60%, rgba(255,190,110,.22), rgba(70,60,140,.26))',
  Innovate: 'radial-gradient(ellipse at 40% 60%, rgba(255,180,90,.26), rgba(60,50,120,.24))',
  Troubleshoot: 'radial-gradient(ellipse at 50% 50%, rgba(255,90,70,.20), rgba(40,40,120,.34))',
  Reflect: 'radial-gradient(ellipse at 50% 40%, rgba(255,170,60,.30), rgba(160,70,30,.22))',
};
const gradeEl = document.getElementById('grade');
function grade(phase) {
  const g2 = GRADE[phase]; if (!g2 || gradeEl.dataset.phase === phase) return;
  gradeEl.dataset.phase = phase;
  gsap.to(gradeEl, { opacity: 0, duration: 0.6, onComplete: () => { gradeEl.style.background = g2; gsap.to(gradeEl, { opacity: 1, duration: 1.2 }); } });
}
let lastPhase = null;
async function play(fromId) {
  const start = SCREENS.findIndex((s) => s.id === (fromId === 's9d' ? 's9' : fromId));
  // S1 starts the clock and shows the top bar (Hint, read-aloud, sound). Resuming later must show it too.
  if (start > 0) g.startClock();
  for (let i = Math.max(0, start); i < SCREENS.length; i++) {
    const s = SCREENS[i];
    grade(s.phase);
    g.dawn(DAWN[s.id] ?? 0, i === start ? 0 : 3);
    if (s.phase !== lastPhase) {
      lastPhase = s.phase;
      const acts = [...new Set(SCREENS.map((x) => x.phase))];
      await ui.chapter(acts.indexOf(s.phase) + 1, s.title);
    }
    ev.setScreen(s.id);
    ev.event('screen_enter', { title: s.title });
    const t0 = performance.now();
    try { await RUN[s.id](g); } catch (err) { console.error('SCREEN', s.id, err && err.stack); throw err; }
    ev.event('screen_exit', { seconds: Math.round((performance.now() - t0) / 1000) });
    g.clearHints();
    ui.goal(null);
  }
}

// Title: name, sound, start (or resume).
function title() {
  const resumeAt = location.hash.slice(1) || (ev.data.events.length ? ev.data.screen : null);
  const name = h('input', { class: 'num', style: 'width:320px;font-family:Nunito;font-size:20px', placeholder: 'Your name', value: ev.data.student || '', 'aria-label': 'Your name' });
  const sound = h('button', { class: 'pill', style: 'margin:0 auto 18px' }, `Sound: ${audio.on ? 'on' : 'off'}`);
  sound.onclick = () => { const on = audio.toggle(); sound.textContent = `Sound: ${on ? 'on' : 'off'}`; ui.soundBtn.classList.toggle('off', !on); speech.enabled = on; };
  let drift = null;
  const go = (id) => {
    if (drift) { drift.kill(); drift = null; }
    if (id !== 's4') g.leaveWorld();
    ev.data.student = name.value.trim();
    ev.save();
    gsap.to(scr, { opacity: 0, duration: 0.6, onComplete: () => scr.remove() });
    play(id);
  };
  const start = h('button', { class: 'btn' }, resumeAt && resumeAt !== 's1' ? 'Start over' : 'Start the mission');
  start.onclick = () => { if (resumeAt && resumeAt !== 's1') { ev.data.events = []; ev.data.designLog = []; } go('s1'); };
  const resume = resumeAt && resumeAt !== 's1' ? h('button', { class: 'btn teal' }, `Resume at ${resumeAt.toUpperCase()}`) : null;
  if (resume) resume.onclick = () => go(resumeAt);
  // Draft 3 preview: jump straight into the night mandi (S4).
  const night = h('button', { class: 'btn ghost', style: 'height:44px;font-size:15px' }, 'Preview: night mandi · S4');
  night.onclick = () => go('s4');
  const scr = h('div', { id: 'title' },
    h('div', {},
      h('p', { style: 'font:600 14px Chakra;letter-spacing:.2em;color:#FFC83D;margin:0 0 10px' }, 'SKAI MISSION · GRADE 9 · 30 MINUTES'),
      h('h1', {}, "Vajrabahu's Arm"),
      h('p', {}, 'Navnagar needs its hero back. You are his engineer.'),
      h('div', { style: 'display:flex;flex-direction:column;gap:14px;align-items:center' }, name, sound, h('div', { style: 'display:flex;gap:14px' }, resume, start), night),
      h('p', { style: 'font-size:13px;margin-top:26px' }, 'Keyboard works everywhere · Read-aloud on every line · Teacher menu: Ctrl+Shift+T · QA level jump: Q'),
      h('div', { style: 'position:absolute;right:18px;bottom:14px;font:600 12px Chakra;letter-spacing:.12em;color:#ffc83d;opacity:.85' }, 'DRAFT 15 · FOCUS, FIT TESTS & CLEAN UI · 22 DEC'),
    ));
  scr.style.backgroundImage = `radial-gradient(ellipse at center, rgba(35,40,74,.55), rgba(11,13,28,.95)), url(${A.s1_lohdaitya || A.lab})`;
  scr.style.backgroundSize = 'cover';
  app.querySelector('#overlay').append(scr);
  // The title sits over the live night world: a slow drift down the rain-soaked lane.
  g.enterWorld('mandi').then((ok) => {
    if (!ok || !scr.isConnected) return;
    scr.style.backgroundImage = 'radial-gradient(ellipse at center, rgba(11,13,28,.35), rgba(11,13,28,.82))';
    stage.cut({ pos: [160, 420, 1050], look: [0, 40, -700], fov: 44 });
    drift = gsap.to(stage.camera.position, { x: -120, y: 300, z: 760, duration: 22, ease: 'sine.inOut', yoyo: true, repeat: -1, onUpdate: () => stage.invalidate() });
  });
}
// Dev: #armlens opens only the human-arm lens, for look-dev (window.__lens drives it).
async function armLensDev() {
  const lens = new Lens(ui.overlay, { high: stage.high });
  window.__lens = lens;
  await lens.load();
  lens.open({ x: 760, y: 150, size: 420 });
  await lens.frame({ x: 0.33, y: 0, z: 0, dist: 1.75 }, 0);
  window.__lensReady = true;
}
// Dev: #twin-dof | -compare | -elbow | -reach | -moment | -signal | -nerve runs one human-arm comparison on a plain set.
async function twinDev(which) {
  g.clearSet();
  if (which === 'signal' || which === 'nerve') await g.backdrop(); else { await g.lab({ blur: 5 }); g.meera(); }
  rig.setMode('mk4', 8); rig.set({ base: 0, shoulder: 35, elbow: -45, grip: 10 });
  ui.setMk(which === 'dof' || which === 'compare' ? 'Rig' : which === 'elbow' ? 'Mk1' : which === 'reach' ? 'Mk2' : which === 'moment' ? 'Mk2' : 'Mk3', '');
  if (which !== 'signal' && which !== 'nerve') { rig.root.visible = true; g.focus(true); stage.cut({ pos: [-17, 17, 40], look: [4, 9, 0], fov: 30 }); }
  const run = { dof: () => TWIN.twinDOF(g, { pos: [-17, 17, 40], look: [4, 9, 0], fov: 30 }), compare: () => TWIN.compareDOF(g), elbow: () => TWIN.twinElbowIntro(g), reach: () => TWIN.twinReach(g), moment: () => TWIN.twinMoment(g), signal: () => TWIN.twinSignal(g), nerve: () => TWIN.twinNerve(g) }[which];
  window.__twinReady = true;
  await run();
  window.__twinDone = true;
}
// Dev: #suit-elbow | -shoulder | -hand plays one Mk suit-up on the cart in the night mandi (src/core/suitup.js).
async function suitDev(part) {
  // ?plate films it the way S6/S7/S9 play it: on the painted mandi plate, not in the 3D street
  if (/plate/.test(location.search)) g.setPlate(A.s4_mandi || A.lab, { blur: 4, dim: 0.15 }); else await g.enterWorld('mandi');
  g.bench.visible = true; rig.root.visible = true;
  rig.setMode(part === 'elbow' ? 'mk2' : 'mk4', 8);
  ui.setMk(part === 'elbow' ? 'Mk1' : part === 'shoulder' ? 'Mk2' : 'Mk3', '');
  rig.set({ base: 0, shoulder: 25, elbow: -30, grip: 10 });
  g.measure({ cx: 8, cy: 6, span: 34 }, 0);
  window.__suitReady = true;
  await new Promise((r) => (window.__suitGo = r));
  await g.ceremony(part);
  window.__suitDone = true;
}
// Dev: #bookend plays S13's opening bookend (S1's bridge dissolving into dawn) over the title backdrop.
async function bookendDev() {
  window.__bookReady = true;
  await new Promise((r) => (window.__bookGo = r));
  await bookend(g);
  window.__bookDone = true;
}
// Dev: #lohentry plays only Lohdaitya's S1 entry in the night mandi, for fast iteration.
// With ?step it waits for window.__lohGo() and hands the timeline to the test, which drives the clock.
async function lohEntryDev() {
  await g.enterWorld('mandi');
  g.bench.visible = true; rig.root.visible = false;
  preloadEntry(g);
  const t = A.sheet_loh_land ? g.world.sheet(A.sheet_loh_land, 4, 4) : g.world.sheet(A.lohdaitya_cut, 1, 1);
  while (!(t.image && t.image.complete)) await new Promise((r) => setTimeout(r, 50));
  const skip = new Promise((r) => (window.__lohSkip = r));
  const run = () => lohdaityaEntry(g, (p) => Promise.race([p, skip])).then(async (r) => {
    window.__lohDone = r;
    if (location.hash === '#lohpower' && r && r.robot) { window.__powStart = true; await lohPowerUp(g, r.robot); window.__powDone = true; }   // dev: the power-up after the entry
  });
  if (new URLSearchParams(location.search).has('step')) {
    window.__lohGo = () => { window.__lohStep = (tl) => { window.__lohTl = tl; }; run(); return gsap.globalTimeline.time(); };
    window.__lohReady = true;
  } else run();
}
// QA: Q opens a level list; a jump reloads and lands here, behind one click (sound needs a click to start).
installQA({ screens: SCREENS, current: () => (document.getElementById('title') ? 'title' : ev.data.screen), soundOn: () => audio.on });
function qaStart(id, sound) {
  if (sound && !audio.on) { audio.toggle(); ui.soundBtn.classList.remove('off'); speech.enabled = true; }
  if (id === 'title') title();
  else if (id === 'lohentry' || id === 'lohpower') lohEntryDev();
  else if (id === 'armlens') armLensDev();
  else if (id === 'bookend') bookendDev();
  else if (id.startsWith('twin-')) twinDev(id.slice(5));
  else if (id.startsWith('suit-')) suitDev(id.slice(5));
  else play(id);
}
loadArm().then(() => { rig.attachLooks(); stage.invalidate(); })
  .finally(() => { if (!pendingQAJump(qaStart)) location.hash === '#lohentry' || location.hash === '#lohpower' ? lohEntryDev() : location.hash === '#armlens' ? armLensDev() : location.hash === '#bookend' ? bookendDev() : location.hash.startsWith('#twin-') ? twinDev(location.hash.slice(6)) : location.hash.startsWith('#suit-') ? suitDev(location.hash.slice(6)) : title(); });
