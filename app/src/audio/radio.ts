/**
 * Procedural radio: three synth stations + "off", 100% Web Audio, no files.
 * Press R (or the HUD button) to cycle.
 */
export interface RadioStation {
  name: string;
  bpm: number;
  lead: OscillatorType;
  bass: OscillatorType;
  scale: number[];      // semitone offsets
  root: number;         // Hz
}

export const STATIONS: RadioStation[] = [
  { name: 'Neon FM', bpm: 112, lead: 'sine', bass: 'square', scale: [0, 3, 5, 7, 10], root: 220 },
  { name: 'Midnight Synth', bpm: 84, lead: 'sawtooth', bass: 'triangle', scale: [0, 2, 3, 7, 8], root: 196 },
  { name: 'City Pulse', bpm: 132, lead: 'square', bass: 'sawtooth', scale: [0, 4, 7, 12, 14], root: 262 },
];

export class Radio {
  index = 0;                         // 0 = off, 1..3 = station
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private step = 0;
  private nextTime = 0;
  private pattern = [0, 2, 4, 2, 1, 3, 4, 3, 0, 2, 4, 2, 1, 4, 3, 1];

  attach(ctx: AudioContext, destination: AudioNode): void {
    this.ctx = ctx;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0.12;
    this.gain.connect(destination);
  }

  get label(): string {
    return this.index === 0 ? 'Radio Off' : STATIONS[this.index - 1].name;
  }

  cycle(): string {
    this.index = (this.index + 1) % (STATIONS.length + 1);
    this.step = 0;
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.05;
    return this.label;
  }

  update(dt: number): void {
    void dt;
    if (this.index === 0 || !this.ctx || !this.gain) return;
    const st = STATIONS[this.index - 1];
    const stepDur = 60 / st.bpm / 2;                 // eighth notes
    if (this.nextTime < this.ctx.currentTime) this.nextTime = this.ctx.currentTime + 0.05;

    while (this.nextTime < this.ctx.currentTime + 0.15) {
      const i = this.step % this.pattern.length;
      const semi = st.scale[this.pattern[i] % st.scale.length];
      this.note(st.root * Math.pow(2, semi / 12), this.nextTime, stepDur * 0.9, st.lead, 0.16);
      if (i % 4 === 0) {
        const bassSemi = st.scale[0] - 12;
        this.note(st.root * Math.pow(2, bassSemi / 12), this.nextTime, stepDur * 1.8, st.bass, 0.22);
      }
      if (i % 8 === 4) this.hat(this.nextTime);
      this.nextTime += stepDur;
      this.step++;
    }
  }

  private note(freq: number, when: number, dur: number, type: OscillatorType, vol: number): void {
    if (!this.ctx || !this.gain) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(this.gain);
    o.start(when); o.stop(when + dur + 0.05);
  }

  private hat(when: number): void {
    if (!this.ctx || !this.gain) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'square';
    o.frequency.value = 6000;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.05, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);
    o.connect(g); g.connect(this.gain);
    o.start(when); o.stop(when + 0.08);
  }
}
