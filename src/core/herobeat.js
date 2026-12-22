// S1 after the landing: the memory of the bridge, then the present.
//
// flashback(): the two painted bridge plates as a warm, worn memory (DOM, over the canvas, under the
// letterbox): the deck cracks, then he holds it while the bus pulls away. Ends on a white blink; call
// the returned out() once the present is set up behind it.
// heroBeat(): Vajrabahu in the lane. A low shot of the puddle at his feet ripples with a distant stomp,
// the camera tilts up to his face and dead right arm, then pulls back to reveal Lohdaitya looming over
// the far wall, claw raised, eye burning. A second stomp browns the lights out and pops a bulb in sparks;
// paper blows down the lane; lightning before his line. Everything is undone by stop().
import * as THREE from 'three';
import gsap from 'gsap';
import { h } from './ui.js';

const GROUND = -90;
const VAJ = new THREE.Vector3(-45, GROUND, -330);
export const HERO = {
  feet: { pos: [-60, -82, -180], look: [-45, -85, -330], fov: 30 },
  arm: { pos: [40, -32, -232], look: [-78, 22, -330], fov: 24 },
  wide: { pos: [60, -50, -160], look: [-30, 70, -400], fov: 38 },
  line: { pos: [54, -47, -176], look: [-33, 66, -390], fov: 34 },
};
const ARM_AT = [-70, 28, -330];   // his hanging right arm in the arm close-up (checked on a frame)
const LOOM = [160, GROUND, -3100];   // just past the lane's end wall: head, chest and the raised claw clear it

// ------------------------------------------------------------------ the memory
export async function flashback(g, beat, caption) {
  const { ui, A, audio } = g;
  if (!A.s1_bridge || !A.s1_hold) return null;
  const reduced = g.stage.reduced;
  const plate = (url, origin) => h('div', { style: `position:absolute;inset:-4%;background:url(${url}) center / cover no-repeat;transform-origin:${origin};filter:sepia(.34) saturate(.78) contrast(1.06) brightness(.94);opacity:0` });
  const a = plate(A.s1_bridge, '42% 64%'), b = plate(A.s1_hold, '50% 34%');
  // the bus's headlights (s1_hold), sliding off to the right as it pulls clear
  const beam = h('div', { style: 'position:absolute;left:27%;top:2%;width:32%;height:28%;background:radial-gradient(closest-side, rgba(255,238,200,.7), rgba(255,200,120,0));mix-blend-mode:screen;opacity:0' });
  const rain = h('canvas', { width: 640, height: 360, style: 'position:absolute;inset:0;width:100%;height:100%;opacity:.5' });
  const vig = h('div', { style: 'position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 46%, rgba(20,11,4,.8) 100%)' });
  const white = h('div', { style: 'position:absolute;inset:0;background:#fff4e2;opacity:0' });
  const wrap = h('div', { style: 'position:absolute;inset:0;overflow:hidden;pointer-events:none;background:#000;opacity:0' }, a, b, beam, rain, vig, white);
  ui.overlay.prepend(wrap);   // under the letterbox bars and the caption
  ui.hush();                  // Meera's line is done; the white blink takes it away
  const stopRain = ui.rain(rain);

  const tl = gsap.timeline();
  tl.set(wrap, { opacity: 1 }, 0).set(a, { opacity: 1 }, 0);
  tl.fromTo(white, { opacity: 0.95 }, { opacity: 0, duration: 0.7, ease: 'power2.out' }, 0);
  tl.call(() => { audio.whoosh(); audio.rumble(3.2); caption('He held up the falling bridge until the bus got off.'); }, null, 0.05);
  tl.fromTo(a, { scale: 1.04 }, { scale: 1.16, duration: 3.0, ease: 'sine.inOut' }, 0);
  for (const t of [0.9, 1.9]) {   // the deck gives: a jolt each time
    tl.call(() => (t > 1 ? audio.groan() : audio.snap()), null, t);
    if (!reduced) tl.fromTo(a, { x: -8, y: 6 }, { x: 0, y: 0, duration: 0.4, ease: 'elastic.out(1, 0.3)', immediateRender: false }, t);
  }
  // cut: he is under it, holding
  tl.set(a, { opacity: 0 }, 2.9).set(b, { opacity: 1 }, 2.9);
  tl.fromTo(white, { opacity: 0.85 }, { opacity: 0, duration: 0.45, ease: 'power2.out', immediateRender: false }, 2.9);
  tl.call(() => (audio.cue('thud') || audio.thud()), null, 2.9);
  tl.fromTo(b, { scale: 1.03 }, { scale: 1.14, duration: 3.1, ease: 'sine.inOut', immediateRender: false }, 2.9);
  if (!reduced) tl.fromTo(b, { x: -1.5 }, { x: 1.5, duration: 0.09, repeat: 19, yoyo: true, ease: 'none', immediateRender: false }, 3.0);   // the strain
  tl.fromTo(beam, { opacity: 0, x: 0 }, { opacity: 1, duration: 0.4, immediateRender: false }, 3.3);
  tl.to(beam, { x: '130%', opacity: 0, duration: 2.0, ease: 'power1.in' }, 3.8);
  tl.call(() => audio.whoosh(), null, 4.0);
  // back to now: a white blink, the present is set up behind it
  tl.to(white, { opacity: 1, duration: 0.35, ease: 'power1.in' }, 5.7);
  tl.call(() => caption(''), null, 5.9);

  const clear = () => { tl.kill(); stopRain(); gsap.killTweensOf([wrap, a, b, beam, white]); wrap.remove(); };
  await beat(tl.then());
  if (tl.progress() < 1) { clear(); return null; }   // skipped
  return () => gsap.to(wrap, { opacity: 0, duration: 0.6, ease: 'power2.out', onComplete: clear });
}

// ------------------------------------------------------------------ small effect textures and systems
function canvasTex(w, hh, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = hh; draw(c.getContext('2d'), w, hh);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const rippleTex = () => canvasTex(128, 128, (x) => {
  const r = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  [[0, 'rgba(255,255,255,0)'], [0.78, 'rgba(255,255,255,0)'], [0.88, 'rgba(255,255,255,.9)'], [0.95, 'rgba(255,255,255,0)']].forEach(([o, c]) => r.addColorStop(o, c));
  x.fillStyle = r; x.fillRect(0, 0, 128, 128);
});

// A dark rain puddle with the lane's lights smeared in it (the baked street is dry): what the ripples ring on.
const puddleTex = () => canvasTex(256, 256, (x, w, hh) => {
  for (const [cx, cy, r] of [[128, 128, 96], [92, 150, 60], [170, 112, 64], [140, 170, 50], [100, 100, 48]]) {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(6,8,18,.92)'); g.addColorStop(0.7, 'rgba(6,8,18,.85)'); g.addColorStop(1, 'rgba(6,8,18,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, hh);
  }
  x.globalCompositeOperation = 'lighter';
  for (const [px, py, c, r] of [[96, 92, '255,190,110', 10], [124, 84, '90,255,220', 8], [150, 96, '255,110,200', 8], [176, 90, '255,200,120', 9], [118, 120, '255,170,90', 14], [160, 140, '120,200,255', 7]]) {
    const g = x.createRadialGradient(px, py, 0, px, py, r * 2.2);
    g.addColorStop(0, `rgba(${c},.75)`); g.addColorStop(1, `rgba(${c},0)`);
    x.fillStyle = g; x.fillRect(px - r * 3, py - r * 6, r * 6, r * 10);   // stretched toward the viewer, like a reflection
  }
});

// Paper scraps and leaves blown down the lane (one draw, moved in the shader).
function debrisPoints(n, vh) {
  const pos = [], seed = [];
  for (let i = 0; i < n; i++) {
    pos.push(0, GROUND + 4 + Math.random() * 190, -270 - Math.random() * 450);   // kept off the lens
    seed.push(Math.random(), Math.random(), Math.random(), Math.random());
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, vh: { value: vh } },
    vertexShader: `attribute vec4 seed; uniform float uT; uniform float vh; varying float vA; varying float vS;
      void main(){ vec3 p = position; float s = uT * (70. + seed.x * 90.) + seed.y * 900.;
        p.x = 300. - mod(s, 620.);                                           // wind from the right, down the lane
        p.y = max(${GROUND + 2}., p.y + sin(uT * (1.4 + seed.z * 2.) + seed.w * 6.) * 22. - mod(s, 620.) * 0.06);
        p.z += cos(uT * 1.2 + seed.y * 5.) * 14.;
        vA = uT * (2. + seed.z * 5.) + seed.w * 6.; vS = seed.x;
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = (3.5 + seed.w * 4.) * projectionMatrix[1][1] * vh * 0.5 / -mv.z; }`,
    fragmentShader: `varying float vA; varying float vS;
      void main(){ vec2 q = gl_PointCoord - .5; float c = cos(vA), s = sin(vA); q = mat2(c, -s, s, c) * q;
        q.y /= (.35 + .5 * abs(sin(vA * .7)));                               // tumbling: the card turns edge-on
        if (abs(q.x) > .42 || abs(q.y) > .3) discard;
        vec3 col = mix(vec3(.42, .38, .33), vec3(.5, .34, .2), step(.6, vS)); // paper or a dry leaf
        gl_FragColor = vec4(col * .7, .9);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const p = new THREE.Points(geo, mat); p.frustumCulled = false; return p;
}

// A bulb blowing: a short shower of sparks with gravity.
function sparkPoints(origin, n, vh) {
  const vel = [], life = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 140;
    vel.push(Math.cos(a) * r, -20 + Math.random() * 170, Math.sin(a) * r);
    life.push(0.5 + Math.random() * 0.7);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(n * 3).fill(0), 3));
  geo.setAttribute('vel', new THREE.Float32BufferAttribute(vel, 3));
  geo.setAttribute('life', new THREE.Float32BufferAttribute(life, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, vh: { value: vh }, o: { value: origin.clone() } },
    vertexShader: `attribute vec3 vel; attribute float life; uniform float uT; uniform float vh; uniform vec3 o; varying float vK;
      void main(){ vK = clamp(uT / life, 0., 1.); vec3 p = o + vel * uT + vec3(0., -520., 0.) * uT * uT;
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = (1. - vK) * 3.2 * projectionMatrix[1][1] * vh * 0.5 / -mv.z; }`,
    fragmentShader: `varying float vK;
      void main(){ float d = length(gl_PointCoord - .5); if (d > .5 || vK >= 1.) discard;
        gl_FragColor = vec4(mix(vec3(4., 2.6, 1.2), vec3(2., .55, .12), vK) * (1. - d * 2.), 1.); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const p = new THREE.Points(geo, mat); p.frustumCulled = false; return p;
}

// ------------------------------------------------------------------ the present
export function heroBeat(g, { robot = null, vajra = null, caption = () => {} } = {}) {
  const { stage, world, audio, ui } = g;
  const low = !stage.high, reduced = stage.reduced, vh = () => stage.renderer.domElement.height;
  const R = robot && robot.R3, grp = robot && robot.group;
  const fx = new THREE.Group(); world.group.add(fx);
  const live = [];   // real-time tweens started by callbacks (killed on skip / stop)
  const T = (t) => (live.push(t), t);

  // --- Lohdaitya, looming over the far wall: the roar pose (claw up), breathing, head scanning the lane
  const bob = { y: 0 }, eyeK = { v: 520 }, E = new THREE.Vector3();
  if (R) {
    grp.position.set(...LOOM);
    R.group.rotation.set(0, -0.05, 0); R.group.scale.set(1, 1, 1);
    R.hot = 0; R.fogScale = 0.75;
    if (robot.shadow) robot.shadow.visible = false;
  }
  const debris = debrisPoints(low ? 14 : 28, vh()); fx.add(debris);
  const tick = (time) => {
    debris.material.uniforms.uT.value = time; debris.material.uniforms.vh.value = vh();
    if (R) {
      R.pose('rise', 1.02 + 0.07 * (0.5 + 0.5 * Math.sin(time * 0.8)));
      R.look(-0.18 + 0.24 * Math.sin(time * 0.45), 0.16, time * 1.6);
      grp.position.y = LOOM[1] + bob.y;
      grp.updateMatrixWorld(true);
      R.eyeWorld(E); E.z += 20; world.eye(E, eyeK.v);
    }
    stage.invalidate();
  };
  gsap.ticker.add(tick);
  tick(gsap.ticker.time);

  // --- the lights: brownout flicker on each step (bulbs, neon and the baked light together)
  const base = { s: world.haloSmall && world.haloSmall.material.uniforms.opacity.value, b: world.haloBig && world.haloBig.material.uniforms.opacity.value, gain: world.uGain.value };
  const brownout = (depth) => {
    const k = { v: 1 };
    const set = () => {
      if (world.haloSmall) world.haloSmall.material.uniforms.opacity.value = base.s * k.v;
      if (world.haloBig) world.haloBig.material.uniforms.opacity.value = base.b * (0.5 + 0.5 * k.v);
      world.uGain.value = base.gain * (0.55 + 0.45 * k.v); stage.invalidate();
    };
    const lo = 1 - depth;
    T(gsap.timeline({ onUpdate: set, onComplete: set })
      .to(k, { v: lo, duration: 0.05 }).to(k, { v: 0.9, duration: 0.07 }).to(k, { v: lo * 0.7, duration: 0.06 })
      .to(k, { v: 0.75, duration: 0.12 }).to(k, { v: lo, duration: 0.05 }).to(k, { v: 1, duration: 0.5, ease: 'power2.in' }));
    if (world.haloSmall) T(gsap.fromTo(world.haloSmall.material.uniforms.kick, { value: 0.8 }, { value: 0, duration: 0.9, ease: 'power2.out' }));
  };

  // --- puddle ripples at his feet
  const rTex = rippleTex(), pTex = puddleTex();
  const PUD = new THREE.Vector3(VAJ.x + 6, GROUND + 0.6, VAJ.z + 52);
  const puddle = new THREE.Mesh(new THREE.PlaneGeometry(120, 80).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: pTex, transparent: true, depthWrite: false }));
  puddle.position.copy(PUD); fx.add(puddle);
  const rings = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: rTex, color: 0xcfe0ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(PUD).y += 0.3; fx.add(m); return m;
  });
  const ripple = () => rings.forEach((m, i) => {
    T(gsap.fromTo(m.scale, { x: 4, z: 3 }, { x: 70 + i * 22, z: 48 + i * 15, duration: 1.5, delay: i * 0.16, ease: 'power2.out' }));
    T(gsap.fromTo(m.material, { opacity: 0.55 }, { opacity: 0, duration: 1.5, delay: i * 0.16, ease: 'power1.in' }));
  });

  // --- the bulb that blows: the string-light bulb nearest the upper middle of the wide shot
  let bulb = -1, bulbSize = 0, sparks = null;
  if (world.haloSmall) {
    const cam = new THREE.PerspectiveCamera(HERO.wide.fov, 16 / 9, 1, 20000);
    cam.position.set(...HERO.wide.pos); cam.lookAt(...HERO.wide.look); cam.updateMatrixWorld(true);
    const P = world.haloSmall.geometry.attributes.position, v = new THREE.Vector3();
    let best = Infinity;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (v.y < 60) continue;
      v.project(cam); if (v.z > 1 || Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9) continue;
      const d = Math.hypot(v.x - 0.12, v.y - 0.62); if (d < best) { best = d; bulb = i; }
    }
    if (bulb >= 0) bulbSize = world.haloSmall.geometry.attributes.size.getX(bulb);
  }
  const blowBulb = () => {
    if (bulb < 0) return;
    const P = world.haloSmall.geometry.attributes.position, S = world.haloSmall.geometry.attributes.size;
    sparks = sparkPoints(new THREE.Vector3().fromBufferAttribute(P, bulb), low ? 24 : 44, vh()); fx.add(sparks);
    T(gsap.fromTo(sparks.material.uniforms.uT, { value: 0 }, { value: 1.25, duration: 1.25, ease: 'none', onUpdate: () => stage.invalidate() }));
    S.setX(bulb, bulbSize * 2.4); S.needsUpdate = true;   // a pop of light, then dead
    T(gsap.delayedCall(0.08, () => { S.setX(bulb, 0); S.needsUpdate = true; stage.invalidate(); }));
    audio.snap();
  };

  // --- a step: the ground shakes, the puddle ripples, the lights brown out, his eye flares
  const stomp = (k) => {
    audio.cue('stomp', { gain: 0.6 + 0.35 * k }) || audio.stomp();
    audio.duckRain(0.35, 1.2);
    stage.shake(0.5 + 0.7 * k, 0.6);
    ripple(); brownout(0.55 + 0.35 * k);
    T(gsap.timeline().to(bob, { y: -28 * k, duration: 0.12, ease: 'power2.in' }).to(bob, { y: 0, duration: 0.7, ease: 'power2.out' }));
    T(gsap.timeline().to(eyeK, { v: 700, duration: 0.1 }).to(eyeK, { v: 520, duration: 0.6, ease: 'sine.inOut' }));
  };

  // --- lightning: a cold flash over everything, the robot and Vajrabahu rim-lit, thunder after
  const vCard = vajra && vajra.children[1];
  const vRim = vCard && vCard.material.uniforms.rim.value, vRim0 = vRim && vRim.clone();
  const strike = () => {
    const f = h('div', { style: 'position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;opacity:0;background:radial-gradient(ellipse at 62% 0%, rgba(214,226,255,.95), rgba(150,170,255,.35) 45%, rgba(120,140,255,0) 80%)' });
    ui.overlay.prepend(f);
    T(gsap.timeline({ onComplete: () => f.remove() }).to(f, { opacity: reduced ? 0.4 : 0.9, duration: 0.04 }).to(f, { opacity: 0.1, duration: 0.08 })
      .to(f, { opacity: reduced ? 0.3 : 0.75, duration: 0.04 }).to(f, { opacity: 0, duration: 0.45, ease: 'power2.out' }));
    const k = { v: 0 };
    const set = () => {
      world.uGain.value = base.gain * (1 + 0.7 * k.v);
      if (R) R.rim = 0.6 + 2.0 * k.v;
      if (vRim) vRim.copy(vRim0).lerp(new THREE.Color(1.6, 1.75, 2.2), k.v);
      stage.invalidate();
    };
    T(gsap.timeline({ onUpdate: set, onComplete: set }).to(k, { v: 1, duration: 0.04 }).to(k, { v: 0.2, duration: 0.08 }).to(k, { v: 0.8, duration: 0.04 }).to(k, { v: 0, duration: 0.6, ease: 'power2.out' }));
    audio.snap();
    T(gsap.delayedCall(0.35, () => audio.rumble(2.6)));
  };

  // ---- the shot list (seconds); stage.shot timelines are nested so a skip kills them too
  // Draft 16 (Prady: "toe to headshot takes too long"): a beat on the feet, a quick tilt up to the arm, the
  // narrated line on the arm, then the reveal. 10.1 s → 7.2 s; the voice (3.2 s) ends before the wide shot.
  const tl = gsap.timeline({ paused: true });
  tl.call(() => stomp(0.6), null, 0.3);
  tl.call(() => world.blur(2.6, 0.8), null, 0);   // close-ups: the lane goes soft behind him
  // (the arm close-up at 0.6 and the wide reveal at 4.3 are added in play(), after its cut)
  // The caption lands on the arm itself (not his feet), with a label on the arm that hangs still.
  let armPin = null;
  tl.call(() => { caption('His right arm will never lift again.'); if (g.ui.pin && !armPin) armPin = g.ui.pin('Right arm · can’t lift', () => new THREE.Vector3(...ARM_AT), 'warn'); }, null, 1.5);
  tl.call(() => { if (armPin) { armPin.remove(); armPin = null; } }, null, 4.3);
  tl.call(() => world.blur(0.8, 1.2), null, 4.3);   // the reveal: Lohdaitya must read
  tl.call(() => { stomp(1); blowBulb(); }, null, 5.1);
  tl.call(() => caption(''), null, 5.4);
  tl.call(strike, null, 5.6);
  // Dolly zoom on the reveal: Vajrabahu's street holds its size while Lohdaitya swells behind it.
  tl.add(() => T(stage.vertigo(1.55, 1.6, 'sine.inOut')), 5.6);
  tl.to({}, { duration: 0.01 }, 7.2);

  const restore = () => {
    live.forEach((t) => t.kill()); live.length = 0;
    if (world.haloSmall) { world.haloSmall.material.uniforms.opacity.value = base.s; world.haloSmall.material.uniforms.kick.value = 0; }
    if (world.haloBig) world.haloBig.material.uniforms.opacity.value = base.b;
    world.uGain.value = base.gain;
    if (R) R.rim = 0.6;
    if (vRim) vRim.copy(vRim0);
    bob.y = 0; eyeK.v = 520;
    rings.forEach((m) => (m.material.opacity = 0));
    if (sparks) sparks.visible = false;
  };
  const settle = () => {
    tl.kill(); restore(); if (armPin) { armPin.remove(); armPin = null; } world.blur(0.8, 0);
    stage.cut(HERO.wide); caption('');
    stage.invalidate();
  };
  return {
    tl,   // tests seek it
    // Plays the beat; resolves at the end (or on skip, settled on the wide shot).
    async play(beat = (p) => p) {
      stage.cut(HERO.feet);   // before the flashback's white blink clears
      // The camera moves are made here, after the cut: stage.cut() kills every camera tween, so shots built
      // with the timeline were killed before they ran (the camera sat on his feet the whole beat).
      tl.add(stage.shot(HERO.arm, 1.4, 'power2.inOut'), 0.6);
      tl.add(stage.shot(HERO.wide, 1.9, 'power2.inOut'), 4.3);
      tl.play(0);
      await beat(tl.then());
      if (tl.progress() < 1) settle();
      // a slow push while he speaks
      T(stage.shot(HERO.line, 6, 'sine.inOut'));
    },
    settle,
    stop() {
      tl.kill(); restore(); if (armPin) { armPin.remove(); armPin = null; } world.blur(0, 0.6);
      gsap.ticker.remove(tick);
      if (bulb >= 0) { const S = world.haloSmall.geometry.attributes.size; S.setX(bulb, bulbSize); S.needsUpdate = true; }
      if (R) R.pose('idle', 0);
      fx.removeFromParent();
      fx.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      rTex.dispose(); pTex.dispose();
      stage.invalidate();
    },
  };
}
