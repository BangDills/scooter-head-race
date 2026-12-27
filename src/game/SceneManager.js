import * as THREE from 'three';

/**
 * Pengelola scene Three.js yang dioptimalkan untuk layar portrait & GPU HP:
 * pencahayaan golden-hour cerah, sky dome gradien, fog atmosferik, dan kamera dinamis.
 */
export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    const isMobile =
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') || window.innerWidth <= 900;
    this.qualityTier = 'high';
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isMobile,
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = false; // Pakai blob shadow agar 60 FPS di HP

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xf29f67, 0.0042);

    this.camera = new THREE.PerspectiveCamera(68, 9 / 16, 0.25, 420);
    this.baseFov = 68;
    this.currentFov = 68;
    this.currentCamPos = new THREE.Vector3(0, 4.2, -9.5);
    this.currentLookAt = new THREE.Vector3(0, 1.2, 16);
    this.camBank = 0;
    this.shakeIntensity = 0;
    this.menuOrbitAngle = 0;

    // Vektor kerja sementara agar nol alokasi per frame
    this._targetPos = new THREE.Vector3();
    this._targetLook = new THREE.Vector3();

    this._setupLighting();
    this._setupSkyDome();
    this._setupOceanBackdrop();
    this.resize();
  }

  _setupLighting() {
    const hemi = new THREE.HemisphereLight(0xffe4b8, 0x6b4735, 1.2);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffcf94, 1.45);
    sun.position.set(42, 34, 85);
    this.scene.add(sun);

    // Cahaya rim belakang hangat untuk memisahkan siluet skuter dari aspal
    const rim = new THREE.DirectionalLight(0x8ec5e8, 0.45);
    rim.position.set(-28, 16, -40);
    this.scene.add(rim);
  }

  _setupSkyDome() {
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 64;
    skyCanvas.height = 512;
    const ctx = skyCanvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#1f4f78');
    grad.addColorStop(0.26, '#356e96');
    grad.addColorStop(0.45, '#7e99b3');
    grad.addColorStop(0.56, '#f6a86e');
    grad.addColorStop(0.64, '#ff7d47');
    grad.addColorStop(0.75, '#f29f67');
    grad.addColorStop(1.0, '#d97b4c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 512);

    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;

    const skyGeo = new THREE.SphereGeometry(340, 20, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Piringan matahari sore & halo lembut
    const sunGroup = new THREE.Group();
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(22, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false, depthWrite: false })
    );
    sunGroup.add(sunDisc);

    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 128;
    haloCanvas.height = 128;
    const hctx = haloCanvas.getContext('2d');
    const hgrad = hctx.createRadialGradient(64, 64, 10, 64, 64, 62);
    hgrad.addColorStop(0, 'rgba(255, 224, 150, 0.72)');
    hgrad.addColorStop(0.45, 'rgba(255, 146, 76, 0.28)');
    hgrad.addColorStop(1, 'rgba(255, 120, 60, 0)');
    hctx.fillStyle = hgrad;
    hctx.fillRect(0, 0, 128, 128);
    const haloTex = new THREE.CanvasTexture(haloCanvas);
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(118, 118),
      new THREE.MeshBasicMaterial({
        map: haloTex,
        transparent: true,
        fog: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    halo.position.z = -1;
    sunGroup.add(halo);

    this.sunGroup = sunGroup;
    this.sunGroup.position.set(58, 66, 260);
    this.scene.add(this.sunGroup);

    // Awan stylized ringan tanpa alpha overlap agar bersih di layar HP
    this.cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffe6ca,
      fog: false
    });
    const puffGeo = new THREE.IcosahedronGeometry(1, 1);
    const cloudSpecs = [
      { x: -65, y: 58, z: 160, s: 12 },
      { x: 58, y: 66, z: 205, s: 14 },
      { x: -25, y: 74, z: 240, s: 16 },
      { x: 85, y: 52, z: 135, s: 10 },
      { x: -95, y: 48, z: 110, s: 11 }
    ];
    cloudSpecs.forEach((c) => {
      const cluster = new THREE.Group();
      const offsets = [
        [0, 0, 0, 1.0, 0.42, 0.65],
        [-0.95, -0.1, 0.1, 0.68, 0.35, 0.55],
        [0.95, -0.12, -0.1, 0.72, 0.34, 0.55]
      ];
      offsets.forEach(([ox, oy, oz, sx, sy, sz]) => {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        m.position.set(ox * c.s, oy * c.s, oz * c.s);
        m.scale.set(sx * c.s, sy * c.s, sz * c.s);
        cluster.add(m);
      });
      cluster.position.set(c.x, c.y, c.z);
      this.cloudGroup.add(cluster);
    });
    this.scene.add(this.cloudGroup);
  }

  _setupOceanBackdrop() {
    // Laut pesisir di sisi kiri layar (+X) selalu berada di bawah elevasi jalan & pasir (>= -0.22)
    const oceanGeo = new THREE.PlaneGeometry(520, 620);
    const oceanMat = new THREE.MeshBasicMaterial({
      color: 0x2a7d9b,
      transparent: true,
      opacity: 0.94
    });
    this.oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    this.oceanMesh.rotation.x = -Math.PI / 2;
    this.oceanMesh.position.set(270, -1.65, 160);
    this.scene.add(this.oceanMesh);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (w === 0 || h === 0) return;

    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Portrait HP mendapat FOV vertikal sedikit lebih lega agar marka jalan & rintangan jelas
    this.baseFov = aspect < 0.8 ? 68 : 60;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  setLowPower(enabled) {
    this.qualityTier = enabled ? 'low' : 'high';
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(Math.min(dpr, enabled ? 0.85 : 1.35));
    this.camera.far = enabled ? 280 : 420;
    this.resize();
  }

  addShake(amount) {
    this.shakeIntensity = Math.min(0.65, this.shakeIntensity + amount);
  }

  updateMenuCamera(focusPos, dt) {
    this.menuOrbitAngle += dt * 0.34;
    const swing = Math.sin(this.menuOrbitAngle) * 0.58;
    const radius = this.camera.aspect < 0.8 ? 7.6 : 6.4;
    const camX = focusPos.x + Math.sin(swing) * radius;
    const camZ = focusPos.z - Math.cos(swing) * radius;
    // Geser target sedikit ke bawah agar skuter berada manis di paruh atas layar portrait di atas kartu menu besar
    const yOffset = this.camera.aspect < 0.8 ? 2.2 : 2.25;
    const lookYOffset = this.camera.aspect < 0.8 ? -0.75 : 0.75;

    this._targetPos.set(camX, focusPos.y + yOffset, camZ);
    this._targetLook.set(focusPos.x, focusPos.y + lookYOffset, focusPos.z + 1.8);

    const alpha = 1 - Math.exp(-5.0 * dt);
    this.currentCamPos.lerp(this._targetPos, alpha);
    this.currentLookAt.lerp(this._targetLook, alpha);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookAt);

    this.currentFov += (this.baseFov - 6 - this.currentFov) * alpha;
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
    this._followSky(focusPos);
  }

  updateChaseCamera({ playerWorldPos, playerSteer, speedRatio, nitroActive, dt }) {
    const isPortrait = this.camera.aspect < 0.8;
    const distBack = isPortrait ? 8.1 : 6.8;
    const heightUp = isPortrait ? 3.95 : 3.25;
    const lookAheadZ = isPortrait ? 20 : 18;

    const lateralLead = -playerSteer * 0.9;
    this._targetPos.set(
      playerWorldPos.x * 0.88 + lateralLead * 0.35,
      playerWorldPos.y + heightUp - (nitroActive ? 0.25 : 0),
      playerWorldPos.z - distBack - (nitroActive ? 0.55 : 0)
    );
    this._targetLook.set(
      playerWorldPos.x + lateralLead * 0.5,
      playerWorldPos.y + (isPortrait ? 1.15 : 1.35),
      playerWorldPos.z + lookAheadZ
    );

    const smoothPos = 1 - Math.exp(-8.5 * dt);
    const smoothLook = 1 - Math.exp(-10.5 * dt);
    this.currentCamPos.lerp(this._targetPos, smoothPos);
    this.currentLookAt.lerp(this._targetLook, smoothLook);

    // Camera shake ringan saat tabrakan
    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.004) {
      sx = (Math.random() - 0.5) * this.shakeIntensity;
      sy = (Math.random() - 0.5) * this.shakeIntensity * 0.8;
      this.shakeIntensity *= Math.exp(-8.5 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(
      this.currentCamPos.x + sx,
      this.currentCamPos.y + sy,
      this.currentCamPos.z
    );
    this.camera.lookAt(this.currentLookAt);

    // Banking halus saat belok (menghadap +Z: belok kanan = +Z roll)
    const targetBank = playerSteer * 0.05;
    this.camBank += (targetBank - this.camBank) * (1 - Math.exp(-7 * dt));
    this.camera.rotation.z += this.camBank;

    // FOV dinamis saat kecepatan tinggi / Nitro
    const targetFov = this.baseFov + speedRatio * 5 + (nitroActive ? 10 : 0);
    this.currentFov += (targetFov - this.currentFov) * (1 - Math.exp(-5.5 * dt));
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();

    this._followSky(playerWorldPos);
  }

  _followSky(pos) {
    this.skyDome.position.set(pos.x, pos.y, pos.z);
    this.sunGroup.position.set(pos.x + 58, pos.y + 66, pos.z + 250);
    this.sunGroup.lookAt(this.camera.position);
    this.cloudGroup.position.set(pos.x * 0.5, pos.y * 0.25, pos.z);
    this.oceanMesh.position.set(pos.x + 270, -1.65, pos.z + 150);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
