import { SceneManager } from './game/SceneManager.js';
import { SCOOTER_PALETTES, createScooterRig } from './game/ScooterMesh.js';
import { TrackBuilder } from './game/TrackBuilder.js';
import { RacerAI } from './game/RacerAI.js';
import { PhysicsController } from './game/PhysicsController.js';
import { ParticleSystem } from './game/ParticleSystem.js';
import { AudioEngine } from './game/AudioEngine.js';
import { HeadTracker } from './vision/HeadTracker.js';
import { HudController } from './ui/HudController.js';

class SkuterGPApp {
  constructor() {
    this.state = 'menu'; // menu | calibrating | countdown | racing | paused | finished
    this.controlMode = 'camera'; // 'camera' | 'touch'
    this.raceTimeSec = 0;
    this.countdownTimer = 0;
    this.lastCountdownStep = null;
    this.wakeLock = null;
    this.manualSteerSmooth = 0;
    this.lastFrameMs = performance.now();

    // Inisialisasi subsistem inti
    const canvas = document.getElementById('game-canvas');
    this.sceneMgr = new SceneManager(canvas);
    this.track = new TrackBuilder(this.sceneMgr.scene);
    this.playerPalette = SCOOTER_PALETTES[0];
    this.playerRig = createScooterRig(
      this.playerPalette.body,
      this.playerPalette.accent,
      this.playerPalette.helmet
    );
    this.sceneMgr.scene.add(this.playerRig.group);

    this.racerAI = new RacerAI(this.sceneMgr.scene);
    this.physics = new PhysicsController();
    this.particles = new ParticleSystem(this.sceneMgr.scene);
    this.audio = new AudioEngine();
    this.tracker = new HeadTracker();

    this.hud = new HudController({
      onSelectPalette: (palette) => {
        this.playerPalette = palette;
        this.playerRig.setColor(palette.body, palette.accent, palette.helmet);
      },
      onSelectControlMode: (mode) => this.selectControlMode(mode),
      onHeadModeChange: (headMode) => this.tracker.setMode(headMode),
      onSensitivityChange: (val) => this.tracker.setSensitivity(val),
      onMirrorChange: (mirror) => {
        this.tracker.setMirror(mirror);
        this.hud.setMirrorUI(mirror);
      },
      onStartClicked: () => this.handleStartClicked(),
      onSkipCalibration: () => this.finishCalibrationAndStart(),
      onSwitchToTouchMidway: () => this.switchToTouchAndStart(),
      onToggleMute: () => {
        this.audio.unlock();
        this.audio.setMuted(!this.audio.muted);
        this.hud.setMuteUI(this.audio.muted);
      },
      onTogglePause: () => this.togglePause(),
      onResume: () => this.resumeRace(),
      onRecenter: () => this.handleRecenter(),
      onRecalibrateFromPause: () => this.recalibrateFromPause(),
      onToggleRaceControlMode: () => this.toggleControlModeDuringRace(),
      onReplay: () => this.startRaceCountdown(),
      onReturnMenu: () => this.returnToMenu()
    });

    this.hud.initRivalMarkers(this.racerAI.rivals);
    this.hud.setMirrorUI(this.tracker.mirror);
    this.hud.showScreen('menu', this.controlMode);

    this._resetWorldState();

    window.addEventListener('resize', () => this.sceneMgr.resize());
    window.addEventListener('beforeunload', () => {
      this.releaseWakeLock();
      this.tracker.stop();
    });

    requestAnimationFrame((now) => this.loop(now));
  }

  _resetWorldState() {
    this.raceTimeSec = 0;
    this.manualSteerSmooth = 0;
    this.physics.reset();
    this.track.resetPickups();
    this.racerAI.reset();
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(0, 0, this.physics.z);
    this.playerRig.group.rotation.set(0, 0, 0);
    this.track.update(this.physics.z, 0);
  }

  selectControlMode(mode) {
    this.controlMode = mode === 'touch' ? 'touch' : 'camera';
    this.hud.hideCameraError();
    this.hud.setControlModeUI(this.controlMode);
  }

  async handleStartClicked() {
    this.audio.unlock();
    this.hud.hideCameraError();

    if (this.controlMode === 'touch') {
      this.startRaceCountdown();
      return;
    }

    // Mode Kamera Kepala: aktifkan model MediaPipe & kamera depan HP
    this.hud.setStartLoading(true);
    try {
      await this.tracker.start(this.hud.el.camVideo);
      this.hud.setStartLoading(false);
      this.state = 'calibrating';
      this.hud.showScreen('calibrating', this.controlMode);
      this.tracker.startCalibration(1800, () => {
        if (this.state === 'calibrating') {
          this.finishCalibrationAndStart();
        }
      });
    } catch (err) {
      this.hud.setStartLoading(false);
      this.hud.showCameraError(
        err?.message || 'Kamera tidak tersedia di perangkat ini. Beralih ke Mode Sentuh untuk bermain.'
      );
    }
  }

  finishCalibrationAndStart() {
    this.tracker.cancelCalibration();
    if (!this.tracker.calibrated && this.tracker.faceDetected) {
      this.tracker.recenterNow();
    }
    this.startRaceCountdown();
  }

  switchToTouchAndStart() {
    this.tracker.cancelCalibration();
    this.tracker.stopCameraOnly();
    this.controlMode = 'touch';
    this.startRaceCountdown();
  }

  async toggleControlModeDuringRace() {
    this.audio.unlock();
    if (this.controlMode === 'camera') {
      this.tracker.stopCameraOnly();
      this.controlMode = 'touch';
      this.hud.showScreen(this.state, this.controlMode);
      this.hud.showToast('MODE SENTUH AKTIF');
    } else {
      try {
        await this.tracker.start(this.hud.el.camVideo);
        this.controlMode = 'camera';
        this.hud.showScreen(this.state, this.controlMode);
        this.hud.showToast('KAMERA AKTIF — TEKAN RECENTER', 1500);
      } catch (err) {
        this.hud.showToast('KAMERA GAGAL — TETAP SENTUH', 1500);
      }
    }
  }

  handleRecenter() {
    if (this.controlMode !== 'camera') return;
    const ok = this.tracker.recenterNow();
    this.hud.showToast(ok ? 'POSISI NETRAL DIPERBARUI' : 'WAJAH BELUM TERLIHAT', 1000);
  }

  startRaceCountdown() {
    this._resetWorldState();
    this.hud.clearManualInput();
    this.state = 'countdown';
    this.countdownTimer = 2.85;
    this.lastCountdownStep = null;
    this.hud.showScreen('countdown', this.controlMode);
    this.requestWakeLock();
  }

  togglePause() {
    if (this.state === 'racing') {
      this.state = 'paused';
      this.hud.clearManualInput();
      this.hud.showScreen('paused', this.controlMode);
      this.audio.updateEngine(0, false, false);
      this.releaseWakeLock();
    } else if (this.state === 'paused') {
      this.resumeRace();
    }
  }

  resumeRace() {
    if (this.state !== 'paused') return;
    this.state = 'racing';
    this.hud.showScreen('racing', this.controlMode);
    this.requestWakeLock();
  }

  recalibrateFromPause() {
    if (this.controlMode !== 'camera') return;
    this.state = 'calibrating';
    this.hud.showScreen('calibrating', this.controlMode);
    this.tracker.startCalibration(1600, () => {
      if (this.state === 'calibrating') {
        this.state = 'racing';
        this.hud.showScreen('racing', this.controlMode);
        this.requestWakeLock();
      }
    });
  }

  returnToMenu() {
    this.releaseWakeLock();
    this.hud.clearManualInput();
    this.tracker.cancelCalibration();
    this.audio.updateEngine(0, false, false);
    this.state = 'menu';
    this._resetWorldState();
    this.hud.showScreen('menu', this.controlMode);
  }

  async requestWakeLock() {
    try {
      if ('wakeLock' in navigator && !this.wakeLock) {
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null;
        });
      }
    } catch {
      // Abaikan jika browser tidak mendukung Wake Lock
    }
  }

  releaseWakeLock() {
    if (this.wakeLock) {
      this.wakeLock.release().catch(() => {});
      this.wakeLock = null;
    }
  }

  _readInputs(dt) {
    const manual = this.hud.manualInput;
    const rawManualSteer = (manual.right ? 1 : 0) - (manual.left ? 1 : 0);
    this.manualSteerSmooth += (rawManualSteer - this.manualSteerSmooth) * (1 - Math.exp(-12 * dt));

    if (this.controlMode === 'camera') {
      // Izinkan koreksi cepat keyboard bila sedang tes di laptop
      const hasManual = rawManualSteer !== 0 || manual.turbo || manual.brake;
      return {
        steer: hasManual && rawManualSteer !== 0 ? this.manualSteerSmooth : this.tracker.steer,
        tuck: manual.turbo || this.tracker.tucking,
        brake: manual.brake || this.tracker.braking,
        faceLostSlowdown: !this.tracker.faceDetected && !hasManual
      };
    }

    return {
      steer: this.manualSteerSmooth,
      tuck: manual.turbo,
      brake: manual.brake,
      faceLostSlowdown: false
    };
  }

  loop(nowMs) {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    const timeSec = nowMs / 1000;

    // Update sensor kamera di semua state yang menggunakan kamera
    if (this.controlMode === 'camera' && this.tracker.cameraReady && this.state !== 'menu') {
      this.tracker.update(nowMs);
      this.tracker.drawOverlay(this.hud.el.camOverlay);
    }

    if (this.state === 'menu' || this.state === 'calibrating') {
      this.physics.worldPos.x = 0;
      this.physics.worldPos.y = 0;
      this.physics.worldPos.z = this.physics.z;
      this.playerRig.group.position.set(0, 0, this.physics.z);
      this.playerRig.group.rotation.set(0, 0, 0);
      this.playerRig.updateVisuals({
        speed: 0,
        steer: this.state === 'calibrating' ? this.tracker.steer : Math.sin(timeSec * 0.9) * 0.15,
        lean: this.state === 'calibrating' ? this.tracker.steer * 0.25 : 0,
        tuck: false,
        braking: false,
        nitroActive: false,
        dt
      });
      this.racerAI.updateIdle();
      this.sceneMgr.updateMenuCamera(this.playerRig.group.position, dt);

      if (this.state === 'calibrating') {
        this.hud.updateCalibrationUI({
          faceDetected: this.tracker.faceDetected,
          progress: this.tracker.calibProgress,
          steer: this.tracker.steer
        });
      }

      this.sceneMgr.render();
      return;
    }

    if (this.state === 'countdown') {
      this.countdownTimer -= dt;
      let label = 'GAS!';
      if (this.countdownTimer > 2.0) label = '3';
      else if (this.countdownTimer > 1.15) label = '2';
      else if (this.countdownTimer > 0.3) label = '1';

      if (label !== this.lastCountdownStep) {
        this.lastCountdownStep = label;
        this.hud.showCountdown(label);
        this.audio.countdownBeep(label === 'GAS!');
      }

      const input = this._readInputs(dt);
      this.playerRig.updateVisuals({
        speed: 0,
        steer: input.steer,
        lean: input.steer * 0.18,
        tuck: input.tuck,
        braking: input.brake,
        nitroActive: false,
        dt
      });
      this.racerAI.update(dt, this.physics.z, 0, false);
      this.sceneMgr.updateChaseCamera({
        playerWorldPos: this.physics.worldPos,
        playerSteer: 0,
        speedRatio: 0,
        nitroActive: false,
        dt
      });
      this.hud.updateHud({
        physics: this.physics,
        rank: this.racerAI.getRank(this.physics.z),
        rivals: this.racerAI.rivals,
        raceTimeSec: 0,
        steer: input.steer,
        faceDetected: this.tracker.faceDetected,
        isCameraMode: this.controlMode === 'camera'
      });

      if (this.countdownTimer <= 0) {
        this.hud.showCountdown('');
        this.state = 'racing';
      }
      this.sceneMgr.render();
      return;
    }

    if (this.state === 'paused') {
      this.sceneMgr.render();
      return;
    }

    // State: racing / finished
    const isRacing = this.state === 'racing';
    if (isRacing) {
      this.raceTimeSec += dt;
    }

    const input = isRacing
      ? this._readInputs(dt)
      : { steer: 0, tuck: false, brake: false, faceLostSlowdown: false };

    this.physics.update({
      dt,
      raceTimeSec: this.raceTimeSec,
      steer: input.steer,
      tuck: input.tuck,
      brake: input.brake,
      faceLostSlowdown: input.faceLostSlowdown,
      trackBuilder: this.track,
      racerAI: this.racerAI,
      events: {
        onCoin: () => {
          this.audio.coin();
        },
        onNearMiss: () => {
          this.audio.nearMiss();
          this.hud.showToast('NEAR MISS! +NITRO', 950);
        },
        onNitroPad: (pos) => {
          this.audio.nitroPad();
          this.particles.burstNitroPad(pos);
          this.hud.showToast('NITRO PAD!', 850);
        },
        onCrash: (pos) => {
          this.audio.crash();
          this.particles.burstCrash(pos);
          this.sceneMgr.addShake(0.46);
          this.hud.flashCrash();
          this.hud.showToast('TABRAKAN!', 850);
        },
        onFinish: () => {
          this.audio.finishFanfare();
          this.audio.updateEngine(0, false, false);
          this.releaseWakeLock();
          const finalRank = this.racerAI.getRank(this.physics.z);
          this.state = 'finished';
          this.hud.showFinishResults({
            rank: finalRank,
            finishTime: this.physics.finishTime,
            topSpeedKmh: this.physics.topSpeedKmh,
            nearMissCount: this.physics.nearMissCount,
            coins: this.physics.coins
          });
          this.hud.showScreen('finished', this.controlMode);
        }
      }
    });

    // Update skuter pemain + efek berkedip singkat saat kebal setelah tabrakan
    this.playerRig.group.position.set(
      this.physics.worldPos.x,
      this.physics.worldPos.y,
      this.physics.worldPos.z
    );
    this.playerRig.group.rotation.y = this.physics.worldPos.yaw;
    this.playerRig.group.rotation.x = this.physics.worldPos.pitch;
    this.playerRig.group.visible =
      this.physics.invulnTimer <= 0 || Math.floor(this.physics.invulnTimer * 14) % 2 === 0;
    this.playerRig.updateVisuals({
      speed: this.physics.speed,
      steer: this.physics.steerInput,
      lean: this.physics.lean,
      tuck: this.physics.tucking,
      braking: this.physics.braking,
      nitroActive: this.physics.nitroActive,
      dt
    });

    this.track.update(this.physics.z, timeSec);
    this.racerAI.update(dt, this.physics.z, this.raceTimeSec, isRacing);
    this.particles.emitExhaust(this.physics.worldPos, this.physics.speed, this.physics.nitroActive, dt);
    this.particles.update(dt);

    this.sceneMgr.updateChaseCamera({
      playerWorldPos: this.physics.worldPos,
      playerSteer: this.physics.steerInput,
      speedRatio: this.physics.speedRatio,
      nitroActive: this.physics.nitroActive,
      dt
    });

    this.audio.updateEngine(this.physics.speedRatio, this.physics.nitroActive, isRacing);

    if (isRacing) {
      this.hud.updateHud({
        physics: this.physics,
        rank: this.racerAI.getRank(this.physics.z),
        rivals: this.racerAI.rivals,
        raceTimeSec: this.raceTimeSec,
        steer: input.steer,
        faceDetected: this.tracker.faceDetected,
        isCameraMode: this.controlMode === 'camera'
      });
    }

    this.sceneMgr.render();
  }
}

new SkuterGPApp();
