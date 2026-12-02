// LINGKAR SENJA — procedural sound.
//
// Every sound is synthesised with WebAudio: no audio files, no network.
// The engine is two detuned oscillators whose pitch follows speed; drift
// is filtered noise; the countdown beeps, the finish plays a little
// fanfare, and a slow bassline loops underneath the race. Audio starts
// only after the player's first gesture, so browsers allow it.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.driftSrc = null;
    this.driftGain = null;
    this.driftFilter = null;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  /** Call from a user gesture (Enter / click). Safe to call twice. */
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      const ctx = this.ctx;

      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(ctx.destination);

      // Engine hum: saw + square, one octave apart, through a lowpass.
      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 900;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc = ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 60;
      this.engineOsc2 = ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineOsc2.frequency.value = 30;
      const g2 = ctx.createGain();
      g2.gain.value = 0.4;
      this.engineOsc.connect(this.engineFilter);
      this.engineOsc2.connect(g2);
      g2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();
      this.engineOsc2.start();

      // Drift noise: looped white noise through a bandpass.
      const len = ctx.sampleRate * 1;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.driftSrc = ctx.createBufferSource();
      this.driftSrc.buffer = buf;
      this.driftSrc.loop = true;
      this.driftFilter = ctx.createBiquadFilter();
      this.driftFilter.type = 'bandpass';
      this.driftFilter.frequency.value = 1400;
      this.driftFilter.Q.value = 0.8;
      this.driftGain = ctx.createGain();
      this.driftGain.gain.value = 0;
      this.driftSrc.connect(this.driftFilter);
      this.driftFilter.connect(this.driftGain);
      this.driftGain.connect(this.master);
      this.driftSrc.start();

      this.startMusic();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.9;
  }

  /** Per-frame: engine pitch follows speed, drift noise follows sliding. */
  update(speedNorm, throttle, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speedNorm * 175 + throttle * 22;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(freq * 0.5, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(500 + speedNorm * 1600, t, 0.1);
    this.engineGain.gain.setTargetAtTime(racing ? 0.045 + speedNorm * 0.05 : 0.02, t, 0.1);
    this.driftGain.gain.setTargetAtTime(drifting ? 0.12 : 0, t, 0.05);
  }

  beep(freq = 440, dur = 0.12, vol = 0.16, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  countBeep(final) {
    this.beep(final ? 880 : 440, final ? 0.35 : 0.14, 0.2);
  }

  thud() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.16);
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.2);
  }

  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.beep(f, 0.28, 0.18, i * 0.13));
  }

  // A slow sunset bassline: A minor, one note a beat, scheduled ahead.
  startMusic() {
    if (this.musicTimer) return;
    const notes = [110, 110, 130.81, 164.81, 110, 98, 110, 146.83];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.muted) return;
      const f = notes[this.musicStep % notes.length];
      this.musicStep += 1;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 0.6);
    }, 320);
  }
}
