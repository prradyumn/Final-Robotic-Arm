// Draft 14 · visual storytelling. No new models; one new painting (s13_hold, the bookend).
//
// Camera grammar, used by every beat here and kept by the screens:
//   Lohdaitya is always seen from below (street level, long lens, looking up at the eye);
//   Meera is framed at her eye level (MEERA_EYE); the arm gets close-ups (g.closeOn, suit-up inserts).
//
//   quiet(g, on)       every piece of chrome steps away for a wordless beat (HUD, goal, tray, pins, toasts)
//   breathe(g, o, m)   a card or sprite breathes: 'wheeze' (quick, catching), 'calm' (slow), null stops it
//   threat(g)          Lohdaitya from below for ~1.7 s, with a stomp: the 3D robot in the world, else a tilt
//                      up his painting. The HUD's threat chip opens with it.
//   breath(g, part)    after a suit-up: a silent wide hold of the arm under the lamp, Vajrabahu looking at it
//                      (not at Mk4: he flexes it right after), then the threat. ~4.5 s; a tap skips it.
//   rainTurn(g)        Mk4's emotional turn: the downpour thins and stops, the hiss fades, the light warms.
//   bookend(g)         S13 opens on S1's bridge: the memory (sepia, straining) dissolves into dawn (s13_hold).
import * as THREE from 'three';
import gsap from 'gsap';
import { h } from './ui.js';

export const MEERA_EYE = { pos: [70, 50, 400], look: [-70, 34, 18], fov: 34 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const app = () => document.querySelector('#app');

export function quiet(g, on) { app().classList.toggle('quiet', on); if (on) g.audio.duckMusic && g.audio.duckMusic(4); }

// A tap anywhere (or a key) ends a beat early.
function skipper() {
  let done; const p = new Promise((r) => (done = r));
  // The tap that skips a beat is used up: its click never reaches a control that appears under the finger.
  const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
  const end = (e) => {
    removeEventListener('pointerdown', end, true); removeEventListener('keydown', end, true);
    if (e && e.type === 'pointerdown') { addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => removeEventListener('click', swallow, true), 700); }
    done('skip');
  };
  addEventListener('pointerdown', end, true); addEventListener('keydown', end, true);
  p.stop = () => { removeEventListener('pointerdown', end, true); removeEventListener('keydown', end, true); };
  return p;
}
const hold = (ms, skip) => Promise.race([wait(ms), skip]);

// ------------------------------------------------------------------ breathing
export function breathe(g, o, mode) {
  if (!o) return;
  const u = o.userData;
  if (u._br) { u._br.kill(); u._br = null; o.scale.y = u._sy0; o.position.y = u._py0; o.rotation.z = u._rz0; }
  g._breathers = (g._breathers || new Set()); g._breathers.delete(o);
  if (!mode || g.stage.reduced) return;
  u._sy0 = o.scale.y; u._py0 = o.position.y; u._rz0 = o.rotation.z;
  let minY = 0;
  if (o.geometry) { o.geometry.computeBoundingBox(); minY = o.geometry.boundingBox.min.y; }
  // scale about the feet: the base stays where it stands
  const st = { s: 1, r: 0 };
  const apply = () => { o.scale.y = u._sy0 * st.s; o.position.y = u._py0 - minY * u._sy0 * (st.s - 1); o.rotation.z = u._rz0 + st.r; g.stage.invalidate(); };
  const tl = gsap.timeline({ repeat: -1, onUpdate: apply });
  if (mode === 'wheeze') {
    tl.to(st, { s: 1.03, r: 0.012, duration: 0.26, ease: 'power1.out' })
      .to(st, { s: 1.018, r: -0.008, duration: 0.09, ease: 'none' })   // the catch in her breath
      .to(st, { s: 1.032, r: 0.01, duration: 0.12, ease: 'power1.out' })
      .to(st, { s: 1, r: 0, duration: 0.38, ease: 'power2.in' })
      .to({}, { duration: 0.12 });
  } else {
    tl.to(st, { s: 1.012, duration: 1.5, ease: 'sine.inOut' }).to(st, { s: 1, duration: 1.7, ease: 'sine.inOut' });
  }
  u._br = tl; g._breathers.add(o);
}
export function stopBreathing(g) { (g._breathers ? [...g._breathers] : []).forEach((o) => breathe(g, o, null)); }

// ------------------------------------------------------------------ the threat, from below
function bars() {
  const b = h('div', { class: 'beat-bars' }, h('i'), h('i'));
  app().append(b);
  gsap.fromTo(b.children, { scaleY: 0 }, { scaleY: 1, duration: 0.35, ease: 'power2.out' });
  return () => gsap.to(b.children, { scaleY: 0, duration: 0.3, onComplete: () => b.remove() });
}
// under(): runs while the threat still fills the screen, so the scene behind can change unseen
export async function threat(g, { dur = 1.7, skip, under } = {}) {
  const { stage, world, A, audio } = g;
  if (stage.reduced) { g.stomp(); if (under) under(); return; }
  const c = stage.camera, back = { pos: c.position.toArray(), look: stage.target.toArray(), fov: c.fov };
  const L = g.inWorld && world && world.L3 && world.L3.group.visible ? world.L3 : null;
  const unbar = bars();
  if (L) {
    // street level beside the cart, a long lens up at the eye
    const eye = L.eyeWorld(new THREE.Vector3()), base = L.group.getWorldPosition(new THREE.Vector3());
    // from the street right of the cart (clear of the work lamp), a long lens up at his head and
    // shoulders: from here only they clear the lane's end wall, which is what makes him loom
    const cam = new THREE.Vector3(110, -40, 140);
    const H = Math.max(600, eye.y - base.y);
    const look = eye.clone().add(new THREE.Vector3(0, -0.1 * H, 0));
    const D = cam.distanceTo(look);
    const fov = THREE.MathUtils.clamp(2 * THREE.MathUtils.radToDeg(Math.atan((H * 0.2) / D)), 5, 30);
    stage.cut({ pos: cam.toArray(), look: look.toArray(), fov });
    stage.shot({ fov: fov * 0.86, look: eye.clone().add(new THREE.Vector3(0, -0.05 * H, 0)).toArray() }, dur, 'sine.inOut');
    gsap.delayedCall(0.25, () => g.stomp());
    await hold(dur * 1000, skip || new Promise(() => {}));
    stage.cut(back);
    if (under) under();
  } else if (A.s1_lohdaitya) {
    // his painting, tilting up from the claws to the eye
    const pic = h('div', { class: 'beat-plate', style: `background-image:url(${A.s1_lohdaitya})` });
    const glow = h('div', { class: 'beat-eye' });
    const wrap = h('div', { class: 'beat-wrap' }, pic, glow);
    app().querySelector('#overlay').prepend(wrap);
    gsap.fromTo(wrap, { opacity: 0 }, { opacity: 1, duration: 0.25 });
    gsap.fromTo(pic, { backgroundPosition: '44% 92%' }, { backgroundPosition: '44% 18%', duration: dur + 0.3, ease: 'sine.inOut' });
    gsap.fromTo(glow, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.5, delay: dur * 0.55, ease: 'power2.out' });
    gsap.delayedCall(0.3, () => g.stomp());
    audio.rumble && audio.rumble(dur);
    await hold(dur * 1000, skip || new Promise(() => {}));
    if (under) under();
    await gsap.to(wrap, { opacity: 0, duration: 0.3 });
    wrap.remove();
  }
  unbar();
}

// ------------------------------------------------------------------ a breath after every level-up
export async function breath(g, part) {
  const { stage, rig, A } = g;
  if (stage.reduced) return;
  const skip = skipper();
  quiet(g, true);
  const c = stage.camera, back = { pos: c.position.toArray(), look: stage.target.toArray(), fov: c.fov };
  // the arm alone under the work lamp, rain on the street, nobody talking
  const R = rig.root.getWorldPosition(new THREE.Vector3());
  // low and close from the front-right: the arm big in the foreground; in the street Vajrabahu stands
  // behind the cart where S1/S4 put him, so he is in the frame looking at it
  const far = g.inWorld && part !== 'hand';
  if (far) {
    stage.cut({ pos: [R.x + 38, R.y + 17, R.z + 72], look: [R.x - 40, R.y + 24, R.z - 150], fov: 40 });
    stage.shot({ pos: [R.x + 32, R.y + 16, R.z + 62], look: [R.x - 38, R.y + 23, R.z - 150] }, 3, 'sine.inOut');
  } else {
    stage.cut({ pos: [R.x - 40, R.y + 20, R.z + 80], look: [R.x + 4, R.y + 11, R.z], fov: 32 });
    stage.shot({ pos: [R.x - 32, R.y + 18, R.z + 66], look: [R.x + 3, R.y + 11, R.z] }, 3, 'sine.inOut');
  }
  // Vajrabahu comes to look at what you built (Mk4: he flexes it in the next panel instead)
  let vaj = null, vajEl = null;
  if (part !== 'hand') {
    if (g.inWorld) {
      vaj = g.person('vajra_34', { cols: 1, rows: 1, frames: 1, fps: 0, pos: [R.x - 45, -90, R.z - 330], height: 182, aspect: 0.36, tint: 0x9a9cba, rim: 0x86c2ff }, 'vajBeat');
      if (vaj) breathe(g, vaj, 'calm');
    } else if (A.vajra_34) {
      vajEl = h('img', { class: 'beat-vaj', src: A.vajra_34, alt: '' });
      app().querySelector('#overlay').prepend(vajEl);
      gsap.fromTo(vajEl, { x: 60, opacity: 0 }, { x: 0, opacity: 1, duration: 0.9, delay: 0.5, ease: 'power2.out' });
    }
  }
  let done = false;
  const tidy = () => {   // he leaves and the camera returns while Lohdaitya fills the screen
    if (done) return; done = true;
    if (vaj) { breathe(g, vaj, null); vaj.userData.dispose && vaj.userData.dispose(); g.sprites = g.sprites.filter((s) => s !== vaj); if (g.cast) g.cast.vajBeat = null; }
    if (vajEl) { gsap.killTweensOf(vajEl); vajEl.remove(); }
    stage.cut(back);
  };
  const r = await hold(2800, skip);
  if (r !== 'skip') await threat(g, { dur: 1.6, skip, under: tidy });
  skip.stop();
  tidy();
  quiet(g, false);
}

// ------------------------------------------------------------------ the rain's turn (Mk4)
export async function rainTurn(g) {
  const { audio, world } = g;
  g.rainDone = true;
  audio.rain(false);
  if (g.inWorld && world && world.rain && world.rain.visible) {
    const u = world.rain.material.uniforms.amt;
    gsap.to(u, { value: 0, duration: 3.2, ease: 'sine.in', onUpdate: () => g.stage.invalidate(), onComplete: () => { world.rain.visible = false; world.rainStopped = true; } });
  }
  const wx = document.querySelector('#weather');   // the screen-space rain fades on its own transition, slowed down
  if (wx) { wx.style.transition = 'opacity 2.8s ease-in'; setTimeout(() => (wx.style.transition = ''), 3000); }
  g.rain(false);
  // the light warms: a low sun breaks through for a moment, and the dawn moves on a little
  const sun = h('div', { class: 'beat-sun' });
  app().querySelector('#overlay').prepend(sun);
  gsap.fromTo(sun, { opacity: 0 }, { opacity: 1, duration: 1.8, ease: 'sine.out', yoyo: true, repeat: 1, repeatDelay: 1.4, onComplete: () => sun.remove() });
  if (g.dayK != null) g.dawn(Math.min(1, (g.dayK || 0) + 0.08), 3);
  audio.chime && audio.chime(0.35);
  await wait(1200);
}

// ------------------------------------------------------------------ the bookend (S13)
export async function bookend(g) {
  const { A, ui, audio, stage } = g;
  if (!A.s1_hold || !A.s13_hold) return;
  const plate = (url, filter) => h('div', { style: `position:absolute;inset:-3%;background:url(${url}) center / cover no-repeat;transform-origin:50% 36%;${filter ? `filter:${filter};` : ''}opacity:0` });
  const a = plate(A.s1_hold, 'sepia(.34) saturate(.78) contrast(1.06) brightness(.94)'), b = plate(A.s13_hold);
  const rain = h('canvas', { width: 640, height: 360, style: 'position:absolute;inset:0;width:100%;height:100%;opacity:.45' });
  const vig = h('div', { style: 'position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 50%, rgba(10,6,2,.7) 100%)' });
  const wrap = h('div', { class: 'bookend' }, a, rain, b, vig, h('i'), h('i'));
  app().append(wrap);
  const stopRain = ui.rain(rain);
  const skip = skipper();
  const tl = gsap.timeline();
  tl.fromTo(wrap, { opacity: 0 }, { opacity: 1, duration: 0.6 }, 0);
  tl.set(a, { opacity: 1 }, 0);
  tl.fromTo(a, { scale: 1.02 }, { scale: 1.07, duration: 3.2, ease: 'sine.inOut' }, 0);
  if (!stage.reduced) tl.fromTo(a, { x: -1.2 }, { x: 1.2, duration: 0.09, repeat: 15, yoyo: true, ease: 'none', immediateRender: false }, 0.4);   // the strain
  tl.call(() => { audio.rumble && audio.rumble(2.4); }, null, 0.1);
  // same frame, opposite outcome: the dawn dissolves in over the memory
  tl.to([b], { opacity: 1, duration: 1.8, ease: 'sine.inOut' }, 2.2);
  tl.to(rain, { opacity: 0, duration: 1.4 }, 2.2);
  tl.fromTo(b, { scale: 1.07 }, { scale: 1.11, duration: 4.2, ease: 'sine.out', immediateRender: false }, 2.2);
  tl.call(() => { audio.chime && audio.chime(0.4); }, null, 2.8);
  tl.to(wrap, { opacity: 0, duration: 0.7, ease: 'power1.in' }, 6.4);
  await Promise.race([tl.then(), skip]);
  skip.stop();
  if (tl.progress() < 1) { tl.kill(); await gsap.to(wrap, { opacity: 0, duration: 0.3 }); }
  stopRain(); wrap.remove();
}

// ---- Draft 15 · fit test -------------------------------------------------------------------------------------
// After each new Mk, Meera clips the full-size version onto Vajrabahu's right shoulder for a moment and he tries
// the one new thing it can do: Mk2 bends its elbow to his own chest (near as well as far), Mk3 lifts a stall
// plank with the elbow tucked in (a smaller moment), Mk4 closes its fingers gently around Anaya's hand (hold a
// child without hurting her). Two painted frames, no words; the arm goes back on the cart, and S11's docking
// stays the real fitting. Skip with the panel's Skip button.
export const FIT = { elbow: ['fit_mk2_a', 'fit_mk2_b'], shoulder: ['fit_mk3_a', 'fit_mk3_b'], hand: ['fit_mk4_a', 'fit_mk4_b'] };
export function preloadFit(g, part) { (FIT[part] || []).forEach((k) => { if (g.A[k]) new Image().src = g.A[k]; }); }
export async function fitTest(g, part) {
  const { A, ui, audio, stage } = g;
  const [a, b] = (FIT[part] || []).map((k) => A[k]);
  if (!a || !b || stage.reduced) return;
  const wet = part !== 'hand';   // Mk4 comes after the rain has stopped
  const SFX = {
    elbow: [() => { audio.snap(); audio.thud && audio.thud(); }, () => { audio.whirr(2); setTimeout(() => audio.whirr(2), 260); }],
    shoulder: [() => { audio.snap(); audio.drum && audio.drum(); }, () => { audio.groan && audio.groan(); setTimeout(() => audio.whirr(3), 400); }],
    hand: [() => setTimeout(() => audio.chime(0.3), 300), () => setTimeout(() => audio.chime(0.16), 1300)],   // lights on; the gentle close
  }[part];
  quiet(g, true);
  const P = await ui.panels([
    { layers: [{ img: a, depth: 0.3 }], cam: { from: 1.16, to: 1.03, ease: 'power3.out' }, ms: 2600, rain: wet, sfx: SFX[0] },
    { layers: [{ img: b, depth: 0.3 }], cam: { from: 1.0, to: 1.08, ease: 'sine.inOut' }, ms: part === 'hand' ? 4400 : 3600, rain: wet, sfx: SFX[1] },
  ], { skipFrom: 0 });
  await P.hide();
  quiet(g, false);
}
