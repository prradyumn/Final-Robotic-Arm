// Lohdaitya powers up (Draft 13): the villain's answer to the arm's suit-up, played in S1 right after he lands.
// Red power lines burn up his body from the feet; each armour section seals with sparks and a clank as the
// line passes it (slow motion on the chest); his eye ignites in a close-up; then a low hero arc around him while
// he flexes the claw and a red threat scan boots. ~6 s, skippable through S1's own Skip (`beat`).
// Same rules as the suit-up: one paused master timeline driven through a closed-form slow-motion warp, no new
// lights, textures or models (the line is a uniform in his own shader, loh3d.js; sparks are one Points draw).
// lohCharge() is the short reprise for S10: the line climbs him once, no camera move.
import * as THREE from 'three';
import gsap from 'gsap';
import { readout } from './suitup.js';

const bone = (R, n) => R.root.getObjectByName(n) || R.root.getObjectByName(n.replace(/\./g, ''));
const yOf = (R, n, v = new THREE.Vector3()) => { const b = bone(R, n); return b ? b.getWorldPosition(v).y : null; };

let dotTex = null;
function dot() {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.3, 'rgba(255,150,80,.9)'); gr.addColorStop(1, 'rgba(255,60,20,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  dotTex = new THREE.CanvasTexture(c); return dotTex;
}

// Spark bursts as one Points object: each burst has a start time; positions are closed-form in master time.
function sparkField(n) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: dot(), size: 42, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(2.4, 1.1, 0.5), toneMapped: false, fog: false }));
  pts.frustumCulled = false;
  const P = []; const bursts = [];
  const add = (at, t0, count) => { for (let i = 0; i < count && P.length < n; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 0.9 + 0.1, s = 380 + Math.random() * 520;
    P.push({ o: at.clone(), t0, v: new THREE.Vector3(Math.cos(a) * s * (1 - e * 0.5), e * s, Math.sin(a) * s * (1 - e * 0.5) + 200) }); } bursts.push(t0); };
  const at = (t) => {
    const a = geo.attributes.position.array;
    let alive = 0;
    P.forEach((p, i) => {
      const d = t - p.t0;
      if (d < 0 || d > 0.9) { a[i * 3 + 1] = -1e6; return; }
      alive++;
      a[i * 3] = p.o.x + p.v.x * d; a[i * 3 + 1] = p.o.y + p.v.y * d - 900 * d * d; a[i * 3 + 2] = p.o.z + p.v.z * d;
    });
    geo.attributes.position.needsUpdate = true;
    pts.visible = alive > 0;
  };
  return { pts, add, at, dispose: () => { geo.dispose(); pts.material.dispose(); } };
}

// robot: { R3, group } from lohdaityaEntry (he stands at the landing spot, facing down the lane).
export async function lohPowerUp(g, robot, beat = (p) => p) {
  const { stage, world, audio, ui } = g;
  const R = robot && robot.R3;
  if (!R || stage.reduced) return false;
  const c = stage.camera;
  const back = { pos: c.position.toArray(), look: stage.target.toArray(), fov: c.fov };
  const P = robot.group.getWorldPosition(new THREE.Vector3());
  const GROUND = P.y;
  R.pose('idle', 0); robot.group.updateMatrixWorld(true);
  const head = yOf(R, 'head') ?? GROUND + 1800, top = head + 260;
  const E = new THREE.Vector3(); R.eyeWorld(E);
  const face = new THREE.Vector3(E.x - P.x, 0, E.z - P.z).normalize();   // he faces down the lane
  const yaw0 = Math.atan2(back.pos[0] - P.x, back.pos[2] - P.z);   // shots are placed around the entry's last camera (in front of him)
  const around = (deg, r, y) => { const a = yaw0 + deg * Math.PI / 180; return new THREE.Vector3(P.x + Math.sin(a) * r, y, P.z + Math.cos(a) * r); };

  // the sections that seal as the line passes them, in order up the body
  const SEALS = [['shin.R', 'shin.L'], ['thigh.R', 'thigh.L'], ['chest'], ['head']].map((names) => {
    const pts = names.map((n) => { const b = bone(R, n); return b ? b.getWorldPosition(new THREE.Vector3()) : null; }).filter(Boolean);
    return pts.length ? pts : null;
  }).filter(Boolean);
  const S0 = 0.25, S1 = 2.1;   // the line climbs from feet to the top of his head
  const tAt = (y) => S0 + (S1 - S0) * Math.max(0, Math.min(1, (y - GROUND) / (top - GROUND)));
  const sealT = SEALS.map((pts) => tAt(pts[0].y));
  const chestT = sealT[Math.min(2, sealT.length - 1)];

  const sparks = sparkField(stage.high ? 260 : 120);
  world.group.add(sparks.pts);
  SEALS.forEach((pts, i) => pts.forEach((p) => sparks.add(p.clone().addScaledVector(face, 120), sealT[i], stage.high ? 34 : 16)));
  const flash = document.createElement('div'); flash.className = 'cine-flash red'; ui.overlay.append(flash);
  const bars = document.createElement('div'); bars.className = 'cine-bars'; bars.append(document.createElement('i'), document.createElement('i'));
  ui.overlay.append(bars);

  // ---- state driven by the master timeline
  const st = { sweep: GROUND - 200, pow: 0, eye: 520, claw: 0, yaw: 0, ph: 0, t: 0 };
  const cam = { px: 0, py: 0, pz: 0, lx: 0, ly: 0, lz: 0, fov: 40 };
  const setCam = (pos, look, fov) => Object.assign(cam, { px: pos.x, py: pos.y, pz: pos.z, lx: look.x, ly: look.y, lz: look.z, fov });
  const apply = () => {
    R.pose('idle', (st.t * 0.6) % R.duration('idle'));
    R.look(st.yaw, st.claw, st.ph);
    R.u.sweep.value = st.sweep; R.u.pow.value = st.pow;
    R.eyeWorld(E); E.addScaledVector(face, 20); world.eye(E, st.eye);
    sparks.at(st.t);
    c.position.set(cam.px, cam.py, cam.pz); stage.target.set(cam.lx, cam.ly, cam.lz); c.fov = cam.fov; c.updateProjectionMatrix();
    stage.invalidate();
  };
  const tl = gsap.timeline({ paused: true, onUpdate: apply });
  tl.to(st, { t: 7, duration: 7, ease: 'none' }, 0);

  // 0.0 FEET → CHEST: low by his right foot, tilting up with the line
  const feetPos = around(-28, 1500, GROUND + 60);
  const tilt = { k: 0 };
  tl.call(() => { setCam(feetPos, new THREE.Vector3(P.x, GROUND + 120, P.z), 44); audio.riser && audio.riser(2.2); }, null, 0);
  tl.fromTo(tilt, { k: 0 }, { k: 1, duration: S1 - 0.1, ease: 'sine.inOut', immediateRender: false, onUpdate: () => {
    const p = feetPos.clone().lerp(around(-22, 1250, GROUND + 120), tilt.k);
    setCam(p, new THREE.Vector3(P.x, GROUND + 250 + (head - 400 - GROUND) * tilt.k, P.z), 46 - 6 * tilt.k);
  } }, 0);
  tl.fromTo(st, { sweep: GROUND - 200, pow: 1 }, { sweep: top, duration: S1 - S0, ease: 'none', immediateRender: false }, S0);
  sealT.forEach((t, i) => tl.call(() => {
    audio.snap(); audio.thud(); stage.shake(i === 2 ? 1.6 : 0.7, 0.4);
    if (i === 2) { gsap.fromTo(flash, { opacity: 0.5 }, { opacity: 0, duration: 0.4 }); audio.boom ? audio.boom() : audio.drum(); }
  }, null, t));
  // 2.2 THE EYE: a close-up on his head, the eye blazes
  const eyeAt = new THREE.Vector3(); R.eyeWorld(eyeAt);
  const EYE0 = S1 + 0.1;
  tl.call(() => { R.eyeWorld(eyeAt); setCam(eyeAt.clone().addScaledVector(face, 1300).add(new THREE.Vector3(0, -260, 0)).add(around(-90, 260, 0).sub(new THREE.Vector3(P.x, 0, P.z))), eyeAt, 26); audio.cue('loh_eye') || audio.sting(); }, null, EYE0);
  const push = { k: 0 };
  tl.fromTo(push, { k: 0 }, { k: 1, duration: 0.8, ease: 'power2.out', immediateRender: false, onUpdate: () => { cam.fov = 26 - 7 * push.k; } }, EYE0);
  tl.fromTo(st, { eye: 300 }, { eye: 1500, duration: 0.18, ease: 'power2.out', immediateRender: false }, EYE0 + 0.15)
    .to(st, { eye: 700, duration: 0.5, ease: 'sine.inOut' }, EYE0 + 0.35);
  tl.call(() => gsap.fromTo(flash, { opacity: 0.6 }, { opacity: 0, duration: 0.5 }), null, EYE0 + 0.15);
  // 3.0 THE ARC: low hero angle, sweeping across his front and craning up, while he turns his head and flexes
  const ARC = EYE0 + 0.9, ARCD = 3.0;
  const arc = { k: 0 };
  tl.fromTo(arc, { k: 0 }, { k: 1, duration: ARCD, ease: 'sine.inOut', immediateRender: false, onUpdate: () => {
    const k = arc.k;
    setCam(around(-85 + 77 * k, 2500, GROUND + 60 + 420 * k), new THREE.Vector3(P.x, GROUND + 1150 + 60 * k, P.z), 58 - 4 * k);   // stays in the open junction: the lane's buildings start ~22 m in front of him
  } }, ARC);
  tl.fromTo(st, { yaw: 0 }, { yaw: -0.35, duration: ARCD * 0.6, ease: 'sine.inOut', immediateRender: false }, ARC);
  tl.fromTo(st, { claw: 0, ph: 0 }, { claw: 0.5, ph: 10, duration: ARCD, ease: 'none', immediateRender: false }, ARC);
  tl.to(st, { pow: 0.35, duration: ARCD, ease: 'sine.inOut' }, ARC);
  tl.call(() => audio.rumble && audio.rumble(2.4), null, ARC + 0.2);
  let scan = null;
  tl.call(() => { scan = readout(ui, audio, { cls: 'red', head: 'THREAT SCAN', rows: [['LOHDAITYA', 'DEMOLITION ROBOT'], ['CONTROL', 'HACKED'], ['ARMOUR', 'SEALED'], ['HEADING', 'OLD CITY']], foot: '30 km AWAY' }); }, null, ARC + 0.3);
  const END = ARC + ARCD + 0.6;
  tl.to({}, { duration: 0.01 }, END);

  // ---- drive: slow motion around the chest seal
  const slow = { a: chestT - 0.15, b: chestT + 0.3, k: 0.25 };
  const realOf = (m) => (m <= slow.a ? m : m <= slow.b ? slow.a + (m - slow.a) / slow.k : slow.a + (slow.b - slow.a) / slow.k + (m - slow.b));
  const masterOf = (r) => { const rb = realOf(slow.b); return r <= slow.a ? r : r <= rb ? slow.a + (r - slow.a) * slow.k : slow.b + (r - rb); };
  const drv = { r: 0 };
  tl.time(0);
  const driver = gsap.to(drv, { r: realOf(END), duration: realOf(END), ease: 'none', onUpdate: () => tl.time(Math.min(END, masterOf(drv.r))) });
  await beat(driver.then());

  // ---- settle (also after a skip): standing, eye lit, the charge cooling off, camera back on the entry's last frame
  driver.kill(); tl.kill();
  if (scan) scan.remove();
  sparks.pts.removeFromParent(); sparks.dispose();
  [flash, bars].forEach((e) => gsap.to(e, { opacity: 0, duration: 0.3, onComplete: () => e.remove() }));
  R.pose('idle', 0); R.u.sweep.value = top;
  gsap.to(R.u.pow, { value: 0, duration: 1.5, ease: 'sine.inOut', onUpdate: () => stage.invalidate() });
  R.eyeWorld(E); E.addScaledVector(face, 20); world.eye(E, 520);
  stage.cut(back);
  return true;
}

// S10: the short reprise. The line climbs him once and the eye flares; the camera never moves (the monitor
// framing depends on it). R is the fight's Loh3D; resolves when the charge has cooled.
export function lohCharge(g, R, dur = 1.3) {
  const { stage, audio } = g;
  R.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(R.root);
  const st = { y: box.min.y - 20 };
  R.u.band.value = Math.max(8, (box.max.y - box.min.y) * 0.06);
  audio.riser && audio.riser(dur);
  const tl = gsap.timeline({ onUpdate: () => { R.u.sweep.value = st.y; stage.invalidate(); } });
  tl.set(R.u.pow, { value: 1 }, 0)
    .to(st, { y: box.max.y + 20, duration: dur, ease: 'power1.in' }, 0)
    .call(() => { audio.snap(); audio.thud(); stage.shake(0.5, 0.4); }, null, dur)
    .to(R.u.pow, { value: 0, duration: 1.2, ease: 'sine.inOut' }, dur + 0.2);
  return tl;
}
