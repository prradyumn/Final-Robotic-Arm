// Frame pacing check (no browser): the stage/world frame cap run against vsync with ±0.5 ms timing jitter.
// Every row must read a single cadence (e.g. 2:100%) with the slack. Run: node tools/tests/pacing.mjs
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function run(hz, minFrame, slack) {
  const v = 1000 / hz; let last = 0, prev = null; const gaps = {};
  for (let i = 0; i < 3000; i++) {
    const now = i * v + (rnd() - 0.5) * 1.0;
    if (now - last < minFrame - slack) continue; last = now;
    if (prev !== null) { const k = Math.round((now - prev) / v); gaps[k] = (gaps[k] || 0) + 1; }
    prev = now;
  }
  const tot = Object.values(gaps).reduce((a, b) => a + b, 0), fps = hz / Object.entries(gaps).reduce((a, [k, n]) => a + k * n, 0) * tot;
  return `${Object.entries(gaps).map(([k, n]) => `${k}:${Math.round(n / tot * 100)}%`).join(' ').padEnd(14)} ${fps.toFixed(0)} fps`;
}
for (const [label, mf] of [['low  cap 30', 1000 / 30], ['high cap 60', 1000 / 62], ['street 20 (low)', 50], ['street 30 (high)', 1000 / 30]])
  for (const hz of [60, 75, 90, 120, 144])
    console.log(`${label.padEnd(17)} ${String(hz).padStart(3)} Hz  current ${run(hz, mf, 0).padEnd(24)} with 4 ms slack ${run(hz, mf, 4)}`);
