import * as THREE from 'three';
import { SCOOTER_PALETTES, createScooterRig, getPaletteById } from './ScooterMesh.js';
import { getTrackPoint, LANE_POSITIONS, RACE_LENGTH } from './TrackBuilder.js';

const AI_PRESETS = [
  { name: 'Raka', paletteId: 'mint', laneIdx: 0, startZ: 10.5, baseSpeed: 31.8 },
  { name: 'Dina', paletteId: 'mustard', laneIdx: 1, startZ: 13.0, baseSpeed: 33.4 },
  { name: 'Bima', paletteId: 'cobalt', laneIdx: 2, startZ: 13.0, baseSpeed: 32.7 },
  { name: 'Sari', paletteId: 'berry', laneIdx: 3, startZ: 10.5, baseSpeed: 34.1 },
  { name: 'Tito', paletteId: 'cream', laneIdx: 1, startZ: 7.5, baseSpeed: 31.2 }
];

const TRAFFIC_COLORS = [0x4f7cac, 0xe07a5f, 0x81b29a, 0xe9c46a, 0xd8dee9, 0xc8553d];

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

function createCarMesh(colorHex, isVan) {
  const g = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, isVan ? 4.9 : 4.4),
    new THREE.MeshBasicMaterial({ color: 0x160f0b, transparent: true, opacity: 0.36, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  g.add(shadow);

  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e2c3a, roughness: 0.15, metalness: 0.8 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.9 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

  const bodyH = isVan ? 1.15 : 0.72;
  const bodyL = isVan ? 4.3 : 3.9;
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.88, bodyH, bodyL), bodyMat);
  body.position.y = 0.36 + bodyH * 0.5;
  g.add(body);

  const cabinH = isVan ? 0.65 : 0.62;
  const cabinL = isVan ? 3.5 : 2.15;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, cabinH, cabinL), glassMat);
  cabin.position.set(0, 0.36 + bodyH + cabinH * 0.44, isVan ? -0.1 : -0.15);
  g.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, cabinL - 0.1), bodyMat);
  roof.position.set(0, 0.36 + bodyH + cabinH * 0.9, isVan ? -0.1 : -0.15);
  g.add(roof);

  [-0.62, 0.62].forEach((tx) => {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), tailMat);
    tl.position.set(tx, 0.76, -bodyL * 0.5 - 0.01);
    g.add(tl);
  });

  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  [
    [-0.94, 0.34, bodyL * 0.31],
    [0.94, 0.34, bodyL * 0.31],
    [-0.94, 0.34, -bodyL * 0.31],
    [0.94, 0.34, -bodyL * 0.31]
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, wy, wz);
    g.add(w);
  });

  g.userData.bodyMat = bodyMat;
  return g;
}

function createConeClusterMesh() {
  const g = new THREE.Group();
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xff6b2b, roughness: 0.48 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.5 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.85 });

  [-0.45, 0.45].forEach((cx, idx) => {
    const cg = new THREE.Group();
    cg.position.set(cx, 0, idx * 0.35 - 0.15);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.55), baseMat);
    base.position.y = 0.04;
    cg.add(base);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.78, 8), orangeMat);
    cone.position.y = 0.45;
    cg.add(cone);

    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.15, 0.15, 8), whiteMat);
    stripe.position.y = 0.5;
    cg.add(stripe);
    g.add(cg);
  });
  return g;
}

export class RacerAI {
  constructor(scene) {
    this.scene = scene;
    this.rivals = [];
    this.trafficSchedule = [];
    this.activeTraffic = [];
    this.carPool = [];
    this.vanPool = [];
    this.conePool = [];
    this.remotePlayers = new Map(); // peerId -> remote racer state + rig
    this.mode = 'solo'; // 'solo' | 'multiplayer'
    this.isHostAuthority = true;

    this._initRivals();
    this._initTrafficPools();
  }

  _initRivals() {
    this.rivals = AI_PRESETS.map((p, idx) => {
      const pal = getPaletteById(p.paletteId);
      const rig = createScooterRig(pal.body, pal.accent, pal.helmet);
      rig.setLabel(p.name, pal.body);
      this.scene.add(rig.group);
      return {
        id: `ai-${idx}`,
        name: p.name,
        body: pal.body,
        paletteId: pal.id,
        slot: idx,
        rig,
        active: true,
        isAI: true,
        z: p.startZ,
        laneX: LANE_POSITIONS[p.laneIdx],
        targetLaneX: LANE_POSITIONS[p.laneIdx],
        speed: 0,
        baseSpeed: p.baseSpeed,
        lean: 0,
        laneCooldown: 1 + idx * 0.3,
        finished: false,
        finishTime: null,
        startZ: p.startZ,
        startLane: LANE_POSITIONS[p.laneIdx],
        // Target untuk interpolasi Guest di multiplayer
        netTargetZ: p.startZ,
        netTargetLaneX: LANE_POSITIONS[p.laneIdx],
        netTargetSpeed: 0,
        netTargetLean: 0
      };
    });
  }

  _initTrafficPools() {
    // Visual pool tetap: 8 sedan + 4 van + 4 kelompok cone (60 FPS di HP)
    for (let i = 0; i < 8; i++) {
      const mesh = createCarMesh(TRAFFIC_COLORS[i % TRAFFIC_COLORS.length], false);
      mesh.visible = false;
      this.scene.add(mesh);
      this.carPool.push(mesh);
    }
    for (let i = 0; i < 4; i++) {
      const mesh = createCarMesh(TRAFFIC_COLORS[(i + 2) % TRAFFIC_COLORS.length], true);
      mesh.visible = false;
      this.scene.add(mesh);
      this.vanPool.push(mesh);
    }
    for (let i = 0; i < 4; i++) {
      const mesh = createConeClusterMesh();
      mesh.visible = false;
      this.scene.add(mesh);
      this.conePool.push(mesh);
    }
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

      // Pastikan posisi aman dan tidak membuat tembok 4 jalur
      const speed = isCone ? 0 : 10.5 + Math.floor(rand() * 4) * 2.1;
      this.trafficSchedule.push({
        id: id++,
        initialZ: zCursor,
        z: zCursor,
        laneX: LANE_POSITIONS[laneIdx],
        speed,
        isCone,
        isVan,
        colorIdx: Math.floor(rand() * TRAFFIC_COLORS.length),
        halfW: isCone ? 0.85 : 1.05,
        halfL: isCone ? 0.75 : isVan ? 2.2 : 2.0,
        nearMissAwarded: false,
        hitCooldown: 0,
        active: true
      });

      zCursor += isCone ? 46 + rand() * 14 : 36 + rand() * 18;
    }
  }

  /**
   * Reset lintasan, traffic deterministik berbasis seed, dan daftar AI.
   * @param {Object} opts
   * @param {number} [opts.seed=20261227]
   * @param {'solo'|'multiplayer'} [opts.mode='solo']
   * @param {number[]} [opts.aiSlots=[]] slot 0..3 yg diisi AI saat multiplayer
   * @param {string[]} [opts.takenPaletteIds=[]] warna yg sudah dipakai pemain manusia
   * @param {boolean} [opts.isHostAuthority=true]
   */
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
        r.active = true;
        r.slot = i;
        r.z = r.startZ;
        r.laneX = r.startLane;
        r.targetLaneX = r.startLane;
        const preset = AI_PRESETS[i];
        const pal = getPaletteById(preset.paletteId);
        r.body = pal.body;
        r.paletteId = pal.id;
        r.rig.setColor(pal.body, pal.accent, pal.helmet);
        r.rig.setLabel(preset.name, pal.body);
      } else {
        if (i < aiSlots.length) {
          const gridSlot = aiSlots[i];
          r.active = true;
          r.slot = gridSlot;
          r.z = 6.0;
          r.laneX = LANE_POSITIONS[gridSlot];
          r.targetLaneX = LANE_POSITIONS[gridSlot];
          const pal = freePalettes[freeIdx % freePalettes.length] || SCOOTER_PALETTES[i % SCOOTER_PALETTES.length];
          freeIdx++;
          r.body = pal.body;
          r.paletteId = pal.id;
          r.rig.setColor(pal.body, pal.accent, pal.helmet);
          r.rig.setLabel(`AI ${AI_PRESETS[i].name}`, pal.body);
        } else {
          r.active = false;
        }
      }

      r.speed = 0;
      r.lean = 0;
      r.finished = false;
      r.finishTime = null;
      r.laneCooldown = 1.1 + i * 0.25;
      r.netTargetZ = r.z;
      r.netTargetLaneX = r.laneX;
      r.netTargetSpeed = 0;
      r.netTargetLean = 0;
      r.rig.group.visible = r.active;
      if (r.active) {
        this._placeScooter(r, 0.016);
      }
    }

    this._hideAllTrafficMeshes();
    this._syncTrafficVisuals(5.0, 0, 0.016);
  }

  _hideAllTrafficMeshes() {
    for (const m of this.carPool) m.visible = false;
    for (const m of this.vanPool) m.visible = false;
    for (const m of this.conePool) m.visible = false;
  }

  /**
   * Sinkronkan rig 3D pemain manusia jarak jauh sesuai daftar roomState.players.
   */
  syncRemotePlayers(playersList = [], localPlayerId = null, placeOnGrid = false) {
    const keepIds = new Set();

    for (const p of playersList) {
      if (p.id === localPlayerId) continue;
      keepIds.add(p.id);
      const pal = getPaletteById(p.paletteId);
      let entry = this.remotePlayers.get(p.id);

      if (!entry) {
        const rig = createScooterRig(pal.body, pal.accent, pal.helmet);
        rig.setLabel(p.name, pal.body);
        this.scene.add(rig.group);
        entry = {
          id: p.id,
          name: p.name,
          body: pal.body,
          paletteId: pal.id,
          slot: p.slot ?? 0,
          rig,
          isAI: false,
          z: 6.0,
          laneX: LANE_POSITIONS[p.slot ?? 0] ?? 0,
          speed: 0,
          lean: 0,
          steer: 0,
          nitroActive: false,
          braking: false,
          finished: false,
          finishTime: null,
          targetZ: 6.0,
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
        if (entry.paletteId !== pal.id) {
          entry.paletteId = pal.id;
          entry.body = pal.body;
          entry.rig.setColor(pal.body, pal.accent, pal.helmet);
        }
        entry.rig.setLabel(p.name, pal.body);
      }

      if (placeOnGrid) {
        entry.z = 6.0;
        entry.laneX = LANE_POSITIONS[entry.slot] ?? 0;
        entry.targetZ = 6.0;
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
        this._placeRemote(entry, 0.016);
      }
      entry.rig.group.visible = entry.connected;
    }

    // Bersihkan pemain yang keluar room
    for (const [id, entry] of this.remotePlayers.entries()) {
      if (!keepIds.has(id)) {
        this.scene.remove(entry.rig.group);
        entry.rig.disposeLabel?.();
        this.remotePlayers.delete(id);
      }
    }
  }

  clearRemotePlayers() {
    for (const [, entry] of this.remotePlayers.entries()) {
      this.scene.remove(entry.rig.group);
      entry.rig.disposeLabel?.();
    }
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
    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      r.rig.group.visible = r.active;
      if (r.active) this._placeScooter(r, 0.016);
    }
    this.remotePlayers.forEach((rp) => {
      if (rp.connected) {
        rp.rig.group.visible = true;
        this._placeRemote(rp, 0.016);
      }
    });
  }

  _syncTrafficVisuals(playerZ, raceTimeSec, dt) {
    this.activeTraffic = [];
    let carIdx = 0;
    let vanIdx = 0;
    let coneIdx = 0;

    for (let i = 0; i < this.trafficSchedule.length; i++) {
      const t = this.trafficSchedule[i];
      if (t.hitCooldown > 0) t.hitCooldown = Math.max(0, t.hitCooldown - dt);
      t.z = t.initialZ + t.speed * raceTimeSec;

      if (t.z >= RACE_LENGTH - 35) continue;
      const dist = t.z - playerZ;
      if (dist < -26 || dist > 235) continue;

      this.activeTraffic.push(t);

      let mesh = null;
      if (t.isCone) {
        if (coneIdx < this.conePool.length) mesh = this.conePool[coneIdx++];
      } else if (t.isVan) {
        if (vanIdx < this.vanPool.length) {
          mesh = this.vanPool[vanIdx++];
          mesh.userData.bodyMat?.color.setHex(TRAFFIC_COLORS[t.colorIdx]);
        }
      } else {
        if (carIdx < this.carPool.length) {
          mesh = this.carPool[carIdx++];
          mesh.userData.bodyMat?.color.setHex(TRAFFIC_COLORS[t.colorIdx]);
        }
      }

      if (mesh) {
        const pt = getTrackPoint(t.z);
        mesh.position.set(pt.x + t.laneX, pt.y, t.z);
        mesh.rotation.y = Math.atan(pt.dx);
        mesh.rotation.x = -Math.atan(pt.dy) * 0.65;
        mesh.visible = true;
      }
    }

    for (; carIdx < this.carPool.length; carIdx++) this.carPool[carIdx].visible = false;
    for (; vanIdx < this.vanPool.length; vanIdx++) this.vanPool[vanIdx].visible = false;
    for (; coneIdx < this.conePool.length; coneIdx++) this.conePool[coneIdx].visible = false;
  }

  update(dt, playerZ, raceTimeSec, isRacing) {
    // 1. Update traffic deterministik tersinkron
    this._syncTrafficVisuals(playerZ, isRacing ? raceTimeSec : 0, dt);

    // 2. Update AI scooters
    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      if (!r.active) {
        r.rig.group.visible = false;
        continue;
      }
      r.rig.group.visible = true;

      if (!isRacing) {
        this._placeScooter(r, dt);
        continue;
      }

      if (this.mode === 'multiplayer' && !this.isHostAuthority) {
        // Guest melakukan interpolasi mulus snapshot AI dari Host
        const alpha = 1 - Math.exp(-10 * dt);
        r.z += (r.netTargetZ - r.z) * alpha;
        r.laneX += (r.netTargetLaneX - r.laneX) * alpha;
        r.speed += (r.netTargetSpeed - r.speed) * alpha;
        r.lean += (r.netTargetLean - r.lean) * alpha;
        this._placeScooter(r, dt);
        continue;
      }

      const gap = playerZ - r.z;
      const rubberBand = this.mode === 'solo' ? Math.max(-3.6, Math.min(4.6, gap * 0.04)) : 0;
      let targetSpeed = r.baseSpeed + rubberBand;
      if (r.finished) targetSpeed = 16;

      r.speed += (targetSpeed - r.speed) * (1 - Math.exp(-2.1 * dt));
      r.z += r.speed * dt;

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
      // Menghadap +Z: pindah ke kanan layar (-X) berarti lateralSpeed < 0 -> lean > 0
      const targetLean = (-lateralSpeed / 5.5) * 0.34;
      r.lean += (targetLean - r.lean) * (1 - Math.exp(-8 * dt));

      this._placeScooter(r, dt);
    }

    // 3. Interpolasi halus pemain manusia jarak jauh
    this.updateRemotePlayers(dt);
  }

  updateRemotePlayers(dt) {
    const nowMs = performance.now();
    const alpha = 1 - Math.exp(-11 * dt);
    this.remotePlayers.forEach((rp) => {
      if (!rp.connected) {
        rp.rig.group.visible = false;
        return;
      }
      rp.rig.group.visible = true;
      const extrapSec = Math.min(0.15, Math.max(0, (nowMs - rp.recvTimeMs) / 1000));
      const predictedZ = rp.targetZ + rp.targetSpeed * extrapSec * 0.65;
      rp.z += (predictedZ - rp.z) * alpha;
      rp.laneX += (rp.targetLaneX - rp.laneX) * alpha;
      rp.speed += (rp.targetSpeed - rp.speed) * alpha;
      rp.lean += (rp.targetLean - rp.lean) * alpha;
      rp.steer += (rp.targetSteer - rp.steer) * alpha;
      this._placeRemote(rp, dt);
    });
  }

  _placeScooter(r, dt) {
    const pt = getTrackPoint(r.z);
    r.rig.group.position.set(pt.x + r.laneX, pt.y, r.z);
    r.rig.group.rotation.y = Math.atan(pt.dx);
    r.rig.group.rotation.x = -Math.atan(pt.dy) * 0.65;
    r.rig.updateVisuals({
      speed: r.speed,
      steer: r.lean * 2.2,
      lean: r.lean,
      tuck: r.speed > 34,
      braking: false,
      nitroActive: r.speed > 37,
      dt
    });
  }

  _placeRemote(rp, dt) {
    const pt = getTrackPoint(rp.z);
    rp.rig.group.position.set(pt.x + rp.laneX, pt.y, rp.z);
    rp.rig.group.rotation.y = Math.atan(pt.dx) - rp.steer * 0.08;
    rp.rig.group.rotation.x = -Math.atan(pt.dy) * 0.65;
    rp.rig.updateVisuals({
      speed: rp.speed,
      steer: rp.steer,
      lean: rp.lean,
      tuck: rp.nitroActive || rp.speed > 36,
      braking: rp.braking,
      nitroActive: rp.nitroActive,
      dt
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
