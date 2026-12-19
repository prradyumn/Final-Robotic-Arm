// Suit-up (Draft 13): each Mk level-up as a short, skippable hero sequence. The world steps back into a dark studio,
// the new parts fly in and lock with a slow-motion beat, sparks and a light bar running along the arm, the camera
// cuts to a second close-up with a caption, then orbits 270° and cranes up while the arm flexes. Mk4 also lights its
// LEDs one by one and boots a readout of its four joints.
// Camera paths are authored in Blender (tools/world/shots.py → src/assets/shots.json), in cm from the shoulder.
// Timing: one paused master timeline, driven by a real-time tween through a closed-form slow-motion warp (never
// tween a timeline's timeScale). Skip kills the driver and settles everything. Nothing here adds a light, a texture
// file or a model: only the arm's own parts move. Reduced motion falls back to the short ceremony.
import * as THREE from 'three';
import gsap from 'gsap';
import { h } from './ui.js';

let SHOTS = null;
export function loadShots() {
  if (!SHOTS) SHOTS = fetch('src/assets/shots.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return SHOTS;
}
// Camera state at time t (s) along a shot: linear between the 24 fps samples Blender baked.
function sample(shot, t) {
  const f = shot.f, x = Math.max(0, Math.min(f.length - 1, t * shot.fps)), i = Math.min(f.length - 2, Math.floor(x)), k = x - i;
  const a = f[i], b = f[i + 1];
  return a.map((v, j) => v + (b[j] - v) * k);
}

const PLAN = {
  elbow: { look: 2, lock: 'ins_elbow', second: 'ins_hand', cap: ['ELBOW', 'Mk2 · +1 degree of freedom: the arm can bend'] },
  shoulder: { look: 3, lock: 'ins_shoulder', second: 'ins_base', cap: ['REINFORCED SHOULDER', 'Mk3 · counterweight and a stronger mount'] },
  hand: { look: 4, lock: 'ins_hand', second: 'ins_led', cap: ['GRIPPER + CONTROL', 'Mk4 · 4 degrees of freedom · lights on'], boot: true },
};

const ZERO = new THREE.Vector3();
let glowTex = null;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(160,255,240,.8)'); gr.addColorStop(1, 'rgba(31,168,152,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

export async function suitUp(g, part) {
  const { stage, rig, ui, audio } = g;
  const plan = PLAN[part];
  const shots = await loadShots();
  if (!plan || !shots || stage.reduced) return rig.ceremony(part, audio);

  // ---- set the stage -----------------------------------------------------------------------------------------
  const c = stage.camera;
  const back = { pos: c.position.toArray(), look: stage.target.toArray(), fov: c.fov };
  const pose0 = { ...rig.angles };
  const par0 = stage.parallax.on; stage.parallax.on = false;
  rig.setLook(plan.look);
  rig.set({ base: 0, shoulder: 35, elbow: -45, grip: 10 });
  rig.root.updateMatrixWorld(true);
  const O = rig.shoulderWorld();
  // The shots were framed on an 8 + 12 cm arm; a close-up follows the real elbow / tip if this arm differs.
  const E = rig.elbow.getWorldPosition(new THREE.Vector3()).sub(O), T = rig.tipWorld().sub(O);
  const d35 = Math.PI * 35 / 180, d10 = -Math.PI * 10 / 180;
  const E0 = new THREE.Vector3(8 * Math.cos(d35), 8 * Math.sin(d35), 0), T0 = E0.clone().add(new THREE.Vector3(14.4 * Math.cos(d10), 14.4 * Math.sin(d10), 0));
  const OFF = { ins_elbow: E.clone().sub(E0), ins_hand: T.clone().sub(T0), ins_led: T.clone().sub(T0).multiplyScalar(0.5) };
  let off = null;
  const cam = (s) => { const o = off || ZERO; c.position.set(O.x + s[0] + o.x, O.y + s[1] + o.y, O.z + s[2] + o.z); stage.target.set(O.x + s[3] + o.x, O.y + s[4] + o.y, O.z + s[5] + o.z); c.fov = s[6]; c.updateProjectionMatrix(); stage.invalidate(); };

  const app = ui.app;
  const plate = g.plate;
  const lamp0 = g.lamp ? g.lamp.intensity : null;
  if (g.lamp) gsap.to(g.lamp, { intensity: lamp0 * 1.6, duration: 0.5 });
  const vignWas = g.vign && g.vign.classList.contains('on');
  const gain0 = g.inWorld && g.world && g.world.uGain ? g.world.uGain.value : null;
  const bars = h('div', { class: 'cine-bars' }, h('i'), h('i'));
  const flash = h('div', { class: 'cine-flash' });
  const skip = h('button', { class: 'cine-skip' }, 'Skip ▸');
  ui.overlay.append(bars, flash, skip);
  app.classList.add('suiting');
  g.focus(true);
  gsap.to(plate, { opacity: 0.12, duration: 0.5 });
  if (gain0 != null) gsap.to(g.world.uGain, { value: 0.3, duration: 0.5, onUpdate: () => stage.invalidate() });
  // A pool of light on the bench under the arm (one unlit, additive disc).
  const pool = new THREE.Mesh(new THREE.CircleGeometry(24, 48), new THREE.MeshBasicMaterial({ map: glow(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffe2b0 }));
  pool.rotation.x = -Math.PI / 2; const R0 = rig.root.getWorldPosition(new THREE.Vector3()); pool.position.set(R0.x + 6, R0.y + 0.08, R0.z);
  const bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false }));
  bar.scale.set(7, 7, 1);
  g.set.add(pool, bar);
  gsap.to(pool.material, { opacity: 0.55, duration: 0.6, onUpdate: () => stage.invalidate() });

  // The new parts start far out on the camera side, tiny and spun.
  const P = (s) => rig.part(s);
  const targets = (part === 'elbow' ? [P('elbow'), P('foreBody'), rig.wrist] : part === 'shoulder' ? [P('shoulder'), P('upperBody')] : [rig.wrist, P('foreBody')]).filter(Boolean);
  const saved = targets.map((o) => ({ o, p: o.position.clone(), r: o.rotation.z, s: o.scale.clone() }));
  saved.forEach(({ o, p, s }, i) => { o.position.set(p.x - 5 - i * 2, p.y + 16, p.z + 22); o.scale.set(s.x * 0.12, s.y * 0.12, s.z * 0.12); o.rotation.z += Math.PI * 1.5; });
  // Mk4: the LED strips start dark and light up in a run along the arm.
  const leds = [];
  if (plan.boot && rig.looks) ['base', 'yaw', 'shoulder', 'upperBody', 'elbow', 'foreBody', 'wrist'].forEach((s) => { const hd = rig.looks[4][s]; if (hd) hd.userData.meshes.forEach((m) => { if (m.material.name === 'led') { leds.push(m.material); m.material.emissiveIntensity = 0; } }); });

  // ---- the master timeline (master seconds) ------------------------------------------------------------------
  const tl = gsap.timeline({ paused: true });
  const run = (name, at, dur) => { const s = shots[name]; if (!s) return; const o = { t: 0 }; const go = () => { off = OFF[name] || null; cam(sample(s, o.t)); }; tl.to(o, { t: s.dur, duration: dur || s.dur, ease: 'none', onUpdate: go, onStart: go }, at); };
  run('hero_in', 0, 0.9);
  tl.call(() => audio.whoosh(), null, 0.3);
  saved.forEach(({ o, p, r, s }, i) => {
    const at = 0.35 + i * 0.12;
    tl.to(o.position, { x: p.x, y: p.y, z: p.z, duration: 0.75, ease: 'power3.in' }, at)
      .to(o.scale, { x: s.x, y: s.y, z: s.z, duration: 0.75, ease: 'power2.out' }, at)
      .to(o.rotation, { z: r, duration: 0.75, ease: 'power2.out' }, at);
  });
  const LOCK = 0.35 + (saved.length - 1) * 0.12 + 0.75;
  run(plan.lock, 0.8, LOCK + 0.55 - 0.8);
  tl.call(() => {
    rig.root.updateMatrixWorld(true);
    const at = targets[0].getWorldPosition(new THREE.Vector3());
    rig.sparks(at, { n: stage.high ? 120 : 60 }); stage.shake(0.9, 0.5);
    audio.snap(); audio.drum();
    gsap.fromTo(flash, { opacity: 0.55 }, { opacity: 0, duration: 0.35 });
    rig.sweep();
  }, null, LOCK);
  // The light bar runs shoulder → tip.
  const lb = { k: 0 };
  tl.to(lb, { k: 1, duration: 0.7, ease: 'power2.inOut', onUpdate: () => {
    const a = rig.shoulderWorld(), b = rig.tipWorld(); bar.position.lerpVectors(a, b, lb.k); bar.material.opacity = Math.sin(Math.PI * lb.k) * 0.95; stage.invalidate();
  } }, LOCK + 0.05);
  // Second close-up and its caption.
  const S2 = LOCK + 0.55;
  run(plan.second, S2, 1.1);
  tl.call(() => ui.nameCard(plan.cap[0], plan.cap[1], 2600), null, S2 + 0.1);
  if (leds.length) {
    const L = { k: 0 };
    tl.to(L, { k: 1, duration: 0.9, ease: 'none', onUpdate: () => { leds.forEach((m, i) => { m.emissiveIntensity = 2.6 * Math.max(0, Math.min(1, L.k * leds.length - i)); }); stage.invalidate(); } }, S2 + 0.1);
    tl.call(() => audio.chime(0.25), null, S2 + 0.9);
  }
  // Orbit and crane up while the arm flexes.
  const OR = S2 + 1.1;
  run('orbit', OR, 3.2);
  tl.call(() => audio.whirr(3), null, OR + 0.2);
  const A = rig.angles;
  tl.to(A, { shoulder: 62, elbow: rig.mode === 'mk1' ? 0 : 70, grip: 0, duration: 0.7, ease: 'power2.inOut', onUpdate: () => rig.apply() }, OR + 0.3);
  if (rig.fingers[0].pivot.visible) tl.to(A, { grip: 70, duration: 0.2, yoyo: true, repeat: 1, onUpdate: () => rig.apply() }, OR + 1.1);
  tl.to(A, { shoulder: 35, elbow: -45, grip: 10, duration: 0.8, ease: 'power2.inOut', onUpdate: () => rig.apply() }, OR + 1.8);
  let boot = null;
  if (plan.boot) tl.call(() => { boot = bootReadout(ui, audio); }, null, OR + 0.4);
  const END = OR + 3.2;
  tl.to({}, { duration: 0.01 }, END);

  // ---- drive it: real time → master time, slow motion around the lock ---------------------------------------
  const slow = { a: LOCK - 0.12, b: LOCK + 0.22, k: 0.22 };   // master seconds [a, b] play at k× speed
  const realOf = (m) => (m <= slow.a ? m : m <= slow.b ? slow.a + (m - slow.a) / slow.k : slow.a + (slow.b - slow.a) / slow.k + (m - slow.b));
  const masterOf = (r) => { const ra = slow.a, rb = realOf(slow.b); return r <= ra ? r : r <= rb ? slow.a + (r - ra) * slow.k : slow.b + (r - rb); };
  const drv = { r: 0 };
  let done;
  const finished = new Promise((res) => (done = res));
  const driver = gsap.to(drv, { r: realOf(END), duration: realOf(END), ease: 'none', onUpdate: () => tl.time(masterOf(drv.r)), onComplete: () => done() });
  const onKey = (e) => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); doSkip(); } };
  const doSkip = () => { driver.kill(); tl.progress(1, true); done(); };
  skip.onclick = () => { audio.click(); doSkip(); };
  addEventListener('keydown', onKey);
  await finished;
  removeEventListener('keydown', onKey);

  // ---- settle: every part home, lights back, the world back -------------------------------------------------
  saved.forEach(({ o, p, r, s }) => { gsap.killTweensOf([o.position, o.scale, o.rotation]); o.position.copy(p); o.scale.copy(s); o.rotation.z = r; });
  leds.forEach((m) => (m.emissiveIntensity = 2.6));
  gsap.killTweensOf(A); rig.set(pose0);
  if (boot) boot.remove();
  [bars, skip].forEach((e) => gsap.to(e, { opacity: 0, duration: 0.3, onComplete: () => e.remove() })); flash.remove();
  app.classList.remove('suiting');
  gsap.to(plate, { opacity: 1, duration: 0.6 });
  if (gain0 != null) gsap.to(g.world.uGain, { value: gain0, duration: 0.6, onUpdate: () => stage.invalidate() });
  if (g.lamp) gsap.to(g.lamp, { intensity: lamp0, duration: 0.6 });
  stage.parallax.on = par0;
  gsap.to(pool.material, { opacity: 0, duration: 0.5, onUpdate: () => stage.invalidate(), onComplete: () => { g.set.remove(pool, bar); pool.geometry.dispose(); pool.material.dispose(); bar.material.dispose(); } });
  if (!vignWas) g.focus(false);
  await stage.shot(back, 0.8, 'power2.inOut');
}

// A helmet-style readout that boots line by line. Mk4's (teal) lists the four joints the students set;
// Lohdaitya's (cls 'red') is a threat scan.
export function readout(ui, audio, { head, rows: lines, foot, cls = '' }) {
  const rows = lines.map(([k, v]) => h('div', { class: 'boot-row' }, h('span', {}, k), h('i'), h('b', {}, v)));
  const footEl = h('div', { class: 'boot-foot' }, foot);
  const el = h('div', { class: `bootup ${cls}` }, h('div', { class: 'boot-head' }, head), ...rows, footEl);
  ui.overlay.append(el);
  const tl = gsap.timeline();
  tl.fromTo(el, { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.35 });
  rows.forEach((r, i) => tl.fromTo(r, { opacity: 0 }, { opacity: 1, duration: 0.15, onStart: () => audio.click() }, 0.35 + i * 0.32));
  tl.fromTo(footEl, { opacity: 0, scale: 1.3 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(2)' }, 0.35 + rows.length * 0.32);
  return { el, remove: () => { tl.kill(); gsap.to(el, { opacity: 0, duration: 0.3, onComplete: () => el.remove() }); } };
}
const bootReadout = (ui, audio) => readout(ui, audio, { head: 'VAJRABAHU ARM · Mk4', rows: [['BASE', '0° ✓'], ['SHOULDER', 'OK ✓'], ['ELBOW', 'OK ✓'], ['GRIP', '45° ✓'], ['DEGREES OF FREEDOM', '4']], foot: 'ONLINE' });
