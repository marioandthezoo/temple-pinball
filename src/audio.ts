// Synthesised pinball soundscape (Web Audio, no samples): solenoids, rubber,
// steel ball rolling on wood, a cabinet reverb, and an original adventure
// march for the background score.

type Dest = AudioNode;

const TABLE_W = 600;

export class Sound {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private musicBus!: GainNode;
  private reverbIn!: GainNode;
  private noiseBuf!: AudioBuffer;
  private brownBuf!: AudioBuffer;
  private roll: { src: AudioBufferSourceNode; bp: BiquadFilterNode; lp: BiquadFilterNode; gain: GainNode; rumble: GainNode } | null = null;
  private rampLoop: { gain: GainNode; timer: ReturnType<typeof setInterval> } | null = null;
  private boulderLoop: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private plungerLoop: { src: AudioBufferSourceNode; bp: BiquadFilterNode; gain: GainNode } | null = null;
  musicOn = true;
  sfxOn = true;
  voiceOn = true;
  private musicTimer: ReturnType<typeof setTimeout> | undefined;
  private musicStep = 0;
  private musicNext = 0;
  private musicTempo = 112;
  private musicPlaying = false;

  /** Must be called from a user gesture (browsers block audio otherwise). */
  unlock(): void {
    if (this.ctx) {
      // 'suspended', or 'interrupted' on an iPhone that was locked meanwhile.
      if (this.ctx.state !== 'running') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.002;
    comp.release.value = 0.15;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(comp).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicOn ? 0.32 : 0;
    this.musicBus.connect(this.master);

    // White and brown noise sources.
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
    this.brownBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const bd = this.brownBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      bd[i] = last * 3.5;
    }

    // Short, dark "inside the cabinet" reverb.
    const conv = ctx.createConvolver();
    const irLen = Math.floor(ctx.sampleRate * 0.7);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < irLen; i++) {
        lp = lp * 0.6 + (Math.random() * 2 - 1) * 0.4;
        d[i] = lp * Math.pow(1 - i / irLen, 3.2);
      }
    }
    conv.buffer = ir;
    this.reverbIn = ctx.createGain();
    this.reverbIn.gain.value = 0.22;
    const revOut = ctx.createGain();
    revOut.gain.value = 0.55;
    this.reverbIn.connect(conv).connect(revOut).connect(this.master);
    this.sfx.connect(this.reverbIn);

    this.startRolling();
    if (this.musicPlaying) this.scheduleMusic();
  }

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.32 : 0, this.ctx.currentTime, 0.1);
  }

  setSfx(on: boolean): void {
    this.sfxOn = on;
    if (this.ctx) this.sfx.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05);
  }

  // ---------- primitives ----------

  private pan(x: number | undefined, dest: Dest): Dest {
    if (x === undefined || !this.ctx || !this.ctx.createStereoPanner) return dest;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, (x / TABLE_W) * 2 - 1)) * 0.7;
    p.connect(dest);
    return p;
  }

  private noise(
    dest: Dest,
    t: number,
    opts: { type?: BiquadFilterType; f: number; f1?: number; q?: number; gain: number; attack?: number; decay: number; brown?: boolean },
  ): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = opts.brown ? this.brownBuf : this.noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = opts.type ?? 'bandpass';
    filt.frequency.setValueAtTime(opts.f, t);
    if (opts.f1) filt.frequency.exponentialRampToValueAtTime(opts.f1, t + opts.decay);
    filt.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    const a = opts.attack ?? 0.001;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + opts.decay);
    src.connect(filt).connect(g).connect(dest);
    const off = Math.random() * 1.5;
    src.start(t, off, a + opts.decay + 0.05);
  }

  private tone(
    dest: Dest,
    t: number,
    opts: { type?: OscillatorType; f: number; f1?: number; gain: number; attack?: number; decay: number; hold?: number },
  ): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(opts.f, t);
    if (opts.f1) o.frequency.exponentialRampToValueAtTime(opts.f1, t + (opts.hold ?? 0) + opts.decay);
    const g = ctx.createGain();
    const a = opts.attack ?? 0.002;
    const hold = opts.hold ?? 0;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t + a);
    if (hold) g.gain.setValueAtTime(opts.gain, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + opts.decay);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + a + hold + opts.decay + 0.05);
  }

  private get now(): number {
    return this.ctx!.currentTime;
  }

  private ok(): boolean {
    return !!this.ctx && this.sfxOn;
  }

  // ---------- mechanical sounds ----------

  /** Solenoid flipper: coil thump, armature clack and a faint metal ring. */
  flipper(up: boolean, x: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    if (up) {
      this.tone(d, t, { f: 110, f1: 42, gain: 0.55, decay: 0.07 });
      this.noise(d, t, { f: 1700, q: 0.9, gain: 0.5, decay: 0.03 });
      this.noise(d, t + 0.004, { type: 'highpass', f: 5000, gain: 0.12, decay: 0.012 });
      this.tone(d, t, { f: 2230, gain: 0.025, decay: 0.09 });
      this.tone(d, t, { f: 3310, gain: 0.015, decay: 0.07 });
    } else {
      this.noise(d, t, { f: 1100, q: 1.2, gain: 0.22, decay: 0.03 });
      this.tone(d, t, { f: 80, f1: 50, gain: 0.18, decay: 0.04 });
    }
  }

  bumper(x: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    this.tone(d, t, { f: 140, f1: 48, gain: 0.7, decay: 0.09 });
    this.noise(d, t, { f: 2600, q: 0.7, gain: 0.6, decay: 0.035 });
    this.noise(d, t + 0.002, { type: 'lowpass', f: 900, gain: 0.35, decay: 0.05 });
    this.tone(d, t + 0.003, { f: 1480, gain: 0.05, decay: 0.12 });
    this.tone(d, t + 0.003, { f: 2960, gain: 0.03, decay: 0.08 });
  }

  sling(x: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    this.tone(d, t, { f: 120, f1: 55, gain: 0.55, decay: 0.07 });
    this.noise(d, t, { f: 3200, q: 0.8, gain: 0.5, decay: 0.025 });
    this.noise(d, t + 0.001, { type: 'lowpass', f: 700, gain: 0.4, decay: 0.06 });
  }

  /** Ball against wood/rails/posts, loudness from impact speed. */
  impact(speed: number, x: number, kind: 'wall' | 'post' | 'ball' = 'wall'): void {
    if (!this.ok()) return;
    const v = Math.min(1, speed / 2600);
    if (v < 0.04) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    const g = 0.04 + v * 0.5;
    if (kind === 'ball') {
      this.tone(d, t, { f: 3900, gain: g * 0.18, decay: 0.05 });
      this.tone(d, t, { f: 5200, gain: g * 0.12, decay: 0.04 });
      this.noise(d, t, { type: 'highpass', f: 3000, gain: g * 0.5, decay: 0.01 });
      return;
    }
    if (kind === 'post') {
      this.noise(d, t, { type: 'lowpass', f: 900, gain: g * 0.8, decay: 0.03 });
      this.tone(d, t, { f: 260, f1: 180, gain: g * 0.4, decay: 0.04 });
      return;
    }
    this.noise(d, t, { f: 1400 + v * 2200, q: 1.1, gain: g * 0.7, decay: 0.012 + v * 0.02 });
    this.tone(d, t, { f: 320 + Math.random() * 60, f1: 210, gain: g * 0.35, decay: 0.035 });
  }

  rollover(x: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    this.noise(d, t, { type: 'highpass', f: 4200, gain: 0.18, decay: 0.006 });
    this.noise(d, t + 0.018, { f: 2200, q: 2, gain: 0.08, decay: 0.01 });
  }

  dropTarget(x: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    this.noise(d, t, { f: 1900, q: 1.4, gain: 0.5, decay: 0.02 });
    this.tone(d, t, { f: 420, f1: 260, gain: 0.25, decay: 0.05 });
    this.noise(d, t + 0.03, { type: 'lowpass', f: 600, gain: 0.25, decay: 0.05 });
  }

  dropReset(x: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    this.tone(d, t, { f: 90, f1: 40, gain: 0.7, decay: 0.12 });
    for (let i = 0; i < 3; i++) this.noise(d, t + 0.01 + i * 0.012, { f: 1500 + i * 200, q: 1.5, gain: 0.35, decay: 0.02 });
  }

  standup(x: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    this.noise(d, t, { f: 2600, q: 2, gain: 0.4, decay: 0.015 });
    this.tone(d, t, { f: 700, f1: 500, gain: 0.15, decay: 0.03 });
  }

  spinner(x: number, spins: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    let at = t;
    let gap = 0.022;
    for (let i = 0; i < Math.min(40, spins); i++) {
      this.noise(d, at, { f: 3600, q: 3, gain: 0.16 * (1 - i / 45), decay: 0.006 });
      this.tone(d, at, { f: 1800, gain: 0.02, decay: 0.01 });
      at += gap;
      gap *= 1.07;
    }
  }

  gate(x: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    this.noise(d, t, { f: 3000, q: 4, gain: 0.12, decay: 0.01 });
    this.noise(d, t + 0.05, { f: 2800, q: 4, gain: 0.06, decay: 0.01 });
  }

  plungerPull(on: boolean, power = 0): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (on && !this.plungerLoop && this.sfxOn) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 6;
      bp.frequency.value = 300;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(bp).connect(gain).connect(this.pan(560, this.sfx));
      src.start();
      this.plungerLoop = { src, bp, gain };
    }
    if (this.plungerLoop) {
      if (on) {
        this.plungerLoop.bp.frequency.setTargetAtTime(300 + power * 1600, ctx.currentTime, 0.03);
        this.plungerLoop.gain.gain.setTargetAtTime(0.03 + power * 0.06, ctx.currentTime, 0.03);
      } else {
        const l = this.plungerLoop;
        l.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
        l.src.stop(ctx.currentTime + 0.1);
        this.plungerLoop = null;
      }
    }
  }

  plungerRelease(power: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(560, this.sfx);
    this.tone(d, t, { f: 95, f1: 45, gain: 0.3 + power * 0.4, decay: 0.09 });
    this.noise(d, t, { f: 1300, q: 1, gain: 0.3 + power * 0.3, decay: 0.03 });
    // Spring twang.
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(190, t);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 38;
    const lg = ctx.createGain();
    lg.gain.value = 25;
    lfo.connect(lg).connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08 * power, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(d);
    o.start(t);
    lfo.start(t);
    o.stop(t + 0.4);
    lfo.stop(t + 0.4);
  }

  scoopIn(x: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    this.tone(d, t, { f: 85, f1: 55, gain: 0.6, decay: 0.15 });
    this.noise(d, t, { type: 'lowpass', f: 500, gain: 0.5, decay: 0.1 });
    this.noise(d, t + 0.05, { f: 900, q: 2, gain: 0.15, decay: 0.08 });
  }

  kickout(x: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    this.tone(d, t, { f: 130, f1: 45, gain: 0.8, decay: 0.1 });
    this.noise(d, t, { f: 1800, q: 0.8, gain: 0.55, decay: 0.03 });
  }

  rampEnter(): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(460, this.sfx);
    this.noise(d, t, { f: 700, q: 1.5, gain: 0.3, decay: 0.08 });
    this.tone(d, t, { f: 600, f1: 900, gain: 0.04, decay: 0.15 });
  }

  /** Mine-cart rattle while a ball rides the ramp. */
  cart(on: boolean): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (on && !this.rampLoop && this.sfxOn) {
      const gain = ctx.createGain();
      gain.gain.value = 1;
      gain.connect(this.sfx);
      let n = 0;
      const timer = setInterval(() => {
        // While paused the audio clock stands still: anything scheduled now would
        // pile up and play all at once on resume.
        if (this.ctx?.state !== 'running') return;
        const t = this.ctx.currentTime;
        this.noise(gain, t, { f: n % 2 ? 2400 : 1800, q: 3, gain: 0.12, decay: 0.012 });
        if (n % 4 === 0) this.tone(gain, t, { f: 180, f1: 120, gain: 0.12, decay: 0.03 });
        this.noise(gain, t, { type: 'lowpass', f: 400, gain: 0.08, decay: 0.05, brown: true });
        n++;
      }, 62);
      this.rampLoop = { gain, timer };
    } else if (!on && this.rampLoop) {
      clearInterval(this.rampLoop.timer);
      this.rampLoop.gain.disconnect();
      this.rampLoop = null;
    }
  }

  rampExit(x: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    this.noise(d, t, { f: 1500, q: 1, gain: 0.3, decay: 0.03 });
    this.tone(d, t, { f: 280, f1: 160, gain: 0.25, decay: 0.05 });
  }

  drain(): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.sfx;
    this.tone(d, t, { f: 70, f1: 38, gain: 0.6, decay: 0.25 });
    this.noise(d, t, { type: 'lowpass', f: 300, gain: 0.5, decay: 0.2 });
    for (let i = 0; i < 4; i++) this.noise(d, t + 0.12 + i * 0.07, { f: 1100 - i * 120, q: 2, gain: 0.12, decay: 0.03 });
    this.tone(d, t + 0.1, { type: 'triangle', f: 196, f1: 98, gain: 0.08, decay: 0.7 });
  }

  /** The cabinet knocker (extra ball / replay). */
  knocker(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.tone(this.sfx, t, { f: 65, f1: 35, gain: 1, decay: 0.25 });
    this.noise(this.sfx, t, { type: 'lowpass', f: 600, gain: 0.9, decay: 0.12 });
    this.noise(this.sfx, t, { f: 1500, q: 0.6, gain: 0.5, decay: 0.04 });
  }

  /** Bull-whip crack: swish followed by a supersonic snap. */
  whip(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(this.sfx, t, { f: 500, f1: 3500, q: 2.5, gain: 0.18, attack: 0.12, decay: 0.05 });
    this.noise(this.sfx, t + 0.17, { type: 'highpass', f: 1800, gain: 0.9, decay: 0.04 });
    this.noise(this.sfx, t + 0.17, { f: 900, q: 0.8, gain: 0.5, decay: 0.07 });
    this.tone(this.sfx, t + 0.17, { f: 2500, f1: 800, gain: 0.08, decay: 0.05 });
  }

  hiss(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(this.sfx, t, { type: 'highpass', f: 5200, gain: 0.22, attack: 0.08, decay: 0.9 });
    this.noise(this.sfx, t, { f: 7000, q: 2, gain: 0.08, attack: 0.1, decay: 0.8 });
  }

  boulder(on: boolean): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (on && !this.boulderLoop && this.sfxOn) {
      const src = ctx.createBufferSource();
      src.buffer = this.brownBuf;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 160;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(0.5, ctx.currentTime, 0.4);
      src.connect(lp).connect(gain).connect(this.sfx);
      src.start();
      this.boulderLoop = { src, gain };
    } else if (!on && this.boulderLoop) {
      const l = this.boulderLoop;
      l.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
      l.src.stop(ctx.currentTime + 1.5);
      this.boulderLoop = null;
    }
  }

  /** Stone grinding on stone as the table takes a new shape. */
  tableShift(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(this.sfx, t, { type: 'lowpass', f: 170, f1: 420, gain: 0.55, attack: 0.12, decay: 0.8, brown: true });
    this.noise(this.sfx, t + 0.05, { f: 700, f1: 260, q: 1.4, gain: 0.1, attack: 0.1, decay: 0.7 });
    for (const [at, x] of [
      [0.5, 170],
      [0.66, 390],
      [0.84, 280],
    ]) {
      const d = this.pan(x, this.sfx);
      this.tone(d, t + at, { f: 78, f1: 34, gain: 0.6, decay: 0.2 });
      this.noise(d, t + at, { type: 'lowpass', f: 320, gain: 0.4, decay: 0.12, brown: true });
    }
  }

  /** Boulder hitting the ball or its end stops. */
  boulderThud(x: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const d = this.pan(x, this.sfx);
    this.tone(d, t, { f: 60, f1: 30, gain: 0.7, decay: 0.3 });
    this.noise(d, t, { type: 'lowpass', f: 250, gain: 0.6, decay: 0.25, brown: true });
  }

  buzz(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.tone(this.sfx, t, { type: 'sawtooth', f: 70, gain: 0.25, decay: 0.05, hold: 0.45 });
    this.tone(this.sfx, t, { type: 'square', f: 140, gain: 0.08, decay: 0.05, hold: 0.45 });
  }

  tick(i: number): void {
    if (!this.ok()) return;
    const t = this.now;
    this.tone(this.sfx, t, { type: 'square', f: 880 + (i % 8) * 30, gain: 0.05, decay: 0.04 });
    this.noise(this.sfx, t, { f: 3000, q: 4, gain: 0.08, decay: 0.008 });
  }

  // ---------- jingles (original) ----------

  private brass(dest: Dest, t: number, freq: number, dur: number, gain: number): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.03);
    g.gain.setTargetAtTime(gain * 0.7, t + 0.05, 0.1);
    g.gain.setTargetAtTime(0.0001, t + dur * 0.92, 0.04);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(freq * 1.2, t);
    f.frequency.exponentialRampToValueAtTime(freq * 6, t + 0.05);
    f.frequency.setTargetAtTime(freq * 3.2, t + 0.08, 0.12);
    f.connect(g).connect(dest);
    for (const det of [-6, 5]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      o.detune.value = det;
      const vib = ctx.createOscillator();
      vib.frequency.value = 5.5;
      const vg = ctx.createGain();
      vg.gain.value = 0;
      vg.gain.setValueAtTime(0, t);
      vg.gain.linearRampToValueAtTime(freq * 0.006, t + dur);
      vib.connect(vg).connect(o.frequency);
      o.connect(f);
      o.start(t);
      vib.start(t);
      o.stop(t + dur + 0.2);
      vib.stop(t + dur + 0.2);
    }
  }

  private timpani(dest: Dest, t: number, freq: number, gain: number): void {
    this.tone(dest, t, { f: freq * 1.15, f1: freq, gain, decay: 0.5 });
    this.noise(dest, t, { type: 'lowpass', f: 300, gain: gain * 0.5, decay: 0.15 });
  }

  private snare(dest: Dest, t: number, gain: number): void {
    this.noise(dest, t, { type: 'highpass', f: 1800, gain, decay: 0.09 });
    this.tone(dest, t, { type: 'triangle', f: 210, f1: 160, gain: gain * 0.6, decay: 0.05 });
  }

  /** Short heroic fanfares. `kind` picks the phrase. */
  fanfare(kind: 'start' | 'mode' | 'jackpot' | 'multiball' | 'extra' | 'complete' | 'over'): void {
    if (!this.ok()) return;
    const t = this.now + 0.02;
    const d = this.sfx;
    const N = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
    const phrases: Record<typeof kind, [number, number][]> = {
      start: [[62, 0.18], [62, 0.09], [65, 0.09], [69, 0.36], [67, 0.18], [69, 0.18], [74, 0.6]],
      mode: [[67, 0.12], [72, 0.12], [76, 0.24], [74, 0.12], [79, 0.5]],
      jackpot: [[72, 0.1], [76, 0.1], [79, 0.1], [84, 0.5], [79, 0.12], [84, 0.7]],
      multiball: [[60, 0.16], [60, 0.08], [63, 0.08], [67, 0.32], [65, 0.16], [68, 0.16], [72, 0.32], [70, 0.16], [75, 0.8]],
      extra: [[72, 0.12], [74, 0.12], [76, 0.12], [77, 0.12], [79, 0.6]],
      complete: [[67, 0.2], [71, 0.2], [74, 0.2], [79, 0.7]],
      over: [[69, 0.4], [65, 0.4], [62, 0.4], [57, 0.9]],
    };
    let at = t;
    for (const [n, dur] of phrases[kind]) {
      this.brass(d, at, N(n), dur, 0.09);
      this.brass(d, at, N(n - 12), dur, 0.05);
      at += dur;
    }
    this.timpani(d, t, N(38), 0.5);
    this.timpani(d, at - 0.1, N(38), 0.6);
  }

  // ---------- rolling ball ----------

  private startRolling(): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.8;
    bp.frequency.value = 300;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1200;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(bp).connect(lp).connect(gain).connect(this.sfx);
    // Low wooden rumble of the playfield.
    const bsrc = ctx.createBufferSource();
    bsrc.buffer = this.brownBuf;
    bsrc.loop = true;
    const blp = ctx.createBiquadFilter();
    blp.type = 'lowpass';
    blp.frequency.value = 140;
    const rumble = ctx.createGain();
    rumble.gain.value = 0;
    bsrc.connect(blp).connect(rumble).connect(this.sfx);
    src.start();
    bsrc.start();
    this.roll = { src, bp, lp, gain, rumble };
  }

  /** Feed in the rolling speed (sum over balls on the wood) each frame. */
  rolling(speed: number, onWood: boolean): void {
    if (!this.roll || !this.ctx) return;
    const t = this.ctx.currentTime;
    const v = onWood && this.sfxOn ? Math.min(1, speed / 2500) : 0;
    const jitter = 0.85 + Math.random() * 0.3;
    this.roll.gain.gain.setTargetAtTime(v * 0.22 * jitter, t, 0.03);
    this.roll.rumble.gain.setTargetAtTime(v * 0.9, t, 0.05);
    this.roll.bp.frequency.setTargetAtTime(180 + v * 900, t, 0.05);
    this.roll.lp.frequency.setTargetAtTime(600 + v * 2400, t, 0.05);
  }

  // ---------- background score ----------

  startMusic(tempo = 112): void {
    this.musicTempo = tempo;
    if (this.musicPlaying) return;
    this.musicPlaying = true;
    this.musicStep = 0;
    if (this.ctx) this.scheduleMusic();
  }

  stopMusic(): void {
    this.musicPlaying = false;
    clearTimeout(this.musicTimer);
  }

  setTempo(bpm: number): void {
    this.musicTempo = bpm;
  }

  // An original 8-bar march in D minor: melody, bass, snare and timpani.
  private static readonly MELODY: (number | null)[] = [
    62, null, 65, 69, 74, null, 72, 69, 70, null, 69, 67, 69, null, null, null,
    62, null, 65, 69, 74, null, 77, 76, 74, null, 72, 70, 69, null, null, null,
    70, null, 69, 67, 65, null, 67, 69, 67, null, 65, 64, 62, null, 64, 65,
    67, null, 69, 70, 72, 74, 72, 70, 69, null, 64, null, 62, null, null, null,
  ];
  private static readonly BASS: number[] = [38, 38, 34, 33, 38, 38, 36, 33, 34, 36, 33, 38, 31, 33, 34, 38];

  private scheduleMusic(): void {
    if (!this.ctx || !this.musicPlaying) return;
    const ctx = this.ctx;
    const stepDur = 60 / this.musicTempo / 2;
    if (this.musicNext < ctx.currentTime) this.musicNext = ctx.currentTime + 0.05;
    const N = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
    while (this.musicNext < ctx.currentTime + 0.25) {
      const s = this.musicStep % 64;
      const t = this.musicNext;
      const m = Sound.MELODY[s];
      if (m !== null) {
        let len = 1;
        while (len < 4 && Sound.MELODY[(s + len) % 64] === null) len++;
        this.brass(this.musicBus, t, N(m), stepDur * len * 0.95, 0.07);
      }
      if (s % 4 === 0) {
        const b = Sound.BASS[(s / 4) % 16];
        this.tone(this.musicBus, t, { type: 'triangle', f: N(b), gain: 0.22, decay: stepDur * 3, hold: stepDur * 0.5 });
      }
      if (s % 8 === 4) this.snare(this.musicBus, t, 0.1);
      if (s % 2 === 1) this.snare(this.musicBus, t, 0.025);
      if (s % 16 === 0) this.timpani(this.musicBus, t, N(38), 0.35);
      this.musicNext += stepDur;
      this.musicStep++;
    }
    this.musicTimer = setTimeout(() => this.scheduleMusic(), 80);
  }

  // ---------- voice callouts ----------

  say(text: string): void {
    if (!this.voiceOn || !this.sfxOn || typeof speechSynthesis === 'undefined') return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.pitch = 0.6;
      u.rate = 1.02;
      u.volume = 0.9;
      speechSynthesis.speak(u);
    } catch {
      // Speech is decoration only.
    }
  }
}
