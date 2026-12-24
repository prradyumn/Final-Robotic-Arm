// Lohdaitya's hero entry in S1 (~7 s): he falls out of the night sky, slams into the far end of the
// mandi lane, the impact hits the camera, and he rises with his red eye igniting.
//
// One master timeline drives everything (camera, sprite frames, effects, shader clocks), so Skip is a
// single kill and tests can step it with gsap.updateRoot(). Slow motion scales only this timeline, so
// the UI, the flash and the camera shake keep real time. Every effect is one draw call, every texture
// is drawn on a canvas once, and nothing allocates per frame.
import * as THREE from 'three';
import gsap from 'gsap';
import { makeLoh, preloadLoh } from './loh3d.js';

const GROUND = -90;
// The baked lane is only ~4.5 m wide and ends at z = -2800, so the 25 m giant lands in the open junction
// beyond its mouth, on a ground plane added for the entry. He drops almost straight down, drifting toward us.
const LAND = new THREE.Vector3(300, GROUND, -5000);
const FROM = new THREE.Vector3(1100, GROUND + 9000, -6500);
const VDIR = LAND.clone().sub(FROM).normalize();

// Slow motion as a time warp: real seconds → entry seconds. Normal speed up to the impact, x0.22 for
// 0.45 s, then a linear ramp back to x1 over 0.3 s. A closed form, so stepping the clock is exact
// (tweening a timeline's timeScale re-aligns its start and can rewind the playhead past the impact).
const SLOW = { at: 2.5, k: 0.22, hold: 0.45, ramp: 0.3 };
function warp(r, on) {
  const { at, k, hold, ramp } = SLOW;
  if (!on || r <= at) return r;
  if (r <= at + hold) return at + k * (r - at);
  const x = r - at - hold;
  if (x <= ramp) return at + k * hold + k * x + (1 - k) * x * x / (2 * ramp);
  return at + k * hold + k * ramp + (1 - k) * ramp / 2 + (x - ramp);
}
const unwarp = (e, on) => { let lo = e, hi = e + 2; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (warp(m, on) < e) lo = m; else hi = m; } return hi; };
const DEG = Math.PI / 180;

// sheet_loh_land (4x4): where the red eye is in each frame (from left, from top) and the gap under the
// feet (frames are bottom-aligned with a small margin), both measured from the sheet's pixels.
const EYE = [[0.63, 0.235], [0.669, 0.227], [0.641, 0.28], [0.613, 0.514], [0.629, 0.493], [0.638, 0.51], [0.635, 0.498], [0.64, 0.491],
  [0.637, 0.498], [0.655, 0.515], [0.659, 0.467], [0.658, 0.398], [0.646, 0.304], [0.636, 0.254], [0.632, 0.239], [0.63, 0.235]];
const FOOT = [474, 475, 475, 488, 488, 488, 488, 488, 488, 489, 476, 476, 477, 477, 477, 477].map((b) => 1 - b / 499.75);

// The shots. The sky tear looks up past the string lights. A ~10 m wall closes the lane at z = -2780, so the
// impact wide looks down over it from above the rooftops (crater, ring and feet visible, the wall top as a
// foreground edge); the rise is just past the wall, under open sky, so no string lights cross him.
const SHOT = {
  sky: { pos: [40, -60, 300], look: [400, 4300, -3600], fov: 38 },
  rooftop: { pos: [-320, 950, 420], fov: 22 },
  impact: { pos: [150, 1900, -2400], look: [300, 1100, -5000], fov: 50 },
  riseA: { pos: [60, -60, -2900], look: [300, 1500, -5000], fov: 42 },
  riseB: { pos: [40, -70, -3100], look: [300, 1700, -5000], fov: 34 },
};

// ------------------------------------------------------------------ canvas textures (drawn once per entry)
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// White-hot core, orange edges; bright at the head (top), gone at the tail.
const trailTex = () => canvasTex(64, 256, (g, w, h) => {
  // a flame, not a bar: each row is a soft white-to-orange band whose width tapers from the head to the tail
  for (let y = 0; y < h; y++) {
    const k = y / (h - 1), hw = (w / 2) * (0.12 + 0.88 * Math.pow(k, 2.2)), x = g.createLinearGradient(w / 2 - hw, 0, w / 2 + hw, 0);
    [[0, 'rgba(255,90,20,0)'], [0.25, 'rgba(255,110,40,.4)'], [0.5, 'rgba(255,246,226,1)'], [0.75, 'rgba(255,110,40,.4)'], [1, 'rgba(255,90,20,0)']].forEach(([o, c]) => x.addColorStop(o, c));
    g.fillStyle = x; g.fillRect(w / 2 - hw, y, hw * 2, 1);
  }
  g.globalCompositeOperation = 'destination-in';
  // the head (at his body) is the bottom row of the canvas as the ribbon is built; it fades to nothing up the tail
  const y = g.createLinearGradient(0, h, 0, 0); y.addColorStop(0, 'rgba(0,0,0,1)'); y.addColorStop(0.08, 'rgba(0,0,0,.95)'); y.addColorStop(0.55, 'rgba(0,0,0,.25)'); y.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = y; g.fillRect(0, 0, w, h);
});
const ringTex = (inner, peak) => canvasTex(256, 256, (g) => {
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,220,170,0)'); r.addColorStop(inner, 'rgba(255,220,170,0)');
  r.addColorStop(peak, 'rgba(255,240,215,1)'); r.addColorStop(1, 'rgba(255,200,140,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
});
// A lumpy smoke puff: a few soft blobs over one another.
const puffTex = () => canvasTex(128, 128, (g) => {
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, d = i ? 22 : 0, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, rr = i ? 30 : 44;
    const r = g.createRadialGradient(x, y, 0, x, y, rr); r.addColorStop(0, 'rgba(235,228,220,.55)'); r.addColorStop(1, 'rgba(235,228,220,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  }
});
// Dark scorch with cracks running out of it.
const craterTex = () => canvasTex(512, 512, (g) => {
  const r = g.createRadialGradient(256, 256, 0, 256, 256, 250);
  r.addColorStop(0, 'rgba(8,6,10,.92)'); r.addColorStop(0.35, 'rgba(12,10,14,.75)'); r.addColorStop(0.62, 'rgba(14,12,16,.25)'); r.addColorStop(1, 'rgba(14,12,16,0)');
  g.fillStyle = r; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(4,3,6,.9)'; g.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    let a = (i / 16) * Math.PI * 2 + Math.random() * 0.3, x = 256 + Math.cos(a) * 40, y = 256 + Math.sin(a) * 40, wdt = 6;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 9; s++) { a += (Math.random() - 0.5) * 0.7; x += Math.cos(a) * 24; y += Math.sin(a) * 24; g.lineWidth = wdt; g.lineTo(x, y); wdt *= 0.82; }
    g.stroke();
  }
});
// Anamorphic lens streak: red, white at the centre, thin.
const streakTex = () => canvasTex(256, 32, (g, w, h) => {
  const x = g.createLinearGradient(0, 0, w, 0);
  [[0, 'rgba(255,30,20,0)'], [0.35, 'rgba(255,40,30,.5)'], [0.5, 'rgba(255,235,225,1)'], [0.65, 'rgba(255,40,30,.5)'], [1, 'rgba(255,30,20,0)']].forEach(([o, c]) => x.addColorStop(o, c));
  g.fillStyle = x; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  const y = g.createLinearGradient(0, 0, 0, h); y.addColorStop(0, 'rgba(0,0,0,0)'); y.addColorStop(0.5, 'rgba(0,0,0,1)'); y.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = y; g.fillRect(0, 0, w, h);
});

// ------------------------------------------------------------------ one-draw particle systems
// Dust: instanced camera-facing puffs, all motion in the shader from one clock uniform.
function dustCloud(n, tex) {
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  geo.instanceCount = n;
  const dir = new Float32Array(n * 3), seed = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
    dir.set([Math.cos(a), Math.sin(a) * 0.8, 500 + Math.random() * 600], i * 3);   // outward along the ground (a little less toward/away from the lens)
    seed.set([0.7 + Math.random() * 0.6, Math.random(), Math.random()], i * 3);
  }
  geo.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 3));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, uT: { value: -1 }, uO: { value: LAND.clone() }, col: { value: new THREE.Color(0.62, 0.52, 0.48) } },
    vertexShader: `attribute vec3 aDir; attribute vec3 aSeed; uniform float uT; uniform vec3 uO; varying vec2 vUv; varying float vA;
      void main(){ vUv = uv; float t = max(uT, 0.); float k = 1. - exp(-t * 1.8);
        vec3 c = uO + vec3(aDir.x, 0., aDir.y) * aDir.z * k + vec3(0., 120. + t * (120. + 160. * aSeed.y), 0.);
        float s = mix(260., 850., k) * aSeed.x; float a = aSeed.z * 6.283 + t * 0.25;
        vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * s;
        vec4 mv = viewMatrix * vec4(c, 1.); mv.xy += q; gl_Position = projectionMatrix * mv;
        vA = step(0.0001, uT) * smoothstep(0., .06, t) * (1. - smoothstep(0.6, 2.5, t)) * 0.55; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 col; varying vec2 vUv; varying float vA;
      void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(col * c.rgb, c.a * vA);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.userData.extra = base;
  return m;
}
// Debris: ballistic chunks (velocity + gravity) computed in the shader; a few are orange-hot.
function debrisCloud(n) {
  const geo = new THREE.BufferGeometry();
  const vel = new Float32Array(n * 3), hot = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, out = 200 + Math.random() * 700;
    vel.set([Math.cos(a) * out, 500 + Math.random() * 1000, Math.sin(a) * out * 0.8], i * 3);
    hot[i] = Math.random() < 0.15 ? 1 : 0;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
  geo.setAttribute('aHot', new THREE.BufferAttribute(hot, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: -1 }, uO: { value: LAND.clone() }, vh: { value: 720 } },
    vertexShader: `attribute vec3 aVel; attribute float aHot; uniform float uT; uniform vec3 uO; uniform float vh; varying float vHot; varying float vA;
      void main(){ float t = max(uT, 0.); vec3 p = uO + vec3(0., 120., 0.) + aVel * t + vec3(0., -490. * t * t, 0.); p.y = max(p.y, uO.y + 6.);
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = mix(14., 40., fract(aVel.x * 0.013)) * projectionMatrix[1][1] * vh * 0.5 / -mv.z;
        vHot = aHot * (1. - smoothstep(0.2, 1.2, t)); vA = step(0.0001, uT) * (1. - smoothstep(1.0, 1.5, t)); }`,
    fragmentShader: `varying float vHot; varying float vA;
      void main(){ vec2 q = gl_PointCoord - .5; if (dot(q, q) > .2) discard;
        gl_FragColor = vec4(mix(vec3(.16, .15, .16), vec3(2.2, .9, .3), vHot), vA);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const p = new THREE.Points(geo, mat); p.frustumCulled = false;
  return p;
}
const flatQuad = (size, tex, { color = 0xffffff, opacity = 1, additive = true, fog = true } = {}) => {
  const geo = new THREE.PlaneGeometry(size, size); geo.rotateX(-Math.PI / 2);
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, toneMapped: false, fog,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -2 }));
};

// Start loading the 3D robot early (the cover calls this in idle time). The painted landing sheet (~570 KB) is
// only the fallback, so it is fetched only if the robot is still not ready 1.5 s into the entry (see below).
export function preloadEntry() { preloadLoh(); }
// The rigged robot's shots: framed for a ~20 m 3D body (the sprite's frames had margin around him).
const SHOT3D = {
  impact: { pos: [-900, 1700, -2300], look: [300, 550, -5000], fov: 46 },
  riseA: { pos: [-700, 300, -3100], look: [300, 900, -5000], fov: 52 },
  riseB: { pos: [-700, 60, -3050], look: [300, 1100, -5000], fov: 50 },
};
// sheet frame (continuous) → clip and time: 0-2 the dive (looping fall), 3-9 the crouched landing, 10-15 the rise
function clipAt(f, t) {
  if (f < 2.999) return ['fall', t % 1];
  if (f < 9.999) return ['land', Math.min(0.5, (f - 3) / 7 * 0.5)];
  return ['rise', Math.min(1.6, (f - 10) / 5.999 * 1.6)];
}
const shadowTex = () => canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,.85)'); r.addColorStop(0.55, 'rgba(0,0,0,.45)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });

// Plays the entry and resolves when it ends or is skipped. Returns { end() }: the landed Lohdaitya and
// his crater stay until S1 calls end(); then the standing billboard and setThreat() take over again.
export async function lohdaityaEntry(g, beat = (p) => p) {
  const { stage, world, audio, A, ui } = g;
  const cam = stage.camera, reduced = stage.reduced, low = !stage.high;
  const S = A.sheet_loh_land
    ? { url: A.sheet_loh_land, cols: 4, rows: 4, frames: 16, H: 2800, aspect: 490.75 / 499.75, eye: (f) => EYE[f], foot: (f) => FOOT[f] }
    : { url: A.lohdaitya_cut, cols: 1, rows: 1, frames: 1, H: 2700, aspect: 0.8, eye: () => [0.661, 0.23], foot: () => 0 };
  // The rigged 3D robot if it loads in time; the painted sheet otherwise.
  const backup = setTimeout(() => { if (A.sheet_loh_land) world.sheet(A.sheet_loh_land, 4, 4); }, 1500);
  const R3 = await Promise.race([makeLoh({ env: stage.envNight }), new Promise((r) => setTimeout(() => r(null), 4000))]);
  clearTimeout(backup);
  if (!R3 && A.sheet_loh_land) {   // fallback: give the painted sheet up to 3 s so the dive never opens on a blank card
    const t = world.sheet(A.sheet_loh_land, 4, 4);
    for (let i = 0; i < 60 && !(t.image && t.image.complete); i++) await new Promise((r) => setTimeout(r, 50));
  }
  const SH = R3 ? { ...SHOT, ...SHOT3D } : SHOT;
  if (R3) { S.H = 2000; S.aspect = 0.8; }
  const W = S.H * S.aspect;
  world.lohShow(false);
  if (world.rain) world.rain.visible = true;
  const fog = stage.scene.fog, fog0 = fog ? fog.density : 0;

  // Lohdaitya for the entry: the landing sheet, frames chosen by the timeline.
  let loh, shadow, card, tint, tintStreet, tintHot, shadowT = null;
  if (R3) {
    loh = new THREE.Group(); loh.add(R3.group);
    shadowT = shadowTex();
    shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowT, transparent: true, depthWrite: false, opacity: 0 }));
    shadow.scale.setScalar(2200); loh.add(shadow);
    card = R3.group;
    loh.userData.frame = () => {}; loh.userData.dispose = () => { R3.dispose(); shadow.geometry.dispose(); shadow.material.dispose(); shadowT.dispose(); loh.removeFromParent(); };
  } else {
    loh = world.sprite(S.url, { cols: S.cols, rows: S.rows, frames: S.frames, fps: 0, height: S.H, aspect: S.aspect, pos: FROM.toArray(), tint: 0xa898a8, rim: 0xff7a5a, fogScale: 0.42 });
    [shadow, card] = loh.children;
    if (loh.userData.contact) loh.userData.contact.visible = false;   // he is airborne; his own shadow grows below
    tint = card.material.uniforms.tint.value; tintStreet = tint.clone(); tintHot = new THREE.Color(1.5, 0.95, 0.75);
  }
  loh.position.copy(FROM);
  world.group.add(loh);

  // Everything else that exists only for the entry lives in one group, disposed in one go.
  const fx = new THREE.Group(); world.group.add(fx);
  const tex = { trail: trailTex(), ring: ringTex(0.78, 0.93), ring2: ringTex(0.9, 0.97), puff: puffTex(), streak: streakTex() };
  // colour > 1 on purpose: additive and not tone-mapped, so the core burns white-hot (and blooms on the high tier)
  const trail = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0),
    new THREE.MeshBasicMaterial({ map: tex.trail, color: new THREE.Color(3.2, 1.7, 0.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  trail.matrixAutoUpdate = false; trail.frustumCulled = false;
  const ring = flatQuad(2, tex.ring, { color: 0xffd9a8, fog: false }), ring2 = flatQuad(2, tex.ring2, { color: 0xffe9cc, fog: false });
  for (const r of [ring, ring2]) { r.position.copy(LAND).y += 3; r.visible = false; }
  const dust = dustCloud(low ? 6 : 10, tex.puff); dust.visible = false;
  const debris = debrisCloud(low ? 40 : 80); debris.visible = false;
  const streak = new THREE.Mesh(new THREE.PlaneGeometry(1400, 70),
    new THREE.MeshBasicMaterial({ map: tex.streak, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  streak.visible = false;
  fx.add(trail, ring, ring2, dust, debris, streak);
  // The junction he lands in: one dark wet ground plane past the lane's end (the baked district stops there).
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(30000, 16000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0f0e16, fog: true }));
  plaza.position.set(300, GROUND - 0.5, -2790 - 8000);
  world.group.add(plaza);
  // The crater outlives the entry (removed when S1 ends).
  const craterT = craterTex();
  const crater = flatQuad(1900, craterT, { opacity: 0.9, additive: false }); crater.position.copy(LAND).y += 1.5; crater.visible = false;
  world.group.add(crater);

  const flash = document.createElement('div');
  // A hot flash centred on the impact: white core, orange bloom, dark edges kept (a flat cream wash read as a grey frame).
  flash.style.cssText = 'position:absolute;inset:0;mix-blend-mode:screen;pointer-events:none;opacity:0;z-index:40';
  const flashAt = (x, y) => { flash.style.background = `radial-gradient(circle at ${x}px ${y}px, #fffaf0 0%, #ffe2a8 14%, rgba(255,150,60,.85) 32%, rgba(255,90,30,.35) 58%, rgba(255,60,20,0) 85%)`; };
  ui.overlay.append(flash);

  // ---- state → scene, every frame the timeline renders (no allocation: scratch vectors only)
  const st = { u: 0, roll: 25, sx: 1, sy: 1, frame: 0, eye: 0, trail: 0.35, track: false, streak: 0, hot: 1 };
  const P = new THREE.Vector3(), E = new THREE.Vector3(), C = new THREE.Vector3(), side = new THREE.Vector3(), nrm = new THREE.Vector3(), toCam = new THREE.Vector3();
  let lastF = -1;
  const apply = () => {
    P.lerpVectors(FROM, LAND, st.u);
    loh.position.copy(P);
    const f = Math.max(0, Math.min(S.frames - 1, Math.floor(st.frame + 1e-4)));
    if (R3) {
      const [clip, t] = clipAt(st.frame, tl.time());
      R3.pose(clip, t);
      card.rotation.set(0, -0.4, st.roll * DEG * 0.6);   // faces down the lane, turned a little toward the lens (it sits to his right)
      card.scale.set(st.sx, st.sy, st.sx);
      R3.hot = st.hot; R3.fogScale = 0.42 - 0.3 * st.hot;
    } else {
      if (f !== lastF) { loh.userData.frame(f); lastF = f; }
      card.rotation.set(0, Math.atan2(cam.position.x - P.x, cam.position.z - P.z), st.roll * DEG);
      card.scale.set(st.sx, st.sy, 1);
      tint.copy(tintStreet).lerp(tintHot, st.hot);      // lit by his own trail while he burns in
      loh.userData.fogScale = 0.42 - 0.3 * st.hot;      // and less lost in the haze up there
      card.position.y = -S.foot(f) * S.H * st.sy;
    }
    // his shadow grows and darkens on the street as he comes down (0.9x his width at contact)
    const hgt = P.y - GROUND, k = 1 - Math.min(1, hgt / 6000);
    shadow.position.y = -hgt + 0.6; shadow.scale.setScalar(R3 ? 2400 * (0.35 + 0.65 * k) : 0.25 + 0.57 * k); shadow.material.opacity = (R3 ? 0.75 : 0.6) * k * k;
    loh.updateMatrixWorld(true);
    const [ex, ey] = S.eye(f);
    if (R3) { R3.eyeWorld(E); E.z += 20; C.copy(P).y += 0.55 * S.H * st.sy; }
    else { E.set((ex - 0.5) * W, (1 - ey) * S.H, 30).applyMatrix4(card.matrixWorld); C.set(0, 0.55 * S.H, 0).applyMatrix4(card.matrixWorld); }
    world.eye(E, st.eye);
    if (st.track) stage.target.copy(C);
    // fire trail: one ribbon along his velocity, turned to face the lens
    trail.visible = st.trail > 0.01;
    if (trail.visible) {
      toCam.subVectors(cam.position, C).normalize();
      side.crossVectors(VDIR, toCam).normalize(); nrm.crossVectors(side, VDIR);
      const len = 2.5 * S.H * st.trail;
      trail.matrix.makeBasis(side.multiplyScalar(W * 0.55), E.copy(VDIR).multiplyScalar(len), nrm).setPosition(C);
      trail.matrixWorldNeedsUpdate = true;
      trail.material.opacity = Math.min(1, st.trail * 1.4);
    }
    streak.visible = st.streak > 0.01;
    if (streak.visible) {
      if (R3) { R3.eyeWorld(E); E.z += 60; } else E.set((ex - 0.5) * W, (1 - ey) * S.H, 60).applyMatrix4(card.matrixWorld);
      streak.position.copy(E); streak.lookAt(cam.position);
      streak.material.opacity = st.streak; streak.scale.set(0.6 + 0.4 * st.streak, 1, 1);
    }
    debris.material.uniforms.vh.value = stage.renderer.domElement.height;
    cam.updateProjectionMatrix();
    stage.invalidate();
  };

  // ---- the beat sheet
  const realtime = [];   // tweens on the real clock (outside the slow-mo), killed on skip
  const tl = gsap.timeline({ paused: true, onUpdate: apply });
  const at = (t, fn) => tl.call(fn, null, t);
  const cut = (s) => stage.cut(s);
  // 0.0 SKY TEAR: low street angle, a red star tears out of the sky and grows.
  at(0, () => { cut(SH.sky); if (!audio.cue('loh_skytear', { when: 0.45 })) { audio.riser(1.6); audio.rumble(2.4); } });   // the recording peaks into the impact
  tl.set(st, { frame: 1 }, 0.12).set(st, { frame: 2 }, 0.24);   // wind-up into the dive pose, held for the fall
  tl.to(st, { eye: 420, duration: 0.4, ease: 'power2.out' }, 0);
  tl.to(st, { u: 0.3, duration: 1.2, ease: 'power1.in' }, 0);
  tl.to(st, { trail: 0.5, duration: 1.2, ease: 'none' }, 0);
  // 1.2 DESCENT: long lens from a rooftop, tracking his chest; under reduced motion a locked-off frame instead.
  at(1.2, () => { cut(reduced ? { ...SH.rooftop, look: [300, 1300, LAND.z] } : SH.rooftop); st.track = !reduced; });
  tl.to(st, { u: 1, duration: 1.3, ease: 'power3.in' }, 1.2);
  tl.to(st, { roll: 0, duration: 1.3, ease: 'power2.inOut' }, 1.2);
  tl.to(st, { trail: 1, duration: 1.3, ease: 'power3.in' }, 1.2);
  // 2.5 IMPACT: ground-level wide, everything at once.
  at(2.5, () => {
    st.track = false; st.trail = 0; st.eye = 0;   // crouched: the painted chest glow carries it
    cut(SH.impact);
    { stage.camera.updateMatrixWorld(); const p = stage.toScreen(LAND.clone().setY(GROUND + 700)); flashAt(p.x, p.y); }
    realtime.push(gsap.timeline()   // two frames at full heat, then a fast decay
      .set(flash, { opacity: reduced ? 0.45 : 1 })
      .to(flash, { opacity: 0, duration: 0.5, ease: 'power3.out' }, 0.07));
    if (stage.bloom) {
      const b0 = stage.bloom.strength; stage.bloom.strength = 1.4;
      realtime.push(gsap.to(stage.bloom, { strength: b0, duration: 0.3, ease: 'power2.out', onUpdate: () => stage.invalidate() }));
      realtime.b0 = b0;
    }
    stage.shake(2.4, 0.9);
    ring.visible = ring2.visible = dust.visible = debris.visible = crater.visible = true;
    audio.cue('loh_impact', { gain: 1 }) || audio.boom(); audio.duckRain(0.2, 1.8);
  });
  tl.set(st, { frame: 3, sx: 1.12, sy: 0.84, hot: 0 }, 2.5);
  tl.to(st, { sx: 1, sy: 0.92, duration: 0.55, ease: 'elastic.out(1, 0.5)' }, 2.62);
  tl.fromTo(st, { frame: 4 }, { frame: 9.999, duration: 0.75, ease: 'none', immediateRender: false }, 2.56);   // crouched hold, ~8 fps
  for (const [r, t0, k] of [[ring, 2.5, 1], [ring2, 2.62, 0.7]]) {
    tl.fromTo(r.scale, { x: 50, z: 50 }, { x: 2600, z: 2600, duration: 0.9, ease: 'power2.out', immediateRender: false }, t0);
    tl.fromTo(r.material, { opacity: k }, { opacity: 0, duration: 0.9, ease: 'power1.in', immediateRender: false }, t0);
  }
  tl.fromTo(dust.material.uniforms.uT, { value: 0 }, { value: 2.6, duration: 2.6, ease: 'none', immediateRender: false }, 2.5);
  tl.fromTo(debris.material.uniforms.uT, { value: 0 }, { value: 2.0, duration: 2.0, ease: 'none', immediateRender: false }, 2.5);
  if (!reduced) {
    const [x, y, z] = SH.impact.pos;
    tl.to(cam.position, { y: y - 12, z: z + 40, duration: 0.1, ease: 'power2.out' }, 2.5);   // recoil
    tl.to(cam.position, { y, z, duration: 0.6, ease: 'power2.out' }, 2.6);
  }
  if (fog) {
    tl.to(fog, { density: 0.0005, duration: 0.1, ease: 'power2.out' }, 2.5);   // haze puff
    tl.to(fog, { density: fog0, duration: 1.6, ease: 'sine.inOut' }, 2.6);
  }
  if (world.haloSmall) tl.fromTo(world.haloSmall.material.uniforms.kick, { value: 1 }, { value: 0, duration: 0.9, ease: 'power2.out', immediateRender: false }, 2.5);
  if (world.streakMesh) tl.fromTo(world.streakMesh.material.color, { r: 2.2, g: 2.2, b: 2.2 }, { r: 1, g: 1, b: 1, duration: 0.8, ease: 'power2.out', immediateRender: false }, 2.5);
  // 3.2 RISE: slow push-in to a low hero angle while he straightens up.
  at(3.2, () => cut(reduced ? SH.riseB : SH.riseA));
  if (!reduced) {
    tl.to(cam.position, { x: SH.riseB.pos[0], y: SH.riseB.pos[1], z: SH.riseB.pos[2], duration: 3.3, ease: 'sine.inOut' }, 3.2);
    tl.to(cam, { fov: SH.riseB.fov, duration: 3.3, ease: 'sine.inOut' }, 3.2);
  }
  tl.to(st, { sy: 1, duration: 1.6, ease: 'sine.inOut' }, 3.2);
  tl.fromTo(st, { frame: 10 }, { frame: 15.999, duration: 1.0, ease: 'none', immediateRender: false }, 3.6);   // the rise, ~6 fps, holds on 15
  // 4.6 the eye ignites
  at(4.6, () => audio.cue('loh_eye') || audio.sting());
  tl.fromTo(st, { eye: 0 }, { eye: 640, duration: 0.16, ease: 'power2.out', immediateRender: false }, 4.6);
  tl.to(st, { eye: 520, duration: 0.35, ease: 'sine.inOut' }, 4.76);
  tl.fromTo(st, { streak: 1 }, { streak: 0, duration: 0.7, ease: 'power2.in', immediateRender: false }, 4.6);
  tl.to({}, { duration: 0.01 }, 6.49);   // hand back at 6.5

  // The real-time driver: plays the (paused) timeline through the warp. Callbacks fire as the playhead passes.
  const END = 6.5, clock = { r: 0 }, slow = !reduced;
  const driver = gsap.to(clock, { r: unwarp(END, slow), duration: unwarp(END, slow), ease: 'none', onUpdate: () => tl.time(Math.min(END, warp(clock.r, slow))) });
  tl.time(0);
  if (window.__lohStep) window.__lohStep(tl);   // tests step the clock by hand
  await beat(driver.then());
  const skipped = tl.progress() < 1;

  // ---- settle: standing at the landing spot, effects gone, clocks and fog restored
  driver.kill(); tl.kill(); realtime.forEach((t) => t.kill && t.kill());
  if (stage.bloom && realtime.b0 != null) stage.bloom.strength = realtime.b0;
  if (fog) fog.density = fog0;
  if (world.haloSmall) world.haloSmall.material.uniforms.kick.value = 0;
  if (world.streakMesh) world.streakMesh.material.color.setRGB(1, 1, 1);
  if (skipped) { Object.assign(st, { hot: 0, u: 1, roll: 0, sx: 1, sy: 1, frame: S.frames - 1, eye: 520, trail: 0, streak: 0, track: false }); crater.visible = true; }
  st.trail = 0; st.streak = 0;
  apply();
  flash.remove();
  fx.removeFromParent();
  fx.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.userData.extra) o.userData.extra.dispose(); });
  Object.values(tex).forEach((t) => t.dispose());
  stage.invalidate();

  return {
    skipped,
    robot: R3 ? { R3, group: loh, shadow } : null,   // S1's hero beat moves and animates him after the landing
    end() {
      loh.userData.dispose();
      crater.removeFromParent(); crater.geometry.dispose(); crater.material.dispose(); craterT.dispose();
      plaza.removeFromParent(); plaza.geometry.dispose(); plaza.material.dispose();
      world.lohShow(true);
      stage.invalidate();
    },
  };
}
