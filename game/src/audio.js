// Harbor Cup — sound: every effect is synthesised with WebAudio, no files.
// One clear job: whistle, kick thump, crowd cheer and UI clicks.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._cheerNodes = null;
  }

  // Browsers only allow audio after a user gesture; call from one.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.ctx = new AudioContext();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this._stopCheer();
    return this.muted;
  }

  _noiseBuffer(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // Short low thump when a foot meets the ball.
  kick(power = 0.6) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 + 60 * power, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    gain.gain.setValueAtTime(0.5 * (0.4 + power), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  // Two-tone pea whistle: one blast for kick-off, three for full time.
  whistle(blasts = 1) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    for (let b = 0; b < blasts; b++) {
      const t = t0 + b * 0.35;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      lfo.type = 'sine';
      lfo.frequency.value = 28;
      lfoGain.gain.value = 120;
      lfo.connect(lfoGain).connect(osc.frequency);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      gain.gain.setValueAtTime(0.12, t + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t); osc.stop(t + 0.32);
      lfo.start(t); lfo.stop(t + 0.32);
    }
  }

  // Crowd swell: filtered noise that rises, holds, then fades.
  cheer(intensity = 1) {
    if (!this.ctx || this.muted) return;
    this._stopCheer();
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(3);
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22 * intensity, t + 0.25);
    gain.gain.setValueAtTime(0.22 * intensity, t + 1.4);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 2.8);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(t);
    src.stop(t + 3);
    this._cheerNodes = { src, gain };
  }

  _stopCheer() {
    if (this._cheerNodes) {
      try { this._cheerNodes.src.stop(); } catch { /* already stopped */ }
      this._cheerNodes = null;
    }
  }

  // Small UI tick for the title screen and buttons.
  click() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.09);
  }
}
