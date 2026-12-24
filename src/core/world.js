// Navnagar at night: baked 3D districts plus cheap live layers (halos, wet-road streaks, rain, sky,
// fog, Lohdaitya) and 2D sprite characters standing in the 3D world.
//
// Cost model for low-end devices: the district is drawn with MeshBasicMaterial and a baked lightmap
// (no per-pixel lighting), every halo is one Points draw, every streak one instanced draw, rain one draw.
import * as THREE from 'three';
import gsap from 'gsap';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { makeLoh } from './loh3d.js';
const _wp = new THREE.Vector3();   // scratch for sprite billboarding (no allocation per frame)

const GROUND = -90;
const LOH_SKY = 230;   // the skyline robot: a touch bigger than the landing one, so he reads over the rooftops
const EYE_V = new THREE.Vector3();
// night, pre-dawn, dawn
const C3 = (a, b, c) => [new THREE.Color(a), new THREE.Color(b), new THREE.Color(c)];
const DAY = { top: C3(0x05081a, 0x1c2250, 0x5c7ab4), mid: C3(0x141a44, 0x4a3a74, 0xe8a888), hor: C3(0x3a2a52, 0x9a4a5a, 0xffb070), fog: C3(0x1b1838, 0x44304c, 0xb48a80) };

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

// Several geometries (same attributes) → one, so a whole layer is one draw.
function mergeGeos(list) {
  const out = new THREE.BufferGeometry(), names = Object.keys(list[0].attributes);
  for (const n of names) {
    const size = list[0].attributes[n].itemSize, arr = [];
    for (const g of list) arr.push(...g.attributes[n].array);
    out.setAttribute(n, new THREE.Float32BufferAttribute(arr, size));
  }
  const idx = []; let base = 0;
  for (const g of list) { const ix = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()]; for (const i of ix) idx.push(i + base); base += g.attributes.position.count; }
  out.setIndex(idx);
  return out;
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// An irregular puddle outline (alpha), tiled so each puddle can read a different part of it.
function puddleMask() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = mulberry(3);
  for (let i = 0; i < 7; i++) {
    const x = 34 + r() * 60, y = 34 + r() * 60, rad = 18 + r() * 26, gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.75, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c); return t;
}

// Points that keep a true world size at any field of view (halos look the same in wide and tele shots).
function haloPoints(items, size, opacity = 0.9) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(items.flatMap((i) => i.p), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(items.flatMap((i) => i.col.toArray()), 3));
  g.setAttribute('size', new THREE.Float32BufferAttribute(items.map((i) => i.size || size), 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: HALO }, vh: { value: 720 }, opacity: { value: opacity }, t: { value: 0 }, kick: { value: 0 }, off: { value: 0 } },
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float vh; uniform float t; uniform float kick; uniform float off;
      void main(){ vC = color;
        // dawn: the lights go out one by one (a fixed random order); his eye (the biggest halo) never does
        float on = size > 300. ? 1. : smoothstep(off - 0.03, off + 0.03, fract(sin(dot(floor(position.xz / 25.), vec2(12.9898, 78.233))) * 43758.5453));
        vC *= on; vec3 p = position; p.y += kick * 6.0 * sin(t * 38.0 + position.x * 0.9 + position.z * 0.4);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float flick = 0.94 + 0.06 * sin(t * 7.0 + position.x * 0.13 + position.z * 0.07);
        gl_PointSize = size * flick * on * projectionMatrix[1][1] * vh * 0.5 / -mv.z; }`,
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
    this.uGain = { value: 1.45 }; this.uCurve = { value: 1.5 }; this.uLift = { value: new THREE.Color(0.006, 0.008, 0.022) }; this.uDay = { value: 1 }; this.uOff = { value: 0 }; this.uBlur = { value: 0 }; this.uFocus = { value: 400 };
    this.buildSky();
    this.buildRain();
    gsap.ticker.add((time, dt) => this.tick(time, dt));
  }

  // Load a baked district: name.glb + name_near_lm.webp (+ far) + name_lights.json
  // One load per district, however many callers ask (a preload on the cover, then enterWorld). lights may be a
  // promise: the model, both lightmaps and the lights file all download at once.
  load(name, glbUrl, lights) {
    if (this.districts[name]) return Promise.resolve(this.districts[name]);
    this._loads = this._loads || {};
    return this._loads[name] || (this._loads[name] = this._load(name, glbUrl, lights).catch((e) => { delete this._loads[name]; throw e; }));
  }
  async _load(name, glbUrl, lightsP) {
    const tl = new THREE.TextureLoader();
    const lm = async (part) => {
      const url = this.A[`${name}_${part}_lm`]; if (!url) return null;
      const t = await tl.loadAsync(url); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
      // 4x anisotropic on every tier: at 1 the road and walls, seen at a slant, read tiny mips where the atlas
      // islands (3 px apart) smear into each other. Hardware aniso is cheap on every GPU of the last decade.
      t.anisotropy = 4; return t;
    };
    const [gltf, near, far, lights] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(glbUrl), lm('near'), lm('far'), lightsP]);
    const root = new THREE.Group(); root.name = name;
    const maps = { near, far };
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
        if (!isNeon && !isEye) this.dayOff(o.material);   // bulbs and lamps switch off at dawn with their halos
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
    // light falling through the rain under the streetlamp and every shop sign (high tier), puddles down the lane
    if (!this.low) root.add(this.shafts(lights));
    root.add(this.puddles(lights));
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
      this.initLoh3D(root);   // the rigged robot replaces the painting once it loads (the painting stays if it can't)
    }
    root.visible = false;
    this.group.add(root);
    this.districts[name] = root;
    return root;
  }

  // Same order as the halos: a bulb's cell (25 cm) decides when it goes out; switched-off glass stays faintly visible.
  dayOff(m) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uOff = this.uOff;
      sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform float uOff; varying vec3 vWP;\n' + sh.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n  { float on = smoothstep(uOff - 0.03, uOff + 0.03, fract(sin(dot(floor(vWP.xz / 25.), vec2(12.9898, 78.233))) * 43758.5453)); diffuseColor.rgb *= mix(0.1, 1.0, on); }');
    };
  }
  grade(m) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGain = this.uGain; sh.uniforms.uCurve = this.uCurve; sh.uniforms.uLift = this.uLift; sh.uniforms.uDay = this.uDay;
      sh.uniforms.uBlur = this.uBlur; sh.uniforms.uFocus = this.uFocus;
      // Background blur for close-ups, nearly free: past the focus distance the baked atlas is read from
      // smaller mip levels (the characters are separate cards and stay sharp).
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
          float fb = 0.;
          #ifdef USE_FOG
            fb = uBlur * smoothstep(uFocus * 1.3, uFocus * 3.2 + 300., vFogDepth);
          #endif
          diffuseColor *= texture2D(map, vMapUv, fb);
        #endif`);
      sh.fragmentShader = 'uniform float uGain; uniform float uCurve; uniform vec3 uLift; uniform float uDay; uniform float uBlur; uniform float uFocus;\n' + sh.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n  diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(uCurve)) * uGain * uDay + uLift;');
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

  // Soft cones of light under the lamp and the signs, rain glinting inside them: one draw (merged), additive.
  shafts(lights) {
    const geos = [];
    for (const L of lights) {
      const sod = L.m === 'sodium', neon = /^neon/.test(L.m) && L.p[1] < 400;
      if (!sod && !neon) continue;
      const top = L.p[1] - 6, hgt = top - GROUND;
      const into = neon ? Math.sign(-L.p[0]) * 70 : 0;   // signs hang on the walls: their light falls into the lane
      const g = new THREE.CylinderGeometry(sod ? 14 : 24, sod ? 260 : Math.min(150, 60 + L.r * 0.6), hgt, 18, 6, true);
      g.translate(L.p[0] + into, top - hgt / 2, L.p[2]);
      const c = new THREE.Color(L.c), k = sod ? 0.1 : 0.04, n = g.attributes.position.count;
      g.setAttribute('col', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r * k, c.g * k, c.b * k]).flat(), 3));
      geos.push(g);
    }
    const merged = mergeGeos(geos);
    const mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, off: this.uOff },
      vertexShader: `attribute vec3 col; varying vec3 vC; varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vW;
        void main(){ vC = col; vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -mv.xyz; vW = position; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float t; uniform float off; varying vec3 vC; varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vW;
        void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);           // dense through the middle, soft at the edges
          float g = smoothstep(0., 0.3, vUv.y) * (0.35 + 0.65 * vUv.y);                    // gone at the street, strong at the lamp
          float r = smoothstep(0.82, 1., fract(vUv.x * 37. + sin(vW.x * .01) * 3.)) * smoothstep(0.55, 1., fract(vUv.y * 5. + t * 2.6 + vUv.x * 13.));
          gl_FragColor = vec4(vC * (f * g * (0.75 + 1.6 * r)) * (1. - off), 1.); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    const m = new THREE.Mesh(merged, mat); m.frustumCulled = false; this.shaftMat = mat;
    return m;
  }

  // Rain puddles down the lane: dark water with the nearest sign's colour smeared in it and rings where drops land.
  puddles(lights) {
    const signs = lights.filter((L) => /^neon|sodium/.test(L.m) && L.p[1] < 700);
    const geos = [], rnd = mulberry(7);
    for (let i = 0; i < 16; i++) {
      const x = -260 + rnd() * 560, z = 380 - rnd() * 2900;
      if (x > -150 && x < 80 && z > -110 && z < 90) continue;   // not under Meera's cart
      const w = 70 + rnd() * 110, d = 40 + rnd() * 70;
      const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(rnd() * Math.PI);
      g.translate(x, GROUND + 0.35, z);
      const near = signs.reduce((a, L) => (Math.hypot(L.p[0] - x, L.p[2] - z) < Math.hypot(a.p[0] - x, a.p[2] - z) ? L : a), signs[0]);
      const c = new THREE.Color(near ? near.c : '#ffc98a'), sd = rnd(), n = g.attributes.position.count;
      g.setAttribute('col', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
      g.setAttribute('sd', new THREE.Float32BufferAttribute(Array(n).fill(sd), 1));
      geos.push(g);
    }
    const mask = puddleMask();
    const mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, mask: { value: mask }, rain: this.rain.material.uniforms.amt, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } },
      vertexShader: `attribute vec3 col; attribute float sd; varying vec3 vC; varying float vS; varying vec2 vUv; varying float vFog;
        void main(){ vC = col; vS = sd; vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vFog = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float t; uniform sampler2D mask; uniform float rain; uniform vec3 fogColor; uniform float fogDensity; varying vec3 vC; varying float vS; varying vec2 vUv; varying float vFog;
        vec2 h2(float n){ return fract(sin(vec2(n, n + 1.7)) * vec2(43758.5, 22578.1)); }
        void main(){ float m = texture2D(mask, vUv).a; if (m < 0.03) discard;
          float rings = 0.;
          for (int i = 0; i < 4; i++) { float k = t * 1.1 + vS * 9. + float(i) * 0.27, ph = fract(k);
            vec2 c = 0.2 + 0.6 * h2(floor(k) + vS * 31. + float(i) * 7.);
            rings += smoothstep(0.018, 0., abs(length((vUv - c) * vec2(1., 1.6)) - ph * 0.22)) * (1. - ph); }
          rings *= rain;
          float refl = (1. - smoothstep(0., 0.42, abs(vUv.x - 0.5 + 0.18 * sin(vS * 6.3)))) * (0.35 + 0.65 * vUv.y);
          vec3 col = vec3(0.012, 0.014, 0.03) + vC * refl * 0.45 * (1. - 0.6 * rings) + vec3(0.55, 0.65, 0.9) * rings * 0.22;
          float f = 1. - exp(-fogDensity * fogDensity * vFog * vFog);
          gl_FragColor = vec4(mix(col, fogColor, f), m * 0.82);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false,
    });
    const pm = new THREE.Mesh(mergeGeos(geos), mat); pm.frustumCulled = false; pm.renderOrder = -1; this.puddleMat = mat;
    pm.onBeforeRender = (r, scene) => { const fg = scene.fog; if (fg && fg.isFogExp2) { mat.uniforms.fogColor.value.copy(fg.color); mat.uniforms.fogDensity.value = fg.density; } };
    return pm;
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
      uniforms: { top: { value: new THREE.Color(0x05081a) }, mid: { value: new THREE.Color(0x141a44) }, hor: { value: new THREE.Color(0x3a2a52) }, stars: { value: 1 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform float stars; varying vec3 vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.99,78.23))) * 43758.55); }
        void main(){ float y = vP.y; vec3 c = mix(hor, mid, smoothstep(-0.02, 0.18, y)); c = mix(c, top, smoothstep(0.18, 0.7, y));
          vec2 g = floor(vec2(atan(vP.z, vP.x) * 260., y * 520.)); float st = step(0.9965, h(g)) * smoothstep(0.08, 0.5, y);
          gl_FragColor = vec4(c + st * stars * vec3(0.8, 0.85, 1.0), 1.);
          #include <colorspace_fragment>
        }`,
    }));
    sky.renderOrder = -10;
    this.group.add(sky);
    this.sky = sky;
    // moon with a soft halo
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex([[0, 1], [0.32, 1], [0.36, 0.35], [1, 0]]), color: 0xdfe6ff, transparent: true, depthWrite: false, fog: false }));
    moon.position.set(-5200, 5200, -14000); moon.scale.setScalar(2600);
    this.group.add(moon);
    this.moon = moon;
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
    this.skyline = ring;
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
      uniforms: { t: { value: 0 }, H: { value: H }, cam: { value: new THREE.Vector3() }, col: { value: new THREE.Color(0x9fb4e6) }, amt: { value: 1 } },
      vertexShader: `attribute float seed; uniform float t; uniform float H; uniform vec3 cam; uniform float amt; varying float vA;
        void main(){ vec3 p = position; float fall = mod(t * (900. + seed * 500.) + seed * H, H);
          p.y = mod(p.y - fall, H) - 120.; p.x -= fall * 0.18; p.xz += cam.xz;
          vec4 mv = modelViewMatrix * vec4(p, 1.); vA = clamp(1. - (-mv.z) / 1800., 0., 1.) * smoothstep(20., 120., -mv.z) * 0.32 * step(seed, amt); gl_Position = projectionMatrix * mv; }`,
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
    this.applyDay();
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
    this.km = km;
    if (!this.loh && !this.lohS) return;
    const k = Math.max(0, Math.min(1, 1 - km / 30));
    const dz = 1600 * k, dy = -120 * (1 - k);  // walks toward the lane, rising out of the haze
    if (this.loh) { this.lohB = this.lohB || this.loh.position.clone(); this.loh.position.set(this.lohB.x, this.lohB.y + dy, this.lohB.z + dz); }
    if (this.lohS) this.lohS.position.set(this.lohS0.x, this.lohS0.y + dy, this.lohS0.z + dz);
    if (this.L3) this.L3.group.position.set(this.lohS0.x, this.lohS0.y + dy, this.lohS0.z + dz);
    if (this.lohEye) { this.eyeB = this.eyeB || this.lohEye.position.clone(); this.lohEye.position.set(this.eyeB.x, this.eyeB.y + dy, this.eyeB.z + dz); }
    if (this.L3) this.poseLoh(this.t || 0, true);
    else if (this.eyeIdx != null && this.haloBig) {
      const a = this.haloBig.geometry.attributes.position, b = this.eyeBase;
      a.setXYZ(this.eyeIdx, b[0], b[1] + dy, b[2] + dz); a.needsUpdate = true;
    }
    this.stage.invalidate();
  }

  // Show or hide the standing Lohdaitya (S1 hides him until he drops out of the sky).
  lohShow(on) {
    this.lohOn = on;
    if (this.L3) this.L3.group.visible = on; else if (this.lohS) this.lohS.visible = on;
    this.eye(null, on ? 420 : 0);
  }
  // ---- the 3D Lohdaitya on the skyline: idles (breathing, head scanning the city, claw flexing), takes
  // a stride on each stomp, eye halo pinned to his eye bone. Posed at 20 fps (8 on the low tier).
  async initLoh3D(root) {
    const L = await makeLoh({ env: this.stage.envNight, fogScale: 0.42 });
    if (!L || !this.lohS) return;
    L.root.scale.setScalar(LOH_SKY);
    L.group.rotation.y = -0.06;   // faces down the lane, toward the cart
    root.add(L.group);
    this.L3 = L;
    this.lohS.visible = false;
    L.group.visible = this.lohOn !== false;
    this.eyeIdx3 = this.eyeIdx;
    this.lastPose = -1; this.strideAt = -99;
    if (this.km != null) this.setThreat(this.km);
    this.poseLoh(this.t || 0, true);
  }
  // One stride (called by the game's stomp).
  stride() { this.strideAt = this.t; }
  poseLoh(time, force = false) {
    const L = this.L3; if (!L || !L.group.visible) return;
    // posed at 20 fps (8 on the 30 fps path): at 8 fps on every Windows laptop the giant on the skyline moved in
    // visible jerks, one source of "the screen is shaking" (Draft 20)
    if (!force && time - this.lastPose < (this.stage.smooth ? 0.05 : 0.125)) return;
    this.lastPose = time;
    const idle = time % L.duration('idle'), ws = time - this.strideAt, wd = L.duration('walk') * 0.5;
    if (ws >= 0 && ws < wd) {
      const w = Math.min(1, ws / 0.25, (wd - ws) / 0.35);
      L.pose('idle', idle, 'walk', ws, Math.max(0, w));
    } else L.pose('idle', idle);
    L.look(-0.25 + 0.35 * Math.sin(time * 0.31), 0.14, time * 1.3);
    if (this.eyeIdx != null && this.haloBig) { L.eyeWorld(EYE_V); EYE_V.z += 24; this.eye(EYE_V); }
    this.stage.invalidate();
  }
  // Move and size the red eye halo: p is a world Vector3 (or null to keep it), size in cm.
  eye(p, size) {
    if (this.eyeIdx == null || !this.haloBig) return;
    const a = this.haloBig.geometry.attributes;
    if (p) { a.position.setXYZ(this.eyeIdx, p.x, p.y, p.z); a.position.needsUpdate = true; }
    if (size != null && a.size.getX(this.eyeIdx) !== size) { a.size.setX(this.eyeIdx, size); a.size.needsUpdate = true; }
    this.stage.invalidate();
  }

  // ---- night → dawn (k 0..1 across the mission): sky, stars, moon, fog, rain, lights going out, the
  // baked street lifted by daylight. Kept when the world is hidden and applied again on show().
  timeOfDay(k, dur = 2.5) {
    const from = { k: this.dayK || 0 };
    gsap.killTweensOf(from);
    if (dur <= 0 || !this.group.visible) { this.dayK = k; this.applyDay(); return; }
    gsap.to(from, { k, duration: dur, ease: 'sine.inOut', onUpdate: () => { this.dayK = from.k; this.applyDay(); } });
  }
  applyDay() {
    const k = this.dayK || 0, S = DAY;
    const lerp3 = (out, a, b, c, t) => (t < 0.5 ? out.copy(a).lerp(b, t * 2) : out.copy(b).lerp(c, (t - 0.5) * 2));
    if (this.sky) {
      const u = this.sky.material.uniforms;
      lerp3(u.top.value, S.top[0], S.top[1], S.top[2], k); lerp3(u.mid.value, S.mid[0], S.mid[1], S.mid[2], k); lerp3(u.hor.value, S.hor[0], S.hor[1], S.hor[2], k);
      u.stars.value = Math.max(0, 1 - k * 1.6);
    }
    if (this.moon) this.moon.material.opacity = Math.max(0.08, 1 - k);
    if (this.skyline) this.skyline.material.color.setScalar(1 - 0.45 * k);
    const f = this.stage.scene.fog; if (f && this.active) lerp3(f.color, S.fog[0], S.fog[1], S.fog[2], k);
    // rain thins from 0.5 and has stopped by 0.75
    const amt = this.dry ? 0 : Math.max(0, Math.min(1, (0.75 - k) / 0.25));   // dry: the rain stopped at Mk4
    this.rain.material.uniforms.amt.value = amt;
    this.rainStopped = amt <= 0;
    if (this.rainStopped) this.rain.visible = false;
    // lights go out one by one from 0.55 (dawn is bright enough)
    const off = Math.max(0, Math.min(0.92, (k - 0.55) / 0.4));
    for (const p of [this.haloSmall, this.haloBig]) if (p) p.material.uniforms.off.value = off;
    this.uOff.value = off;
    if (this.streakMesh) this.streakMesh.material.opacity = 1 - off;
    // daylight: less night contrast, a cool-warm lift on the baked street
    this.uCurve.value = 1.5 - 0.35 * k; this.uDay.value = 1 + 0.25 * k;
    this.uLift.value.setRGB(0.006 + 0.05 * k, 0.008 + 0.04 * k, 0.022 + 0.035 * k);
    this.stage.invalidate();
  }

  // Background blur (0 = none, ~3.5 = strong): auto-focused on whatever the camera looks at.
  // Off (Prady, 22 Dec: "blurriness glitching"): reading the baked atlas from small mips smeared neighbouring
  // atlas islands into blocks that swam as the camera moved. The calls stay, so a better blur can come back here.
  blur() { gsap.killTweensOf(this.uBlur); this.uBlur.value = 0; }

  tick(time) {
    // While the street shows, its sky (alpha 1) makes the WebGL canvas fully opaque, so the plate, vignette, screen
    // rain and film grain under it can't be seen; #app.inworld takes them out of compositing (style.css).
    const covered = this.group.visible && this.sky.visible;
    if (covered !== this.covered) { this.covered = covered; document.getElementById('app').classList.toggle('inworld', covered); }
    if (!this.group.visible) return;
    this.t = time;
    if (this.shaftMat) this.shaftMat.uniforms.t.value = time;
    if (this.puddleMat) this.puddleMat.uniforms.t.value = time;
    if (this.uBlur.value > 0) this.uFocus.value = this.stage.camera.position.distanceTo(this.stage.target);
    this.poseLoh(time);
    if (this.rain.visible) { this.rain.material.uniforms.t.value = time; this.rain.material.uniforms.cam.value.copy(this.stage.camera.position); }
    const vh = this.stage.renderer.domElement.height;
    for (const p of [this.haloSmall, this.haloBig]) if (p) { p.material.uniforms.vh.value = vh; p.material.uniforms.t.value = time; }
    // The street is alive (halos twinkle, puddle rings, shafts, Lohdaitya's pose): redraw at a steady rate while it
    // shows: every frame while it rains on the high tier, else 30 fps (20 on low). Off-screen it costs nothing.
    // (4 ms of slack, as in Stage.tick: without it 20 fps on 60 Hz came out as an uneven 50/67 ms mix.)
    const every = this.rain.visible && !this.low ? 0 : this.stage.smooth ? 1 / 30 : 1 / 20;
    if (time - (this._inv || 0) >= every - 0.004) { this._inv = time; this.stage.invalidate(); }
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
  // puppet (single-frame sprites): { mouth: [u, v, halfW, drop], eyes: [[u, v, rx, ry], ...], lid, neck: [u, v], px: [w, h] }
  // in the picture's own uv (v up). The shader drops the jaw (uOpen), closes the eyes by pulling the lid
  // skin down over them (uBlink) and turns the head at the neck (uTilt): a still painting that talks and breathes.
  sprite(sheetUrl, { cols = 4, rows = 4, frames = 16, fps = 10, height = 120, aspect = 0.6, pos = [0, GROUND, 0], tint = 0xffffff, rim = 0x6dffd9, fogScale = 1, puppet = null } = {}) {
    const tex = this.sheet(sheetUrl, cols, rows);
    const P = puppet;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      defines: P ? { PUPPET: 1 } : {},
      uniforms: { map: { value: tex }, off: { value: new THREE.Vector2(0, 1 - 1 / rows) }, rep: { value: tex.repeat }, tint: { value: new THREE.Color(tint) }, rim: { value: new THREE.Color(rim) },
        fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 },
        uOpen: { value: 0 }, uBlink: { value: 0 }, uTilt: { value: 0 },
        uMouth: { value: new THREE.Vector4(...(P ? P.mouth : [0, 0, 0, 0])) }, uEyeA: { value: new THREE.Vector4(...(P ? P.eyes[0] : [0, 0, 1, 1])) }, uEyeB: { value: new THREE.Vector4(...(P ? P.eyes[1] : [0, 0, 1, 1])) },
        uLid: { value: P ? P.lid : 0 }, uNeck: { value: new THREE.Vector2(...(P ? P.neck : [0, 0])) }, uPx: { value: new THREE.Vector2(...(P ? P.px : [1, 1])) } },
      vertexShader: `varying vec2 vUv; varying float vFog; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vFog = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec2 off; uniform vec2 rep; uniform vec3 tint; uniform vec3 rim; uniform vec3 fogColor; uniform float fogDensity; varying vec2 vUv; varying float vFog;
        uniform float uOpen; uniform float uBlink; uniform float uTilt; uniform vec4 uMouth; uniform vec4 uEyeA; uniform vec4 uEyeB; uniform float uLid; uniform vec2 uNeck; uniform vec2 uPx;
        float ell(vec2 p, vec4 e){ return 1. - smoothstep(0.65, 1., length((p - e.xy) / e.zw)); }
        void main(){ vec2 q = vUv;
          #ifdef PUPPET
          // head: rotate everything above the neck about the neck (in pixels, so the turn is not squashed)
          float hk = smoothstep(uNeck.y - 0.012, uNeck.y + 0.03, q.y);
          vec2 d = (q - uNeck) * uPx; float a = -uTilt * hk, ca = cos(a), sa = sin(a);
          q = uNeck + vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y) / uPx;
          // jaw: below the lip line the picture slides down by up to uMouth.w
          float jx = 1. - smoothstep(uMouth.z, uMouth.z * 1.7, abs(q.x - uMouth.x));
          float jy = smoothstep(uMouth.y - uMouth.w * 9., uMouth.y - uMouth.w * 5., q.y) * (1. - smoothstep(uMouth.y - 0.002, uMouth.y + 0.001, q.y));
          vec2 qs = q + vec2(0., uOpen * uMouth.w * jx * jy);
          #else
          vec2 qs = q;
          #endif
          vec2 uv = off + qs * rep; vec4 c = texture2D(map, uv); if (c.a < 0.04) discard;
          // the art's clear pixels are black: undo the darkening that filtering brings into the edge, so the edge is
          // neither a dark line nor a hard stair-step (a soft alpha ramp instead of a cut-off)
          c.rgb = min(c.rgb / max(c.a, 0.3), vec3(1.));
          #ifdef PUPPET
          // blink: the skin just above each eye drawn over it
          if (uBlink > 0.001) for (int k = 0; k < 2; k++) {
            vec4 e = k == 0 ? uEyeA : uEyeB;
            float w = 1. - smoothstep(0.8, 1.05, length((q - e.xy) / (e.zw * vec2(1.2, 1.35))));
            if (w <= 0.) continue;
            // closed: one row of lid skin (just above the eye) stretched over it, with a lash line low on the eye
            vec3 lid = vec3(0.);   // averaged skin above the eye, so the closed lid is smooth
            for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) lid += texture2D(map, off + vec2(e.x + (float(i) - 1.) * e.z * 0.5, e.y + uLid + (float(j) - 1.) * 0.002) * rep).rgb;
            lid *= 0.106;   // /9 and a touch darker (the lid is in its own shadow)
            float lash = (1. - smoothstep(e.w * 0.06, e.w * 0.2, abs(q.y - (e.y - e.w * 0.3 + 0.35 * e.w * pow((q.x - e.x) / e.z, 2.))))) * 0.85;
            lid = mix(lid, vec3(0.1, 0.06, 0.05), lash * (1. - smoothstep(0.55, 0.95, abs(q.x - e.x) / e.z)));
            c.rgb = mix(c.rgb, lid, w * uBlink);
          }
          // the open mouth: a dark gap between the lips
          float mg = ell(q, vec4(uMouth.x, uMouth.y - uOpen * uMouth.w * 0.5, uMouth.z * 0.75, max(1e-4, uOpen * uMouth.w * 0.6)));
          c.rgb = mix(c.rgb, vec3(0.16, 0.06, 0.06), mg * smoothstep(0.05, 0.25, uOpen) * 0.92);
          #endif
          // light from the scene (no coloured rim on the edge: it read as a harsh outline, Prady 22 Dec)
          vec3 col = c.rgb * tint;
          // grounded: a little occlusion toward the feet, a touch of street light from above
          col *= mix(0.68, 1.04, smoothstep(0.0, 0.32, vUv.y));
          float f = 1. - exp(-fogDensity * fogDensity * vFog * vFog);
          gl_FragColor = vec4(mix(col, fogColor, f), smoothstep(0.2, 0.75, c.a));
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
      const wp = g.getWorldPosition(_wp);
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
    if (P) g.userData.puppet = mat.uniforms;
    g.userData.setSheet = (url) => { if (!url) return; const t = this.sheet(url, cols, rows); mat.uniforms.map.value = t; mat.uniforms.rep.value = t.repeat; };
    // An animated sprite keeps the loop drawing while it is on screen (frame loop, puppet blink and sway); a still,
    // or one in a hidden district, costs nothing.
    const shown = () => { for (let o = g; o; o = o.parent) { if (!o.visible) return false; if (o.isScene) return true; } return false; };
    const release = fps > 0 && frames > 1 || P ? this.stage.hold(shown) : () => {};
    g.userData.dispose = () => { release(); g.parent && g.parent.remove(g); };
    return g;
  }
}
