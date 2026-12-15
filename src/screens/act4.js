// S10–S13: four faults in the fight, triumph + judgment, reflection, kit handoff.
import * as THREE from 'three';
import gsap from 'gsap';
import { CONFIG, moment, reach, SHEET_ASPECT } from '../config.js';
import { h } from '../core/ui.js';
import { saveFile } from '../core/save.js';
import { wait, ik, signal, block } from './common.js';

// ---------------------------------------------------------------- S10 Faults in the fight
export async function s10(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  const plate = document.querySelector('#plate');
  const fig = h('div', { style: `position:absolute;inset:0;background:url(${A.gate_fig || ''}) center/cover no-repeat;transform:translateY(40px)` });
  // Lohdaitya's eye: flares when a wrong fix lets him fight back.
  const eye = h('div', { style: 'position:absolute;left:73.1%;top:12.2%;width:90px;height:90px;margin:-45px 0 0 -45px;border-radius:50%;background:radial-gradient(circle, rgba(255,90,60,.95) 0%, rgba(255,60,40,.45) 35%, rgba(255,40,20,0) 70%);mix-blend-mode:screen;opacity:.35;pointer-events:none' });
  fig.append(eye);
  gsap.set(fig, { scale: 0.8, transformOrigin: '100% 100%', y: 40 });
  gsap.to(eye, { opacity: 0.6, duration: 1.4, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  const fightBack = async () => {
    gsap.fromTo(eye, { scale: 1, opacity: 1 }, { scale: 2.6, opacity: 0.4, duration: 0.7, ease: 'power2.out' });
    g.stomp();
    await gsap.to(fig, { rotation: -1.4, duration: 0.08, yoyo: true, repeat: 5 });
    gsap.to(fig, { y: '+=18', duration: 0.35, ease: 'power2.in' });
    ui.toast('Lohdaitya shakes him. He slips!', 1800);
  };
  const feed = h('div', { style: 'position:absolute;left:24px;top:170px;width:620px;height:360px;border-radius:18px;border:4px solid #FFC83D;background-color:#FFF8EC;background-image:linear-gradient(rgba(35,40,74,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(35,40,74,.07) 1px,transparent 1px);background-size:28px 28px;box-shadow:0 12px 30px rgba(0,0,0,.4)' },
    h('span', { style: 'position:absolute;left:12px;top:10px;font:600 13px Chakra;letter-spacing:.1em;background:#23284A;color:#FFF8EC;padding:3px 8px;border-radius:6px' }, 'RIG FEED'));
  await ui.transition(() => {
    g.clearSet();
    g.setPlate(A.gate_clean || A.s10_gate || A.lab, { blur: 0, dim: 0.1 });
    if (A.gate_fig) plate.append(fig);
    plate.append(feed);
    g.bench.visible = false;
    rig.root.visible = true;
    rig.setMode('mk4', 8);
    rig.set({ base: 0, shoulder: 45, elbow: -50, grip: 0 });
    ui.setMk('Mk4', '4 DOF · controlled');
    // frame the rig inside the feed box (left part of the screen)
    stage.cut({ pos: [27, 3, 190], look: [27, 3, 0], fov: 12 });
  });
  audio.rain(true);
  await ui.say('Vajrabahu', "I'm going up. Keep the arm honest, Engineer.");
  const climb = (i) => gsap.to(fig, { y: 40 - i * 22, duration: 1.4, ease: 'power2.inOut' });

  const Q = [
    {
      setup: async () => { rig.set({ shoulder: 40, elbow: -40 }); },
      play: async () => { rig.glow('elbow', true); for (let i = 0; i < 2; i++) { await rig.set({ elbow: 15 }, 0.8); await rig.set({ elbow: -40 }, 0.5); } },
      seen: '⚠ Pushing the elbow’s joystick up bends the elbow down',
      q: 'Pushing the elbow’s joystick up bends the elbow down, away from the core. What should you change?',
      opts: ['Reverse the elbow’s direction in the Nano’s map (up = +2°)', 'Fit a stronger elbow servo', 'Move the joystick wire to the 5 V pin'],
      key: 0,
      run: [async () => { rig.glow('elbow', false); await rig.set({ elbow: -95 }, 1.0); }, async () => { await rig.set({ elbow: 40 }, 0.5); await rig.set({ elbow: -40 }, 0.5); }, async () => { await wait(900); }],
      why: ['', 'A stronger servo just turns the wrong way harder.', 'Nothing moves: the wiring was never the problem.'],
      hints: ['Look at the elbow.', 'Is the wire wrong, or the decision?', 'Remember S9: the Nano decides what each push means.'],
      win: 'Elbow’s back. Going higher.',
    },
    {
      setup: async () => { const s = ik(8, 12, 16, -2); await rig.set({ shoulder: s.shoulder, elbow: s.elbow, grip: 45 }, 0.8); },
      play: async () => { audio.buzz(); rig.glow('shoulder', true); const s = ik(8, 12, 16, -2); await rig.set({ shoulder: s.shoulder - 6 }, 0.4); },
      seen: `⚠ 1.5 N hatch at 16 cm · ${moment(1.5, 16)} N·cm · stalls`,
      q: 'The arm grips a 1.5 N hatch cover 16 cm from the shoulder. The shoulder stalls. Why, and what fixes it?',
      opts: ['Extend the arm so it reaches the hatch more easily', 'The moment is 24 N·cm, over the 18 N·cm limit; grip it 10 cm from the shoulder', 'Push the joystick harder'],
      key: 1,
      run: [async () => { audio.buzz(); ui.toast(`Extended: 1.5 N × 20 cm = ${moment(1.5, 20)} N·cm. It stalls harder.`); await wait(1200); },
        async () => { rig.glow('shoulder', false); const s = ik(8, 12, 10, -2); await rig.set({ shoulder: s.shoulder, elbow: s.elbow }, 0.8); ui.toast(`1.5 N × 10 cm = ${moment(1.5, 10)} N·cm. Under the limit.`); await rig.set({ shoulder: s.shoulder + 15 }, 0.8); },
        async () => { audio.buzz(); ui.toast('The joystick only sends a number. Same stall.'); await wait(1200); }],
      why: ['Extending makes the moment bigger.', '', 'Pushing harder changes nothing.'],
      hints: ['Look at the moment meter numbers.', 'What’s force × distance here?', 'Remember S7: closer to the pivot, smaller moment.'],
      win: 'Hatch is off. Climbing.',
    },
    {
      setup: async () => { rig.glow('shoulder', false); await rig.set({ shoulder: 35, elbow: -50, grip: 0 }, 0.8); },
      play: async () => { rig.glow('gripper', true); ui.toast('Trace: R-X 880 ✓ → Nano D9 pulse 1.20 ms ✓ → gripper: no movement', 3600); await wait(2600); },
      seen: '⚠ Gripper won’t move, though R-X and D9 both change',
      q: 'The gripper won’t move. The trace shows the R-X number changing and the Nano’s pulse on D9 changing. Where is the fault?',
      opts: ['The joystick', 'The Nano’s map', 'The connection from D9 to the gripper servo (signal or power wire)'],
      key: 2,
      run: [async () => { ui.toast('The joystick was already sending. No change.'); await wait(1200); }, async () => { ui.toast('The Nano was already making the pulse. No change.'); await wait(1200); },
        async () => { rig.glow('gripper', false); await rig.set({ grip: 45 }, 0.6); await rig.set({ grip: 5 }, 0.5); }],
      why: ['The signal is fine at the joystick.', 'The Nano is deciding correctly.', ''],
      hints: ['Look at the signal trace.', 'Where does the signal stop?', 'Remember S9: joystick → Nano → servo. Find the broken link.'],
      win: 'Grip’s alive. Nearly there.',
    },
    {
      setup: async () => { rig.setMode('mk4', 8); const r = reach(8, 12); rig.ring(r.inner, r.outer); },
      play: async () => { this && 0; core.visible = true; core.position.copy(rig.planeToWorld(2.6, 1.5)); stage.invalidate(); const s = ik(8, 12, 4.2, 1); if (s) await rig.set({ shoulder: s.shoulder, elbow: s.elbow }, 1); ui.toast('The core is 3 cm from the shoulder: inside the ring’s hole.', 3000); await wait(1200); },
      seen: '⚠ Core 3 cm from the shoulder · the hand can’t touch it',
      q: 'Vajrabahu stands right against the core. It is 3 cm from the shoulder, and the hand can’t touch it. What helps?',
      opts: ['A stronger shoulder servo', 'A longer forearm', 'Step back, so the core sits inside the reach ring'],
      key: 2,
      run: [async () => { ui.toast('Strength doesn’t change reach. Still out of range.'); await wait(1300); },
        async () => { rig.setMode('mk4', 8); rig.setLengths(8, 14); rig.ring(6, 22); ui.toast('A longer forearm makes the hole bigger: 14 − 8 = 6 cm.'); await wait(1600); rig.setLengths(8, 12); rig.ring(4, 20); },
        async () => { await gsap.to(core.position, { x: rig.planeToWorld(10, 1.5).x, duration: 1, onUpdate: () => stage.invalidate() }); const s = ik(8, 12, 10, 1.5); await rig.set({ shoulder: s.shoulder, elbow: s.elbow, grip: 45 }, 1); }],
      why: ['Strength doesn’t change reach.', 'A longer forearm makes the hole bigger.', ''],
      hints: ['Look at the reach ring.', 'Is 3 cm inside the shaded ring?', 'Remember S6: the ring has a hole in the middle.'],
      win: 'In range. Reaching.',
    },
  ];
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.2, 32, 16), new THREE.MeshStandardMaterial({ color: 0xf0644a, emissive: 0xf0644a, emissiveIntensity: 1.2 }));
  core.visible = false; g.set.add(core);

  const gl10 = ui.goal('Fix 4 faults before he falls', ['Watch what goes wrong on the rig', 'Pick the fix you think is right', 'Watch it run. Wrong? Try another.']);
  for (let i = 0; i < Q.length; i++) {
    const q = Q[i];
    gl10.title(`Fault ${i + 1} of 4: fix it before he falls`); [0, 1, 2].forEach((k) => gl10.mark(k, false));
    ui.toast(`Fault ${i + 1} of 4`, 1500);
    await q.setup();
    const seenPin = h('div', { class: 'tag warn', style: 'position:absolute;left:44px;top:545px;z-index:3;font-size:15px' }, q.seen);
    ui.cardLayer.append(seenPin);
    await q.play();
    gl10.tick(0);
    let attempts = 0, chosen = -1;
    g.setHints(q.hints.map((t, k) => ({ text: t, show: k === 2 ? () => ui.toast(`Replaying what ${['S9', 'S7', 'S9', 'S6'][i]} taught…`) : null })), async () => { await q.run[q.key](); chosen = q.key; });
    while (chosen !== q.key) {
      const card = ui.customCard(h('div', { style: 'width:560px' }, h('h2', { style: 'font-size:20px' }, q.q)));
      card.el.style.left = '930px'; card.el.style.top = '455px';
      const pick = signal();
      card.el.firstChild.append(h('div', { class: 'choices' }, q.opts.map((o, k) => h('button', { class: 'choice', onclick: () => pick.resolve(k) }, o, h('div', { style: 'font-size:13px;color:#F0644A;margin-top:4px' }, '▶ Run this fix on the rig')))));
      ui.speech.say(q.q);
      const k = await pick;
      attempts++;
      audio.click();
      await card.close();
      await q.run[k]();
      if (k === q.key) { chosen = k; break; }
      audio.soft(); if (q.why[k]) ui.toast(`That didn't fix it. ${q.why[k]}`, 2800);
      await wait(900); await fightBack();
      await wait(800); await q.setup(); await q.play();
      if (await g.fail()) { chosen = q.key; break; }
    }
    ev.event('fault_answer', { q: i + 1, choice: q.opts[q.key], attempts, hints: g.hints ? g.hints.used : 0 });
    seenPin.remove();
    audio.good();
    ui.addLog(`S10 · fault ${i + 1}`, q.opts[q.key], 'ok');
    climb(i + 1);
    await ui.say('Vajrabahu', q.win);
  }
  rig.hideRing();
  feed.remove(); fig.remove();
  audio.rain(false);
}

// ---------------------------------------------------------------- S11 Triumph + judgment
export async function s11(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  // One 3D beat: the arm closes on the core at 45° and pulls it free.
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.3, 32, 16), new THREE.MeshStandardMaterial({ color: 0xf0644a, emissive: 0xf0644a, emissiveIntensity: 1.4 }));
  await ui.transition(() => { g.clearSet(); g.setPlate(A.gate_clean || A.s10_gate, { blur: 6, dim: 0.35 }); rig.root.visible = true; core.position.copy(rig.planeToWorld(10, 1.5)); g.set.add(core); stage.cut({ pos: [-10, 14, 34], look: [10, 8, 0], fov: 34 }); });
  const s = ik(8, 12, 10, 1.5);
  await rig.set({ shoulder: s.shoulder, elbow: s.elbow, grip: 0 }, 1.0);
  stage.shot({ pos: [-20, 30, 48], look: [8, 8, 0], fov: 32 }, 3);
  audio.whirr(3); await rig.set({ grip: 45 }, 0.6);
  const follow = () => { const t = rig.tipWorld(); core.position.set(t.x, t.y, t.z); };
  gsap.ticker.add(follow);
  await rig.set({ shoulder: s.shoulder + 35, elbow: s.elbow + 30 }, 1.2);
  gsap.ticker.remove(follow);
  await gsap.to(core.position, { y: -30, duration: 1.0, ease: 'power2.in', onUpdate: () => stage.invalidate() });
  audio.splash();
  const P = await ui.panels([
    { layers: A.ghat_clean && A.ghat_fig ? [{ img: A.ghat_clean, depth: 0.25, anim: 'cheer' }, { img: A.ghat_fig, depth: 0.9, anim: 'rise' }] : [{ img: A.s11_ghat, depth: 0.3, anim: 'breathe' }],
      glow: { at: '75% 25%', color: 'rgba(255,200,61,.5)', speed: 2 }, who: 'Vajrabahu', line: "You didn't give me my strength back, Engineer. You gave me reach.", cam: { from: 1.1, to: 1.0, y0: 20, y1: 0 }, ms: 7000, sfx: () => audio.crowd() },
  ], { skipFrom: 9 });
  await P.hide();
  g.clearSet();
  g.lab({ blur: 8, dim: 0.2 });
  rig.root.visible = false; g.bench.visible = false;

  // The judgment beat: say it out loud first, then tap.
  await ui.say('Dr Meera', 'The arm passed 3 tests today. He wants to wear it on patrol tonight. Is that enough testing?');
  let spoken = false;
  const meter = h('div', { style: 'display:flex;gap:4px;align-items:flex-end;height:30px' }, [0, 1, 2, 3, 4, 5].map(() => h('i', { style: 'width:8px;height:6px;border-radius:2px;background:rgba(35,40,74,.2);display:block' })));
  const step1 = h('div', { class: 'panelbox', style: 'background:rgba(31,168,152,.12);box-shadow:none' }, h('b', {}, 'Step 1 · Say your answer out loud first.'), meter);
  const said = h('button', { class: 'btn ghost', style: 'height:44px;font-size:16px' }, 'I said it');
  const mic = h('button', { class: 'btn ghost', style: 'height:44px;font-size:16px' }, 'Use my mic');
  step1.append(mic, said);
  let yes = null, reason = null;
  const yn = ['Yes', 'No'].map((t) => h('button', { class: 'chip', style: 'font-family:Nunito;font-weight:800;width:110px', onclick: () => { yes = t; yn.forEach((b) => b.classList.toggle('sel', b === yn[t === 'Yes' ? 0 : 1])); } }, t));
  const R = ['It passed every test we ran', 'We never tested rain or heavier loads', 'People need him tonight', 'One more test costs nothing'];
  const rb = R.map((t) => h('button', { class: 'choice', style: 'min-height:48px;font-size:15px', onclick: () => { reason = t; rb.forEach((b) => b.classList.toggle('sel', b.textContent === t)); } }, t));
  const lock = h('button', { class: 'btn', disabled: true }, 'Lock my answer');
  const step2 = h('div', { style: 'opacity:.35;pointer-events:none;display:flex;flex-direction:column;gap:10px;margin-top:14px' }, h('b', {}, 'Step 2 · Tap your answer and one reason'), h('div', { style: 'display:flex;gap:10px' }, yn), h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:10px' }, rb), h('div', { style: 'display:flex;justify-content:flex-end' }, lock));
  const card = ui.customCard(h('div', { style: 'width:760px' }, h('h2', { style: 'font-size:22px' }, 'Is three good tests enough to trust the arm?'), step1, step2));
  card.el.style.top = '58%';
  const unlock = () => { step2.style.opacity = 1; step2.style.pointerEvents = 'auto'; step1.style.opacity = 0.7; };
  said.onclick = () => { unlock(); };
  mic.onclick = async () => {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ac = new AudioContext(), an = ac.createAnalyser(); an.fftSize = 512;
      ac.createMediaStreamSource(st).connect(an);
      const buf = new Uint8Array(an.fftSize); let loud = 0;
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let sum = 0; for (const v of buf) sum += (v - 128) ** 2;
        const lvl = Math.min(1, Math.sqrt(sum / buf.length) / 30);
        [...meter.children].forEach((b, i) => { b.style.height = `${6 + lvl * 24 * (0.6 + 0.4 * Math.sin(i))}px`; b.style.background = lvl > 0.25 ? '#1FA898' : 'rgba(35,40,74,.2)'; });
        if (lvl > 0.25) loud++;
        if (loud > 20 && !spoken) { spoken = true; unlock(); setTimeout(() => { st.getTracks().forEach((t) => t.stop()); ac.close(); }, 400); return; }
        if (!spoken) requestAnimationFrame(tick);
      };
      tick();
    } catch { ui.toast('No microphone. Tap “I said it” instead.'); }
  };
  const gl11 = ui.goal('Is 3 good tests enough?', ['Choose yes or no', 'Pick the reason', 'Say it out loud, then Lock my answer']);
  const ready = () => { lock.disabled = !(yes && reason); if (yes) gl11.tick(0); if (reason) gl11.tick(1); };
  [...yn, ...rb].forEach((b) => b.addEventListener('click', () => { audio.click(); ready(); }));
  await new Promise((r) => (lock.onclick = r));
  await card.close();
  ev.event('judgment_answer', { yes_no: yes, reason });
  ev.event('judgment_spoken', { spoken, viaMic: spoken });
  const reply = yes === 'No' && reason === R[1] ? "That's an engineer's answer."
    : yes === 'Yes' && reason === R[2] ? 'True. So what would you watch for tonight?'
    : yes === 'Yes' && reason === R[0] ? "It did. What hasn't it faced yet?"
    : yes === 'No' && reason === R[3] ? 'Cheap tests save heroes. Good call.'
    : "Noted. Tell me what you'd check first.";
  await ui.say('Dr Meera', reply);
}

// ---------------------------------------------------------------- S12 Reflection
export async function s12(g) {
  const { ui, ev, audio } = g;
  await ui.transition(() => { g.clearSet(); g.lab({ blur: 10, dim: 0.3 }); g.rig.root.visible = false; g.bench.visible = false; ui.setMk('Mk4', '4 DOF · controlled'); });
  const guess = ev.data.firstGuess || 'More strength';
  ev.event('first_guess_revealed', { guess });
  const env = ui.customCard(h('div', { style: 'width:560px;text-align:center' }, h('div', { style: 'font:600 13px Chakra;letter-spacing:.1em' }, 'YOUR ENVELOPE FROM S2'), h('h2', { style: 'margin-top:8px' }, `You said the arm needed: ${guess}.`)));
  ui.speech.say(`You said the arm needed: ${guess}.`);
  await wait(2600);
  if (guess === 'More strength') await ui.say('Vajrabahu', 'I thought so too.');
  await env.close();
  ui.log.classList.add('open');
  const W = (n = 20) => { const i = h('input', { maxlength: 160, placeholder: `up to ${n} words` }); i.addEventListener('input', () => { const w = i.value.trim().split(/\s+/).filter(Boolean); if (w.length > n) i.value = w.slice(0, n).join(' '); }); return i; };
  const S = (opts) => h('select', {}, ['choose', ...opts].map((o) => h('option', {}, o)));
  const lines = [
    () => { const a = W(), b = W(); return { node: h('div', {}, `At the start I thought the arm needed `, h('b', { class: 'tag warn' }, guess), `. Now I think it needed `, a, `, because `, b, '.'), val: () => [a.value, b.value] }; },
    () => { const a = W(), s = S(['ring', 'meter', 'dial', 'run']), b = W(); return { node: h('div', {}, 'The fix that made the biggest difference was ', a, '. I knew it worked because the ', s, ' showed ', b, '.'), val: () => [a.value, s.value, b.value] }; },
    () => { const s = S(['joystick', 'Nano', 'servo']), b = W(); return { node: h('div', {}, 'When the elbow went the wrong way, the problem was in the ', s, ', because ', b, '.'), val: () => [s.value, b.value] }; },
    () => { const a = W(); return { node: h('div', {}, 'Vajrabahu was afraid he couldn’t protect people. My design answered that by ', a, '.'), val: () => [a.value] }; },
  ];
  const answers = [];
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i]();
    const lockB = h('button', { class: 'btn' }, 'Lock this line');
    const c = ui.customCard(h('div', { style: 'width:760px' }, h('div', { style: 'font:600 13px Chakra;letter-spacing:.1em;margin-bottom:8px' }, `LINE ${i + 1} OF 4 · NOTHING IS MARKED`), h('div', { class: 'builder' }, L.node), h('div', { style: 'display:flex;justify-content:flex-end;margin-top:12px' }, lockB)));
    c.el.style.left = '500px';
    ui.speech.say(L.node.textContent.replace(/\s+/g, ' '));
    await new Promise((r) => (lockB.onclick = r));
    answers.push(L.val());
    audio.good();
    await gsap.to(c.el, { backgroundColor: '#1FA898', duration: 0.3 });
    await c.close();
  }
  ev.event('reflection_saved', { answers });
  ui.log.classList.remove('open');
}

// ---------------------------------------------------------------- S13 Kit handoff
export async function s13(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  await ui.transition(() => { g.clearSet(); g.lab({ blur: 5 }); rig.setMode('mk4', 8); rig.set({ base: -20, shoulder: 45, elbow: -55, grip: 10 }); stage.cut({ pos: [-30, 20, 50], look: [5, 7, 0], fov: 30 }); });
  stage.shot({ pos: [30, 18, 52], look: [5, 7, 0], fov: 30 }, 6, 'sine.inOut');
  // The painted digital twin turns into clear acrylic, like the kit.
  const acrylic = new THREE.MeshPhysicalMaterial({ color: 0xdff6ff, roughness: 0.08, transmission: g.stage.high ? 0.9 : 0, opacity: g.stage.high ? 1 : 0.55, transparent: !g.stage.high, thickness: 1.2, ior: 1.49, clearcoat: 1 });
  [rig.upper, rig.fore].forEach((m) => { const from = m.material; m.material = from.clone(); gsap.to(m.material.color, { r: 0.87, g: 0.96, b: 1, duration: 1.6, onUpdate: () => stage.invalidate(), onComplete: () => { m.material = acrylic; stage.invalidate(); } }); });
  const labels = [['Base', () => new THREE.Vector3(0, 2, 6)], ['Shoulder', () => rig.shoulderWorld()], ['Elbow', () => rig.elbow.getWorldPosition(new THREE.Vector3())], ['Gripper', () => rig.tipWorld()]].map(([t, f]) => ui.pin(t, f));
  await ui.say('Dr Meera', 'Now build it for real.');
  const map = (ev.data.events.filter((e) => e.name === 'map_complete').pop() || {}).map || { 'L-X': 'base', 'L-Y': 'shoulder', 'R-Y': 'elbow', 'R-X': 'gripper' };
  const pins = CONFIG.s9.axisPins, sp = CONFIG.s9.servoPins;
  const rows = Object.entries(map).map(([a, j]) => `${a} · ${pins[a.replace('-', '')]} → ${j} · ${sp[j]}`);
  const kitList = h('div', { class: 'panelbox', style: 'position:absolute;right:80px;top:90px;flex-direction:column;align-items:flex-start;gap:6px' },
    h('b', { style: 'font:600 13px Chakra;letter-spacing:.1em' }, 'IN YOUR KIT'), ...['Base', 'Shoulder', 'Elbow', 'Gripper', '4 servos', '2 joysticks', 'Arduino Nano'].map((t, i) => h('div', {}, `${i + 1}. ${t}`)));
  ui.cardLayer.append(kitList);
  const cardEl = h('div', { class: 'panelbox', style: 'background:#23284A;color:#FFF8EC;flex-direction:column;align-items:flex-start' }, h('b', { style: 'font:600 13px Chakra;letter-spacing:.1em;color:#FFC83D' }, 'MY BUILD CARD · JOYSTICK MAP + PIN PLAN'), ...rows.map((r) => h('div', { class: 'mono', style: 'font-size:14px' }, r)));
  const dl = h('button', { class: 'btn' }, 'Download my build card');
  const done = h('button', { class: 'btn ghost' }, 'Done');
  ui.setTray(cardEl, h('div', { style: 'display:flex;flex-direction:column;gap:10px' }, dl, done));
  await ui.say('Dr Meera', 'Your build card has your map and your pins. Bring it to the kit session.');
  dl.onclick = () => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 675;
    const x = c.getContext('2d');
    x.fillStyle = '#23284A'; x.fillRect(0, 0, 1200, 675);
    x.fillStyle = '#FFC83D'; x.font = '600 28px Chakra, sans-serif'; x.fillText("VAJRABAHU'S ARM · MY BUILD CARD", 60, 90);
    x.fillStyle = '#FFF8EC'; x.font = '700 26px Nunito, sans-serif'; x.fillText(ev.data.student || 'Engineer', 60, 140);
    x.font = '500 30px Mono, monospace'; rows.forEach((r, i) => x.fillText(r, 60, 230 + i * 60));
    x.font = '400 22px Nunito, sans-serif'; x.fillStyle = '#D9DCEC';
    x.fillText('Joystick axis → Nano analog pin · Nano digital pin → servo. Gripper safe close 45° (1.25 ms).', 60, 520);
    x.fillText('Power the servos from the battery pack, not the Nano’s 5 V pin.', 60, 560);
    c.toBlob((b) => saveFile('vajrabahu-build-card.png', b).then((r) => { if (r === 'saved') { ev.event('build_card_saved'); audio.good(); } else ui.toast("Couldn't save the card here. Take a screenshot instead."); }), 'image/png');
  };
  await new Promise((r) => (done.onclick = r));
  ev.event('mission_completed', { hints: g.hintsTotal, km: +g.km.toFixed(1) });
  ui.clearTray(); ui.hush(); kitList.remove(); labels.forEach((l) => l.remove());
  g.clockOn = false;
  const end = ui.customCard(h('div', { style: 'width:620px;text-align:center' },
    h('h2', { style: 'font-size:34px' }, 'Mission complete'),
    h('p', {}, 'Navnagar is safe. Your arm reaches, lifts and obeys.'),
    h('div', { class: 'choices' }, h('button', { class: 'choice', onclick: () => ev.export() }, 'Export evidence for my teacher'), h('button', { class: 'choice', onclick: () => { ev.reset(); } }, 'Play again'))));
  // The two people the arm was built for, alive on either side of the end card.
  const cast = [];
  if (A.sheet_anaya_wave) cast.push(ui.sprite(A.sheet_anaya_wave, { aspect: SHEET_ASPECT.anaya_wave, height: 430, style: 'left:70px;bottom:60px;z-index:3' }));
  if (A.sheet_vajra_flex) cast.push(ui.sprite(A.sheet_vajra_flex, { aspect: SHEET_ASPECT.vajra_flex, height: 540, style: 'right:50px;bottom:50px;z-index:3' }));
  cast.forEach((el, i) => { ui.cardLayer.append(el); gsap.fromTo(el, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.8, delay: 0.2 + i * 0.25, ease: 'power2.out' }); });
  audio.chime();
  await new Promise(() => {});
}
