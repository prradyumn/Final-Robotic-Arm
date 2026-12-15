// One renderer, one scene, render on demand. The camera glides between named shots.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export function detectTier() {
  const q = new URLSearchParams(location.search).get('tier');
  if (q) return q;
  const mem = navigator.deviceMemory || 4;
  const cores = navigator.hardwareConcurrency || 4;
  return mem <= 4 || cores <= 4 ? 'low' : 'high';
}

export class Stage {
  constructor(host) {
    this.tier = detectTier();
    this.high = this.tier === 'high';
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
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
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
    this.minFrame = this.high ? 0 : 1000 / 30;
    this.last = 0;
    gsap.ticker.add(() => this.tick());
    addEventListener('resize', () => this.resize());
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
    this.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); }
    this.camera.aspect = w / h;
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
  hold() { this.live++; }
  release() { this.live = Math.max(0, this.live - 1); this.invalidate(); }

  tick() {
    const now = performance.now();
    const animating = gsap.globalTimeline.getChildren(true, true, false).some((t) => t.isActive());
    if (!(this.dirty || this.live || animating)) return;
    if (this.minFrame && now - this.last < this.minFrame) return;
    this.last = now;
    this.dirty = false;
    const c = this.camera;
    const sk = this.shakeAmt || 0;
    const px = (this.parallax.on ? this.parallax.x * this.parallax.amount : 0) + (Math.random() - 0.5) * sk;
    const py = (this.parallax.on ? -this.parallax.y * this.parallax.amount * 0.5 : 0) + (Math.random() - 0.5) * sk;
    c.position.x += px; c.position.y += py;
    c.lookAt(this.target);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, c);
    c.position.x -= px; c.position.y -= py;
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
  cut(s) {
    const c = this.camera;
    if (s.pos) c.position.set(...s.pos);
    if (s.look) this.target.set(...s.look);
    if (s.fov) { c.fov = s.fov; c.updateProjectionMatrix(); }
    this.invalidate();
  }
  // World point → CSS pixels inside the stage element.
  toScreen(v) {
    const p = v.clone().project(this.camera);
    const el = this.renderer.domElement;
    return { x: (p.x * 0.5 + 0.5) * el.clientWidth, y: (-p.y * 0.5 + 0.5) * el.clientHeight };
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
  if (t.image && t.image.width) fix(); else { const iv = setInterval(() => { if (t.image && t.image.width) { clearInterval(iv); fix(); } }, 100); }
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
