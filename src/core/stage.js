// One renderer, one scene, render on demand. The camera glides between named shots.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// Tier: the GPU name decides first (software, older mobile and older Intel chips get the light path), then
// memory and cores. Safari and Firefox have no deviceMemory: 8+ cores counts as 8 GB there, not 4.
// A high-tier device that still drops frames is stepped down at run time (Stage.watch).
let gpuCache = null;
export function gpuName() {
  if (gpuCache != null) return gpuCache;
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    const lose = gl.getExtension('WEBGL_lose_context'); lose && lose.loseContext();
    return (gpuCache = name);
  } catch { return (gpuCache = ''); }
}
// Frame rate is separate from the quality tier (Draft 20, Prady: "laggy and shaking on Windows"): most Windows
// laptops report an Intel UHD chip and land on the low tier, which capped them at 30 fps; every camera glide then
// moved in visible steps. Now only phones/tablets and software rendering start at 30; any other device starts at
// 60 and drops to 30 only if it really can't keep up (Stage.watch). ?fps=30|60 forces one.
export function startsSmooth(tier) {
  const q = new URLSearchParams(location.search).get('fps');
  if (q === '30' || q === '60') return q === '60';
  if (tier === 'high') return true;
  const gpu = gpuName().toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(gpu) || !gpu) return false;
  if (/android|iphone|ipad/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /macintosh/i.test(navigator.userAgent))) return false;
  return true;
}
export function detectTier() {
  const q = new URLSearchParams(location.search).get('tier');
  if (q) return q;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || (cores >= 8 ? 8 : 4);
  const gpu = gpuName().toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render|mali-[gt]?[0-9]|adreno[^0-9]*[1-5][0-9]{2}\b|powervr|intel.*(hd|uhd) graphics( [0-9]+)?$|intel.*hd graphics [2-6]/.test(gpu)) return 'low';
  if (/android|iphone|ipad/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /macintosh/i.test(navigator.userAgent))) return 'low';
  return mem <= 4 || cores <= 4 ? 'low' : 'high';
}

// What the arm's metal reflects at night: a dark street below, a warm sodium strip overhead, teal and magenta
// neon off to the sides, a cool sky behind. Rendered once into a reflection map (no cost per frame).
function nightEnvScene() {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x07080f);
  const panel = (w, h, color, k, pos, rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.rotation.set(...rot); sc.add(m);
  };
  panel(40, 40, 0x0c0e1c, 1, [0, -6, 0], [-Math.PI / 2, 0, 0]);            // wet street
  panel(10, 2, 0xffb35c, 4, [-4, 8, 3], [Math.PI / 2, 0, 0]);               // sodium strip overhead (warm key)
  panel(16, 6, 0xc8d4ff, 2.2, [3, 9, -2], [Math.PI / 2, 0, 0]);             // cool open sky overhead (keeps metal silver)
  panel(3, 6, 0x2fe0cc, 5, [-9, 2, -3], [0, Math.PI / 2, 0]);               // teal neon, left
  panel(3, 5, 0xff3fa0, 4, [9, 1.5, -4], [0, -Math.PI / 2, 0]);             // magenta neon, right
  panel(30, 10, 0x2a3870, 2, [0, 4, -12]);                                // cool sky behind
  panel(8, 3, 0xffd9a8, 3, [6, 5, 9], [0, Math.PI, 0]);                     // warm shop light, front
  return sc;
}

export class Stage {
  constructor(host) {
    this.tier = detectTier();
    this.high = this.tier === 'high';
    this.smooth = startsSmooth(this.tier);   // 60 fps cap (else 30); see startsSmooth
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: this.high, alpha: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, this.high ? 1.5 : 1));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    host.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.5, 2000);
    this.target = new THREE.Vector3();
    this.camera.position.set(0, 30, 90);

    // Workshop light: a warm bulb key from the front-left, a cool monsoon rim from behind, a low fill.
    this.scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x2a1d14, 0.75));
    const key = new THREE.DirectionalLight(0xffd2a0, 2.6);
    key.position.set(-30, 60, 50);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x86c2ff, 2.3);
    rim.position.set(40, 30, -50);
    this.scene.add(rim);
    // Reflections on every tier: the arm's metal reads as metal only with something to reflect.
    const pm = new THREE.PMREMGenerator(r);
    this.envRoom = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.envNight = pm.fromScene(nightEnvScene(), 0.03).texture;
    this.scene.environment = this.envRoom;
    this.scene.environmentIntensity = 0.45;
    pm.dispose();
    // Glow on LEDs, sparks and hot metal: capable devices only.
    if (this.high) {
      this.composer = new EffectComposer(r);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.35, 0.35, 1.9);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }

    this.dirty = true;
    this.live = 0; // continuous animations holding the loop open
    this.parallax = { x: 0, y: 0, on: false, amount: 2.2 };
    // Lean: while a line is about a point in 3D, the camera eases a little toward it (on top of any shot).
    this.leanK = 0; this.leanF = null; this._lp = new THREE.Vector3(); this._lt = new THREE.Vector3(); this._ld = new THREE.Vector3();
    this.minFrame = this.smooth ? 1000 / 62 : 1000 / 30;   // 60 fps is enough for a story game, even on a 120 Hz screen
    this.drawn = 0;   // frames drawn (the ?fps meter reads it)
    this.holds = new Set();   // things that keep the loop drawing while they say so (animated sprites while visible)
    this.slow = 0; this.fast = 0;
    this.last = 0;
    gsap.ticker.add(() => this.tick());
    // resize: main.js calls resize() after setting the pixel ratio (one resize per window change, not two)
    addEventListener('pointermove', (e) => {
      if (!this.parallax.on || this.reduced) return;
      this.parallax.x = (e.clientX / innerWidth - 0.5) * 2;
      this.parallax.y = (e.clientY / innerHeight - 0.5) * 2;
      this.invalidate();
    });
    this.resize();
  }

  resize() {
    const host = this.renderer.domElement.parentElement;
    const w = host.clientWidth, h = host.clientHeight;
    this.cssW = w; this.cssH = h;
    this.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); }
    this.camera.aspect = w / h;
    // Shots are framed for 16:9. On a taller screen keep that horizontal view (zoom out) and show more
    // above and below, so nothing framed at the sides is cut off; wider screens simply see more.
    this.camera.zoom = Math.min(1, w / h / (16 / 9));
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  invalidate() { this.dirty = true; }
  // Camera shake in world units, fading out over dur seconds (skipped under reduced motion).
  shake(amount = 0.6, dur = 0.45) {
    if (this.reduced) return;
    this.shakeAmt = amount;
    gsap.to(this, { shakeAmt: 0, duration: dur, ease: 'power2.out', onUpdate: () => this.invalidate() });
  }
  // hold(fn): keep drawing while fn() is true (no fn: always, until release). Returns the release function.
  hold(fn) { const f = fn || (() => true); this.holds.add(f); return () => this.release(f); }
  release(f) { if (f) this.holds.delete(f); this.invalidate(); }
  get live() { for (const f of this.holds) if (f()) return true; return false; }
  set live(v) {}

  tick() {
    if (this.paused) return;   // Game.warm: shaders still compiling for the next scene
    const now = performance.now();
    // Load watch: the gap between two browser frames right after we drew one. It does not depend on our own cap
    // (or on the street's 30 fps redraws), so it only grows when drawing is really too heavy for this device.
    if (this._drew && this._tickAt) this.watch(now - this._tickAt);
    this._tickAt = now; this._drew = false;
    // 4 ms of slack under the cap. Frames arrive on vsync, but this runs up to ~1 ms early or late, so a strict
    // "at least minFrame" test randomly skipped one more vsync: 30 fps on a 60 Hz screen came out as an uneven
    // mix of 33 and 50 ms frames (the background lurched on every camera move on the low tier, ~every non-Mac
    // device). With the slack every refresh rate gets an even cadence (60 Hz: 30 / 60 fps, 120 Hz: 30 / 60).
    if (this.minFrame && now - this.last < this.minFrame - 4) return;
    // DOM-only tweens (data 'dom') and the arm lens (data 'lens', it renders itself) never redraw the 3D scene.
    const animating = !this.dirty && !this.live && gsap.globalTimeline.getChildren(true, true, false).some((t) => t.data !== 'lens' && t.data !== 'dom' && t.isActive());
    if (!(this.dirty || animating || this.live)) { this.last = 0; return; }
    this.last = now;
    this._drew = true; this.drawn++;
    this.dirty = false;
    const c = this.camera;
    // Shake: a smooth wobble (two sines, ~9 and ~13 Hz), not a new random spot every frame, and the camera and its
    // target move together. A jitter around a fixed target pivoted the view on the arm, so the far street whipped
    // while the arm stood still: "the background shakes heavily" (Prady, 24 Dec).
    const sk = this.shakeAmt || 0, ts = now / 1000;
    const px = (this.parallax.on ? this.parallax.x * this.parallax.amount : 0) + sk * 0.5 * Math.sin(ts * 57) * Math.cos(ts * 23);
    const py = (this.parallax.on ? -this.parallax.y * this.parallax.amount * 0.5 : 0) + sk * 0.5 * Math.sin(ts * 83 + 1.3);
    c.position.x += px; c.position.y += py;
    const lk = this.leanK, lt = this._lt.copy(this.target), ld = this._ld.set(0, 0, 0);
    lt.x += px; lt.y += py;
    if (lk > 0.001 && this.leanF) {
      const P = this.leanF(); if (P && P.isVector3) this._lp.copy(P);
      // a gentle lean: a twentieth of the way in, a tenth of the way round (it was a third: every line swung the
      // street ~30 px toward its point and snapped back, the same background shake)
      ld.copy(this._lp).sub(c.position).multiplyScalar(0.05 * lk);
      lt.lerp(this._lp, 0.1 * lk);
      c.position.add(ld);
    }
    c.lookAt(lt);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, c);
    c.position.sub(ld);
    c.position.x -= px; c.position.y -= py;
  }
  // Load watch: if most frames after a draw take over 28 ms (under ~36 fps) for ~150 frames, step down: on the high
  // tier first the bloom and extra pixels go; then (any tier) the cap drops from 60 to 30 fps, an even cadence.
  watch(dt) {
    if (dt > 250 || this.minFrame > 30) return;   // a stall (tab switch, loading) or already at 30
    if (dt > 28) this.slow++; else this.fast++;
    if (this.slow + this.fast < 150) return;
    if (this.slow > 0.6 * (this.slow + this.fast)) {
      if (this.composer && !this.stepped) this.stepDown();
      else { this.minFrame = 1000 / 30; this.smooth = false; console.info('stage: slow frames, 30 fps'); }
    }
    this.slow = 0; this.fast = 0;
  }
  stepDown() {
    this.stepped = true;
    this.composer = null;
    this.renderer.setPixelRatio(1);
    this.resize();
    console.info('stage: slow frames, bloom off and 1x pixels');
  }
  maxDpr() { return this.high && !this.stepped ? 2 : 1.25; }
  // Focus with the camera, not a blur: lean(fn) eases toward the point fn() returns; lean(null) eases back.
  lean(fn, dur = 0.8) {
    if (this.reduced) return;
    if (fn) this.leanF = fn;
    gsap.to(this, { leanK: fn ? 1 : 0, duration: fn ? Math.max(dur, 1.2) : 0.9, ease: 'sine.inOut', overwrite: true, onUpdate: () => this.invalidate(), onComplete: () => { if (!fn) this.leanF = null; } });
  }

  // shot: { pos:[x,y,z], look:[x,y,z], fov }
  shot(s, dur = 1.6, ease = 'power3.inOut') {
    const c = this.camera;
    if (this.reduced) dur = Math.min(dur, 0.4);
    const tl = gsap.timeline({ onUpdate: () => { c.updateProjectionMatrix(); this.invalidate(); } });
    if (s.pos) tl.to(c.position, { x: s.pos[0], y: s.pos[1], z: s.pos[2], duration: dur, ease }, 0);
    if (s.look) tl.to(this.target, { x: s.look[0], y: s.look[1], z: s.look[2], duration: dur, ease }, 0);
    if (s.fov) tl.to(c, { fov: s.fov, duration: dur, ease }, 0);
    return tl;
  }
  // Dolly zoom ("vertigo"): the camera slides back across the ground (height kept) while the lens narrows, so
  // everything at the look point keeps its size and whatever stands far behind it looms. k = new / old distance.
  vertigo(k = 1.5, dur = 2, ease = 'sine.inOut') {
    const c = this.camera, L = this.target.clone(), P0 = c.position.clone();
    const flat = new THREE.Vector3(P0.x - L.x, 0, P0.z - L.z).normalize();
    const D0 = P0.distanceTo(L), t0 = Math.tan(THREE.MathUtils.degToRad(c.fov / 2));
    // horizontal slide m that makes the distance k·D0 (solve |P0 + m·flat − L| = k·D0)
    const v = P0.clone().sub(L), bq = 2 * v.dot(flat), cq = v.lengthSq() - k * k * D0 * D0;
    const m = (-bq + Math.sqrt(Math.max(0, bq * bq - 4 * cq))) / 2;
    const st = { u: 0 };
    return gsap.to(st, { u: 1, duration: this.reduced ? Math.min(dur, 0.4) : dur, ease, onUpdate: () => {
      c.position.copy(P0).addScaledVector(flat, m * st.u);
      c.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(t0 * D0 / c.position.distanceTo(L)));
      c.updateProjectionMatrix(); this.invalidate();
    } });
  }
  cut(s) {
    const c = this.camera;
    // a cut is final: a shot still easing (slow frames stretch it past its beat) must not drag the camera back
    if (s.pos) gsap.killTweensOf(c.position);
    if (s.look) gsap.killTweensOf(this.target);
    if (s.fov) gsap.killTweensOf(c, 'fov');
    if (s.pos) c.position.set(...s.pos);
    if (s.look) this.target.set(...s.look);
    if (s.fov) { c.fov = s.fov; c.updateProjectionMatrix(); }
    this.invalidate();
  }
  // World point → CSS pixels inside the stage element.
  // Screen point of a world point, in the canvas's CSS pixels. The size is cached by resize(), so pins that
  // follow 3D points every frame never force a layout read.
  toScreen(v) {
    const p = (this._tsv || (this._tsv = new THREE.Vector3())).copy(v).project(this.camera);
    const w = this.cssW || this.renderer.domElement.clientWidth, h = this.cssH || this.renderer.domElement.clientHeight;
    return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h };
  }
  pick(ev, objects) {
    const el = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((ev.clientX - el.left) / el.width) * 2 - 1, -((ev.clientY - el.top) / el.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    return ray.intersectObjects(objects, true)[0];
  }
}

// A picture card standing in the 3D scene (2.5D): plates, dioramas, people.
const loader = new THREE.TextureLoader();
const texCache = new Map();
export function tex(url, stage) {
  if (!texCache.has(url)) {
    const t = loader.load(url, () => stage && stage.invalidate());
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(url, t);
  }
  return texCache.get(url);
}
export function card(url, stage, { w = 10, h, aspect, x = 0, y = 0, z = 0, lit = false, opacity = 1, anchor = 'bottom' } = {}) {
  const t = tex(url, stage);
  const H = h ?? w / (aspect || 1);
  const g = new THREE.PlaneGeometry(w, H);
  if (anchor === 'bottom') g.translate(0, H / 2, 0);
  const m = lit
    ? new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, alphaTest: 0.02, opacity })
    : new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.02, opacity, toneMapped: false });
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  // Keep the picture's own proportions once it has loaded.
  const fix = () => { if (t.image && t.image.width) { mesh.scale.x = (t.image.width / t.image.height) * H / w; stage && stage.invalidate(); } };
  if (t.image && t.image.width) fix(); else { let n = 0; const iv = setInterval(() => { if (t.image && t.image.width) { clearInterval(iv); fix(); } else if (++n > 300) clearInterval(iv); }, 100); }   // gives up after 30 s (a missing image)
  return mesh;
}

// Soft contact shadow, drawn once to a small canvas: no shadow maps needed.
let shadowTex;
export function contactShadow(w = 20, d = 8, opacity = 0.35) {
  if (!shadowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(20,22,45,0.9)');
    grd.addColorStop(1, 'rgba(20,22,45,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    shadowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  return m;
}
