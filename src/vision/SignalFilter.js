/**
 * Filter sinyal ringan untuk mengurangi jitter kamera depan HP
 * sambil menjaga responsivitas saat pengguna memiringkan kepala cepat.
 */

class LowPassFilter {
  constructor() {
    this.initialized = false;
    this.y = 0;
    this.s = 0;
  }

  filter(value, alpha) {
    if (!this.initialized) {
      this.s = value;
      this.y = value;
      this.initialized = true;
      return value;
    }
    this.y = value;
    this.s = alpha * value + (1 - alpha) * this.s;
    return this.s;
  }

  lastRaw() {
    return this.y;
  }

  hasValue() {
    return this.initialized;
  }

  reset() {
    this.initialized = false;
    this.y = 0;
    this.s = 0;
  }
}

function smoothingFactor(te, cutoff) {
  const r = 2 * Math.PI * cutoff * te;
  return r / (r + 1);
}

export class OneEuroFilter {
  /**
   * @param {Object} opts
   * @param {number} [opts.minCutoff=1.2] Frekuensi potong minimum (lebih kecil = lebih halus saat diam)
   * @param {number} [opts.beta=0.08] Respons kecepatan (lebih besar = lebih sigap saat gerak cepat)
   * @param {number} [opts.dCutoff=1.0] Frekuensi potong turunan
   */
  constructor({ minCutoff = 1.2, beta = 0.08, dCutoff = 1.0 } = {}) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xFilter = new LowPassFilter();
    this.dxFilter = new LowPassFilter();
    this.lastTimestamp = null;
  }

  filter(value, timestampSec) {
    if (this.lastTimestamp === null) {
      this.lastTimestamp = timestampSec;
      this.dxFilter.filter(0, 1);
      return this.xFilter.filter(value, 1);
    }

    const te = Math.max(1 / 240, Math.min(0.2, timestampSec - this.lastTimestamp));
    this.lastTimestamp = timestampSec;

    const prevX = this.xFilter.hasValue() ? this.xFilter.lastRaw() : value;
    const dx = (value - prevX) / te;
    const edx = this.dxFilter.filter(dx, smoothingFactor(te, this.dCutoff));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xFilter.filter(value, smoothingFactor(te, cutoff));
  }

  reset() {
    this.xFilter.reset();
    this.dxFilter.reset();
    this.lastTimestamp = null;
  }
}

/**
 * Menerapkan deadzone di tengah serta kurva respons halus ke rentang [-1, 1].
 * @param {number} value Sudut/nilai relatif dari posisi netral
 * @param {number} deadzone Batas bawah agar goyangan kecil tidak memicu belok
 * @param {number} maxRange Sudut maksimum untuk mencapai belok penuh (±1)
 * @param {number} [exponent=1.15] Kurva non-linear lembut agar presisi di dekat tengah
 */
export function applyDeadzoneCurve(value, deadzone, maxRange, exponent = 1.15) {
  const abs = Math.abs(value);
  if (abs <= deadzone) return 0;
  const span = Math.max(1e-4, maxRange - deadzone);
  const norm = Math.min(1, (abs - deadzone) / span);
  return Math.sign(value) * Math.pow(norm, exponent);
}
