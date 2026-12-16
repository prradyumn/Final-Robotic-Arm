// Navnagar at night: baked 3D districts plus cheap live layers (halos, wet-road streaks, rain, sky,
// fog, Lohdaitya) and 2D sprite characters standing in the 3D world.
//
// Cost model for low-end devices: the district is drawn with MeshBasicMaterial and a baked lightmap
// (no per-pixel lighting), every halo is one Points draw, every streak one instanced draw, rain one draw.
import * as THREE from 'three';
import gsap from 'gsap';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const GROUND = -90;

// ---------------------------------------------------------------------------- shared textures
function radialTex(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, a]) => gr.addColorStop(o, `rgba(255,255,255,${a})`));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const HALO = radialTex([[0, 1], [0.12, 0.85], [0.35, 0.25], [1, 0]]);
function streakTex() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 256;
  const g = c.getContext('2d');
  const gx = g.createLinearGradient(0, 0, 32, 0); gx.addColorStop(0, 'rgba(255,255,255,0)'); gx.addColorStop(0.5, 'rgba(255,255,255,1)'); gx.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gx; g.fillRect(0, 0, 32, 256);
  g.globalCompositeOperation = 'destination-in';
  const gy = g.createLinearGradient(0, 0, 0, 256); gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(0.25, 'rgba(0,0,0,.9)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gy; g.fillRect(0, 0, 32, 256);
  // broken up by rain ripples
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.6})`; g.fillRect(0, Math.random() * 256, 32, 1 + Math.random() * 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Points that keep a true world size at any field of view (halos look the same in wide and tele shots).
function haloPoints(items, size, opacity = 0.9) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(items.flatMap((i) => i.p), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(items.flatMap((i) => i.col.toArray()), 3));
  g.setAttribute('size', new THREE.Float32BufferAttribute(items.map((i) => i.size || size), 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: HALO }, vh: { value: 720 }, opacity: { value: opacity }, t: { value: 0 }, kick: { value: 0 } },
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float vh; uniform float t; uniform float kick;
      void main(){ vC = color; vec3 p = position; p.y += kick * 6.0 * sin(t * 38.0 + position.x * 0.9 + position.z * 0.4);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float flick = 0.94 + 0.06 * sin(t * 7.0 + position.x * 0.13 + position.z * 0.07);
        gl_PointSize = size * flick * projectionMatrix[1][1] * vh * 0.5 / -mv.z; }`,
    fragmentShader: `uniform sampler2D map; uniform float opacity; varying vec3 vC;
      void main(){ vec4 c = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * c.rgb, c.a * opacity);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}

// ---------------------------------------------------------------------------- the world
export class World {
  constructor(stage, assets) {
    this.stage = stage; this.A = assets;
    this.group = new THREE.Group();
    this.group.visible = false;
    stage.scene.add(this.group);
    this.districts = {};
    this.low = !stage.high;
    this.t = 0;
    // Grade on the baked light: a curve deepens the shadows between pools of light (night contrast),
    // gain lifts the lit parts back up. Shared by every baked material, so it can be tuned live.
    this.uGain = { value: 1.45 }; this.uCurve = { value: 1.5 }; this.uLift = { value: new THREE.Color(0.006, 0.008, 0.022) };
    this.buildSky();
    this.buildRain();
    gsap.ticker.add((time, dt) => this.tick(time, dt));
  }

  // Load a baked district: name.glb + name_near_lm.webp (+ far) + name_lights.json
  async load(name, glbUrl, lights) {
    if (this.districts[name]) return this.districts[name];
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(glbUrl);
    const root = new THREE.Group(); root.name = name;
    const tl = new THREE.TextureLoader();
    const lm = async (part) => {
      const url = this.A[`${name}_${part}_lm`]; if (!url) return null;
      const t = await tl.loadAsync(url); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.low ? 1 : 4; return t;
    };
    const maps = { near: await lm('near'), far: await lm('far') };
    const glowMat = (m, k) => {
      const c = (m.emissive ? m.emissive.clone() : new THREE.Color(1, 1, 1));
      return new THREE.MeshBasicMaterial({ color: c.multiplyScalar(k), toneMapped: false, fog: true });
    };
    const meshes = [];
    gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      // The district's parts are named bake_*, glow_*, dyn_*; packers may nest or rename the meshes under them.
      let top = o;
      while (top && !/^(bake_|glow_|dyn_)/.test(top.name || '') && top.parent && top.parent !== gltf.scene) top = top.parent;
      if (!/^(bake_|glow_|dyn_)/.test(top.name || '')) top = o;
      const nm = top.name || '';
      if (!/^(bake_|glow_|dyn_)/.test(nm)) console.warn('WORLD unnamed part', o.name);
      if (/^bake_vc/.test(nm)) {
        o.material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: true });
        this.grade(o.material);
      } else if (/^bake_near/.test(nm) || /^bake_far/.test(nm)) {
        o.material = new THREE.MeshBasicMaterial({ map: /far/.test(nm) ? maps.far : maps.near, toneMapped: false, fog: true });
        this.grade(o.material);
      } else if (/^glow_/.test(nm)) {
        const isNeon = /neon/.test(nm), isEye = /loh_eye/.test(nm);
        o.material = glowMat(o.material, this.low ? 1.0 : (isNeon ? 2.4 : 2.0));
        if (isEye) this.lohEye = top;
      } else if (/^dyn_loh/.test(nm)) {
        o.material = new THREE.MeshBasicMaterial({ color: 0x15121a, fog: true });
        this.loh = top;
      }
    }
    root.add(gltf.scene);
    // halos and wet-road streaks from the glow positions
    const col = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);
    const small = [], big = [], streaks = [];
    for (const L of lights) {
      const p = L.p;
      if (/^bulb/.test(L.m)) small.push({ p, col: col(L.c, 0.9), size: 26 });
      else if (L.m === 'sodium') { big.push({ p, col: col(L.c, 1.0), size: 260 }); streaks.push({ p, c: L.c, w: 150, len: 520, k: 0.55 }); }
      else if (/^neon/.test(L.m)) big.push({ p, col: col(L.c, 0.45), size: Math.min(260, L.r * 2.4) });
      else if (L.m === 'flame') big.push({ p, col: col(L.c, 0.8), size: 40 });
      else if (L.m === 'loh_eye') { this.eyeIdx = big.length; this.eyeBase = p.slice(); big.push({ p, col: col(L.c, 1.0), size: 420 }); }
      if (/^bulb/.test(L.m) && p[1] < 0) streaks.push({ p, c: L.c, w: 70, len: 260, k: 0.5 });     // stall bulbs
    }
    // string-light rows: one soft streak per row, under its middle
    const rows = {};
    lights.filter((L) => /^bulb/.test(L.m) && L.p[1] > 100).forEach((L) => { const k = Math.round(L.p[2] / 150); (rows[k] = rows[k] || []).push(L); });
    Object.values(rows).forEach((r) => { if (r.length > 6) { const m = r[Math.floor(r.length / 2)]; streaks.push({ p: [m.p[0], m.p[1], m.p[2]], c: '#ffcf8a', w: 260, len: 700, k: 0.22 }); } });
    root.add(this.haloSmall = haloPoints(small, 26, 0.95));
    root.add(this.haloBig = haloPoints(big, 200, 0.85));
    root.add(this.streakMesh = this.streaks(streaks));
    if (name === 'mandi') this.cartWheels(root);
    // Lohdaitya: the painted robot, standing far down the city as a giant billboard. The baked block
    // stand-in stays hidden; the eye halo follows the painting's eye.
    if (this.A.lohdaitya_cut) {
      const H = 2700, W = H * 0.8;
      this.lohS = this.sprite(this.A.lohdaitya_cut, { cols: 1, rows: 1, frames: 1, height: H, aspect: 0.8, pos: [300, GROUND, -5200], tint: 0xa898a8, rim: 0xff7a5a, fogScale: 0.42 });
      root.add(this.lohS);
      if (this.loh) this.loh.visible = false;
      if (this.lohEye) this.lohEye.visible = false;
      if (this.eyeIdx != null) this.eyeBase = [300 + 0.161 * W, GROUND + 0.77 * H, -5200 + 40];
      this.lohS0 = this.lohS.position.clone();
    }
    root.visible = false;
    this.group.add(root);
    this.districts[name] = root;
    return root;
  }

  grade(m) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGain = this.uGain; sh.uniforms.uCurve = this.uCurve; sh.uniforms.uLift = this.uLift;
      sh.fragmentShader = 'uniform float uGain; uniform float uCurve; uniform vec3 uLift;\n' + sh.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n  diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(uCurve)) * uGain + uLift;');
    };
  }

  streaks(list) {
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, 0.5);
    const mat = new THREE.MeshBasicMaterial({ map: streakTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: true, vertexColors: false });
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
    list.forEach((L, i) => {
      v.set(L.p[0], GROUND + 0.6, L.p[2] - L.len * 0.15);
      s.set(L.w, 1, L.len);
      m.compose(v, q, s);
      im.setMatrixAt(i, m);
      im.setColorAt(i, new THREE.Color(L.c).multiplyScalar(L.k));
    });
    im.frustumCulled = false;
    return im;
  }

  // Meera's cart wheels are near the lens in every shot, so they are drawn live (lit by the arm's
  // lights) over the baked ones: a wooden rim with an iron tyre, eight spokes and a hub.
  cartWheels(root) {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 0.8 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x55585f, roughness: 0.45, metalness: 0.7 });
    const g = new THREE.Group();
    for (const z of [-52, 22]) {
      const w = new THREE.Group();
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(32.5, 2.6, 8, 32), iron);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(29, 2.4, 6, 32), wood);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 9, 12), iron); hub.rotation.x = Math.PI / 2;
      w.add(tyre, rim, hub);
      for (let k = 0; k < 8; k++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(27, 2.6, 2.2), wood);
        const a = (k / 8) * Math.PI * 2; sp.position.set(Math.cos(a) * 15, Math.sin(a) * 15, 0); sp.rotation.z = a;
        w.add(sp);
      }
      w.position.set(-40, GROUND + 34, z + (z > 0 ? 4.2 : -4.2));
      g.add(w);
    }
    root.add(g);
  }

  // ---------------------------------------------------------------- sky, skyline, moon, stars
  buildSky() {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(30000, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x05081a) }, mid: { value: new THREE.Color(0x141a44) }, hor: { value: new THREE.Color(0x3a2a52) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 hor; varying vec3 vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.99,78.23))) * 43758.55); }
        void main(){ float y = vP.y; vec3 c = mix(hor, mid, smoothstep(-0.02, 0.18, y)); c = mix(c, top, smoothstep(0.18, 0.7, y));
          vec2 g = floor(vec2(atan(vP.z, vP.x) * 260., y * 520.)); float st = step(0.9965, h(g)) * smoothstep(0.08, 0.5, y);
          gl_FragColor = vec4(c + st * vec3(0.8, 0.85, 1.0), 1.);
          #include <colorspace_fragment>
        }`,
    }));
    sky.renderOrder = -10;
    this.group.add(sky);
    // moon with a soft halo
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex([[0, 1], [0.32, 1], [0.36, 0.35], [1, 0]]), color: 0xdfe6ff, transparent: true, depthWrite: false, fog: false }));
    moon.position.set(-5200, 5200, -14000); moon.scale.setScalar(2600);
    this.group.add(moon);
    // skyline ring: building silhouettes with lit windows, far away
    const c = document.createElement('canvas'); c.width = 2048; c.height = 256;
    const g = c.getContext('2d'); g.clearRect(0, 0, 2048, 256);
    let x = 0;
    while (x < 2048) {
      const w = 30 + Math.random() * 90, h = 50 + Math.random() * 170;
      g.fillStyle = '#0d0f22'; g.fillRect(x, 256 - h, w, h);
      for (let wy = 256 - h + 8; wy < 248; wy += 12) for (let wx = x + 5; wx < x + w - 6; wx += 10) if (Math.random() < 0.22) {
        g.fillStyle = Math.random() < 0.8 ? 'rgba(255,190,110,.85)' : 'rgba(140,200,255,.8)'; g.fillRect(wx, wy, 4, 5);
      }
      if (Math.random() < 0.15) { g.fillStyle = '#0d0f22'; g.fillRect(x + w / 2 - 2, 256 - h - 30, 4, 30); g.fillStyle = '#ff4a3a'; g.fillRect(x + w / 2 - 3, 256 - h - 32, 6, 4); }
      x += w + Math.random() * 6;
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = 3;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(16000, 16000, 2600, 64, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }));
    ring.position.y = 900;
    this.group.add(ring);
  }

  // ---------------------------------------------------------------- rain: one draw call, animated in the shader
  buildRain() {
    const N = this.low ? 1400 : 4200, W = 1600, H = 1100, D = 2400;
    const pos = new Float32Array(N * 6), seed = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const x = (Math.random() - 0.5) * W, y = Math.random() * H, z = (Math.random() - 0.5) * D;
      const l = 9 + Math.random() * 14;
      pos.set([x, y, z, x - l * 0.18, y - l, z], i * 6);
      seed[i * 2] = seed[i * 2 + 1] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, H: { value: H }, cam: { value: new THREE.Vector3() }, col: { value: new THREE.Color(0x9fb4e6) } },
      vertexShader: `attribute float seed; uniform float t; uniform float H; uniform vec3 cam; varying float vA;
        void main(){ vec3 p = position; float fall = mod(t * (900. + seed * 500.) + seed * H, H);
          p.y = mod(p.y - fall, H) - 120.; p.x -= fall * 0.18; p.xz += cam.xz;
          vec4 mv = modelViewMatrix * vec4(p, 1.); vA = clamp(1. - (-mv.z) / 1800., 0., 1.) * smoothstep(20., 120., -mv.z) * 0.32; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'uniform vec3 col; varying float vA; void main(){ gl_FragColor = vec4(col, vA);\n#include <colorspace_fragment>\n}',
      transparent: true, depthWrite: false, fog: false,
    });
    this.rain = new THREE.LineSegments(g, m);
    this.rain.frustumCulled = false;
    this.group.add(this.rain);
  }

  // ---------------------------------------------------------------- show / hide / Lohdaitya
  show(name, { fog = 0x1b1838, density = 0.00022, rain = true } = {}) {
    Object.entries(this.districts).forEach(([k, d]) => (d.visible = k === name));
    this.group.visible = true;
    this.rain.visible = rain;
    this.stage.scene.fog = new THREE.FogExp2(fog, density);
    this.active = name;
    this.stage.invalidate();
  }
  // Push the background back while the player works: thicker haze, same colour.
  haze(density, dur = 1.2) {
    const f = this.stage.scene.fog; if (!f || !f.isFogExp2) return;
    gsap.to(f, { density, duration: dur, ease: 'power2.inOut', onUpdate: () => this.stage.invalidate() });
  }
  hide() { this.group.visible = false; this.stage.scene.fog = null; this.active = null; this.stage.invalidate(); }
  // km 30 → far on the horizon; km 0 → looming over the junction.
  setThreat(km) {
    if (!this.loh && !this.lohS) return;
    const k = Math.max(0, Math.min(1, 1 - km / 30));
    const dz = 1600 * k, dy = -120 * (1 - k);  // walks toward the lane, rising out of the haze
    if (this.loh) { this.lohB = this.lohB || this.loh.position.clone(); this.loh.position.set(this.lohB.x, this.lohB.y + dy, this.lohB.z + dz); }
    if (this.lohS) this.lohS.position.set(this.lohS0.x, this.lohS0.y + dy, this.lohS0.z + dz);
    if (this.lohEye) { this.eyeB = this.eyeB || this.lohEye.position.clone(); this.lohEye.position.set(this.eyeB.x, this.eyeB.y + dy, this.eyeB.z + dz); }
    if (this.eyeIdx != null && this.haloBig) {
      const a = this.haloBig.geometry.attributes.position, b = this.eyeBase;
      a.setXYZ(this.eyeIdx, b[0], b[1] + dy, b[2] + dz); a.needsUpdate = true;
    }
    this.stage.invalidate();
  }

  // Show or hide the standing Lohdaitya (S1 hides him until he drops out of the sky).
  lohShow(on) { if (this.lohS) this.lohS.visible = on; this.eye(null, on ? 420 : 0); }
  // Move and size the red eye halo: p is a world Vector3 (or null to keep it), size in cm.
  eye(p, size) {
    if (this.eyeIdx == null || !this.haloBig) return;
    const a = this.haloBig.geometry.attributes;
    if (p) { a.position.setXYZ(this.eyeIdx, p.x, p.y, p.z); a.position.needsUpdate = true; }
    if (size != null && a.size.getX(this.eyeIdx) !== size) { a.size.setX(this.eyeIdx, size); a.size.needsUpdate = true; }
    this.stage.invalidate();
  }

  tick(time) {
    if (!this.group.visible) return;
    this.t = time;
    if (this.rain.visible) { this.rain.material.uniforms.t.value = time; this.rain.material.uniforms.cam.value.copy(this.stage.camera.position); }
    const vh = this.stage.renderer.domElement.height;
    for (const p of [this.haloSmall, this.haloBig]) if (p) { p.material.uniforms.vh.value = vh; p.material.uniforms.t.value = time; }
    if (this.rain.visible) this.stage.invalidate();
  }

  // ---------------------------------------------------------------- sprite characters
  // A Ludo sheet (cols x rows, transparent) on an upright card that turns to face the camera.
  // tint: the colour of the light around them, so they sit in the scene instead of on it.
  sheet(url, cols, rows) {
    this.sheets = this.sheets || new Map();
    if (!this.sheets.has(url)) {
      const t = new THREE.TextureLoader().load(url, () => this.stage.invalidate());
      t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(1 / cols, 1 / rows);
      this.sheets.set(url, t);
    }
    return this.sheets.get(url);
  }
  sprite(sheetUrl, { cols = 4, rows = 4, frames = 16, fps = 10, height = 120, aspect = 0.6, pos = [0, GROUND, 0], tint = 0xffffff, rim = 0x6dffd9, fogScale = 1 } = {}) {
    const tex = this.sheet(sheetUrl, cols, rows);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, off: { value: new THREE.Vector2(0, 1 - 1 / rows) }, rep: { value: tex.repeat }, tint: { value: new THREE.Color(tint) }, rim: { value: new THREE.Color(rim) },
        fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } },
      vertexShader: `varying vec2 vUv; varying float vFog; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vFog = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec2 off; uniform vec2 rep; uniform vec3 tint; uniform vec3 rim; uniform vec3 fogColor; uniform float fogDensity; varying vec2 vUv; varying float vFog;
        void main(){ vec2 uv = off + vUv * rep; vec4 c = texture2D(map, uv); if (c.a < 0.45) discard;
          // light from the scene, plus a thin cool rim where the alpha falls off (backlit by the street)
          float e = 1. - smoothstep(0.45, 0.95, c.a);
          vec3 col = c.rgb * tint + rim * e * 0.55;
          // grounded: a little occlusion toward the feet, a touch of street light from above
          col *= mix(0.68, 1.04, smoothstep(0.0, 0.32, vUv.y));
          float f = 1. - exp(-fogDensity * fogDensity * vFog * vFog);
          gl_FragColor = vec4(mix(col, fogColor, f), 1.);
          #include <colorspace_fragment>
        }`,
    });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(height * aspect, height), mat);
    card.geometry.translate(0, height / 2, 0);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(height * aspect * 1.1, height * 0.28), new THREE.MeshBasicMaterial({ map: HALO, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.4;
    // A tight, darker contact shadow right under the feet, so figures stand on the street, not over it.
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(height * aspect * 0.62, height * 0.09), new THREE.MeshBasicMaterial({ map: HALO, color: 0x000000, transparent: true, opacity: 0.7, depthWrite: false }));
    contact.rotation.x = -Math.PI / 2; contact.position.y = 0.5;
    const g = new THREE.Group(); g.add(shadow, card, contact); g.position.set(...pos);   // keep [shadow, card] first (entry.js)
    g.userData.contact = contact;
    // Roll (card.rotation.z) and squash (card.scale) also work on these cards: the Euler order applies
    // the roll in the card's own plane before the Y billboard turn, and the card's origin is at the feet.
    let f = Math.floor(Math.random() * frames), last = 0;
    card.onBeforeRender = (r, scene, cam) => {
      // turn to face the camera around the vertical axis only (stays upright)
      const wp = g.getWorldPosition(new THREE.Vector3());
      card.rotation.y = Math.atan2(cam.position.x - wp.x, cam.position.z - wp.z);
      const fg = scene.fog; if (fg && fg.isFogExp2) { mat.uniforms.fogColor.value.copy(fg.color); mat.uniforms.fogDensity.value = fg.density * (g.userData.fogScale ?? fogScale); } else mat.uniforms.fogDensity.value = 0;
      const now = performance.now();
      if (fps > 0 && now - last > 1000 / fps) {
        last = now; f = (f + 1) % frames;
        mat.uniforms.off.value.set((f % cols) / cols, 1 - (Math.floor(f / cols) + 1) / rows);
      }
    };
    // fps <= 0: frames are chosen by the caller (deterministic, steps with the GSAP clock).
    g.userData.frame = (n) => { f = n % frames; mat.uniforms.off.value.set((f % cols) / cols, 1 - (Math.floor(f / cols) + 1) / rows); };
    if (fps <= 0) g.userData.frame(0);
    g.userData.setSheet = (url) => { if (!url) return; const t = this.sheet(url, cols, rows); mat.uniforms.map.value = t; mat.uniforms.rep.value = t.repeat; };
    this.stage.hold();             // sprites animate: keep the loop drawing while any exist
    g.userData.dispose = () => { this.stage.release(); g.parent && g.parent.remove(g); };
    return g;
  }
}
