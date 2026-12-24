// The test rig: the one real-time 3D object. 1 world unit = 1 cm at rig scale.
// Hierarchy: base (yaw) → shoulder (pitch) → upper link → elbow (bend) → fore link → gripper.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import gsap from 'gsap';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
const armUrl = new URL('../assets/arm.glb', import.meta.url).href;

// The modelled arm (tools/arm_build.py): named parts per Mk level, e.g. mk3_shoulder. Loaded once.
let ARM = null;
// A request that stalls (school proxies) must never hold the game: after timeoutMs the simple rig stands in,
// and a late arrival is ignored (the hardware never changes under the student mid-screen).
export async function loadArm(timeoutMs = 15000) {
  if (ARM) return ARM;
  try {
    const gltf = await Promise.race([
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(armUrl),
      new Promise((_, no) => setTimeout(() => no(new Error(`arm model took over ${timeoutMs / 1000} s`)), timeoutMs)),
    ]);
    gltf.scene.updateMatrixWorld(true);
    ARM = {};
    gltf.scene.traverse((o) => { if (/^mk\d_\w+$/.test(o.name) && !ARM[o.name]) ARM[o.name] = o; });
  } catch (e) { console.warn('arm model failed, using the simple rig', e); ARM = null; }
  return ARM;
}
const SLOTS = ['base', 'yaw', 'shoulder', 'upperBody', 'elbow', 'foreBody', 'wrist', 'finger'];

const C = {
  navy: 0x2e3462, navyDeep: 0x23284a, teal: 0x1fa898, coral: 0xf0644a,
  cream: 0xfff3e0, sun: 0xffc83d, steel: 0xc9ced8,
};
// Finish pass on the Blender arm: physical materials with clearcoat on painted parts, crisper
// metals, so the arm reads as a real machine under the street lights (AO stays in vertex colour).
const FINISH = {
  rust: { color: 0xc4532c, metalness: 0.3, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.28 },
  darksteel: { color: 0x2b2e36, metalness: 0.85, roughness: 0.32 },
  alu: { color: 0xa6acb8, metalness: 0.8, roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.4 },
  steel: { color: 0xa9afba, metalness: 0.95, roughness: 0.3 },
  yellow: { color: 0xffb51c, metalness: 0.05, roughness: 0.4, clearcoat: 0.9, clearcoatRoughness: 0.14 },
  saffron: { color: 0xf56a00, metalness: 0.1, roughness: 0.36, clearcoat: 0.8, clearcoatRoughness: 0.16 },
  servo: { color: 0x1b1d25, metalness: 0.1, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  iron: { color: 0x2c2d33, metalness: 0.75, roughness: 0.48 },
  brass: { metalness: 1.0, roughness: 0.22 },
  coral: { roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 },
  navy: { roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 },
  tape: { color: 0x8f9298, roughness: 0.7 },
};
function upgrade(m) {
  const f = FINISH[m.name];
  if (!f) return m.clone();
  const p = new THREE.MeshPhysicalMaterial({
    name: m.name, color: m.color.clone(), map: m.map || null, vertexColors: m.vertexColors, roughness: m.roughness, metalness: m.metalness,
    emissive: m.emissive.clone(), emissiveIntensity: m.emissiveIntensity, normalMap: m.normalMap || null, envMapIntensity: 1.15,
  });
  for (const [k, v] of Object.entries(f)) { if (k === 'color') p.color.set(v); else p[k] = v; }
  if (DETAIL[m.name]) addDetail(p, DETAIL[m.name]);
  return p;
}

// Surface detail without UVs (the arm has none): value noise in each part's own space, so it rides along
// with the part. brush = machining streaks in the roughness of bare metal; grime = soft dirt in the paint.
// Mk1 scrap is filthy, the Mk4 hero shell nearly clean. Three noise lookups per pixel, arm only.
const DETAIL = {
  alu: { brush: 1, grime: 0.12 }, steel: { brush: 1, grime: 0.1 }, darksteel: { brush: 0.6, grime: 0.3 }, iron: { brush: 0.5, grime: 0.6 },
  brass: { brush: 0.4, grime: 0.15 }, rust: { brush: 0, grime: 0.9 }, wood: { brush: 0, grime: 0.5 }, yellow: { brush: 0, grime: 0.35 },
  saffron: { brush: 0, grime: 0.08 }, servo: { brush: 0, grime: 0.2 }, navy: { brush: 0, grime: 0.15 }, coral: { brush: 0, grime: 0.2 },
};
const NOISE = `
varying vec3 vOP;
float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float dNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dHash(i), dHash(i + vec3(1,0,0)), f.x), mix(dHash(i + vec3(0,1,0)), dHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(dHash(i + vec3(0,0,1)), dHash(i + vec3(1,0,1)), f.x), mix(dHash(i + vec3(0,1,1)), dHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;
function addDetail(m, { brush, grime }) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position * 0.001;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gN = dNoise(vOP * 1.4) * 0.65 + dNoise(vOP * 4.7) * 0.35;
        diffuseColor.rgb *= 1.0 - ${grime.toFixed(2)} * 0.38 * smoothstep(0.45, 0.85, gN);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float rN = dNoise(vOP * 3.1);
        float st = dNoise(vec3(vOP.x * 0.5, vOP.y * 38.0, vOP.z * 38.0));
        roughnessFactor = clamp(roughnessFactor * (0.82 + 0.36 * rN) + ${brush.toFixed(2)} * (st - 0.5) * 0.3 + ${grime.toFixed(2)} * 0.18 * smoothstep(0.45, 0.85, gN), 0.18, 1.0);`);
  };
  m.customProgramCacheKey = () => `detail-${brush}-${grime}`;
}

const mat = (color, extra = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.35, ...extra });

export const SHOULDER_H = 6; // shoulder pivot height above the bench, cm

export class Rig {
  constructor(stage) {
    this.stage = stage;
    this.root = new THREE.Group();
    this.angles = { base: 0, shoulder: 20, elbow: 0, grip: 0 };
    this.mode = 'mk4';
    this.L1 = 8; this.L2 = 12;
    this.mats = {
      link: mat(C.sun, { emissive: new THREE.Color(0x3a2a00) }), joint: mat(C.teal, { emissive: new THREE.Color(0x000000) }),
      accent: mat(C.coral), base: mat(C.cream, { roughness: 0.6 }), finger: mat(C.steel, { metalness: 0.4 }),
    };
    this.build();
    this.ghosts = new THREE.Group();
    this.root.add(this.ghosts);
    this.overlays = new THREE.Group();
    this.root.add(this.overlays);
    this.look = 4;
    this.attachLooks();
  }

  // Put every Mk level's modelled parts on the rig's pivots; only the current level shows.
  attachLooks() {
    if (!ARM || this.looks) return;
    const holder = (name) => {
      const src = ARM[name];
      if (!src) return null;
      const h = new THREE.Group();
      const c = src.clone(true);
      src.matrixWorld.decompose(c.position, c.quaternion, c.scale);
      h.add(c);
      h.userData.meshes = [];
      c.traverse((o) => { if (o.isMesh) { o.material = upgrade(o.material); if (o.material.name === 'led') o.material.emissiveIntensity = 2.6; o.material.userData.e0 = o.material.emissive.clone(); o.material.userData.ei0 = o.material.emissiveIntensity; h.userData.meshes.push(o); } });
      return h;
    };
    this.looks = {};
    for (let n = 1; n <= 4; n++) {
      const L = {};
      SLOTS.forEach((s) => { if (s !== 'finger') L[s] = holder(`mk${n}_${s}`); });
      if (L.base) this.root.add(L.base);
      if (L.yaw) { L.yaw.position.y = -1.2; this.baseYaw.add(L.yaw); }
      if (L.shoulder) this.shoulder.add(L.shoulder);
      if (L.upperBody) this.shoulder.add(L.upperBody);
      if (L.elbow) this.elbow.add(L.elbow);
      if (L.foreBody) this.elbow.add(L.foreBody);
      if (L.wrist) this.wrist.add(L.wrist);
      L.fingers = this.fingers.map((f) => { const h = holder(`mk${n}_finger`); if (h) { if (f.s < 0) h.scale.y = -1; f.pivot.add(h); } return h; }).filter(Boolean);
      this.looks[n] = L;
    }
    Object.values(this.mats).forEach((m) => (m.visible = false)); // retire the simple shapes
    this.setLengths(this.L1, this.L2);
    this.updateLook();
  }
  setLook(n) { this.look = n; this.updateLook(); }
  // Mk1 mode is always the pipe; any jointed mode shows at least Mk2 hardware.
  get lookN() { return this.mode === 'mk1' ? 1 : Math.max(2, this.look || 2); }
  updateLook() {
    if (!this.looks) return;
    const eff = this.lookN;
    for (let n = 1; n <= 4; n++) {
      const L = this.looks[n];
      SLOTS.forEach((s) => { if (L[s]) L[s].visible = n === eff; });
      L.fingers.forEach((h) => (h.visible = n === eff));
    }
    this.stage.invalidate();
  }
  part(slot) { return this.looks ? this.looks[this.lookN][slot] : null; }

  build() {
    const m = this.mats;
    // Turntable + base tower
    this.turntable = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6, 1.2, 48), m.base);
    this.turntable.position.y = 0.6;
    this.root.add(this.turntable);
    this.baseYaw = new THREE.Group();
    this.baseYaw.position.y = 1.2;
    this.root.add(this.baseYaw);
    const tower = new THREE.Mesh(new RoundedBoxGeometry(4.2, SHOULDER_H - 1.2, 4.2, 4, 0.8), m.base);
    tower.position.y = (SHOULDER_H - 1.2) / 2;
    this.baseYaw.add(tower);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.5, 32), m.accent);
    band.position.y = SHOULDER_H - 2.6;
    this.baseYaw.add(band);

    this.shoulder = new THREE.Group();
    this.shoulder.position.y = SHOULDER_H - 1.2;
    this.baseYaw.add(this.shoulder);
    this.shoulderCap = this.jointCap(1.9);
    this.shoulder.add(this.shoulderCap);

    this.upper = new THREE.Mesh(new THREE.BufferGeometry(), m.link);
    this.shoulder.add(this.upper);
    this.elbow = new THREE.Group();
    this.shoulder.add(this.elbow);
    this.elbowCap = this.jointCap(1.6);
    this.elbow.add(this.elbowCap);
    this.fore = new THREE.Mesh(new THREE.BufferGeometry(), m.link);
    this.elbow.add(this.fore);

    this.wrist = new THREE.Group();
    this.elbow.add(this.wrist);
    const palm = new THREE.Mesh(new RoundedBoxGeometry(1.4, 2.6, 2.2, 3, 0.4), m.accent);
    this.wrist.add(palm);
    this.fingers = [1, -1].map((s) => {
      const pivot = new THREE.Group();
      pivot.position.set(0.5, s * 0.9, 0);
      const f = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.5, 1.6, 2, 0.22), m.finger);
      f.position.x = 1.2;
      pivot.add(f);
      this.wrist.add(pivot);
      return { pivot, s };
    });
    this.tip = new THREE.Object3D();
    this.tip.position.x = 2.4;
    this.wrist.add(this.tip);
    this.setLengths(8, 12);
    this.apply();
  }

  jointCap(r) {
    const g = new THREE.Group();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 3.0, 40), this.mats.joint);
    cyl.rotation.x = Math.PI / 2;
    g.add(cyl);
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 3.1, 24), this.mats.accent);
    dot.rotation.x = Math.PI / 2;
    g.add(dot);
    g.userData.cyl = cyl;
    return g;
  }

  link(len, thick) {
    const g = new RoundedBoxGeometry(len, thick, thick * 0.9, 4, thick * 0.35);
    g.translate(len / 2, 0, 0);
    return g;
  }

  // mode: 'mk1' stiff 20 cm beam (no elbow, no gripper), 'mk2' elbow at L1, 'mk4' full arm.
  setMode(mode, elbowAt = 8) {
    this.mode = mode;
    if (mode === 'mk1') this.setLengths(20, 0.001);
    else this.setLengths(elbowAt, 20 - elbowAt);
    this.elbowCap.visible = mode !== 'mk1';
    this.fingers.forEach((f) => (f.pivot.visible = mode === 'mk4' || mode === 'mk3'));
    this.tip.position.x = mode === 'mk1' ? 0.8 : 2.4;   // Mk1's tip is the rubber end of the 20 cm pipe
    this.updateLook();
    this.apply();
  }
  setLengths(L1, L2) {
    this.L1 = L1; this.L2 = L2;
    this.upper.geometry.dispose();
    this.upper.geometry = this.link(L1, 1.7);
    this.elbow.position.x = L1;
    this.fore.geometry.dispose();
    this.fore.geometry = this.link(Math.max(L2 - 2.4, 0.01), 1.4);
    this.fore.visible = L2 > 0.1;
    this.wrist.position.x = Math.max(L2 - 2.4, 0);
    if (this.looks) for (let n = 1; n <= 4; n++) {
      const L = this.looks[n];
      if (L.upperBody) L.upperBody.scale.x = L1 / 10;
      if (L.foreBody) L.foreBody.scale.x = Math.max(L2 - 2.4, 0.01) / 10;
    }
    this.stage.invalidate();
  }

  // Angles in degrees. shoulder: above horizontal. elbow: bend relative to the upper link (+ = up).
  set(a, dur = 0) {
    const target = { ...this.angles, ...a };
    if (this.mode === 'mk1') target.elbow = 0;
    if (!dur) { Object.assign(this.angles, target); this.apply(); return null; }
    return gsap.to(this.angles, { ...target, duration: dur, ease: 'power2.inOut', onUpdate: () => this.apply() });
  }
  apply() {
    const d = THREE.MathUtils.degToRad;
    this.baseYaw.rotation.y = d(this.angles.base);
    this.shoulder.rotation.z = d(this.angles.shoulder);
    this.elbow.rotation.z = d(this.angles.elbow);
    const g = this.angles.grip; // 0 open → 90 fully closed
    // Open spreads the jaws outward in a V, closed brings them parallel; they never cross (Prady, 24 Dec: the
    // jaws made an X). The sign was the wrong way round, so "open" crossed them and "closing" spread them.
    // Holding something, the jaws stop where they meet it, however far the hand is told to close.
    const gs = this.holdGrip != null ? Math.min(g, this.holdGrip) : g;
    this.fingers.forEach((f) => (f.pivot.rotation.z = f.s * d(35 - gs * 0.38)));
    this.stage.invalidate();
  }

  // The jaw pads: the tip end of the upper finger in its pivot's space (the shown look's meshes), cached per look.
  _pads() {
    const key = this.looks ? this.lookN : 0;
    if (this._padKey === key && this._padPts) return this._padPts;
    const f = this.fingers.find((q) => q.s === 1), pv = f.pivot, rz = pv.rotation.z;
    pv.rotation.z = 0; this.root.updateMatrixWorld(true);
    const inv = pv.matrixWorld.clone().invert(), m = new THREE.Matrix4(), v = new THREE.Vector3(), pts = [];
    pv.traverse((o) => {
      if (!o.isMesh || !o.geometry || (o.material && o.material.visible === false)) return;
      for (let p = o; p && p !== pv; p = p.parent) if (!p.visible) return;
      m.multiplyMatrices(inv, o.matrixWorld);
      const pos = o.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 1500));
      for (let i = 0; i < pos.count; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(m); pts.push(v.x, v.y); }
    });
    pv.rotation.z = rz; this.root.updateMatrixWorld(true);
    let xmax = -1e9; for (let i = 0; i < pts.length; i += 2) xmax = Math.max(xmax, pts[i]);
    const pad = []; for (let i = 0; i < pts.length; i += 2) if (pts[i] > xmax - 0.8) pad.push(pts[i], pts[i + 1]);
    this._padKey = key; this._padPts = { pad, py: pv.position.y, px: pv.position.x };
    return this._padPts;
  }
  // Gap between the two jaw pads (cm) at a grip value, and the point midway between them (wrist space x).
  jawGap(grip) {
    const { pad, py, px } = this._pads(), t = THREE.MathUtils.degToRad(35 - grip * 0.38), c = Math.cos(t), sn = Math.sin(t);
    let lo = 1e9, xs = 0, n = 0;
    for (let i = 0; i < pad.length; i += 2) { const x = pad[i], y = pad[i + 1]; lo = Math.min(lo, py + x * sn + y * c); xs += px + x * c - y * sn; n++; }
    return { gap: 2 * lo, x: n ? xs / n : 2.4 };
  }
  // Hold an object w cm across: the jaws close on it and stop there. Returns the grip value where they meet.
  hold(w) {
    let stop = 0;
    for (let gr = 0; gr <= 90; gr += 1) { if (this.jawGap(gr).gap < w) break; stop = gr; }
    this.holdGrip = stop; this.apply();
    return stop;
  }
  release() { this.holdGrip = null; this.apply(); }
  // The point midway between the jaw pads, in world space: where a held object sits.
  gripWorld(grip = this.holdGrip != null ? Math.min(this.angles.grip, this.holdGrip) : this.angles.grip) {
    this.root.updateMatrixWorld(true);
    return this.wrist.localToWorld(new THREE.Vector3(this.jawGap(grip).x, 0, 0));
  }

  // Tip in the arm's own plane, cm from the shoulder pivot (x out, y up).
  tipPlanar() {
    const a = THREE.MathUtils.degToRad(this.angles.shoulder);
    const b = a + THREE.MathUtils.degToRad(this.angles.elbow);
    return { x: this.L1 * Math.cos(a) + this.L2 * Math.cos(b), y: this.L1 * Math.sin(a) + this.L2 * Math.sin(b) };
  }
  tipWorld() { this.root.updateMatrixWorld(true); return this.tip.getWorldPosition(new THREE.Vector3()); }
  shoulderWorld() { this.root.updateMatrixWorld(true); return this.shoulder.getWorldPosition(new THREE.Vector3()); }
  // Planar point (cm from shoulder, in the side plane at base yaw 0) → world.
  planeToWorld(x, y) { const s = this.shoulderWorld(); return new THREE.Vector3(s.x + x, s.y + y, s.z); }

  glow(joint, on = true, color = 0xffc83d) {
    if (this.looks) {
      const hs = joint === 'gripper' ? this.looks[this.lookN].fingers : [this.part({ base: 'base', shoulder: 'shoulder', elbow: 'elbow' }[joint])];
      hs.filter(Boolean).forEach((h) => h.userData.meshes.forEach((m) => {
        if (m.material.name === 'led') return;
        m.material.emissive = on ? new THREE.Color(color) : m.material.userData.e0.clone();
        m.material.emissiveIntensity = on ? 0.45 : m.material.userData.ei0;
      }));
      this.stage.invalidate();
      return;
    }
    const cap = { shoulder: this.shoulderCap, elbow: this.elbowCap }[joint];
    const meshes = joint === 'base' ? [this.turntable] : joint === 'gripper' ? this.fingers.map((f) => f.pivot.children[0]) : [cap.userData.cyl];
    meshes.forEach((mesh) => {
      if (!mesh.material.userData.own) { mesh.material = mesh.material.clone(); mesh.material.userData.own = true; }
      mesh.material.emissive = new THREE.Color(on ? color : 0x000000);
      mesh.material.emissiveIntensity = on ? 0.55 : 0;
    });
    this.stage.invalidate();
  }

  // A burst of sparks and a flash ring at a world point (cheap: one Points object, one ring).
  sparks(world, { n = 90, color = C.sun, size = 0.95, spread = 11 } = {}) {
    const local = this.root.worldToLocal(world.clone());
    const pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * Math.PI * 0.8, s = spread * (0.5 + Math.random());
      vel.push([Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + 3, Math.sin(a) * Math.cos(e) * s]);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.copy(local); ring.lookAt(this.root.worldToLocal(this.stage.camera.position.clone()));
    this.overlays.add(pts, ring);
    const st = { t: 0 };
    return gsap.to(st, { t: 1, duration: 0.75, ease: 'none', onUpdate: () => {
      const t = st.t;
      for (let i = 0; i < n; i++) {
        pos[i * 3] = local.x + vel[i][0] * t * 0.5;
        pos[i * 3 + 1] = local.y + vel[i][1] * t * 0.5 - 9 * t * t;
        pos[i * 3 + 2] = local.z + vel[i][2] * t * 0.5;
      }
      geo.attributes.position.needsUpdate = true;
      pts.material.opacity = 1 - t;
      ring.scale.setScalar(1 + t * 7); ring.material.opacity = 0.9 * (1 - t);
      this.stage.invalidate();
    }, onComplete: () => { this.overlays.remove(pts, ring); geo.dispose(); pts.material.dispose(); ring.geometry.dispose(); ring.material.dispose(); } });
  }

  // Upgrade ceremony: the new part flies in from the camera side, snaps on with sparks, then the arm flexes.
  // part: 'elbow' (Mk2), 'shoulder' (Mk3, reinforced), 'hand' (Mk4, gripper + control).
  async ceremony(part, audio) {
    const P = (s) => this.part(s);
    const targets = (this.looks
      ? (part === 'elbow' ? [P('elbow'), P('foreBody'), this.wrist] : part === 'shoulder' ? [P('shoulder'), P('upperBody')] : [this.wrist])
      : (part === 'elbow' ? [this.elbowCap, this.fore, this.wrist] : part === 'shoulder' ? [this.shoulderCap, this.upper] : [this.wrist])).filter(Boolean);
    const saved = targets.map((o) => ({ o, p: o.position.clone(), r: o.rotation.z, s: o.scale.clone() }));
    const reduced = this.stage.reduced;
    if (!reduced) {
      saved.forEach(({ o, p, s }) => { o.position.set(p.x - 3, p.y + 9, p.z + 12); o.scale.set(s.x * 0.15, s.y * 0.15, s.z * 0.15); o.rotation.z += Math.PI * 1.5; });
      audio && audio.whoosh();
      await new Promise((res) => {
        const tl = gsap.timeline({ onUpdate: () => this.stage.invalidate(), onComplete: res });
        saved.forEach(({ o, p, r, s }, i) => {
          tl.to(o.position, { x: p.x, y: p.y, z: p.z, duration: 0.6, ease: 'power3.in' }, i * 0.14)
            .to(o.scale, { x: s.x, y: s.y, z: s.z, duration: 0.6, ease: 'power2.out' }, i * 0.14)
            .to(o.rotation, { z: r, duration: 0.6, ease: 'power2.out' }, i * 0.14);
        });
      });
    }
    this.root.updateMatrixWorld(true);
    const at = targets[0].getWorldPosition(new THREE.Vector3());
    this.sparks(at);
    this.stage.shake(0.9, 0.5);
    if (audio) { audio.snap(); audio.drum(); }
    // A proud flex: lift, curl, open and close the hand, settle.
    const a0 = { ...this.angles };
    await this.set({ shoulder: 62, elbow: this.mode === 'mk1' ? 0 : 70, grip: 0 }, 0.5);
    if (this.fingers[0].pivot.visible) { await this.set({ grip: 70 }, 0.18); await this.set({ grip: 0 }, 0.18); }
    await this.set(a0, 0.6);
  }

  // Level-up: a teal light sweeps along the arm.
  sweep() {
    if (this.looks) {
      const tl = gsap.timeline();
      ['base', 'upperBody', 'foreBody'].map((s) => this.part(s)).filter(Boolean).forEach((h, i) => h.userData.meshes.forEach((m) => {
        if (m.material.name === 'led') return;
        m.material.emissive = new THREE.Color(C.teal); m.material.emissiveIntensity = 0;
        tl.to(m.material, { emissiveIntensity: 0.8, duration: 0.35, yoyo: true, repeat: 1, ease: 'sine.inOut', onUpdate: () => this.stage.invalidate(),
          onComplete: () => { m.material.emissive = m.material.userData.e0.clone(); m.material.emissiveIntensity = m.material.userData.ei0; } }, i * 0.3);
      }));
      return tl;
    }
    const parts = [this.turntable, this.upper, this.fore];
    const tl = gsap.timeline();
    parts.forEach((p, i) => {
      if (!p.material.userData.own) { p.material = p.material.clone(); p.material.userData.own = true; }
      p.material.emissive = new THREE.Color(C.teal);
      p.material.emissiveIntensity = 0;
      tl.to(p.material, { emissiveIntensity: 0.9, duration: 0.35, yoyo: true, repeat: 1, ease: 'sine.inOut', onUpdate: () => this.stage.invalidate() }, i * 0.3);
    });
    tl.eventCallback('onComplete', () => { [this.upper, this.fore].forEach((p) => { p.material.emissive = new THREE.Color(0x3a2a00); p.material.emissiveIntensity = 1; }); this.stage.invalidate(); });
    return tl;
  }

  // Ghost path: a faint trail of where the tip went.
  ghostFrom(points) {
    const g = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: C.cream, transparent: true, opacity: 0.55 }));
    this.ghosts.add(line);
    this.stage.invalidate();
    return line;
  }
  clearGhosts() { this.ghosts.clear(); this.stage.invalidate(); }

  // Reach ring in the side plane: every place the tip can reach.
  ring(inner, outer, { color = C.teal, opacity = 0.34 } = {}) {
    if (!this._ring) {
      this._ring = new THREE.Mesh(new THREE.RingGeometry(1, 2, 96, 1, -0.6, Math.PI + 1.2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
      this.overlays.add(this._ring);
      this._ringState = { inner, outer };
    }
    this._ring.visible = true;
    const s = this.shoulderWorld();
    this._ring.position.copy(this.root.worldToLocal(new THREE.Vector3(s.x, s.y, s.z - 2.2)));
    return gsap.to(this._ringState, {
      inner: Math.max(inner, 0.05), outer, duration: 0.3, ease: 'power2.out',
      onUpdate: () => {
        this._ring.geometry.dispose();
        this._ring.geometry = new THREE.RingGeometry(this._ringState.inner, this._ringState.outer, 96, 1, -0.6, Math.PI + 1.2);
        this.stage.invalidate();
      },
    });
  }
  hideRing() { if (this._ring) { this._ring.visible = false; this.stage.invalidate(); } }
  // The zone drawn by the tip (S6): the ring fills in behind a sweep, so it reads as made by the tip's movement.
  ringSweep(inner, outer, dur = 2.6) {
    const tw = this.ring(inner, outer); tw && tw.kill();
    this._ringState = { inner, outer };
    const st = { a: 0.001 }, full = Math.PI + 1.2;
    const build = () => { this._ring.geometry.dispose(); this._ring.geometry = new THREE.RingGeometry(Math.max(inner, 0.05), outer, 96, 1, -0.6, st.a); this.stage.invalidate(); };
    build();
    return gsap.to(st, { a: full, duration: dur, ease: 'none', onUpdate: build });
  }

  arc(radius, from = -15, to = 80, color = C.cream) {
    const pts = [];
    for (let a = from; a <= to; a += 2) {
      const r = THREE.MathUtils.degToRad(a);
      pts.push(this.planeToWorld(radius * Math.cos(r), radius * Math.sin(r)));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(g, new THREE.LineDashedMaterial({ color, dashSize: 0.8, gapSize: 0.6 }));
    line.computeLineDistances();
    this.overlays.add(line);
    this.stage.invalidate();
    return line;
  }
}
