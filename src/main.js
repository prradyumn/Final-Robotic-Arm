import gsap from 'gsap';
import { Stage, gpuName } from './core/stage.js';
import { Rig, loadArm } from './core/rig.js';
import { UI, h } from './core/ui.js';
import { Audio, Speech } from './core/audio.js';
import { Evidence } from './core/log.js';
import { Game } from './core/game.js';
import { startReader } from './core/reader.js';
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
  'cover_hero.webp',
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
let stage;
try { stage = new Stage(document.getElementById('gl')); }
catch (err) {   // no WebGL (old device, blocked GPU): say so plainly instead of a blank page
  const b = document.getElementById('boot');
  if (b) b.firstElementChild.innerHTML = '<b style="color:#F5A524;font-size:20px">This device can’t show the 3D mission</b><br><span style="font-weight:400">Try Chrome or Edge, or turn on hardware acceleration in the browser settings.</span>';
  throw err;
}
app.classList.toggle('lowfx', !stage.high);   // low tier: the spotlight dims instead of blurring
// ?fps: a small meter (tier, cap, frames drawn per second, the browser's own frame rate, pixel ratio, GPU) to see
// what a device really does, e.g. a Windows laptop that "looks laggy".
if (new URLSearchParams(location.search).has('fps')) {
  const m = document.createElement('div');
  m.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:999;background:rgba(0,0,0,.78);color:#8dffbf;font:12px/1.35 monospace;padding:6px 9px;border-radius:6px;pointer-events:none;white-space:pre';
  document.body.append(m);
  let raf = 0, d0 = stage.drawn, t0 = performance.now();
  const count = () => { raf++; requestAnimationFrame(count); }; requestAnimationFrame(count);
  setInterval(() => {
    const t = performance.now(), s = (t - t0) / 1000, drawn = Math.round((stage.drawn - d0) / s), browser = Math.round(raf / s);
    d0 = stage.drawn; t0 = t; raf = 0;
    m.textContent = `tier ${stage.tier}${stage.stepped ? ' (stepped)' : ''} · cap ${stage.minFrame > 30 ? 30 : 60} fps\ndrawn ${drawn}/s · screen ${browser} Hz\npixels ${stage.renderer.getPixelRatio().toFixed(2)} · dpr ${devicePixelRatio}\n${gpuName().replace(/^ANGLE \(/, '').slice(0, 48)}`;
  }, 1000);
}
// Render at true screen resolution even though the app is scaled with CSS.
const resetDpr = () => { stage.renderer.setPixelRatio(Math.min(devicePixelRatio * (+app.dataset.scale || 1), stage.maxDpr())); stage.resize(); };
resetDpr();
addEventListener('resize', resetDpr);
// Tab in the background: hold the voice line, the music clock and the story (GSAP already stops with the page's
// frames). Back: everything carries on from where it was. Keys held when the window lost focus are let go.
document.addEventListener('visibilitychange', () => {
  const hidden = document.hidden;
  speech.hide(hidden);
  if (audio.ctx) { if (hidden) audio.ctx.suspend().catch(() => {}); else if (audio.on) audio.ctx.resume().catch(() => {}); }
  if (!hidden) stage.invalidate();
});
addEventListener('blur', () => { try { for (const k in g.keys) g.keys[k] = false; } catch {} });
stage.renderer.domElement.addEventListener('webglcontextrestored', () => stage.invalidate());
const rig = new Rig(stage);
const ui = new UI(app, { audio, speech });
ui.faces = { 'Meera': A.meera_front, Vajrabahu: A.vajra_front, Anaya: A.anaya_front };
const g = new Game({ stage, rig, ui, audio, speech, ev, A });
// Feedback: a right answer sparks where you tapped; a stalling servo gives the camera a small jolt.
{ const good = audio.good, buzz = audio.buzz;
  audio.good = (...a) => { good(...a); ui.burst(); };
  audio.buzz = (...a) => { buzz(...a); stage.shake(0.25, 0.3); }; }
window.__game = g; window.__gsap = gsap;
// On-screen text with a recording is read aloud (reader.js), after any line in a bubble and never during a cut-scene.
speech.busy = () => !ui.say_.classList.contains('hidden') || app.classList.contains('suiting') || app.classList.contains('quiet') || !ui.story.classList.contains('hidden') || !!app.querySelector('.cine');
speech.onRead = (secs) => audio.duckMusic(secs + 0.3);
startReader(app, speech);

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
  gsap.to(gradeEl, { autoAlpha: 0, duration: 0.6, onComplete: () => { gradeEl.style.background = g2; gsap.to(gradeEl, { autoAlpha: 1, duration: 1.2 }); } });
}
async function play(fromId) {
  const start = SCREENS.findIndex((s) => s.id === (fromId === 's9d' ? 's9' : fromId));
  // S1 starts the clock and shows the top bar (Hint, read-aloud, sound). Resuming later must show it too.
  if (start > 0) g.startClock();
  for (let i = Math.max(0, start); i < SCREENS.length; i++) {
    const s = SCREENS[i];
    grade(s.phase);
    g.dawn(DAWN[s.id] ?? 0, i === start ? 0 : 3);
    // No chapter cards between acts (Prady, 23 Dec): the white "CHAPTER n" cards are gone, S1 included; each
    // screen opens on its own scene. The act's colour grade above still changes. (ui.chapter is unused.)
    ev.setScreen(s.id);
    g.nudge.reset();
    ui.setProgress(i, SCREENS.length);   // the rail counts finished screens
    ev.event('screen_enter', { title: s.title });
    const t0 = performance.now();
    try { await RUN[s.id](g); } catch (err) { console.error('SCREEN', s.id, err && err.stack); throw err; }
    ev.event('screen_exit', { seconds: Math.round((performance.now() - t0) / 1000) });
    g.clearHints();
    ui.goal(null);
    ui.setProgress(i + 1, SCREENS.length);
  }
}

// Title: the cover (SKAI look). One painted hero, the title, a name, start (or resume). Nothing else.
function title() {
  const jumpTo = location.hash.slice(1) || null;   // a QA level jump (Q) or a dev route: start that screen
  const art = (f) => h('img', { src: new URL(`./assets/skai/${f}`, import.meta.url).href, alt: '', draggable: 'false' });
  const name = h('input', { class: 'num cv-name', placeholder: 'Your name', value: ev.data.student || '', 'aria-label': 'Your name', maxlength: 40 });
  const sound = h('button', { class: `sk-key snd${audio.on ? '' : ' off'}`, 'aria-label': 'Sound', title: 'Sound' }, art('icon_sound.svg'));
  sound.onclick = () => { const on = audio.toggle(); sound.classList.toggle('off', !on); ui.soundBtn.classList.toggle('off', !on); speech.enabled = on; };
  let going = false;
  const go = async (id) => {
    if (going) return;   // a double tap must never start two story loops
    going = true; start.disabled = true; name.disabled = true;
    ev.data.student = name.value.trim();
    ev.save();
    if (!armDone) { start.textContent = 'Loading…'; await armReady; }
    gsap.to(scr, { opacity: 0, duration: 0.6, onComplete: () => scr.remove() });
    play(id);
  };
  // One button, no resume (Prady, 22 Dec): the mission always starts fresh from S1; saved progress and the
  // design log are cleared. Only a QA jump / dev route (#sN) opens on its own screen.
  const jump = jumpTo && jumpTo !== 's1';
  const start = h('button', { class: 'btn' }, jump ? `Start at ${jumpTo.toUpperCase()}` : 'Start the mission');
  start.onclick = () => { if (!jump) { ev.data.events = []; ev.data.designLog = []; } go(jump ? jumpTo : 's1'); };
  const scr = h('div', { id: 'title', class: 'cover' },
    h('div', { class: 'cv-art', style: `background-image:url(${A.cover_hero})` }),
    h('div', { class: 'sk-logo', role: 'img', 'aria-label': 'SKAI Space' }, art('logo_panel.svg'), art('logo_skai.svg'), art('logo_space.svg')),
    h('div', { class: 'cv-sound' }, sound),
    h('div', { class: 'cv-copy' },
      h('h1', {}, 'Vajrabahu’s', h('br'), h('span', {}, 'Arm')),
      h('div', { class: 'cv-form' }, name, h('div', { class: 'cv-go' }, start))),
    h('div', { class: 'cv-ver' }, 'DRAFT 21 · STEADY ON WINDOWS · 24 DEC'));
  app.querySelector('#overlay').append(scr);
  bootDone();
  // While the student types a name: the opening's street and Lohdaitya download and build (the slowest part
  // of the first minute), once the arm is in, in idle time so the cover stays smooth.
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 600));
  if (!jump) armReady.then(() => idle(() => { g.preloadWorld('mandi').catch(() => {}); preloadEntry(g); }, { timeout: 2500 }));
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    gsap.fromTo(scr.querySelector('.cv-art'), { scale: 1.06 }, { scale: 1, duration: 2.4, ease: 'power2.out' });
    gsap.fromTo(scr.querySelectorAll('.cv-copy > *'), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.09, delay: 0.25, ease: 'power3.out' });
  }
}
// Dev: #armlens opens only the human-arm lens, for look-dev (window.__lens drives it).
async function armLensDev() {
  const lens = new Lens(ui.overlay, { high: stage.high, smooth: stage.smooth });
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
// The cover shows at once; the arm model loads behind it and Start waits for it only if it is still coming.
// Dev routes and QA jumps start straight into a screen, so they wait for it first.
let armDone = false;
const armReady = loadArm().then(() => { rig.attachLooks(); stage.invalidate(); }).catch((e) => console.warn(e)).finally(() => { armDone = true; });
// The loading screen steps aside at once (never in the way of a tap), then fades and goes.
function bootDone() {
  const b = document.getElementById('boot'); if (!b) return;
  b.style.pointerEvents = 'none'; b.style.transition = 'opacity .35s'; b.style.opacity = '0';
  setTimeout(() => b.remove(), 400);
}
const devRoute = /^#(lohentry|lohpower|armlens|bookend|twin-|suit-)/.test(location.hash);
if (!devRoute && !pendingQAJump((id, snd) => armReady.then(() => qaStart(id, snd)))) title();
else bootDone();
if (devRoute) armReady.then(() => { location.hash === '#lohentry' || location.hash === '#lohpower' ? lohEntryDev() : location.hash === '#armlens' ? armLensDev() : location.hash === '#bookend' ? bookendDev() : location.hash.startsWith('#twin-') ? twinDev(location.hash.slice(6)) : location.hash.startsWith('#suit-') ? suitDev(location.hash.slice(6)) : title(); });
