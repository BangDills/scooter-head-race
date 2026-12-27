import { Pseudo3DRenderer } from './game/Pseudo3DRenderer.js';
import { SCOOTER_PALETTES, getPaletteById } from './game/ScooterMesh.js';
import { TrackBuilder, LANE_POSITIONS } from './game/TrackBuilder.js';
import { RacerAI } from './game/RacerAI.js';
import { PhysicsController } from './game/PhysicsController.js';
import { AudioEngine } from './game/AudioEngine.js';
import { HeadTracker } from './vision/HeadTracker.js';
import { HudController } from './ui/HudController.js';
import { MultiplayerManager } from './net/MultiplayerManager.js';

const NAME_STORAGE_KEY = 'skuter_dipo_name';
const PALETTE_STORAGE_KEY = 'skuter_dipo_palette';
const LOW_POWER_STORAGE_KEY = 'skuter_dipo_low_power';

class SkuterDipoApp {
  constructor() {
    this.state = 'menu'; // menu | mp-entry | lobby | calibrating | countdown | racing | paused | finished
    this.controlMode = 'camera'; // 'camera' | 'touch'
    this.calibReturnState = 'countdown'; // 'countdown' | 'lobby' | 'racing'
    this.raceTimeSec = 0;
    this.countdownTimer = 0;
    this.lastCountdownStep = null;
    this.wakeLock = null;
    this.manualSteerSmooth = 0;
    this.lastFrameMs = performance.now();

    // Watchdog FPS otomatis untuk HP kelas bawah
    this.lowPowerMode = this._loadLowPower();
    this.autoLowPowerTriggered = false;
    this._avgFrameMs = 16.6;
    this._slowFrameSec = 0;

    // Profil pemain tersimpan di localStorage
    this.playerName = this._loadStoredName();
    this.playerPalette = getPaletteById(this._loadStoredPaletteId());

    // Subsistem inti (Canvas 2D Pseudo-3D — nol WebGL / Three.js)
    const canvas = document.getElementById('game-canvas');
    this.renderer = new Pseudo3DRenderer(canvas);
    this.track = new TrackBuilder();
    this.racerAI = new RacerAI();
    this.physics = new PhysicsController();
    this.audio = new AudioEngine();
    this.tracker = new HeadTracker();

    if (this.lowPowerMode) {
      this.renderer.setLowPower(true);
      this.tracker.setLowPower(true);
    }

    // Manager multiplayer WebRTC P2P
    this.mp = new MultiplayerManager({
      onRoomState: (roomState) => this._handleRoomState(roomState),
      onColorRejected: () => {
        this.hud.showToast('WARNA SUDAH DIPAKAI TEMAN!', 1200);
      },
      onRaceStart: (seed, roomState) => this._handleMpRaceStart(seed, roomState),
      onRemoteState: (peerId, pkt) => this.racerAI.pushRemoteState(peerId, pkt),
      onAIState: (aiSnapshot) => this.racerAI.applyAISnapshot(aiSnapshot),
      onStandings: () => {
        if (this.state === 'finished' && this.mp.isActive) {
          this.hud.renderLeaderboard(this._buildLeaderboard());
        }
      },
      onReturnLobby: (roomState) => this._handleReturnLobby(roomState),
      onHostDisconnected: () => {
        this.mp.leave();
        this.racerAI.clearRemotePlayers();
        this.hud.showToast('HOST KELUAR DARI ROOM', 1800);
        this.returnToMenu();
      },
      onError: (msg) => {
        this.hud.showToast(msg, 1800);
      }
    });

    this.hud = new HudController({
      onNameChange: (name) => this._setPlayerName(name),
      onSelectPalette: (palette) => {
        this.playerPalette = palette;
        this._savePaletteId(palette.id);
      },
      onSelectControlMode: (mode) => this.selectControlMode(mode),
      onHeadModeChange: (headMode) => this.tracker.setMode(headMode),
      onSensitivityChange: (val) => this.tracker.setSensitivity(val),
      onMirrorChange: (mirror) => {
        this.tracker.setMirror(mirror);
        this.hud.setMirrorUI(mirror);
      },
      onStartClicked: () => this.handleStartSoloClicked(),
      onOpenMpEntry: () => this.openMpEntry(),
      onCloseMpEntry: () => this.returnToMenu(),
      onCreateRoom: () => this.handleCreateRoom(),
      onJoinRoom: (code) => this.handleJoinRoom(code),
      onCopyInvite: () => this.copyInviteLink(),
      onLeaveRoom: () => this.leaveRoomToMenu(),
      onLobbySelectPalette: (paletteId) => this.mp.requestColor(paletteId),
      onLobbySelectControlMode: (mode) => this.handleLobbyControlMode(mode),
      onLobbyCalibrate: () => this.calibrateFromLobby(),
      onToggleFillAI: () => {
        if (this.mp.isHost && this.mp.roomState) {
          this.mp.setFillAI(!this.mp.roomState.fillAI);
        }
      },
      onLobbyPrimaryAction: () => this.handleLobbyPrimaryAction(),
      onSkipCalibration: () => this.finishCalibration(),
      onSwitchToTouchMidway: () => this.switchToTouchFromCalibration(),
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
      onReplay: () => this.handleReplay(),
      onFinishReturnLobby: () => {
        if (this.mp.isHost) this.mp.hostReturnToLobby();
      },
      onReturnMenu: () => this.returnToMenu(),
      onLowPowerToggle: () => this.toggleLowPower()
    });

    this.hud.setPlayerNameValue(this.playerName);
    this.hud.setSelectedPalette(this.playerPalette.id);
    this.hud.setMirrorUI(this.tracker.mirror);
    this.hud.setLowPowerUI(this.lowPowerMode);
    this.hud.showScreen('menu', this.controlMode);

    this._resetSoloWorld();

    // Auto-buka layar gabung room bila URL berisi ?room=XXXX
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('room');
    if (inviteCode) {
      const clean = inviteCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
      if (clean.length === 4) {
        this.hud.setRoomCodeValue(clean);
        this.state = 'mp-entry';
        this.hud.showScreen('mp-entry', this.controlMode);
      }
    }

    window.addEventListener('resize', () => this.renderer.resize());
    window.addEventListener('beforeunload', () => {
      this.releaseWakeLock();
      this.tracker.stop();
      this.mp.leave();
    });

    requestAnimationFrame((now) => this.loop(now));
  }

  _loadLowPower() {
    try {
      return localStorage.getItem(LOW_POWER_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  _saveLowPower(enabled) {
    try {
      localStorage.setItem(LOW_POWER_STORAGE_KEY, enabled ? '1' : '0');
    } catch {}
  }

  toggleLowPower() {
    this.lowPowerMode = !this.lowPowerMode;
    this._saveLowPower(this.lowPowerMode);
    this.autoLowPowerTriggered = this.lowPowerMode;
    this._slowFrameSec = 0;
    this.renderer.setLowPower(this.lowPowerMode);
    this.tracker.setLowPower(this.lowPowerMode);
    this.hud.setLowPowerUI(this.lowPowerMode);
  }

  _loadStoredName() {
    try {
      return (localStorage.getItem(NAME_STORAGE_KEY) || '').slice(0, 14);
    } catch {
      return '';
    }
  }

  _loadStoredPaletteId() {
    try {
      return localStorage.getItem(PALETTE_STORAGE_KEY) || SCOOTER_PALETTES[0].id;
    } catch {
      return SCOOTER_PALETTES[0].id;
    }
  }

  _savePaletteId(id) {
    try {
      localStorage.setItem(PALETTE_STORAGE_KEY, id);
    } catch {}
  }

  _setPlayerName(name) {
    this.playerName = String(name || '').slice(0, 14);
    try {
      localStorage.setItem(NAME_STORAGE_KEY, this.playerName);
    } catch {}
    if (this.mp.isActive) {
      this.mp.updateName(this.playerName || 'Pembalap');
    }
  }

  _effectivePlayerName() {
    const clean = (this.playerName || '').trim();
    return clean || 'Pembalap';
  }

  _resetSoloWorld() {
    this.raceTimeSec = 0;
    this.manualSteerSmooth = 0;
    this.racerAI.clearRemotePlayers();
    this.physics.reset(0.0, 5.0);
    this.track.resetPickups();
    this.racerAI.reset({
      seed: Math.floor(Math.random() * 1e9) + 1,
      mode: 'solo',
      isHostAuthority: true
    });
  }

  _resetMultiplayerWorld(seed, roomState) {
    this.raceTimeSec = 0;
    this.manualSteerSmooth = 0;

    const me = roomState.players.find((p) => p.id === this.mp.localId);
    const mySlot = me?.slot ?? 0;
    const myLane = LANE_POSITIONS[mySlot] ?? 0;
    const myPal = getPaletteById(me?.paletteId || this.playerPalette.id);
    this.playerPalette = myPal;

    const usedSlots = new Set(roomState.players.map((p) => p.slot));
    const aiSlots = [];
    if (roomState.fillAI) {
      for (let s = 0; s < 4; s++) {
        if (!usedSlots.has(s)) aiSlots.push(s);
      }
    }

    const takenPalettes = roomState.players.map((p) => p.paletteId);
    this.physics.reset(myLane, 6.0);
    this.track.resetPickups();
    this.racerAI.reset({
      seed,
      mode: 'multiplayer',
      aiSlots,
      takenPaletteIds: takenPalettes,
      isHostAuthority: this.mp.isHost
    });
    this.racerAI.syncRemotePlayers(roomState.players, this.mp.localId, true);
  }

  selectControlMode(mode) {
    this.controlMode = mode === 'touch' ? 'touch' : 'camera';
    this.hud.hideCameraError();
    this.hud.setControlModeUI(this.controlMode);
  }

  async handleStartSoloClicked() {
    this.audio.unlock();
    this.hud.hideCameraError();

    if (this.controlMode === 'touch') {
      this.startRaceCountdown();
      return;
    }

    this.hud.setStartLoading(true);
    try {
      await this.tracker.start(this.hud.el.camVideo);
      this.hud.setStartLoading(false);
      this.calibReturnState = 'countdown';
      this.state = 'calibrating';
      this.hud.showScreen('calibrating', this.controlMode);
      this.tracker.startCalibration(1800, () => {
        if (this.state === 'calibrating') this.finishCalibration();
      });
    } catch (err) {
      this.hud.setStartLoading(false);
      this.hud.showCameraError(
        err?.message || 'Kamera tidak tersedia di perangkat ini. Beralih ke Mode Sentuh untuk bermain.'
      );
    }
  }

  openMpEntry() {
    this.audio.unlock();
    this.hud.hideCameraError();
    this.hud.hideMpError();
    this.hud.setMpBusy(false);
    this.hud.setPlayerNameValue(this.playerName);
    this.state = 'mp-entry';
    this.hud.showScreen('mp-entry', this.controlMode);
  }

  async handleCreateRoom() {
    this.audio.unlock();
    this.hud.hideMpError();
    this.hud.setMpBusy(true, 'Membuat room multiplayer…');
    try {
      await this.mp.createRoom({
        name: this._effectivePlayerName(),
        paletteId: this.playerPalette.id,
        fillAI: true
      });
      this.hud.setMpBusy(false);
      this.state = 'lobby';
      this.hud.showScreen('lobby', this.controlMode);
      this._handleRoomState(this.mp.roomState);
    } catch (err) {
      this.hud.setMpBusy(false);
      this.hud.showMpError(err?.message || 'Gagal membuat room.');
    }
  }

  async handleJoinRoom(code) {
    this.audio.unlock();
    this.hud.hideMpError();
    this.hud.setMpBusy(true, 'Menghubungkan ke room…');
    try {
      await this.mp.joinRoom({
        code,
        name: this._effectivePlayerName(),
        paletteId: this.playerPalette.id
      });
      this.hud.setMpBusy(false);
      this.state = 'lobby';
      this.hud.showScreen('lobby', this.controlMode);
      this._handleRoomState(this.mp.roomState);
    } catch (err) {
      this.hud.setMpBusy(false);
      this.hud.showMpError(err?.message || 'Gagal bergabung ke room.');
    }
  }

  _handleRoomState(roomState) {
    if (!roomState) return;
    const me = roomState.players.find((p) => p.id === this.mp.localId);
    if (me) {
      const pal = getPaletteById(me.paletteId);
      this.playerPalette = pal;
      this.hud.setSelectedPalette(pal.id);
    }

    if (this.state === 'lobby') {
      const myLane = LANE_POSITIONS[me?.slot ?? 0] ?? 0;
      this.physics.z = 6.0;
      this.physics.laneX = myLane;
      for (const r of this.racerAI.rivals) r.active = false;
      this.racerAI.syncRemotePlayers(roomState.players, this.mp.localId, true);
      this.hud.renderLobby(roomState, this.mp.localId, this.controlMode);
    } else if (this.state === 'racing' || this.state === 'countdown') {
      this.racerAI.syncRemotePlayers(roomState.players, this.mp.localId, false);
    }
  }

  async copyInviteLink() {
    if (!this.mp.roomCode) return;
    const base = window.location.origin + window.location.pathname;
    const link = `${base}?room=${this.mp.roomCode}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Skuter Dipo Multiplayer',
          text: `Gas balapan Skuter Dipo bareng! Kode Room: ${this.mp.roomCode}`,
          url: link
        });
        return;
      }
    } catch {}
    try {
      await navigator.clipboard.writeText(link);
      this.hud.showToast('LINK UNDANGAN DISALIN!', 1400);
    } catch {
      this.hud.showToast(`KODE: ${this.mp.roomCode}`, 2000);
    }
  }

  handleLobbyControlMode(mode) {
    this.controlMode = mode === 'touch' ? 'touch' : 'camera';
    this.hud.setControlModeUI(this.controlMode);
    if (this.mp.isActive) {
      this.hud.renderLobby(this.mp.roomState, this.mp.localId, this.controlMode);
    }
  }

  async calibrateFromLobby() {
    this.audio.unlock();
    try {
      await this.tracker.start(this.hud.el.camVideo);
      this.calibReturnState = 'lobby';
      this.state = 'calibrating';
      this.hud.showScreen('calibrating', this.controlMode);
      this.tracker.startCalibration(1800, () => {
        if (this.state === 'calibrating') this.finishCalibration();
      });
    } catch {
      this.hud.showToast('KAMERA TIDAK TERSEDIA', 1600);
      this.controlMode = 'touch';
      this.hud.renderLobby(this.mp.roomState, this.mp.localId, this.controlMode);
    }
  }

  async handleLobbyPrimaryAction() {
    this.audio.unlock();
    if (!this.mp.isActive) return;

    if (this.mp.isHost) {
      if (this.controlMode === 'camera' && !this.tracker.cameraReady) {
        try {
          await this.tracker.start(this.hud.el.camVideo);
        } catch {
          this.controlMode = 'touch';
          this.hud.setControlModeUI('touch');
          this.hud.showToast('KAMERA TIDAK ADA — PAKAI SENTUH', 1500);
        }
      }
      this.mp.hostStartRace();
    } else {
      const me = this.mp.getLocalPlayer();
      this.mp.setReady(!me?.ready);
    }
  }

  async _handleMpRaceStart(seed, roomState) {
    if (this.controlMode === 'camera' && !this.tracker.cameraReady) {
      try {
        await this.tracker.start(this.hud.el.camVideo);
      } catch {
        this.controlMode = 'touch';
        this.hud.setControlModeUI('touch');
        this.hud.showToast('KAMERA TIDAK ADA — PAKAI SENTUH', 1500);
      }
    }
    this._resetMultiplayerWorld(seed, roomState);
    this.hud.clearManualInput();
    this.state = 'countdown';
    this.countdownTimer = 2.85;
    this.lastCountdownStep = null;
    this.hud.showScreen('countdown', this.controlMode);
    this.requestWakeLock();
  }

  _handleReturnLobby(roomState) {
    this.releaseWakeLock();
    this.hud.clearManualInput();
    this.audio.updateEngine(0, false, false);
    this.state = 'lobby';
    this._handleRoomState(roomState);
    this.hud.showScreen('lobby', this.controlMode);
    this.hud.renderLobby(roomState, this.mp.localId, this.controlMode);
  }

  leaveRoomToMenu() {
    this.mp.leave();
    this.racerAI.clearRemotePlayers();
    this.returnToMenu();
  }

  finishCalibration() {
    this.tracker.cancelCalibration();
    if (!this.tracker.calibrated && this.tracker.faceDetected) {
      this.tracker.recenterNow();
    }
    if (this.calibReturnState === 'lobby' && this.mp.isActive) {
      this.state = 'lobby';
      this.hud.showScreen('lobby', this.controlMode);
      this.hud.renderLobby(this.mp.roomState, this.mp.localId, this.controlMode);
    } else if (this.calibReturnState === 'racing') {
      this.state = 'racing';
      this.hud.showScreen('racing', this.controlMode);
      this.requestWakeLock();
    } else {
      this.startRaceCountdown();
    }
  }

  switchToTouchFromCalibration() {
    this.tracker.cancelCalibration();
    this.tracker.stopCameraOnly();
    this.controlMode = 'touch';
    if (this.calibReturnState === 'lobby' && this.mp.isActive) {
      this.state = 'lobby';
      this.hud.showScreen('lobby', this.controlMode);
      this.hud.renderLobby(this.mp.roomState, this.mp.localId, this.controlMode);
    } else if (this.calibReturnState === 'racing') {
      this.state = 'racing';
      this.hud.showScreen('racing', this.controlMode);
    } else {
      this.startRaceCountdown();
    }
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
      } catch {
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
    this._resetSoloWorld();
    this.hud.clearManualInput();
    this.state = 'countdown';
    this.countdownTimer = 2.85;
    this.lastCountdownStep = null;
    this.hud.showScreen('countdown', this.controlMode);
    this.requestWakeLock();
  }

  handleReplay() {
    if (this.mp.isActive) {
      if (this.mp.isHost) this.mp.hostStartRace();
    } else {
      this.startRaceCountdown();
    }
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
    this.calibReturnState = 'racing';
    this.state = 'calibrating';
    this.hud.showScreen('calibrating', this.controlMode);
    this.tracker.startCalibration(1600, () => {
      if (this.state === 'calibrating') this.finishCalibration();
    });
  }

  returnToMenu() {
    this.releaseWakeLock();
    this.hud.clearManualInput();
    this.tracker.cancelCalibration();
    if (this.mp.isActive) {
      this.mp.leave();
      this.racerAI.clearRemotePlayers();
    }
    this.audio.updateEngine(0, false, false);
    this.state = 'menu';
    this._resetSoloWorld();
    this.hud.setSelectedPalette(this.playerPalette.id);
    this.hud.showScreen('menu', this.controlMode);
  }

  _buildLeaderboard() {
    const items = [
      {
        id: this.mp.localId || 'me',
        name: this._effectivePlayerName(),
        paletteId: this.playerPalette.id,
        color: this.playerPalette.body,
        z: this.physics.z,
        finished: this.physics.finished,
        finishTime: this.physics.finishTime,
        isMe: true
      }
    ];

    for (const c of this.racerAI.getActiveCompetitors()) {
      const standing = this.mp.standings.find((s) => s.id === c.id);
      items.push({
        id: c.id,
        name: c.name,
        color: c.body,
        z: c.z,
        finished: Boolean(standing || c.finished),
        finishTime: standing?.finishTime ?? c.finishTime ?? 0,
        isMe: false
      });
    }

    items.sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTime || 9999) - (b.finishTime || 9999);
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.z - a.z;
    });
    return items;
  }

  async requestWakeLock() {
    try {
      if ('wakeLock' in navigator && !this.wakeLock) {
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null;
        });
      }
    } catch {}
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

  _renderFrame(dt, timeSec) {
    this.renderer.render({
      state: this.state,
      dt,
      timeSec,
      physics: this.physics,
      playerPalette: this.playerPalette,
      playerName: this._effectivePlayerName(),
      track: this.track,
      racerAI: this.racerAI
    });
  }

  loop(nowMs) {
    requestAnimationFrame((t) => this.loop(t));
    const rawDtMs = nowMs - this.lastFrameMs;
    const dt = Math.min(0.05, Math.max(0.001, rawDtMs / 1000));
    this.lastFrameMs = nowMs;
    const timeSec = nowMs / 1000;

    // Watchdog FPS otomatis saat balapan
    if (
      this.state === 'racing' &&
      !this.lowPowerMode &&
      !this.autoLowPowerTriggered &&
      this.raceTimeSec > 1.5
    ) {
      const clampedMs = Math.min(100, Math.max(4, rawDtMs));
      this._avgFrameMs = this._avgFrameMs * 0.92 + clampedMs * 0.08;
      if (this._avgFrameMs > 30) {
        this._slowFrameSec += dt;
        if (this._slowFrameSec >= 2.5) {
          this.autoLowPowerTriggered = true;
          this.renderer.setLowPower(true);
          this.tracker.setLowPower(true);
          this.hud.showToast('MODE RINGAN AKTIF (OPTIMASI FPS)', 1800);
        }
      } else {
        this._slowFrameSec = Math.max(0, this._slowFrameSec - dt * 0.5);
      }
    }

    // Sensor kamera hanya diproses saat dibutuhkan; overlay 2D hanya saat kalibrasi
    const needsTracking =
      this.controlMode === 'camera' &&
      this.tracker.cameraReady &&
      (this.state === 'calibrating' || this.state === 'countdown' || this.state === 'racing');
    if (needsTracking) {
      this.tracker.update(nowMs);
      if (this.state === 'calibrating') {
        this.tracker.drawOverlay(this.hud.el.camOverlay);
      }
    }

    if (
      this.state === 'menu' ||
      this.state === 'mp-entry' ||
      this.state === 'lobby' ||
      this.state === 'calibrating'
    ) {
      if (this.state === 'calibrating') {
        this.hud.updateCalibrationUI({
          faceDetected: this.tracker.faceDetected,
          progress: this.tracker.calibProgress,
          steer: this.tracker.steer
        });
      }
      this._renderFrame(dt, timeSec);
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
      this.physics.lean = input.steer * 0.25;
      this.racerAI.update(dt, this.physics.z, 0, false);
      this.hud.updateHud({
        physics: this.physics,
        rank: this.racerAI.getRank(this.physics.z, false, 0),
        totalRacers: this.racerAI.getTotalRacers(),
        competitors: this.racerAI.getActiveCompetitors(),
        raceTimeSec: 0,
        steer: input.steer,
        faceDetected: this.tracker.faceDetected,
        isCameraMode: this.controlMode === 'camera'
      });

      if (this.countdownTimer <= 0) {
        this.hud.showCountdown('');
        this.state = 'racing';
      }
      this._renderFrame(dt, timeSec);
      return;
    }

    if (this.state === 'paused') {
      if (this.mp.isActive) {
        this.raceTimeSec += dt;
        this.racerAI.update(dt, this.physics.z, this.raceTimeSec, true);
      }
      this._renderFrame(dt, timeSec);
      return;
    }

    // State: racing / finished
    const isRacing = this.state === 'racing';
    if (isRacing || this.mp.isActive) {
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
        onCoin: () => this.audio.coin(),
        onNearMiss: () => {
          this.audio.nearMiss();
          this.hud.showToast('NEAR MISS! +NITRO', 950);
        },
        onNitroPad: () => {
          this.audio.nitroPad();
          this.renderer.burstNitroPad();
          this.hud.showToast('NITRO PAD!', 850);
        },
        onCrash: () => {
          this.audio.crash();
          this.renderer.burstCrash();
          this.renderer.addShake(0.6);
          this.hud.flashCrash();
          this.hud.showToast('TABRAKAN!', 850);
        },
        onFinish: () => {
          this.audio.finishFanfare();
          this.audio.updateEngine(0, false, false);
          this.releaseWakeLock();

          if (this.mp.isActive) {
            this.mp.sendFinish({
              finishTime: this.physics.finishTime,
              topSpeedKmh: this.physics.topSpeedKmh,
              nearMissCount: this.physics.nearMissCount,
              coins: this.physics.coins
            });
          }

          const finalRank = this.racerAI.getRank(
            this.physics.z,
            true,
            this.physics.finishTime
          );
          this.state = 'finished';
          this.hud.showFinishResults({
            rank: finalRank,
            finishTime: this.physics.finishTime,
            topSpeedKmh: this.physics.topSpeedKmh,
            nearMissCount: this.physics.nearMissCount,
            coins: this.physics.coins,
            isMultiplayer: this.mp.isActive,
            isHost: this.mp.isHost,
            leaderboard: this.mp.isActive ? this._buildLeaderboard() : []
          });
          this.hud.showScreen('finished', this.controlMode);
        }
      }
    });

    this.racerAI.update(dt, this.physics.z, this.raceTimeSec, isRacing || this.mp.isActive);

    if (this.mp.isActive && (isRacing || this.state === 'finished')) {
      const aiSnap = this.mp.isHost ? this.racerAI.getAISnapshot() : null;
      this.mp.sendTelemetry(
        nowMs,
        {
          z: this.physics.z,
          laneX: this.physics.laneX,
          speed: this.physics.speed,
          lean: this.physics.lean,
          steer: this.physics.steerInput,
          nitroActive: this.physics.nitroActive,
          braking: this.physics.braking,
          finished: this.physics.finished,
          finishTime: this.physics.finishTime
        },
        aiSnap
      );
    }

    this.audio.updateEngine(this.physics.speedRatio, this.physics.nitroActive, isRacing);

    if (isRacing) {
      this.hud.updateHud({
        physics: this.physics,
        rank: this.racerAI.getRank(this.physics.z, false, 0),
        totalRacers: this.racerAI.getTotalRacers(),
        competitors: this.racerAI.getActiveCompetitors(),
        raceTimeSec: this.raceTimeSec,
        steer: input.steer,
        faceDetected: this.tracker.faceDetected,
        isCameraMode: this.controlMode === 'camera'
      });
    } else if (this.state === 'finished' && this.mp.isActive) {
      this.hud.renderLeaderboard(this._buildLeaderboard());
    }

    this._renderFrame(dt, timeSec);
  }
}

new SkuterDipoApp();
