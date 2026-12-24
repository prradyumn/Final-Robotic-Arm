// Sounds are synthesised live with Web Audio, plus a few recorded ones (src/audio/, made with ElevenLabs,
// sources and takes in raw/audio/). Recordings load only once sound is turned on; until one has loaded,
// or if it fails, its synthesised stand-in plays, so a cue never goes silent.
// Sound is on from the start (Prady, 16 Dec); the player can switch it off, and that choice is remembered.
// Browsers only let audio start after a click or key press, so the first one (usually Start) unlocks it.
// Captions carry every cue either way.
const SAMPLES = { loh_skytear: 'sfx/loh_skytear.mp3', loh_impact: 'sfx/loh_impact.mp3', loh_eye: 'sfx/loh_eye.mp3', wheeze: 'sfx/wheeze.mp3' };
// Recorded versions of the everyday cues: audio.click() etc. play these once loaded, else the synth below.
const RECORDED = { click: 0.7, good: 0.8, soft: 0.7, buzz: 0.8, drum: 0.9, chime: 0.8, whoosh: 0.6, crowd: 0.8,
  thud: 0.9, stomp: 1, groan: 0.8, splat: 0.9, splash: 0.9, snap: 0.9 };
for (const k of [...Object.keys(RECORDED), 'rain']) SAMPLES[k] = `sfx/${k}.mp3`;
// Voiced lines, by their exact text: the recording plays instead of the device's read-aloud voice.
// Generated from raw/audio/vo_lines.json (see raw/audio/README.md); keys are the exact on-screen lines.
export const VOICE = {
  "Lohdaitya's been hacked. It's walking to the old city.": 'vo/meera_s1_hacked.mp3',
  "He held up the falling bridge until the bus got off.": 'vo/meera_d16_bridge.mp3',
  "His right arm will never lift again.": 'vo/meera_d16_arm.mp3',
  "Engineer. Build me an arm.": 'vo/vajra_s1_build.mp3',
  "Before we build anything, your first guess. There's no wrong answer.": 'vo/meera_s2_guess.mp3',
  "This is the test rig: one tenth size, built exactly like your kit.": 'vo/meera_s3_rig.mp3',
  "The base turns left and right. One movement. One degree of freedom.": 'vo/meera_s3_base.mp3',
  "Tap the shoulder, elbow and gripper. Then type the total.": 'vo/meera_s3_tap.mp3',
  "Count movements, not parts. The two gripper fingers move together.": 'vo/meera_s3_count.mp3',
  "Vajrabahu bhaiya! I can't get out!": 'vo/anaya_s4_help.mp3',
  "The arm on my cart is our only way to her. This cut-out on the bench marks where she is, at the arm’s scale.": 'vo/meera_s4_cart.mp3',
  "Mk1 is two joints and one stiff 20 cm beam. Reach her.": 'vo/meera_s4_mk1.mp3',
  "Try turning and lifting at the same time.": 'vo/meera_s4_nudge1.mp3',
  "Look at your ghost paths. Do any of them come closer than 20 cm?": 'vo/meera_s4_nudge2.mp3',
  "It moves. It just can't get there.": 'vo/vajra_s4_cant.mp3',
  "I couldn't reach her. That's what scares me now. Not the machine.": 'vo/vajra_s5_scared.mp3',
  "Then let's find out exactly how it failed.": 'vo/vajra_s5_ans1.mp3',
  "Good. That's all I'm asking.": 'vo/vajra_s5_ans2.mp3',
  "She is. Next time, I want it to be me.": 'vo/vajra_s5_ans3.mp3',
  "Whatever you build, it has to hold a child without hurting her.": 'vo/vajra_s5_hold.mp3',
  "A bend would change that.": 'vo/meera_s5_bend.mp3',
  "The printer's done. Here's an elbow. Slide it along the beam and watch the ring.": 'vo/meera_s6_elbow.mp3',
  "At 16 cm the ring covers 12 to 20. Anaya, yes. Her inhaler, no.": 'vo/meera_s6_ring.mp3',
  "That bend. That's what I had.": 'vo/vajra_s6_bend.mp3',
  "Arre, the beam! I can’t get out!": 'vo/driver_s7_trapped.mp3',
  "A joint is a lever’s pivot. Turning effect, the moment, is force × distance from the pivot. 1 N at 10 cm is 10 N·cm.": 'vo/meera_s7_moment.mp3',
  "Longer arm, bigger moment.": 'vo/meera_s7_longer.mp3',
  "Closer to the shoulder... of course.": 'vo/vajra_s7_closer.mp3',
  "Mk3 lifts, but the joints drift. Each joint needs a servo that holds an exact angle.": 'vo/meera_s8_servo.mp3',
  "Same signal, same angle. It holds.": 'vo/meera_s8_holds.mp3',
  "Remember Anaya. Firm, not crushing.": 'vo/vajra_s9_firm.mp3',
  "Safe close is 45°.": 'vo/meera_s9_safe.mp3',
  "Last job: connect his hand to yours. Joystick, Nano, servo.": 'vo/meera_s10_connect.mp3',
  "Left stick X to A0, Nano D3 to the base servo. Your turn: the shoulder.": 'vo/meera_s10_turn.mp3',
  "The rooftop clinic needs this crate. Ninety seconds. Retries are fine.": 'vo/meera_s10_crate.mp3',
  "I'm going up. Keep the arm honest, Engineer.": 'vo/vajra_s10_up.mp3',
  "Elbow’s back. Going higher.": 'vo/vajra_s10_win1.mp3',
  "Hatch is off. Climbing.": 'vo/vajra_s10_win2.mp3',
  "Grip’s alive. Nearly there.": 'vo/vajra_s10_win3.mp3',
  "In range. Reaching.": 'vo/vajra_s10_win4.mp3',
  "The arm passed 3 tests today. He wants to wear it on patrol tonight. Is that enough testing?": 'vo/meera_s11_ask.mp3',
  "That's an engineer's answer.": 'vo/meera_s11_r1.mp3',
  "True. So what would you watch for tonight?": 'vo/meera_s11_r2.mp3',
  "It did. What hasn't it faced yet?": 'vo/meera_s11_r3.mp3',
  "Cheap tests save heroes. Good call.": 'vo/meera_s11_r4.mp3',
  "Noted. Tell me what you'd check first.": 'vo/meera_s11_r5.mp3',
  "I thought so too.": 'vo/vajra_s12_too.mp3',
  "It listens now. To you, and to me.": 'vo/vajra_s10_listens.mp3',
  "You didn't give me my strength back, Engineer. You gave me reach.": 'vo/vajra_s13_reach.mp3',
  "Now build it for real.": 'vo/meera_s13_build.mp3',
  "Your build card has your map and your pins. Bring it to the kit session.": 'vo/meera_s13_card.mp3',
  // Draft 11: opening, human-first pages, bridges
  "And Vajrabahu, our protector, can't stop it this time.": 'vo/meera_s1_vajra.mp3',
  "We'll build him a robotic arm he can wear. It must reach far and near, lift safely and hold a child gently.": 'vo/meera_s1_need.mp3',
  "You're the engineer. We test small versions on my bench first. Then he wears the real one.": 'vo/meera_s1_role.mp3',
  "Before we build his arm, look at your own. Tap a joint and watch how it moves.": 'vo/meera_s3_own.mp3',
  "One way a joint can move on its own is one degree of freedom.": 'vo/meera_s3_dof.mp3',
  "Your shoulder is one joint that moves three ways. So it has three degrees of freedom.": 'vo/meera_s3_shoulder.mp3',
  "Seven ways to move, shoulder to wrist. Now let’s see how many the robot has.": 'vo/meera_s3_seven.mp3',
  "Your kit is the small arm you'll build in class. Each joint has its own motor.": 'vo/meera_s3_kit.mp3',
  "Your arm has seven. The rig has four. Every way to move costs one more motor.": 'vo/meera_s3_compare.mp3',
  "The stall fell on her. The gap is too narrow for any of us to crawl in, and his arm can't lift it.": 'vo/meera_s4_trap.mp3',
  "That’s the closest Mk1 can ever get. Why can’t it get closer?": 'vo/meera_s4_closest.mp3',
  "Look where your own elbow sits: near the middle of your arm. That's how your hand reaches near and far.": 'vo/meera_s6_own.mp3',
  "Mk2 is version two: Mk1 plus an elbow, so the arm can bend.": 'vo/meera_s6_mk2.mp3',
  "The shaded ring is the reach zone: everywhere the tip can touch. The empty middle is too close to reach.": 'vo/meera_s6_zone.mp3',
  "Your own elbow sits near the middle of your arm, just like the kit’s.": 'vo/meera_s6_kitelbow.mp3',
  "One difference: a servo turns both ways. Your elbow only bends one way.": 'vo/meera_s6_oneway.mp3',
  "Hold a bottle out at arm’s length. Feel your shoulder work hard to hold it up.": 'vo/meera_s7_bottle.mp3',
  "Same bottle, shorter distance, smaller moment. Your shoulder has known this all along.": 'vo/meera_s7_same.mp3',
  "A servo is a motor that holds an angle. You choose the angle with a pulse.": 'vo/meera_s8_servo2.mp3',
  "You already have a signal chain. Watch.": 'vo/meera_s9_chain.mp3',
  "The Nano is the arm's brain. It reads your joystick and tells each servo where to go.": 'vo/meera_s9_brain.mp3',
  "He's wearing your arm now. This screen is the rig feed: we watch his arm live from the workshop.": 'vo/meera_s10_feed.mp3',
  "Next class, you'll build this arm from the kit, one joint at a time.": 'vo/meera_s13_next.mp3',
  "Here's the fix. Watch why it works.": 'vo/meera_hint_fix.mp3',
  // Draft 12: review-2 lines (S1 opening, S3, S5 wrong-answer experiments, S6 reach zone, S7 moment, S8 angles, S9 wiring + run)
  "I'm Meera, an engineer. I build arms for people who've lost theirs.": 'vo/meera_d12_intro.mp3',
  "Twenty years I kept Navnagar safe. Tonight I can’t even lift a stone.": 'vo/vaj_d12_years.mp3',
  "Lohdaitya is thirty kilometres from the old city. Without Vajrabahu, nobody can stop it.": 'vo/meera_d12_threat.mp3',
  "This is the model arm, built exactly like your kit.": 'vo/meera_d12_model.mp3',
  "Your arm can move seven ways. The model arm moves four. Each way to move needs its own motor.": 'vo/meera_d12_compare.mp3',
  "That’s Anaya from the market. She has asthma. She never goes anywhere without her inhaler.": 'vo/vaj_d12_anaya.mp3',
  "The motor lifted the beam easily, so strength wasn't the problem. The tip can still only move along the 20 cm arc.": 'vo/meera_d12_weak.mp3',
  "Even at double speed, the tip stays on the 20 cm path. Moving faster can't reach a spot that isn't on the path.": 'vo/meera_d12_slow.mp3',
  "A longer beam moves the arc farther out. Anaya is still inside it.": 'vo/meera_d12_long.mp3',
  "A stronger motor swings the same beam. Same arc, still 20 cm.": 'vo/meera_d12_strong.mp3',
  "That's it. A bend in the middle lets the tip come closer.": 'vo/meera_d12_bend.mp3',
  "Anaya's wheezing. Her inhaler fell. She needs it now, and it's right by the base, much closer than she is.": 'vo/meera_d12_wheeze.mp3',
  "The yellow area shows everywhere the tip can touch. Anything inside it can be picked up. Anything outside, it can't.": 'vo/meera_d12_zone.mp3',
  "It’s too heavy held that far out.": 'vo/meera_d12_heavy.mp3',
  "Good idea. Before we try it, two quick predictions.": 'vo/meera_d12_predict.mp3',
  "The motor can only handle 18 newton-centimetres. Choose where to hang the beam so the meter drops below the line.": 'vo/meera_d12_limit.mp3',
  "Holding the load closer to the shoulder makes it easier for the motor.": 'vo/meera_d12_closer.mp3',
  "Mk3 has all its joints. Now we tell each motor how far to turn, so Vajrabahu can pick Anaya up safely.": 'vo/meera_d12_mk3.mp3',
  "The controller sends each motor a signal that says which angle to turn to.": 'vo/meera_d12_signal.mp3',
  "First, I need to turn to face her.": 'vo/vaj_d12_face.mp3',
  "0° points the arm straight at her, and the motor holds it there.": 'vo/meera_d12_zero.mp3',
  "Now I close my hand around her. Not too loose, not too tight.": 'vo/vaj_d12_close.mp3',
  "45° holds her firmly without hurting her.": 'vo/meera_d12_45.mp3',
  "Right now the joystick, Nano and servos aren’t connected. Wires carry the signal, just like your nerves.": 'vo/meera_d12_wires.mp3',
  "The A pins are where the Nano listens to the joystick. The D pins are where it talks to the servos.": 'vo/meera_d12_pins.mp3',
  "Left stick sideways goes into A0.": 'vo/meera_d12_a0.mp3',
  "The Nano sends the base command out of D3, to the base servo.": 'vo/meera_d12_d3.mp3',
  "Your turn: the shoulder. Follow its row.": 'vo/meera_d12_yourturn.mp3',
  "Now the elbow and the gripper, on your own.": 'vo/meera_d12_own.mp3',
  "In class, you'll plug in these same wires on your own arm.": 'vo/meera_d12_class.mp3',
  "Vajrabahu has two thumbs on the controller. Each stick can go left-right or up-down, which gives four directions. Give each joint its own direction so he can move them separately.": 'vo/meera_d12_thumbs.mp3',
  "When Vajrabahu pushes the stick, his arm should move. Let’s make that happen.": 'vo/meera_d12_stick.mp3',
  "Lohdaitya is almost here, and Anaya is still wheezing. Pick up her inhaler and put it in her hands.": 'vo/meera_d12_run.mp3',
  "You did it. The same joystick, Nano and servo chain moved every joint.": 'vo/meera_d12_did.mp3',
  "A moment is how strongly a force turns something around a pivot.": 'vo/meera_d12_moment.mp3',
  "Push a door near its hinge and it barely turns. Push at the handle and it swings.": 'vo/meera_d12_door.mp3',
  "Your shoulder is the pivot. A 500 gram bottle pulls down with about 4.9 newtons.": 'vo/meera_d12_pivot.mp3',
  "Force times distance gives the moment, in newton-centimetres.": 'vo/meera_d12_ftimesd.mp3',
  "The arm’s motor has to beat this moment to lift something.": 'vo/meera_d12_beat.mp3',
  "One: your brain decides.": 'vo/meera_d12_one.mp3',
  "Two: a nerve carries the signal down your arm.": 'vo/meera_d12_two.mp3',
  "Three: your muscles pull, and your fingers close.": 'vo/meera_d12_three.mp3',
  "Vajrabahu’s new arm works the same way: the controller decides, a wire carries the signal, and the motor turns.": 'vo/meera_d12_same.mp3',
};
const PREF = 'skai_sound';
const soundPref = () => { try { return localStorage.getItem(PREF) !== '0'; } catch { return true; } };
const audioUrl = (f) => new URL(`../audio/${f}`, import.meta.url).href;

// music layer levels: pad, bass, drums, melody
const MUS_LEVEL = [0.11, 0.14, 0.1, 0.075];

export class Audio {
  constructor() {
    this.on = soundPref(); this.ctx = null;
    const unlock = () => { removeEventListener('pointerdown', unlock, true); removeEventListener('keydown', unlock, true); if (this.on) this.ensure(); };
    addEventListener('pointerdown', unlock, true); addEventListener('keydown', unlock, true);
    for (const [k, gain] of Object.entries(RECORDED)) {
      const synth = this[k].bind(this);
      this[k] = (...a) => { if (!this.on) return; if (!this.cue(k, { gain: k === 'chime' && a[0] != null ? Math.min(1, a[0] * 2.4) : gain })) synth(...a); };
    }
  }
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
      if (this.musicLevel) this.music(this.musicLevel);
    }
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') this.ctx.resume().catch(() => {});   // iOS: 'interrupted' after a call or lock
    return this.ctx;
  }
  loadSamples() {
    this.buffers = {};
    for (const [name, f] of Object.entries(SAMPLES)) {
      fetch(audioUrl(f)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
        .then((b) => this.ctx.decodeAudioData(b)).then((buf) => {
          this.buffers[name] = buf;
          if (name === 'rain' && this._rain && !this._rain.rec) { this.rain(false); this.rain(true); }   // swap the stand-in for the recording
        })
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
  toggle() { this.on = !this.on; try { localStorage.setItem(PREF, this.on ? '1' : '0'); } catch {} if (this.on) { this.ensure(); this.chime(0.25); this.music(this.musicLevel || 0); } else { this.rain(false); this.stopMusic(); } return this.on; }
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
  // ---- music: four layers that join as the arm grows (Mk1 pad, Mk2 plucked bass, Mk3 soft drums,
  // Mk4 bell melody). D minor, i–VI–III–VII, 84 bpm, scheduled ahead on the audio clock; ducks under voices.
  music(level) {
    this.musicLevel = level;
    if (!this.on || !this.ctx) return;
    if (!level) { if (this.mus) this.mus.layers.forEach((g) => g.gain.setTargetAtTime(0, this.ctx.currentTime, 1.5)); return; }
    this.startMusic();
    const t = this.ctx.currentTime;
    this.mus.layers.forEach((g, i) => g.gain.setTargetAtTime(i < level ? MUS_LEVEL[i] : 0, t, 1.6));
  }
  startMusic() {
    if (this.mus) return;
    const ctx = this.ctx, bus = ctx.createGain();
    bus.gain.value = 0.9; bus.connect(this.master);
    const layers = [0, 1, 2, 3].map(() => { const g = ctx.createGain(); g.gain.value = 0; g.connect(bus); return g; });
    this.mus = { bus, layers, next: ctx.currentTime + 0.15, step: 0 };
    this.musTimer = setInterval(() => this.scheduleMusic(), 90);
  }
  stopMusic() {
    if (!this.mus) return;
    clearInterval(this.musTimer);
    const m = this.mus; this.mus = null;
    m.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
    setTimeout(() => m.bus.disconnect(), 1500);
  }
  duckMusic(sec = 3) {
    if (!this.mus) return;
    const g = this.mus.bus.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(0.5, t, 0.15); g.setTargetAtTime(0.9, t + sec, 0.8);
  }
  scheduleMusic() {
    const m = this.mus; if (!m || this.ctx.state !== 'running') return;
    const e8 = 60 / 84 / 2;
    if (m.next < this.ctx.currentTime) m.next = this.ctx.currentTime + 0.05;   // tab was asleep: don't burst
    while (m.next < this.ctx.currentTime + 0.35) { this.musicStep(m.step, m.next, e8); m.step++; m.next += e8; }
  }
  musicStep(i, t, e8) {
    const ctx = this.ctx, L = this.mus.layers, lvl = this.musicLevel || 0;
    const bar = Math.floor(i / 8) % 4, b8 = i % 8, root = [38, 34, 41, 36][bar];
    const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);
    const voice = (type, freq, out, a, peak, d, f = 0) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + a + d);
      if (f) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f; o.connect(lp).connect(g); } else o.connect(g);
      g.connect(out); o.start(t); o.stop(t + a + d + 0.05); return o;
    };
    const noise = (out, type, f, peak, d) => {
      const n = ctx.createBufferSource(), bf = ctx.createBiquadFilter(), g = ctx.createGain();
      n.buffer = this.noiseBuf; bf.type = type; bf.frequency.value = f;
      g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
      n.connect(bf).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + d + 0.02);
    };
    // 1 · pad: a slow swell over each bar (root, fifth, octave, minor/major third)
    if (lvl > 0 && b8 === 0) for (const iv of [0, 7, 12, bar === 0 ? 15 : 16]) {
      const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), d = e8 * 8;
      o.type = 'sawtooth'; o.frequency.value = mtof(root + 12 + iv); o.detune.value = (Math.random() - 0.5) * 16;
      lp.type = 'lowpass'; lp.frequency.value = 650;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + d * 0.35); g.gain.linearRampToValueAtTime(0.12, t + d * 0.8); g.gain.linearRampToValueAtTime(0, t + d + 0.35);
      o.connect(lp).connect(g).connect(L[0]); o.start(t); o.stop(t + d + 0.4);
    }
    // 2 · bass: plucked root and octave on a syncopated eighth pattern
    if (lvl > 1 && [1, 0, 0, 1, 0, 1, 1, 0][b8]) voice('triangle', mtof(root + (b8 === 5 ? 12 : 0)), L[1], 0.006, 0.6, 0.32, 520);
    // 3 · drums: kick on 1 and the "and" of 3, a rim on 3, a shaker on every eighth
    if (lvl > 2) {
      if (b8 === 0 || b8 === 5) { const o = voice('sine', 120, L[2], 0.003, 0.9, 0.28); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); }
      if (b8 === 4) { noise(L[2], 'bandpass', 1900, 0.45, 0.14); voice('triangle', 210, L[2], 0.002, 0.25, 0.08); }
      noise(L[2], 'highpass', 6500, b8 % 2 ? 0.12 : 0.2, 0.05);
    }
    // 4 · melody: a bell on D minor pentatonic, chord tones on the strong beats
    if (lvl > 3 && [1, 0, 1, 0, 1, 1, 0, 1][b8]) {
      const P = [62, 65, 67, 69, 72, 74, 77], j = (bar * 2 + [0, 0, 2, 0, 1, 3, 0, 2][b8] + (Math.floor(i / 32) % 2) * 2) % P.length;
      const f = mtof(P[j] + (root === 34 && j === 0 ? -2 : 0));
      voice('sine', f, L[3], 0.004, 0.45, 0.9); voice('sine', f * 2.01, L[3], 0.004, 0.12, 0.4);
    }
  }
  duckRain(depth = 0.2, dur = 1.6) {
    if (!this._rain) return;
    const g = this._rain.g.gain, t = this.ctx.currentTime;
    const L = this._rain.level; g.cancelScheduledValues(t); g.setValueAtTime(L * depth, t); g.linearRampToValueAtTime(L, t + dur);
  }
  rain(on = true) {
    if (!this.on && on) return;
    if (on && !this._rain) {
      const c = this.ensure();
      // The recorded monsoon loop if it has loaded, else filtered noise. Same gain node, so duckRain works on both.
      const rec = this.buffers && this.buffers.rain;
      const s = c.createBufferSource(); s.buffer = rec || this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = rec ? 9000 : 1400;
      const level = rec ? 0.55 : 0.09;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.linearRampToValueAtTime(level, c.currentTime + 1.2);
      s.connect(f); f.connect(g); g.connect(this.master); s.start();
      this._rain = { s, g, level, rec: !!rec };
    } else if (!on && this._rain) { this._rain.s.stop(); this._rain = null; }
  }
}

// Read-aloud with the device's own voice (works offline on most devices).
export class Speech {
  constructor() { this.last = ''; this.auto = true; this.voice = null; this.enabled = soundPref(); this.queue = []; this.reading = null;
    const pick = () => { const v = speechSynthesis.getVoices(); this.voice = v.find((x) => /en[-_]IN/i.test(x.lang)) || v.find((x) => /^en/i.test(x.lang)) || null; };
    if ('speechSynthesis' in window) { pick(); speechSynthesis.onvoiceschanged = pick; }
  }
  // Only recorded character lines play by themselves; any other text (questions, hints, cards) is kept for
  // the read-aloud button, so the device's robotic voice never cuts into the story.
  say(text) { this.last = text; this._said = { text, t: performance.now() }; if (this.auto && this.enabled && VOICE[text]) this.speak(text); }
  // On-screen text with a recording (a card's question, a result, a toast: Prady, 24 Dec, "the user is not able
  // to understand many things without voiceover") is read in a queue. It waits until no line plays and the bubble
  // has been gone a moment (busy()), so it never cuts a character off; a character line that cuts a read puts it
  // back in front, to be read again after if it is still on screen (alive()). Unrecorded text stays silent.
  read(text, alive = () => true) {
    if (!text || !VOICE[text] || !this.enabled || !this.auto) return;
    if (this._said && this._said.text === text && performance.now() - this._said.t < 15000) return;   // a character just said it
    if ((this.reading && this.reading.text === text) || this.queue.some((q) => q.text === text)) return;
    this.queue.push({ text, alive });
    this.pump();
  }
  async pump() {
    if (this._pumping) return;
    this._pumping = true;
    const idle = () => !(this.clip && !this.clip.paused && !this.clip.ended) && !('speechSynthesis' in window && speechSynthesis.speaking) && !(this.busy && this.busy());
    try {
      while (this.queue.length) {
        for (let calm = 0; calm < 450;) { await new Promise((r) => setTimeout(r, 150)); calm = idle() ? calm + 150 : 0; }
        const q = this.queue.shift();
        if (!q.alive() || !this.enabled) continue;
        this.reading = q;
        this.speak(q.text, true);
        const a = this.clip;
        if (a && this.onRead) a.addEventListener('loadedmetadata', () => this.onRead(a.duration), { once: true });
        await this.whenDone();
        if (this.reading === q) this.reading = null;
      }
    } finally { this._pumping = false; }
  }
  speak(text, fromReader = false) {
    if (!text) return;
    // a character line (or a tap on Read aloud) cuts a read: it goes back in front of the queue
    if (!fromReader && this.reading) { const q = this.reading; this.reading = null; if (q.text !== text && q.alive()) { this.queue.unshift(q); setTimeout(() => this.pump(), 0); } }
    if (this.clip) { this.clip.pause(); this.clip = null; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    // A recorded line plays instead of the device voice; a clip that fails to play falls back to it.
    if (VOICE[text]) {
      const a = (this.clip = new window.Audio(audioUrl(VOICE[text])));
      this.clipFile = VOICE[text].split('/').pop();
      if (!this.lips) this.lips = fetch(audioUrl('vo/lips.json')).then((r) => r.json()).then((j) => (this.lips = j)).catch(() => (this.lips = {}));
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
  // Resolves when the current recorded line has finished (at once if none is playing).
  whenDone() {
    const a = this.clip;
    if (!a || a.paused || a.ended) return Promise.resolve();
    // Never hold the story on a clip that errors or stalls: give up after its length + 2 s (20 s if unknown).
    // A pause from hide() (tab in the background) holds the line instead of ending it; play resumes the cap.
    return new Promise((r) => {
      let cap;
      const on = { ended: () => f(), error: () => f(), pause: () => (this._held === a ? clearTimeout(cap) : f()), loadedmetadata: () => arm(), play: () => arm() };
      const f = () => { clearTimeout(cap); for (const e in on) a.removeEventListener(e, on[e]); r(); };
      const arm = () => { clearTimeout(cap); const d = isFinite(a.duration) && a.duration > 0 ? a.duration - a.currentTime + 2 : 20; cap = setTimeout(f, d * 1000); };
      for (const e in on) a.addEventListener(e, on[e]);
      arm();
    });
  }
  // The tab went to the background: hold the voice where it is (and the device voice), resume on return.
  hide(on) {
    const a = this.clip;
    if (on) {
      if (a && !a.paused && !a.ended) { this._held = a; a.pause(); }
      if ('speechSynthesis' in window && speechSynthesis.speaking) { this._synthHeld = true; speechSynthesis.pause(); }
    } else {
      if (this._held) { const h = this._held; this._held = null; h.play().catch(() => h.dispatchEvent(new Event('ended'))); }
      if (this._synthHeld) { this._synthHeld = false; speechSynthesis.resume(); }
    }
  }
  // How open the speaker's mouth is right now (0..1): the recorded line's loudness envelope (lips.json),
  // a plain flap for the device voice, 0 when silent.
  level(t = performance.now() / 1000) {
    const a = this.clip;
    if (a && !a.paused && !a.ended) {
      const env = this.lips && this.lips[this.clipFile];
      if (typeof env === 'string') { const i = Math.floor(a.currentTime * 20); return i < env.length ? +env[i] / 9 : 0; }
      return 0.35 + 0.35 * Math.sin(t * 17) * Math.sin(t * 5.3);
    }
    if ('speechSynthesis' in window && speechSynthesis.speaking) return Math.max(0, 0.3 + 0.45 * Math.sin(t * 15) * Math.sin(t * 4.1));
    return 0;
  }
  stop() { this._held = null; this.queue.length = 0; this.reading = null; if (this.clip) { this.clip.pause(); this.clip = null; } if ('speechSynthesis' in window) speechSynthesis.cancel(); }
  repeat() { this.enabled = true; this.speak(this.last); }
}
