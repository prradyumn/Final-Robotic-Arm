import { Rig } from '../core/rig.js';
// S7–S9: moments at a joint (Mk3), servo signal to angle, joystick → Nano → servo and the medicine run (Mk4).
import * as THREE from 'three';
import gsap from 'gsap';
import { CONFIG, moment, servoAngle, SHEET_ASPECT } from '../config.js';
import { h } from '../core/ui.js';
import { wait, shuffle, ik, signal, crate, block, ibeam, clinic } from './common.js';
import { twinMoment, twinSignal } from './twin.js';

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
  await ui.transition(() => {
    g.clearSet();
    g.lab({ blur: 3 });
    g.setPlate(A.s7_rickshaw || A.lab, { blur: 3, dim: 0.12 });
    rig.setMode('mk4', 8);
    ui.setMk('Mk2', '3 DOF · jointed');
    g.set.add(load);
    g.measure({ cx: 9, cy: 8, span: 30 }, 0.01);
  });
  const M = meter(ui);
  const formula = h('div', { class: 'panelbox', style: 'position:absolute;right:80px;top:84px;flex-direction:column;align-items:flex-start;gap:4px;background:#23284A;color:#FFF8EC' },
    h('div', { style: 'font:600 13px Chakra;letter-spacing:.08em;color:#FFC83D' }, 'MOMENT = FORCE × DISTANCE'), h('div', {}, '1 N at 10 cm is 10 N·cm.'));
  const distPin = ui.pin('', () => rig.planeToWorld(0, -5.4));
  let L2 = 12, cm = 20;
  const pose = async (d, dur = 0.9, sag = 0) => {
    const s = ik(8, L2, d, -2) || { shoulder: 0, elbow: 0 };
    await rig.set({ shoulder: s.shoulder - sag, elbow: s.elbow, grip: 45 }, dur);
  };
  const follow = () => { const t = rig.tipWorld(); load.position.set(t.x, t.y - 1.7, t.z); stage.invalidate(); };
  gsap.ticker.add(follow);
  const showDist = (d) => { distPin.set(`${d} cm from the shoulder`); distPin.el.style.marginLeft = `${d * 7}px`; };

  // Your shoulder first: a bottle held out, then tucked in (twin.js). Then the same rule on the robot.
  M.el.style.visibility = 'hidden'; formula.style.visibility = 'hidden';
  await twinMoment(g, { first: true });
  M.el.style.visibility = ''; formula.style.visibility = '';
  // Mk2 tries the beam with the arm straight out: it stalls.
  await pose(20, 0.01); showDist(20); M.set(moment(1.2, 20));
  const loadPin = ui.pin('I-beam · 1.2 N ↓', () => load.position.clone().add(new THREE.Vector3(2.6, -1.2, 0)));
  ui.nameCard('DRIVER', 'Trapped under a fallen I-beam', 3200);
  await ui.say('Driver', 'Arre, the beam! I can’t get out!');
  audio.buzz(); rig.glow('shoulder', true);
  await pose(20, 0.5, 4);
  await ui.say('Dr Meera', 'A joint is a lever’s pivot. Turning effect, the moment, is force × distance from the pivot. 1 N at 10 cm is 10 N·cm.');
  rig.glow('shoulder', false);
  load.scale.setScalar(0.85); await pose(10, 0.8); showDist(10); M.set(10); await wait(1600); load.scale.setScalar(1);
  await pose(20, 0.6); showDist(20); M.set(24);

  // Predict first.
  const pred = h('input', { class: 'num', style: 'width:110px', inputmode: 'decimal', placeholder: '?', 'aria-label': 'Predicted moment at 16 cm' });
  const lockP = h('button', { class: 'btn' }, 'Lock prediction');
  ui.setTray(h('div', { class: 'panelbox' }, h('b', {}, 'Predict: the moment at 16 cm is'), pred, h('span', {}, 'N·cm'), h('span', { style: 'font-size:13px;color:#555a7e' }, 'calculator allowed')), lockP);
  const gl7 = ui.goal('Lift the beam off the driver', ['Predict the moment at 16 cm, then Lock', 'Tap a hang point under the arm, then Lift', 'Finish the sentence and Check']);
  await new Promise((r) => (lockP.onclick = r));
  gl7.tick(0);
  const predicted = parseFloat(pred.value);
  ev.event('moment_predicted', { value: isNaN(predicted) ? null : predicted, correct: Math.abs(predicted - 19.2) < 0.05 });

  // Then choose where the load sits, and lift.
  // Hang points under the arm, measured from the shoulder: tap where the load should hang.
  const loadLcd = h('span', { class: 'mono' }, 'LOAD AT -- cm');
  const lift = h('button', { class: 'btn', disabled: true }, 'Lift');
  const spots = CONFIG.s7.spots.slice().sort((a, b) => a - b).map((d) => {
    const b = h('button', { class: 'spot' + (d === 24 ? ' ext' : ''), 'aria-label': d === 24 ? 'Extend the arm and hang the load at 24 cm' : `Hang the load ${d} cm from the shoulder` }, d === 24 ? '24 · extend' : `${d}`);
    b.onclick = () => {
      cm = d; spots.forEach((s) => s.b.classList.toggle('sel', s.d === d)); audio.click();
      loadLcd.textContent = `LOAD AT ${d} cm`; lift.disabled = false;
      L2 = d === 24 ? 16 : 12; rig.setLengths(8, L2); showDist(d); pose(d, 0.5);
    };
    ui.pins.append(b);
    const p = { el: b, getWorld: () => rig.planeToWorld(d, -5.6), center: true };
    ui.pinned.push(p);
    return { b, d, p };
  });
  ui.setTray(h('div', { class: 'panelbox' }, h('b', { style: 'white-space:nowrap' }, 'Tap a hang point under the arm'), loadLcd), lift);
  setTimeout(() => ui.coach(spots[0].b, { key: 'spot', r: 40, text: 'Tap a hang point to hang the I-beam there. Then press Lift.' }), 700);
  const chips = [];
  g.setHints([
    { text: 'Which number is over the limit line?' },
    { text: 'Force stays 1.2 N. Which part of force × distance can you change?' },
    { text: 'Watch again: 1 N at 10 cm is 10 N·cm.', show: async () => { await pose(10, 0.7); showDist(10); M.set(10); } },
  ], async () => { cm = 14; });

  let attempts = 0;
  while (true) {
    await new Promise((r) => (lift.onclick = r));
    attempts++;
    L2 = cm === 24 ? 16 : 12;
    rig.setLengths(8, L2);
    const m = moment(1.2, cm);
    await pose(cm, 0.8); showDist(cm); M.set(m);
    if (cm === 16 && !isNaN(predicted)) ui.toast(`You predicted ${predicted} · the meter reads ${m}`, 3000);
    ui.addLog(`S7 · ${cm} cm`, `${m} N·cm ${m < 18 ? 'lifts' : 'stalls'}.`, m < 18 ? 'ok' : 'warn');
    ev.event('moment_test', { cm, moment: m, attempts });
    if (m < CONFIG.rig.shoulderLimit) break;
    // Overload: the shoulder sparks and groans, the meter shakes, the arm sags.
    audio.buzz(); audio.groan(); rig.glow('shoulder', true, 0xff5a3a);
    rig.sparks(rig.shoulderWorld(), { color: 0xff7a3a, n: 60, size: 0.7, spread: 7 });
    stage.shake(0.35, 0.5);
    gsap.fromTo(M.el, { x: 0 }, { x: 6, duration: 0.05, yoyo: true, repeat: 9, clearProps: 'x' });
    await pose(cm, 0.4, cm === 24 ? 8 : 4);
    if (cm === 24) await ui.say('Dr Meera', 'Longer arm, bigger moment.');
    rig.glow('shoulder', false);
    if (await g.fail()) { cm = 14; L2 = 12; rig.setLengths(8, 12); await pose(14, 0.8); showDist(14); M.set(moment(1.2, 14)); break; }
  }
  // Lift!
  audio.good();
  const s = ik(8, 12, cm, -2);
  await rig.set({ shoulder: s.shoulder + 14 }, 1.0);
  ui.toast('The beam rises. The driver crawls out.', 2800);
  audio.crowd(); rig.sparks(rig.tipWorld(), { color: 0x5fe0cf, n: 50, size: 0.7 });
  ev.event('moment_fixed', { cm, attempts });
  spots.forEach((sp) => { gsap.to(sp.b, { opacity: 0, duration: 0.3, onComplete: () => sp.b.remove() }); ui.pinned = ui.pinned.filter((q) => q !== sp.p); });
  gl7.tick(1);
  ui.clearTray();

  // Say why, with a sentence builder.
  const a = h('select', {}, ['choose', 'closer to', 'farther from'].map((o) => h('option', {}, o)));
  const b = h('select', {}, ['choose', 'less', 'more'].map((o) => h('option', {}, o)));
  const ok = h('button', { class: 'btn', style: 'margin-left:10px' }, 'Check');
  ui.setTray(h('div', { class: 'panelbox builder' }, h('div', {}, 'It lifts now because the load is ', a, ' the pivot, so the moment is ', b, ' than 18 N·cm.'), ok));
  while (true) {
    await new Promise((r) => (ok.onclick = r));
    if (a.value === 'closer to' && b.value === 'less') break;
    audio.soft(); ui.toast('Look at the meter and the distance line again.');
  }
  ev.event('moment_said', { slots: [a.value, b.value] });
  ui.clearTray();
  gsap.ticker.remove(follow);
  M.remove(); formula.remove(); distPin.remove(); loadPin.remove();
  spots.forEach((s) => { s.b.remove(); ui.pinned = ui.pinned.filter((q) => q !== s.p); });
  await g.ceremony('shoulder');
  rig.sweep();
  await ui.levelUp('Mk3');
  ui.setMk('Mk3', '3 DOF · strong');
  await ui.say('Vajrabahu', 'Closer to the shoulder... of course.');
  g.set.remove(load);
}
export function _formula(ui) { return ui; }

// ---------------------------------------------------------------- S8 Signal to angle (2D)
export async function s8(g) {
  const { ui, ev, rig, audio, A } = g;
  await ui.transition(() => {
    g.clearSet();
    ui.setMk('Mk3', '3 DOF · strong');
    return g.backdrop();
  });
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  // Servo + dial
  const dial = svg('svg', { width: 405, height: 290, viewBox: '0 0 460 330', role: 'img', 'aria-label': 'Servo dial from 0 to 180 degrees' });
  dial.append(svg('path', { d: 'M60 250 A170 170 0 0 1 400 250', fill: 'none', stroke: '#23284A', 'stroke-width': 4 }));
  [0, 45, 90, 135, 180].forEach((d) => {
    const a = Math.PI - (d * Math.PI) / 180, x = 230 + 170 * Math.cos(a), y = 250 - 170 * Math.sin(a), x2 = 230 + 150 * Math.cos(a), y2 = 250 - 150 * Math.sin(a);
    dial.append(svg('line', { x1: x, y1: y, x2, y2, stroke: '#23284A', 'stroke-width': 4 }));
    const t = svg('text', { x: 230 + 195 * Math.cos(a), y: 255 - 195 * Math.sin(a), 'text-anchor': 'middle', 'font-family': 'Mono', 'font-size': 18, fill: '#23284A' }); t.textContent = `${d}°`; dial.append(t);
  });
  const body = svg('rect', { x: 130, y: 250, width: 200, height: 70, rx: 12, fill: '#2E3462' });
  const needle = svg('g', {});
  needle.append(svg('line', { x1: 230, y1: 250, x2: 90, y2: 250, stroke: '#23284A', 'stroke-width': 22, 'stroke-linecap': 'round' }), svg('line', { x1: 230, y1: 250, x2: 90, y2: 250, stroke: '#FFF8EC', 'stroke-width': 12, 'stroke-linecap': 'round' }), svg('circle', { cx: 230, cy: 250, r: 18, fill: '#1FA898', stroke: '#23284A', 'stroke-width': 4 }));
  needle.style.cursor = 'grab';
  dial.append(body, needle);
  // Grip test: two steel jaws and a mango. Too loose it slips, too tight it bursts, 45° holds.
  const grip = (() => {
    const W = 470, H = 150, cx = 235, cy = 78, R = 56;
    const el = svg('svg', { width: '100%', height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Grip test with a mango', style: 'overflow:hidden;border-radius:12px' });
    const defs = svg('defs', {});
    const gr = svg('radialGradient', { id: 'mangoG', cx: '38%', cy: '32%', r: '75%' });
    [['0%', '#FFE27A'], ['45%', '#FFB224'], ['100%', '#E8541C']].forEach(([o, c]) => gr.append(svg('stop', { offset: o, 'stop-color': c })));
    defs.append(gr);
    el.append(defs, svg('rect', { x: 0, y: 0, width: W, height: H, rx: 12, fill: '#1B1F3B' }), svg('line', { x1: 20, y1: 136, x2: W - 20, y2: 136, stroke: '#3A3F6B', 'stroke-width': 3 }));
    const splat = svg('g', { opacity: 0 }); el.append(splat);
    const mango = svg('g', {});
    mango.append(
      svg('ellipse', { cx: 0, cy: 0, rx: R, ry: 44, fill: 'url(#mangoG)', transform: 'rotate(-12)' }),
      svg('ellipse', { cx: -18, cy: -16, rx: 14, ry: 8, fill: '#fff', opacity: 0.45, transform: 'rotate(-30)' }),
      svg('path', { d: 'M8 -42 C 18 -62, 46 -64, 52 -52 C 38 -48, 22 -44, 8 -42 Z', fill: '#3FAE5A' }),
      svg('path', { d: 'M4 -40 L 2 -50', stroke: '#6B4A2B', 'stroke-width': 4, 'stroke-linecap': 'round' }));
    el.append(mango);
    const jaw = (s) => { const g = svg('g', {}); g.append(svg('rect', { x: s < 0 ? -150 : 0, y: -40, width: 150, height: 80, rx: 12, fill: '#C9CED8' }), svg('rect', { x: s < 0 ? -18 : 0, y: -40, width: 18, height: 80, rx: 6, fill: '#F0644A' })); el.append(g); return g; };
    const L = jaw(-1), Rj = jaw(1);
    const st = { off: 150, sx: 1, my: 0, rot: 0 };
    const draw = () => {
      L.setAttribute('transform', `translate(${cx - st.off} ${cy})`); Rj.setAttribute('transform', `translate(${cx + st.off} ${cy})`);
      mango.setAttribute('transform', `translate(${cx} ${cy + st.my}) rotate(${st.rot}) scale(${st.sx} ${1 + (1 - st.sx) * 0.6})`);
    };
    const reset = (fresh = true) => {
      gsap.killTweensOf(st); Object.assign(st, { off: 150, sx: 1, my: fresh ? -140 : 0, rot: 0 }); splat.setAttribute('opacity', 0); splat.innerHTML = ''; mango.style.opacity = 1; draw();
      return fresh ? gsap.to(st, { my: 0, duration: 0.6, ease: 'bounce.out', onUpdate: draw }) : null;
    };
    const offFor = (a) => (a <= 45 ? 150 - (150 - 52) * (a / 45) : Math.max(12, 52 - (a - 45) * 1.3));
    const close = async (a) => {
      await gsap.to(st, { off: offFor(a), sx: Math.min(1, Math.max(0.35, offFor(a) / R)), duration: 0.45, ease: 'power2.in', onUpdate: draw });
      if (a < 45) {                     // too loose: it slips out and drops
        await gsap.to(st, { my: 140, rot: 40, duration: 0.55, ease: 'power2.in', onUpdate: draw }); audio.thud();
        return 'slip';
      }
      if (a > 45) {                     // too tight: it bursts
        audio.splat();
        mango.style.opacity = 0;
        splat.setAttribute('opacity', 1);
        splat.append(svg('ellipse', { cx, cy: 130, rx: 90, ry: 10, fill: '#F5A623', opacity: 0.85 }));
        for (let i = 0; i < 18; i++) {
          const c = svg('circle', { cx, cy, r: 4 + Math.random() * 7, fill: i % 3 ? '#FFB224' : '#FFE27A' }); splat.append(c);
          const ang = Math.random() * Math.PI * 2, d = 60 + Math.random() * 120;
          gsap.to(c, { attr: { cx: cx + Math.cos(ang) * d * 1.6, cy: Math.min(132, cy + Math.sin(ang) * d * 0.7 + 30) }, duration: 0.55, ease: 'power3.out' });
        }
        await wait(700);
        return 'splat';
      }
      await gsap.to(st, { my: -18, duration: 0.5, ease: 'back.out(2)', onUpdate: draw }); // firm: lift it
      return 'hold';
    };
    el.style.display = 'none';
    draw();
    return { el, close, reset, show: () => { el.style.display = ''; reset(true); } };
  })();
  const angleLbl = h('div', { class: 'mono', style: 'font-size:26px;text-align:center' }, '0°');
  // Scope
  const scope = svg('svg', { width: '100%', height: 130, viewBox: '0 0 470 130', preserveAspectRatio: 'none' });
  const trace = svg('path', { fill: 'none', stroke: '#1FA898', 'stroke-width': 3 });
  scope.append(svg('rect', { x: 0, y: 0, width: 470, height: 130, rx: 10, fill: '#1B1F3B' }), trace);
  const drawTrace = (ms) => { const per = 150, w = ms / 20 * per; let d = 'M10 105'; for (let x = 10; x < 460; x += per) d += ` H${x} V30 H${x + w} V105 H${Math.min(460, x + per)}`; trace.setAttribute('d', d); };
  const msLbl = h('div', { class: 'mono', style: 'color:#FFC83D' }, 'pulse 1.00 ms');
  const strip = [['1.00', '0°'], ['1.25', '45°'], ['1.50', '90°'], ['2.00', '180°']].map(([m, a]) => h('div', { class: 'chip', style: 'border-style:dashed;display:grid;place-items:center' }, `${m} → ?`));
  const fillStrip = (i) => { const [m, a] = [['1.00', '0°'], ['1.25', '45°'], ['1.50', '90°'], ['2.00', '180°']][i]; strip[i].textContent = `${m} → ${a}`; strip[i].style.cssText += ';border-style:solid;background:#1FA898'; };
  const task = h('div', { style: 'font-size:19px;line-height:1.5;background:#FFF1C9;border-left:6px solid #FFC83D;border-radius:10px;padding:10px 14px' });
  const sigBox = h('div', { style: 'background:#1B1F3B;border-radius:14px;padding:12px;color:#FFF8EC' }, h('div', { style: 'display:flex;justify-content:space-between;font-size:16px' }, h('b', { style: 'font:600 15px Chakra;letter-spacing:.08em;color:#FFC83D' }, 'SIGNAL'), h('span', { class: 'mono' }, 'one pulse every 20 ms')), scope, msLbl);
  const patLbl = h('div', { style: 'font:600 15px Chakra;letter-spacing:.08em' }, 'PATTERN STRIP'), patRow = h('div', { style: 'display:grid;grid-template-columns:repeat(4,1fr);gap:8px' }, strip);
  const dialNote = h('div', { style: 'text-align:center;font:800 18px Nunito;color:#c2410c;min-height:26px' }, '');
  const panel = h('div', { class: 'card', style: 'width:1080px;max-width:none;display:grid;grid-template-columns:480px minmax(0,1fr);gap:24px;align-items:start' },
    h('div', {}, dial, angleLbl, dialNote),
    h('div', { style: 'display:flex;flex-direction:column;gap:14px' }, sigBox, patLbl, patRow, task, grip.el));
  // One idea at a time: the dial first, then the signal, then the pattern and the task.
  const later = [sigBox, patLbl, patRow, task];
  later.forEach((e) => (e.style.visibility = 'hidden'));
  const reveal = (...els) => els.forEach((e) => { e.style.visibility = ''; gsap.fromTo(e, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.45 }); });
  ui.cardLayer.append(panel);
  gsap.set(needle, { svgOrigin: '230 250', rotation: 0 });
  panel.style.top = '384px';
  gsap.fromTo(panel, { opacity: 0, y: 20, xPercent: -50, yPercent: -50 }, { opacity: 1, y: 0, xPercent: -50, yPercent: -50, duration: 0.5 });
  let cur = 0;
  const setNeedle = (deg, dur = 0.35) => { cur = deg; angleLbl.textContent = `${Math.round(deg)}°`; return gsap.to(needle, { rotation: deg, duration: dur, ease: 'power2.out', onUpdate: () => audio.whirr(1) }); };
  drawTrace(1.0);
  // Optional nudge: drag the horn, it pushes back.
  let nudged = false;
  needle.addEventListener('pointerdown', (e) => {
    const r = dial.getBoundingClientRect();
    const mv = (ev2) => { const a = Math.atan2(r.top + (250 / 330) * r.height - ev2.clientY, (230 / 460) * r.width + r.left - ev2.clientX); gsap.set(needle, { rotation: Math.max(0, Math.min(180, (a * 180) / Math.PI)) }); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); gsap.to(needle, { rotation: cur, duration: 0.9, ease: 'elastic.out(1,0.35)' }); if (!nudged) { nudged = true; ev.event('servo_nudged_unprompted'); ui.toast('Same signal, same angle. It pushes back.'); } };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  });

  // See it first: without a servo, a joint set to 90° slowly sags.
  await setNeedle(90, 0.6);
  dialNote.textContent = 'An ordinary motor: it drifts…';
  await gsap.to(needle, { rotation: 58, duration: 2.6, ease: 'sine.in', onUpdate: () => { angleLbl.textContent = `${Math.round(gsap.getProperty(needle, 'rotation'))}°`; } });
  await ui.say('Dr Meera', 'Mk3 lifts, but the joints drift. Each joint needs a servo that holds an exact angle.');
  dialNote.textContent = '';
  await ui.say('Dr Meera', 'A servo is a motor that holds an angle. You choose the angle with a pulse.');
  reveal(sigBox);
  // Worked example: 1.50 ms → 90°, then a nudge.
  drawTrace(1.5); msLbl.textContent = 'pulse 1.50 ms';
  await setNeedle(90, 0.8); fillStrip(2);
  await gsap.to(needle, { rotation: 112, duration: 0.3 }); await gsap.to(needle, { rotation: 90, duration: 0.9, ease: 'elastic.out(1,0.35)' });
  await ui.say('Dr Meera', 'Same signal, same angle. It holds.');
  reveal(patLbl, patRow, task);

  const slider = g.slider('Pulse length', { min: 1, max: 2, step: 0.05, value: 1.5, fmt: (v) => `${v.toFixed(2)} ms`, keys: 'arrowleft/arrowright', onInput: (v) => { drawTrace(v); msLbl.textContent = `pulse ${v.toFixed(2)} ms`; } });
  const set = h('button', { class: 'btn' }, 'Set angle');
  ui.setTray(h('div', { class: 'panelbox coach' }, slider.el), set);
  slider.input.addEventListener('input', () => slider.el.closest('.panelbox')?.classList.remove('coach'), { once: true });

  const run = async (joint, target, prompt) => {
    task.innerHTML = prompt;
    let attempts = 0;
    g.setHints([
      { text: 'What did 1.50 ms give?' },
      { text: 'Half of 90° needs what pulse, between 1.00 and 1.50?' },
      { text: 'The strip with only 1.00 and 1.50 filled.', show: () => { fillStrip(0); fillStrip(2); } },
    ], async () => { const ms = 1 + target / 180; slider.set(ms); drawTrace(ms); await setNeedle(target, 0.6); });
    while (true) {
      await new Promise((r) => (set.onclick = r));
      attempts++;
      const ms = +slider.input.value, a = servoAngle(ms);
      await setNeedle(a);
      if (a === target) break;
      audio.soft();
      if (joint === 'gripper') {
        const r = await grip.close(a);
        ui.toast(r === 'slip' ? `Too loose: ${a}°. The mango slips out. Close a little more.` : `⚠ Too tight: ${a}°. Splat. Firm, not crushing.`, 2600);
        await wait(600); grip.reset(true);
      }
      else ui.toast(`That pulse gives ${a}°. It stops there and holds.`);
      if (await g.fail()) break;
    }
    if (joint === 'gripper') { await grip.close(target); ui.toast('45°: firm, not crushing. It holds.', 2200); }
    ev.event('servo_angle_set', { joint, pulse: 1 + target / 180, attempts });
    audio.good();
  };
  await run('base', 0, '<b>1.</b> Set the <b>base</b> to <b>0°</b>.');
  fillStrip(0);
  ui.addLog('S8 · base', '1.00 ms → 0°.', 'ok');
  await ui.say('Vajrabahu', 'Remember Anaya. Firm, not crushing.');
  await ui.say('Dr Meera', 'Safe close is 45°.');
  grip.show();
  const scopeBox = grip.el.parentElement.firstElementChild;
  scopeBox.style.display = 'none';
  await run('gripper', CONFIG.s8.safeGrip, '<b>2.</b> Set the <b>gripper’s safe close</b>: <b>45°</b>.');
  fillStrip(1); fillStrip(3);
  scopeBox.style.display = '';
  ui.addLog('S8 · gripper', '1.25 ms → 45° safe close.', 'ok');
  ui.toast('Pattern: 1.00 → 0°, 1.25 → 45°, 1.50 → 90°, 2.00 → 180°', 3200);
  await wait(2200);
  ui.clearTray();
  await gsap.to(panel, { opacity: 0, duration: 0.4 }); panel.remove();
}

// ---------------------------------------------------------------- S9 Wire, map, drive: Mk4
const PICK = { x: 11.0, y: -4.8 };  // 12 cm from the shoulder
const DROP = { x: 14.6, y: 6.5 };   // 16 cm from the shoulder (clinic roof)
export async function s9(g) {
  const { ui, ev, rig, stage, audio, A } = g;
  await ui.transition(() => { g.clearSet(); ui.setMk('Mk3', '4 DOF · being wired'); return g.backdrop(); });
  const steps = ['A · Chain', 'B · Wire', 'C · Map', 'D · Run'].map((t) => h('span', { class: 'chip', style: 'font-family:Nunito;font-weight:800;height:38px' }, t));
  const stepper = h('div', { style: 'position:absolute;left:40px;bottom:40px;display:flex;gap:6px' }, steps);
  ui.cardLayer.append(stepper);
  const stepOn = (i) => steps.forEach((s, j) => { s.classList.toggle('sel', j === i); if (j < i) { s.style.background = '#1FA898'; s.textContent = s.textContent.replace(/^(\w).*/, '$1 ✓'); } });
  await ui.say('Dr Meera', 'Last job: connect his hand to yours. Joystick, Nano, servo.');
  // Your own chain first (brain → nerve → muscle), then the robot's.
  if (location.hash !== '#s9d') {
    stepper.style.visibility = 'hidden';
    await twinSignal(g, { first: true });
    stepper.style.visibility = '';
    await ui.say('Dr Meera', "The Nano is the arm's brain. It reads your joystick and tells each servo where to go.");
  }

  const map = { 'L-X': 'base', 'L-Y': 'shoulder' };
  const testRun = location.hash === '#s9d';
  if (testRun) Object.assign(map, { 'R-X': 'elbow', 'R-Y': 'gripper' });
  if (!testRun) {
  // A · order the chain
  stepOn(0);
  ui.goal('Put the signal chain in order', ['Tap the 3 cards in the order the signal travels', 'Press Send a signal']);
  const C = [['Joystick', 'sends a number, 0–1023'], ['Nano', 'reads it, decides, makes the pulse'], ['Servo', 'turns to the angle']];
  let order = [];
  const slots = h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:40px;margin:18px 0;position:relative' }, [0, 1, 2].map(() => h('div', { style: 'height:110px;border:2px dashed #23284A;border-radius:14px;display:grid;place-items:center;color:#8a8fb0' }, 'drop here')));
  const dot = h('div', { style: 'position:absolute;left:0;top:50%;width:18px;height:18px;margin-top:-9px;border-radius:50%;background:#F0644A;box-shadow:0 0 14px #F0644A;opacity:0' });
  slots.append(dot);
  const pool = h('div', { style: 'display:flex;gap:12px;justify-content:center' });
  const cardsA = shuffle(C).map(([t, d]) => { const b = h('button', { class: 'choice', style: 'width:220px' }, h('b', {}, t), h('br'), d); b.onclick = () => { if (order.includes(t)) return; order.push(t); slots.children[order.length - 1].replaceChildren(h('div', { style: 'text-align:center;padding:8px' }, h('b', {}, t), h('br'), d)); b.style.visibility = 'hidden'; audio.click(); }; return b; });
  pool.append(...cardsA);
  const checkA = h('button', { class: 'btn' }, 'Send a signal');
  const resetA = h('button', { class: 'btn ghost' }, 'Reset');
  const cardA = ui.customCard(h('div', { style: 'width:860px' }, h('h2', {}, 'Put the signal chain in order'), h('p', {}, 'Tap the cards in the order the signal travels.'), slots, pool));
  ui.setTray(resetA, checkA);
  resetA.onclick = () => { order = []; [...slots.children].slice(0, 3).forEach((s) => s.replaceChildren('drop here')); cardsA.forEach((b) => (b.style.visibility = '')); };
  g.setHints([{ text: 'Which part decides what the servo does?' }, { text: 'Watch where the signal dot stops.' }, { text: 'The joystick only sends a number. The Nano decides. The servo turns.' }], async () => { order = C.map((c) => c[0]); });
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
  audio.good(); await wait(500); await cardA.close();

  // B · wire the shoulder (base is the worked example)
  stepOn(1);
  ui.goal('Wire the shoulder', ['Watch Dr Meera wire the base', 'Tap a pin, then the pin it connects to', 'Make both shoulder wires']);
  const PINS = { LX: [80, 70], LY: [80, 110], RX: [80, 170], RY: [80, 210], A0: [330, 60], A1: [330, 95], A2: [330, 130], A3: [330, 165], D3: [470, 60], D5: [470, 95], D6: [470, 130], D9: [470, 165], Base: [700, 60], Shoulder: [700, 110], Elbow: [700, 160], Gripper: [700, 210] };
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const board = sv('svg', { width: 780, height: 270, viewBox: '0 0 780 270' });
  board.append(sv('rect', { x: 20, y: 30, width: 120, height: 210, rx: 14, fill: '#2E3462' }), sv('rect', { x: 300, y: 30, width: 200, height: 160, rx: 10, fill: '#1F6E8C' }), sv('rect', { x: 640, y: 30, width: 120, height: 210, rx: 14, fill: '#2E3462' }));
  const lab = (x, y, t, c = '#FFF8EC') => { const e = sv('text', { x, y, 'font-family': 'Mono', 'font-size': 13, fill: c, 'text-anchor': 'middle' }); e.textContent = t; board.append(e); };
  lab(80, 22, 'JOYSTICKS', '#23284A'); lab(400, 22, 'ARDUINO NANO', '#23284A'); lab(700, 22, 'SERVOS', '#23284A');
  const wires = sv('g', {}); board.append(wires);
  const pinEls = {};
  for (const [k, [x, y]] of Object.entries(PINS)) {
    const c = sv('circle', { cx: x, cy: y, r: 11, fill: '#FFC83D', stroke: '#23284A', 'stroke-width': 3, style: 'cursor:pointer' });
    board.append(c); pinEls[k] = c;
    lab(x + (x < 200 ? 34 : x > 600 ? -50 : x < 400 ? -30 : 30), y + 4, k.replace('LX', 'L-X').replace('LY', 'L-Y').replace('RX', 'R-X').replace('RY', 'R-Y'));
  }
  const wire = (a, b, color = '#1FA898', dash) => { const [x1, y1] = PINS[a], [x2, y2] = PINS[b]; const p = sv('path', { d: `M${x1} ${y1} C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`, stroke: color, 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round' }); if (dash) p.setAttribute('stroke-dasharray', '8 6'); wires.append(p); const L = p.getTotalLength ? 600 : 0; p.style.strokeDasharray = dash ? '8 6' : `${L}`; if (!dash) gsap.fromTo(p, { strokeDashoffset: L }, { strokeDashoffset: 0, duration: 0.7 }); return p; };
  // Sparks where a wire seats on a pin: a white-hot flash and a spray of short streaks (red fizzle + smoke when wrong).
  const spark = (k, bad = false, delay = 0) => gsap.delayedCall(delay, () => {
    const [x, y] = PINS[k], gS = sv('g', { style: 'pointer-events:none' }); board.append(gS);
    const flash = sv('circle', { cx: x, cy: y, r: 6, fill: bad ? '#ff6a4a' : '#fff6d8' }); gS.append(flash);
    gsap.fromTo(flash, { attr: { r: 4 }, opacity: 1 }, { attr: { r: bad ? 16 : 22 }, opacity: 0, duration: 0.35, ease: 'power2.out' });
    for (let i = 0; i < (bad ? 6 : 12); i++) {
      const a = Math.random() * Math.PI * 2, d = 18 + Math.random() * 34, l = sv('line', { x1: x, y1: y, x2: x, y2: y, stroke: bad ? '#ff5a3a' : (i % 3 ? '#FFC83D' : '#fffbe8'), 'stroke-width': 2.2, 'stroke-linecap': 'round' });
      gS.append(l);
      const ex = x + Math.cos(a) * d, ey = y + Math.sin(a) * d + 10;   // they fall a little
      gsap.fromTo(l, { attr: { x1: x, y1: y, x2: x, y2: y }, opacity: 1 }, { attr: { x1: x + Math.cos(a) * d * 0.6, y1: y + Math.sin(a) * d * 0.6 + 4, x2: ex, y2: ey }, opacity: 0, duration: 0.3 + Math.random() * 0.25, ease: 'power2.out' });
    }
    if (bad) for (let i = 0; i < 3; i++) {
      const c = sv('circle', { cx: x, cy: y, r: 5, fill: 'rgba(120,120,130,.55)' }); gS.append(c);
      gsap.to(c, { attr: { cy: y - 30 - i * 10, cx: x + (i - 1) * 8, r: 11 }, opacity: 0, duration: 1 + i * 0.2, ease: 'sine.out' });
    }
    audio.snap();
    gsap.delayedCall(1.4, () => gS.remove());
  });
  const cardB = ui.customCard(h('div', { style: 'width:820px' }, h('h2', {}, 'Wire the shoulder'), h('p', { id: 'wtxt' }, 'Watch Dr Meera wire the base first.'), board));
  await wait(600);
  wire('LX', 'A0'); spark('LX'); spark('A0', false, 0.45); await wait(700); wire('D3', 'Base'); spark('D3'); spark('Base', false, 0.45); await wait(500);
  wire('RX', 'A2', '#8E93B8', true); wire('RY', 'A3', '#8E93B8', true); wire('D6', 'Elbow', '#8E93B8', true); wire('D9', 'Gripper', '#8E93B8', true);
  await ui.say('Dr Meera', 'Left stick X to A0, Nano D3 to the base servo. Your turn: the shoulder.');
  cardB.el.querySelector('#wtxt').textContent = 'Tap a pin, then the pin it connects to. Make the two shoulder wires.';
  const need = [['LY', 'A1'], ['D5', 'Shoulder']];
  const made = [];
  let first = null, bTries = 0;
  const pinTapped = signal();
  Object.entries(pinEls).forEach(([k, c]) => c.addEventListener('click', () => pinTapped.resolve && (pinTapped._k = k, pinTapped.resolve(k))));
  g.setHints([{ text: 'Which joint didn’t move? Follow its servo back to the Nano.' }, { text: 'The left stick’s Y axis goes into the pin right under A0.' }, { text: 'Watch the base wiring again.', show: async () => { wire('LX', 'A0', '#FFC83D'); await wait(600); wire('D3', 'Base', '#FFC83D'); } }],
    async () => { for (const [a, b] of need.filter((n) => !made.some((m) => m[0] === n[0]))) { wire(a, b); made.push([a, b]); await wait(500); } });
  while (made.length < 2) {
    const k = await new Promise((r) => { Object.entries(pinEls).forEach(([kk, c]) => (c.onclick = () => r(kk))); });
    audio.click();
    if (!first) { first = k; pinEls[k].setAttribute('fill', '#F0644A'); continue; }
    const pair = [first, k];
    pinEls[first].setAttribute('fill', '#FFC83D'); first = null;
    const match = need.find((n) => (n[0] === pair[0] && n[1] === pair[1]) || (n[0] === pair[1] && n[1] === pair[0]));
    bTries++;
    if (match && !made.includes(match)) { wire(match[0], match[1]); spark(match[0]); spark(match[1], false, 0.45); made.push(match); audio.good(); }
    else { const p = wire(pair[0], pair[1], '#F0644A'); spark(pair[1], true, 0.35); audio.soft(); ui.toast('Wrong pin: the shoulder servo stays still.'); gsap.to(p, { opacity: 0, delay: 1.2, onComplete: () => p.remove() }); if (await g.fail()) break; }
  }
  ev.event('wiring_correct', { attempts: bTries });
  await wait(700); await cardB.close();

  // C · map four axes to four joints
  stepOn(2);
  ui.goal('Give every joint its own stick', ['Pick one joystick axis for each of the 4 joints', 'No axis twice', 'Press Check my map']);
  const AX = ['L-X', 'L-Y', 'R-X', 'R-Y'], JN = ['base', 'shoulder', 'elbow', 'gripper'];
  // (map declared above)
  const grid = h('div', { style: 'display:grid;grid-template-columns:90px repeat(4,1fr);gap:8px;align-items:center;margin-top:12px' });
  const renderGrid = () => {
    grid.innerHTML = '';
    grid.append(h('span'), ...JN.map((j) => h('b', { style: 'text-align:center' }, j)));
    AX.forEach((a) => { grid.append(h('b', { class: 'mono' }, a)); JN.forEach((j) => grid.append(h('button', { class: `chip ${map[a] === j ? 'sel' : ''}`, 'aria-label': `${a} to ${j}`, onclick: () => { map[a] = j; audio.click(); renderGrid(); } }, map[a] === j ? '●' : ''))); });
  };
  renderGrid();
  const checkC = h('button', { class: 'btn' }, 'Check my map');
  const cardC = ui.customCard(h('div', { style: 'width:720px' }, h('h2', {}, 'Map 4 axes to 4 joints'), h('p', {}, 'One axis per joint, in any order you like. Centre (about 512) holds; past 700 is +2° a tick; below 300 is −2° a tick.'), grid));
  ui.setTray(checkC);
  g.setHints([{ text: 'Each joint needs exactly one axis.' }, { text: 'If two axes share a joint, one joint gets no control.' }, { text: 'A map that works: L-X base, L-Y shoulder, R-Y elbow, R-X gripper.' }], async () => { Object.assign(map, { 'L-X': 'base', 'L-Y': 'shoulder', 'R-Y': 'elbow', 'R-X': 'gripper' }); renderGrid(); });
  while (true) {
    await new Promise((r) => (checkC.onclick = r));
    const used = AX.map((a) => map[a]);
    if (used.every(Boolean) && new Set(used).size === 4) break;
    audio.soft(); ui.toast(new Set(used.filter(Boolean)).size < used.filter(Boolean).length ? 'Two axes on one joint: both would move together.' : 'Every axis needs a joint.');
    if (await g.fail()) break;
  }
  ev.event('map_complete', { map: { ...map } });
  ui.clearTray(); await cardC.close();

  // D · the medicine run, in 3D
  }
  stepOn(3);
  ui.goal('Get the crate to the clinic', ['Drive with the map you made: left stick WASD, right stick arrows', 'Grab the crate at “pick”, drop it on the clinic roof', 'Beat 90 seconds. Retries are fine']);
  let crateM, stand;
  await ui.transition(() => {
    g.lab({ blur: 3 });
    g.setPlate(A.s9_clinic || A.lab, { blur: 3, dim: 0.1 });
    rig.setMode('mk4', 8);
    rig.set({ base: 0, shoulder: 50, elbow: -60, grip: 0 });
    const p = rig.planeToWorld(PICK.x, PICK.y), d = rig.planeToWorld(DROP.x, DROP.y);
    stand = block(3, p.y - 1, 3, 0x6b4a32); stand.position.set(p.x, (p.y - 1) / 2, 0);
    const roof = clinic(6, d.y - 1.35, 5); roof.position.set(d.x + 1, 0, 0);
    const door = new THREE.Group();
    crateM = crate(2); crateM.position.set(p.x, p.y - 0.2, 0);
    g.set.add(stand, roof, door, crateM);
    stage.cut({ pos: [-24, 22, 58], look: [7, 6, 0], fov: 30 });
  });
  // Ghost of the previous run: a faint copy of the arm that replays it, so every retry is a race.
  const ghost = new Rig(stage);
  const gMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.26, depthWrite: false });
  ghost.root.traverse((o) => { if (o.isMesh) o.material = gMat; });
  ghost.root.position.copy(rig.root.position); ghost.root.rotation.copy(rig.root.rotation);
  ghost.setMode('mk4', 8); ghost.root.visible = false; ghost.root.renderOrder = 2;
  g.set.add(ghost.root);
  let lastRun = null, cur = [], ghostTag = null;
  g.measure({ cx: 8, cy: 8, span: 30 }, 1.6);
  ui.pin('pick · 12 cm', () => rig.planeToWorld(PICK.x, PICK.y + 2));
  const dropPin = ui.pin('clinic · 16 cm', () => rig.planeToWorld(DROP.x, DROP.y + 2.2));
  await ui.say('Dr Meera', 'The rooftop clinic needs this crate. Ninety seconds. Retries are fine.');

  // twin joysticks + keyboard + gamepad → 0..1023 per axis
  const val = { 'L-X': 512, 'L-Y': 512, 'R-X': 512, 'R-Y': 512 };
  const stick = (side, xa, ya, keys) => {
    const knob = h('div', { style: 'position:absolute;left:24px;top:24px;width:36px;height:36px;border-radius:50%;background:#23284A' });
    const pad = h('div', { 'aria-label': `${side} joystick`, style: 'position:relative;width:84px;height:84px;border-radius:50%;background:rgba(35,40,74,.12);border:2px solid #23284A;touch-action:none' }, knob);
    let drag = null;
    const setFrom = (e) => { const r = pad.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } val[xa] = Math.round(512 + x * 511); val[ya] = Math.round(512 - y * 511); knob.style.transform = `translate(${x * 24}px, ${y * 24}px)`; };
    pad.addEventListener('pointerdown', (e) => { drag = true; pad.setPointerCapture(e.pointerId); setFrom(e); });
    pad.addEventListener('pointermove', (e) => drag && setFrom(e));
    pad.addEventListener('pointerup', () => { drag = false; val[xa] = val[ya] = 512; knob.style.transform = ''; });
    return { el: h('div', { style: 'display:flex;gap:10px;align-items:center' }, side === 'Left' ? pad : null, h('div', { style: 'font-size:13px;line-height:1.4' }, h('b', {}, side), ` · ${keys}`, h('br'), `X ${map[xa]} · Y ${map[ya]}`), side === 'Right' ? pad : null), xa, ya, keys };
  };
  const L = stick('Left', 'L-X', 'L-Y', 'WASD'), R = stick('Right', 'R-X', 'R-Y', 'arrows');
  const tracer = h('div', { class: 'mono', style: 'background:#23284A;color:#FFF8EC;border-radius:12px;padding:8px 14px;font-size:14px;min-width:520px;text-align:center' }, 'Push a stick: watch the signal travel.');
  const timerEl = h('span', { class: 'mono' }, '1:30');
  const reset = h('button', { class: 'btn ghost' }, 'Retry');
  ui.setTray(h('div', { style: 'display:flex;flex-direction:column;gap:8px;align-items:center' }, tracer, h('div', { class: 'panelbox', style: 'gap:30px' }, L.el, timerEl, reset, R.el)));
  const KEYS = { 'L-X': ['a', 'd'], 'L-Y': ['s', 'w'], 'R-X': ['arrowleft', 'arrowright'], 'R-Y': ['arrowdown', 'arrowup'] };
  const LIM = { base: [-90, 90], shoulder: [-30, 95], elbow: [-160, 160], gripper: [0, 45] };
  const pinOf = CONFIG.s9.servoPins;
  let attached = false, t0 = performance.now(), runs = 1, done = false, lastTick = 0, gentle = false;
  const p0 = rig.planeToWorld(PICK.x, PICK.y);
  const resetRun = () => {
    if (cur.length > 20) lastRun = cur;
    cur = [];
    attached = false; crateM.position.set(p0.x, p0.y - 0.2, 0); t0 = performance.now();
    rig.set({ base: 0, shoulder: 50, elbow: -60, grip: 0 }, 0.4);
    if (lastRun) {
      ghost.root.visible = true; ghost.set(lastRun[0].a);
      if (!ghostTag) ghostTag = ui.pin('your last run', () => ghost.tipWorld().add(new THREE.Vector3(0, 2.4, 0)));
      ghostTag.el.style.opacity = 1; gsap.to(ghostTag.el, { opacity: 0, delay: 2.5, duration: 0.6 });
      ui.toast('Race your ghost: the faint arm is your last run.', 2400);
    }
    stage.invalidate();
  };
  reset.onclick = () => { resetRun(); runs++; ev.event('retry_unprompted'); };
  g.setHints([{ text: 'Close the gripper on the crate with the axis you mapped to it.' }, { text: 'Lift to the clinic, then open the gripper above the roof.' }, { text: 'The gripper must be closed to 45°, or the crate slips. Watch one run.', show: () => g.hints.assist() }], async () => {
    const s1 = ik(8, 12, PICK.x, PICK.y); await rig.set({ shoulder: s1.shoulder, elbow: s1.elbow, grip: 0 }, 1); await rig.set({ grip: 45 }, 0.5); attached = true;
    const s2 = ik(8, 12, DROP.x, DROP.y + 1.5); await rig.set({ shoulder: s2.shoulder, elbow: s2.elbow }, 1.4); await rig.set({ grip: 0 }, 0.4);
  });
  const finished = signal();
  const keyed = {};
  const loop = (now) => {
    if (done) return;
    // gamepad
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
    if (gp) { const ax = (i) => Math.round(512 + (gp.axes[i] || 0) * 511); val['L-X'] = ax(0); val['L-Y'] = 1023 - ax(1); val['R-X'] = ax(2); val['R-Y'] = 1023 - ax(3); }
    for (const [a, [dn, up]] of Object.entries(KEYS)) {
      if (g.keys[up]) { val[a] = 900; keyed[a] = true; }
      else if (g.keys[dn]) { val[a] = 120; keyed[a] = true; }
      else if (keyed[a]) { val[a] = 512; keyed[a] = false; }
    }
    if (now - lastTick > 1000 / CONFIG.s9.ticksPerSec) {
      lastTick = now;
      let moved = null;
      for (const a of Object.keys(val)) {
        const v = val[a], j = map[a];
        const step = v > CONFIG.s9.hi ? CONFIG.s9.stepDeg : v < CONFIG.s9.lo ? -CONFIG.s9.stepDeg : 0;
        if (!step) continue;
        const key = j === 'gripper' ? 'grip' : j;
        const nv = Math.max(LIM[j][0], Math.min(LIM[j][1], rig.angles[key] + step));
        rig.set({ [key]: nv }); moved = { a, v, j, ang: nv }; audio.whirr(1.5);
      }
      if (moved) {
        const servo = moved.j === 'gripper' ? moved.ang : Math.max(0, Math.min(180, moved.ang + 90));
        tracer.innerHTML = `${moved.a} <b style="color:#FFC83D">${moved.v}</b> → Nano: ${moved.v > 700 ? 'above 700, +2°' : 'below 300, −2°'} a tick → ${pinOf[moved.j]} pulse <b style="color:#FFC83D">${(1 + servo / 180).toFixed(2)} ms</b> → ${moved.j} ${Math.round(moved.ang)}°`;
      }
      const el = now - t0;
      cur.push({ t: el, a: { ...rig.angles } });
      if (lastRun && ghost.root.visible) {
        let k = 0; while (k < lastRun.length - 1 && lastRun[k + 1].t <= el) k++;
        ghost.set(lastRun[k].a);
        if (k >= lastRun.length - 1) ghost.root.visible = false;
      }
      // crate physics, simplified: grip ≥ 40 near the crate picks it up; opening drops it
      const tip = rig.tipWorld();
      if (!attached && rig.angles.grip >= 40 && tip.distanceTo(crateM.position) < 2.2) { attached = true; audio.good(); }
      if (attached) {
        if (rig.angles.grip < 40) {
          attached = false;
          const d = rig.planeToWorld(DROP.x, DROP.y);
          if (Math.abs(tip.x - d.x) < 2.6 && Math.abs(tip.y - d.y) < 3.2) { gentle = tip.y - 1.4 - (d.y + 0.2) < 1.2; crateM.position.set(tip.x, tip.y - 1.4, 0); done = true; finished.resolve(true); }
          else {
            if (Math.abs(tip.x - d.x) < 5 && Math.abs(tip.y - d.y) < 6) { audio.whoosh(); ui.toast('So close! Line it up over the roof.', 1800); } gsap.to(crateM.position, { y: 0.8, duration: 0.5, ease: 'bounce.out', onUpdate: () => stage.invalidate() }); ui.toast('The crate slips. Try again.'); ui.addLog('S9 · run', 'Crate slipped.', 'warn'); setTimeout(resetRun, 1200); g.fail(); }
        } else crateM.position.set(tip.x, tip.y - 1.4, tip.z);
        stage.invalidate();
      }
      const left = Math.max(0, 90 - (now - t0) / 1000);
      timerEl.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
      if (left <= 0) { ui.toast('Time! Try the run again.'); resetRun(); runs++; g.fail(); }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // hint 3's assist may finish the run itself
  await finished;
  ghost.root.visible = false; if (ghostTag) ghostTag.remove();
  {
    const d = rig.planeToWorld(DROP.x, DROP.y);
    const secs = Math.round((performance.now() - t0) / 1000);
    const beatGhost = lastRun && secs * 1000 < lastRun[lastRun.length - 1].t;
    stage.shot({ pos: [d.x - 10, d.y + 6, 30], look: [d.x, d.y, 0], fov: 30 }, 0.5, 'power2.out');
    gsap.globalTimeline.timeScale(0.3);                       // slow-motion on the drop
    await gsap.to(crateM.position, { y: d.y + 0.2, x: d.x, duration: 0.5, ease: 'bounce.out', onUpdate: () => stage.invalidate() });
    gsap.globalTimeline.timeScale(1);
    rig.sparks(d.clone().add(new THREE.Vector3(0, 1, 0)), { color: 0x5fe0cf });
    stage.shake(0.5, 0.4); audio.thud(); audio.crowd();
    ui.toast(gentle ? `Gentle drop! Delivered in ${secs} s${beatGhost ? ' · you beat your ghost' : ''}` : `Delivered in ${secs} s${beatGhost ? ' · you beat your ghost' : ''}`, 3000);
    if (gentle) ev.event('gentle_drop');
    await wait(1400);
    g.measure({ cx: 8, cy: 8, span: 30 }, 0.8);
  }
  ev.event('pick_drop', { success: true, attempts: runs, time: Math.round((performance.now() - t0) / 1000) });
  ui.addLog('S9 · run', 'Medicine delivered to the clinic.', 'ok');
  audio.good();
  dropPin.set('✓ delivered', 'ok');
  ui.clearTray(); stepper.remove();
  await g.ceremony('hand');
  rig.sweep();
  await ui.levelUp('Mk4');
  ui.setMk('Mk4', '4 DOF · controlled');
  // Vajrabahu flexes the full-size arm.
  const s = await ui.panels([{ layers: [{ img: A.lab, depth: 0.2 }, ...(A.sheet_vajra_flex ? [{ sprite: A.sheet_vajra_flex, aspect: SHEET_ASPECT.vajra_flex, height: 560, depth: 0.9, anim: 'rise', style: 'left:calc(50% - 160px);bottom:12%' }] : A.vajra_mk4 ? [{ img: A.vajra_mk4, depth: 0.9, anim: 'rise' }] : [])], who: 'Vajrabahu', line: 'It listens now. To you, and to me.', cam: { from: 1.08, to: 1.0 }, ms: 4200 }], { skipFrom: 9 });
  await s.hide();
}
