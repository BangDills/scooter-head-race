import * as THREE from 'three';

/**
 * Sistem partikel pooled ringan untuk asap knalpot, percikan turbo nitro,
 * dan percikan tabrakan tanpa membuat object garbage di HP.
 */
export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.maxCount = 56;
    this.particles = [];
    this.cursor = 0;

    const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    for (let i = 0; i < this.maxCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        mat,
        active: false,
        age: 0,
        life: 0.5,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 1,
        grow: 1
      });
    }

    this.exhaustTimer = 0;
  }

  _spawn({ x, y, z, vx, vy, vz, color, life, scale, grow }) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxCount;

    p.active = true;
    p.age = 0;
    p.life = life;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.startScale = scale;
    p.grow = grow;
    p.mat.color.setHex(color);
    p.mat.opacity = 0.9;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(scale);
    p.mesh.visible = true;
  }

  emitExhaust(worldPos, speed, nitroActive, dt) {
    if (speed < 4) return;
    this.exhaustTimer += dt;
    const interval = nitroActive ? 0.025 : 0.075;
    if (this.exhaustTimer < interval) return;
    this.exhaustTimer = 0;

    if (nitroActive) {
      this._spawn({
        x: worldPos.x + (Math.random() - 0.5) * 0.45,
        y: worldPos.y + 0.38 + Math.random() * 0.16,
        z: worldPos.z - 1.55,
        vx: (Math.random() - 0.5) * 1.4,
        vy: 0.3 + Math.random() * 0.7,
        vz: -4 - Math.random() * 4,
        color: Math.random() > 0.45 ? 0xffa62b : 0xfff08a,
        life: 0.32,
        scale: 1.0,
        grow: 1.8
      });
    } else {
      this._spawn({
        x: worldPos.x + 0.32,
        y: worldPos.y + 0.35,
        z: worldPos.z - 1.35,
        vx: (Math.random() - 0.5) * 0.5,
        vy: 0.6 + Math.random() * 0.5,
        vz: -1.5,
        color: 0xeae2d8,
        life: 0.42,
        scale: 0.65,
        grow: 2.3
      });
    }
  }

  burstCrash(worldPos) {
    for (let i = 0; i < 14; i++) {
      this._spawn({
        x: worldPos.x + (Math.random() - 0.5) * 0.8,
        y: worldPos.y + 0.75,
        z: worldPos.z + 0.6,
        vx: (Math.random() - 0.5) * 9,
        vy: 2 + Math.random() * 5.5,
        vz: (Math.random() - 0.5) * 7,
        color: i % 2 === 0 ? 0xff6b2b : 0xffe066,
        life: 0.45 + Math.random() * 0.25,
        scale: 1.15,
        grow: 0.3
      });
    }
  }

  burstNitroPad(worldPos) {
    for (let i = 0; i < 10; i++) {
      this._spawn({
        x: worldPos.x + (Math.random() - 0.5) * 1.4,
        y: worldPos.y + 0.35,
        z: worldPos.z - 0.6,
        vx: (Math.random() - 0.5) * 4,
        vy: 1.5 + Math.random() * 3.0,
        vz: -2 - Math.random() * 3,
        color: i % 2 === 0 ? 0x2ec4b6 : 0xfff3b0,
        life: 0.4,
        scale: 1.2,
        grow: 1.2
      });
    }
  }

  update(dt) {
    for (let i = 0; i < this.maxCount; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.life;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += 5 * dt;
      p.mesh.rotation.y += 4 * dt;
      p.mesh.scale.setScalar(p.startScale * (1 + (p.grow - 1) * t));
      p.mat.opacity = 0.9 * (1 - t);
    }
  }
}
