export const RACE_LENGTH = 2600;
export const ROAD_WIDTH = 13.0;
export const HALF_ROAD = ROAD_WIDTH / 2;
export const LANE_POSITIONS = [-4.5, -1.5, 1.5, 4.5];
export const MAX_LATERAL = 5.45;

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Fungsi jalur lintasan deterministik yang dipakai bersama oleh
 * renderer Pseudo-3D, AI, traffic, fisika, dan multiplayer.
 * Catatan koordinat: +X adalah kanan layar, -X adalah kiri layar (natural 2D).
 */
export function getTrackPoint(z) {
  const startFade = smoothstep(70, 260, z);
  const endFade = 1 - smoothstep(RACE_LENGTH - 220, RACE_LENGTH - 40, z);
  const mask = startFade * endFade;

  const xRaw =
    Math.sin(z * 0.0046) * 26 +
    Math.sin(z * 0.0098 + 1.1) * 11 +
    Math.cos(z * 0.0024) * 10 -
    10;
  const x = xRaw * mask;

  const yRaw = 1.6 + Math.sin(z * 0.0042 + 0.4) * 1.1 + Math.sin(z * 0.009) * 0.4;
  const y = yRaw * mask;

  const eps = 1.0;
  const z2 = z + eps;
  const m2 = smoothstep(70, 260, z2) * (1 - smoothstep(RACE_LENGTH - 220, RACE_LENGTH - 40, z2));
  const x2 =
    (Math.sin(z2 * 0.0046) * 26 +
      Math.sin(z2 * 0.0098 + 1.1) * 11 +
      Math.cos(z2 * 0.0024) * 10 -
      10) *
    m2;
  const y2 = (1.6 + Math.sin(z2 * 0.0042 + 0.4) * 1.1 + Math.sin(z2 * 0.009) * 0.4) * m2;

  const z0 = z - eps;
  const m0 = smoothstep(70, 260, z0) * (1 - smoothstep(RACE_LENGTH - 220, RACE_LENGTH - 40, z0));
  const x0 =
    (Math.sin(z0 * 0.0046) * 26 +
      Math.sin(z0 * 0.0098 + 1.1) * 11 +
      Math.cos(z0 * 0.0024) * 10 -
      10) *
    m0;

  const dx = (x2 - x) / eps;
  const dy = (y2 - y) / eps;
  const curvature = (x2 - 2 * x + x0) / (eps * eps);

  return { x, y, dx, dy, curvature };
}

/**
 * Data lintasan murni (tanpa Three.js): Nitro Pad, Koin Emas, Gapura, dan Properti Tepi Jalan.
 */
export class TrackBuilder {
  constructor() {
    this.gantries = [
      { z: 14, label: 'START', bg: '#ff6b2b', isFinish: false },
      { z: 500, label: '2100 M LAGI', bg: '#2a7d9b', isFinish: false },
      { z: 1300, label: 'TENGAH LINTASAN', bg: '#e08e26', isFinish: false },
      { z: 2100, label: '500 M TERAKHIR!', bg: '#d94f30', isFinish: false },
      { z: RACE_LENGTH, label: 'FINIS!', bg: '#1e242b', isFinish: true }
    ];

    this.props = [];
    this._buildProps();

    this.nitroPads = [];
    this.coins = [];
    this._buildPickups();
  }

  _buildProps() {
    const houseColors = ['#f6d8ae', '#e89b72', '#99c2b2', '#f2e4d8', '#de8f6e'];
    for (let z = 18; z < RACE_LENGTH + 180; z += 18) {
      const idx = Math.floor(z / 18);
      // Sisi kiri: pohon palem pesisir menghadap laut
      this.props.push({
        z,
        side: -1,
        offset: -HALF_ROAD - 2.6 - (idx % 3) * 1.4,
        type: 'palm',
        scale: 0.92 + (idx % 3) * 0.14,
        flip: idx % 2 === 0
      });

      // Sisi kanan: rumah tropis & pohon palem bergantian
      if (idx % 3 === 0) {
        this.props.push({
          z: z + 4,
          side: 1,
          offset: HALF_ROAD + 6.4,
          type: 'house',
          color: houseColors[idx % houseColors.length],
          scale: 0.95 + (idx % 2) * 0.12
        });
      } else {
        this.props.push({
          z: z + 6,
          side: 1,
          offset: HALF_ROAD + 3.0 + (idx % 2) * 1.8,
          type: 'palm',
          scale: 0.9 + (idx % 3) * 0.12,
          flip: idx % 2 === 1
        });
      }

      // Lampu jalan setiap 36m
      if (idx % 2 === 0) {
        const lampSide = idx % 4 === 0 ? -1 : 1;
        this.props.push({
          z: z + 9,
          side: lampSide,
          offset: lampSide * (HALF_ROAD + 1.15),
          type: 'lamp',
          scale: 1.0
        });
      }

      // Rambu chevron tikungan otomatis saat belokan cukup tajam
      if (idx % 2 === 1 && z > 100 && z < RACE_LENGTH - 120) {
        const pt = getTrackPoint(z);
        if (Math.abs(pt.curvature) > 0.00055) {
          const signSide = pt.curvature > 0 ? -1 : 1;
          this.props.push({
            z,
            side: signSide,
            offset: signSide * (HALF_ROAD + 1.55),
            type: 'chevron',
            dir: pt.curvature > 0 ? 1 : -1,
            scale: 1.0
          });
        }
      }
    }
  }

  _buildPickups() {
    for (let z = 140; z < RACE_LENGTH - 120; z += 145) {
      const lane = LANE_POSITIONS[(Math.floor(z / 145) * 3 + 1) % 4];
      this.nitroPads.push({ z, laneX: lane, cooldown: 0 });
    }

    for (let clusterZ = 95; clusterZ < RACE_LENGTH - 80; clusterZ += 110) {
      const lane = LANE_POSITIONS[(Math.floor(clusterZ / 110) + 2) % 4];
      for (let k = 0; k < 4; k++) {
        const cz = clusterZ + k * 5.2;
        this.coins.push({
          z: cz,
          laneX: lane,
          collected: false,
          // Kompatibilitas dengan PhysicsController
          mesh: { visible: true }
        });
      }
    }
  }

  resetPickups() {
    for (let i = 0; i < this.nitroPads.length; i++) {
      this.nitroPads[i].cooldown = 0;
    }
    for (let i = 0; i < this.coins.length; i++) {
      this.coins[i].collected = false;
      this.coins[i].mesh.visible = true;
    }
  }

  update() {
    // Pseudo-3D renderer membaca data langsung tanpa mutasi mesh Three.js
  }
}
