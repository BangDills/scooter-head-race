import { SCOOTER_PALETTES, getPaletteById } from '../game/ScooterMesh.js';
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
 * Pengelola seluruh UI DOM, nama pemain, swatch warna eksklusif, lobby 4 pemain,
 * input Sentuh/Keyboard, serta update HUD hemat DOM-thrash.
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
      playerNameInput: document.getElementById('player-name-input'),
      selectedColorName: document.getElementById('selected-color-name'),
      swatches: document.getElementById('color-swatches'),
      modeCameraBtn: document.getElementById('mode-camera-btn'),
      modeTouchBtn: document.getElementById('mode-touch-btn'),
      camErrorBox: document.getElementById('camera-error-box'),
      camErrorText: document.getElementById('camera-error-text'),
      errorSwitchTouch: document.getElementById('error-switch-touch'),
      startBtn: document.getElementById('start-btn'),
      openMpBtn: document.getElementById('open-mp-btn'),
      toggleSettingsBtn: document.getElementById('toggle-settings-btn'),
      settingsDrawer: document.getElementById('settings-drawer'),
      steerRollBtn: document.getElementById('steer-roll-btn'),
      steerYawBtn: document.getElementById('steer-yaw-btn'),
      sensitivityRange: document.getElementById('sensitivity-range'),
      sensitivityValue: document.getElementById('sensitivity-value'),
      mirrorToggleBtn: document.getElementById('mirror-toggle-btn'),
      lowPowerToggleBtn: document.getElementById('low-power-toggle-btn'),

      mpJoinScreen: document.getElementById('mp-join-screen'),
      mpNameInput: document.getElementById('mp-name-input'),
      createRoomBtn: document.getElementById('create-room-btn'),
      roomCodeInput: document.getElementById('room-code-input'),
      joinRoomBtn: document.getElementById('join-room-btn'),
      mpStatusText: document.getElementById('mp-status-text'),
      mpErrorBox: document.getElementById('mp-error-box'),
      mpErrorText: document.getElementById('mp-error-text'),
      mpBackBtn: document.getElementById('mp-back-btn'),

      lobbyScreen: document.getElementById('lobby-screen'),
      lobbyRoomCode: document.getElementById('lobby-room-code'),
      copyInviteBtn: document.getElementById('copy-invite-btn'),
      lobbyLeaveBtn: document.getElementById('lobby-leave-btn'),
      lobbySlots: document.getElementById('lobby-slots'),
      lobbyColorSwatches: document.getElementById('lobby-color-swatches'),
      lobbyModeCamBtn: document.getElementById('lobby-mode-cam-btn'),
      lobbyModeTouchBtn: document.getElementById('lobby-mode-touch-btn'),
      lobbyCalibBtn: document.getElementById('lobby-calib-btn'),
      lobbyFillAiRow: document.getElementById('lobby-fill-ai-row'),
      lobbyFillAiBtn: document.getElementById('lobby-fill-ai-btn'),
      lobbyPrimaryBtn: document.getElementById('lobby-primary-btn'),
      lobbyWaitNote: document.getElementById('lobby-wait-note'),

      calibScreen: document.getElementById('calibrate-screen'),
      calibBadge: document.getElementById('calib-badge'),
      calibProgressFill: document.getElementById('calib-progress-fill'),
      calibProgressLabel: document.getElementById('calib-progress-label'),
      calibSteerDot: document.getElementById('calib-steer-dot'),
      calibSkipBtn: document.getElementById('calib-skip-btn'),
      calibTouchBtn: document.getElementById('calib-touch-btn'),

      hudScreen: document.getElementById('hud-screen'),
      hudRank: document.getElementById('hud-rank'),
      hudTotalRacers: document.getElementById('hud-total-racers'),
      hudFacePill: document.getElementById('hud-face-pill'),
      hudFaceDot: document.getElementById('hud-face-dot'),
      hudFaceLabel: document.getElementById('hud-face-label'),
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
      mpLeaderboard: document.getElementById('mp-leaderboard'),
      mpLeaderboardRows: document.getElementById('mp-leaderboard-rows'),
      resTime: document.getElementById('res-time'),
      resSpeed: document.getElementById('res-speed'),
      resNearMiss: document.getElementById('res-nearmiss'),
      resCoins: document.getElementById('res-coins'),
      finishWaitNote: document.getElementById('finish-wait-note'),
      replayBtn: document.getElementById('replay-btn'),
      finishLobbyBtn: document.getElementById('finish-lobby-btn'),
      finishMenuBtn: document.getElementById('finish-menu-btn')
    };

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
    this._lastTotalText = '';
    this._lastCoinsText = '';
    this._lastTimerText = '';
    this._lastDistText = '';
    this._lastFaceDetected = null;
    this._rivalDotEls = [];
    this._rivalDotIds = '';
    this._activePaletteId = SCOOTER_PALETTES[0].id;

    this._buildColorSwatches(this.el.swatches, false);
    this._bindEvents();
  }

  setPlayerNameValue(name) {
    if (this.el.playerNameInput.value !== name) this.el.playerNameInput.value = name;
    if (this.el.mpNameInput.value !== name) this.el.mpNameInput.value = name;
  }

  setRoomCodeValue(code) {
    this.el.roomCodeInput.value = String(code || '').toUpperCase().slice(0, 4);
  }

  setSelectedPalette(paletteId) {
    this._activePaletteId = paletteId;
    const pal = getPaletteById(paletteId);
    this.el.selectedColorName.textContent = pal.name;
    this.el.swatches.querySelectorAll('.swatch-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.paletteId === pal.id);
    });
  }

  _buildColorSwatches(container, isLobby) {
    container.innerHTML = '';
    SCOOTER_PALETTES.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `swatch-btn${p.id === this._activePaletteId ? ' active' : ''}`;
      btn.dataset.paletteId = p.id;
      btn.style.backgroundColor = p.body;
      btn.setAttribute('aria-label', p.name);
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        if (isLobby) {
          this.cb.onLobbySelectPalette?.(p.id);
        } else {
          this.setSelectedPalette(p.id);
          this.cb.onSelectPalette?.(p);
        }
      });
      container.appendChild(btn);
    });
  }

  renderLobby(roomState, localId, controlMode) {
    if (!roomState) return;
    this.el.lobbyRoomCode.textContent = roomState.code;

    const me = roomState.players.find((p) => p.id === localId);
    const isHost = Boolean(me?.isHost);

    // Render 4 slot pemain (2x2 grid)
    this.el.lobbySlots.innerHTML = '';
    for (let slot = 0; slot < 4; slot++) {
      const player = roomState.players.find((p) => p.slot === slot);
      const card = document.createElement('div');
      if (player) {
        const pal = getPaletteById(player.paletteId);
        card.className = `slot-card${player.id === localId ? ' is-me' : ''}`;
        const badges = [];
        if (player.isHost) badges.push('HOST');
        if (player.id === localId) badges.push('Kamu');
        const statusText = player.isHost
          ? badges.join(' • ')
          : player.ready
            ? `${badges.length ? badges.join(' • ') + ' • ' : ''}Siap ✓`
            : `${badges.length ? badges.join(' • ') + ' • ' : ''}Menunggu`;

        card.innerHTML = `
          <span class="slot-color-dot" style="background:${pal.body}"></span>
          <div class="slot-info">
            <span class="slot-name"></span>
            <span class="slot-meta${player.ready && !player.isHost ? ' ready' : ''}"></span>
          </div>
        `;
        card.querySelector('.slot-name').textContent = player.name;
        card.querySelector('.slot-meta').textContent = statusText;
      } else {
        card.className = 'slot-card empty';
        card.innerHTML = `
          <span class="slot-color-dot" style="background:rgba(30,24,21,0.12);border-color:transparent;box-shadow:none"></span>
          <div class="slot-info">
            <span class="slot-name">${roomState.fillAI ? 'Bot AI' : 'Kosong'}</span>
            <span class="slot-meta">${roomState.fillAI ? 'Slot otomatis' : 'Tunggu teman'}</span>
          </div>
        `;
      }
      this.el.lobbySlots.appendChild(card);
    }

    // Render swatch warna eksklusif di Lobby
    this.el.lobbyColorSwatches.innerHTML = '';
    SCOOTER_PALETTES.forEach((p) => {
      const owner = roomState.players.find((pl) => pl.paletteId === p.id);
      const isMine = owner && owner.id === localId;
      const isTakenByOther = Boolean(owner && owner.id !== localId);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.paletteId = p.id;
      btn.style.backgroundColor = p.body;
      btn.className = `swatch-btn${isMine ? ' active' : ''}${isTakenByOther ? ' locked' : ''}`;
      btn.disabled = isTakenByOther;
      btn.setAttribute(
        'aria-label',
        isTakenByOther ? `${p.name} (dipakai ${owner.name})` : p.name
      );

      if (isTakenByOther) {
        const badge = document.createElement('span');
        badge.className = 'swatch-owner';
        badge.textContent = (owner.name || '?').trim().charAt(0).toUpperCase();
        btn.appendChild(badge);
      }

      btn.addEventListener('click', () => {
        if (btn.disabled || isMine) return;
        this.cb.onLobbySelectPalette?.(p.id);
      });
      this.el.lobbyColorSwatches.appendChild(btn);
    });

    // Mode kontrol di Lobby
    const isCam = controlMode === 'camera';
    this.el.lobbyModeCamBtn.classList.toggle('active', isCam);
    this.el.lobbyModeTouchBtn.classList.toggle('active', !isCam);
    this.el.lobbyCalibBtn.classList.toggle('hidden', !isCam);

    // Host-only Fill AI & CTA
    this.el.lobbyFillAiRow.classList.toggle('hidden', !isHost);
    this.el.lobbyFillAiBtn.classList.toggle('active', Boolean(roomState.fillAI));
    this.el.lobbyFillAiBtn.textContent = roomState.fillAI ? 'Isi AI: ON' : 'Isi AI: OFF';

    if (isHost) {
      this.el.lobbyPrimaryBtn.textContent = 'Mulai Balapan';
      this.el.lobbyPrimaryBtn.className = 'btn-primary full-w';
      this.el.lobbyWaitNote.classList.add('hidden');
    } else {
      const ready = Boolean(me?.ready);
      this.el.lobbyPrimaryBtn.textContent = ready ? 'Batal Siap' : 'Siap!';
      this.el.lobbyPrimaryBtn.className = ready ? 'btn-secondary full-w' : 'btn-mp full-w';
      this.el.lobbyWaitNote.classList.remove('hidden');
    }
  }

  syncRivalMarkers(competitors) {
    const key = competitors.map((c) => `${c.id}:${c.body}`).join('|');
    if (key === this._rivalDotIds) return;
    this._rivalDotIds = key;
    this.el.rivalMarkers.innerHTML = '';
    this._rivalDotEls = competitors.map((c) => {
      const dot = document.createElement('span');
      dot.className = 'rival-dot';
      dot.style.backgroundColor = c.body;
      dot.dataset.id = c.id;
      this.el.rivalMarkers.appendChild(dot);
      return dot;
    });
  }

  _bindEvents() {
    // Sinkron input nama pemain
    const handleNameInput = (sourceEl, mirrorEl) => {
      const val = sourceEl.value.slice(0, 14);
      if (mirrorEl.value !== val) mirrorEl.value = val;
      this.cb.onNameChange?.(val);
    };
    this.el.playerNameInput.addEventListener('input', () =>
      handleNameInput(this.el.playerNameInput, this.el.mpNameInput)
    );
    this.el.mpNameInput.addEventListener('input', () =>
      handleNameInput(this.el.mpNameInput, this.el.playerNameInput)
    );

    // Menu
    this.el.modeCameraBtn.addEventListener('click', () => this.cb.onSelectControlMode?.('camera'));
    this.el.modeTouchBtn.addEventListener('click', () => this.cb.onSelectControlMode?.('touch'));
    this.el.errorSwitchTouch.addEventListener('click', () => {
      this.hideCameraError();
      this.cb.onSelectControlMode?.('touch');
    });
    this.el.startBtn.addEventListener('click', () => this.cb.onStartClicked?.());
    this.el.openMpBtn.addEventListener('click', () => this.cb.onOpenMpEntry?.());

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
    this.el.lowPowerToggleBtn.addEventListener('click', () => {
      this.cb.onLowPowerToggle?.();
    });

    // MP Entry
    this.el.createRoomBtn.addEventListener('click', () => this.cb.onCreateRoom?.());
    this.el.joinRoomBtn.addEventListener('click', () =>
      this.cb.onJoinRoom?.(this.el.roomCodeInput.value)
    );
    this.el.roomCodeInput.addEventListener('input', () => {
      this.el.roomCodeInput.value = this.el.roomCodeInput.value
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4);
    });
    this.el.mpBackBtn.addEventListener('click', () => this.cb.onCloseMpEntry?.());

    // Lobby
    this.el.copyInviteBtn.addEventListener('click', () => this.cb.onCopyInvite?.());
    this.el.lobbyLeaveBtn.addEventListener('click', () => this.cb.onLeaveRoom?.());
    this.el.lobbyModeCamBtn.addEventListener('click', () =>
      this.cb.onLobbySelectControlMode?.('camera')
    );
    this.el.lobbyModeTouchBtn.addEventListener('click', () =>
      this.cb.onLobbySelectControlMode?.('touch')
    );
    this.el.lobbyCalibBtn.addEventListener('click', () => this.cb.onLobbyCalibrate?.());
    this.el.lobbyFillAiBtn.addEventListener('click', () => this.cb.onToggleFillAI?.());
    this.el.lobbyPrimaryBtn.addEventListener('click', () => this.cb.onLobbyPrimaryAction?.());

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
    this.el.finishLobbyBtn.addEventListener('click', () => this.cb.onFinishReturnLobby?.());
    this.el.finishMenuBtn.addEventListener('click', () => this.cb.onReturnMenu?.());

    // Kontrol Sentuh
    this._bindHoldButton(this.el.touchLeftBtn, 'left');
    this._bindHoldButton(this.el.touchRightBtn, 'right');
    this._bindHoldButton(this.el.touchTurboBtn, 'turbo');
    this._bindHoldButton(this.el.touchBrakeBtn, 'brake');

    // Keyboard fallback (abaikan saat pengguna sedang mengetik di input nama/kode!)
    window.addEventListener('keydown', (e) => {
      if (e.target && e.target.closest && e.target.closest('input, textarea')) return;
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
      if (e.target && e.target.closest && e.target.closest('input, textarea')) return;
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
    this.el.hudFacePill.classList.toggle('hidden', !isCam);
  }

  setLowPowerUI(enabled) {
    this.el.lowPowerToggleBtn.classList.toggle('active', Boolean(enabled));
    this.el.lowPowerToggleBtn.textContent = enabled ? 'Aktif' : 'Otomatis';
  }

  setMirrorUI(mirror) {
    this.el.camShell.classList.toggle('mirrored', mirror);
  }

  setStartLoading(loading) {
    this.el.startBtn.disabled = loading;
    this.el.startBtn.textContent = loading ? 'Menyiapkan Kamera…' : 'Mulai Solo';
  }

  setMpBusy(busy, statusText = '') {
    this.el.createRoomBtn.disabled = busy;
    this.el.joinRoomBtn.disabled = busy;
    if (statusText) {
      this.el.mpStatusText.textContent = statusText;
      this.el.mpStatusText.classList.remove('hidden');
    } else {
      this.el.mpStatusText.classList.add('hidden');
    }
  }

  showMpError(message) {
    this.el.mpErrorText.textContent = message;
    this.el.mpErrorBox.classList.remove('hidden');
  }

  hideMpError() {
    this.el.mpErrorBox.classList.add('hidden');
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
    this.el.mpJoinScreen.classList.toggle('hidden', state !== 'mp-entry');
    this.el.lobbyScreen.classList.toggle('hidden', state !== 'lobby');
    this.el.calibScreen.classList.toggle('hidden', state !== 'calibrating');
    this.el.hudScreen.classList.toggle(
      'hidden',
      !(state === 'countdown' || state === 'racing' || state === 'paused')
    );
    this.el.pauseScreen.classList.toggle('hidden', state !== 'paused');
    this.el.finishScreen.classList.toggle('hidden', state !== 'finished');

    const isCam = controlMode === 'camera';
    if (state === 'calibrating' && isCam) {
      this.el.camShell.classList.remove('hidden', 'mode-sensor');
      this.el.camShell.classList.add('mode-calibrate');
    } else if ((state === 'countdown' || state === 'racing' || state === 'paused') && isCam) {
      // Sensor tetap hidup tanpa menampilkan video preview di atas WebGL saat balapan
      this.el.camShell.classList.remove('hidden', 'mode-calibrate');
      this.el.camShell.classList.add('mode-sensor');
    } else {
      this.el.camShell.classList.remove('mode-calibrate', 'mode-sensor');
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

  updateHud({ physics, rank, totalRacers, competitors, raceTimeSec, steer, faceDetected, isCameraMode }) {
    const rankText = String(rank);
    if (rankText !== this._lastRankText) {
      this._lastRankText = rankText;
      this.el.hudRank.textContent = rankText;
    }

    const totalText = `/${totalRacers}`;
    if (totalText !== this._lastTotalText) {
      this._lastTotalText = totalText;
      this.el.hudTotalRacers.textContent = totalText;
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

    this.syncRivalMarkers(competitors);
    for (let i = 0; i < competitors.length; i++) {
      if (this._rivalDotEls[i]) {
        const rp = Math.max(0, Math.min(100, (competitors[i].z / RACE_LENGTH) * 100));
        this._rivalDotEls[i].style.left = `${rp}%`;
      }
    }

    this.el.hudNitroFill.style.width = `${Math.max(0, Math.min(100, physics.nitro))}%`;
    this.el.hudSteerDot.style.left = `${50 + steer * 44}%`;
    this.el.speedLines.classList.toggle('active', physics.nitroActive);

    if (isCameraMode) {
      this.el.camDot.classList.toggle('locked', faceDetected);
      this.el.faceLostBanner.classList.toggle('hidden', faceDetected);
      if (faceDetected !== this._lastFaceDetected) {
        this._lastFaceDetected = faceDetected;
        this.el.hudFaceDot.classList.toggle('locked', faceDetected);
        this.el.hudFaceLabel.textContent = faceDetected ? 'Wajah Terkunci' : 'Cari Wajah…';
      }
    } else {
      this.el.faceLostBanner.classList.add('hidden');
      this._lastFaceDetected = null;
    }
  }

  showFinishResults({
    rank,
    finishTime,
    topSpeedKmh,
    nearMissCount,
    coins,
    isMultiplayer = false,
    isHost = true,
    leaderboard = []
  }) {
    this.el.finishRankDisplay.textContent = rank === 1 ? 'JUARA 1!' : `POSISI #${rank}`;
    this.el.resTime.textContent = formatTime(finishTime);
    this.el.resSpeed.textContent = `${topSpeedKmh} km/j`;
    this.el.resNearMiss.textContent = `${nearMissCount}×`;
    this.el.resCoins.textContent = `${coins}`;

    this.el.mpLeaderboard.classList.toggle('hidden', !isMultiplayer);
    if (isMultiplayer) {
      this.renderLeaderboard(leaderboard);
      this.el.replayBtn.classList.toggle('hidden', !isHost);
      this.el.finishLobbyBtn.classList.toggle('hidden', !isHost);
      this.el.finishWaitNote.classList.toggle('hidden', isHost);
      this.el.finishMenuBtn.textContent = 'Keluar Room';
    } else {
      this.el.replayBtn.classList.remove('hidden');
      this.el.finishLobbyBtn.classList.add('hidden');
      this.el.finishWaitNote.classList.add('hidden');
      this.el.finishMenuBtn.textContent = 'Menu Utama';
    }
  }

  renderLeaderboard(entries = []) {
    this.el.mpLeaderboardRows.innerHTML = '';
    entries.forEach((entry, idx) => {
      const row = document.createElement('div');
      row.className = `lb-row${entry.isMe ? ' is-me' : ''}`;
      const pal = getPaletteById(entry.paletteId);
      const color = entry.color || pal.body;
      const timeLabel = entry.finished && entry.finishTime > 0 ? formatTime(entry.finishTime) : 'Melaju…';
      row.innerHTML = `
        <span class="lb-rank">${idx + 1}</span>
        <span class="lb-dot" style="background:${color}"></span>
        <span class="lb-name"></span>
        <span class="lb-time">${timeLabel}</span>
      `;
      row.querySelector('.lb-name').textContent = entry.name + (entry.isMe ? ' (Kamu)' : '');
      this.el.mpLeaderboardRows.appendChild(row);
    });
  }
}
