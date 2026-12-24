import { Rig } from '../core/rig.js';
// S7–S9: moments at a joint (Mk3), servo signal to angle, joystick → Nano → servo and the medicine run (Mk4).
import * as THREE from 'three';
import gsap from 'gsap';
import { CONFIG, moment, servoAngle, SHEET_ASPECT } from '../config.js';
import { h } from '../core/ui.js';
import { wait, shuffle, ik, signal, block, ibeam, inhaler } from './common.js';
import { twinMoment, twinSignal } from './twin.js';
import { quiet, breathe } from '../core/beats.js';

// ---------------------------------------------------------------- S7 Lift the beam: Mk3
function meter(ui) {
  const fill = h('div', { style: 'position:absolute;left:0;right:0;bottom:0;height:0;background:#1FA898;transition:height .6s cubic-bezier(.2,.8,.2,1),background .3s' });
  const lim = h('div', { style: 'position:absolute;left:-6px;right:-6px;bottom:60%;border-top:3px dashed #23284A' });
  const val = h('div', { class: 'mono', style: 'font-size:26px' }, '0.0');
  const tag = h('div', { style: 'font-weight:800;font-size:13px;text-align:center;line-height:1.3' }, 'limit 18 N·cm');
  const el = h('div', { class: 'panelbox', style: 'position:absolute;left:24px;top:228px;width:150px;height:350px;flex-direction:column;justify-content:flex-start' },
    h('div', { style: 'font:600 13px Chakra;letter-spacing:.08em' }, 'MOMENT METER'),
    h('div', { style: 'position:relative;width:46px;flex:1;border:2px solid #23284A;border-radius:10px;overflow:hidden;background:rgba(35,40,74,.06)' }, fill, lim),
    val, h('div', { style: 'font-size:12px;color:#555a7e' }, 'N·cm'), tag);
  ui.cardLayer.append(el);
  return {
    el,
    set(m) {
      val.textContent = m.toFixed(1);
      fill.style.height = `${Math.min(100, (m / 30) * 100)}%`;
      const over = m >= CONFIG.rig.shoulderLimit;
      fill.style.background = over ? '#FFC83D' : '#1FA898';
      tag.innerHTML = over ? '<span class="tag warn">⚠ Over limit</span><br>limit 18 N·cm' : m ? '<span class="tag ok">✓ Lifts</span><br>limit 18 N·cm' : 'limit 18 N·cm';
    },
    remove() { el.remove(); },
  };
}

export async function s7(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  const load = ibeam(3.2, 2.2, 1.8);
  const LIM = CONFIG.rig.shoulderLimit, F = CONFIG.s7.load;
  await ui.transition(() => {
    g.clearSet();
    g.lab({ blur: 3 });
    g.setPlate(A.s7_rickshaw || A.lab, { blur: 3, dim: 0.12 });
    rig.setMode('mk4', 8);
    ui.setMk('Mk2', '3 degrees of freedom · jointed');
    g.set.add(load);
    g.measure({ cx: 9, cy: 5.8, span: 30 }, 0.01);   // low enough that the lower row of hang spots clears the tray
  });
  const M = meter(ui);
  const distPin = ui.pin('', () => rig.planeToWorld(0, -5.4));
  let L2 = 12, cm = 20, lifted = false;
  const pose = async (d, dur = 0.9, sag = 0) => {
    const s = ik(8, L2, d, -2) || { shoulder: 0, elbow: 0 };
    await rig.set({ shoulder: s.shoulder - sag, elbow: s.elbow, grip: 45 }, dur);
  };
  const follow = () => { const t = rig.tipWorld(); load.position.set(t.x, t.y - 1.7, t.z); stage.invalidate(); };
  gsap.ticker.add(follow);
  // One place sets the load: the distance label, the LCD and the meter always show the same number (review #16).
  const loadLcd = h('span', { class: 'mono' }, 'LOAD AT 20 cm');
  const setLoad = (d, dur = 0.5) => {
    cm = d; L2 = d > 20 ? 16 : 12; rig.setLengths(8, L2);
    distPin.set(`${d} cm from the shoulder`); distPin.el.style.marginLeft = `${d * 7}px`;
    loadLcd.textContent = `LOAD AT ${d} cm`;
    M.set(moment(F, d));
    return pose(d, dur);
  };
  // The meter sits beside the arm, so a change and its effect are seen together.
  const placeMeter = () => { const s = ui.toScreen(rig.shoulderWorld()); M.el.style.left = `${Math.max(24, s.x - 250)}px`; M.el.style.top = `${Math.max(150, s.y - 230)}px`; };

  // Your shoulder first (twin.js): what a moment is, on your own arm. Then the beam.
  M.el.style.visibility = 'hidden';
  await twinMoment(g, { first: true });
  // 1 · The problem: held 20 cm out, the arm strains and stalls; the meter goes red.
  await setLoad(20, 0.01);
  placeMeter(); M.el.style.visibility = '';
  const loadPin = ui.pin('I-beam · 1.2 N ↓', () => load.position.clone().add(new THREE.Vector3(4.2, -1.2, 0)));
  ui.nameCard('DRIVER', 'Trapped under a fallen I-beam', 3200);
  await ui.say('Driver', 'Arre, the beam! I can’t get out!');
  const stall = async (sag = 4) => {
    audio.buzz(); audio.groan(); rig.glow('shoulder', true, 0xff5a3a);
    rig.sparks(rig.shoulderWorld(), { color: 0xff7a3a, n: 50, size: 0.7, spread: 7 });
    stage.shake(0.3, 0.45);
    gsap.fromTo(M.el, { x: 0 }, { x: 6, duration: 0.05, yoyo: true, repeat: 9, clearProps: 'x' });
    await pose(cm, 0.4, sag); await wait(500); rig.glow('shoulder', false); await pose(cm, 0.5);
  };
  await stall();
  await ui.say('Meera', 'It’s too heavy held that far out.', { focus: [M.el, () => rig.shoulderWorld()] });
  const gl7 = ui.goal('Lift the beam off the driver', ['Pick an idea', 'Make two predictions', 'Move the load until the meter drops below the line', 'Say why it lifted']);

  // 2 · An idea, as pictures (no typing).
  const pic = (inner) => { const d = document.createElement('div'); d.innerHTML = `<svg viewBox="0 0 200 110" width="180" height="99" aria-hidden="true">${inner}</svg>`; return d.firstChild; };
  const choose = (title, sub, opts, { top = '58%', width = 640 } = {}) => new Promise((res) => {
    const btns = opts.map((o) => { const b = h('button', { class: `choice${o.svg ? ' pic' : ''}` }, o.svg ? pic(o.svg) : null, h('span', {}, o.label)); b.onclick = () => { audio.click(); res({ o, card, b }); }; return b; });
    const card = ui.customCard(h('div', { style: `width:${width}px` }, h('h2', {}, title), sub ? h('p', {}, sub) : null, h('div', { style: `display:grid;grid-template-columns:repeat(${opts.length},1fr);gap:12px;margin-top:14px` }, btns)));
    card.el.style.top = top;
  });
  const IDEAS = [
    { key: 'motor', label: 'A bigger motor', svg: '<circle cx="70" cy="60" r="36" fill="#2E3462"/><path d="M70 36 l-10 22 h12 l-7 22 l22 -30 h-12 l7 -14z" fill="#FFC83D"/><text x="120" y="66" font-family="Poppins" font-weight="800" font-size="22" fill="#23284A">+ +</text>' },
    { key: 'closer', label: 'Hold it closer', svg: '<circle cx="30" cy="40" r="8" fill="#23284A"/><line x1="30" y1="40" x2="180" y2="40" stroke="#23284A" stroke-width="7" stroke-linecap="round"/><rect x="72" y="52" width="34" height="18" fill="#F0644A"/><line x1="89" y1="40" x2="89" y2="52" stroke="#23284A" stroke-width="3"/><path d="M150 86 H100 M110 78 L100 86 L110 94" fill="none" stroke="#1FA898" stroke-width="5" stroke-linecap="round"/>' },
    { key: 'fast', label: 'Lift it faster', svg: '<circle cx="100" cy="58" r="38" fill="#fff" stroke="#23284A" stroke-width="5"/><line x1="100" y1="58" x2="100" y2="32" stroke="#23284A" stroke-width="5" stroke-linecap="round"/><line x1="100" y1="58" x2="122" y2="68" stroke="#F0644A" stroke-width="5" stroke-linecap="round"/><path d="M150 40 h30 M156 58 h24 M150 76 h30" stroke="#23284A" stroke-width="4" stroke-linecap="round"/>' },
  ];
  const WHY_NOT = {
    motor: 'All the kit’s motors are the same size. We have to make the job easier instead.',
    fast: 'Lifting faster doesn’t make the beam any lighter. The moment stays the same.',
  };
  while (true) {
    const { o, card } = await choose('What would help the motor lift the beam?', 'Pick one idea to test.', IDEAS);
    await card.close();
    ev.event('moment_idea', { idea: o.key });
    if (o.key === 'closer') break;
    audio.soft(); g.nudge.failed();
    if (o.key === 'fast') { const s = ik(8, 12, 20, -2) || { shoulder: 0, elbow: 0 }; await rig.set({ shoulder: s.shoulder + 6 }, 0.2); await stall(5); }
    await ui.say('Meera', WHY_NOT[o.key], { focus: M.el });
  }
  gl7.tick(0);
  await ui.say('Meera', 'Good idea. Before we try it, two quick predictions.', { focus: () => rig.tipWorld() });

  // 3 · Predict what happens, not the number (review #14): the meter does the maths.
  const p1 = await choose('If the beam hangs at 16 cm instead of 20 cm, will the moment go up or down?', null, [{ key: 'up', label: '⬆ Up' }, { key: 'down', label: '⬇ Down' }], { width: 560 });
  await p1.card.close();
  const p2 = await choose('At 16 cm, will the motor be able to lift it?', 'Its limit is 18 N·cm.', [{ key: 'yes', label: 'Yes, it lifts' }, { key: 'no', label: 'No, still too much' }], { width: 560 });
  await p2.card.close();
  ev.event('moment_predicted', { direction: p1.o.key, lifts16: p2.o.key, correct: p1.o.key === 'down' && p2.o.key === 'no' });
  // Test the prediction at 16 cm.
  await setLoad(16, 0.8);
  await stall(3);
  ui.toast(`At 16 cm: ${moment(F, 16)} N·cm. Down from ${moment(F, 20)}, but still over ${LIM}.`, 3600);
  await ui.say('Meera', p1.o.key === 'down' && p2.o.key === 'no' ? 'You called both. Down, but still over the limit.' : 'Closer made it smaller, but still over the limit.', { focus: M.el });
  gl7.tick(1);

  // 4 · Find the distance that works: drag the hang point (or tap a distance), the meter updates live,
  //     and the arm lifts as soon as the moment is under the line.
  await ui.say('Meera', 'The motor can only handle 18 newton-centimetres. Choose where to hang the beam so the meter drops below the line.', { focus: [M.el, () => rig.tipWorld()] });
  const marks = CONFIG.s7.spots.slice().sort((a, b) => a - b);   // 10, 14, 16, 20, 24
  const spots = marks.map((d) => {
    const low = d === 14 || d === 20;   // two rows, so labels 2 cm apart never overlap
    const b = h('button', { class: 'spot' + (d === 24 ? ' ext' : '') + (low ? ' low' : ''), 'aria-label': d === 24 ? 'Hang the load 24 cm out, on a longer arm' : `Hang the load ${d} cm from the shoulder` }, d === 20 ? '20 cm (now)' : d === 24 ? '24 cm (longer arm)' : `${d} cm`);
    b.onclick = () => { audio.click(); tryAt(d); };
    ui.pins.append(b);
    const p = { el: b, getWorld: () => rig.planeToWorld(d, low ? -7.4 : -5.6), center: true };
    ui.pinned.push(p);
    return { b, d, p };
  });
  const grab = h('button', { class: 'grab', 'aria-label': 'Hang point: drag along the arm, or use the arrow keys' }, h('span', {}, 'DRAG'));
  ui.pins.append(grab);
  const grabPin = { el: grab, getWorld: () => rig.tipWorld(), center: true };
  ui.pinned.push(grabPin);
  ui.setTray(h('div', { class: 'panelbox' }, h('b', { style: 'white-space:nowrap' }, 'Pick a spot on the arm to hang the beam. Get the meter below the line.'), loadLcd));
  const app = document.querySelector('#app');
  let dragging = false, settleT = null, attempts = 0;
  const solved = signal();
  const settle = async () => {
    if (lifted) return;
    attempts++;
    const m = moment(F, cm);
    ui.addLog(`S7 · ${cm} cm`, `${m} N·cm ${m < LIM ? 'lifts' : 'stalls'}.`, m < LIM ? 'ok' : 'warn');
    ev.event('moment_test', { cm, moment: m, attempts });
    if (m < LIM) { lifted = true; return solved.resolve(); }
    await stall(cm === 24 ? 8 : 4);
    if (cm === 24) await ui.say('Meera', 'Longer arm, bigger moment.', { focus: M.el });
    else ui.toast('Still over the limit. Try hanging it closer to the shoulder.', 2600);
    if (await g.fail()) { await setLoad(14, 0.8); lifted = true; solved.resolve(); }
  };
  const tryAt = (d) => { if (lifted) return; d = Math.max(10, Math.min(24, Math.round(d))); if (d === cm) return; setLoad(d, 0.35); spots.forEach((s) => s.b.classList.toggle('sel', s.d === d)); clearTimeout(settleT); if (!dragging) settleT = setTimeout(settle, 450); };
  grab.addEventListener('pointerdown', (e) => { if (lifted) return; dragging = true; grab.setPointerCapture(e.pointerId); grab.classList.add('on'); });
  grab.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const r = app.getBoundingClientRect(), k = app.offsetWidth / r.width, px = (e.clientX - r.left) * k;
    const S = ui.toScreen(rig.shoulderWorld()), E = ui.toScreen(rig.planeToWorld(24, -2));
    tryAt(((px - S.x) / (E.x - S.x)) * 24);
  });
  const endDrag = () => { if (!dragging) return; dragging = false; grab.classList.remove('on'); clearTimeout(settleT); settleT = setTimeout(settle, 250); };
  grab.addEventListener('pointerup', endDrag); grab.addEventListener('pointercancel', endDrag);
  grab.addEventListener('keydown', (e) => { const d = ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : 0; if (d) { e.preventDefault(); tryAt(cm + d); } });
  const nd7 = g.nudge.expect(grab, { gesture: 'drag', dx: -90, label: 'Drag the hang point along the arm' });
  setTimeout(() => grab.isConnected && ui.coach(grab, { key: 's7grab', gesture: 'drag', dx: -90, r: 46, text: 'Drag the hang point along the arm. Watch the meter.' }), 600);
  g.setHints([
    { text: 'Is the meter above or below the dashed limit line?' },
    { text: 'Force stays 1.2 N. Only the distance can change. Which way makes it smaller?' },
    { text: 'Try 14 cm from the shoulder.', show: () => spots.find((s) => s.d === 14).b.classList.add('next') },
  ], async () => { await setLoad(14, 0.8); lifted = true; solved.resolve(); });
  await solved;
  nd7.done();
  g.clearHints();
  // Lift!
  spots.forEach((sp) => { sp.b.disabled = true; gsap.to(sp.b, { opacity: 0, duration: 0.3, onComplete: () => sp.b.remove() }); ui.pinned = ui.pinned.filter((q) => q !== sp.p); });
  grab.remove(); ui.pinned = ui.pinned.filter((q) => q !== grabPin);
  audio.good();
  const s = ik(8, 12, cm, -2);
  await rig.set({ shoulder: s.shoulder + 14 }, 1.0);
  ui.toast('The beam rises. The driver crawls out.', 2800);
  audio.crowd(); rig.sparks(rig.tipWorld(), { color: 0x5fe0cf, n: 50, size: 0.7 });
  ev.event('moment_fixed', { cm, attempts });
  gl7.tick(2);
  ui.clearTray();

  // 5 · The idea in one line and a picture, then the numbers as a recap (not something to work out).
  const recap = ui.customCard(h('div', { style: 'width:600px' },
    h('p', { style: 'font:800 22px/1.35 Poppins;margin:0 0 10px' }, 'Holding the load closer to the shoulder makes it easier for the motor.'),
    pic('<circle cx="24" cy="50" r="8" fill="#23284A"/><line x1="24" y1="50" x2="190" y2="50" stroke="#23284A" stroke-width="6" stroke-linecap="round"/><rect x="56" y="62" width="30" height="16" fill="#1FA898"/><line x1="71" y1="50" x2="71" y2="62" stroke="#23284A" stroke-width="3"/><rect x="150" y="62" width="30" height="16" fill="#F0644A" opacity=".45"/><line x1="165" y1="50" x2="165" y2="62" stroke="#23284A" stroke-width="3" opacity=".45"/><text x="40" y="100" font-family="Poppins" font-weight="800" font-size="14" fill="#128a7c">close: easy</text><text x="130" y="100" font-family="Poppins" font-weight="800" font-size="14" fill="#c2410c">far: hard</text>'),
    h('div', { class: 'mono', style: 'display:grid;gap:4px;font-size:17px;margin-top:8px' },
      h('div', {}, `${F} N × 16 cm = ${moment(F, 16)} N·cm · over ${LIM}: stalls`),
      h('div', {}, `${F} N × ${cm} cm = ${moment(F, cm)} N·cm · under ${LIM}: lifts`))), { read: false });
  recap.el.style.top = '63%';   // under the dialogue; 600 px fits between the meter and the design log
  await ui.say('Meera', 'Holding the load closer to the shoulder makes it easier for the motor.', { focus: recap.el });
  await wait(2600);
  await recap.close();

  // 6 · Why did it lift? A picture choice instead of a sentence with drop-downs.
  const WHY = [
    { key: 'closer', label: 'The load was closer to the shoulder', svg: '<circle cx="24" cy="50" r="8" fill="#23284A"/><line x1="24" y1="50" x2="180" y2="50" stroke="#23284A" stroke-width="6" stroke-linecap="round"/><rect x="60" y="62" width="30" height="16" fill="#1FA898"/><path d="M150 90 H96 M106 82 L96 90 L106 98" fill="none" stroke="#1FA898" stroke-width="5" stroke-linecap="round"/>' },
    { key: 'stronger', label: 'The motor got stronger', svg: '<circle cx="100" cy="55" r="34" fill="#2E3462"/><path d="M100 32 l-10 22 h12 l-7 22 l22 -30 h-12 l7 -14z" fill="#FFC83D"/>' },
    { key: 'lighter', label: 'The beam got lighter', svg: '<rect x="50" y="40" width="100" height="26" fill="#C9CED8" stroke="#23284A" stroke-width="3"/><path d="M100 96 V74 M90 84 L100 74 L110 84" fill="none" stroke="#1FA898" stroke-width="5" stroke-linecap="round"/>' },
  ];
  while (true) {
    const { o, card } = await choose('Why did it lift?', null, shuffle(WHY));
    if (o.key === 'closer') { await card.close(); break; }
    audio.soft(); g.nudge.failed(); ui.toast(o.key === 'stronger' ? 'Same motor, same 18 N·cm limit.' : 'Same beam: 1.2 N the whole time.', 2400);
    await card.close();
  }
  ev.event('moment_said', { answer: 'closer' });
  gl7.tick(3);
  gsap.ticker.remove(follow);
  M.remove(); distPin.remove(); loadPin.remove();
  await g.ceremony('shoulder');
  await ui.levelUp('Mk3');
  ui.setMk('Mk3', '3 degrees of freedom · strong');
  await ui.say('Vajrabahu', 'Closer to the shoulder... of course.');
  g.set.remove(load);
}
export function _formula(ui) { return ui; }

// ---------------------------------------------------------------- S8 Signal to angle (2D)
// Degrees only (review #17, #18): the controller tells each motor which angle to turn to, and a servo holds it.
// No pulse lengths or milliseconds on screen. Two story steps, one at a time: turn the base to face Anaya,
// then find the gripper's safe close on a cloth doll (too loose it slips, too tight it squeezes, 45° holds).
export async function s8(g) {
  const { ui, ev, audio, A } = g;
  await ui.transition(() => {
    g.clearSet();
    ui.setMk('Mk3', '3 degrees of freedom · strong');
    return g.backdrop();
  });
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  // The base seen from above: the needle is the arm; Anaya stands at 0°.
  const dial = svg('svg', { width: 405, height: 300, viewBox: '0 0 460 340', role: 'img', 'aria-label': 'The arm seen from above, on a dial from 0 to 180 degrees' });
  dial.append(svg('path', { d: 'M60 250 A170 170 0 0 1 400 250', fill: 'none', stroke: '#23284A', 'stroke-width': 4 }));
  [0, 45, 90, 135, 180].forEach((d) => {
    const a = Math.PI - (d * Math.PI) / 180, x = 230 + 170 * Math.cos(a), y = 250 - 170 * Math.sin(a), x2 = 230 + 150 * Math.cos(a), y2 = 250 - 150 * Math.sin(a);
    dial.append(svg('line', { x1: x, y1: y, x2, y2, stroke: '#23284A', 'stroke-width': 4 }));
    const t = svg('text', { x: 230 + 195 * Math.cos(a), y: 255 - 195 * Math.sin(a), 'text-anchor': 'middle', 'font-family': 'Mono', 'font-size': 18, fill: '#23284A' }); t.textContent = `${d}°`; dial.append(t);
  });
  const anaya = svg('g', { opacity: 0 });
  const halo = svg('circle', { cx: 40, cy: 300, r: 30, fill: '#3ddc84', opacity: 0 });
  anaya.append(halo);
  if (A.anaya_34) anaya.append(svg('image', { href: A.anaya_34, x: 22, y: 262, width: 36, height: 76 }));
  const aLbl = svg('text', { x: 40, y: 258, 'text-anchor': 'middle', 'font-family': 'Poppins', 'font-weight': 800, 'font-size': 15, fill: '#23284A' }); aLbl.textContent = 'Anaya'; anaya.append(aLbl);
  const body = svg('rect', { x: 130, y: 250, width: 200, height: 70, rx: 12, fill: '#2E3462' });
  const needle = svg('g', {});
  needle.append(svg('line', { x1: 230, y1: 250, x2: 90, y2: 250, stroke: '#23284A', 'stroke-width': 22, 'stroke-linecap': 'round' }), svg('line', { x1: 230, y1: 250, x2: 90, y2: 250, stroke: '#FFF8EC', 'stroke-width': 12, 'stroke-linecap': 'round' }), svg('circle', { cx: 230, cy: 250, r: 18, fill: '#1FA898', stroke: '#23284A', 'stroke-width': 4 }));
  needle.style.cursor = 'grab';
  dial.append(anaya, body, needle);
  // Grip test: two steel jaws and a cloth doll. Too loose it slips, too tight it squeezes (red), 45° holds.
  const grip = (() => {
    const W = 470, H = 160, cx = 235, cy = 82;
    const el = svg('svg', { width: '100%', height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Grip test with a cloth doll', style: 'overflow:hidden;border-radius:12px' });
    el.append(svg('rect', { x: 0, y: 0, width: W, height: H, rx: 12, fill: '#1B1F3B' }), svg('line', { x1: 20, y1: 146, x2: W - 20, y2: 146, stroke: '#3A3F6B', 'stroke-width': 3 }));
    const warn = svg('rect', { x: 0, y: 0, width: W, height: H, rx: 12, fill: 'none', stroke: '#F0644A', 'stroke-width': 8, opacity: 0 }); 
    const doll = svg('g', {});
    doll.append(
      svg('ellipse', { cx: 0, cy: 14, rx: 34, ry: 40, fill: '#E86A9A', stroke: '#23284A', 'stroke-width': 3 }),
      svg('path', { d: 'M-34 30 h68', stroke: '#fff', 'stroke-width': 4, 'stroke-dasharray': '4 6' }),
      svg('circle', { cx: 0, cy: -34, r: 22, fill: '#F6C9A0', stroke: '#23284A', 'stroke-width': 3 }),
      svg('path', { d: 'M-22 -40 q22 -26 44 0', fill: '#5A3A2A' }),
      svg('circle', { cx: -7, cy: -34, r: 2.6, fill: '#23284A' }), svg('circle', { cx: 7, cy: -34, r: 2.6, fill: '#23284A' }),
      svg('path', { d: 'M-6 -25 q6 5 12 0', fill: 'none', stroke: '#23284A', 'stroke-width': 2, 'stroke-linecap': 'round' }));
    el.append(doll, warn);
    const jaw = (s) => { const g = svg('g', {}); g.append(svg('rect', { x: s < 0 ? -150 : 0, y: -36, width: 150, height: 72, rx: 12, fill: '#C9CED8' }), svg('rect', { x: s < 0 ? -18 : 0, y: -36, width: 18, height: 72, rx: 6, fill: '#F0644A' })); el.append(g); return g; };
    const L = jaw(-1), Rj = jaw(1);
    const st = { off: 150, sx: 1, my: 0, rot: 0 };
    const draw = () => {
      L.setAttribute('transform', `translate(${cx - st.off} ${cy + 10})`); Rj.setAttribute('transform', `translate(${cx + st.off} ${cy + 10})`);
      doll.setAttribute('transform', `translate(${cx} ${cy + st.my}) rotate(${st.rot}) scale(${st.sx} ${1 + (1 - st.sx) * 0.5})`);
    };
    const reset = (fresh = true) => {
      gsap.killTweensOf(st); Object.assign(st, { off: 150, sx: 1, my: fresh ? -150 : 0, rot: 0 }); warn.setAttribute('opacity', 0); draw();
      return fresh ? gsap.to(st, { my: 0, duration: 0.6, ease: 'bounce.out', onUpdate: draw }) : null;
    };
    // Contact is real (Prady, 24 Dec: the jaws sank into the doll): a jaw's pad stops at the doll's side (half-width
    // D). Below 45° the jaws stop just short of it and it slips; at 45° they meet it; tighter, the doll is squeezed
    // to exactly the gap between the pads, never overlapped.
    const D = 34;
    const offFor = (a) => (a < 45 ? 150 - (150 - (D + 7)) * (a / 45) : a === 45 ? D : Math.max(D * 0.55, D - (a - 45) * 0.9));
    const close = async (a) => {
      await gsap.to(st, { off: offFor(a), sx: Math.min(1, offFor(a) / D), duration: 0.45, ease: 'power2.in', onUpdate: draw });
      if (a < 45) { await gsap.to(st, { my: 150, rot: 40, duration: 0.55, ease: 'power2.in', onUpdate: draw }); audio.thud(); return 'slip'; }
      if (a > 45) { audio.buzz(); await gsap.fromTo(warn, { attr: { opacity: 1 } }, { attr: { opacity: 0.2 }, duration: 0.25, yoyo: true, repeat: 3 }); return 'squeeze'; }
      await gsap.to(st, { my: -18, duration: 0.5, ease: 'back.out(2)', onUpdate: draw });   // firm: lift it
      return 'hold';
    };
    el.style.display = 'none';
    draw();
    return { el, close, reset, show: () => { el.style.display = ''; reset(true); } };
  })();
  // Every grip tried, side by side (Draft 13): too loose | holds | too tight, filled in as the student tests.
  const gripCells = ['TOO LOOSE', 'HOLDS', 'TOO TIGHT'].map((t, i) => h('div', { class: `grip-cell c${i}` }, h('b', {}, t), h('span', {}, '—')));
  const gripRes = h('div', { class: 'grip-res', style: 'display:none' }, gripCells);
  const gripMark = (r, a) => {
    const i = r === 'slip' ? 0 : r === 'hold' ? 1 : 2;
    gripCells[i].lastChild.textContent = `${a}°: ${['slips out', 'holds her ✓', 'squeezes'][i]}`;
    gripCells[i].classList.add('got');
    gsap.fromTo(gripCells[i], { scale: 1.08 }, { scale: 1, duration: 0.4, ease: 'back.out(2)' });
  };
  const angleLbl = h('div', { class: 'mono', style: 'font-size:26px;text-align:center' }, '0°');
  // The signal idea in degrees only (review #17): each signal names an angle; the motor turns there and holds.
  const mini = (deg) => { const d = document.createElement('div'); const a = (180 - deg) * Math.PI / 180, x = 40 + 30 * Math.cos(a), y = 40 - 30 * Math.sin(a);
    d.innerHTML = `<svg viewBox="0 0 80 46" width="80" height="46" aria-hidden="true"><path d="M8 40 A32 32 0 0 1 72 40" fill="none" stroke="#9AAEDD" stroke-width="3"/><line x1="40" y1="40" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#FFC83D" stroke-width="5" stroke-linecap="round"/><circle cx="40" cy="40" r="4" fill="#FFF8EC"/></svg>`; return d.firstChild; };
  const sigRow = (deg) => h('div', { style: 'display:flex;align-items:center;gap:10px' }, h('span', { class: 'tag', style: 'font:800 15px Poppins' }, `“turn to ${deg}°”`), h('b', {}, '→'), mini(deg));
  const sigPic = h('div', { style: 'background:#1B1F3B;border-radius:14px;padding:12px 14px;color:#FFF8EC' },
    h('b', { style: 'font:600 15px Chakra;letter-spacing:.08em;color:#FFC83D' }, 'THE CONTROLLER’S SIGNAL'),
    h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:8px;font-size:16px' }, sigRow(30), sigRow(120)),
    h('div', { style: 'font-size:15px;margin-top:6px;color:#c9cbe0' }, 'Each signal names an angle. The motor turns there and holds it.'));
  const task = h('div', { style: 'font-size:19px;line-height:1.5;background:#FFF1C9;border-left:6px solid #FFC83D;border-radius:10px;padding:10px 14px' });
  const dialNote = h('div', { style: 'text-align:center;font:800 18px Poppins;color:#c2410c;min-height:26px' }, '');
  const panel = h('div', { class: 'card', style: 'width:1080px;max-width:none;display:grid;grid-template-columns:480px minmax(0,1fr);gap:24px;align-items:start' },
    h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, dial, angleLbl, dialNote, gripRes),   // results under the dial: the card keeps its height (the tray sits just below it)
    h('div', { style: 'display:flex;flex-direction:column;gap:14px' }, sigPic, task, grip.el));
  [sigPic, task].forEach((e) => (e.style.visibility = 'hidden'));
  const reveal = (...els) => els.forEach((e) => { e.style.visibility = ''; gsap.fromTo(e, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.45 }); });
  ui.cardLayer.append(panel);
  gsap.set(needle, { svgOrigin: '230 250', rotation: 0 });
  panel.style.top = '384px';
  gsap.fromTo(panel, { opacity: 0, y: 20, xPercent: -50, yPercent: -50 }, { opacity: 1, y: 0, xPercent: -50, yPercent: -50, duration: 0.5 });
  let cur = 0;
  const setNeedle = (deg, dur = 0.35) => { cur = deg; angleLbl.textContent = `${Math.round(deg)}°`; return gsap.to(needle, { rotation: deg, duration: dur, ease: 'power2.out', onUpdate: () => audio.whirr(1) }); };
  // Optional nudge: drag the horn, it pushes back.
  let nudged = false;
  needle.addEventListener('pointerdown', () => {
    const r = dial.getBoundingClientRect();
    const mv = (ev2) => { const a = Math.atan2(r.top + (250 / 340) * r.height - ev2.clientY, (230 / 460) * r.width + r.left - ev2.clientX); gsap.set(needle, { rotation: Math.max(0, Math.min(180, (a * 180) / Math.PI)) }); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); gsap.to(needle, { rotation: cur, duration: 0.9, ease: 'elastic.out(1,0.35)' }); if (!nudged) { nudged = true; ev.event('servo_nudged_unprompted'); ui.toast('Same signal, same angle. It pushes back.'); } };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  });

  // See it first: without a servo, a joint set to 90° slowly sags.
  await setNeedle(90, 0.6);
  dialNote.textContent = 'An ordinary motor: it drifts…';
  await gsap.to(needle, { rotation: 58, duration: 2.6, ease: 'sine.in', onUpdate: () => { angleLbl.textContent = `${Math.round(gsap.getProperty(needle, 'rotation'))}°`; } });
  await ui.say('Meera', 'Mk3 lifts, but the joints drift. Each joint needs a servo that holds an exact angle.', { focus: dial });
  dialNote.textContent = '';
  await ui.say('Meera', 'Mk3 has all its joints. Now we tell each motor how far to turn, so Vajrabahu can pick Anaya up safely.', { focus: dial });
  reveal(sigPic);
  await ui.say('Meera', 'The controller sends each motor a signal that says which angle to turn to.', { focus: sigPic });
  await setNeedle(90, 0.8);
  await gsap.to(needle, { rotation: 112, duration: 0.3 }); await gsap.to(needle, { rotation: 90, duration: 0.9, ease: 'elastic.out(1,0.35)' });
  await ui.say('Meera', 'Same signal, same angle. It holds.', { focus: dial });

  // One task at a time: a degree slider, live on the dial, then a clear success state.
  const angle = g.slider('Angle', { min: 0, max: 180, step: 15, value: 90, keys: 'arrowleft/arrowright', onInput: (v) => { if (mode === 'base') { setNeedle(v); clearTimeout(baseT); baseT = setTimeout(() => baseCheck && baseCheck(v), 500); } else { grip.previewAngle = v; angleLbl.textContent = `${v}°`; } } });
  let mode = 'base', baseT = null, baseCheck = null;
  const closeBtn = h('button', { class: 'btn' }, 'Close the hand');
  // 1 · Base: turn to face her.
  task.innerHTML = '<b>1.</b> Turn the <b>base</b> until the arm faces Anaya.';
  reveal(task);
  gsap.to(anaya, { opacity: 1, duration: 0.5 });
  await ui.say('Vajrabahu', 'First, I need to turn to face her.', { focus: [dial, task] });
  ui.setTray(h('div', { class: 'panelbox coach' }, angle.el));
  angle.input.addEventListener('input', () => angle.el.closest('.panelbox')?.classList.remove('coach'), { once: true });
  const nd8 = g.nudge.expect(angle.el, { gesture: 'slide', dx: -90, label: 'Slide the angle until the arm faces Anaya' });
  const gl8 = ui.goal('Tell each motor its angle', ['Turn the base to face Anaya', 'Find the gripper’s safe close']);
  let bTries = 0;
  g.setHints([{ text: 'Where is Anaya on the dial?' }, { text: 'She is at the 0° mark. Slide the angle all the way down.' }, { text: 'Watch the arm turn to 0°.', show: async () => { angle.set(0); await setNeedle(0, 0.6); } }],
    async () => { angle.set(0); await setNeedle(0, 0.6); baseCheck && baseCheck(0); });
  await new Promise((res) => { baseCheck = (v) => { bTries++; if (v === 0) { baseCheck = null; res(); } else if (bTries % 3 === 0) ui.toast('Not facing her yet. Where on the dial does she stand?', 2200); }; });
  gsap.to(halo, { attr: { opacity: 0.6 }, duration: 0.4, yoyo: true, repeat: 3 });
  audio.good(); gl8.tick(0);
  ev.event('servo_angle_set', { joint: 'base', angle: 0, attempts: bTries });
  ui.addLog('S8 · base', 'Turned to 0°: facing Anaya. The servo holds it there.', 'ok', false);   // no peek: the card fills the width
  await ui.say('Meera', '0° points the arm straight at her, and the motor holds it there.', { focus: dial });

  // 2 · Gripper: find the safe close yourself.
  mode = 'gripper';
  angle.set(0); angleLbl.textContent = '0°'; dialNote.textContent = 'Now the hand: its closing angle';
  grip.show(); gripRes.style.display = '';
  task.innerHTML = '<b>2.</b> Close the <b>hand</b> on the doll. Not too loose, not too tight.';
  await ui.say('Vajrabahu', 'Now I close my hand around her. Not too loose, not too tight.', { focus: [grip.el, task] });
  ui.setTray(h('div', { class: 'panelbox' }, angle.el), closeBtn);
  ui.tray.style.left = 'calc(50% + 270px)';   // under the doll, so the console leaves the result strip under the dial in view
  let gTries = 0, lastA = +angle.input.value;
  nd8.done();
  const nd8b = g.nudge.expect(null, { step: () => (+angle.input.value === lastA
    ? { target: angle.el, gesture: 'slide', dx: 70, label: 'Set how far the hand closes' }
    : { target: closeBtn, gesture: 'tap', label: 'Close the hand' }) });
  g.setHints([{ text: 'Too loose and it slips. Too tight and it squeezes. Try between.' }, { text: 'It slipped at 30° and squeezed at 60°. What is halfway?' }, { text: 'Watch: 45° holds it firmly.', show: async () => { angle.set(45); grip.previewAngle = 45; } }],
    async () => { angle.set(45); grip.previewAngle = 45; closeBtn.click(); });
  while (true) {
    await new Promise((r) => (closeBtn.onclick = r));
    gTries++;
    const a = +angle.input.value; lastA = a;
    const r = await grip.close(a);
    gripMark(r, a);
    if (r === 'hold') break;
    audio.soft();
    await wait(700); grip.reset(true);
    if (await g.fail()) { angle.set(45); }
  }
  nd8b.done(); audio.good(); gl8.tick(1);
  ev.event('servo_angle_set', { joint: 'gripper', angle: 45, attempts: gTries });
  ui.addLog('S8 · gripper', 'Safe close found: 45° holds without squeezing.', 'ok', false);
  await ui.say('Meera', '45° holds her firmly without hurting her.', { focus: grip.el });
  await wait(600);
  ui.clearTray(); ui.tray.style.left = '';
  await gsap.to(panel, { opacity: 0, duration: 0.4 }); panel.remove();
}

// ---------------------------------------------------------------- S9 Wire, map, drive: Mk4
// One story goal (review #24): when Vajrabahu pushes the stick, his arm moves. Your own chain first, then
// the real parts as pictures, the order, wiring as watch → with help → alone, a picture map, and a run that
// stays in the story: Anaya's inhaler into her hands. No raw joystick numbers, thresholds or pulse lengths.
const PICK = { x: 11.0, y: -4.8 };  // 12 cm from the shoulder: the inhaler on the low shelf
const DROP = { x: 14.6, y: 6.5 };   // 16 cm from the shoulder: Anaya's hands, over the stall counter
const AXN = { 'L-X': 'Left ↔', 'L-Y': 'Left ↕', 'R-X': 'Right ↔', 'R-Y': 'Right ↕' };
const KEYS = { 'L-X': ['a', 'd'], 'L-Y': ['s', 'w'], 'R-X': ['arrowleft', 'arrowright'], 'R-Y': ['arrowdown', 'arrowup'] };
const KEYTXT = { a: 'A', d: 'D', s: 'S', w: 'W', arrowleft: '←', arrowright: '→', arrowdown: '↓', arrowup: '↑' };
const VERB = { base: 'turn the base', shoulder: 'raise and lower the shoulder', elbow: 'bend and straighten the elbow', gripper: 'open and close the hand' };
const keyLabel = (a, j) => { const [dn, up] = KEYS[a]; return j === 'gripper' ? `${KEYTXT[up]} close · ${KEYTXT[dn]} open` : `${KEYTXT[dn]} / ${KEYTXT[up]}`; };
const partImg = (A, k, hgt = 90) => (A[k] ? h('img', { src: A[k], alt: '', style: `height:${hgt}px;width:auto;display:block;margin:0 auto 6px` }) : null);

// The parts, one picture each, as Meera names them (review #20).
async function meetParts(g) {
  const { ui, A } = g;
  const P = [['part_joystick', 'Joystick', 'Joystick: you push it to give a direction.'], ['part_nano', 'Nano', 'Nano: the small computer that decides.'], ['part_servo', 'Servo', 'Servo: the motor that turns to an angle.']];
  const cards = P.map(([k, n]) => h('div', { class: 'part-card', style: 'opacity:0' }, partImg(A, k, 150), h('b', {}, n)));
  const row = h('div', { class: 'parts-row' }, cards);
  ui.overlay.append(row);
  const show = (i) => gsap.fromTo(cards[i], { y: 24, opacity: 0, scale: 0.9 }, { y: 0, opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.8)' });
  const said = ui.say('Meera', 'Last job: connect his hand to yours. Joystick, Nano, servo.', { focus: row });
  [3250, 4150, 4650].forEach((t, i) => setTimeout(() => show(i), t));   // on the words, as she says them
  await said; await wait(300);
  cards.forEach((c) => gsap.set(c, { opacity: 1 }));
  // What each part does, written under its picture one at a time (read, not spoken).
  for (let i = 0; i < 3; i++) {
    const sub = h('span', {}, P[i][2].split(': ')[1]); cards[i].append(sub);
    gsap.fromTo(sub, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.3 });
    ui.spot(cards[i]);
    await wait(2600);
  }
  ui.spot(null);
  await wait(400);
  await gsap.to(row, { opacity: 0, y: -10, duration: 0.35 }); row.remove();
}

// A quick check between stages (review #24): one question, three pictures, explained on a wrong pick.
async function quickCheck(g, q, opts) {
  const { ui, audio, ev } = g;
  let tries = 0;
  ui.goal('Quick check', ['Tap the right picture']);
  await new Promise((res) => {
    const btns = opts.map((o) => { const b = h('button', { class: 'choice pic' }, partImg(g.A, o.img, 80), h('span', {}, o.label)); b.onclick = () => { audio.click(); tries++; if (o.ok) { audio.good(); ui.burst(); setTimeout(() => card.close().then(res), 500); } else { audio.soft(); g.nudge.failed(); ui.toast(o.why, 2600); b.disabled = true; } }; return b; });
    const card = ui.customCard(h('div', { style: 'width:620px' }, h('h2', {}, 'Quick check'), h('p', {}, q), h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:12px' }, btns)));
  });
  ev.event('quick_check', { q, tries });
}

// B · wiring as I do → we do → you do (review #21). Rows line up across the board: a joint's two wires
// stay in its row. A pins (teal) are where the Nano listens; D pins (orange) are where it talks.
async function wireStep(g) {
  const { ui, ev, audio } = g;
  const ROW = [72, 122, 172, 222];
  const JOINTS = [['base', 'LX', 'A0', 'D3', 'Base'], ['shoulder', 'LY', 'A1', 'D5', 'Shoulder'], ['elbow', 'RX', 'A2', 'D6', 'Elbow'], ['gripper', 'RY', 'A3', 'D9', 'Gripper']];
  const PINS = {};
  JOINTS.forEach(([, st, a, d, sv], i) => { PINS[st] = [132, ROW[i]]; PINS[a] = [312, ROW[i]]; PINS[d] = [488, ROW[i]]; PINS[sv] = [664, ROW[i]]; });
  const SIDE = (k) => (/^[LR]/.test(k) ? 'stick' : /^A\d/.test(k) ? 'A' : /^D\d/.test(k) ? 'D' : 'servo');
  const ROWOF = (k) => ROW.indexOf(PINS[k][1]);
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const board = sv('svg', { width: 820, height: 262, viewBox: '0 0 820 262' });
  board.append(sv('rect', { x: 20, y: 40, width: 128, height: 210, rx: 14, fill: '#2E3462' }), sv('rect', { x: 292, y: 40, width: 216, height: 210, rx: 10, fill: '#1F6E8C' }), sv('rect', { x: 646, y: 40, width: 164, height: 210, rx: 14, fill: '#2E3462' }));
  const lab = (x, y, t, c = '#FFF8EC', anchor = 'middle', size = 14) => { const e = sv('text', { x, y, 'font-family': 'Mono', 'font-size': size, fill: c, 'text-anchor': anchor }); e.textContent = t; board.append(e); return e; };
  lab(84, 28, 'JOYSTICKS', '#23284A'); lab(400, 28, 'NANO', '#23284A'); lab(728, 28, 'SERVOS', '#23284A');
  lab(350, 245, 'LISTENS', '#7ff0e2', 'middle', 11); lab(452, 245, 'TALKS', '#ffc27a', 'middle', 11);
  // Inside the Nano its program joins each A pin to the D pin in the same row (faint).
  JOINTS.forEach((J, i) => board.append(sv('line', { x1: PINS[J[2]][0] + 14, y1: ROW[i], x2: PINS[J[3]][0] - 14, y2: ROW[i], stroke: 'rgba(255,255,255,.18)', 'stroke-width': 2, 'stroke-dasharray': '4 5' })));
  const wires = sv('g', {}); board.append(wires);
  const pinEls = {}, horns = {};
  const NAME = { LX: 'L-X ↔', LY: 'L-Y ↕', RX: 'R-X ↔', RY: 'R-Y ↕' };
  for (const [k, [x, y]] of Object.entries(PINS)) {
    const side = SIDE(k), teal = side === 'stick' || side === 'A';
    const c = sv('circle', { cx: x, cy: y, r: 11, fill: teal ? '#3fd6c4' : '#F2A33A', stroke: '#23284A', 'stroke-width': 3, style: 'cursor:pointer' });
    board.append(c); pinEls[k] = c;
    if (side === 'stick') lab(x - 18, y + 5, NAME[k], '#FFF8EC', 'end');
    else if (side === 'A') lab(x + 18, y + 5, k, '#FFF8EC', 'start');
    else if (side === 'D') lab(x - 18, y + 5, k, '#FFF8EC', 'end');
    else { lab(x + 18, y + 5, k, '#FFF8EC', 'start'); const hg = sv('g', {}); hg.append(sv('circle', { cx: 790, cy: y, r: 6, fill: '#C9CED8' }), sv('rect', { x: 788, y: y - 16, width: 4, height: 16, rx: 2, fill: '#FFF8EC' })); board.append(hg); horns[k] = hg; gsap.set(hg, { svgOrigin: `790 ${y}` }); }
  }
  const wire = (a, b, color = '#1FA898', slow = 0) => {
    const [x1, y1] = PINS[a], [x2, y2] = PINS[b];
    const p = sv('path', { d: `M${x1} ${y1} C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`, stroke: color, 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round' });
    wires.append(p);
    if (slow) { const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; gsap.to(p.style, { strokeDashoffset: 0, duration: slow, ease: 'power1.inOut' }); }
    return p;
  };
  const spark = (k) => { const [x, y] = PINS[k], f = sv('circle', { cx: x, cy: y, r: 6, fill: '#fff6d8' }); board.append(f); gsap.fromTo(f, { attr: { r: 4 }, opacity: 1 }, { attr: { r: 22 }, opacity: 0, duration: 0.4, onComplete: () => f.remove() }); audio.snap(); };
  // Test a joint: a dot runs stick → A pin → (inside the Nano) → D pin → servo, and the servo horn turns.
  const test = async (i) => {
    const [, st, a, d, s] = JOINTS[i];
    const dot = sv('circle', { cx: PINS[st][0], cy: PINS[st][1], r: 8, fill: '#FFC83D', stroke: '#23284A', 'stroke-width': 2 }); board.append(dot);
    for (const [from, to] of [[st, a], [a, d], [d, s]]) await gsap.fromTo(dot, { attr: { cx: PINS[from][0], cy: PINS[from][1] } }, { attr: { cx: PINS[to][0], cy: PINS[to][1] }, duration: 0.45, ease: 'none' });
    dot.remove();
    audio.whirr(2);
    await gsap.to(horns[s], { rotation: 50, duration: 0.35, yoyo: true, repeat: 1 });
    ui.toast(`${s} servo turns ✓`, 1400);
  };
  const legend = h('div', { class: 'wire-legend' }, h('span', {}, h('i', { style: 'background:#3fd6c4' }), 'A pins: the Nano listens to the joystick'), h('span', {}, h('i', { style: 'background:#F2A33A' }), 'D pins: the Nano talks to the servos'));
  const txt = h('p', { id: 'wtxt' }, 'Right now nothing is connected.');
  const cardB = ui.customCard(h('div', { style: 'width:860px' }, h('h2', {}, 'Wire the arm'), txt, board, legend));
  cardB.el.style.top = '54%';
  const gl = ui.goal('Wire the arm', ['Watch Meera wire the base', 'Wire the shoulder, with help', 'Wire the elbow and gripper yourself']);
  await ui.say('Meera', 'Right now the joystick, Nano and servos aren’t connected. Wires carry the signal, just like your nerves.', { focus: board });
  const pulse = (keys) => keys.forEach((k) => gsap.fromTo(pinEls[k], { attr: { r: 11 } }, { attr: { r: 16 }, duration: 0.35, yoyo: true, repeat: 3 }));
  pulse(['A0', 'A1', 'A2', 'A3']); setTimeout(() => pulse(['D3', 'D5', 'D6', 'D9']), 2600);
  await ui.say('Meera', 'The A pins are where the Nano listens to the joystick. The D pins are where it talks to the servos.', { focus: [board, legend] });
  // I do: the base, slowly, with the reason for each wire.
  txt.textContent = 'Watch: Meera wires the base.';
  wire('LX', 'A0', '#1FA898', 1.2); setTimeout(() => { spark('LX'); spark('A0'); }, 1200);
  await ui.say('Meera', 'Left stick sideways goes into A0.', { focus: board });
  wire('D3', 'Base', '#1FA898', 1.2); setTimeout(() => { spark('D3'); spark('Base'); }, 1200);
  await ui.say('Meera', 'The Nano sends the base command out of D3, to the base servo.', { focus: board });
  await test(0);
  gl.tick(0);
  // We do and you do: tap a pin, then the pin it connects to.
  const why = (a, b) => {
    const k = [SIDE(a), SIDE(b)].sort().join('+');
    if (k === 'A+stick' || k === 'D+servo') return ROWOF(a) === ROWOF(b) ? null : 'Follow the row: each joint’s wires stay in its own row.';
    if (k === 'D+stick') return 'Joystick wires go into an A pin: that’s where the Nano listens.';
    if (k === 'A+servo') return 'Servos plug into a D pin: that’s where the Nano talks.';
    if (k === 'A+D') return 'The Nano joins A and D inside. Wire the stick to an A pin, and a D pin to a servo.';
    return 'Every wire goes through the Nano: stick → A pin, D pin → servo.';
  };
  let tries = 0;
  const made = new Set(['LX-A0', 'D3-Base']);
  const phase = async (rows, hints) => {
    const need = rows.flatMap((i) => [[JOINTS[i][1], JOINTS[i][2]], [JOINTS[i][3], JOINTS[i][4]]]);
    const key = (p) => p.join('-');
    const left = () => need.filter((n) => !made.has(key(n)));
    let first = null;
    const done = signal();
    const lay = (n) => { wire(n[0], n[1]); spark(n[0]); spark(n[1]); made.add(key(n)); };
    const afterWire = async () => { for (const i of rows) { const J = JOINTS[i]; if (made.has(`${J[1]}-${J[2]}`) && made.has(`${J[3]}-${J[4]}`) && !J.tested) { J.tested = true; await test(i); } } if (!left().length) done.resolve(); };
    g.setHints(hints, async () => { for (const n of left()) { lay(n); await wait(300); } await afterWire(); });
    Object.entries(pinEls).forEach(([k, c]) => (c.onclick = async () => {
      audio.click();
      if (!first) { first = k; c.setAttribute('stroke', '#F0644A'); c.setAttribute('stroke-width', 5); return; }
      const a = first; first = null; pinEls[a].setAttribute('stroke', '#23284A'); pinEls[a].setAttribute('stroke-width', 3);
      if (a === k) return;
      tries++;
      const n = need.find((p) => (p[0] === a && p[1] === k) || (p[0] === k && p[1] === a));
      if (n && !made.has(key(n))) { lay(n); audio.good(); await afterWire(); return; }
      const w = wire(a, k, '#F0644A'); audio.soft();
      const msg = why(a, k) || (rows.length === 1 ? `Right row, but that’s the ${JOINTS[ROWOF(a)][0]}. First the ${JOINTS[rows[0]][0]}.` : 'That one is already wired.');
      ui.toast(msg, 3000);
      gsap.to(w, { opacity: 0, delay: 1.2, onComplete: () => w.remove() });
      if (await g.fail()) g.hints.assist && g.hints.assist();
    }));
    await done;
    g.clearHints();
  };
  // We do: the shoulder, with its pins lit.
  txt.textContent = 'Your turn, with help: wire the shoulder. Tap a pin, then the pin it connects to.';
  const lit = ['LY', 'A1', 'D5', 'Shoulder'];
  const litTw = lit.map((k) => gsap.to(pinEls[k], { attr: { r: 15 }, duration: 0.5, yoyo: true, repeat: -1, data: 'dom' }));
  // The pins listen as soon as the step's text shows; Meera's line plays alongside.
  const nd9 = g.nudge.expect(lit.map((k) => pinEls[k]), { gesture: 'tap', label: 'Tap a lit pin, then the pin it connects to' });
  const p1 = phase([1], [{ text: 'The shoulder is the second row down.' }, { text: 'Stick wires go into an A pin. D pins go to a servo.' }, { text: 'L-Y ↕ to A1, then D5 to the shoulder servo.' }]);
  await ui.say('Meera', 'Your turn: the shoulder. Follow its row.', { focus: board });
  await p1;
  litTw.forEach((t) => t.kill()); lit.forEach((k) => pinEls[k].setAttribute('r', 11));
  gl.tick(1);
  nd9.done();
  const nd9b = g.nudge.expect(board, { gesture: 'tap', question: true, label: 'Tap a pin, then the pin it connects to' });
  // You do: the elbow and the gripper, alone.
  txt.textContent = 'Now on your own: wire the elbow and the gripper.';
  const p2 = phase([2, 3], [{ text: 'Same rule as the shoulder, one row at a time.' }, { text: 'Each stick goes to the A pin in its row; each D pin goes to the servo in its row.' }, { text: 'R-X to A2, D6 to the elbow. R-Y to A3, D9 to the gripper.' }]);
  await ui.say('Meera', 'Now the elbow and the gripper, on your own.', { focus: board });
  await p2;
  nd9b.done();
  gl.tick(2);
  ev.event('wiring_correct', { attempts: tries });
  await ui.say('Meera', "In class, you'll plug in these same wires on your own arm.", { focus: board });
  await wait(400); await cardB.close();
}

// C · which stick moves which joint (review #22): drag an arrow onto a joint on the arm (or tap, then tap).
async function mapStep(g, map) {
  const { ui, ev, audio } = g;
  const AX = ['L-X', 'L-Y', 'R-X', 'R-Y'], JN = ['base', 'shoulder', 'elbow', 'gripper'];
  AX.forEach((a) => delete map[a]);
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  // The controller: two sticks, four directions.
  const pad = sv('svg', { width: 300, height: 130, viewBox: '0 0 300 130' });
  pad.append(sv('rect', { x: 10, y: 20, width: 280, height: 100, rx: 46, fill: '#2E3462' }));
  [[85, 'L'], [215, 'R']].forEach(([x, t]) => { pad.append(sv('circle', { cx: x, cy: 70, r: 30, fill: '#1B1F3B' }), sv('circle', { cx: x, cy: 70, r: 16, fill: '#C9CED8' })); const e = sv('text', { x, y: 14, 'text-anchor': 'middle', 'font-family': 'Poppins', 'font-weight': 800, 'font-size': 14, fill: '#23284A' }); e.textContent = t === 'L' ? 'LEFT' : 'RIGHT'; pad.append(e); });
  const chipsBox = h('div', { class: 'map-arrows' });
  const chip = {};
  AX.forEach((a) => { chip[a] = h('button', { class: 'chip map-arrow', 'data-ax': a }, AXN[a]); chipsBox.append(chip[a]); });
  // The arm, side view, with a target on each joint.
  const arm = sv('svg', { width: 320, height: 240, viewBox: '0 0 320 240' });
  arm.append(sv('rect', { x: 40, y: 200, width: 80, height: 26, rx: 6, fill: '#2E3462' }), sv('line', { x1: 80, y1: 190, x2: 160, y2: 110, stroke: '#23284A', 'stroke-width': 14, 'stroke-linecap': 'round' }), sv('line', { x1: 160, y1: 110, x2: 260, y2: 132, stroke: '#23284A', 'stroke-width': 12, 'stroke-linecap': 'round' }), sv('path', { d: 'M262 124 l20 -8 M262 140 l20 8', stroke: '#23284A', 'stroke-width': 7, 'stroke-linecap': 'round' }));
  const JP = { base: [80, 213], shoulder: [80, 190], elbow: [160, 110], gripper: [268, 132] };
  const rings = {};
  for (const j of JN) { rings[j] = sv('circle', { cx: JP[j][0], cy: JP[j][1], r: 10, fill: '#FFC83D', stroke: '#23284A', 'stroke-width': 3 }); arm.append(rings[j]); gsap.set(rings[j], { svgOrigin: `${JP[j][0]} ${JP[j][1]}` }); }
  const TPOS = { base: [8, 230], shoulder: [0, 150], elbow: [118, 54], gripper: [214, 160] };
  const targets = {};
  const armBox = h('div', { style: 'position:relative;width:320px;height:270px' }, arm);
  for (const j of JN) { targets[j] = h('button', { class: 'jt', 'data-j': j, style: `left:${TPOS[j][0]}px;top:${TPOS[j][1]}px` }, h('b', {}, j[0].toUpperCase() + j.slice(1)), h('small', {}, 'drop here')); armBox.append(targets[j]); }
  const reset = h('button', { class: 'btn ghost' }, 'Start again');
  const cardC = ui.customCard(h('div', { style: 'width:820px' }, h('h2', {}, 'Which stick moves which joint?'),
    h('p', {}, 'Drag an arrow onto a joint (or tap an arrow, then a joint). Hold a stick in the middle and its joint stays still; push it and the joint turns.'),
    h('div', { style: 'display:grid;grid-template-columns:330px 1fr;gap:20px;align-items:center;margin-top:8px' }, h('div', {}, pad, chipsBox), armBox)));
  cardC.el.style.top = '55%';
  ui.setTray(reset);
  const gl = ui.goal('Give every joint its own direction', ['Put one arrow on each of the 4 joints']);
  const all = signal();
  let sel = null;
  const assign = (a, j) => {
    if (!a || !j || map[a] || Object.values(map).includes(j)) return;
    map[a] = j; audio.click();
    chip[a].disabled = true; chip[a].classList.remove('sel');
    targets[j].classList.add('used'); targets[j].querySelector('small').textContent = AXN[a];
    gsap.fromTo(rings[j], { scale: 1 }, { scale: 1.8, duration: 0.25, yoyo: true, repeat: 3 });   // the joint answers its new stick
    ev.event('map_pair', { axis: a, joint: j });
    if (Object.keys(map).length === 4) all.resolve();
  };
  reset.onclick = () => { AX.forEach((a) => { delete map[a]; chip[a].disabled = false; }); JN.forEach((j) => { targets[j].classList.remove('used'); targets[j].querySelector('small').textContent = 'drop here'; }); audio.click(); };
  // Drag or tap.
  AX.forEach((a) => chip[a].addEventListener('pointerdown', (e) => {
    if (chip[a].disabled) return;
    const x0 = e.clientX, y0 = e.clientY; let moved = false, ghost = null;
    const mv = (ev2) => {
      if (!moved && Math.hypot(ev2.clientX - x0, ev2.clientY - y0) > 6) { moved = true; ghost = chip[a].cloneNode(true); ghost.classList.add('drag-ghost'); document.body.append(ghost); }
      if (ghost) { ghost.style.left = `${ev2.clientX}px`; ghost.style.top = `${ev2.clientY}px`; }
    };
    const up = (ev2) => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up);
      if (ghost) { ghost.remove(); const t = document.elementFromPoint(ev2.clientX, ev2.clientY); const jt = t && t.closest('.jt'); if (jt) assign(a, jt.dataset.j); }
      else { sel = a; AX.forEach((b) => chip[b].classList.toggle('sel', b === a)); }
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  }));
  JN.forEach((j) => (targets[j].onclick = () => { if (sel) { assign(sel, j); sel = null; } }));
  setTimeout(() => chip['L-X'].isConnected && ui.coach(chip['L-X'], { key: 'maparrow', gesture: 'drag', dx: 300, dy: 40, r: 40, text: 'Drag an arrow onto the joint it should move.' }), 900);
  g.setHints([{ text: 'Each joint needs one direction. A joint turns grey once it has one.' }, { text: 'A natural match: Left ↔ turns the base, Left ↕ lifts the shoulder, like your wiring rows.' }, { text: 'Right ↔ for the elbow, Right ↕ for the gripper.' }],
    async () => { reset.onclick(); [['L-X', 'base'], ['L-Y', 'shoulder'], ['R-X', 'elbow'], ['R-Y', 'gripper']].forEach(([a, j]) => assign(a, j)); });
  await ui.say('Meera', 'Vajrabahu has two thumbs on the controller. Each stick can go left-right or up-down, which gives four directions. Give each joint its own direction so he can move them separately.', { focus: cardC.el });
  await all;
  gl.tick(0); g.clearHints(); audio.good();
  ui.toast('Every joint has its own direction.', 2200);
  ev.event('map_complete', { map: { ...map } });
  await wait(1200);
  ui.clearTray(); await cardC.close();
}

export async function s9(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  await ui.transition(() => { g.clearSet(); ui.setMk('Mk3', '4 degrees of freedom · being wired'); return g.backdrop(); });
  const steps = ['A · Chain', 'B · Wire', 'C · Map', 'D · Run'].map((t) => h('span', { class: 'chip', style: 'font-family:Poppins;font-weight:800;height:38px' }, t));
  const stepper = h('div', { style: 'position:absolute;left:40px;bottom:40px;display:flex;gap:6px' }, steps);
  ui.cardLayer.append(stepper);
  const stepOn = (i) => steps.forEach((s, j) => { s.classList.toggle('sel', j === i); if (j < i) { s.style.background = '#1FA898'; s.textContent = s.textContent.replace(/^(\w).*/, '$1 ✓'); } });
  const testRun = location.hash === '#s9d';
  const map = testRun ? { 'L-X': 'base', 'L-Y': 'shoulder', 'R-X': 'elbow', 'R-Y': 'gripper' } : {};
  if (!testRun) {
    stepper.style.visibility = 'hidden';
    await ui.say('Meera', 'When Vajrabahu pushes the stick, his arm should move. Let’s make that happen.');
    // Your own chain first (brain → nerve → muscle), then the robot's parts.
    await twinSignal(g, { first: true });
    await meetParts(g);
    stepper.style.visibility = '';
    // A · order the chain
    stepOn(0);
    ui.goal('Put the signal chain in order', ['Tap the 3 cards in the order the signal travels', 'Press Send a signal']);
    const C = [['Joystick', 'you move it', 'part_joystick'], ['Nano', 'decides what to do', 'part_nano'], ['Servo', 'turns the joint', 'part_servo']];
    let order = [];
    const slots = h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:40px;margin:18px 0;position:relative' }, [0, 1, 2].map(() => h('div', { style: 'height:150px;border:2px dashed #23284A;border-radius:14px;display:grid;place-items:center;color:#8E93B8;font-weight:800' }, 'drop here')));
    const dot = h('div', { style: 'position:absolute;left:0;top:50%;width:18px;height:18px;margin-top:-9px;border-radius:50%;background:#F0644A;box-shadow:0 0 14px #F0644A;opacity:0' });
    slots.append(dot);
    const pool = h('div', { style: 'display:flex;gap:12px;justify-content:center' });
    const face = (t, d, k) => h('div', { style: 'text-align:center' }, partImg(A, k, 70), h('b', {}, t), h('div', { style: 'font-size:15px' }, d));
    const cardsA = shuffle(C).map(([t, d, k]) => { const b = h('button', { class: 'choice', style: 'width:220px' }, face(t, d, k)); b.onclick = () => { if (order.includes(t)) return; order.push(t); slots.children[order.length - 1].replaceChildren(face(t, d, k)); b.style.visibility = 'hidden'; audio.click(); }; return b; });
    pool.append(...cardsA);
    const checkA = h('button', { class: 'btn' }, 'Send a signal');
    const resetA = h('button', { class: 'btn ghost' }, 'Reset');
    const cardA = ui.customCard(h('div', { style: 'width:860px' }, h('h2', {}, 'Put the signal chain in order'), h('p', {}, 'Tap the cards in the order the signal travels.'), slots, pool));
    ui.setTray(resetA, checkA);
    resetA.onclick = () => { order = []; [...slots.children].slice(0, 3).forEach((s) => s.replaceChildren('drop here')); cardsA.forEach((b) => (b.style.visibility = '')); };
    g.setHints([{ text: 'Which part decides what the servo does?' }, { text: 'Watch where the signal dot stops.' }, { text: 'The joystick only tells which way you pushed. The Nano decides. The servo turns.' }], async () => { order = C.map((c) => c[0]); });
    let aTries = 0;
    while (true) {
      await new Promise((r) => (checkA.onclick = r));
      if (order.length < 3 && !(g.hints.used >= 3)) { ui.toast('Place all three cards first.'); continue; }
      aTries++;
      const right = order.map((t, i) => t === C[i][0]);
      const stop = right.indexOf(false);
      dot.style.opacity = 1;
      await gsap.fromTo(dot, { left: '0%' }, { left: stop === -1 ? '100%' : `${stop * 34 + 8}%`, duration: 1.2, ease: 'power1.inOut' });
      if (stop === -1) break;
      audio.soft(); ui.toast('The signal stops at the gap.');
      gsap.to(dot, { opacity: 0, delay: 0.6 });
      resetA.onclick();
      if (await g.fail()) { order = C.map((c) => c[0]); break; }
    }
    ev.event('chain_ordered', { attempts: aTries });
    audio.good(); await wait(500); ui.clearTray(); await cardA.close();
    await quickCheck(g, 'Which part decides what the motor does?', [
      { label: 'Joystick', img: 'part_joystick', why: 'The joystick only tells which way you pushed.' },
      { label: 'Nano', img: 'part_nano', ok: true },
      { label: 'Servo', img: 'part_servo', why: 'The servo turns, but it only does what it is told.' }]);
    // B · wire, C · map
    stepOn(1);
    await wireStep(g);
    await quickCheck(g, 'What carries the Nano’s command to the motor?', [
      { label: 'A wire, from a D pin', img: 'part_servo', ok: true },
      { label: 'The joystick', img: 'part_joystick', why: 'The joystick talks to the Nano, not to the motor.' },
      { label: 'Nothing: it’s wireless', img: 'part_nano', why: 'Your kit is wired: no wire, no signal.' }]);
    stepOn(2);
    await mapStep(g, map);
  }

  // D · the inhaler run (review #23, #25, #26): same story, practice first, keys on the joints, a live checklist.
  stepOn(3);
  let inhM, marker, anayaRun;
  await ui.transition(() => {
    g.lab({ blur: 3 });
    g.setPlate(A.s4_mandi || A.lab, { blur: 3, dim: 0.1 });
    rig.setMode('mk4', 8);
    rig.set({ base: 0, shoulder: 50, elbow: -60, grip: 30 });
    const p = rig.planeToWorld(PICK.x, PICK.y), d = rig.planeToWorld(DROP.x, DROP.y);
    const shelf = block(3, p.y - 1, 3, 0x6b4a32); shelf.position.set(p.x, (p.y - 1) / 2, 0);
    const counter = block(5, d.y - 1.35, 4, 0x9a6b3e); counter.position.set(d.x + 0.6, (d.y - 1.35) / 2, 0);
    // sized so the jaws meet its sides exactly at 45°, the safe grip; its base rests on the shelf top (p.y - 1)
    const sc = rig.jawGap(45).gap / 1.1; inhM = inhaler(); inhM.scale.setScalar(sc); inhM.position.set(p.x, p.y - 1 + 0.8 * sc, 0);
    g.set.add(shelf, counter, inhM);
    if (A.anaya_34) anayaRun = g.addCard(A.anaya_34, { h: 7.5, aspect: 259 / 720, x: d.x + 2.3, y: d.y - 1.35, z: -1 });
    stage.cut({ pos: [-24, 22, 58], look: [7, 6, 0], fov: 30 });
  });
  const inhMat = inhM.children[0].material;
  // Ghost of the previous run: a faint copy of the arm that replays it on a retry.
  const ghost = new Rig(stage);
  const gMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.26, depthWrite: false });
  ghost.root.traverse((o) => { if (o.isMesh) o.material = gMat; });
  ghost.root.position.copy(rig.root.position); ghost.root.rotation.copy(rig.root.rotation);
  ghost.setMode('mk4', 8); ghost.root.visible = false; ghost.root.renderOrder = 2;
  g.set.add(ghost.root);
  let lastRun = null, cur = [], ghostTag = null;
  // Draft 14 · wordless: before any instruction, Anaya, still wheezing, and the inhaler out of her reach.
  breathe(g, anayaRun, 'wheeze');
  if (!stage.reduced && anayaRun) {
    const dA = rig.planeToWorld(DROP.x, DROP.y);
    quiet(g, true);
    audio.cue('wheeze', { gain: 0.7 });
    await g.closeOn(new THREE.Vector3(dA.x + 2.3, dA.y + 3.6, -1), 20, 1.1);
    await wait(1300);
    await g.closeOn(inhM.position.clone().add(new THREE.Vector3(0, 1, 0)), 22, 1.0);
    await wait(500);
    quiet(g, false);
  }
  g.measure({ cx: 8, cy: 8, span: 30 }, 1.6);
  const pickPin = ui.pin('inhaler · 12 cm', () => rig.planeToWorld(PICK.x, PICK.y + 2.6));
  const dropPin = ui.pin('Anaya’s hands · 16 cm', () => rig.planeToWorld(DROP.x, DROP.y + 3.2));
  marker = ui.marker(() => rig.planeToWorld(DROP.x, DROP.y));
  // Keys on the joints themselves, from the student's own map; they flash when used.
  const JW = { base: () => rig.shoulderWorld().add(new THREE.Vector3(0, -5, 2)), shoulder: () => rig.shoulderWorld(), elbow: () => rig.elbow.getWorldPosition(new THREE.Vector3()), gripper: () => rig.tipWorld() };
  const keyPins = {};
  for (const [a, j] of Object.entries(map)) keyPins[a] = ui.pin(keyLabel(a, j), JW[j], 'keypin');
  // The goal, the keys and the steps, before the clock (review #25).
  const keyRows = Object.entries(map).map(([a, j]) => h('div', { class: 'keyrow' }, h('b', { class: 'mono' }, keyLabel(a, j)), h('span', {}, VERB[j])));
  const intro = ui.customCard(h('div', { style: 'width:720px' }, h('h2', {}, 'Get Anaya her inhaler'),
    h('p', {}, 'Pick up the inhaler and put it in Anaya’s hands. You get 90 seconds once you start the clock. Retries are fine.'),
    h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:10px' },
      h('div', {}, h('div', { class: 'mk-k' }, 'KEYS (YOUR MAP)'), keyRows),
      h('ol', { class: 'runsteps' }, ['Open the hand.', 'Move the hand right over the inhaler.', 'Close the hand to grab it.', 'Lift it over Anaya’s hands.', 'Open the hand to let go.'].map((t) => h('li', {}, t)))),
    h('div', { style: 'display:flex;justify-content:flex-end;margin-top:12px' }, h('button', { class: 'btn', id: 'practice' }, 'Practice first (no clock)'))));
  intro.el.style.top = '60%';   // under the dialogue, so its title stays readable
  ui.goal('Get Anaya her inhaler', ['Read your keys, then press Practice']);
  // The button works from the start; Meera's line plays alongside.
  const practice = new Promise((r) => (intro.el.querySelector('#practice').onclick = () => { audio.click(); r(); }));
  ui.say('Meera', 'Lohdaitya is almost here, and Anaya is still wheezing. Pick up her inhaler and put it in her hands.', { focus: intro.el });
  await practice;
  await intro.close();
  const gl = ui.goal('Get Anaya her inhaler', ['Open the hand', 'Reach the inhaler', 'Close the hand to grab it', 'Carry it to Anaya', 'Open the hand to let go']);

  // twin joysticks + keyboard + gamepad → each axis is left, centre or right
  const val = { 'L-X': 0, 'L-Y': 0, 'R-X': 0, 'R-Y': 0 };   // −1, 0 or +1 for the student; the Nano reads the stick
  const stick = (side, xa, ya) => {
    const knob = h('div', { style: 'position:absolute;left:24px;top:24px;width:36px;height:36px;border-radius:50%;background:#23284A' });
    const pad = h('div', { 'aria-label': `${side} joystick`, style: 'position:relative;width:84px;height:84px;border-radius:50%;background:rgba(35,40,74,.12);border:2px solid #23284A;touch-action:none' }, knob);
    let drag = null;
    const setFrom = (e) => { const r = pad.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } val[xa] = Math.abs(x) > 0.35 ? Math.sign(x) : 0; val[ya] = Math.abs(y) > 0.35 ? -Math.sign(y) : 0; knob.style.transform = `translate(${x * 24}px, ${y * 24}px)`; };
    pad.addEventListener('pointerdown', (e) => { drag = true; pad.setPointerCapture(e.pointerId); setFrom(e); });
    pad.addEventListener('pointermove', (e) => drag && setFrom(e));
    pad.addEventListener('pointerup', () => { drag = false; val[xa] = val[ya] = 0; knob.style.transform = ''; });
    const lbl = h('div', { style: 'font-size:14px;line-height:1.45' }, h('b', {}, side), h('br'), `↔ ${map[xa]} · ${keyLabel(xa, map[xa])}`, h('br'), `↕ ${map[ya]} · ${keyLabel(ya, map[ya])}`);
    return { el: h('div', { style: 'display:flex;gap:10px;align-items:center' }, side === 'Left' ? pad : null, lbl, side === 'Right' ? pad : null) };
  };
  const Ls = stick('Left', 'L-X', 'L-Y'), Rs = stick('Right', 'R-X', 'R-Y');
  // The signal chain, lit as you drive: stick → Nano → that joint's motor (review #26). Details stay hidden.
  const icon = (k) => h('img', { src: A[k] || '', alt: '', style: 'height:30px;width:auto;opacity:.35;transition:opacity .15s' });
  const tJ = icon('part_joystick'), tN = icon('part_nano'), tS = icon('part_servo');
  const tText = h('span', {}, 'Push a stick: watch the signal travel.');
  const tDet = h('span', { class: 'mono', style: 'display:none;font-size:13px;color:#FFC83D' }, '');
  const detBtn = h('button', { class: 'pill', style: 'height:30px;font-size:13px' }, 'Show details');
  detBtn.onclick = () => { const on = tDet.style.display === 'none'; tDet.style.display = on ? '' : 'none'; detBtn.textContent = on ? 'Hide details' : 'Show details'; };
  const tracer = h('div', { class: 'tracer' }, tJ, h('b', {}, '→'), tN, h('b', {}, '→'), tS, tText, tDet, detBtn);
  const timerEl = h('span', { class: 'mono' }, 'practice');
  const reset = h('button', { class: 'btn ghost' }, 'Retry');
  const ready = h('button', { class: 'btn' }, 'I’m ready: start the clock');
  ui.setTray(h('div', { style: 'display:flex;flex-direction:column;gap:8px;align-items:center' }, tracer, h('div', { class: 'panelbox', style: 'gap:24px' }, Ls.el, timerEl, reset, ready, Rs.el)));
  const LIM = { base: [-90, 90], shoulder: [-30, 95], elbow: [-160, 160], gripper: [0, 45] };
  const pinOf = CONFIG.s9.servoPins, axPin = (a) => CONFIG.s9.axisPins[a.replace('-', '')];
  let attached = false, t0 = performance.now(), runs = 1, done = false, lastTick = 0, gentle = false, clockOn = false, farWarn = 0;
  const p0 = rig.planeToWorld(PICK.x, PICK.y);
  const home = () => { inhM.position.set(p0.x, p0.y - 1 + 0.8 * inhM.scale.y, 0); inhM.quaternion.identity(); };
  // Carried, the inhaler lies between the jaw pads, along the jaws; the jaws stop on its sides (rig.hold), so
  // they never sink into it however far the hand is closed (Prady, 24 Dec). It lets go where they leave it.
  // sized to the jaw gap at 45°, the safe grip: the jaws touch it exactly when the hand reaches 45°
  const INH_D = rig.jawGap(45).gap, along = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);
  let holdAt = 45;
  const carry = () => { inhM.position.copy(rig.gripWorld()); rig.wrist.getWorldQuaternion(inhM.quaternion).multiply(along); };
  const take = () => { attached = true; holdAt = rig.hold(INH_D); if (rig.angles.grip < holdAt) rig.set({ grip: holdAt }, 0.15); carry(); };   // snap: the jaws close onto it
  const resetRun = () => {
    if (cur.length > 20) lastRun = cur;
    cur = [];
    attached = false; rig.release(); home(); t0 = performance.now();
    rig.set({ base: 0, shoulder: 50, elbow: -60, grip: 30 }, 0.4);
    [0, 1, 2, 3].forEach((i) => gl.mark(i, false));
    if (lastRun) {
      ghost.root.visible = true; ghost.set(lastRun[0].a);
      if (!ghostTag) ghostTag = ui.pin('faint arm = your last try', () => ghost.tipWorld().add(new THREE.Vector3(0, 2.4, 0)));
      ghostTag.el.style.opacity = 1; gsap.to(ghostTag.el, { opacity: 0, delay: 3, duration: 0.6 });
    }
    stage.invalidate();
  };
  reset.onclick = () => { resetRun(); runs++; ev.event('retry_unprompted'); };
  ready.onclick = () => { audio.click(); clockOn = true; ready.remove(); resetRun(); ui.toast('Clock on: 90 seconds. Go!', 1800); ev.event('run_clock_started'); };
  g.setHints([{ text: 'Open the hand first, then move it right over the inhaler.' }, { text: 'Close the hand on the inhaler, lift it over Anaya’s hands, then open the hand.' }, { text: 'Watch one run.', show: () => g.hints.assist() }], async () => {
    const s1 = ik(8, 12, PICK.x, PICK.y); await rig.set({ shoulder: s1.shoulder, elbow: s1.elbow, grip: 0 }, 1); await rig.set({ grip: 45 }, 0.5); take(); audio.snap();
    const s2 = ik(8, 12, DROP.x, DROP.y + 1.5); await rig.set({ shoulder: s2.shoulder, elbow: s2.elbow }, 1.4); await rig.set({ grip: 0 }, 0.4);
  });
  const finished = signal();
  const keyed = {};
  const flash = (a) => { const p = keyPins[a]; if (!p) return; p.el.classList.add('hot'); clearTimeout(p.t); p.t = setTimeout(() => p.el.classList.remove('hot'), 250); };
  const ACT = { base: ['turning', 'turning'], shoulder: ['lowering', 'lifting'], elbow: ['bending', 'bending'], gripper: ['opening', 'closing'] };
  const loop = (now) => {
    if (done) return;
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
    if (gp) { const ax = (i) => (Math.abs(gp.axes[i] || 0) > 0.35 ? Math.sign(gp.axes[i]) : 0); val['L-X'] = ax(0); val['L-Y'] = -ax(1); val['R-X'] = ax(2); val['R-Y'] = -ax(3); }
    for (const [a, [dn, up]] of Object.entries(KEYS)) {
      if (g.keys[up]) { val[a] = 1; keyed[a] = true; }
      else if (g.keys[dn]) { val[a] = -1; keyed[a] = true; }
      else if (keyed[a]) { val[a] = 0; keyed[a] = false; }
    }
    if (now - lastTick > 1000 / CONFIG.s9.ticksPerSec) {
      lastTick = now;
      let moved = null;
      for (const a of Object.keys(val)) {
        const v = val[a], j = map[a];
        if (!v || !j) continue;
        const key = j === 'gripper' ? 'grip' : j;
        const nv = Math.max(LIM[j][0], Math.min(LIM[j][1], rig.angles[key] + v * CONFIG.s9.stepDeg));
        rig.set({ [key]: nv }); moved = { a, v, j }; audio.whirr(1.5); flash(a);
      }
      if (moved) {
        const side = moved.a[0] === 'L' ? 'Left' : 'Right', glyph = KEYTXT[KEYS[moved.a][moved.v > 0 ? 1 : 0]];
        [tJ, tN, tS].forEach((e) => (e.style.opacity = 1)); clearTimeout(loop.dim); loop.dim = setTimeout(() => [tJ, tN, tS].forEach((e) => (e.style.opacity = 0.35)), 400);
        tText.textContent = `${side} stick ${glyph} → Nano → ${moved.j} motor: ${ACT[moved.j][moved.v > 0 ? 1 : 0]}`;
        tDet.textContent = `${moved.a} → ${axPin(moved.a)} → Nano → ${pinOf[moved.j]} → ${moved.j} servo`;
      }
      const el = now - t0;
      cur.push({ t: el, a: { ...rig.angles } });
      if (lastRun && ghost.root.visible) {
        let k = 0; while (k < lastRun.length - 1 && lastRun[k + 1].t <= el) k++;
        ghost.set(lastRun[k].a);
        if (k >= lastRun.length - 1) ghost.root.visible = false;
      }
      // the live checklist, and a forgiving grab: close the hand near the inhaler and it snaps in
      const tip = rig.tipWorld(), near = tip.distanceTo(inhM.position) < 3.2, d = rig.planeToWorld(DROP.x, DROP.y);
      const over = Math.abs(tip.x - d.x) < 2.6 && Math.abs(tip.y - d.y) < 3.2;
      if (rig.angles.grip <= 10) gl.tick(0);
      if (near) gl.tick(1);
      inhMat.emissive.setHex(!attached && near ? 0x1a8f80 : 0x000000);
      marker.el.classList.toggle('hot', attached && over);
      if (!attached && rig.angles.grip >= 40) {
        if (near) { take(); audio.snap(); gl.tick(2); ui.toast('Got it!', 1000); }
        else if (now - farWarn > 2500 && tip.distanceTo(inhM.position) < 9) { farWarn = now; ui.toast('Get closer first.', 1400); }
      }
      if (attached) {
        if (over) gl.tick(3);
        if (rig.angles.grip < Math.min(40, holdAt)) {
          attached = false; rig.release(); inhM.quaternion.identity();
          if (over) { gentle = tip.y - 1.0 - (d.y - 0.3) < 1.2; inhM.position.set(tip.x, tip.y - 1.0, 0); done = true; gl.tick(4); finished.resolve(true); }
          else {
            gsap.to(inhM.position, { y: 0.9, duration: 0.5, ease: 'bounce.out', onUpdate: () => stage.invalidate() });
            ui.toast(Math.abs(tip.x - d.x) < 5 && Math.abs(tip.y - d.y) < 6 ? 'So close! Line it up over her hands.' : 'It dropped. Try again.', 1800);
            ui.addLog('S9 · run', 'Inhaler dropped.', 'warn'); setTimeout(resetRun, 1200); g.fail();
          }
        } else carry();
        stage.invalidate();
      }
      if (clockOn) {
        const left = Math.max(0, 90 - (now - t0) / 1000);
        timerEl.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
        if (left <= 0) { ui.toast('Time! Try the run again.'); resetRun(); runs++; g.fail(); }
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // hint 3's assist may finish the run itself
  await finished;
  ghost.root.visible = false; if (ghostTag) ghostTag.remove();
  Object.values(keyPins).forEach((p) => p.remove()); marker.remove(); pickPin.remove();
  {
    const d = rig.planeToWorld(DROP.x, DROP.y);
    const secs = Math.round((performance.now() - t0) / 1000);
    stage.shot({ pos: [d.x - 10, d.y + 6, 30], look: [d.x, d.y, 0], fov: 30 }, 0.5, 'power2.out');
    gsap.globalTimeline.timeScale(0.3);                       // slow-motion on the hand-over
    await gsap.to(inhM.position, { y: d.y - 0.3, x: d.x, duration: 0.5, ease: 'bounce.out', onUpdate: () => stage.invalidate() });
    gsap.globalTimeline.timeScale(1);
    rig.sparks(d.clone().add(new THREE.Vector3(0, 1, 0)), { color: 0x5fe0cf });
    audio.good(); audio.crowd();
    // Draft 14 · wordless: the inhaler in her hands, she breathes again; a moment before anyone speaks.
    breathe(g, anayaRun, 'calm');
    if (!stage.reduced && anayaRun) {
      quiet(g, true);
      await g.closeOn(new THREE.Vector3(d.x + 2.3, d.y + 3.4, -1), 18, 1.2);
      audio.chime && audio.chime(0.3);
      await wait(1900);
      quiet(g, false);
    }
    ui.toast(clockOn ? `In her hands in ${secs} s${gentle ? ' · gently' : ''}` : `In her hands${gentle ? ' · gently' : ''}`, 3000);
    if (gentle) ev.event('gentle_drop');
    await wait(1400);
    g.measure({ cx: 8, cy: 8, span: 30 }, 0.8);
  }
  await ui.say('Meera', 'You did it. The same joystick, Nano and servo chain moved every joint.');
  ev.event('pick_drop', { success: true, attempts: runs, time: Math.round((performance.now() - t0) / 1000) });
  ui.addLog('S9 · run', 'Inhaler delivered to Anaya.', 'ok');
  audio.good();
  dropPin.set('✓ in her hands', 'ok');
  ui.clearTray(); stepper.remove();
  await g.ceremony('hand');
  await ui.levelUp('Mk4');
  ui.setMk('Mk4', '4 degrees of freedom · controlled');
  // Vajrabahu flexes the full-size arm.
  const s = await ui.panels([{ layers: [{ img: A.lab, depth: 0.2 }, ...(A.sheet_vajra_flex ? [{ sprite: A.sheet_vajra_flex, aspect: SHEET_ASPECT.vajra_flex, height: 560, depth: 0.9, anim: 'rise', style: 'left:calc(50% - 160px);bottom:12%' }] : A.vajra_mk4 ? [{ img: A.vajra_mk4, depth: 0.9, anim: 'rise' }] : [])], who: 'Vajrabahu', line: 'It listens now. To you, and to me.', cam: { from: 1.08, to: 1.0 }, ms: 4200 }], { skipFrom: 9 });
  await s.hide();
}
