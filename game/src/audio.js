// Cinderwing sound: everything synthesized, no audio files.
// A radial-engine thrum tied to throttle, wind tied to airspeed,
// and small chimes for rings, scoops, drops and warnings.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // engine: two detuned saws through a lowpass, gain by throttle
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    this.oscA = ctx.createOscillator(); this.oscA.type = 'sawtooth';
    this.oscB = ctx.createOscillator(); this.oscB.type = 'square';
    this.oscA.connect(lp); this.oscB.connect(lp);
    lp.connect(this.engineGain); this.engineGain.connect(this.master);
    this.oscA.start(); this.oscB.start();

    // wind: filtered noise, gain by airspeed
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    noise.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.master);
    noise.start();
  }

  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = flying && !this.muted;
    this.engineGain.gain.setTargetAtTime(on ? 0.05 + throttle * 0.11 : 0, t, 0.12);
    const rpm = 52 + throttle * 68;
    this.oscA.frequency.setTargetAtTime(rpm, t, 0.1);
    this.oscB.frequency.setTargetAtTime(rpm * 1.5 + 2, t, 0.1);
    this.windGain.gain.setTargetAtTime(on ? Math.min(0.16, speed / 620) : 0, t, 0.2);
  }

  blip(freq, dur = 0.16, type = 'sine', gain = 0.16, when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  ring() { this.blip(880, 0.18); this.blip(1318, 0.26, 'sine', 0.14, 0.09); }
  scoop() { this.blip(392, 0.2, 'triangle', 0.12); this.blip(587, 0.24, 'triangle', 0.1, 0.1); }
  drop() { this.blip(300, 0.4, 'triangle', 0.14); this.blip(180, 0.5, 'sine', 0.12, 0.06); }
  doused() { [659, 880, 1174].forEach((f, i) => this.blip(f, 0.3, 'sine', 0.14, i * 0.11)); }
  warn() { this.blip(1174, 0.12, 'square', 0.05); }
  thud() { this.blip(74, 0.45, 'sine', 0.3); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this.blip(f, 0.42, 'triangle', 0.16, i * 0.14)); }
}
