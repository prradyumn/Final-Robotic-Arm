// Sounds are synthesised live with Web Audio, plus a few recorded ones (src/audio/, made with ElevenLabs,
// sources and takes in raw/audio/). Recordings load only once sound is turned on; until one has loaded,
// or if it fails, its synthesised stand-in plays, so a cue never goes silent.
// Sound stays off until the student taps "Sound on" (brief); captions carry every cue.
const SAMPLES = { loh_skytear: 'sfx/loh_skytear.mp3', loh_impact: 'sfx/loh_impact.mp3', loh_eye: 'sfx/loh_eye.mp3' };
// Voiced lines, by their exact text: the recording plays instead of the device's read-aloud voice.
export const VOICE = {
  "Lohdaitya's been hacked. It's walking to the old city.": 'vo/meera_s1_hacked.mp3',
};
const audioUrl = (f) => new URL(`../audio/${f}`, import.meta.url).href;

export class Audio {
  constructor() { this.on = false; this.ctx = null; }
  ensure() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.loadSamples();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  loadSamples() {
    this.buffers = {};
    for (const [name, f] of Object.entries(SAMPLES)) {
      fetch(audioUrl(f)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
        .then((b) => this.ctx.decodeAudioData(b)).then((buf) => { this.buffers[name] = buf; })
        .catch((e) => console.warn('AUDIO sample missing, using the synth', name, e));
    }
  }
  // Play a recorded cue; returns false if it isn't loaded (the caller then plays its synthesised version).
  cue(name, { gain = 0.9, when = 0 } = {}) {
    if (!this.on) return true;   // sound off: nothing to play, and no fallback wanted either
    const buf = this.buffers && this.buffers[name];
    if (!buf) return false;
    const c = this.ensure(), t = c.currentTime + when;
    const s = c.createBufferSource(); s.buffer = buf;
    const g = c.createGain(); g.gain.value = gain;
    s.connect(g); g.connect(this.master); s.start(t);
    return true;
  }
  toggle() { this.on = !this.on; if (this.on) { this.ensure(); this.chime(0.25); } else this.rain(false); return this.on; }
  env(node, t, a, peak, d) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    node.connect(g); g.connect(this.master);
    return g;
  }
  tone(freq, type, a, peak, d, when = 0) {
    if (!this.on) return;
    const c = this.ensure(), t = c.currentTime + when;
    const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
    this.env(o, t, a, peak, d); o.start(t); o.stop(t + a + d + 0.05);
    return o;
  }
  noise(dur, filterType, f0, f1, peak = 0.3, when = 0) {
    if (!this.on) return;
    const c = this.ensure(), t = c.currentTime + when;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = filterType; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    s.connect(f); this.env(f, t, 0.02, peak, dur); s.start(t); s.stop(t + dur + 0.1);
  }
  click() { this.tone(1400, 'sine', 0.003, 0.12, 0.06); }
  whoosh() { this.noise(0.5, 'bandpass', 300, 3000, 0.25); }
  drum() { if (!this.on) return; const o = this.tone(70, 'sine', 0.005, 0.7, 0.5); o && o.frequency.exponentialRampToValueAtTime(38, this.ctx.currentTime + 0.4); }
  chime(vol = 0.35) { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 'sine', 0.01, vol, 0.9, i * 0.09)); }
  good() { [660, 990].forEach((f, i) => this.tone(f, 'triangle', 0.01, 0.25, 0.35, i * 0.08)); }
  soft() { this.tone(220, 'triangle', 0.01, 0.22, 0.35); }
  buzz() { if (!this.on) return; const o = this.tone(92, 'square', 0.02, 0.12, 0.7); }
  snap() { this.noise(0.25, 'highpass', 2000, 600, 0.5); this.tone(120, 'sawtooth', 0.005, 0.3, 0.3); }
  groan() { if (!this.on) return; const o = this.tone(150, 'sawtooth', 0.05, 0.16, 1.0); o && o.frequency.exponentialRampToValueAtTime(70, this.ctx.currentTime + 0.9); this.noise(0.5, 'highpass', 3000, 5000, 0.12, 0.05); }
  stomp() { if (!this.on) return; const o = this.tone(58, 'sine', 0.004, 0.9, 0.9); o && o.frequency.exponentialRampToValueAtTime(30, this.ctx.currentTime + 0.7); this.noise(0.7, 'lowpass', 420, 60, 0.45); }
  splat() { this.noise(0.35, 'lowpass', 1400, 200, 0.55); this.tone(90, 'sine', 0.005, 0.5, 0.25); this.noise(0.6, 'bandpass', 2500, 900, 0.18, 0.08); }
  thud() { if (!this.on) return; const o = this.tone(140, 'sine', 0.005, 0.5, 0.22); o && o.frequency.exponentialRampToValueAtTime(60, this.ctx.currentTime + 0.2); }
  splash() { this.noise(1.2, 'lowpass', 3000, 300, 0.35); }
  crowd() { for (let i = 0; i < 4; i++) this.noise(1.6, 'bandpass', 600 + i * 300, 900 + i * 200, 0.12, i * 0.25); }
  // Servo whirr: a short filtered sawtooth whose pitch follows joint speed.
  whirr(speed = 1) {
    if (!this.on) return;
    const now = performance.now();
    if (now - (this._lastWhirr || 0) < 90) return;
    this._lastWhirr = now;
    const c = this.ensure(), t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 180 + Math.min(speed, 4) * 90;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    o.connect(f); this.env(f, t, 0.01, 0.07, 0.12); o.start(t); o.stop(t + 0.18);
  }
  // Lohdaitya's entry. The sky tearing: band-passed noise sweeping up and swelling (not decaying).
  riser(dur = 1.6) {
    if (!this.on) return;
    const c = this.ensure(), t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(3000, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.3);
  }
  rumble(dur = 2.4) { this.tone(38, 'sine', 0.6, 0.35, dur); this.noise(dur, 'lowpass', 160, 70, 0.22); }
  // The landing: a 45 Hz drop, a low noise burst, then the high crackle of debris coming down.
  boom() {
    if (!this.on) return;
    const o = this.tone(45, 'sine', 0.004, 1.0, 1.6); o && o.frequency.exponentialRampToValueAtTime(24, this.ctx.currentTime + 1.2);
    this.noise(1.2, 'lowpass', 900, 70, 0.6);
    for (let i = 0; i < 5; i++) this.noise(0.12 + Math.random() * 0.1, 'highpass', 3500, 2200, 0.14, 0.18 + i * 0.09 + Math.random() * 0.05);
  }
  // The eye igniting: two detuned saws gliding down an octave, low-passed so it growls rather than buzzes.
  sting() {
    if (!this.on) return;
    const c = this.ensure(), t = c.currentTime;
    [110, 110 * 1.012].forEach((fq) => {
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(fq * 2, t); o.frequency.exponentialRampToValueAtTime(fq, t + 1.1);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      o.connect(f); this.env(f, t, 0.03, 0.16, 1.4); o.start(t); o.stop(t + 1.5);
    });
  }
  // Drop the rain bed under a big hit, then let it come back.
  duckRain(depth = 0.2, dur = 1.6) {
    if (!this._rain) return;
    const g = this._rain.g.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(0.09 * depth, t); g.linearRampToValueAtTime(0.09, t + dur);
  }
  rain(on = true) {
    if (!this.on && on) return;
    if (on && !this._rain) {
      const c = this.ensure();
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
      const g = c.createGain(); g.gain.value = 0.09;
      s.connect(f); f.connect(g); g.connect(this.master); s.start();
      this._rain = { s, g };
    } else if (!on && this._rain) { this._rain.s.stop(); this._rain = null; }
  }
}

// Read-aloud with the device's own voice (works offline on most devices).
export class Speech {
  constructor() { this.last = ''; this.auto = true; this.voice = null;
    const pick = () => { const v = speechSynthesis.getVoices(); this.voice = v.find((x) => /en[-_]IN/i.test(x.lang)) || v.find((x) => /^en/i.test(x.lang)) || null; };
    if ('speechSynthesis' in window) { pick(); speechSynthesis.onvoiceschanged = pick; }
  }
  say(text) { this.last = text; if (this.auto && this.enabled) this.speak(text); }
  speak(text) {
    if (!text) return;
    if (this.clip) { this.clip.pause(); this.clip = null; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    // A recorded line plays instead of the device voice; a clip that fails to play falls back to it.
    if (VOICE[text]) {
      const a = (this.clip = new window.Audio(audioUrl(VOICE[text])));
      a.play().catch(() => { if (this.clip === a) { this.clip = null; this.synth(text); } });
      return;
    }
    this.synth(text);
  }
  synth(text) {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text.replace(/·/g, ','));
    if (this.voice) u.voice = this.voice;
    u.rate = 0.98;
    speechSynthesis.speak(u);
  }
  repeat() { this.enabled = true; this.speak(this.last); }
}
