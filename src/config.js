// Every number the student meets comes from here, so QA can check the brief against one object.
export const CONFIG = {
  mission: { id: 'vajrabahu-arm', grade: 9, durationMin: 30 },
  // Rig is 1:10 scale; all values in cm and newtons, as in the brief's data table.
  rig: {
    upper: 8,          // shoulder → elbow (kit)
    fore: 12,          // elbow → gripper tip (kit)
    mk1Beam: 20,       // stiff Mk1 beam
    shoulderLimit: 18, // N·cm holding moment
  },
  s4: { anayaCm: 12, activeSeconds: 60 },
  s6: { elbowMin: 4, elbowMax: 16, step: 2, demo: 16, anaya: 12, inhaler: 6, pass: [8, 10, 12] },
  s7: { load: 1.2, spots: [20, 16, 14, 10, 24], predictAt: 16 },
  s8: { periodMs: 20, min: 1.0, max: 2.0, step: 0.05, demo: 1.5, safeGrip: 45 },
  s9: {
    crateN: 1, pickCm: 12, dropCm: 16, runSeconds: 90,
    centre: 512, hi: 700, lo: 300, stepDeg: 2, ticksPerSec: 30,
    axisPins: { LX: 'A0', LY: 'A1', RX: 'A2', RY: 'A3' },
    servoPins: { base: 'D3', shoulder: 'D5', elbow: 'D6', gripper: 'D9' },
  },
  distance: { startKm: 30, perMinKm: 1, hintKm: 0.5, bounceKm: 3 },
};

export const moment = (forceN, cm) => +(forceN * cm).toFixed(1);
export const servoAngle = (ms) => Math.round((ms - 1.0) * 180);
export const reach = (L1, L2) => ({ inner: Math.abs(L1 - L2), outer: L1 + L2 });

// Screen timings from the brief (seconds from mission start).
export const SCREENS = [
  { id: 's1', t: 0, title: 'Hook', phase: 'Research & Understand' },
  { id: 's2', t: 60, title: 'Saved first guess', phase: 'Research & Understand' },
  { id: 's3', t: 105, title: 'Count the joints', phase: 'Research & Understand' },
  { id: 's4', t: 240, title: 'Mk1 field test', phase: 'Research & Understand' },
  { id: 's5', t: 360, title: 'Why it missed', phase: 'Make' },
  { id: 's6', t: 450, title: 'Add the elbow', phase: 'Make' },
  { id: 's7', t: 660, title: 'Lift the beam', phase: 'Innovate' },
  { id: 's8', t: 900, title: 'Signal to angle', phase: 'Innovate' },
  { id: 's9', t: 1050, title: 'Wire, map, drive', phase: 'Innovate' },
  { id: 's10', t: 1320, title: 'Faults in the fight', phase: 'Troubleshoot' },
  { id: 's11', t: 1560, title: 'Triumph', phase: 'Reflect' },
  { id: 's12', t: 1635, title: 'Reflection', phase: 'Reflect' },
  { id: 's13', t: 1770, title: 'Kit handoff', phase: 'Reflect' },
];

// The night turns to dawn across the mission (0 storm-black → 1 sunrise): rain stops by 0.75, the lane's lights go out from 0.55.
export const DAWN = { s1: 0, s2: 0, s3: 0, s4: 0, s5: 0.05, s6: 0.12, s7: 0.2, s8: 0.28, s9: 0.36, s10: 0.5, s11: 0.72, s12: 0.88, s13: 1 };

// Frame aspect (width / height) of each Ludo sprite sheet cell; filled in by tools/process.py output.
export const SHEET_ASPECT = { anaya_wave: 0.64, vajra_flex: 0.571 };
