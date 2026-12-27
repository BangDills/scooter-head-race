import * as THREE from 'three';
import { createScooterRig } from './ScooterMesh.js';
import { getTrackPoint, LANE_POSITIONS, RACE_LENGTH } from './TrackBuilder.js';

const AI_PRESETS = [
  { name: 'Raka', body: '#2ec4b6', accent: '#ffffff', helmet: '#f4b942', laneIdx: 0, startZ: 10.5, baseSpeed: 31.8 },
  { name: 'Dina', body: '#f4b942', accent: '#1e242b', helmet: '#ff5a36', laneIdx: 1, startZ: 13.0, baseSpeed: 33.4 },
  { name: 'Bima', body: '#2b6cb0', accent: '#e6f4ff', helmet: '#f6ad55', laneIdx: 2, startZ: 13.0, baseSpeed: 32.7 },
  { name: 'Sari', body: '#e76f51', accent: '#fff4e6', helmet: '#2a9d8f', laneIdx: 3, startZ: 10.5, baseSpeed: 34.1 },
  { name: 'Tito', body: '#f4efe6', accent: '#3d5a80', helmet: '#e04f26', laneIdx: 1, startZ: 7.5, baseSpeed: 31.2 }
];

const TRAFFIC_COLORS = [0x4f7cac, 0xe07a5f, 0x81b29a, 0xe9c46a, 0xd8dee9, 0xc8553d];

function createCarMesh(colorHex, isVan) {
  const g = new THREE.Group();

  // Blob shadow sederhana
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

  // Lampu belakang merah (jelas terlihat saat mendekat)
  [-0.62, 0.62].forEach((tx) => {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), tailMat);
    tl.position.set(tx, 0.76, -bodyL * 0.5 - 0.01);
    g.add(tl);
  });

  // Roda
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
    this.traffic = [];
    this._initRivals();
    this._initTrafficPool();
  }

  _initRivals() {
    this.rivals = AI_PRESETS.map((p) => {
      const rig = createScooterRig(p.body, p.accent, p.helmet);
      this.scene.add(rig.group);
      return {
        name: p.name,
        body: p.body,
        rig,
        z: p.startZ,
        laneX: LANE_POSITIONS[p.laneIdx],
        targetLaneX: LANE_POSITIONS[p.laneIdx],
        speed: 0,
        baseSpeed: p.baseSpeed,
        lean: 0,
        laneCooldown: 1 + Math.random() * 2,
        finished: false,
        finishTime: null,
        startZ: p.startZ,
        startLane: LANE_POSITIONS[p.laneIdx]
      };
    });
  }

  _initTrafficPool() {
    // Pool 12 rintangan (9 mobil/van + 3 kelompok traffic cone)
    for (let i = 0; i < 12; i++) {
      const isCone = i >= 9;
      const isVan = i % 3 === 0;
      const mesh = isCone
        ? createConeClusterMesh()
        : createCarMesh(TRAFFIC_COLORS[i % TRAFFIC_COLORS.length], isVan);
      this.scene.add(mesh);
      this.traffic.push({
        id: i,
        mesh,
        isCone,
        speed: isCone ? 0 : 12 + (i % 4) * 2.2,
        z: -50,
        laneX: 0,
        halfW: isCone ? 0.85 : 1.05,
        halfL: isCone ? 0.75 : isVan ? 2.2 : 2.0,
        nearMissAwarded: false,
        hitCooldown: 0,
        active: false
      });
    }
  }

  reset() {
    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      r.z = r.startZ;
      r.laneX = r.startLane;
      r.targetLaneX = r.startLane;
      r.speed = 0;
      r.lean = 0;
      r.finished = false;
      r.finishTime = null;
      r.laneCooldown = 1.2 + Math.random() * 1.5;
      this._placeScooter(r, 0.016);
    }

    // Sebar traffic awal dengan aman — selalu sisakan minimal 2 jalur kosong per baris Z
    let zCursor = 120;
    for (let i = 0; i < this.traffic.length; i++) {
      const t = this.traffic[i];
      t.active = true;
      t.nearMissAwarded = false;
      t.hitCooldown = 0;
      t.z = zCursor;
      const laneIdx = (i * 3 + Math.floor(Math.random() * 2)) % 4;
      t.laneX = LANE_POSITIONS[laneIdx];
      this._placeTraffic(t);
      zCursor += t.isCone ? 48 : 34 + (i % 3) * 14;
    }
  }

  updateIdle() {
    for (let i = 0; i < this.rivals.length; i++) {
      this._placeScooter(this.rivals[i], 0.016);
    }
  }

  update(dt, playerZ, raceTimeSec, isRacing) {
    // 1. Update traffic pool & recycle jauh di belakang pemain
    let maxTrafficZ = playerZ + 110;
    for (let i = 0; i < this.traffic.length; i++) {
      if (this.traffic[i].z > maxTrafficZ) maxTrafficZ = this.traffic[i].z;
    }

    for (let i = 0; i < this.traffic.length; i++) {
      const t = this.traffic[i];
      if (!t.active) continue;
      if (isRacing) {
        t.z += t.speed * dt;
      }
      if (t.hitCooldown > 0) t.hitCooldown -= dt;

      // Daur ulang jika sudah dilewati pemain & masih jauh dari garis finis
      if (t.z < playerZ - 26) {
        const nextZ = Math.max(playerZ + 160, maxTrafficZ + 28 + Math.random() * 24);
        if (nextZ < RACE_LENGTH - 90) {
          t.z = nextZ;
          maxTrafficZ = nextZ;
          t.nearMissAwarded = false;
          t.hitCooldown = 0;

          // Pilih jalur aman: jangan blokir semua jalur jika ada traffic dekat
          const occupiedNear = new Set();
          for (let j = 0; j < this.traffic.length; j++) {
            if (j === i) continue;
            if (Math.abs(this.traffic[j].z - t.z) < 22) {
              occupiedNear.add(Math.round(this.traffic[j].laneX));
            }
          }
          const candidates = LANE_POSITIONS.filter((lx) => !occupiedNear.has(Math.round(lx)));
          // Pastikan selalu tersisa minimal 2 jalur kosong
          if (occupiedNear.size >= 2 && candidates.length > 0) {
            t.z += 22;
          }
          const pool = candidates.length > 0 ? candidates : LANE_POSITIONS;
          t.laneX = pool[Math.floor(Math.random() * pool.length)];
        } else {
          t.active = false;
          t.mesh.visible = false;
          continue;
        }
      }

      t.mesh.visible = t.z < RACE_LENGTH - 40 && Math.abs(t.z - playerZ) < 240;
      if (t.mesh.visible) {
        this._placeTraffic(t);
      }
    }

    // 2. Update 5 pembalap AI dengan rubber-banding lembut & hindar traffic
    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      if (!isRacing) {
        this._placeScooter(r, dt);
        continue;
      }

      const gap = playerZ - r.z; // positif jika pemain di depan AI
      const rubberBand = Math.max(-3.6, Math.min(4.6, gap * 0.04));
      let targetSpeed = r.baseSpeed + rubberBand;
      if (r.finished) targetSpeed = 16;

      r.speed += (targetSpeed - r.speed) * (1 - Math.exp(-2.1 * dt));
      r.z += r.speed * dt;

      if (!r.finished && r.z >= RACE_LENGTH) {
        r.finished = true;
        r.finishTime = raceTimeSec;
      }

      // Cek rintangan di depan -> pindah jalur mulus
      r.laneCooldown -= dt;
      let blockedAhead = false;
      for (let j = 0; j < this.traffic.length; j++) {
        const t = this.traffic[j];
        if (!t.active) continue;
        const dz = t.z - r.z;
        if (dz > 2 && dz < 36 && Math.abs(t.laneX - r.targetLaneX) < 1.9) {
          blockedAhead = true;
          break;
        }
      }

      if (blockedAhead || r.laneCooldown <= 0) {
        const safeLanes = LANE_POSITIONS.filter((lx) => {
          for (let j = 0; j < this.traffic.length; j++) {
            const t = this.traffic[j];
            if (!t.active) continue;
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

  _placeTraffic(t) {
    const pt = getTrackPoint(t.z);
    t.mesh.position.set(pt.x + t.laneX, pt.y, t.z);
    t.mesh.rotation.y = Math.atan(pt.dx);
    t.mesh.rotation.x = -Math.atan(pt.dy) * 0.65;
  }

  getRank(playerZ) {
    let rank = 1;
    for (let i = 0; i < this.rivals.length; i++) {
      if (this.rivals[i].z > playerZ) rank++;
    }
    return rank;
  }
}
