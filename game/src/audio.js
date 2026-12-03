// LINGKAR SENJA — synthesised sound: no audio files. A two-oscillator
// engine whose pitch follows speed, filtered noise for drifting, a thud
// for wall hits, and a little fanfare at the finish. Everything is guarded:
// if the browser has no audio, the game stays silent instead of throwing.

export function makeAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let noiseBuf = null;
  let noiseSrc = null;
  let noiseGain = null;
  let muted = false;
  let musicTimer = null;

  const audio = {
    get muted() {
      return muted;
    },
    ensure() {
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        // Engine: sawtooth + sub-square through a lowpass, gain by throttle.
        engineOsc = ctx.createOscillator();
        engineOsc.type = 'sawtooth';
        engineOsc2 = ctx.createOscillator();
        engineOsc2.type = 'square';
        engineGain = ctx.createGain();
        engineGain.gain.value = 0;
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 900;
        engineOsc.connect(filt);
        engineOsc2.connect(filt);
        filt.connect(engineGain);
        engineGain.connect(ctx.destination);
        engineOsc.start();
        engineOsc2.start();
        // Drift noise: looped white noise through a bandpass.
        noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = noiseBuf;
        noiseSrc.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1400;
        bp.Q.value = 0.8;
        noiseGain = ctx.createGain();
        noiseGain.gain.value = 0;
        noiseSrc.connect(bp);
        bp.connect(noiseGain);
        noiseGain.connect(ctx.destination);
        noiseSrc.start();
        audio.startMusic();
      } catch {
        ctx = null;
      }
    },
    engine(speed, throttle) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const f = 55 + (speed / 470) * 165 + throttle * 22;
      engineOsc.frequency.setTargetAtTime(f, t, 0.05);
      engineOsc2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
      engineGain.gain.setTargetAtTime(0.028 + throttle * 0.035, t, 0.08);
    },
    drift(on) {
      if (!ctx || !noiseGain) return;
      noiseGain.gain.setTargetAtTime(muted ? 0 : on ? 0.06 : 0, ctx.currentTime, 0.06);
    },
    thud() {
      if (!ctx || muted) return;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(110, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.2);
    },
    beep(final) {
      if (!ctx || muted) return;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = final ? 880 : 440;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (final ? 0.5 : 0.18));
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + (final ? 0.55 : 0.2));
    },
    fanfare() {
      if (!ctx || muted) return;
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        const g = ctx.createGain();
        const t0 = ctx.currentTime + i * 0.13;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.5);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(t0);
        o.stop(t0 + 0.55);
      });
    },
    whoosh() {
      if (!ctx || muted || !noiseBuf) return;
      // Turbo pad: a rising filtered-noise sweep, 0.5 s.
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.2;
      const t0 = ctx.currentTime;
      bp.frequency.setValueAtTime(500, t0);
      bp.frequency.exponentialRampToValueAtTime(4200, t0 + 0.45);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.5);
      src.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      src.start(t0);
      src.stop(t0 + 0.55);
    },
    startMusic() {
      if (!ctx || musicTimer) return;
      // Sunset drive: a slow triangle bassline under a pentatonic lead
      // that changes phrase every bar (A minor pentatonic: A C D E G),
      // plus a soft pad chord on each bar change — the same loop never
      // repeats twice in a row, and lap 3 (called with setLap below)
      // lifts the lead an octave for the finale.
      const roots = [55, 55, 65.41, 49];
      const phrases = [
        [220, 261.63, 293.66, 329.63],
        [261.63, 329.63, 392, 329.63],
        [293.66, 261.63, 220, 261.63],
        [329.63, 392, 440, 392],
      ];
      let bar = 0;
      musicTimer = setInterval(() => {
        if (muted || !ctx) return;
        const root = roots[bar % roots.length];
        const phrase = phrases[bar % phrases.length];
        const lift = audio._lap >= 3 ? 2 : 1;
        bar++;
        // Bass roots, one bar every 2.4 s.
        [0, 0.5, 1.0, 1.5].forEach((off, i) => {
          const o = ctx.createOscillator();
          o.type = 'triangle';
          o.frequency.value = root * (i === 3 ? 1.5 : 1);
          const g = ctx.createGain();
          const t0 = ctx.currentTime + off * 0.6;
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.05);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
          o.connect(g);
          g.connect(ctx.destination);
          o.start(t0);
          o.stop(t0 + 0.6);
        });
        // Lead: one note per beat, sine, quieter than the bass.
        phrase.forEach((f, i) => {
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = f * lift;
          const g = ctx.createGain();
          const t0 = ctx.currentTime + i * 0.6;
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(0.035, t0 + 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
          o.connect(g);
          g.connect(ctx.destination);
          o.start(t0);
          o.stop(t0 + 0.6);
        });
        // Pad chord on the bar's first beat: root + fifth, barely there.
        [1, 1.5].forEach((mul) => {
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = root * 4 * mul;
          const g = ctx.createGain();
          const t0 = ctx.currentTime;
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(0.012, t0 + 0.3);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 2.3);
          o.connect(g);
          g.connect(ctx.destination);
          o.start(t0);
          o.stop(t0 + 2.4);
        });
      }, 2400);
    },
    // The race calls this when the lap changes, so the music lifts on
    // the final lap instead of looping the same phrase all race.
    setLap(lap) {
      audio._lap = lap;
    },
    toggleMute() {
      muted = !muted;
      if (ctx && engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      if (ctx && noiseGain) noiseGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      return muted;
    },
  };
  return audio;
}
