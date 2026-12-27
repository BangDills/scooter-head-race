import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';
import { OneEuroFilter, applyDeadzoneCurve } from './SignalFilter.js';

/**
 * Pengelola kamera depan HP dan deteksi pose kepala lokal menggunakan
 * MediaPipe FaceLandmarker. Seluruh proses berlangsung 100% di browser.
 */
export class HeadTracker {
  constructor() {
    this.faceLandmarker = null;
    this.videoEl = null;
    this.stream = null;
    this.lastVideoTime = -1;
    this.modelReady = false;
    this.cameraReady = false;
    this.delegateUsed = 'GPU';

    // Pengaturan kontrol
    this.mode = 'roll'; // 'roll' (miring kepala) | 'yaw' (noleh)
    this.sensitivity = 1.0; // 0.65 - 1.5
    this.mirror = true; // Tampilan cermin natural kamera selfie

    // Filter One-Euro untuk meredam getaran tangan saat memegang HP
    this.steerFilter = new OneEuroFilter({ minCutoff: 1.35, beta: 0.09, dCutoff: 1.0 });
    this.pitchFilter = new OneEuroFilter({ minCutoff: 1.1, beta: 0.06, dCutoff: 1.0 });

    // Sudut mentah & nilai netral kalibrasi
    this.rawRollDeg = 0;
    this.rawYawDeg = 0;
    this.rawPitchNorm = 0;
    this.neutralRoll = 0;
    this.neutralYaw = 0;
    this.neutralPitch = 0.25;
    this.calibrated = false;

    // Status kalibrasi 1.8 detik
    this.calibrating = false;
    this.calibStartMs = 0;
    this.calibDurationMs = 1800;
    this.calibSamples = [];
    this.calibProgress = 0;
    this.onCalibrationComplete = null;

    // Keluaran terkini untuk physics & HUD
    this.faceDetected = false;
    this.lastFaceSeenMs = 0;
    this.lastLandmarks = null;
    this.filteredSteerDeg = 0;
    this.filteredPitchDeg = 0;
    this.steer = 0; // [-1, 1] negatif = kiri, positif = kanan
    this.tucking = false;
    this.braking = false;
    this.trackingError = null;

    // Parameter deadzone & ambang batas
    this.steerDeadzone = 6.5;
    this.steerMaxRange = 22.0;
    this.tuckThresholdDeg = 5.5;
    this.brakeThresholdDeg = -6.0;

    // Adaptive throttling agar deteksi wajah ringan di HP menengah/bawah
    this.lastDetectMs = 0;
    this.detectIntervalMs = 60; // ~16.6 FPS saat balapan
    this.lowPowerMode = false;
    this.avgInferMs = 0;
  }

  async initModel() {
    if (this.modelReady && this.faceLandmarker) return;

    const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
    const baseOptions = {
      modelAssetPath: './mediapipe/face_landmarker.task'
    };

    try {
      this.faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: { ...baseOptions, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numFaces: 1,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45
      });
      this.delegateUsed = 'GPU';
    } catch (gpuErr) {
      console.warn('GPU delegate tidak tersedia, beralih ke CPU delegate:', gpuErr);
      this.faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: { ...baseOptions, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numFaces: 1,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45
      });
      this.delegateUsed = 'CPU';
    }

    this.modelReady = true;
  }

  async startCamera(videoEl) {
    this.videoEl = videoEl;
    this.trackingError = null;

    // Atribut wajib untuk Safari iOS agar video tidak fullscreen
    videoEl.playsInline = true;
    videoEl.setAttribute('playsinline', '');
    videoEl.setAttribute('webkit-playsinline', '');
    videoEl.muted = true;
    videoEl.autoplay = true;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const msg =
        'Kamera depan membutuhkan koneksi aman (HTTPS) atau browser yang mendukung sensor kamera. Gunakan Mode Sentuh untuk langsung bermain.';
      this.trackingError = msg;
      throw new Error(msg);
    }

    this.stopCameraOnly();

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 240, max: 320 },
          height: { ideal: 180, max: 240 },
          frameRate: { ideal: 20, max: 24 }
        },
        audio: false
      });
    } catch (err) {
      let msg = 'Tidak dapat membuka kamera depan. Beralih ke Mode Sentuh untuk bermain.';
      if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        msg =
          'Izin kamera ditolak. Aktifkan izin kamera di browser untuk kontrol kepala, atau pakai Mode Sentuh.';
      } else if (err && (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError')) {
        msg =
          'Kamera depan tidak ditemukan di perangkat ini. Kamu tetap bisa bermain dengan Mode Sentuh / Keyboard.';
      } else if (err && err.name === 'NotReadableError') {
        msg = 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut atau pakai Mode Sentuh.';
      } else if (err && err.name === 'SecurityError') {
        msg = 'Akses kamera diblokir (wajib HTTPS). Silakan pakai Mode Sentuh.';
      }
      this.trackingError = msg;
      throw new Error(msg);
    }

    this.stream = stream;
    videoEl.srcObject = stream;

    await new Promise((resolve, reject) => {
      const onLoaded = () => {
        videoEl.removeEventListener('loadedmetadata', onLoaded);
        videoEl.removeEventListener('error', onErr);
        resolve();
      };
      const onErr = () => {
        videoEl.removeEventListener('loadedmetadata', onLoaded);
        videoEl.removeEventListener('error', onErr);
        reject(new Error('Gagal memproses tampilan kamera depan.'));
      };
      if (videoEl.readyState >= 1) {
        resolve();
      } else {
        videoEl.addEventListener('loadedmetadata', onLoaded, { once: true });
        videoEl.addEventListener('error', onErr, { once: true });
      }
    });

    try {
      await videoEl.play();
    } catch (playErr) {
      console.warn('video.play() peringatan:', playErr);
    }

    this.cameraReady = true;
    this.lastVideoTime = -1;
  }

  async start(videoEl) {
    // Jalankan inisialisasi model dan kamera paralel supaya loading cepat di HP
    await Promise.all([this.initModel(), this.startCamera(videoEl)]);
  }

  startCalibration(durationMs = 1800, onComplete = null) {
    this.calibrating = true;
    this.calibStartMs = performance.now();
    this.calibDurationMs = durationMs;
    this.calibSamples = [];
    this.calibProgress = 0;
    this.onCalibrationComplete = onComplete;
    this.steerFilter.reset();
    this.pitchFilter.reset();
  }

  cancelCalibration() {
    this.calibrating = false;
    this.calibSamples = [];
    this.calibProgress = 0;
    this.onCalibrationComplete = null;
  }

  recenterNow() {
    if (!this.faceDetected) return false;
    this.neutralRoll = this.rawRollDeg;
    this.neutralYaw = this.rawYawDeg;
    this.neutralPitch = this.rawPitchNorm;
    this.calibrated = true;
    this.steerFilter.reset();
    this.pitchFilter.reset();
    this.filteredSteerDeg = 0;
    this.filteredPitchDeg = 0;
    this.steer = 0;
    this.tucking = false;
    this.braking = false;
    return true;
  }

  setMode(mode) {
    this.mode = mode === 'yaw' ? 'yaw' : 'roll';
    this.steerFilter.reset();
  }

  setSensitivity(value) {
    this.sensitivity = Math.max(0.6, Math.min(1.6, Number(value) || 1.0));
  }

  setMirror(mirror) {
    this.mirror = Boolean(mirror);
  }

  setLowPower(enabled) {
    this.lowPowerMode = Boolean(enabled);
  }

  /**
   * Dipanggil setiap frame render; deteksi MediaPipe dibatasi adaptif (~11-17 FPS saat balapan)
   * supaya tidak berebut GPU/CPU dengan render Three.js di HP.
   */
  update(nowMs) {
    if (!this.modelReady || !this.cameraReady || !this.videoEl || !this.faceLandmarker) {
      this._decayOutput();
      return;
    }

    const video = this.videoEl;
    const minInterval = this.calibrating ? 45 : this.lowPowerMode ? 85 : this.detectIntervalMs;
    if (
      video.readyState >= 2 &&
      video.currentTime !== this.lastVideoTime &&
      nowMs - this.lastDetectMs >= minInterval
    ) {
      this.lastVideoTime = video.currentTime;
      this.lastDetectMs = nowMs;
      try {
        const t0 = performance.now();
        const result = this.faceLandmarker.detectForVideo(video, nowMs);
        const inferMs = performance.now() - t0;
        this.avgInferMs = this.avgInferMs === 0 ? inferMs : this.avgInferMs * 0.8 + inferMs * 0.2;

        if (this.avgInferMs > 28) {
          this.detectIntervalMs = Math.min(95, this.detectIntervalMs + 6);
        } else if (this.avgInferMs < 18 && this.detectIntervalMs > 58) {
          this.detectIntervalMs = Math.max(58, this.detectIntervalMs - 2);
        }

        if (result && result.faceLandmarks && result.faceLandmarks.length > 0) {
          const lm = result.faceLandmarks[0];
          this.lastLandmarks = lm;
          this.faceDetected = true;
          this.lastFaceSeenMs = nowMs;
          this._extractPose(lm, video.videoWidth || 240, video.videoHeight || 180);

          if (this.calibrating) {
            this.calibSamples.push({
              roll: this.rawRollDeg,
              yaw: this.rawYawDeg,
              pitch: this.rawPitchNorm
            });
          } else {
            this._computeControls(nowMs / 1000);
          }
        }
      } catch (err) {
        console.warn('Deteksi frame wajah gagal:', err);
      }
    }

    // Pengaman: wajah hilang dari frame kamera > 650ms (toleransi throttling 12-16 FPS)
    if (nowMs - this.lastFaceSeenMs > 650) {
      this.faceDetected = false;
      this.lastLandmarks = null;
      this._decayOutput();
    }

    // Update progres kalibrasi berbasis sampel wajah yang terkumpul
    if (this.calibrating) {
      const elapsed = nowMs - this.calibStartMs;
      const timeFrac = Math.min(1, elapsed / this.calibDurationMs);
      const sampleBonus = Math.min(1, this.calibSamples.length / 10);
      this.calibProgress = this.calibSamples.length > 0 ? Math.min(1, timeFrac * 0.75 + sampleBonus * 0.25) : 0;

      if (elapsed >= this.calibDurationMs && this.calibSamples.length >= 6) {
        const count = this.calibSamples.length;
        let sumR = 0;
        let sumY = 0;
        let sumP = 0;
        for (let i = 0; i < count; i++) {
          sumR += this.calibSamples[i].roll;
          sumY += this.calibSamples[i].yaw;
          sumP += this.calibSamples[i].pitch;
        }
        this.neutralRoll = sumR / count;
        this.neutralYaw = sumY / count;
        this.neutralPitch = sumP / count;
        this.calibrated = true;
        this.calibrating = false;
        this.calibProgress = 1;
        this.steerFilter.reset();
        this.pitchFilter.reset();
        const cb = this.onCalibrationComplete;
        this.onCalibrationComplete = null;
        if (cb) cb();
      }
    }
  }

  _extractPose(lm, vw, vh) {
    const aspect = vh > 0 ? vw / vh : 4 / 3;
    const pRightEye = lm[33]; // Sisi kanan kamera (mata kanan subjek pada gambar non-mirror)
    const pLeftEye = lm[263];
    const pNose = lm[1];
    const pRightCheek = lm[234];
    const pLeftCheek = lm[454];
    const pForehead = lm[10];
    const pChin = lm[152];

    // Roll (miring kepala): dikoreksi aspect ratio video agar sudut akurat di portrait/landscape
    const dxEye = (pLeftEye.x - pRightEye.x) * aspect;
    const dyEye = pLeftEye.y - pRightEye.y;
    this.rawRollDeg = -Math.atan2(dyEye, dxEye) * (180 / Math.PI);

    // Yaw (noleh kiri/kanan): rasio jarak hidung ke pipi kiri vs pipi kanan
    const dLeft = Math.hypot((pNose.x - pRightCheek.x) * aspect, pNose.y - pRightCheek.y);
    const dRight = Math.hypot((pLeftCheek.x - pNose.x) * aspect, pLeftCheek.y - pNose.y);
    this.rawYawDeg = -((dLeft - dRight) / (dLeft + dRight + 1e-5)) * 90;

    // Pitch (nunduk/dongak): proyeksi vektor (hidung - tengah mata) ke sumbu vertikal wajah
    // sehingga tetap akurat walau kepala sedang miring.
    const eyeMidX = ((pRightEye.x + pLeftEye.x) * 0.5) * aspect;
    const eyeMidY = (pRightEye.y + pLeftEye.y) * 0.5;
    const vX = (pChin.x - pForehead.x) * aspect;
    const vY = pChin.y - pForehead.y;
    const faceH = Math.hypot(vX, vY) + 1e-5;
    const uX = vX / faceH;
    const uY = vY / faceH;
    const nX = pNose.x * aspect - eyeMidX;
    const nY = pNose.y - eyeMidY;
    this.rawPitchNorm = (nX * uX + nY * uY) / faceH;
  }

  _computeControls(timestampSec) {
    const mirrorSign = this.mirror ? 1 : -1;
    const rawSteerDelta =
      (this.mode === 'yaw' ? this.rawYawDeg - this.neutralYaw : this.rawRollDeg - this.neutralRoll) *
      mirrorSign *
      this.sensitivity;

    this.filteredSteerDeg = this.steerFilter.filter(rawSteerDelta, timestampSec);
    this.steer = applyDeadzoneCurve(this.filteredSteerDeg, this.steerDeadzone, this.steerMaxRange, 1.15);

    const rawPitchDelta = (this.rawPitchNorm - this.neutralPitch) * 220 * this.sensitivity;
    this.filteredPitchDeg = this.pitchFilter.filter(rawPitchDelta, timestampSec);
    this.tucking = this.filteredPitchDeg > this.tuckThresholdDeg;
    this.braking = this.filteredPitchDeg < this.brakeThresholdDeg;
  }

  _decayOutput() {
    this.steer *= 0.86;
    if (Math.abs(this.steer) < 0.01) this.steer = 0;
    this.filteredSteerDeg *= 0.86;
    this.filteredPitchDeg *= 0.86;
    this.tucking = false;
    this.braking = false;
  }

  /**
   * Menggambar indikator overlay ringan di atas preview kamera (PiP / kalibrasi).
   */
  drawOverlay(canvasEl) {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;

    const w = canvasEl.width;
    const h = canvasEl.height;
    ctx.clearRect(0, 0, w, h);

    // Garis horizon netral halus
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(w * 0.14, h * 0.5);
    ctx.lineTo(w * 0.86, h * 0.5);
    ctx.stroke();
    ctx.restore();

    // Braket status deteksi wajah
    const color = this.faceDetected
      ? this.calibrating
        ? '#f4b942'
        : '#34d399'
      : '#fb7185';

    const m = Math.round(Math.min(w, h) * 0.09);
    const len = Math.round(Math.min(w, h) * 0.18);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, w * 0.018);
    ctx.lineCap = 'round';
    ctx.beginPath();
    // kiri atas
    ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m);
    // kanan atas
    ctx.moveTo(w - m - len, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + len);
    // kiri bawah
    ctx.moveTo(m, h - m - len); ctx.lineTo(m, h - m); ctx.lineTo(m + len, h - m);
    // kanan bawah
    ctx.moveTo(w - m - len, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - len);
    ctx.stroke();

    if (!this.faceDetected || !this.lastLandmarks) return;

    const lm = this.lastLandmarks;
    const mapX = (x) => (this.mirror ? (1 - x) * w : x * w);
    const mapY = (y) => y * h;

    const rEye = lm[33];
    const lEye = lm[263];
    const nose = lm[1];

    // Garis kemiringan mata
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, w * 0.016);
    ctx.beginPath();
    ctx.moveTo(mapX(rEye.x), mapY(rEye.y));
    ctx.lineTo(mapX(lEye.x), mapY(lEye.y));
    ctx.stroke();

    // Titik mata & hidung
    const dotR = Math.max(2.2, w * 0.02);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mapX(rEye.x), mapY(rEye.y), dotR, 0, Math.PI * 2);
    ctx.arc(mapX(lEye.x), mapY(lEye.y), dotR, 0, Math.PI * 2);
    ctx.fill();

    // Titik hidung berubah warna saat tuck-in / rem
    ctx.fillStyle = this.tucking ? '#ff7e47' : this.braking ? '#fb7185' : '#34d399';
    ctx.beginPath();
    ctx.arc(mapX(nose.x), mapY(nose.y), dotR * 1.25, 0, Math.PI * 2);
    ctx.fill();
  }

  stopCameraOnly() {
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    this.cameraReady = false;
    this.faceDetected = false;
    this.lastLandmarks = null;
  }

  stop() {
    this.cancelCalibration();
    this.stopCameraOnly();
  }
}
