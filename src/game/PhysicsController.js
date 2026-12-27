import { getTrackPoint, MAX_LATERAL, RACE_LENGTH } from './TrackBuilder.js';

const SPEED_TO_KMH = 3.4;

/**
 * Fisika arcade responsif untuk skuter: auto-gas mulus, miring/leaning,
 * dorongan sentrifugal di tikungan, Nitro/Tuck-in, near-miss, dan tabrakan.
 */
export class PhysicsController {
  constructor() {
    this.reset();
  }

  reset(startLaneX = 0.0, startZ = 5.0) {
    this.z = startZ;
    this.laneX = startLaneX;
    this.speed = 0.0; // m/s
    this.nitro = 45.0; // Mulai dengan cukup nitro untuk langsung dicoba
    this.steerInput = 0;
    this.lean = 0;
    this.tucking = false;
    this.braking = false;
    this.nitroActive = false;
    this.invulnTimer = 0;
    this.hitSlowTimer = 0;
    this.nearMissCount = 0;
    this.coins = 0;
    this.topSpeedKmh = 0;
    this.finished = false;
    this.finishTime = 0;
    this.worldPos = { x: 0, y: 0, z: startZ, yaw: 0, pitch: 0 };
    this._syncWorldPos();
  }

  get speedKmh() {
    return Math.round(this.speed * SPEED_TO_KMH);
  }

  get speedRatio() {
    return Math.min(1, this.speed / 46);
  }

  update({
    dt,
    raceTimeSec,
    steer,
    tuck,
    brake,
    faceLostSlowdown,
    trackBuilder,
    racerAI,
    events
  }) {
    if (this.finished) {
      // Melambat anggun setelah melewati garis finis
      this.speed += (14 - this.speed) * (1 - Math.exp(-1.5 * dt));
      this.z += this.speed * dt;
      this.steerInput *= 0.9;
      this.lean *= 0.9;
      this.nitroActive = false;
      this._syncWorldPos();
      return;
    }

    this.steerInput = Math.max(-1, Math.min(1, steer));
    this.tucking = Boolean(tuck) && !brake;
    this.braking = Boolean(brake);

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.hitSlowTimer > 0) this.hitSlowTimer = Math.max(0, this.hitSlowTimer - dt);

    // Nitro aktif jika pemain nunduk/tekan turbo & meteran mencukupi
    if (this.tucking && this.nitro > 2 && !faceLostSlowdown) {
      this.nitroActive = true;
      this.nitro = Math.max(0, this.nitro - 26 * dt);
    } else {
      this.nitroActive = false;
      // Isi ulang nitro pasif pelan saat melaju kencang
      this.nitro = Math.min(100, this.nitro + 3.2 * dt);
    }

    // Kecepatan target arcade
    let targetSpeed = 33.8; // ~115 km/h auto-gas
    if (faceLostSlowdown) {
      targetSpeed = 16.0; // Melambat aman bila wajah keluar frame kamera
    } else if (this.braking) {
      targetSpeed = 12.5;
    } else if (this.nitroActive) {
      targetSpeed = 48.0; // ~163 km/h turbo!
    } else if (this.tucking) {
      targetSpeed = 37.8; // Bonus aerodinamis tuck-in ringan
    }
    if (this.hitSlowTimer > 0) {
      targetSpeed = Math.min(targetSpeed, 18.0);
    }

    const accelRate = this.braking ? 5.2 : this.nitroActive ? 3.8 : 1.75;
    this.speed += (targetSpeed - this.speed) * (1 - Math.exp(-accelRate * dt));
    this.speed = Math.max(0, Math.min(51, this.speed));

    const kmh = this.speedKmh;
    if (kmh > this.topSpeedKmh) this.topSpeedKmh = kmh;

    // Gerak maju sepanjang lintasan
    this.z += this.speed * dt;

    // Pengaruh gaya sentrifugal lembut di tikungan
    const pt = getTrackPoint(this.z);
    const curvePush = -pt.curvature * this.speed * this.speed * 0.42;
    const clampedPush = Math.max(-4.2, Math.min(4.2, curvePush));

    // Kecepatan lateral setir (koordinat 2D natural: -X = kiri layar, +X = kanan layar)
    const steerStrength = this.braking ? 9.5 : 13.8;
    const speedFactor = 0.45 + 0.55 * Math.min(1, this.speed / 28);
    this.laneX += (this.steerInput * steerStrength * speedFactor + clampedPush) * dt;

    // Pantulan lembut dari pagar pembatas kiri/kanan
    if (this.laneX < -MAX_LATERAL) {
      this.laneX = -MAX_LATERAL;
      this.speed *= 0.985;
    } else if (this.laneX > MAX_LATERAL) {
      this.laneX = MAX_LATERAL;
      this.speed *= 0.985;
    }

    // Sudut miring (lean) skuter & pengendara
    const targetLean = this.steerInput * 0.46;
    this.lean += (targetLean - this.lean) * (1 - Math.exp(-10.5 * dt));

    // --- Deteksi Nitro Pad ---
    for (let i = 0; i < trackBuilder.nitroPads.length; i++) {
      const pad = trackBuilder.nitroPads[i];
      if (pad.cooldown > 0) {
        pad.cooldown -= dt;
        continue;
      }
      if (Math.abs(pad.z - this.z) < 3.4 && Math.abs(pad.laneX - this.laneX) < 1.85) {
        pad.cooldown = 1.5;
        this.nitro = Math.min(100, this.nitro + 34);
        this.speed = Math.min(50, this.speed + 9.5);
        events.onNitroPad?.(this.worldPos);
      }
    }

    // --- Deteksi Koin Emas ---
    for (let i = 0; i < trackBuilder.coins.length; i++) {
      const coin = trackBuilder.coins[i];
      if (coin.collected) continue;
      if (Math.abs(coin.z - this.z) < 2.2 && Math.abs(coin.laneX - this.laneX) < 1.4) {
        coin.collected = true;
        coin.mesh.visible = false;
        this.coins += 1;
        this.nitro = Math.min(100, this.nitro + 6);
        events.onCoin?.();
      }
    }

    // --- Deteksi Tabrakan & Near-Miss Traffic (menggunakan activeTraffic sinkron) ---
    const trafficList = racerAI.activeTraffic || racerAI.traffic;
    for (let i = 0; i < trafficList.length; i++) {
      const t = trafficList[i];
      if (!t.active) continue;
      const dz = t.z - this.z;
      const dx = Math.abs(t.laneX - this.laneX);

      // Tabrakan langsung
      if (Math.abs(dz) < t.halfL + 0.9 && dx < t.halfW + 0.42) {
        if (this.invulnTimer <= 0 && t.hitCooldown <= 0) {
          this.speed = Math.max(9.5, this.speed * 0.45);
          this.invulnTimer = 1.25;
          this.hitSlowTimer = 0.65;
          t.hitCooldown = 1.2;
          // Geser sedikit menjauh dari pusat rintangan
          this.laneX += this.laneX >= t.laneX ? 0.9 : -0.9;
          this.laneX = Math.max(-MAX_LATERAL, Math.min(MAX_LATERAL, this.laneX));
          events.onCrash?.(this.worldPos);
        }
      } else if (
        !t.nearMissAwarded &&
        dz < -1.0 &&
        dz > -5.5 &&
        dx >= t.halfW + 0.42 &&
        dx <= t.halfW + 1.55 &&
        this.speed > 26
      ) {
        // Near miss! Salip tipis menambah nitro
        t.nearMissAwarded = true;
        this.nearMissCount += 1;
        this.nitro = Math.min(100, this.nitro + 22);
        events.onNearMiss?.();
      }
    }

    // --- Senggolan lembut dengan pembalap AI ---
    for (let i = 0; i < racerAI.rivals.length; i++) {
      const r = racerAI.rivals[i];
      if (r.active === false) continue;
      const dz = Math.abs(r.z - this.z);
      const dx = this.laneX - r.laneX;
      if (dz < 1.9 && Math.abs(dx) < 0.92) {
        const pushDir = dx >= 0 ? 1 : -1;
        this.laneX = Math.max(-MAX_LATERAL, Math.min(MAX_LATERAL, this.laneX + pushDir * 0.25));
        r.laneX = Math.max(-MAX_LATERAL, Math.min(MAX_LATERAL, r.laneX - pushDir * 0.15));
      }
    }

    // --- Senggolan lembut dengan pemain manusia (multiplayer) ---
    if (racerAI.remotePlayers) {
      racerAI.remotePlayers.forEach((rp) => {
        const dz = Math.abs(rp.z - this.z);
        const dx = this.laneX - rp.laneX;
        if (dz < 1.9 && Math.abs(dx) < 0.92) {
          const pushDir = dx >= 0 ? 1 : -1;
          this.laneX = Math.max(-MAX_LATERAL, Math.min(MAX_LATERAL, this.laneX + pushDir * 0.22));
        }
      });
    }

    // Cek garis finis
    if (this.z >= RACE_LENGTH) {
      this.finished = true;
      this.finishTime = raceTimeSec;
      events.onFinish?.();
    }

    this._syncWorldPos();
  }

  _syncWorldPos() {
    const pt = getTrackPoint(this.z);
    this.worldPos.x = pt.x + this.laneX;
    this.worldPos.y = pt.y;
    this.worldPos.z = this.z;
    this.worldPos.yaw = Math.atan(pt.dx) - this.steerInput * 0.08;
    this.worldPos.pitch = -Math.atan(pt.dy) * 0.65;
  }
}
