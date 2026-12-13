import { bus } from "./bus";

/**
 * A procedural cabinet ambience (no audio files, nothing to license):
 * low room tone, occasional paper rustles, a wooden creak, and distant synthetic birdsong.
 * Montage cuts tick softly on the beat. Muted until the visitor opts in.
 */
export class Ambience {
  ctx: AudioContext | null = null;
  master!: GainNode;
  on = false;
  private noise!: AudioBuffer;
  private timers: number[] = [];

  private init() {
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 * 0.5 + w * 0.5; }
    // room tone: brown-ish noise through a low shelf
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 320;
    const g = ctx.createGain(); g.gain.value = 0.10;
    src.connect(lp).connect(g).connect(this.master); src.start();
    bus.on("cut", () => this.tick());
  }

  toggle() {
    if (!this.ctx) this.init();
    const ctx = this.ctx!;
    this.on = !this.on;
    if (ctx.state === "suspended") ctx.resume();
    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.setTargetAtTime(this.on ? 0.9 : 0, ctx.currentTime, 0.4);
    this.timers.forEach(clearTimeout); this.timers = [];
    if (this.on) { this.loop("rustle", 3000, 7000); this.loop("bird", 5000, 11000); this.loop("creak", 9000, 18000); }
    return this.on;
  }

  private loop(kind: "rustle" | "bird" | "creak", min: number, max: number) {
    const t = window.setTimeout(() => { if (!this.on) return; this[kind](); this.loop(kind, min, max); }, min + Math.random() * (max - min));
    this.timers.push(t);
  }

  private burst(freq: number, q: number, dur: number, gain: number, type: BiquadFilterType = "bandpass", pan = 0) {
    const ctx = this.ctx!, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    s.connect(f).connect(g).connect(p).connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  tick() { if (this.on && this.ctx) this.burst(3800, 1.2, 0.05, 0.05, "highpass"); }

  rustle() {
    const n = 3 + Math.floor(Math.random() * 5), pan = Math.random() * 1.2 - 0.6;
    for (let i = 0; i < n; i++) setTimeout(() => this.burst(1800 + Math.random() * 2600, 0.9, 0.12 + Math.random() * 0.2, 0.08, "bandpass", pan), i * (60 + Math.random() * 90));
  }

  creak() {
    const ctx = this.ctx!, t = ctx.currentTime, dur = 0.8 + Math.random() * 0.9;
    const o = ctx.createOscillator(); o.type = "sawtooth";
    o.frequency.setValueAtTime(70 + Math.random() * 30, t); o.frequency.linearRampToValueAtTime(110 + Math.random() * 60, t + dur);
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 600; f.Q.value = 8;
    const am = ctx.createGain(); const lfo = ctx.createOscillator(); lfo.frequency.value = 23; const lg = ctx.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg).connect(am.gain);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.025, t + 0.2); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(f).connect(am).connect(g).connect(this.master); o.start(t); lfo.start(t); o.stop(t + dur); lfo.stop(t + dur);
  }

  bird() {
    const ctx = this.ctx!, pan = Math.random() * 1.6 - 0.8;
    const notes = 2 + Math.floor(Math.random() * 5);
    const base = 2600 + Math.random() * 1600;
    for (let i = 0; i < notes; i++) {
      const t = ctx.currentTime + i * (0.09 + Math.random() * 0.08), dur = 0.06 + Math.random() * 0.08;
      const o = ctx.createOscillator(); o.type = "sine";
      const f0 = base * (0.85 + Math.random() * 0.3);
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * (Math.random() > 0.5 ? 1.5 : 0.7), t + dur);
      const fm = ctx.createOscillator(); fm.frequency.value = 40 + Math.random() * 60; const fg = ctx.createGain(); fg.gain.value = 120;
      fm.connect(fg).connect(o.frequency);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.018, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const p = ctx.createStereoPanner(); p.pan.value = pan;
      o.connect(g).connect(p).connect(this.master); o.start(t); fm.start(t); o.stop(t + dur + 0.02); fm.stop(t + dur + 0.02);
    }
  }
}
