// Lohdaitya as a rigged 3D robot (built by tools/world/loh.py): one skinned mesh, a baked rust-paint
// atlas (albedo + roughness/metal) and an emissive eye. Clips: fall, land, rise, idle, walk.
//
// Poses are sampled, never played: the caller says "clip X at time t" (the entry's master timeline,
// or the world clock for the skyline idle), so stepping and skipping stay exact.
// Look: lit by the scene's lights and the night environment, plus a fresnel rim so his silhouette reads
// against the sky, and a "hot" glow for the burn-in through the clouds. Fog is thinned like the sprites'.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const URL_GLB = new URL('../assets/lohdaitya.glb', import.meta.url).href;
export const LOH_SCALE = 200;   // model units (body ~10 tall) → cm: a ~20 m giant, the painted sprite's size
let cache = null;
const X_AXIS = new THREE.Vector3(1, 0, 0), Y_AXIS = new THREE.Vector3(0, 1, 0);

export function preloadLoh() {
  if (!cache) cache = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(URL_GLB).catch((e) => { console.warn('lohdaitya.glb', e); cache = null; return null; });
  return cache;
}

export class Loh3D {
  constructor(gltf, { env = null, fogScale = 0.42 } = {}) {
    this.group = new THREE.Group();
    // one robot per instance: clone the skinned scene so the entry and the skyline can coexist
    const root = gltf.scene;
    this.root = root;
    root.scale.setScalar(LOH_SCALE);
    this.group.add(root);
    this.u = { rim: { value: new THREE.Color(1.0, 0.22, 0.12) }, rimK: { value: 0.6 }, hot: { value: 0 }, fogScale: { value: fogScale },
      sweep: { value: -1e5 }, pow: { value: 0 }, band: { value: 120 } };   // power-up: red lines burn up to world height `sweep`
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;      // skinned bounds don't follow the pose
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const out = mats.map((m) => {
        if (/eye/.test(m.name)) {
          this.eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.7, 0.45), toneMapped: false, fog: false });
          return this.eyeMat;
        }
        m.envMap = env; m.envMapIntensity = 0.55; m.color.setRGB(0.5, 0.27, 0.3);   // night: the bench's key light is tuned for the lab, not a 20 m robot
        m.onBeforeCompile = (sh) => this.patch(sh);
        m.customProgramCacheKey = () => 'loh3d';
        return m;
      });
      o.material = Array.isArray(o.material) ? out : out[0];
    });
    this.mixer = new THREE.AnimationMixer(root);
    this.actions = {};
    for (const clip of gltf.animations) {
      const a = this.mixer.clipAction(clip); a.play(); a.enabled = true; a.setEffectiveWeight(0);
      this.actions[clip.name] = a;
    }
    this.eyeBone = root.getObjectByName('eye');
    // Bones driven on top of the clips (head scan, claw flex): their rest pose is restored before each sample.
    const bone = (n) => root.getObjectByName(n) || root.getObjectByName(n.replace(/\./g, ''));
    this.headBone = bone('head');
    this.clawBones = ['claw0.R', 'claw1.R', 'claw2.R'].map(bone).filter(Boolean);
    this.rest = [this.headBone, ...this.clawBones].filter(Boolean).map((b) => [b, b.quaternion.clone()]);
    this._q = new THREE.Quaternion();
    this.pose('idle', 0);
  }
  patch(sh) {
    Object.assign(sh.uniforms, { uRim: this.u.rim, uRimK: this.u.rimK, uHot: this.u.hot, uFogScale: this.u.fogScale, uSweep: this.u.sweep, uPow: this.u.pow, uBand: this.u.band });
    sh.vertexShader = 'varying float vLohY;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vLohY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = 'uniform vec3 uRim; uniform float uRimK; uniform float uHot; uniform float uFogScale; uniform float uSweep; uniform float uPow; uniform float uBand; varying float vLohY;\n' + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float fr = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 4.0);
          totalEmissiveRadiance += uRim * fr * uRimK + vec3(1.0, 0.42, 0.16) * uHot * (0.05 + 1.4 * fr);
          if (uPow > 0.0) {   // power-up: a hot front climbing the body, circuit bands and charged edges below it
            float d = (vLohY - uSweep) / uBand;
            float front = exp(-d * d);
            float below = 1.0 - smoothstep(-0.2, 0.2, d);
            float lines = smoothstep(0.975, 1.0, abs(sin(vLohY * 0.045)));
            totalEmissiveRadiance += vec3(1.0, 0.07, 0.03) * uPow * (front * 1.8 + below * (lines * 1.1 + fr * 0.55));
          } }`)
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
        { float fd = vFogDepth * uFogScale;
        #ifdef FOG_EXP2
          float fogFactor = 1.0 - exp(- fogDensity * fogDensity * fd * fd);
        #else
          float fogFactor = smoothstep(fogNear, fogFar, fd);
        #endif
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor); }
        #endif`);
  }
  // Sample one clip (or a blend of two) at an exact time.
  pose(a, ta, b = null, tb = 0, w = 0) {
    for (const [bn, q0] of this.rest) bn.quaternion.copy(q0);
    for (const [n, act] of Object.entries(this.actions)) {
      const k = n === a ? 1 - w : n === b ? w : 0;
      act.setEffectiveWeight(k);
      if (k > 0) act.time = Math.min(n === a ? ta : tb, act.getClip().duration - 1e-4);
    }
    this.mixer.update(0);
    this.root.updateMatrixWorld(true);
  }
  // After pose(): turn the head (radians, + = his left) and flex the claw (radians; + closes).
  look(yaw = 0, claw = 0, phase = 0) {
    if (this.headBone && yaw) this.headBone.quaternion.multiply(this._q.setFromAxisAngle(Y_AXIS, yaw));
    if (claw) this.clawBones.forEach((c, i) => c.quaternion.multiply(this._q.setFromAxisAngle(X_AXIS, claw * Math.sin(phase + i * 0.7))));
    this.root.updateMatrixWorld(true);
  }
  duration(name) { return this.actions[name] ? this.actions[name].getClip().duration : 1; }
  eyeWorld(v) { return this.eyeBone ? this.eyeBone.getWorldPosition(v) : this.group.getWorldPosition(v); }
  set hot(k) { this.u.hot.value = k; }
  set rim(k) { this.u.rimK.value = k; }
  set fogScale(k) { this.u.fogScale.value = k; }
  dispose() {
    this.group.removeFromParent();
    this.mixer.stopAllAction();
  }
}

// Each call gets its own robot (SkeletonUtils clone), sharing geometry and textures.
export async function makeLoh(opts) {
  const gltf = await preloadLoh();
  if (!gltf) return null;
  const { clone } = await import('three/examples/jsm/utils/SkeletonUtils.js');
  const mats = new Map();
  const scene = clone(gltf.scene);
  scene.traverse((o) => {   // fresh materials per instance (each has its own uniforms), shared textures
    if (!o.isMesh) return;
    const fix = (m) => { if (!mats.has(m)) mats.set(m, m.clone()); return mats.get(m); };
    o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
  });
  return new Loh3D({ scene, animations: gltf.animations }, opts);
}
