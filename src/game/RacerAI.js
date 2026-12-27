import { SCOOTER_PALETTES, getPaletteById } from './ScooterMesh.js';
import { LANE_POSITIONS, RACE_LENGTH } from './TrackBuilder.js';

const AI_PRESETS = [
  { name: 'Raka', paletteId: 'mint', laneIdx: 0, startZ: 10.0, baseSpeed: 31.8 },
  { name: 'Dina', paletteId: 'mustard', laneIdx: 2, startZ: 10.0, baseSpeed: 33.4 },
  { name: 'Bima', paletteId: 'cobalt', laneIdx: 3, startZ: 10.0, baseSpeed: 32.7 },
  { name: 'Sari', paletteId: 'berry', laneIdx: 0, startZ: 7.5, baseSpeed: 34.1 },
  { name: 'Tito', paletteId: 'cream', laneIdx: 2, startZ: 7.5, baseSpeed: 31.2 }
];

const TRAFFIC_COLORS = ['#4f7cac', '#e07a5f', '#81b29a', '#e9c46a', '#cbd5e1', '#c8553d'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pengelola data murni untuk 5 pembalap AI, pemain manusia multiplayer jarak jauh,
 * dan jadwal traffic deterministik berbasis seed (tanpa Three.js).
 */
export class RacerAI {
  constructor() {
    this.rivals = AI_PRESETS.map((p, idx) => {
      const pal = getPaletteById(p.paletteId);
      return {
        id: `ai-${idx}`,
        name: p.name,
        body: pal.body,
        paletteId: pal.id,
        slot: idx,
        active: true,
        isAI: true,
        z: p.startZ,
        laneX: LANE_POSITIONS[p.laneIdx],
        targetLaneX: LANE_POSITIONS[p.laneIdx],
        speed: 0,
        baseSpeed: p.baseSpeed,
        lean: 0,
        steer: 0,
        nitroActive: false,
        braking: false,
        laneCooldown: 1 + idx * 0.3,
        finished: false,
        finishTime: null,
        startZ: p.startZ,
        startLane: LANE_POSITIONS[p.laneIdx],
        netTargetZ: p.startZ,
        netTargetLaneX: LANE_POSITIONS[p.laneIdx],
        netTargetSpeed: 0,
        netTargetLean: 0
      };
    });

    this.trafficSchedule = [];
    this.activeTraffic = [];
    this.remotePlayers = new Map();
    this.mode = 'solo';
    this.isHostAuthority = true;
  }

  _generateTrafficSchedule(seed) {
    const rand = mulberry32(seed);
    this.trafficSchedule = [];
    let zCursor = 115;
    let id = 0;
    let prevLane = -1;

    while (zCursor < RACE_LENGTH - 110) {
      const rType = rand();
      const isCone = rType > 0.78;
      const isVan = !isCone && rType < 0.28;
      let laneIdx = Math.floor(rand() * 4);
      if (laneIdx === prevLane) laneIdx = (laneIdx + 1 + Math.floor(rand() * 3)) % 4;
      prevLane = laneIdx;

      const speed = isCone ? 0 : 10.5 + Math.floor(rand() * 4) * 2.1;
      this.trafficSchedule.push({
        id: id++,
        initialZ: zCursor,
        z: zCursor,
        laneX: LANE_POSITIONS[laneIdx],
        speed,
        isCone,
        isVan,
        color: TRAFFIC_COLORS[Math.floor(rand() * TRAFFIC_COLORS.length)],
        halfW: isCone ? 0.85 : 1.05,
        halfL: isCone ? 0.75 : isVan ? 2.2 : 2.0,
        nearMissAwarded: false,
        hitCooldown: 0,
        active: true
      });

      zCursor += isCone ? 46 + rand() * 14 : 36 + rand() * 18;
    }
  }

  reset({
    seed = 20261227,
    mode = 'solo',
    aiSlots = [],
    takenPaletteIds = [],
    isHostAuthority = true
  } = {}) {
    this.mode = mode;
    this.isHostAuthority = isHostAuthority;
    this._generateTrafficSchedule(seed);
    this.activeTraffic = [];

    const taken = new Set(takenPaletteIds);
    const freePalettes = SCOOTER_PALETTES.filter((p) => !taken.has(p.id));
    let freeIdx = 0;

    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      if (mode === 'solo') {
        const preset = AI_PRESETS[i];
        const pal = getPaletteById(preset.paletteId);
        r.active = true;
        r.slot = i;
        r.z = r.startZ;
        r.laneX = r.startLane;
        r.targetLaneX = r.startLane;
        r.body = pal.body;
        r.paletteId = pal.id;
        r.name = preset.name;
      } else if (i < aiSlots.length) {
        const gridSlot = aiSlots[i];
        const pal = freePalettes[freeIdx % freePalettes.length] || SCOOTER_PALETTES[i % SCOOTER_PALETTES.length];
        freeIdx++;
        r.active = true;
        r.slot = gridSlot;
        r.z = 10.0;
        r.laneX = LANE_POSITIONS[gridSlot];
        r.targetLaneX = LANE_POSITIONS[gridSlot];
        r.body = pal.body;
        r.paletteId = pal.id;
        r.name = `AI ${AI_PRESETS[i].name}`;
      } else {
        r.active = false;
      }

      r.speed = 0;
      r.lean = 0;
      r.steer = 0;
      r.nitroActive = false;
      r.finished = false;
      r.finishTime = null;
      r.laneCooldown = 1.1 + i * 0.25;
      r.netTargetZ = r.z;
      r.netTargetLaneX = r.laneX;
      r.netTargetSpeed = 0;
      r.netTargetLean = 0;
    }

    this._syncTrafficSlice(10.0, 0, 0.016);
  }

  syncRemotePlayers(playersList = [], localPlayerId = null, placeOnGrid = false) {
    const keepIds = new Set();

    for (const p of playersList) {
      if (p.id === localPlayerId) continue;
      keepIds.add(p.id);
      const pal = getPaletteById(p.paletteId);
      let entry = this.remotePlayers.get(p.id);

      if (!entry) {
        entry = {
          id: p.id,
          name: p.name,
          body: pal.body,
          paletteId: pal.id,
          slot: p.slot ?? 0,
          isAI: false,
          z: 10.0,
          laneX: LANE_POSITIONS[p.slot ?? 0] ?? 0,
          speed: 0,
          lean: 0,
          steer: 0,
          nitroActive: false,
          braking: false,
          finished: false,
          finishTime: null,
          targetZ: 10.0,
          targetLaneX: LANE_POSITIONS[p.slot ?? 0] ?? 0,
          targetSpeed: 0,
          targetLean: 0,
          targetSteer: 0,
          recvTimeMs: performance.now(),
          connected: p.connected !== false
        };
        this.remotePlayers.set(p.id, entry);
      } else {
        entry.name = p.name;
        entry.slot = p.slot ?? entry.slot;
        entry.connected = p.connected !== false;
        entry.paletteId = pal.id;
        entry.body = pal.body;
      }

      if (placeOnGrid) {
        entry.z = 10.0;
        entry.laneX = LANE_POSITIONS[entry.slot] ?? 0;
        entry.targetZ = 10.0;
        entry.targetLaneX = entry.laneX;
        entry.speed = 0;
        entry.targetSpeed = 0;
        entry.lean = 0;
        entry.targetLean = 0;
        entry.steer = 0;
        entry.targetSteer = 0;
        entry.nitroActive = false;
        entry.braking = false;
        entry.finished = false;
        entry.finishTime = null;
      }
    }

    for (const id of Array.from(this.remotePlayers.keys())) {
      if (!keepIds.has(id)) this.remotePlayers.delete(id);
    }
  }

  clearRemotePlayers() {
    this.remotePlayers.clear();
  }

  pushRemoteState(peerId, pkt) {
    const entry = this.remotePlayers.get(peerId);
    if (!entry) return;
    entry.targetZ = pkt.z;
    entry.targetLaneX = pkt.x;
    entry.targetSpeed = pkt.v;
    entry.targetLean = pkt.l;
    entry.targetSteer = pkt.st;
    entry.nitroActive = Boolean(pkt.n);
    entry.braking = Boolean(pkt.b);
    entry.finished = Boolean(pkt.f);
    if (entry.finished && pkt.ft > 0) entry.finishTime = pkt.ft;
    entry.recvTimeMs = performance.now();
  }

  getAISnapshot() {
    const out = [];
    for (const r of this.rivals) {
      if (!r.active) continue;
      out.push({
        s: r.slot,
        z: Math.round(r.z * 100) / 100,
        x: Math.round(r.laneX * 100) / 100,
        v: Math.round(r.speed * 10) / 10,
        l: Math.round(r.lean * 100) / 100,
        f: r.finished ? 1 : 0,
        ft: r.finished && r.finishTime ? Math.round(r.finishTime * 100) / 100 : 0
      });
    }
    return out;
  }

  applyAISnapshot(snapshotList) {
    if (!Array.isArray(snapshotList)) return;
    for (const item of snapshotList) {
      const r = this.rivals.find((rv) => rv.active && rv.slot === item.s);
      if (!r) continue;
      r.netTargetZ = item.z;
      r.netTargetLaneX = item.x;
      r.netTargetSpeed = item.v;
      r.netTargetLean = item.l;
      if (item.f) {
        r.finished = true;
        if (item.ft > 0) r.finishTime = item.ft;
      }
    }
  }

  updateIdle() {
    // Tidak perlu mutasi objek 3D
  }

  _syncTrafficSlice(playerZ, raceTimeSec, dt) {
    this.activeTraffic = [];
    for (let i = 0; i < this.trafficSchedule.length; i++) {
      const t = this.trafficSchedule[i];
      if (t.hitCooldown > 0) t.hitCooldown = Math.max(0, t.hitCooldown - dt);
      t.z = t.initialZ + t.speed * raceTimeSec;
      if (t.z >= RACE_LENGTH - 35) continue;
      const dist = t.z - playerZ;
      if (dist >= -26 && dist <= 235) {
        this.activeTraffic.push(t);
      }
    }
  }

  update(dt, playerZ, raceTimeSec, isRacing) {
    this._syncTrafficSlice(playerZ, isRacing ? raceTimeSec : 0, dt);

    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      if (!r.active || !isRacing) continue;

      if (this.mode === 'multiplayer' && !this.isHostAuthority) {
        const alpha = 1 - Math.exp(-10 * dt);
        r.z += (r.netTargetZ - r.z) * alpha;
        r.laneX += (r.netTargetLaneX - r.laneX) * alpha;
        r.speed += (r.netTargetSpeed - r.speed) * alpha;
        r.lean += (r.netTargetLean - r.lean) * alpha;
        r.nitroActive = r.speed > 37;
        continue;
      }

      const gap = playerZ - r.z;
      const rubberBand = this.mode === 'solo' ? Math.max(-3.6, Math.min(4.6, gap * 0.04)) : 0;
      let targetSpeed = r.baseSpeed + rubberBand;
      if (r.finished) targetSpeed = 16;

      r.speed += (targetSpeed - r.speed) * (1 - Math.exp(-2.1 * dt));
      r.z += r.speed * dt;
      r.nitroActive = r.speed > 37;

      if (!r.finished && r.z >= RACE_LENGTH) {
        r.finished = true;
        r.finishTime = raceTimeSec;
      }

      r.laneCooldown -= dt;
      let blockedAhead = false;
      for (let j = 0; j < this.activeTraffic.length; j++) {
        const t = this.activeTraffic[j];
        const dz = t.z - r.z;
        if (dz > 2 && dz < 36 && Math.abs(t.laneX - r.targetLaneX) < 1.9) {
          blockedAhead = true;
          break;
        }
      }

      if (blockedAhead || r.laneCooldown <= 0) {
        const safeLanes = LANE_POSITIONS.filter((lx) => {
          for (let j = 0; j < this.activeTraffic.length; j++) {
            const t = this.activeTraffic[j];
            const dz = t.z - r.z;
            if (dz > -4 && dz < 38 && Math.abs(t.laneX - lx) < 2.0) return false;
          }
          return true;
        });
        if (safeLanes.length > 0) {
          safeLanes.sort((a, b) => Math.abs(a - r.laneX) - Math.abs(b - r.laneX));
          r.targetLaneX = safeLanes[0];
        }
        r.laneCooldown = blockedAhead ? 0.65 : 2.2 + Math.random() * 2.4;
      }

      const dxLane = r.targetLaneX - r.laneX;
      const lateralSpeed = Math.max(-5.5, Math.min(5.5, dxLane * 3.8));
      r.laneX += lateralSpeed * dt;
      const targetLean = (lateralSpeed / 5.5) * 0.34;
      r.lean += (targetLean - r.lean) * (1 - Math.exp(-8 * dt));
    }

    this.updateRemotePlayers(dt);
  }

  updateRemotePlayers(dt) {
    const nowMs = performance.now();
    const alpha = 1 - Math.exp(-11 * dt);
    this.remotePlayers.forEach((rp) => {
      if (!rp.connected) return;
      const extrapSec = Math.min(0.15, Math.max(0, (nowMs - rp.recvTimeMs) / 1000));
      const predictedZ = rp.targetZ + rp.targetSpeed * extrapSec * 0.65;
      rp.z += (predictedZ - rp.z) * alpha;
      rp.laneX += (rp.targetLaneX - rp.laneX) * alpha;
      rp.speed += (rp.targetSpeed - rp.speed) * alpha;
      rp.lean += (rp.targetLean - rp.lean) * alpha;
      rp.steer += (rp.targetSteer - rp.steer) * alpha;
    });
  }

  getActiveCompetitors() {
    const list = [];
    for (const r of this.rivals) {
      if (r.active) {
        list.push({
          id: r.id,
          name: r.name,
          body: r.body,
          paletteId: r.paletteId,
          z: r.z,
          finished: r.finished,
          finishTime: r.finishTime,
          isAI: true
        });
      }
    }
    this.remotePlayers.forEach((rp) => {
      list.push({
        id: rp.id,
        name: rp.name,
        body: rp.body,
        paletteId: rp.paletteId,
        z: rp.z,
        finished: rp.finished,
        finishTime: rp.finishTime,
        isAI: false
      });
    });
    return list;
  }

  getTotalRacers() {
    return 1 + this.getActiveCompetitors().length;
  }

  getRank(playerZ, playerFinished = false, playerFinishTime = 0) {
    let rank = 1;
    const competitors = this.getActiveCompetitors();
    for (let i = 0; i < competitors.length; i++) {
      const c = competitors[i];
      if (playerFinished && c.finished) {
        if ((c.finishTime ?? Infinity) < playerFinishTime) rank++;
      } else if (c.finished && !playerFinished) {
        rank++;
      } else if (!c.finished && !playerFinished && c.z > playerZ) {
        rank++;
      }
    }
    return rank;
  }
}
