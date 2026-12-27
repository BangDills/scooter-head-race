import * as THREE from 'three';

export const RACE_LENGTH = 2600;
export const ROAD_WIDTH = 13.0;
export const HALF_ROAD = ROAD_WIDTH / 2;
export const LANE_POSITIONS = [-4.5, -1.5, 1.5, 4.5];
export const MAX_LATERAL = 5.45;

/**
 * Fungsi jalur lintasan deterministik yang dipakai bersama oleh
 * renderer jalan, AI, traffic, fisika, dan kamera.
 */
export function getTrackPoint(z) {
  // Lurus & datar saat start dan menjelang garis finis agar adil & rapi
  const startFade = smoothstep(70, 260, z);
  const endFade = 1 - smoothstep(RACE_LENGTH - 220, RACE_LENGTH - 40, z);
  const mask = startFade * endFade;

  const xRaw =
    Math.sin(z * 0.0046) * 26 +
    Math.sin(z * 0.0098 + 1.1) * 11 +
    Math.cos(z * 0.0024) * 10 -
    10;
  const x = xRaw * mask;

  const yRaw = 2.6 + Math.sin(z * 0.0052 + 0.4) * 1.9 + Math.sin(z * 0.011) * 0.7;
  const y = yRaw * mask;

  // Turunan numerik ringan untuk curvature & orientasi
  const eps = 1.0;
  const z2 = z + eps;
  const sf2 = smoothstep(70, 260, z2);
  const ef2 = 1 - smoothstep(RACE_LENGTH - 220, RACE_LENGTH - 40, z2);
  const m2 = sf2 * ef2;
  const x2 =
    (Math.sin(z2 * 0.0046) * 26 +
      Math.sin(z2 * 0.0098 + 1.1) * 11 +
      Math.cos(z2 * 0.0024) * 10 -
      10) *
    m2;
  const y2 = (2.6 + Math.sin(z2 * 0.0052 + 0.4) * 1.9 + Math.sin(z2 * 0.011) * 0.7) * m2;

  const z0 = z - eps;
  const sf0 = smoothstep(70, 260, z0);
  const ef0 = 1 - smoothstep(RACE_LENGTH - 220, RACE_LENGTH - 40, z0);
  const m0 = sf0 * ef0;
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

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Aspal hangat gelap bertekstur halus
  ctx.fillStyle = '#383a40';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4200; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const v = 46 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ctx.fillRect(px, py, 2, 2);
  }

  // Sedikit gelap di jejak ban per jalur
  ctx.fillStyle = 'rgba(20,22,26,0.28)';
  for (let lane = 0; lane < 4; lane++) {
    ctx.fillRect(lane * 128 + 20, 0, 88, 512);
  }

  // Garis tepi putih solid
  ctx.fillStyle = '#f5efe6';
  ctx.fillRect(10, 0, 12, 512);
  ctx.fillRect(490, 0, 12, 512);

  // Marka tengah kuning putus-putus
  ctx.fillStyle = '#f6c352';
  ctx.fillRect(250, 32, 12, 196);
  ctx.fillRect(250, 288, 12, 196);

  // Marka pembagi jalur kiri & kanan putih putus-putus
  ctx.fillStyle = 'rgba(255, 250, 240, 0.85)';
  ctx.fillRect(124, 48, 8, 160);
  ctx.fillRect(124, 304, 8, 160);
  ctx.fillRect(380, 48, 8, 160);
  ctx.fillRect(380, 304, 8, 160);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createCurbTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e04f26';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#fff5ea';
  ctx.fillRect(0, 64, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCheckerTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  const sq = 16;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 16; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#1b1d21' : '#fff8f0';
      ctx.fillRect(x * sq, y * sq, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBannerTexture(label, bg = '#ff6b2b', fg = '#fffaf5') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 112, 512, 16);
  ctx.fillStyle = fg;
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNitroPadTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 256);

  const bg = ctx.createLinearGradient(0, 256, 0, 0);
  bg.addColorStop(0, 'rgba(0, 200, 190, 0.15)');
  bg.addColorStop(0.5, 'rgba(46, 230, 180, 0.72)');
  bg.addColorStop(1, 'rgba(255, 224, 92, 0.85)');
  ctx.fillStyle = bg;
  ctx.fillRect(10, 0, 108, 256);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const y = 70 + i * 74;
    ctx.beginPath();
    ctx.moveTo(26, y + 26);
    ctx.lineTo(64, y - 18);
    ctx.lineTo(102, y + 26);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TrackBuilder {
  constructor(scene) {
    this.scene = scene;
    this.sliceCount = 66;
    this.sliceStep = 5;
    this.backOffset = 22;

    this._buildDynamicRibbons();
    this._buildGantries();
    this._buildPropPool();
    this._buildPickups();
  }

  _createRibbon(width, uScale, mat, normalVec = [0, 1, 0]) {
    const vertCount = this.sliceCount * 2;
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    for (let i = 0; i < vertCount; i++) {
      normals[i * 3] = normalVec[0];
      normals[i * 3 + 1] = normalVec[1];
      normals[i * 3 + 2] = normalVec[2];
    }
    const indices = [];
    for (let i = 0; i < this.sliceCount - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return { mesh, geo, positions, uvs, width, uScale };
  }

  _buildDynamicRibbons() {
    this.roadMat = new THREE.MeshStandardMaterial({
      map: createRoadTexture(),
      roughness: 0.88,
      metalness: 0.04
    });
    this.roadRibbon = this._createRibbon(ROAD_WIDTH, 1, this.roadMat, [0, 1, 0]);

    const curbMat = new THREE.MeshStandardMaterial({
      map: createCurbTexture(),
      roughness: 0.65
    });
    this.curbLeft = this._createRibbon(0.85, 1, curbMat, [0, 1, 0]);
    this.curbRight = this._createRibbon(0.85, 1, curbMat, [0, 1, 0]);

    const grassMat = new THREE.MeshStandardMaterial({
      color: 0x5c8b4e,
      roughness: 0.96
    });
    const sandMat = new THREE.MeshStandardMaterial({
      color: 0xd9b382,
      roughness: 0.96
    });
    // Bahu kiri hijau tropis, bahu kanan pasir pesisir
    this.shoulderLeft = this._createRibbon(44, 1, grassMat, [0, 1, 0]);
    this.shoulderRight = this._createRibbon(38, 1, sandMat, [0, 1, 0]);

    const railMat = new THREE.MeshStandardMaterial({
      color: 0xe6ecf2,
      roughness: 0.35,
      metalness: 0.6,
      side: THREE.DoubleSide
    });
    this.railLeft = this._createRibbon(0.46, 1, railMat, [1, 0, 0]);
    this.railRight = this._createRibbon(0.46, 1, railMat, [-1, 0, 0]);
  }

  _updateVerticalRibbonSlice(ribbon, i, cx, cy, cz, lateralOffset, yCenter, zTex) {
    const hh = ribbon.width * 0.5;
    const vi = i * 6;
    ribbon.positions[vi] = cx + lateralOffset;
    ribbon.positions[vi + 1] = cy + yCenter - hh;
    ribbon.positions[vi + 2] = cz;

    ribbon.positions[vi + 3] = cx + lateralOffset;
    ribbon.positions[vi + 4] = cy + yCenter + hh;
    ribbon.positions[vi + 5] = cz;

    const uvi = i * 4;
    ribbon.uvs[uvi] = 0;
    ribbon.uvs[uvi + 1] = zTex;
    ribbon.uvs[uvi + 2] = ribbon.uScale;
    ribbon.uvs[uvi + 3] = zTex;
  }

  _updateRibbonSlice(ribbon, i, cx, cy, cz, lateralOffset, yOffset, zTex) {
    const hw = ribbon.width * 0.5;
    const vi = i * 6;
    ribbon.positions[vi] = cx + lateralOffset - hw;
    ribbon.positions[vi + 1] = cy + yOffset;
    ribbon.positions[vi + 2] = cz;

    ribbon.positions[vi + 3] = cx + lateralOffset + hw;
    ribbon.positions[vi + 4] = cy + yOffset;
    ribbon.positions[vi + 5] = cz;

    const uvi = i * 4;
    ribbon.uvs[uvi] = 0;
    ribbon.uvs[uvi + 1] = zTex;
    ribbon.uvs[uvi + 2] = ribbon.uScale;
    ribbon.uvs[uvi + 3] = zTex;
  }

  _finalizeRibbon(ribbon) {
    ribbon.geo.attributes.position.needsUpdate = true;
    ribbon.geo.attributes.uv.needsUpdate = true;
  }

  _createGantry(z, title, bannerBg, isFinish) {
    const pt = getTrackPoint(z);
    const g = new THREE.Group();
    g.position.set(pt.x, pt.y, z);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.35, metalness: 0.5 });
    const leftPole = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 7.6, 8), poleMat);
    leftPole.position.set(-HALF_ROAD - 1.15, 3.8, 0);
    g.add(leftPole);

    const rightPole = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 7.6, 8), poleMat);
    rightPole.position.set(HALF_ROAD + 1.15, 3.8, 0);
    g.add(rightPole);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(ROAD_WIDTH + 2.0, 1.9, 0.42),
      new THREE.MeshBasicMaterial({ map: createBannerTexture(title, bannerBg) })
    );
    board.position.set(0, 6.7, -0.05);
    g.add(board);

    if (isFinish) {
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(ROAD_WIDTH, 3.2),
        new THREE.MeshBasicMaterial({ map: createCheckerTexture() })
      );
      strip.rotation.x = -Math.PI / 2;
      strip.position.y = 0.04;
      g.add(strip);
    }

    this.scene.add(g);
    return g;
  }

  _buildGantries() {
    this._createGantry(8, 'START', '#ff6b2b', false);
    this._createGantry(500, '2100 M LAGI', '#2a7d9b', false);
    this._createGantry(1300, 'TENGAH LINTASAN', '#e08e26', false);
    this._createGantry(2100, '500 M TERAKHIR!', '#d94f30', false);
    this._createGantry(RACE_LENGTH, 'FINIS!', '#1e242b', true);
  }

  _createPalmTree() {
    const g = new THREE.Group();
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c583b, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b8c52, roughness: 0.78 });

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 6.2, 6), trunkMat);
    trunk.position.y = 3.1;
    trunk.rotation.z = 0.1;
    g.add(trunk);

    const crown = new THREE.Group();
    crown.position.set(-0.3, 6.1, 0);
    for (let i = 0; i < 6; i++) {
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.1, 4), leafMat);
      frond.rotation.z = Math.PI * 0.42;
      frond.rotation.y = (i / 6) * Math.PI * 2;
      frond.position.set(
        Math.cos((i / 6) * Math.PI * 2) * 1.25,
        -0.2,
        Math.sin((i / 6) * Math.PI * 2) * 1.25
      );
      crown.add(frond);
    }
    g.add(crown);
    return g;
  }

  _createHouse(colorHex) {
    const g = new THREE.Group();
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 5.2, 6.4),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.85 })
    );
    wall.position.y = 2.6;
    g.add(wall);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(5.5, 2.5, 4),
      new THREE.MeshStandardMaterial({ color: 0xbe4f31, roughness: 0.78 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 6.4;
    g.add(roof);

    const winMat = new THREE.MeshBasicMaterial({ color: 0xffe49c });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.3), winMat);
    win.position.set(3.43, 2.9, 0);
    win.rotation.y = Math.PI / 2;
    g.add(win);
    return g;
  }

  _createLampPost(side) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.5, metalness: 0.6 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.5, 6), mat);
    pole.position.y = 2.75;
    g.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.1), mat);
    arm.position.set(-side * 0.68, 5.4, 0);
    g.add(arm);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
    );
    bulb.position.set(-side * 1.35, 5.26, 0);
    g.add(bulb);
    return g;
  }

  _buildPropPool() {
    this.propPool = [];
    this.propSpacing = 14;
    const houseColors = [0xf6d8ae, 0xe89b72, 0x99c2b2, 0xf2e4d8, 0xde8f6e];

    for (let i = 0; i < 24; i++) {
      const z = -10 + i * this.propSpacing;
      // Sisi kiri: rumah tropis + pohon palem bergantian
      const leftMesh =
        i % 3 === 0
          ? this._createHouse(houseColors[i % houseColors.length])
          : this._createPalmTree();
      leftMesh.userData = {
        side: -1,
        offset: i % 3 === 0 ? -14.2 : -9.8 - (i % 2) * 2.2,
        z,
        isHouse: i % 3 === 0
      };
      this.scene.add(leftMesh);
      this.propPool.push(leftMesh);

      // Sisi kanan: pohon palem pesisir
      const rightMesh = this._createPalmTree();
      rightMesh.rotation.y = Math.PI;
      rightMesh.userData = {
        side: 1,
        offset: 9.6 + (i % 3) * 1.8,
        z: z + 5,
        isHouse: false
      };
      this.scene.add(rightMesh);
      this.propPool.push(rightMesh);

      // Lampu jalan setiap 28m
      if (i % 2 === 0) {
        const lamp = this._createLampPost(i % 4 === 0 ? -1 : 1);
        lamp.userData = {
          side: i % 4 === 0 ? -1 : 1,
          offset: (i % 4 === 0 ? -1 : 1) * (HALF_ROAD + 1.3),
          z: z + 2,
          isLamp: true
        };
        this.scene.add(lamp);
        this.propPool.push(lamp);
      }
    }
    this.propSpan = 24 * this.propSpacing;
  }

  _buildPickups() {
    this.nitroPads = [];
    this.coins = [];

    const padGeo = new THREE.PlaneGeometry(2.3, 6.2);
    const padMat = new THREE.MeshBasicMaterial({
      map: createNitroPadTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.94
    });

    // Sebar Nitro Pad di sepanjang lintasan
    for (let z = 140; z < RACE_LENGTH - 120; z += 145) {
      const lane = LANE_POSITIONS[(Math.floor(z / 145) * 3 + 1) % 4];
      const pt = getTrackPoint(z);
      const mesh = new THREE.Mesh(padGeo, padMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pt.x + lane, pt.y + 0.045, z);
      this.scene.add(mesh);
      this.nitroPads.push({ z, laneX: lane, mesh, cooldown: 0 });
    }

    // Sebar rangkaian koin emas di racing line yang seru
    const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 12);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xffcf33,
      emissive: 0xc27b00,
      emissiveIntensity: 0.4,
      metalness: 0.85,
      roughness: 0.22
    });
    for (let clusterZ = 95; clusterZ < RACE_LENGTH - 80; clusterZ += 110) {
      const lane = LANE_POSITIONS[(Math.floor(clusterZ / 110) + 2) % 4];
      for (let k = 0; k < 4; k++) {
        const cz = clusterZ + k * 5.2;
        const pt = getTrackPoint(cz);
        const mesh = new THREE.Mesh(coinGeo, coinMat);
        mesh.rotation.z = Math.PI / 2;
        mesh.position.set(pt.x + lane, pt.y + 0.92, cz);
        this.scene.add(mesh);
        this.coins.push({ z: cz, laneX: lane, mesh, collected: false });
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

  update(playerZ, timeSec) {
    // Snap awal segmen ke kelipatan sliceStep supaya tekstur tidak bergetar
    const startZ = Math.floor((playerZ - this.backOffset) / this.sliceStep) * this.sliceStep;
    const roadTexRepeat = 14; // 14 meter per pengulangan marka

    for (let i = 0; i < this.sliceCount; i++) {
      const z = startZ + i * this.sliceStep;
      const pt = getTrackPoint(z);
      const zTex = z / roadTexRepeat;

      this._updateRibbonSlice(this.roadRibbon, i, pt.x, pt.y, z, 0, 0.0, zTex);
      this._updateRibbonSlice(this.curbLeft, i, pt.x, pt.y, z, -HALF_ROAD - 0.42, 0.02, z / 5);
      this._updateRibbonSlice(this.curbRight, i, pt.x, pt.y, z, HALF_ROAD + 0.42, 0.02, z / 5);
      this._updateRibbonSlice(this.shoulderLeft, i, pt.x, pt.y, z, -HALF_ROAD - 22.8, -0.14, zTex);
      this._updateRibbonSlice(this.shoulderRight, i, pt.x, pt.y, z, HALF_ROAD + 19.8, -0.22, zTex);
      this._updateVerticalRibbonSlice(this.railLeft, i, pt.x, pt.y, z, -HALF_ROAD - 0.92, 0.72, zTex);
      this._updateVerticalRibbonSlice(this.railRight, i, pt.x, pt.y, z, HALF_ROAD + 0.92, 0.72, zTex);
    }

    this._finalizeRibbon(this.roadRibbon);
    this._finalizeRibbon(this.curbLeft);
    this._finalizeRibbon(this.curbRight);
    this._finalizeRibbon(this.shoulderLeft);
    this._finalizeRibbon(this.shoulderRight);
    this._finalizeRibbon(this.railLeft);
    this._finalizeRibbon(this.railRight);

    // Daur ulang properti tepi jalan (zero allocation)
    for (let i = 0; i < this.propPool.length; i++) {
      const prop = this.propPool[i];
      let pz = prop.userData.z;
      while (pz < playerZ - 26) pz += this.propSpan;
      while (pz > playerZ + this.propSpan - 26) pz -= this.propSpan;
      prop.userData.z = pz;

      const pt = getTrackPoint(pz);
      prop.position.set(pt.x + prop.userData.offset, pt.y - 0.05, pz);
      if (prop.userData.isHouse) {
        prop.rotation.y = Math.atan(pt.dx);
      }
    }

    // Animasi putaran koin & kedip ringan nitro pad
    const spin = timeSec * 3.1;
    for (let i = 0; i < this.coins.length; i++) {
      const coin = this.coins[i];
      if (!coin.collected && Math.abs(coin.z - playerZ) < 220) {
        coin.mesh.visible = true;
        coin.mesh.rotation.y = spin + i * 0.4;
      } else {
        coin.mesh.visible = false;
      }
    }
  }
}
