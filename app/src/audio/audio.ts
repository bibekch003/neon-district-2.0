/**
 * Audio: synthesised city ambience, engine, UI chimes. No external files.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private rainGain: GainNode | null = null;
  enabled = true;
  volume = 0.8;

  get context(): AudioContext | null { return this.ctx; }
  get masterOut(): GainNode | null { return this.master; }

  /** Must be called from a user gesture (click). */
  start(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); } catch { return; }

    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);

    // city air — filtered noise
    const len = Math.floor(this.ctx.sampleRate * 2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420;
    const ng = this.ctx.createGain(); ng.gain.value = 0.05;
    noise.connect(lp); lp.connect(ng); ng.connect(this.master);
    noise.start();

    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = this.ctx.createGain(); lfoGain.gain.value = 160;
    lfo.connect(lfoGain); lfoGain.connect(lp.frequency); lfo.start();

    const osc = this.ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = 54;
    const og = this.ctx.createGain(); og.gain.value = 0.028;
    osc.connect(og); og.connect(this.master); osc.start();

    // rain bed
    const rain = this.ctx.createBufferSource();
    rain.buffer = buf; rain.loop = true;
    const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    this.rainGain = this.ctx.createGain(); this.rainGain.gain.value = 0;
    rain.connect(hp); hp.connect(this.rainGain); this.rainGain.connect(this.master);
    rain.start();

    // engine
    this.engineOsc = this.ctx.createOscillator(); this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 55;
    const ef = this.ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 320;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(ef); ef.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start();
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.master) this.master.gain.value = this.enabled ? v : 0;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? this.volume : 0;
  }

  setEngine(speed: number, inCar: boolean): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc) return;
    const target = inCar ? 0.014 + Math.min(0.05, Math.abs(speed) * 0.0022) : 0;
    this.engineGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    if (inCar) this.engineOsc.frequency.setTargetAtTime(46 + Math.abs(speed) * 3.2, this.ctx.currentTime, 0.15);
  }

  setRain(wetness: number): void {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(wetness * 0.08, this.ctx.currentTime, 0.4);
  }

  chime(freqs: number[], vol = 0.07): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime;
    freqs.forEach((f, i) => {
      const o = this.ctx!.createOscillator(), g = this.ctx!.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const st = t0 + i * 0.09;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(vol, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.5);
      o.connect(g); g.connect(this.master!);
      o.start(st); o.stop(st + 0.55);
    });
  }

  click(): void { this.chime([620], 0.04); }
}
