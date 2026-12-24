// The human arm beside the robot's: a realistic right arm (tools/world/human_arm_brief.md, packed by
// tools/world/arm_pack.py) shown in a round "scanner" lens with its own small renderer.
//
// Layers: skin · X-ray (bones + cartilage under a glassy skin) · muscles (+ the ulnar nerve).
// Pose: angles in degrees, applied as deltas on each bone's rest pose (the GLB's bind axes), clamped
// to the joint limits stored on the bones. Fingers are sampled from the 'grip' / 'fist' clips, never played.
// Units: metres. Rest pose: shoulder at the origin, arm straight out along +X, thumb up; the camera
// sits on +Z, so the shoulder is on the left of the lens and the hand on the right, like the robot.
//
// Cost: the lens renders only while it is open and something changed (≤ 30 fps on the low tier,
// device pixels ≤ 1 there), one small canvas, ~19k triangles, 1024 px textures.
import * as THREE from 'three';
import gsap from 'gsap';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const URL_GLB = new URL('../assets/human_arm.glb', import.meta.url).href;
const R = THREE.MathUtils.degToRad;
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
let cache = null;
export function preloadArm() {
  if (!cache) cache = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(URL_GLB).catch((e) => { console.warn('human_arm.glb', e); cache = null; return null; });
  return cache;
}

// Which bone and local axis each game angle turns (see the brief's armature table).
const JOINTS = {
  shFlex: ['upper_arm', 'x'], shAway: ['upper_arm', 'z'], shRot: ['upper_arm', 'y'],
  elbow: ['forearm', 'x'], pron: ['radius_roll', 'y'], wristFlex: ['hand', 'x'], wristDev: ['hand', 'z'],
};
// Fallback limits (degrees, as deltas from the rest pose) if a bone carries none.
const LIMITS = { shFlex: [-140, 90], shAway: [0, 180], shRot: [-70, 90], elbow: [0, 145], pron: [-85, 80], wristFlex: [-70, 80], wristDev: [-20, 30] };

export class HumanArm {
  constructor(gltf) {
    this.root = gltf.scene;
    this.bones = {}; this.rest = {}; this.nodes = {}; this.layers = { skin: [], bone: [], cart: {}, muscle: [], nerve: [], bottle: [] };
    this.root.traverse((o) => {
      if (o.name) this.nodes[o.name] = this.nodes[o.name] || o;
      if (o.isBone) { this.bones[o.name] = o; this.rest[o.name] = o.quaternion.clone(); }
    });
    // Meshes by the named node above them (a named node may hold several primitives).
    const owner = (o) => { let p = o; while (p && !/^(ARM_skin|BONE_|CART_|MUS_|NERVE_|PROP_)/.test(p.name)) p = p.parent; return p ? p.name : ''; };
    this.mats = [];
    this.root.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const n = owner(o); o.userData.owner = n;
      if (n === 'ARM_skin') this.layers.skin.push(o);
      else if (n.startsWith('BONE_')) this.layers.bone.push(o);
      else if (n.startsWith('CART_')) (this.layers.cart[n.slice(5)] ||= []).push(o);
      else if (n.startsWith('MUS_')) this.layers.muscle.push(o);
      else if (n.startsWith('NERVE_')) this.layers.nerve.push(o);
      else if (n.startsWith('PROP_')) this.layers.bottle.push(o);
    });
    this.limits = {};
    for (const [k, [b, ax]] of Object.entries(JOINTS)) {
      const L = this.bones[b] && this.bones[b].userData.rotation_limits_degrees;   // [xmin, xmax, ymin, ymax, zmin, zmax]
      const i = { x: 0, y: 1, z: 2 }[ax];
      this.limits[k] = Array.isArray(L) && L.length === 6 && L[2 * i + 1] > L[2 * i] ? [L[2 * i], L[2 * i + 1]] : LIMITS[k];
    }
    this.mixer = new THREE.AnimationMixer(this.root);
    this.clips = {};
    for (const c of gltf.animations) this.clips[c.name] = c;
    this.a = { shFlex: 0, shAway: 0, shRot: 0, elbow: 0, pron: 0, wristFlex: 0, wristDev: 0, hand: 0, handClip: 'grip' };
    this.morphs = [];
    this.root.traverse((o) => { if (o.isMesh && o.morphTargetDictionary) this.morphs.push(o); });
    this.styleMaterials();
    this._q = new THREE.Quaternion();
    this.apply();
  }

  // Skin: warm, softly lit, glassy in X-ray (edges brighter, the middle clear). Cartilage and the nerve glow on cue.
  styleMaterials() {
    this.u = { xray: { value: 0 }, xTint: { value: new THREE.Color(0x7fe8ff) }, pulse: { value: -1 }, stop: { value: 2 }, pulseCol: { value: new THREE.Color(0xffe27a) } };
    const skinMat = this.layers.skin[0] && this.layers.skin[0].material;
    if (skinMat) {
      skinMat.transparent = true; skinMat.depthWrite = true; skinMat.roughness = 0.72; skinMat.metalness = 0; skinMat.envMapIntensity = 0.5;
      skinMat.vertexColors = true;   // COLOR_0 alpha = the shoulder dissolve
      skinMat.emissive = new THREE.Color(0x2a0904); skinMat.emissiveIntensity = 0.3;   // a hint of blood under the skin
      skinMat.onBeforeCompile = (s) => {
        s.uniforms.uXray = this.u.xray; s.uniforms.uXTint = this.u.xTint;
        s.fragmentShader = 'uniform float uXray; uniform vec3 uXTint;\n' + s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float fr = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.2);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uXTint * (0.35 + 1.1 * fr), uXray);
          gl_FragColor.a *= mix(1.0, 0.05 + 0.55 * fr, uXray);`);
      };
      this.skinMat = skinMat;
    }
    const each = (list, f) => list.forEach((m) => (Array.isArray(m.material) ? m.material : [m.material]).forEach(f));
    each(this.layers.bone, (m) => { m.roughness = Math.max(0.45, m.roughness); });
    this.cartMats = {};
    for (const [k, list] of Object.entries(this.layers.cart)) {
      list.forEach((o) => { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0x1fe0c8); o.material.emissiveIntensity = 0; o.material.toneMapped = false; });
      this.cartMats[k] = list.map((o) => o.material);
    }
    // The nerve: pale yellow, a travelling glow along U (0 shoulder → 1 hand) that can stop part-way.
    each(this.layers.nerve, (m) => {
      m.defines = { ...(m.defines || {}), USE_UV: '' };
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { uPulse: this.u.pulse, uStop: this.u.stop, uPulseCol: this.u.pulseCol });
        s.fragmentShader = 'uniform float uPulse; uniform float uStop; uniform vec3 uPulseCol;\n' + s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float p = min(uPulse, uStop);
          float band = exp(-pow((vUv.x - p) / 0.035, 2.0)) * step(-0.5, uPulse);
          float trail = smoothstep(p - 0.25, p, vUv.x) * step(vUv.x, p) * step(-0.5, uPulse) * 0.35;
          gl_FragColor.rgb += uPulseCol * (band * 2.2 + trail) + vec3(0.16, 0.13, 0.04);   // a faint glow so the nerve reads at lens size`);
      };
    });
    this.muscleMats = [];
    each(this.layers.muscle, (m) => { if (m.emissive) { m.emissive = new THREE.Color(0xff3a1a); m.emissiveIntensity = 0; this.muscleMats.push(m); } });
  }

  clamp(k, v) { const L = this.limits[k] || LIMITS[k]; return Math.max(L[0], Math.min(L[1], v)); }
  set(p) { Object.assign(this.a, p); this.apply(); }

  apply() {
    const a = this.a;
    for (const [n, b] of Object.entries(this.bones)) b.quaternion.copy(this.rest[n]);
    // Fingers from a clip (it keys every bone; the arm bones are overwritten below).
    const clip = this.clips[a.handClip] || this.clips.grip;
    if (clip && a.hand > 0) {
      this.mixer.stopAllAction();
      const act = this.mixer.clipAction(clip); act.reset().play();
      const t0 = clip.tracks.length ? clip.tracks[0].times[0] : 0;
      this.mixer.setTime(t0 + Math.min(1, a.hand) * (clip.duration - t0) - 1e-4);
      for (const k of Object.keys(JOINTS)) { const b = this.bones[JOINTS[k][0]]; if (b) b.quaternion.copy(this.rest[b.name]); }
      for (const n of ['forearm_twist', 'clavicle']) if (this.bones[n]) this.bones[n].quaternion.copy(this.rest[n]);
    }
    for (const [k, [bn, ax]] of Object.entries(JOINTS)) {
      const b = this.bones[bn]; const v = this.clamp(k, a[k] || 0);
      if (b && v) b.quaternion.multiply(this._q.setFromAxisAngle(AX[ax], R(v)));
    }
    const tw = this.bones.forearm_twist;
    if (tw) tw.quaternion.copy(this.rest.forearm_twist).multiply(this._q.setFromAxisAngle(AX.y, R(this.clamp('pron', a.pron || 0) / 2)));
    // Muscles bulge and stretch with the joints (full at 120° elbow, 60° extra shoulder lift).
    const k = (n) => Math.max(0, Math.min(1, n));
    const lift = k(this.clamp('shFlex', a.shFlex) / 60), bend = k(this.clamp('elbow', a.elbow) / 120);
    for (const m of this.morphs) {
      const own = m.userData.owner || '';
      for (const i of Object.values(m.morphTargetDictionary)) m.morphTargetInfluences[i] = /deltoid/i.test(own) ? lift : /biceps|triceps/i.test(own) ? bend : 0;
    }
    this.root.updateMatrixWorld(true);
  }

  world(name, v = new THREE.Vector3()) { const n = this.nodes[name] || this.bones[name]; return n ? n.getWorldPosition(v) : v.set(0, 0, 0); }

  layer(mode) {   // 'skin' | 'xray' | 'muscle'
    const on = (list, v) => list.forEach((o) => (o.visible = v));
    on(this.layers.skin, mode !== 'muscle');
    on(this.layers.bone, mode !== 'skin');
    Object.values(this.layers.cart).forEach((l) => on(l, mode !== 'skin'));
    on(this.layers.muscle, mode === 'muscle');
    on(this.layers.nerve, mode !== 'skin');
  }
}

// The lens: a round scanner window over the game, with its own renderer and labels.
// Labels never sit on each other (Draft 15): boxes are taken top to bottom and one that overlaps a label
// already placed slides down below it (a margin, so each label's own transform stays). Cheap: a few labels.
export function unclash(els) {
  const vis = els.filter((e) => e.isConnected && e.style.visibility !== 'hidden');
  vis.forEach((e) => (e.style.marginTop = ''));
  if (vis.length < 2) return;
  const r = vis.map((e) => e.getBoundingClientRect());
  const k = vis[0].offsetHeight / (r[0].height || 1);   // design px per screen px (the app is scaled with CSS)
  const order = vis.map((_, i) => i).sort((a, b) => r[a].top - r[b].top);
  const placed = [];
  for (const i of order) {
    let top = r[i].top; const hgt = r[i].height;
    for (let pass = 0; pass < vis.length; pass++) {
      const hit = placed.find((q) => r[i].left < q.right - 2 && r[i].right > q.left + 2 && top < q.bottom + 3 && top + hgt > q.top - 3);
      if (!hit) break;
      top = hit.bottom + 4;
    }
    placed.push({ left: r[i].left, right: r[i].right, top, bottom: top + hgt });
    if (top !== r[i].top) vis[i].style.marginTop = `${(top - r[i].top) * k}px`;
  }
}

export class Lens {
  constructor(host, { high = true, smooth = high } = {}) {
    this.high = high;
    this.el = document.createElement('div'); this.el.className = 'lens';
    this.el.innerHTML = '<div class="lens-glass"></div><div class="lens-ring"></div><div class="lens-title"></div><div class="lens-tags"></div>';
    host.append(this.el);
    this.glass = this.el.querySelector('.lens-glass'); this.tags = this.el.querySelector('.lens-tags'); this.titleEl = this.el.querySelector('.lens-title');
    this.renderer = new THREE.WebGLRenderer({ antialias: high, alpha: true, powerPreference: 'low-power' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.95;
    this.glass.append(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.01, 20);
    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a1a14, 0.9));
    const key = new THREE.DirectionalLight(0xffe2c4, 2.0); key.position.set(-0.6, 1.2, 1.4); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fd8ff, 1.6); rim.position.set(0.8, 0.4, -1.2); this.scene.add(rim);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.35; pm.dispose();
    this.view = { x: 0.3, y: 0, z: 0, dist: 1.6, yaw: 0, pitch: 0 };
    this.pins = []; this.dirty = true; this.on = false; this.last = 0;
    this.minFrame = high || smooth ? 0 : 1000 / 30;
    this.tick = () => this.render();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(this.glass);
  }

  async load() {
    if (this.arm) return this.arm;
    const gltf = await preloadArm();
    if (!gltf) return null;
    this.arm = new HumanArm(gltf);
    this.scene.add(this.arm.root);
    this.extras = new THREE.Group(); this.scene.add(this.extras);
    return this.arm;
  }

  resize() {
    const r = this.glass.getBoundingClientRect();
    if (!r.width) return;
    // setSize clears the canvas: skip it when nothing changed (a cleared lens would flash empty for a frame)
    const pr = Math.min(devicePixelRatio, this.high ? 1.5 : 1), sz = this.renderer.getSize(new THREE.Vector2());
    if (Math.abs(sz.x - r.width) < 0.5 && Math.abs(sz.y - r.height) < 0.5 && this.renderer.getPixelRatio() === pr) return;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(r.width, r.height, false);
    this.cssK = this.glass.offsetWidth / r.width;   // design px per screen px (the app is scaled with CSS)
    this.camera.aspect = r.width / r.height; this.camera.updateProjectionMatrix();
    this.dirty = true; this.last = 0; this.render();   // draw at once, before the cleared canvas is shown
  }

  // Open over the game at a design-space rectangle; layout 'big' (side by side with the robot) or 'mini'.
  open({ x, y, size, title = 'SCAN · HUMAN ARM' }) {
    Object.assign(this.el.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
    this.titleEl.textContent = title;
    this.el.classList.add('on'); this.on = true;
    gsap.ticker.add(this.tick);
    gsap.fromTo(this.el, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(1.6)' });
    this.resize(); this.dirty = true;
  }
  async close() {
    if (!this.on) return;
    await gsap.to(this.el, { scale: 0.7, opacity: 0, duration: 0.3, ease: 'power2.in' });
    this.el.classList.remove('on'); this.on = false;
    gsap.ticker.remove(this.tick);
    this.clearTags(); this.clearExtras();
  }

  invalidate() { this.dirty = true; }
  render() {
    if (!this.on || !this.arm) return;
    const now = performance.now();
    if (!this.dirty || (this.minFrame && now - this.last < this.minFrame - 4)) return;   // 4 ms slack: an even 30 fps (see Stage.tick)
    this.last = now; this.dirty = false;
    const v = this.view, c = this.camera;
    const cp = Math.cos(R(v.pitch));
    c.position.set(v.x + v.dist * Math.sin(R(v.yaw)) * cp, v.y + v.dist * Math.sin(R(v.pitch)), v.z + v.dist * Math.cos(R(v.yaw)) * cp);
    c.lookAt(v.x, v.y, v.z);
    this.renderer.render(this.scene, c);
    this.placeTags();
  }

  // Camera: look at a point (metres) from a distance, turned by yaw/pitch (degrees) around it.
  frame(p, dur = 0.9) {
    const to = { ...p };
    if (to.at) { const w = typeof to.at === 'string' ? this.arm.world(to.at) : new THREE.Vector3(...to.at); Object.assign(to, { x: w.x, y: w.y, z: w.z }); delete to.at; }
    if (dur <= 0) { Object.assign(this.view, to); this.dirty = true; return Promise.resolve(); }
    return gsap.to(this.view, { ...to, data: 'lens', duration: dur, ease: 'power2.inOut', onUpdate: () => (this.dirty = true) });
  }
  pose(p, dur = 0.8, ease = 'power2.inOut') {
    const a = this.arm; if (!a) return Promise.resolve();
    if (p.handClip) a.a.handClip = p.handClip;
    const to = { ...p }; delete to.handClip;
    if (dur <= 0) { a.set(to); this.dirty = true; return Promise.resolve(); }
    return gsap.to(a.a, { ...to, data: 'lens', duration: dur, ease, onUpdate: () => { a.apply(); this.dirty = true; } });
  }
  mode(m, dur = 0.6) {
    const a = this.arm; if (!a) return Promise.resolve();
    const x = m === 'xray' ? 1 : 0;
    a.layer(m);
    if (a.skinMat) a.skinMat.depthWrite = m !== 'xray';
    return gsap.to(a.u.xray, { value: x, data: 'lens', duration: dur, onUpdate: () => (this.dirty = true) });
  }
  glow(joint, k = 1, color = 0x1fe0c8, dur = 0.4) {
    const mats = (this.arm && this.arm.cartMats[joint]) || [];
    mats.forEach((m) => { m.emissive.set(color); gsap.to(m, { emissiveIntensity: k * 2.2, data: 'lens', duration: dur, onUpdate: () => (this.dirty = true) }); });
  }
  strain(k = 1, dur = 0.5) {   // muscles flush red (effort)
    (this.arm ? this.arm.muscleMats : []).forEach((m) => gsap.to(m, { emissiveIntensity: k * 0.9, data: 'lens', duration: dur, onUpdate: () => (this.dirty = true) }));
  }
  bottle(on) { if (this.arm) { this.arm.layers.bottle.forEach((o) => (o.visible = on)); this.dirty = true; } }
  // A signal along the nerve, shoulder → hand; stopAt (0..1) holds it there (a pinched nerve).
  // A glowing dot rides the pulse, so the signal reads even where the nerve is a pixel wide.
  pulse(dur = 1.4, stopAt = 2) {
    const u = this.arm.u; u.stop.value = stopAt; u.pulse.value = 0;
    const col = stopAt < 1 ? 0xff6a4a : 0xffe27a;
    u.pulseCol.value.set(col);
    const path = this.nervePath(), dot = this.signalDot();
    dot.material.color.set(col); dot.visible = true;
    const at = (k) => { const f = Math.max(0, Math.min(path.length - 1.001, k * (path.length - 1))), i = Math.floor(f); dot.position.lerpVectors(path[i], path[i + 1], f - i); };
    at(0);
    return gsap.to(u.pulse, { value: Math.min(1.05, stopAt), data: 'lens', duration: dur * Math.min(1, stopAt), ease: 'power1.in', onUpdate: () => { at(Math.min(1, u.pulse.value)); this.dirty = true; } });
  }
  pulseOff() { this.arm.u.pulse.value = -1; if (this.dot) this.dot.visible = false; this.dirty = true; }
  signalDot() {
    if (this.dot) return this.dot;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    this.dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.dot.scale.setScalar(0.07); this.dot.renderOrder = 20; this.dot.visible = false;
    this.scene.add(this.dot);
    return this.dot;
  }
  // The nerve's centre line in world space, shoulder → hand: its posed vertices averaged in 48 bins of U.
  nervePath(n = 48) {
    const m = this.arm.layers.nerve[0]; if (!m) return [new THREE.Vector3(), new THREE.Vector3(0.6, 0, 0)];
    const pos = m.geometry.attributes.position, uv = m.geometry.attributes.uv, v = new THREE.Vector3();
    const sum = Array.from({ length: n }, () => new THREE.Vector3()), cnt = new Array(n).fill(0);
    for (let i = 0; i < pos.count; i++) {
      const b = Math.min(n - 1, Math.max(0, Math.floor(uv.getX(i) * n)));
      m.getVertexPosition(i, v); m.localToWorld(v); sum[b].add(v); cnt[b]++;
    }
    const pts = sum.map((s, i) => (cnt[i] ? s.divideScalar(cnt[i]) : null));
    for (let i = 0; i < n; i++) if (!pts[i]) { const j = pts.findIndex((p, k) => k > i && p); pts[i] = (j > 0 ? pts[j] : pts[i - 1] || new THREE.Vector3()).clone(); }
    return pts;
  }
  // Where along the nerve (0..1) it passes closest to a marker: used to stop a signal at the elbow.
  nerveU(marker) {
    const n = this.arm.layers.nerve[0]; if (!n) return 0.5;
    const target = this.arm.world(marker), pos = n.geometry.attributes.position, uv = n.geometry.attributes.uv, v = new THREE.Vector3();
    let best = 1e9, bu = 0.5;
    for (let i = 0; i < pos.count; i += 3) { n.getVertexPosition(i, v); n.localToWorld(v); const d = v.distanceTo(target); if (d < best) { best = d; bu = uv.getX(i); } }
    return bu;
  }

  // Labels pinned to a marker / bone / world point; cls 'warn' | 'ok' | 'cyan'.
  tag(text, at, cls = '') {
    const el = document.createElement('div'); el.className = `lens-tag ${cls}`; el.textContent = text;
    this.tags.append(el);
    const p = { el, at, set: (t, c) => { el.textContent = t; if (c !== undefined) el.className = `lens-tag ${c}`; this.dirty = true; return p; }, remove: () => { el.remove(); this.pins = this.pins.filter((q) => q !== p); } };
    this.pins.push(p); this.dirty = true;
    gsap.fromTo(el, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.3 });
    return p;
  }
  clearTags() { this.pins.forEach((p) => p.el.remove()); this.pins = []; }
  placeTags() {
    if (!this.pins.length) return;
    const W = this.glass.offsetWidth, H = this.glass.offsetHeight, v = new THREE.Vector3();
    for (const p of this.pins) {
      if (typeof p.at === 'string') this.arm.world(p.at, v); else if (typeof p.at === 'function') v.copy(p.at()); else v.set(...p.at);
      v.project(this.camera);
      p.el.style.left = `${(v.x * 0.5 + 0.5) * W}px`; p.el.style.top = `${(-v.y * 0.5 + 0.5) * H}px`;
    }
    unclash(this.pins.map((p) => p.el));
  }
  // 3D helpers drawn in the lens: lines, rings, arrows (thin, flat, unlit).
  line(a, b, color = 0xffc83d, dashed = false) {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]);
    const m = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.015, gapSize: 0.01, depthTest: false, transparent: true }) : new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true });
    const l = new THREE.Line(g, m); if (dashed) l.computeLineDistances(); l.renderOrder = 10;
    this.extras.add(l); this.dirty = true; return l;
  }
  ring(inner, outer, color = 0x1fa898, opacity = 0.3) {
    const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 96), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    m.renderOrder = -1; m.position.z = -0.08; this.extras.add(m); this.dirty = true; return m;
  }
  circle(r, color = 0xffc83d) {
    const pts = []; for (let i = 0; i <= 96; i++) { const t = (i / 96) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t) * r, Math.sin(t) * r, 0)); }
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color, dashSize: 0.01, gapSize: 0.008, depthTest: false, transparent: true }));
    l.computeLineDistances(); l.renderOrder = 10; this.extras.add(l); this.dirty = true; return l;
  }
  clearExtras() {
    if (!this.extras) return;
    this.extras.children.slice().forEach((o) => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); this.extras.remove(o); });
    this.dirty = true;
  }
  reset() {   // rest pose, skin, nothing glowing
    if (!this.arm) return;
    this.arm.set({ shFlex: 0, shAway: 0, shRot: 0, elbow: 0, pron: 0, wristFlex: 0, wristDev: 0, hand: 0, handClip: 'grip' });
    this.arm.u.xray.value = 0; this.arm.layer('skin'); this.bottle(false); this.pulseOff();
    Object.keys(this.arm.cartMats).forEach((k) => this.arm.cartMats[k].forEach((m) => (m.emissiveIntensity = 0)));
    this.arm.muscleMats.forEach((m) => (m.emissiveIntensity = 0));
    this.clearTags(); this.clearExtras(); this.dirty = true;
  }
}
