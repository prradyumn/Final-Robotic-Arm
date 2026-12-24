// Mission flow: screens run as async scripts; the game owns the clock, hints, evidence and the shared set.
import { Nudge } from './nudge.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import gsap from 'gsap';
import { CONFIG, SCREENS } from '../config.js';
import { contactShadow, card as makeCard } from './stage.js';
import { h } from './ui.js';
import { World } from './world.js';
import { suitUp, loadShots } from './suitup.js';
import { breath, rainTurn, stopBreathing, fitTest, preloadFit, MEERA_EYE } from './beats.js';

// Each district: its baked GLB and its glow positions (JSON from tools/world/lights_json.py), loaded on first entry.
const asset = (f) => new URL(`../assets/${f}`, import.meta.url).href;
const DISTRICTS = { mandi: { glb: asset('mandi.glb'), lights: asset('mandi_lights.json') } };

// Wood grain, drawn once: long wavy grain lines and a few knots, used as colour and roughness on the planks.
function woodTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#8a8a8a'; x.fillRect(0, 0, 1024, 64);
  for (let y = 0; y < 64; y += 1) {
    const v = 138 + 18 * Math.sin(y * 0.9 + Math.sin(y * 0.23) * 3) + (Math.random() - 0.5) * 14;
    x.fillStyle = `rgb(${v},${v},${v})`; x.globalAlpha = 0.22;
    x.beginPath(); x.moveTo(0, y);
    for (let s = 0; s <= 1024; s += 32) x.lineTo(s, y + Math.sin(s * 0.006 + y * 0.4) * 2.5);
    x.lineTo(1024, y + 1); x.lineTo(0, y + 1); x.fill();
  }
  x.globalAlpha = 1;
  for (let k = 0; k < 5; k++) {   // knots
    const kx = 80 + Math.random() * 860, ky = 10 + Math.random() * 44, g = x.createRadialGradient(kx, ky, 0, kx, ky, 9);
    g.addColorStop(0, 'rgba(40,40,40,.8)'); g.addColorStop(1, 'rgba(40,40,40,0)');
    x.fillStyle = g; x.beginPath(); x.ellipse(kx, ky, 14, 6, 0, 0, Math.PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const rgb = (c) => ({ r: c.r, g: c.g, b: c.b });

// A blurred painted plate, baked once into a picture. A live CSS blur on a full-screen layer that drifts with the
// camera re-ran the blur on every move: smooth on a Mac, stutter and flicker on many GPUs and in Safari. Same look:
// the same Gaussian and brightness, in the image's own pixels (blur ÷ cover scale), so 'cover' shows it as before.
// Resolves to null where canvas filters are missing (older Safari): the CSS filter then stays.
const plates = new Map();
function bakePlate(url, blur, dim, w, h) {
  const key = `${url}|${blur}|${dim}`;
  if (!plates.has(key)) plates.set(key, new Promise((done) => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
        const x = c.getContext('2d'), s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        const f = `blur(${(blur / s).toFixed(2)}px) brightness(${1 - dim})`;
        x.filter = f;
        if (x.filter === 'none' || !x.filter) return done(null);
        x.drawImage(img, 0, 0);
        c.toBlob((b) => done(b ? URL.createObjectURL(b) : null), 'image/webp', 0.95);
      } catch { done(null); }
    };
    img.onerror = () => done(null);
    img.src = url;
  }));
  return plates.get(key);
}
// Single-painting characters that talk through the sprite puppet (see world.sprite): face points in the
// picture's uv (v up), measured on the 258 x 720 painting.
const PUPPETS = {
  // Meera (engineer, draft 12): jaw and head only; her glasses would make a painted blink look wrong.
  meera_34: { who: 'Meera', rig: { mouth: [0.545, 0.814, 0.058, 0.007], eyes: [[0, 0, 1e-4, 1e-4], [0, 0, 1e-4, 1e-4]], lid: 0, neck: [0.52, 0.778], px: [272, 720] } },
  vajra_34: { who: 'Vajrabahu', rig: { mouth: [0.62, 0.8306, 0.07, 0.0069], eyes: [[0.5426, 0.8785, 0.04, 0.009], [0.688, 0.8785, 0.036, 0.009]], lid: 0.0145, neck: [0.581, 0.78], px: [258, 720] } },
};

export class Game {
  constructor({ stage, rig, ui, audio, speech, ev, A }) {
    Object.assign(this, { stage, rig, ui, audio, speech, ev, A });
    this.nudge = new Nudge(this);   // shows the next action when a student hesitates or clicks around (core/nudge.js)
    ui.onProgress = () => this.nudge.progress();
    ui.toScreen = (v) => stage.toScreen(v);   // the spotlight follows 3D points
    ui.spotKeep = [() => this.armBox()];        // ...and never softens the robot arm
    ui.speakerAt = (who) => this.speakerAt(who);   // speech bubbles point at a speaker who is in the shot
    ui.headRects = () => this.headRects();         // ...and never cover anyone's face
    ui.lean = (fn) => stage.lean(fn); ui._leanV = new THREE.Vector3();   // points in the scene: the camera leans in
    ui.onMk = (mk) => this.armStamp(mk);        // the Mk level is stamped on the arm's base, not in the HUD
    gsap.ticker.add(() => this.stampTick());
    this.km = CONFIG.distance.startKm;
    this.clockOn = false; this.bounces = 0; this.hintsTotal = 0;
    this.plate = document.querySelector('#plate');
    this.vign = document.querySelector('#vign');
    this.set = new THREE.Group();
    stage.scene.add(this.set);
    this.buildBench();
    this.linkLook();
    this.initWeather();
    stage.scene.add(rig.root);
    rig.root.visible = false;
    this.world = new World(stage, A);
    loadShots();
    this.sprites = [];
    // Whoever is speaking animates: Meera's talk loop plays for the length of her line.
    // Vajrabahu (a single painting) talks through the sprite puppet; every speaker's portrait bobs with the voice.
    ui.onSay = (who, ms) => {
      this.speaker = who; this.speakUntil = performance.now() + ms;
      this.audio.duckMusic(ms / 1000);
    };
    gsap.ticker.add((t) => this.puppets(t));
    this.lights = stage.scene.children.filter((o) => o.isLight);
    this.lightsDay = this.lights.map((l) => ({ l, i: l.intensity, c: l.color.clone(), p: l.position.clone() }));
    this.ui.hintBtn.onclick = () => this.useHint();
    this.keys = {};
    addEventListener('keydown', (e) => { this.keys[e.key.toLowerCase()] = true; if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 't') this.teacher(); });
    addEventListener('keyup', (e) => { this.keys[e.key.toLowerCase()] = false; });
    setInterval(() => this.tickClock(), 1000);
    gsap.ticker.add(() => this.ui.updatePins(stage));
    // Plate parallax: the painted backdrop drifts against camera moves (2.5D depth).
    gsap.ticker.add(() => {
      const c = stage.camera.position;
      const tf = `translate(${(-c.x * 0.35).toFixed(1)}px, ${(c.y * 0.25).toFixed(1)}px) scale(1.12)`;
      if (tf !== this._plateTf) { this.plate.style.transform = tf; this._plateTf = tf; }   // write only on change (no style work per frame)
    });
  }

  // The Mk badge and the arm's hardware move together.
  linkLook() {
    const set = this.ui.setMk.bind(this.ui);
    // 'Rig' is Meera's lab test rig: Mk2-style hobby servos, one motor per joint, which is what a DOF is.
    this.ui.setMk = (mk, sub) => { set(mk, sub); const n = mk === 'Rig' ? 2 : parseInt(String(mk || '').replace(/\D/g, ''), 10); if (n) this.rig.setLook(n); };
  }
  // Meera's clip-on work lamp: a warm pool on the bench that lights only the arm and bench (the street is
  // baked), so lab moments feel warm against the cold night. One spot light, a shade, a glowing bulb.
  workLamp() {
    const g = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2c33, metalness: 0.7, roughness: 0.4 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 52, 10), dark); pole.position.set(-52, 24, -30);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 30, 8), dark); arm.rotation.z = Math.PI / 2.6; arm.position.set(-40, 47, -24);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(6, 7, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0x1f6f66, metalness: 0.3, roughness: 0.45, side: THREE.DoubleSide }));
    shade.position.set(-28, 53, -18); shade.rotation.z = -0.5;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(2.2, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd9a0).multiplyScalar(1.4) }));
    bulb.position.set(-27, 50, -17);
    const spot = new THREE.SpotLight(0xffc987, 18, 260, 0.7, 0.8, 1.2);
    spot.position.copy(bulb.position); spot.target.position.set(4, 0, -4);
    g.add(pole, arm, shade, bulb, spot, spot.target);
    this.lamp = spot;
    return g;
  }
  buildBench() {
    // A worn wooden workbench: planks with a little colour variation, a steel lip, and bolts.
    this.bench = new THREE.Group();
    const wood = [0xc28a5c, 0xb07a50, 0xc99464, 0xa46f48, 0xba8558, 0xaa764d];
    const grain = woodTexture();
    wood.forEach((c, i) => {
      const map = grain.clone(); map.needsUpdate = true; map.offset.set(i * 0.37, i * 0.21);   // each plank its own cut
      const p = new THREE.Mesh(new RoundedBoxGeometry(150, 3, 9.8, 2, 0.35), new THREE.MeshStandardMaterial({ color: c, map, roughness: 0.78, envMapIntensity: 0.3 }));
      p.position.set(10, -1.5, -33 + i * 10);
      this.bench.add(p);
    });
    this.bench.add(this.workLamp());
    const steel = new THREE.MeshStandardMaterial({ color: 0x8a8f9a, metalness: 0.85, roughness: 0.5, envMapIntensity: 0.5 });
    const lip = new THREE.Mesh(new RoundedBoxGeometry(151, 3.8, 1.2, 2, 0.3), steel);
    lip.position.set(10, -1.9, 22.4);
    this.bench.add(lip);
    for (let x = -60; x <= 80; x += 20) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 6), steel); b.rotation.x = Math.PI / 2; b.position.set(x, -1.6, 23.1); this.bench.add(b); }
    this.bench.add(contactShadow(26, 18, 0.45));
    this.bench.visible = false;
    this.stage.scene.add(this.bench);
  }

  // ---- atmosphere ----------------------------------------------------------
  // Rain streaks on a canvas over outdoor scenes; fewer drops and 30 fps on low-tier devices.
  initWeather() {
    const cv = document.querySelector('#weather'), g = cv.getContext('2d');
    const low = !this.stage.high, N = low ? 90 : 220;
    const fit = () => { cv.width = low ? 640 : 1280; cv.height = low ? 360 : 720; };
    fit();
    const drops = Array.from({ length: N }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, v: 0.7 + Math.random() * 0.6, l: 10 + Math.random() * 16 }));
    let last = 0;
    const loop = (t) => {
      requestAnimationFrame(loop);
      // Not while the 3D street is up: its sky makes the WebGL canvas opaque and this canvas sits under it.
      if (!this.raining || this.stage.reduced || (this.world && this.world.covered)) return;
      if (low && t - last < 29) return; last = t;   // 30 fps with slack (see Stage.tick)
      const s = cv.width / 1280;
      g.clearRect(0, 0, cv.width, cv.height);
      g.strokeStyle = 'rgba(185,205,255,0.32)'; g.lineWidth = Math.max(1, s * 1.2);
      g.beginPath();
      for (const d of drops) {
        g.moveTo(d.x, d.y); g.lineTo(d.x - d.l * 0.22 * s, d.y + d.l * s);
        d.y += 18 * d.v * s; d.x -= 4 * d.v * s;
        if (d.y > cv.height) { d.y = -20; d.x = Math.random() * cv.width * 1.2; }
      }
      g.stroke();
      // splashes: little rings where drops land in the lower part of the frame
      if (splash.length < (low ? 10 : 28) && Math.random() < (low ? 0.3 : 0.7)) splash.push({ x: Math.random() * cv.width, y: cv.height * (0.62 + Math.random() * 0.36), r: 0, a: 0.5 });
      g.lineWidth = Math.max(1, s);
      for (let i = splash.length - 1; i >= 0; i--) {
        const p = splash[i]; p.r += 0.7 * s; p.a -= 0.04;
        if (p.a <= 0) { splash.splice(i, 1); continue; }
        g.strokeStyle = `rgba(200,215,255,${p.a.toFixed(2)})`;
        g.beginPath(); g.ellipse(p.x, p.y, p.r * 2.2, p.r * 0.6, 0, 0, Math.PI * 2); g.stroke();
      }
    };
    const splash = [];
    requestAnimationFrame(loop);
    this.weather = cv;
    // film grain tile, made once
    const n = document.createElement('canvas'); n.width = n.height = 128;
    const ng = n.getContext('2d'), img = ng.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    ng.putImageData(img, 0, 0);
    document.querySelector('#grain').style.background = `url(${n.toDataURL()})`;
  }
  get dry() { return !!this.rainDone || (this.dayK || 0) >= 0.5; }   // the rain stopped at Mk4 (S9); S10 on is dry
  rain(on) { if (on && this.dry) on = false; this.raining = on; if (this.weather) this.weather.classList.toggle('on', on); }

  // ---- the set -------------------------------------------------------------
  // Draft 14 · a riveted plate on the front of the arm's base: the Mk level stencilled, and a little green LCD
  // with the joint angles (redrawn at most 10 times a second, only when they change). One canvas, one draw.
  armStamp(mk) {
    const rig = this.rig;
    if (!this._stamp) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 192;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.2, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35, polygonOffset: true, polygonOffsetFactor: -2 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.375), mat);
      mesh.renderOrder = 2;
      rig.root.add(mesh);
      this._stamp = { c, x: c.getContext('2d'), tex, mesh, mk: null, key: '' };
    }
    const S = this._stamp;
    S.mk = mk && /^Mk\d|^Rig$/.test(mk) ? (mk === 'Rig' ? 'MODEL' : mk.toUpperCase().replace('MK', 'MK·')) : null;
    S.key = '';
    this.placeStamp();
    this.stampTick(true);
  }
  placeStamp() {
    const S = this._stamp, rig = this.rig; if (!S) return;
    const base = rig.part && rig.part('base');
    const box = new THREE.Box3();
    if (base && base.visible) box.setFromObject(base); else box.setFromObject(rig.turntable);
    if (box.isEmpty()) { S.mesh.visible = false; return; }
    const lo = rig.root.worldToLocal(box.min.clone()), hi = rig.root.worldToLocal(box.max.clone());
    const w = Math.min(4.2, Math.max(2.4, (hi.x - lo.x) * 0.5));
    S.mesh.scale.set(w, w, 1);
    S.mesh.position.set((lo.x + hi.x) / 2, Math.max(0.5, lo.y + Math.min(2.2, (hi.y - lo.y) * 0.45)), hi.z + 0.06);
    S.mesh.visible = !!S.mk;
  }
  stampTick(force = false) {
    const S = this._stamp; if (!S || !S.mk || !this.rig.root.visible) return;
    const now = performance.now(); if (!force && now - (S.t || 0) < 100) return;
    const a = this.rig.angles, key = `${S.mk}|${Math.round(a.base)}|${Math.round(a.shoulder)}|${Math.round(a.elbow)}|${Math.round(a.grip)}`;
    if (key === S.key) return;
    S.key = key; S.t = now;
    if (force || this._stampLook !== this.rig.lookN) { this._stampLook = this.rig.lookN; this.placeStamp(); }
    const x = S.x, W = 512, H = 192;
    x.clearRect(0, 0, W, H);
    x.fillStyle = '#23284a'; x.beginPath(); x.roundRect(4, 4, W - 8, H - 8, 22); x.fill();
    x.strokeStyle = '#ffc83d'; x.lineWidth = 6; x.stroke();
    x.fillStyle = '#8d93b8'; [[24, 24], [W - 24, 24], [24, H - 24], [W - 24, H - 24]].forEach(([cx, cy]) => { x.beginPath(); x.arc(cx, cy, 7, 0, Math.PI * 2); x.fill(); });
    x.fillStyle = '#ffc83d'; x.font = '700 76px Chakra, sans-serif'; x.textBaseline = 'middle'; x.fillText(S.mk, 44, 66);
    x.fillStyle = '#0f2a22'; x.beginPath(); x.roundRect(40, 112, W - 80, 54, 8); x.fill();
    x.fillStyle = '#6dffd9'; x.font = '500 34px Mono, monospace';
    const f = (v) => `${Math.round(v)}°`;
    x.fillText(this.rig.mode === 'mk1' ? `SH ${f(a.shoulder)}` : `B ${f(a.base)}  S ${f(a.shoulder)}  E ${f(a.elbow)}`, 56, 140);
    S.tex.needsUpdate = true;
    this.stage.invalidate();
  }

  // The arm's outline on screen (overlay px), for the spotlight: base, shoulder, elbow and tip, padded for the
  // housings and the gripper. null when the arm is hidden or off screen.
  armBox() {
    const { rig, stage, ui } = this;
    if (!rig.root.visible || !ui.overlay) return null;
    const V = () => new THREE.Vector3();
    const pts = [rig.root.getWorldPosition(V()), rig.shoulderWorld(), rig.elbow.getWorldPosition(V()), rig.tipWorld()];
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const v of pts) {
      if (v.clone().project(stage.camera).z > 1) continue;   // behind the camera
      const s = stage.toScreen(v);
      l = Math.min(l, s.x); r = Math.max(r, s.x); t = Math.min(t, s.y); b = Math.max(b, s.y);
    }
    const W = ui.overlay.offsetWidth, H = ui.overlay.offsetHeight;
    if (!(r > 0 && b > 0 && l < W && t < H)) return null;
    const k = Math.min(60, Math.max(22, (r - l + b - t) * 0.08));   // housings and fingers: bigger when the arm is close
    return { l: l - k, t: t - k, r: r + k, b: b + k };
  }

  setPlate(url, { blur = 0, dim = 0 } = {}) {
    if (url && this.inWorld) this.leaveWorld();
    // Outdoor monsoon scenes get rain; indoor ones stay dry.
    this.rain(!!url && (this.dayK || 0) < 0.75 && [this.A.s4_mandi, this.A.s7_rickshaw, this.A.s9_clinic, this.A.s10_gate, this.A.gate_clean, this.A.s11_ghat, this.A.ghat_clean].includes(url));
    const p = this.plate, tok = (this._plateTok = (this._plateTok || 0) + 1);
    p.style.backgroundImage = url ? `url(${url})` : 'none';
    // Sharp plates keep only a brightness filter (a cheap colour matrix, and it also dims what S10 puts inside).
    if (!url || !blur) { p.style.filter = url && dim ? `brightness(${1 - dim})` : 'none'; return; }
    // Blurred: the live CSS filter for the moment it takes to bake (~0.1 s), then the baked picture. A plate holding
    // its own elements (S10's lightning, the painted fallback figure) keeps the live filter, which blurs them too.
    p.style.filter = `blur(${blur}px) brightness(${1 - dim})`;
    bakePlate(url, blur, dim, p.offsetWidth || 1280, p.offsetHeight || 720).then((baked) => {
      if (!baked || this._plateTok !== tok || p.children.length) return;
      p.style.backgroundImage = `url(${baked})`; p.style.filter = 'none';
    });
  }
  // The workshop is Meera's handcart in the night mandi: the arm lives on the bench on her cart.
  // Falls back to the painted lab only if the 3D district cannot load.
  lab({ blur = 5, dim = 0.08 } = {}) {
    this.bench.visible = true;
    this.rig.root.visible = true;
    if (this.noWorld) { this.setPlate(this.A.lab, { blur, dim }); return Promise.resolve(false); }
    return this.enterWorld('mandi').then((ok) => {
      if (!ok) { this.noWorld = true; this.setPlate(this.A.lab, { blur, dim }); }
      else { this.mood('lab'); this.world.blur(Math.min(3, blur * 0.4)); }   // the street goes soft behind the bench
      return ok;
    });
  }
  // Night → dawn (k 0..1, set per screen from config DAWN): the world's sky, rain and lights, a warm wash
  // over everything, warmer and brighter fill on the arm; the rain sound stops with the rain.
  dawn(k, dur = 3) {
    this.dayK = k;
    this.world.timeOfDay(k, dur);
    gsap.to('#dawn', { autoAlpha: 0.55 * k, duration: Math.max(0.01, dur), ease: 'sine.inOut' });   // hidden at 0: a soft-light layer costs a full-screen blend even when clear
    if (this.inWorld) this.dayLights(dur);
    if (this.world) this.world.dry = this.dry;
    if (this.dry) { this.audio.rain(false); if (this.raining) this.rain(false); }
  }
  dayLights(dur = 0) {
    const k = this.dayK || 0, [hemi, key] = this.lights;
    if (hemi) { gsap.to(hemi, { intensity: 0.35 + 0.5 * k, duration: Math.max(0.01, dur) }); gsap.to(hemi.color, { ...rgb(new THREE.Color(0x7d88c8).lerp(new THREE.Color(0xe0b8a0), k)), duration: Math.max(0.01, dur) }); }
    if (key) gsap.to(key.color, { ...rgb(new THREE.Color(0xffc98a).lerp(new THREE.Color(0xffd8b0), k)), duration: Math.max(0.01, dur) });
  }
  // Card screens (S8, S9 wiring): the workshop stays behind the cards — Meera's cart in the 3D mandi, soft,
  // dimmed, Lohdaitya still on the skyline. The painted lab only if the world can't load.
  async backdrop() {
    const ok = await this.lab({ blur: 12, dim: 0.35 });
    this.rig.root.visible = false;
    if (!ok) return;
    this.meera();
    this.world.blur(3.2, 0);
    this.focus(true);
    this.stage.cut(MEERA_EYE);   // camera grammar: Meera at her eye level
  }
  // Two looks for the street: 'street' (the full night mandi) and 'lab' (the workbench moments: the district
  // dims so the lamp-lit arm on the bench is the brightest thing on screen). Screens set the haze themselves.
  mood(m) {
    if (!this.inWorld) return;
    const lab = m === 'lab';
    gsap.to(this.world.uGain, { value: lab ? 1.05 : 1.45, duration: 1, ease: 'power2.inOut', overwrite: true, onUpdate: () => this.stage.invalidate() });
    if (this.lamp) this.lamp.intensity = lab ? 18 : 10;
  }
  // Meera stands by her cart in every workshop scene: a painted puppet whose jaw follows her voice.
  meera() {
    const m = this.person('meera_34', { cols: 1, rows: 1, frames: 1, fps: 0, pos: [-125, -90, 18], height: 168, aspect: 272 / 720, tint: 0xffe0c0, rim: 0x86c2ff }, 'meera');
    if (m && !m.userData.breathe) m.userData.breathe = gsap.to(m.scale, { y: 1.01, duration: 1.8, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    return m;
  }
  // Mk upgrade: punch in on the new part, fly it in and snap it on, then pull back out.
  async ceremony(part) {
    if (!this.stage.reduced) {
      preloadFit(this, part);         // the fit-test frames come in ~10 s
      await suitUp(this, part);       // Draft 13: the full suit-up (src/core/suitup.js)
      this.armStamp({ elbow: 'Mk2', shoulder: 'Mk3', hand: 'Mk4' }[part]);   // the new level is on the arm in the hold
      await breath(this, part);       // Draft 14: a silent hold on what you built, then the threat from below
      if (part === 'hand') await rainTurn(this);   // Mk4: the rain stops
      await fitTest(this, part);      // Draft 15: Vajrabahu tries the full-size version on
      return;
    }
    const { stage, rig } = this;
    const c = stage.camera, back = { pos: [c.position.x, c.position.y, c.position.z], look: [stage.target.x, stage.target.y, stage.target.z], fov: c.fov };
    rig.root.updateMatrixWorld(true);
    const obj = part === 'elbow' ? rig.elbow : part === 'shoulder' ? rig.shoulder : rig.wrist;
    const v = obj.getWorldPosition(new THREE.Vector3()).lerp(rig.shoulderWorld(), 0.35);
    stage.shot({ pos: [v.x - 15, v.y + 10, v.z + 44], look: [v.x + 2, v.y + 1, v.z], fov: 30 }, 0.6, 'power2.inOut');
    await new Promise((r) => setTimeout(r, 300));
    await rig.ceremony(part, this.audio);
    await stage.shot(back, 0.7, 'power2.inOut');
    if (part === 'hand') await rainTurn(this);
  }
  // ---- the night world ---------------------------------------------------
  // A baked 3D district replaces the painted plate. The arm's real-time lights switch to the street's
  // colours: warm string-light key from above, cold sodium-and-sky rim, little ambient.
  // Start a district downloading and building before it is needed (the cover preloads the mandi). Safe to call
  // again: one load per district; a failed one can be tried again.
  preloadWorld(name) {
    const d = DISTRICTS[name];
    if (!d) return Promise.reject(new Error(`no district ${name}`));
    if (typeof d.lights === 'string') {
      const url = d.lights;
      d.lights = fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status} ${r.url}`); return r.json(); });
      d.lights.catch(() => { d.lights = url; });
    }
    return this.world.load(name, d.glb, d.lights);
  }
  async enterWorld(name, opts = {}) {
    if (this.inWorld === name) return true;
    const d = DISTRICTS[name];
    if (!d) return false;
    try { await this.preloadWorld(name); } catch (e) { console.error('WORLD', e); return false; }
    this.inWorld = name;
    this.setPlate(null);
    this.rain(false);
    const c = this.stage.camera; c.near = 1; c.far = 40000; c.updateProjectionMatrix();
    const [hemi, key, rim] = this.lights;
    hemi && (hemi.intensity = 0.35, hemi.color.set(0x7d88c8));
    key && (key.intensity = 2.2, key.color.set(0xffc98a), key.position.set(-20, 80, 30));
    rim && (rim.intensity = 2.8, rim.color.set(0x8fb8ff), rim.position.set(50, 25, -60));
    this.stage.scene.environment = this.stage.envNight;   // the arm reflects neon and sodium, not a grey studio
    this.stage.scene.environmentIntensity = 0.9;   // only the arm and bench use it; the street is baked
    this.ledScale(0.6);
    if (this.stage.bloom) { this.stage.bloom.threshold = 1.6; this.stage.bloom.strength = 0.45; }
    this.world.show(name, opts);
    this.world.setThreat(this.km);
    this.dayLights(0);
    await this.warm();
    return true;
  }
  // Compile the visible scene's shaders and upload its textures before its first frame, in parallel where the
  // browser can (KHR_parallel_shader_compile): drawing the street for the first time compiled ~40 programs in one
  // blocking frame (0.5-3 s on Windows, where ANGLE turns every shader into HLSL) and the page froze. Compiled in the
  // real state (fog, night environment, the bloom target on the high tier), so the first draw reuses every program.
  async warm() {
    const s = this.stage, r = s.renderer;
    s.paused = true;
    try {
      const prev = r.getRenderTarget();
      r.setRenderTarget(s.composer ? s.composer.readBuffer : null);
      const ready = r.compileAsync(s.scene, s.camera);   // the compile itself runs now; the wait below is for the GPU
      r.setRenderTarget(prev);
      const seen = new Set();
      s.scene.traverseVisible((o) => {
        for (const m of [].concat(o.material || [])) for (const v of Object.values(m)) if (v && v.isTexture && !seen.has(v)) { seen.add(v); r.initTexture(v); }
      });
      await Promise.race([ready, new Promise((res) => setTimeout(res, 4000))]);
    } catch (e) { console.warn('warm', e); }
    finally { s.paused = false; s.invalidate(); }
  }
  leaveWorld() {
    if (!this.inWorld) return;
    this.inWorld = null;
    this.world.blur(0, 0);
    this.world.hide();
    this.sprites.forEach((s) => s.userData.dispose());
    this.sprites = []; this.cast = {};
    const c = this.stage.camera; c.near = 0.5; c.far = 2000; c.updateProjectionMatrix();
    this.lightsDay.forEach(({ l, i, c: col, p }) => { l.intensity = i; l.color.copy(col); l.position.copy(p); });
    this.stage.scene.environment = this.stage.envRoom;
    this.stage.scene.environmentIntensity = 0.45;
    this.ledScale(1);
    if (this.stage.bloom) { this.stage.bloom.threshold = 1.9; this.stage.bloom.strength = 0.35; }
  }
  // At night the arm's LED rings would bloom into blobs; run them softer while in the world.
  ledScale(k) {
    const looks = this.rig.looks; if (!looks) return;
    Object.values(looks).forEach((L) => Object.values(L).flat().forEach((hd) => hd && hd.traverse && hd.traverse((m) => {
      if (!m.isMesh || m.material.name !== 'led') return;
      m.material.userData.ei0 = 2.6 * k; m.material.emissiveIntensity = 2.6 * k;
    })));
    this.stage.invalidate();
  }
  // A puppet's mouth and head on screen (design px), or null if it is hidden, behind the camera or off screen.
  // `tall`: its on-screen height, so a speaker far away doesn't count as "in the shot".
  headOf(s) {
    if (!s || !s.userData.mouth) return null;
    let vis = !!s.parent; for (let n = s; n && vis; n = n.parent) vis = n.visible;
    if (!vis) return null;
    const cam = this.stage.camera, card = s.children[1], P = card.geometry.parameters, [u, v] = s.userData.mouth;
    card.updateWorldMatrix(true, false);
    const w = (du, dv) => card.localToWorld(new THREE.Vector3((u + du - 0.5) * P.width, (v + dv) * P.height, 0));
    const m = w(0, 0);
    if (m.clone().project(cam).z >= 1) return null;   // behind the camera
    const S = (q) => this.stage.toScreen(q);
    const a = S(m), b = S(card.localToWorld(new THREE.Vector3(0, P.height, 0))), c = S(card.localToWorld(new THREE.Vector3(0, 0, 0)));
    const W = this.ui.overlay.offsetWidth, H = this.ui.overlay.offsetHeight;
    // the head (hair to chin, a little wider than the face)
    const cs = [w(-0.27, -0.07), w(0.24, -0.07), w(-0.27, 1 - v), w(0.24, 1 - v)].map(S), pad = 10;
    const head = { l: Math.min(...cs.map((q) => q.x)) - pad, r: Math.max(...cs.map((q) => q.x)) + pad, t: Math.min(...cs.map((q) => q.y)) - pad, b: Math.max(...cs.map((q) => q.y)) + pad };
    if (head.r < 0 || head.l > W || head.b < 0 || head.t > H) return null;
    return { x: a.x, y: a.y, head, tall: Math.abs(c.y - b.y), onScreen: a.x >= 40 && a.x <= W - 90 && a.y >= 70 && a.y <= H - 40 };
  }
  // Where a speaker's mouth is on screen, if their puppet is in the shot and big enough to read as the one
  // talking; else null (the bubble docks a portrait instead).
  speakerAt(who) {
    for (const s of Object.values(this.cast || {})) {
      if (!s || s.userData.who !== who) continue;
      const hd = this.headOf(s);
      if (hd && hd.onScreen && hd.tall >= 110) return hd;
    }
    return null;
  }
  // Every character's head in the shot: no speech bubble may cover a face.
  headRects() { return Object.values(this.cast || {}).map((s) => this.headOf(s)).filter(Boolean).map((hd) => hd.head); }
  // A Ludo sprite standing in the world.
  person(sheet, opts, key) {
    this.cast = this.cast || {};
    if (key && this.cast[key]) return this.cast[key];
    const url = this.A['sheet_' + sheet] || this.A[sheet];
    if (!url) return null;
    const s = this.world.sprite(url, PUPPETS[sheet] ? { ...opts, puppet: PUPPETS[sheet].rig } : opts);
    if (PUPPETS[sheet]) { s.userData.who = PUPPETS[sheet].who; s.userData.mouth = PUPPETS[sheet].rig.mouth; }
    this.world.group.add(s);
    this.sprites.push(s);
    if (key) this.cast[key] = s;
    return s;
  }

  // Puppets: the jaw follows the speaker's voice, a blink every few seconds, the head drifts a little.
  puppets(t) {
    const talkNow = this.speaker && performance.now() < (this.speakUntil || 0);
    let lvl = this.ui.speech.reading ? 0 : this.ui.speech.level(t);   // a card read aloud moves no character's jaw
    if (talkNow && !lvl && !this.audio.on) lvl = Math.max(0, 0.3 + 0.45 * Math.sin(t * 15) * Math.sin(t * 4.1));   // sound off: still talks while the line shows
    const face = this.ui.say_ && this.ui.say_.querySelector('.face');
    if (face) { const tf = talkNow || lvl ? `translateY(${(-2 * lvl).toFixed(2)}px) scale(${(1 + 0.03 * lvl).toFixed(3)})` : ''; if (tf !== this._faceTf) { face.style.transform = tf; this._faceTf = tf; } }
    if (!this.cast) return;
    for (const s of Object.values(this.cast)) {
      const u = s && s.userData.puppet; if (!u || !s.parent) continue;
      const D = s.userData, mine = D.who === this.speaker && (talkNow || lvl > 0);
      u.uOpen.value += ((mine ? lvl : 0) - u.uOpen.value) * 0.55;
      if (D.nextBlink == null) D.nextBlink = t + 1.5 + Math.random() * 3;
      if (t > D.nextBlink) { D.blinkAt = t; D.nextBlink = t + 2.4 + Math.random() * 3.6; }
      const bt = t - (D.blinkAt ?? -9);
      u.uBlink.value = bt < 0.17 ? Math.sin((bt / 0.17) * Math.PI) : 0;
      u.uTilt.value = 0.02 * Math.sin(t * 0.55 + 1.3) + (mine ? 0.014 * Math.sin(t * 2.2) : 0);
    }
  }

  // Task views: vignette in, rain out (it reads as noise over a precise task).
  focus(on = true) { this.vign.classList.toggle('on', on); if (this.world && this.world.rain) { this.world.rain.visible = !on && !!this.inWorld && !this.world.rainStopped; this.stage.invalidate(); } }
  clearSet() {
    if (this.rig.release) this.rig.release();   // no screen inherits a held grip
    this.focus(false);
    stopBreathing(this);
    this.set.clear();
    this.ui.clearPins();
    this.rig.clearGhosts();
    this.rig.overlays.clear();
    this.rig._ring = null;
    this.stage.invalidate();
  }
  // A picture card standing in the scene: people and dioramas (2.5D).
  addCard(url, { h: height = 10, aspect = 0.4, x = 0, y = 0, z = 0, shadow = true } = {}) {
    const m = makeCard(url, this.stage, { w: height * aspect, h: height, x, y, z });
    m.userData.card = true;   // story cut-outs step out of the robot circle during a comparison (twin.js)
    this.set.add(m);
    if (shadow) { const s = contactShadow(height * aspect * 1.2, 3, 0.3); s.position.set(x, y + 0.03, z); s.userData.card = true; this.set.add(s); }
    return m;
  }

  // ---- cameras -------------------------------------------------------------
  // "Wonder" shots are perspective and free; "measure" shots are a near-orthographic side view.
  wonder(dur = 1.8) { return this.stage.shot({ pos: [-26, 24, 62], look: [6, 7, 0], fov: 30 }, dur); }
  measure({ cx = 6, cy = 8, span = 34 } = {}, dur = 1.8) {
    this.focus(true);
    const fov = 12, dist = (span / 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2)) * 1.05;
    return this.stage.shot({ pos: [cx, cy, dist], look: [cx, cy, 0], fov }, dur);
  }
  closeOn(v, dist = 22, dur = 0.8) { return this.stage.shot({ pos: [v.x - dist * 0.35, v.y + dist * 0.25, v.z + dist], look: [v.x, v.y, v.z], fov: 30 }, dur, 'power2.inOut'); }

  // ---- clock & distance ----------------------------------------------------
  startClock() { this.clockOn = true; this.ui.showHud(true); }
  // Lohdaitya stomps: a deep boom, the world shakes, the distance bar flinches. Every 5 km he gains.
  stomp() {
    this.audio.stomp();
    if (this.inWorld) this.world.stride();   // the skyline robot takes a step
    this.stage.shake(0.6, 0.7);
    this.ui.hudHit();
    if (this.stage.reduced) return;
    // The backdrop rocks with the ground: a smooth, fading wobble on the frame clock (it was a new random spot every
    // 45 ms on a timer, out of step with the frames: on 30 fps devices it read as the whole screen shaking).
    const p = this.plate, story = document.querySelector('#story:not(.hidden)');
    const o = { k: 1 }, t0 = performance.now();
    gsap.to(o, { k: 0, duration: 0.6, ease: 'power2.out', data: 'dom', onUpdate: () => {
      const t = (performance.now() - t0) / 1000, a = 5 * o.k;
      const tr = `${(a * Math.sin(t * 44)).toFixed(1)}px ${(a * 0.6 * Math.sin(t * 61 + 1)).toFixed(1)}px`;
      p.style.translate = tr; if (story) story.style.translate = tr;
    }, onComplete: () => { p.style.translate = ''; if (story) story.style.translate = ''; } });
  }
  tickClock() {
    if (!this.clockOn || document.hidden) return;
    if (this._band == null) this._band = Math.floor(this.km / 5);
    this.km -= CONFIG.distance.perMinKm / 60;
    if (this.inWorld) this.world.setThreat(this.km);
    const band = Math.floor(this.km / 5);
    if (band < this._band) { this._band = band; this.stomp(); }
    else if (band > this._band) this._band = band;
    this.secs = (this.secs || 0) + 1;
    this.ui.setTime(this.secs);
    if (this.secs % 10 === 0) this.audio.drum();
    if (this.km <= 0) {
      this.km += CONFIG.distance.bounceKm; this.bounces++;
      this.ui.toast('Lohdaitya stops to tear down an empty flyover. +3 km.');
      this.ev.event('distance_bounce', { bounces: this.bounces });
    }
    this.ui.setDistance(this.km);
  }

  // ---- hints ---------------------------------------------------------------
  // tiers: [{ text, show?() }] x3. After hint 3 plus one more failed try, assist() plays the fix.
  setHints(tiers, assist) { this.hints = { tiers, assist, used: 0, failsAfter3: 0 }; this.ui.setHintPips(0); }
  clearHints() { this.hints = null; this.ui.setHintPips(0); }
  useHint() {
    const H = this.hints;
    if (!H) { this.ui.toast('No hint needed here. Take your time.'); return; }
    if (H.used >= 3) { this.ui.showHint(3, H.tiers[2].text); return; }
    const t = H.tiers[H.used++];
    this.km -= CONFIG.distance.hintKm; this.hintsTotal++;
    this.ui.setDistance(this.km); this.ui.setHintPips(H.used);
    this.ui.showHint(H.used, t.text);
    if (t.show) t.show();
    this.ev.hint(this.ev.data.screen, H.used);
    this.ev.event('hint_used', { tier: H.used });
  }
  // Call on each wrong try. Returns true if the assist took over.
  async fail() {
    this.nudge.failed();   // two wrong answers in a row light the hint bulb
    const H = this.hints;
    if (!H) return false;
    // Shown once per game, and it steps aside by itself after a few seconds (it dims the whole screen).
    if (!H.used) { const c = this.ui.coach(this.ui.hintBtn, { key: 'hint', place: 'above', r: 46, text: 'Stuck? Tap Hint for a clue. You get three, each one a bit bigger.' }); setTimeout(() => c.done(), 6000); }
    if (H.used >= 3 && ++H.failsAfter3 >= 1 && H.assist) {
      this.ev.assisted(this.ev.data.screen);
      this.ev.event('assisted');
      await this.ui.say('Meera', "Here's the fix. Watch why it works.");
      await H.assist();
      return true;
    }
    return false;
  }

  // ---- drive input: sliders + keyboard --------------------------------------
  slider(label, { min, max, step = 1, value, unit = '°', keys, fmt, onInput }) {
    const v = h('span', { class: 'v' });
    const input = h('input', { type: 'range', min, max, step, value, 'aria-label': label });
    const show = () => (v.textContent = fmt ? fmt(+input.value) : `${(+input.value).toFixed(step < 1 ? 2 : 0)}${unit}`);
    input.addEventListener('input', () => { show(); onInput(+input.value); });
    show();
    const KEYNAME = { arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓' };
    const keyTxt = keys ? keys.split('/').map((k) => KEYNAME[k.trim().toLowerCase()] || k.trim().toUpperCase()).join(' ') : '';
    const wrap = h('label', { class: 'slider' }, h('span', {}, label, keys ? h('span', { class: 'v' }, `  keys ${keyTxt}`) : null), input, v);
    if (keys) {
      const [dn, up] = keys.split('/').map((k) => k.trim().toLowerCase());
      const loop = () => {
        if (!wrap.isConnected) return;
        let d = 0;
        if (this.keys[up]) d += +step; if (this.keys[dn]) d -= +step;
        if (d) { input.value = Math.min(max, Math.max(min, +input.value + d)); show(); onInput(+input.value); }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
    return { el: wrap, input, set: (x) => { input.value = x; show(); } };
  }

  teacher() {
    const box = h('div', {},
      h('h2', {}, 'Teacher menu'),
      h('p', {}, `Screen ${this.ev.data.screen}. Events logged: ${this.ev.data.events.length}. Hints used: ${this.hintsTotal}.`),
      h('div', { class: 'choices' },
        h('button', { class: 'choice', onclick: () => this.ev.export() }, 'Export evidence (JSON)'),
        h('button', { class: 'choice', onclick: () => { if (confirm('Reset this student’s progress?')) this.ev.reset(); } }, 'Reset progress'),
        ...SCREENS.map((s) => h('button', { class: 'choice', onclick: () => { location.hash = s.id; location.reload(); } }, `Jump to ${s.id.toUpperCase()} · ${s.title}`)),
        h('button', { class: 'choice', onclick: () => c.close() }, 'Close'),
      ),
    );
    const c = this.ui.customCard(box);
    c.el.style.maxHeight = '640px'; c.el.style.overflow = 'auto';
  }
}
