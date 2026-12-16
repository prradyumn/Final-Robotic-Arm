import gsap from 'gsap';
import { Stage } from './core/stage.js';
import { Rig, loadArm } from './core/rig.js';
import { UI, h } from './core/ui.js';
import { Audio, Speech } from './core/audio.js';
import { Evidence } from './core/log.js';
import { Game } from './core/game.js';
import { SCREENS } from './config.js';
import { s1, s2, s3, s4, s5, s6 } from './screens/act1.js';
import { s7, s8, s9 } from './screens/act3.js';
import { s10, s11, s12, s13 } from './screens/act4.js';
import { lohdaityaEntry, preloadEntry } from './core/entry.js';
import { installQA, pendingQAJump } from './core/qa.js';

// Every image in src/assets, by file name. Adding art: put the file in src/assets and list it here
// (tools/process.py output names). Art that is not listed degrades to simpler layers, never a crash.
const IMAGES = [
  'anaya_34.webp', 'anaya_crouch.webp', 'anaya_front.webp', 'floor_clean.webp', 'floor_fig.webp',
  'gate_clean.webp', 'gate_fig.webp', 'ghat_clean.webp', 'ghat_fig.webp', 'hold_clean.webp',
  'hold_fig.webp', 'hospital_clean.webp', 'hospital_fig.webp', 'lab.webp', 'lohdaitya_clean.webp',
  'lohdaitya_cut.webp', 'lohdaitya_fig.webp', 'mandi_far_lm.webp', 'mandi_near_lm.webp', 'meera_34.webp',
  'meera_front.webp', 's10_gate.webp', 's11_ghat.webp', 's1_bridge.webp', 's1_hold.webp',
  's1_hospital.webp', 's1_lohdaitya.webp', 's4_mandi.webp', 's7_rickshaw.webp', 's9_clinic.webp',
  'sheet_anaya_scared.webp', 'sheet_anaya_wave.webp', 'sheet_loh_land.webp', 'sheet_meera_idle.webp', 'sheet_meera_talk.webp', 'sheet_vajra_flex.webp',
  'vajra_34.webp', 'vajra_floor.webp', 'vajra_front.webp', 'vajra_mk4.webp',
];
const A = {};
for (const f of IMAGES) A[f.replace(/\.\w+$/, '')] = new URL(`./assets/${f}`, import.meta.url).href;

const app = document.getElementById('app');
const fit = () => {
  const s = Math.min(innerWidth / 1280, innerHeight / 720);
  app.style.transform = `translate(-50%, -50%) scale(${s})`;
  app.style.left = '50%'; app.style.top = '50%';
  app.dataset.scale = s;
};
fit();
addEventListener('resize', fit);
app.style.transformOrigin = '50% 50%';

const audio = new Audio();
const speech = new Speech();
const ev = new Evidence();
const stage = new Stage(document.getElementById('gl'));
// Render at true screen resolution even though the app is scaled with CSS.
const resetDpr = () => { stage.renderer.setPixelRatio(Math.min(devicePixelRatio * (+app.dataset.scale || 1), stage.high ? 2 : 1.25)); stage.resize(); };
resetDpr();
addEventListener('resize', resetDpr);
const rig = new Rig(stage);
const ui = new UI(app, { audio, speech });
ui.faces = { 'Dr Meera': A.meera_front, Vajrabahu: A.vajra_front, Anaya: A.anaya_front };
const g = new Game({ stage, rig, ui, audio, speech, ev, A });
window.__game = g; window.__gsap = gsap;

addEventListener('unhandledrejection', (e) => console.error('UNHANDLED', e.reason && (e.reason.stack || e.reason)));
const RUN = { s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12, s13 };

async function play(fromId) {
  const start = SCREENS.findIndex((s) => s.id === (fromId === 's9d' ? 's9' : fromId));
  // S1 starts the clock and shows the top bar (Hint, read-aloud, sound). Resuming later must show it too.
  if (start > 0) g.startClock();
  for (let i = Math.max(0, start); i < SCREENS.length; i++) {
    const s = SCREENS[i];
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
      h('div', { style: 'position:absolute;right:18px;bottom:14px;font:600 12px Chakra;letter-spacing:.12em;color:#ffc83d;opacity:.85' }, 'DRAFT 6 · SOUND + QA · 16 DEC'),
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
// Dev: #lohentry plays only Lohdaitya's S1 entry in the night mandi, for fast iteration.
// With ?step it waits for window.__lohGo() and hands the timeline to the test, which drives the clock.
async function lohEntryDev() {
  await g.enterWorld('mandi');
  g.bench.visible = true; rig.root.visible = false;
  preloadEntry(g);
  const t = A.sheet_loh_land ? g.world.sheet(A.sheet_loh_land, 4, 4) : g.world.sheet(A.lohdaitya_cut, 1, 1);
  while (!(t.image && t.image.complete)) await new Promise((r) => setTimeout(r, 50));
  const skip = new Promise((r) => (window.__lohSkip = r));
  const run = () => lohdaityaEntry(g, (p) => Promise.race([p, skip])).then((r) => { window.__lohDone = r; });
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
  else if (id === 'lohentry') lohEntryDev();
  else play(id);
}
loadArm().then(() => { rig.attachLooks(); stage.invalidate(); })
  .finally(() => { if (!pendingQAJump(qaStart)) location.hash === '#lohentry' ? lohEntryDev() : title(); });
