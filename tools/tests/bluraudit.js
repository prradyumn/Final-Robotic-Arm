// Blur audit (injected into test pages): every 400 ms, while the spotlight (#spot) or the comparison mask
// (.twin-mask) is up, report robot joints and usable controls that sit under the blur.
(() => {
  const seen = new Set();
  const note = (kind, what, line) => {
    const key = kind + '|' + what + '|' + line;
    if (seen.has(key)) return; seen.add(key);
    const msg = JSON.stringify({ hash: location.hash, kind, what, line, t: Math.round(performance.now() / 100) / 10 });
    console.log('BLURAUDIT ' + msg);
  };
  const zOf = (el, o) => { let a = el; while (a && a.parentElement !== o) a = a.parentElement; if (!a) return -1; const z = parseInt(getComputedStyle(a).zIndex); return isNaN(z) ? 0 : z; };
  setInterval(() => {
    const G = window.__game; if (!G || !G.ui || !G.ui.overlay) return;
    const ui = G.ui, o = ui.overlay;
    const q = o.getBoundingClientRect(), k = o.offsetWidth / (q.width || 1);
    const toO = (x, y) => ({ x: (x - q.left) * k, y: (y - q.top) * k });
    const layers = [];
    const sp = ui.spotEl;
    if (sp && sp.classList.contains('on') && +getComputedStyle(sp).opacity > 0.3) {
      const E = [...(sp._m || '').matchAll(/ellipse (\d+)px (\d+)px at (-?\d+)px (-?\d+)px, transparent ([\d.]+)%/g)].map((m) => ({ rx: +m[1], ry: +m[2], cx: +m[3], cy: +m[4], f: +m[5] / 100 }));
      layers.push({ name: 'spot', z: 8, sharp: (x, y) => E.some((e) => ((x - e.cx) / e.rx) ** 2 + ((y - e.cy) / e.ry) ** 2 <= Math.max(e.f, 0.55) ** 2) });
    }
    const tm = document.querySelector('.twin-mask.on');
    if (tm && +getComputedStyle(tm).opacity > 0.3) {
      const m = (tm.style.maskImage || tm.style.webkitMaskImage || '').match(/(?:circle )?([\d.]+)px at (-?[\d.]+)px (-?[\d.]+)px/);
      if (m) layers.push({ name: 'twin', z: 3, sharp: (x, y) => Math.hypot(x - m[2], y - m[3]) <= +m[1] });   // no hole = the solo "your arm" page, on purpose
    }
    if (!layers.length) return;
    const say = document.querySelector('#say:not(.hidden) .txt');
    const line = say ? say.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) : '(no line)';
    const rig = G.rig, st = G.stage;
    if (rig && rig.root && rig.root.visible && st && G.ui.overlay) {
      const pts = {};
      try { pts.shoulder = rig.shoulderWorld(); pts.tip = rig.tipWorld(); pts.elbow = rig.elbow.getWorldPosition(rig.shoulderWorld().clone()); } catch (e) {}
      for (const [n, v] of Object.entries(pts)) {
        const s = st.toScreen(v); if (!s || s.x < 0 || s.y < 0 || s.x > o.offsetWidth || s.y > o.offsetHeight) continue;
        for (const L of layers) if (!L.sharp(s.x, s.y)) note(L.name, 'robot ' + n, line);
      }
    }
    const all = o.querySelectorAll('*');
    for (const el of all) {
      if (el.closest('#hud, #say, #qa, .hidden, #spot')) continue;
      const cs = getComputedStyle(el);
      if (!/pointer|grab/.test(cs.cursor) || el.disabled) continue;
      if (el.parentElement && /pointer|grab/.test(getComputedStyle(el.parentElement).cursor)) continue;
      const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
      if (cs.visibility === 'hidden' || cs.pointerEvents === 'none') continue;
      let op = 1, a = el; while (a && a !== o) { op *= +getComputedStyle(a).opacity; a = a.parentElement; } if (op < 0.25) continue;
      const c = toO(r.left + r.width / 2, r.top + r.height / 2);
      if (c.x < 0 || c.y < 0 || c.x > o.offsetWidth || c.y > o.offsetHeight) continue;
      const z = zOf(el, o);
      const label = (el.getAttribute('aria-label') || el.textContent || el.className || el.tagName).toString().replace(/\s+/g, ' ').trim().slice(0, 32);
      for (const L of layers) if (z < L.z && !L.sharp(c.x, c.y)) note(L.name, 'control "' + label + '"', line);
    }
  }, 400);
})();
