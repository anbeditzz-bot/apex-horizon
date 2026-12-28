// Procedural Web Audio engine & sound effects (zero external assets required!)
const ENGINE_PROFILES = {
  v12:        { base: 74,  harm: 1.5, type1: 'sawtooth', type2: 'triangle', filter: 980,  gain: 0.14 },
  v10:        { base: 68,  harm: 1.25, type1: 'sawtooth', type2: 'square',  filter: 900,  gain: 0.14 },
  flat_v8:    { base: 64,  harm: 2.0, type1: 'sawtooth', type2: 'sawtooth', filter: 1050, gain: 0.13 },
  v8_muscle:  { base: 42,  harm: 1.5, type1: 'sawtooth', type2: 'square',   filter: 520,  gain: 0.17 },
  v8_classic: { base: 46,  harm: 1.5, type1: 'sawtooth', type2: 'triangle', filter: 580,  gain: 0.15 },
  v8_truck:   { base: 38,  harm: 1.5, type1: 'sawtooth', type2: 'square',   filter: 440,  gain: 0.16 },
  diesel:     { base: 34,  harm: 2.0, type1: 'square',   type2: 'sawtooth', filter: 380,  gain: 0.15 },
  i6_turbo:   { base: 56,  harm: 1.5, type1: 'sawtooth', type2: 'triangle', filter: 780,  gain: 0.14 },
  i4_turbo:   { base: 58,  harm: 2.0, type1: 'sawtooth', type2: 'triangle', filter: 820,  gain: 0.13 },
  boxer:      { base: 50,  harm: 1.33, type1: 'sawtooth', type2: 'square',  filter: 640,  gain: 0.15 },
  buggy:      { base: 62,  harm: 2.0, type1: 'sawtooth', type2: 'square',   filter: 860,  gain: 0.13 },
  ev:         { base: 140, harm: 2.0, type1: 'sine',     type2: 'triangle', filter: 1800, gain: 0.10 }
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.initialized = false;
    this.profile = ENGINE_PROFILES.v12;
    this.isEV = false;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);

      // Underground tunnel slapback/reverb send
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.0;
      const delay = this.ctx.createDelay();
      delay.delayTime.value = 0.14;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.36;
      const revFilter = this.ctx.createBiquadFilter();
      revFilter.type = 'lowpass';
      revFilter.frequency.value = 1400;
      this.reverbSend.connect(delay);
      delay.connect(revFilter);
      revFilter.connect(fb);
      fb.connect(delay);
      revFilter.connect(this.master);

      // Engine bus
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 600;
      this.engineFilter.Q.value = 2.0;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineGain.connect(this.reverbSend);

      this.osc1 = this.ctx.createOscillator();
      this.osc2 = this.ctx.createOscillator();
      this.oscSub = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc2.type = 'triangle';
      this.oscSub.type = 'sine';
      this.osc1Gain = this.ctx.createGain();
      this.osc2Gain = this.ctx.createGain();
      this.oscSubGain = this.ctx.createGain();
      this.osc1Gain.gain.value = 0.5;
      this.osc2Gain.gain.value = 0.35;
      this.oscSubGain.gain.value = 0.25;

      this.osc1.connect(this.osc1Gain); this.osc1Gain.connect(this.engineFilter);
      this.osc2.connect(this.osc2Gain); this.osc2Gain.connect(this.engineFilter);
      this.oscSub.connect(this.oscSubGain); this.oscSubGain.connect(this.engineFilter);
      this.osc1.start();
      this.osc2.start();
      this.oscSub.start();

      // Shared white noise buffer for tire screech, wind rush, nitro roar
      const bufLen = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

      // Tire screech loop
      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = this.noiseBuf;
      screechSrc.loop = true;
      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1400;
      this.screechFilter.Q.value = 5.5;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      screechSrc.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.master);
      this.screechGain.connect(this.reverbSend);
      screechSrc.start();

      // Wind + Nitro hiss loop
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 450;
      this.windFilter.Q.value = 0.8;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.master);
      windSrc.start();

      this.initialized = true;
    } catch (_) {}
  }

  setCarProfile(profileName) {
    this.profile = ENGINE_PROFILES[profileName] || ENGINE_PROFILES.v12;
    this.isEV = profileName === 'ev';
    if (!this.initialized) return;
    this.osc1.type = this.profile.type1;
    this.osc2.type = this.profile.type2;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.04);
    }
  }

  update({ rpmNorm, speedKmh, throttle, slip, nitro, underground, paused }) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (paused || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.08);
      this.windGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const p = this.profile;
    const freq = this.isEV
      ? p.base + (speedKmh / 360) * 680
      : p.base * (0.65 + rpmNorm * 2.45);

    this.osc1.frequency.setTargetAtTime(freq, now, 0.03);
    this.osc2.frequency.setTargetAtTime(freq * p.harm, now, 0.03);
    this.oscSub.frequency.setTargetAtTime(freq * 0.5, now, 0.03);

    const filtFreq = p.filter * (0.55 + rpmNorm * 1.45 + (nitro ? 0.55 : 0));
    this.engineFilter.frequency.setTargetAtTime(filtFreq, now, 0.04);

    const targetGain = this.isEV
      ? p.gain * Math.min(1, 0.1 + speedKmh / 200)
      : p.gain * (0.35 + throttle * 0.45 + rpmNorm * 0.35);
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.05);

    // Tire screech
    const sc = Math.min(1, Math.max(0, slip));
    this.screechGain.gain.setTargetAtTime(sc * 0.12, now, 0.04);
    this.screechFilter.frequency.setTargetAtTime(1100 + sc * 600 + (speedKmh / 200) * 250, now, 0.05);

    // Wind & nitro roar
    const windAmt = Math.min(0.14, (speedKmh / 400) * 0.09 + (nitro ? 0.09 : 0));
    this.windGain.gain.setTargetAtTime(windAmt, now, 0.06);
    this.windFilter.frequency.setTargetAtTime(nitro ? 950 : 320 + speedKmh * 2.2, now, 0.06);

    // Underground cavern reverb
    this.reverbSend.gain.setTargetAtTime(underground ? 0.55 : 0.04, now, 0.15);
  }

  playJump() {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.18);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g); g.connect(this.master);
    osc.start(now); osc.stop(now + 0.3);
  }

  playLand(intensity = 0.6) {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    g.gain.setValueAtTime(Math.min(0.38, 0.16 + intensity * 0.24), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g); g.connect(this.master);
    osc.start(now); osc.stop(now + 0.28);
  }

  playGearShift() {
    if (!this.initialized || this.muted || this.isEV) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 320;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + 0.1);
  }

  playCollision(strength = 0.5) {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 600 + strength * 500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.36, 0.12 + strength * 0.25), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + 0.24);
  }

  playSpeedTrap() {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1320, now + 0.09);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g); g.connect(this.master);
    osc.start(now); osc.stop(now + 0.32);
  }
}
