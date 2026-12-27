import { Peer } from 'peerjs';
import { SCOOTER_PALETTES } from '../game/ScooterMesh.js';

const PEER_PREFIX = 'skuter-dipo-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' }
];

function generateRoomCode() {
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

function sanitizeName(name) {
  const cleaned = String(name || '').trim().slice(0, 14);
  return cleaned || 'Pembalap';
}

/**
 * Pengelola multiplayer 4-pemain P2P menggunakan PeerJS (WebRTC DataChannel).
 * Terpisah agar suatu saat mudah diganti ke relay server WebSocket tanpa mengubah game loop.
 */
export class MultiplayerManager {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.peer = null;
    this.role = null; // 'host' | 'guest' | null
    this.localId = null;
    this.roomCode = null;
    this.roomState = null;
    this.conns = new Map(); // Host: peerId -> DataConnection
    this.hostConn = null; // Guest: DataConnection ke Host
    this.standings = [];
    this.lastSendMs = 0;
  }

  get isActive() {
    return Boolean(this.role && this.roomState);
  }

  get isHost() {
    return this.role === 'host';
  }

  _firstFreePalette(preferredId, excludeId = null) {
    const taken = new Set();
    if (this.roomState && this.roomState.players) {
      for (const p of this.roomState.players) {
        if (excludeId && p.id === excludeId) continue;
        taken.add(p.paletteId);
      }
    }
    if (preferredId && !taken.has(preferredId) && SCOOTER_PALETTES.some((p) => p.id === preferredId)) {
      return preferredId;
    }
    const free = SCOOTER_PALETTES.find((p) => !taken.has(p.id));
    return free ? free.id : SCOOTER_PALETTES[0].id;
  }

  _lowestFreeSlot() {
    const used = new Set((this.roomState?.players || []).map((p) => p.slot));
    for (let s = 0; s < 4; s++) {
      if (!used.has(s)) return s;
    }
    return -1;
  }

  async createRoom({ name, paletteId, fillAI = true }) {
    this.leave();
    const safeName = sanitizeName(name);
    let lastErr = null;

    for (let attempt = 0; attempt < 3; attempt++) {
      const code = generateRoomCode();
      const peerId = `${PEER_PREFIX}${code}`;

      try {
        const peer = await this._openPeer(peerId);
        this.peer = peer;
        this.role = 'host';
        this.localId = peerId;
        this.roomCode = code;
        const pickedPalette = this._firstFreePalette(paletteId);

        this.roomState = {
          code,
          maxPlayers: 4,
          fillAI: Boolean(fillAI),
          phase: 'lobby',
          players: [
            {
              id: peerId,
              name: safeName,
              paletteId: pickedPalette,
              slot: 0,
              isHost: true,
              ready: true,
              connected: true,
              finished: false,
              finishTime: null,
              z: 6
            }
          ]
        };
        this.standings = [];

        peer.on('connection', (conn) => this._handleIncomingConn(conn));
        peer.on('error', (err) => {
          console.warn('PeerJS host error:', err);
          if (err?.type === 'network' || err?.type === 'server-error' || err?.type === 'socket-error') {
            this.cb.onError?.('Koneksi ke server sinyal terputus. Coba ulangi.');
          }
        });

        this.cb.onRoomState?.(this._cloneRoomState());
        return this._cloneRoomState();
      } catch (err) {
        lastErr = err;
        if (err?.type !== 'unavailable-id') break;
      }
    }

    throw new Error(
      lastErr?.message || 'Gagal membuat room multiplayer. Periksa koneksi internet dan coba lagi.'
    );
  }

  async joinRoom({ code, name, paletteId }) {
    this.leave();
    const cleanCode = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (cleanCode.length !== 4) {
      throw new Error('Kode room harus 4 karakter (contoh: K7M2).');
    }

    const hostPeerId = `${PEER_PREFIX}${cleanCode}`;
    const safeName = sanitizeName(name);
    const peer = await this._openPeer(undefined);
    this.peer = peer;
    this.role = 'guest';
    this.localId = peer.id;
    this.roomCode = cleanCode;

    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.leave();
          reject(
            new Error(
              'Tidak bisa terhubung ke room. Pastikan kode benar atau coba jaringan Wi-Fi yang sama.'
            )
          );
        }
      }, 12000);

      const fail = (msg) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.leave();
        reject(new Error(msg));
      };

      peer.on('error', (err) => {
        console.warn('PeerJS guest error:', err);
        if (err?.type === 'peer-unavailable') {
          fail(`Room "${cleanCode}" tidak ditemukan atau Host sudah keluar.`);
        } else if (!settled) {
          fail('Gagal terhubung ke Host. Pastikan koneksi stabil atau pakai Wi-Fi yang sama.');
        }
      });

      const conn = peer.connect(hostPeerId, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        conn.send({
          t: 'join',
          name: safeName,
          paletteId
        });
      });

      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.t === 'room_full') {
          fail(msg.msg || 'Room sudah penuh (maks 4 pemain).');
          return;
        }
        if (msg.t === 'room_state' && !settled) {
          settled = true;
          clearTimeout(timer);
          this.roomState = msg.state;
          this.cb.onRoomState?.(this._cloneRoomState());
          resolve(this._cloneRoomState());
          return;
        }
        this._handleGuestMessage(msg);
      });

      conn.on('close', () => {
        if (!settled) {
          fail('Koneksi ke Host ditutup.');
        } else {
          this.cb.onHostDisconnected?.();
        }
      });

      conn.on('error', () => {
        fail('Koneksi WebRTC ke Host gagal.');
      });
    });
  }

  _openPeer(id) {
    return new Promise((resolve, reject) => {
      const peer = id
        ? new Peer(id, { config: { iceServers: ICE_SERVERS } })
        : new Peer({ config: { iceServers: ICE_SERVERS } });

      let opened = false;
      const timer = setTimeout(() => {
        if (!opened) {
          peer.destroy();
          reject(new Error('Server sinyal WebRTC tidak merespons (timeout).'));
        }
      }, 10000);

      peer.on('open', () => {
        opened = true;
        clearTimeout(timer);
        resolve(peer);
      });

      peer.on('error', (err) => {
        if (!opened) {
          clearTimeout(timer);
          peer.destroy();
          reject(err);
        }
      });
    });
  }

  _handleIncomingConn(conn) {
    const peerId = conn.peer;

    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object' || !this.roomState) return;

      if (msg.t === 'join') {
        if (this.roomState.phase !== 'lobby') {
          conn.send({ t: 'room_full', msg: 'Balapan sudah dimulai. Tunggu ronde selesai.' });
          setTimeout(() => conn.close(), 300);
          return;
        }
        if (this.roomState.players.length >= 4) {
          conn.send({ t: 'room_full', msg: 'Room sudah penuh (maks 4 pemain).' });
          setTimeout(() => conn.close(), 300);
          return;
        }

        const slot = this._lowestFreeSlot();
        const assignedPalette = this._firstFreePalette(msg.paletteId);
        const existing = this.roomState.players.find((p) => p.id === peerId);
        if (!existing) {
          this.roomState.players.push({
            id: peerId,
            name: sanitizeName(msg.name),
            paletteId: assignedPalette,
            slot,
            isHost: false,
            ready: false,
            connected: true,
            finished: false,
            finishTime: null,
            z: 6
          });
        }
        this.conns.set(peerId, conn);
        this._broadcastRoomState();
        return;
      }

      if (msg.t === 'select_color') {
        const player = this.roomState.players.find((p) => p.id === peerId);
        if (!player) return;
        const requested = msg.paletteId;
        const takenByOther = this.roomState.players.some(
          (p) => p.id !== peerId && p.paletteId === requested
        );
        if (takenByOther || !SCOOTER_PALETTES.some((p) => p.id === requested)) {
          conn.send({ t: 'color_taken', paletteId: requested });
          return;
        }
        player.paletteId = requested;
        this._broadcastRoomState();
        return;
      }

      if (msg.t === 'update_profile') {
        const player = this.roomState.players.find((p) => p.id === peerId);
        if (!player) return;
        player.name = sanitizeName(msg.name);
        this._broadcastRoomState();
        return;
      }

      if (msg.t === 'set_ready') {
        const player = this.roomState.players.find((p) => p.id === peerId);
        if (!player) return;
        player.ready = Boolean(msg.ready);
        this._broadcastRoomState();
        return;
      }

      if (msg.t === 'state') {
        const pkt = { ...msg, id: peerId };
        const player = this.roomState.players.find((p) => p.id === peerId);
        if (player) {
          player.z = pkt.z;
          if (pkt.f && !player.finished) {
            player.finished = true;
            player.finishTime = pkt.ft;
          }
        }
        this._relayExcept(peerId, pkt);
        this.cb.onRemoteState?.(peerId, pkt);
        return;
      }

      if (msg.t === 'finish') {
        this._recordFinish(peerId, msg);
      }
    });

    conn.on('close', () => {
      this.conns.delete(peerId);
      if (!this.roomState) return;
      if (this.roomState.phase === 'lobby') {
        this.roomState.players = this.roomState.players.filter((p) => p.id !== peerId);
      } else {
        const p = this.roomState.players.find((pl) => pl.id === peerId);
        if (p) p.connected = false;
      }
      this._broadcastRoomState();
    });
  }

  _handleGuestMessage(msg) {
    switch (msg.t) {
      case 'room_state':
        this.roomState = msg.state;
        this.cb.onRoomState?.(this._cloneRoomState());
        break;
      case 'color_taken':
        this.cb.onColorRejected?.(msg.paletteId);
        break;
      case 'start_race':
        this.roomState = msg.state;
        this.standings = [];
        this.cb.onRaceStart?.(msg.seed, this._cloneRoomState());
        break;
      case 'state':
        if (msg.id && msg.id !== this.localId) {
          this.cb.onRemoteState?.(msg.id, msg);
        }
        break;
      case 'ai_state':
        this.cb.onAIState?.(msg.ai);
        break;
      case 'standings':
        this.standings = msg.standings || [];
        this.cb.onStandings?.(this.standings);
        break;
      case 'return_lobby':
        this.roomState = msg.state;
        this.standings = [];
        this.cb.onReturnLobby?.(this._cloneRoomState());
        break;
    }
  }

  _recordFinish(peerId, data) {
    if (!this.roomState) return;
    const player = this.roomState.players.find((p) => p.id === peerId);
    if (!player) return;
    player.finished = true;
    player.finishTime = data.finishTime;

    const existingIdx = this.standings.findIndex((s) => s.id === peerId);
    const entry = {
      id: peerId,
      name: player.name,
      paletteId: player.paletteId,
      finishTime: data.finishTime,
      topSpeedKmh: data.topSpeedKmh,
      nearMissCount: data.nearMissCount,
      coins: data.coins,
      isAI: false
    };
    if (existingIdx >= 0) this.standings[existingIdx] = entry;
    else this.standings.push(entry);

    this.standings.sort((a, b) => a.finishTime - b.finishTime);
    const payload = { t: 'standings', standings: this.standings };
    this._broadcastAll(payload);
    this.cb.onStandings?.(this.standings);
  }

  requestColor(paletteId) {
    if (!this.isActive) return false;
    if (this.isHost) {
      const taken = this.roomState.players.some(
        (p) => p.id !== this.localId && p.paletteId === paletteId
      );
      if (taken) {
        this.cb.onColorRejected?.(paletteId);
        return false;
      }
      const me = this.roomState.players.find((p) => p.id === this.localId);
      if (me) me.paletteId = paletteId;
      this._broadcastRoomState();
      return true;
    }
    this.hostConn?.send({ t: 'select_color', paletteId });
    return true;
  }

  updateName(name) {
    if (!this.isActive) return;
    const safeName = sanitizeName(name);
    if (this.isHost) {
      const me = this.roomState.players.find((p) => p.id === this.localId);
      if (me) me.name = safeName;
      this._broadcastRoomState();
    } else {
      this.hostConn?.send({ t: 'update_profile', name: safeName });
    }
  }

  setReady(ready) {
    if (!this.isActive || this.isHost) return;
    this.hostConn?.send({ t: 'set_ready', ready: Boolean(ready) });
  }

  setFillAI(fillAI) {
    if (!this.isHost || !this.roomState) return;
    this.roomState.fillAI = Boolean(fillAI);
    this._broadcastRoomState();
  }

  hostStartRace() {
    if (!this.isHost || !this.roomState) return null;
    const seed = Math.floor(Math.random() * 1e9) + 1;
    this.roomState.phase = 'racing';
    this.standings = [];
    for (const p of this.roomState.players) {
      p.finished = false;
      p.finishTime = null;
      p.z = 6;
    }
    const payload = { t: 'start_race', seed, state: this._cloneRoomState() };
    this._broadcastAll(payload);
    this.cb.onRaceStart?.(seed, this._cloneRoomState());
    return seed;
  }

  hostReturnToLobby() {
    if (!this.isHost || !this.roomState) return;
    this.roomState.phase = 'lobby';
    this.standings = [];
    // Bersihkan pemain yang disconnect selama balapan
    this.roomState.players = this.roomState.players.filter((p) => p.connected !== false);
    for (const p of this.roomState.players) {
      p.ready = p.isHost;
      p.finished = false;
      p.finishTime = null;
      p.z = 6;
    }
    const payload = { t: 'return_lobby', state: this._cloneRoomState() };
    this._broadcastAll(payload);
    this.cb.onReturnLobby?.(this._cloneRoomState());
  }

  /**
   * Kirim telemetri posisi lokal pada ~20 Hz (50ms) agar hemat kuota & mulus.
   */
  sendTelemetry(nowMs, telemetry, aiSnapshot = null) {
    if (!this.isActive) return;
    if (nowMs - this.lastSendMs < 50) return;
    this.lastSendMs = nowMs;

    const pkt = {
      t: 'state',
      id: this.localId,
      z: Math.round(telemetry.z * 100) / 100,
      x: Math.round(telemetry.laneX * 100) / 100,
      v: Math.round(telemetry.speed * 10) / 10,
      l: Math.round(telemetry.lean * 100) / 100,
      st: Math.round(telemetry.steer * 100) / 100,
      n: telemetry.nitroActive ? 1 : 0,
      b: telemetry.braking ? 1 : 0,
      f: telemetry.finished ? 1 : 0,
      ft: telemetry.finished ? Math.round(telemetry.finishTime * 100) / 100 : 0
    };

    if (this.isHost) {
      const me = this.roomState.players.find((p) => p.id === this.localId);
      if (me) me.z = pkt.z;
      this._broadcastAll(pkt);
      if (aiSnapshot && aiSnapshot.length > 0) {
        this._broadcastAll({ t: 'ai_state', ai: aiSnapshot });
      }
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(pkt);
    }
  }

  sendFinish(data) {
    if (!this.isActive) return;
    if (this.isHost) {
      this._recordFinish(this.localId, data);
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({ t: 'finish', ...data });
    }
  }

  _broadcastRoomState() {
    this._broadcastAll({ t: 'room_state', state: this._cloneRoomState() });
    this.cb.onRoomState?.(this._cloneRoomState());
  }

  _broadcastAll(payload) {
    this.conns.forEach((conn) => {
      if (conn.open) conn.send(payload);
    });
  }

  _relayExcept(senderId, payload) {
    this.conns.forEach((conn, id) => {
      if (id !== senderId && conn.open) conn.send(payload);
    });
  }

  _cloneRoomState() {
    return this.roomState ? JSON.parse(JSON.stringify(this.roomState)) : null;
  }

  getLocalPlayer() {
    return this.roomState?.players?.find((p) => p.id === this.localId) || null;
  }

  leave() {
    this.conns.forEach((conn) => {
      try {
        conn.close();
      } catch {}
    });
    this.conns.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {}
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {}
      this.peer = null;
    }
    this.role = null;
    this.localId = null;
    this.roomCode = null;
    this.roomState = null;
    this.standings = [];
  }
}
