import { SCOOTER_PALETTES } from '../game/ScooterMesh.js';
import { RACE_LENGTH } from '../game/TrackBuilder.js';

function formatTime(sec) {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  const mm = String(mins).padStart(2, '0');
  const ss = rem < 10 ? `0${rem.toFixed(1)}` : rem.toFixed(1);
  return `${mm}:${ss}`;
}

/**
 * Pengelola seluruh UI DOM, input Sentuh/Keyboard, serta update HUD hemat DOM-thrash.
 */
export class HudController {
  constructor(callbacks) {
    this.cb = callbacks;

    this.el = {
      speedLines: document.getElementById('speed-lines'),
      crashFlash: document.getElementById('crash-flash'),
      camShell: document.getElementById('cam-shell'),
      camVideo: document.getElementById('camera-video'),
      camOverlay: document.getElementById('camera-overlay'),
      camDot: document.getElementById('cam-status-dot'),

      menuScreen: document.getElementById('menu-screen'),
      swatches: document.getElementById('color-swatches'),
      modeCameraBtn: document.getElementById('mode-camera-btn'),
      modeTouchBtn: document.getElementById('mode-touch-btn'),
      camErrorBox: document.getElementById('camera-error-box'),
      camErrorText: document.getElementById('camera-error-text'),
      errorSwitchTouch: document.getElementById('error-switch-touch'),
      startBtn: document.getElementById('start-btn'),
      toggleSettingsBtn: document.getElementById('toggle-settings-btn'),
      settingsDrawer: document.getElementById('settings-drawer'),
      steerRollBtn: document.getElementById('steer-roll-btn'),
      steerYawBtn: document.getElementById('steer-yaw-btn'),
      sensitivityRange: document.getElementById('sensitivity-range'),
      sensitivityValue: document.getElementById('sensitivity-value'),
      mirrorToggleBtn: document.getElementById('mirror-toggle-btn'),

      calibScreen: document.getElementById('calibrate-screen'),
      calibBadge: document.getElementById('calib-badge'),
      calibProgressFill: document.getElementById('calib-progress-fill'),
      calibProgressLabel: document.getElementById('calib-progress-label'),
      calibSteerDot: document.getElementById('calib-steer-dot'),
      calibSkipBtn: document.getElementById('calib-skip-btn'),
      calibTouchBtn: document.getElementById('calib-touch-btn'),

      hudScreen: document.getElementById('hud-screen'),
      hudRank: document.getElementById('hud-rank'),
      pipSpacer: document.getElementById('pip-spacer'),
      hudTimer: document.getElementById('hud-timer'),
      muteBtn: document.getElementById('mute-btn'),
      pauseBtn: document.getElementById('pause-btn'),
      progressFill: document.getElementById('progress-fill'),
      rivalMarkers: document.getElementById('rival-markers'),
      playerMarker: document.getElementById('player-marker'),
      distanceLeft: document.getElementById('distance-left'),
      countdownText: document.getElementById('countdown-text'),
      eventToast: document.getElementById('event-toast'),
      faceLostBanner: document.getElementById('face-lost-banner'),
      hudSpeed: document.getElementById('hud-speed'),
      hudCoins: document.getElementById('hud-coins'),
      hudNitroFill: document.getElementById('hud-nitro-fill'),
      hudSteerDot: document.getElementById('hud-steer-dot'),
      recenterBtn: document.getElementById('recenter-btn'),
      switchModeBtn: document.getElementById('switch-mode-btn'),
      touchControls: document.getElementById('touch-controls'),
      touchLeftBtn: document.getElementById('touch-left-btn'),
      touchRightBtn: document.getElementById('touch-right-btn'),
      touchBrakeBtn: document.getElementById('touch-brake-btn'),
      touchTurboBtn: document.getElementById('touch-turbo-btn'),

      pauseScreen: document.getElementById('pause-screen'),
      resumeBtn: document.getElementById('resume-btn'),
      pauseRecenterBtn: document.getElementById('pause-recenter-btn'),
      pauseMenuBtn: document.getElementById('pause-menu-btn'),

      finishScreen: document.getElementById('finish-screen'),
      finishRankDisplay: document.getElementById('finish-rank-display'),
      resTime: document.getElementById('res-time'),
      resSpeed: document.getElementById('res-speed'),
      resNearMiss: document.getElementById('res-nearmiss'),
      resCoins: document.getElementById('res-coins'),
      replayBtn: document.getElementById('replay-btn'),
      finishMenuBtn: document.getElementById('finish-menu-btn')
    };

    // State input manual (Sentuh + Keyboard)
    this.manualInput = {
      left: false,
      right: false,
      turbo: false,
      brake: false
    };

    this._toastTimer = null;
    this._crashTimer = null;
    this._lastSpeedText = '';
    this._lastRankText = '';
    this._lastCoinsText = '';
    this._lastTimerText = '';
    this._lastDistText = '';
    this._rivalDotEls = [];

    this._buildColorSwatches();
    this._bindEvents();
  }

  _buildColorSwatches() {
    this.el.swatches.innerHTML = '';
    SCOOTER_PALETTES.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `swatch-btn${idx === 0 ? ' active' : ''}`;
      btn.style.backgroundColor = p.body;
      btn.setAttribute('aria-label', p.name);
      btn.addEventListener('click', () => {
        this.el.swatches.querySelectorAll('.swatch-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.cb.onSelectPalette?.(p);
      });
      this.el.swatches.appendChild(btn);
    });
  }

  initRivalMarkers(rivals) {
    this.el.rivalMarkers.innerHTML = '';
    this._rivalDotEls = rivals.map((r) => {
      const dot = document.createElement('span');
      dot.className = 'rival-dot';
      dot.style.backgroundColor = r.body;
      this.el.rivalMarkers.appendChild(dot);
      return dot;
    });
  }

  _bindEvents() {
    // Menu
    this.el.modeCameraBtn.addEventListener('click', () => this.cb.onSelectControlMode?.('camera'));
    this.el.modeTouchBtn.addEventListener('click', () => this.cb.onSelectControlMode?.('touch'));
    this.el.errorSwitchTouch.addEventListener('click', () => {
      this.hideCameraError();
      this.cb.onSelectControlMode?.('touch');
    });
    this.el.startBtn.addEventListener('click', () => this.cb.onStartClicked?.());

    this.el.toggleSettingsBtn.addEventListener('click', () => {
      const isHidden = this.el.settingsDrawer.classList.toggle('hidden');
      this.el.toggleSettingsBtn.setAttribute('aria-expanded', String(!isHidden));
    });

    this.el.steerRollBtn.addEventListener('click', () => {
      this.el.steerRollBtn.classList.add('active');
      this.el.steerYawBtn.classList.remove('active');
      this.cb.onHeadModeChange?.('roll');
    });
    this.el.steerYawBtn.addEventListener('click', () => {
      this.el.steerYawBtn.classList.add('active');
      this.el.steerRollBtn.classList.remove('active');
      this.cb.onHeadModeChange?.('yaw');
    });
    this.el.sensitivityRange.addEventListener('input', () => {
      const val = parseFloat(this.el.sensitivityRange.value);
      this.el.sensitivityValue.textContent = `${val.toFixed(1)}×`;
      this.cb.onSensitivityChange?.(val);
    });
    this.el.mirrorToggleBtn.addEventListener('click', () => {
      const active = this.el.mirrorToggleBtn.classList.toggle('active');
      this.el.mirrorToggleBtn.textContent = active ? 'Aktif' : 'Mati';
      this.cb.onMirrorChange?.(active);
    });

    // Kalibrasi
    this.el.calibSkipBtn.addEventListener('click', () => this.cb.onSkipCalibration?.());
    this.el.calibTouchBtn.addEventListener('click', () => this.cb.onSwitchToTouchMidway?.());

    // HUD
    this.el.muteBtn.addEventListener('click', () => this.cb.onToggleMute?.());
    this.el.pauseBtn.addEventListener('click', () => this.cb.onTogglePause?.());
    this.el.recenterBtn.addEventListener('click', () => this.cb.onRecenter?.());
    this.el.switchModeBtn.addEventListener('click', () => this.cb.onToggleRaceControlMode?.());

    // Modal Pause & Finish
    this.el.resumeBtn.addEventListener('click', () => this.cb.onResume?.());
    this.el.pauseRecenterBtn.addEventListener('click', () => this.cb.onRecalibrateFromPause?.());
    this.el.pauseMenuBtn.addEventListener('click', () => this.cb.onReturnMenu?.());
    this.el.replayBtn.addEventListener('click', () => this.cb.onReplay?.());
    this.el.finishMenuBtn.addEventListener('click', () => this.cb.onReturnMenu?.());

    // Kontrol Sentuh (pointer events mendukung multi-touch Android/iOS & klik mouse saat tes)
    this._bindHoldButton(this.el.touchLeftBtn, 'left');
    this._bindHoldButton(this.el.touchRightBtn, 'right');
    this._bindHoldButton(this.el.touchTurboBtn, 'turbo');
    this._bindHoldButton(this.el.touchBrakeBtn, 'brake');

    // Keyboard fallback
    window.addEventListener('keydown', (e) => {
      if (e.repeat && (e.key === 'p' || e.key === 'P' || e.key === 'Escape' || e.key === 'c' || e.key === 'C')) {
        return;
      }
      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          this.manualInput.left = true;
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          this.manualInput.right = true;
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
        case ' ':
          this.manualInput.turbo = true;
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          this.manualInput.brake = true;
          break;
        case 'c':
        case 'C':
          this.cb.onRecenter?.();
          break;
        case 'p':
        case 'P':
        case 'Escape':
          this.cb.onTogglePause?.();
          break;
      }
    });

    window.addEventListener('keyup', (e) => {
      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          this.manualInput.left = false;
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          this.manualInput.right = false;
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
        case ' ':
          this.manualInput.turbo = false;
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          this.manualInput.brake = false;
          break;
      }
    });
  }

  _bindHoldButton(btn, key) {
    const press = (e) => {
      e.preventDefault();
      this.manualInput[key] = true;
      btn.classList.add('pressed');
    };
    const release = (e) => {
      e.preventDefault();
      this.manualInput[key] = false;
      btn.classList.remove('pressed');
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('pointerleave', release);
  }

  clearManualInput() {
    this.manualInput.left = false;
    this.manualInput.right = false;
    this.manualInput.turbo = false;
    this.manualInput.brake = false;
    [
      this.el.touchLeftBtn,
      this.el.touchRightBtn,
      this.el.touchTurboBtn,
      this.el.touchBrakeBtn
    ].forEach((b) => b.classList.remove('pressed'));
  }

  setControlModeUI(mode) {
    const isCam = mode === 'camera';
    this.el.modeCameraBtn.classList.toggle('active', isCam);
    this.el.modeCameraBtn.setAttribute('aria-selected', String(isCam));
    this.el.modeTouchBtn.classList.toggle('active', !isCam);
    this.el.modeTouchBtn.setAttribute('aria-selected', String(!isCam));

    this.el.touchControls.classList.toggle('hidden', isCam);
    this.el.recenterBtn.classList.toggle('hidden', !isCam);
    this.el.switchModeBtn.textContent = isCam ? 'Sentuh' : 'Kamera';
    this.el.pipSpacer.classList.toggle('collapsed', !isCam);
  }

  setMirrorUI(mirror) {
    this.el.camShell.classList.toggle('mirrored', mirror);
  }

  setStartLoading(loading) {
    this.el.startBtn.disabled = loading;
    this.el.startBtn.textContent = loading ? 'Menyiapkan Kamera…' : 'Mulai Balapan';
  }

  showCameraError(message) {
    this.el.camErrorText.textContent = message;
    this.el.camErrorBox.classList.remove('hidden');
  }

  hideCameraError() {
    this.el.camErrorBox.classList.add('hidden');
  }

  setMuteUI(muted) {
    this.el.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  showScreen(state, controlMode) {
    this.el.menuScreen.classList.toggle('hidden', state !== 'menu');
    this.el.calibScreen.classList.toggle('hidden', state !== 'calibrating');
    this.el.hudScreen.classList.toggle(
      'hidden',
      !(state === 'countdown' || state === 'racing' || state === 'paused')
    );
    this.el.pauseScreen.classList.toggle('hidden', state !== 'paused');
    this.el.finishScreen.classList.toggle('hidden', state !== 'finished');

    const isCam = controlMode === 'camera';
    if (state === 'calibrating' && isCam) {
      this.el.camShell.classList.remove('hidden', 'mode-pip');
      this.el.camShell.classList.add('mode-calibrate');
    } else if ((state === 'countdown' || state === 'racing' || state === 'paused') && isCam) {
      this.el.camShell.classList.remove('hidden', 'mode-calibrate');
      this.el.camShell.classList.add('mode-pip');
    } else {
      this.el.camShell.classList.add('hidden');
    }

    if (state !== 'racing') {
      this.el.speedLines.classList.remove('active');
    }
    this.el.pauseRecenterBtn.classList.toggle('hidden', !isCam);
    this.setControlModeUI(controlMode);
  }

  updateCalibrationUI({ faceDetected, progress, steer }) {
    this.el.camDot.classList.toggle('locked', faceDetected);
    this.el.calibBadge.classList.toggle('locked', faceDetected);
    this.el.calibBadge.textContent = faceDetected ? 'Wajah Terkunci!' : 'Mencari wajah…';
    const pct = Math.round(progress * 100);
    this.el.calibProgressFill.style.width = `${pct}%`;
    this.el.calibProgressLabel.textContent = `${pct}%`;
    this.el.calibSteerDot.style.left = `${50 + steer * 44}%`;
  }

  showCountdown(text) {
    if (!text) {
      this.el.countdownText.classList.add('hidden');
      return;
    }
    this.el.countdownText.textContent = text;
    this.el.countdownText.classList.remove('hidden');
    // Restart animasi pop
    this.el.countdownText.style.animation = 'none';
    void this.el.countdownText.offsetWidth;
    this.el.countdownText.style.animation = '';
  }

  showToast(text, durationMs = 1100) {
    clearTimeout(this._toastTimer);
    this.el.eventToast.textContent = text;
    this.el.eventToast.classList.remove('hidden');
    this._toastTimer = setTimeout(() => {
      this.el.eventToast.classList.add('hidden');
    }, durationMs);
  }

  flashCrash() {
    clearTimeout(this._crashTimer);
    this.el.crashFlash.classList.add('active');
    this._crashTimer = setTimeout(() => {
      this.el.crashFlash.classList.remove('active');
    }, 220);
  }

  updateHud({ physics, rank, rivals, raceTimeSec, steer, faceDetected, isCameraMode }) {
    const rankText = String(rank);
    if (rankText !== this._lastRankText) {
      this._lastRankText = rankText;
      this.el.hudRank.textContent = rankText;
    }

    const speedText = String(physics.speedKmh);
    if (speedText !== this._lastSpeedText) {
      this._lastSpeedText = speedText;
      this.el.hudSpeed.textContent = speedText;
    }

    const coinsText = `● ${physics.coins}`;
    if (coinsText !== this._lastCoinsText) {
      this._lastCoinsText = coinsText;
      this.el.hudCoins.textContent = coinsText;
    }

    const timerText = formatTime(raceTimeSec);
    if (timerText !== this._lastTimerText) {
      this._lastTimerText = timerText;
      this.el.hudTimer.textContent = timerText;
    }

    const pct = Math.max(0, Math.min(100, (physics.z / RACE_LENGTH) * 100));
    this.el.progressFill.style.width = `${pct}%`;
    this.el.playerMarker.style.left = `${pct}%`;

    const distRemain = Math.max(0, Math.ceil(RACE_LENGTH - physics.z));
    const distText = `${distRemain}m`;
    if (distText !== this._lastDistText) {
      this._lastDistText = distText;
      this.el.distanceLeft.textContent = distText;
    }

    for (let i = 0; i < rivals.length; i++) {
      if (this._rivalDotEls[i]) {
        const rp = Math.max(0, Math.min(100, (rivals[i].z / RACE_LENGTH) * 100));
        this._rivalDotEls[i].style.left = `${rp}%`;
      }
    }

    this.el.hudNitroFill.style.width = `${Math.max(0, Math.min(100, physics.nitro))}%`;
    this.el.hudSteerDot.style.left = `${50 + steer * 44}%`;
    this.el.speedLines.classList.toggle('active', physics.nitroActive);

    if (isCameraMode) {
      this.el.camDot.classList.toggle('locked', faceDetected);
      this.el.faceLostBanner.classList.toggle('hidden', faceDetected);
    } else {
      this.el.faceLostBanner.classList.add('hidden');
    }
  }

  showFinishResults({ rank, finishTime, topSpeedKmh, nearMissCount, coins }) {
    this.el.finishRankDisplay.textContent = rank === 1 ? 'JUARA 1!' : `POSISI #${rank}`;
    this.el.resTime.textContent = formatTime(finishTime);
    this.el.resSpeed.textContent = `${topSpeedKmh} km/j`;
    this.el.resNearMiss.textContent = `${nearMissCount}×`;
    this.el.resCoins.textContent = `${coins}`;
  }
}
