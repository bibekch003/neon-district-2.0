// Procedural audio via WebAudio — no external sound files required.
export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.engine = null;
    this.rainGain = null;
    this.roadGain = null;
    this.hornNodes = null;
    this.radio = null;
  }

  init() {
    if (this.ready) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(this.ctx.destination);

      // noise buffer
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

      // rain
      this.rainSrc = this.ctx.createBufferSource();
      this.rainSrc.buffer = this.noiseBuf;
      this.rainSrc.loop = true;
      this.rainFilter = this.ctx.createBiquadFilter();
      this.rainFilter.type = 'highpass';
      this.rainFilter.frequency.value = 1200;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      this.rainSrc.connect(this.rainFilter).connect(this.rainGain).connect(this.master);
      this.rainSrc.start();

      // road / tyre noise
      this.roadSrc = this.ctx.createBufferSource();
      this.roadSrc.buffer = this.noiseBuf;
      this.roadSrc.loop = true;
      this.roadFilter = this.ctx.createBiquadFilter();
      this.roadFilter.type = 'lowpass';
      this.roadFilter.frequency.value = 420;
      this.roadGain = this.ctx.createGain();
      this.roadGain.gain.value = 0;
      this.roadSrc.connect(this.roadFilter).connect(this.roadGain).connect(this.master);
      this.roadSrc.start();

      // wind noise (scales with speed)
      this.windSrc = this.ctx.createBufferSource();
      this.windSrc.buffer = this.noiseBuf;
      this.windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 520;
      this.windFilter.Q.value = 0.6;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      this.windSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);
      this.windSrc.start();

      // ambient traffic / environment bed
      this.ambSrc = this.ctx.createBufferSource();
      this.ambSrc.buffer = this.noiseBuf;
      this.ambSrc.loop = true;
      this.ambFilter = this.ctx.createBiquadFilter();
      this.ambFilter.type = 'lowpass';
      this.ambFilter.frequency.value = 260;
      this.ambGain = this.ctx.createGain();
      this.ambGain.gain.value = 0.012;
      this.ambSrc.connect(this.ambFilter).connect(this.ambGain).connect(this.master);
      this.ambSrc.start();

      this.ready = true;
    } catch (e) {
      console.warn('Audio init failed', e);
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  startEngine(spec) {
    if (!this.ready) return;
    this.stopEngine();
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    g.connect(lp).connect(this.master);

    const oscs = [];
    const base = spec.engineNote || 60;
    const harmonics = [1, 2, 0.5, 3];
    const gains = [0.5, 0.28, 0.35, 0.12];
    for (let i = 0; i < harmonics.length; i++) {
      const o = ctx.createOscillator();
      o.type = i === 0 ? 'sawtooth' : i === 2 ? 'square' : 'triangle';
      o.frequency.value = base * harmonics[i];
      const og = ctx.createGain();
      og.gain.value = gains[i];
      o.connect(og).connect(g);
      o.start();
      oscs.push({ o, h: harmonics[i] });
    }
    // exhaust rumble layer (filtered noise gated by throttle)
    const exhSrc = ctx.createBufferSource();
    exhSrc.buffer = this.noiseBuf;
    exhSrc.loop = true;
    const exhFilter = ctx.createBiquadFilter();
    exhFilter.type = 'lowpass';
    exhFilter.frequency.value = 180;
    const exhGain = ctx.createGain();
    exhGain.gain.value = 0;
    exhSrc.connect(exhFilter).connect(exhGain).connect(this.master);
    exhSrc.start();

    // turbo whine
    const turbo = ctx.createOscillator();
    turbo.type = 'sine';
    turbo.frequency.value = 1800;
    const tg = ctx.createGain();
    tg.gain.value = 0;
    turbo.connect(tg).connect(this.master);
    turbo.start();

    this.engine = { g, lp, oscs, turbo, tg, base, exhGain, exhFilter, exhSrc };
  }

  stopEngine() {
    if (this.engine) {
      try {
        this.engine.oscs.forEach(({ o }) => o.stop());
        this.engine.turbo.stop();
        this.engine.exhSrc.stop();
      } catch (e) {}
      this.engine = null;
    }
  }

  updateEngine(rpm, throttle, speedKmh, cabin) {
    if (!this.ready || !this.engine) return;
    const e = this.engine;
    const f = e.base * (0.75 + (rpm / 600) * 0.42);
    for (const { o, h } of e.oscs) o.frequency.value = f * h;
    e.turbo.frequency.value = 900 + rpm * 0.9;
    e.tg.gain.value = throttle * 0.035;
    const vol = (0.1 + throttle * 0.18) * (cabin ? 0.6 : 1.0);
    e.g.gain.value += (vol - e.g.gain.value) * 0.15;
    e.lp.frequency.value = 400 + rpm * 0.6 + throttle * 900;

    if (this.roadGain) this.roadGain.gain.value = Math.min(0.16, (speedKmh / 100) * 0.14) * (cabin ? 0.55 : 1);
    if (this.roadFilter) this.roadFilter.frequency.value = 280 + speedKmh * 4;
    if (this.engine.exhGain) {
      this.engine.exhGain.gain.value = (0.02 + throttle * 0.09) * (cabin ? 0.5 : 1);
      this.engine.exhFilter.frequency.value = 120 + rpm * 0.12;
    }
    if (this.windGain) this.windGain.gain.value = Math.min(0.09, Math.pow(speedKmh / 140, 2) * 0.12) * (cabin ? 0.45 : 1);
  }

  setRain(amount) {
    if (!this.ready) return;
    this.rainGain.gain.value = amount * 0.22;
  }

  setAmbience(level) {
    if (!this.ready || !this.ambGain) return;
    this.ambGain.gain.value = 0.006 + Math.min(1, level) * 0.03;
  }

  horn(on) {
    if (!this.ready) return;
    if (on && !this.hornNodes) {
      const ctx = this.ctx;
      const g = ctx.createGain();
      g.gain.value = 0.001;
      g.connect(this.master);
      const os = [];
      for (const f of [370, 466]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.connect(g);
        o.start();
        os.push(o);
      }
      g.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 0.03);
      this.hornNodes = { g, os };
    } else if (!on && this.hornNodes) {
      const { g, os } = this.hornNodes;
      g.gain.linearRampToValueAtTime(0.0001, this.ctx.currentTime + 0.08);
      const osRef = os;
      setTimeout(() => osRef.forEach((o) => { try { o.stop(); } catch (e) {} }), 150);
      this.hornNodes = null;
    }
  }

  burst(freq, dur, vol) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start();
    src.stop(ctx.currentTime + dur + 0.05);
  }

  airBrake() {
    this.burst(2200, 0.45, 0.25);
  }
  indicatorTick() {
    this.burst(1600, 0.04, 0.08);
  }
  crash() {
    this.burst(220, 0.5, 0.6);
    this.burst(90, 0.6, 0.5);
  }
  gearShift() {
    this.burst(600, 0.06, 0.07);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.7;
  }

  // simple procedural radio: 3 stations, each a looping chord progression
  toggleRadio(on, station = 0) {
    if (!this.ready) return;
    if (this.radio) {
      try { this.radio.stop(); } catch (e) {}
      this.radio = null;
      return;
    }
    if (!on) return;
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = 0.07;
    g.connect(this.master);
    const scales = [
      [220, 261.6, 329.6, 392],
      [196, 246.9, 293.7, 369.9],
      [174.6, 220, 261.6, 329.6],
    ];
    const notes = scales[station % 3];
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = notes[0];
    o.connect(g);
    o.start();
    let step = 0;
    const iv = setInterval(() => {
      if (!this.radio) { clearInterval(iv); return; }
      step = (step + 1) % 16;
      const n = notes[step % notes.length] * (step % 8 < 4 ? 1 : 2);
      o.frequency.setTargetAtTime(n, ctx.currentTime, 0.03);
    }, 260);
    this.radio = {
      stop: () => { clearInterval(iv); try { o.stop(); } catch (e) {} g.disconnect(); this.radio = null; },
    };
  }
}
