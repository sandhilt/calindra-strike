/**
 * The radio's static: band-limited noise, crackle and a sliding whistle at high interference, heard only while the set
 * talks or a survivor stands near a field radio. Ported from the preview's `rfiTick` audio, the same numbers.
 */
export class RadioStatic {
  private readonly ctx: AudioContext;
  private readonly out: GainNode;
  private readonly band: BiquadFilterNode;
  private readonly hiss: GainNode;
  private readonly crackle: GainNode;
  private readonly whistle: GainNode;
  private readonly osc: OscillatorNode;

  constructor(ctx: AudioContext, bus: AudioNode) {
    this.ctx = ctx;
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    this.band = ctx.createBiquadFilter();
    this.band.type = 'bandpass';
    this.band.frequency.value = 1600;
    this.band.Q.value = 1.4;
    this.hiss = ctx.createGain();
    this.hiss.gain.value = 0.7;
    const crackleBand = ctx.createBiquadFilter();
    crackleBand.type = 'bandpass';
    crackleBand.frequency.value = 3400;
    crackleBand.Q.value = 2.2;
    this.crackle = ctx.createGain();
    this.crackle.gain.value = 0;
    this.osc = ctx.createOscillator();
    this.osc.type = 'sine';
    this.osc.frequency.value = 1350;
    this.whistle = ctx.createGain();
    this.whistle.gain.value = 0;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    src.connect(this.band).connect(this.hiss).connect(this.out);
    src.connect(crackleBand).connect(this.crackle).connect(this.out);
    this.osc.connect(this.whistle).connect(this.out);
    this.out.connect(bus);
    src.start();
    this.osc.start();
  }

  /** One frame. `level` is the listener's interference (0 to 1), `hear` how much of the set reaches them (0 to 1), `t` the clock. */
  update(dt: number, t: number, level: number, hear: number): void {
    const now = this.ctx.currentTime;
    const v = Math.max(0, Math.min(1, level));
    this.out.gain.setTargetAtTime(hear * v * 0.22, now, 0.05);
    this.band.frequency.setTargetAtTime(1250 + v * 950 + Math.sin(t * 7.3) * 160, now, 0.06);
    this.hiss.gain.setTargetAtTime(0.55 + v * 0.65, now, 0.06);
    if (hear > 0 && v > 0.08 && Math.random() < dt * (4 + v * 26)) {
      this.crackle.gain.setValueAtTime((0.35 + Math.random() * 0.85) * v, now);
      this.crackle.gain.setTargetAtTime(0, now + 0.012, 0.016);
    }
    const hi = Math.max(0, (v - 0.45) / 0.55);
    this.whistle.gain.setTargetAtTime(hi * hi * 0.06, now, 0.06);
    if (hi > 0) this.osc.frequency.setTargetAtTime(920 + 1500 * (0.5 + 0.5 * Math.sin(t * 0.9 + Math.sin(t * 0.33) * 2.2 + v * 3)), now, 0.07);
  }
}
