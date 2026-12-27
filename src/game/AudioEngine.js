/**
 * Synthesizer Web Audio API prosedural untuk suara mesin skuter & efek balapan.
 * Otomatis dibuka saat interaksi pertama pengguna (syarat Chrome Android & Safari iOS).
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.engineGain = null;
    this.osc1 = null;
    this.osc2 = null;
    this.filter = null;
    this.muted = false;
    this.initialized = false;

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      } else if (!document.hidden && this.ctx.state === 'suspended' && !this.muted) {
        this.ctx.resume().catch(() => {});
      }
    });
  }

  unlock() {
    try {
      if (!this.initialized) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.42;
        this.masterGain.connect(this.ctx.destination);

        // Mesin skuter: kombinasi sawtooth + triangle melalui lowpass filter
        this.filter = this.ctx.createBiquadFilter();
        this.filter.type = 'lowpass';
        this.filter.frequency.value = 260;

        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0.0;

        this.osc1 = this.ctx.createOscillator();
        this.osc1.type = 'sawtooth';
        this.osc1.frequency.value = 68;

        this.osc2 = this.ctx.createOscillator();
        this.osc2.type = 'triangle';
        this.osc2.frequency.value = 136;

        this.osc1.connect(this.filter);
        this.osc2.connect(this.filter);
        this.filter.connect(this.engineGain);
        this.engineGain.connect(this.masterGain);

        this.osc1.start();
        this.osc2.start();
        this.initialized = true;
      }

      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch (err) {
      console.warn('Web Audio init gagal:', err);
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  updateEngine(speedRatio, nitroActive, active) {
    if (!this.initialized || !this.ctx || !this.osc1) return;
    const now = this.ctx.currentTime;
    const targetGain = active ? 0.14 + speedRatio * 0.08 + (nitroActive ? 0.06 : 0) : 0.0;
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.08);

    const baseFreq = 62 + speedRatio * 145 + (nitroActive ? 42 : 0);
    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.06);
    this.filter.frequency.setTargetAtTime(260 + speedRatio * 680 + (nitroActive ? 520 : 0), now, 0.06);
  }

  _beep(freq, duration, type = 'sine', vol = 0.25, slideTo = null) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  countdownBeep(isGo = false) {
    if (isGo) {
      this._beep(880, 0.36, 'triangle', 0.32, 1175);
    } else {
      this._beep(440, 0.18, 'triangle', 0.24);
    }
  }

  coin() {
    this._beep(988, 0.08, 'sine', 0.18);
    setTimeout(() => this._beep(1319, 0.12, 'sine', 0.18), 55);
  }

  nearMiss() {
    this._beep(520, 0.16, 'triangle', 0.22, 920);
  }

  nitroPad() {
    this._beep(320, 0.28, 'sawtooth', 0.16, 1080);
  }

  crash() {
    this._beep(160, 0.26, 'sawtooth', 0.34, 48);
    this._beep(90, 0.3, 'square', 0.2, 34);
  }

  finishFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      setTimeout(() => this._beep(n, 0.24, 'triangle', 0.22), i * 110);
    });
  }
}
