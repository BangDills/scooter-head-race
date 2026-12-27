import * as THREE from 'three';

export const SCOOTER_PALETTES = [
  { id: 'coral', name: 'Sunset Coral', body: '#ff5a36', accent: '#fff2e6', helmet: '#1e242b' },
  { id: 'mint', name: 'Mint Vespa', body: '#2ec4b6', accent: '#f7fff7', helmet: '#ffbe0b' },
  { id: 'mustard', name: 'Mustard Gold', body: '#f4b942', accent: '#23201c', helmet: '#e04f26' },
  { id: 'cobalt', name: 'Cobalt Ocean', body: '#2b6cb0', accent: '#eef6ff', helmet: '#f6ad55' },
  { id: 'cream', name: 'Pearl Cream', body: '#f4efe6', accent: '#d95d39', helmet: '#2a9d8f' },
  { id: 'berry', name: 'Crimson Berry', body: '#d6336c', accent: '#fff0f6', helmet: '#1e242b' }
];

export function getPaletteById(id) {
  return SCOOTER_PALETTES.find((p) => p.id === id) || SCOOTER_PALETTES[0];
}

let sharedBlobShadowTex = null;

function getBlobShadowTexture() {
  if (sharedBlobShadowTex) return sharedBlobShadowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(20, 12, 8, 0.56)');
  g.addColorStop(0.6, 'rgba(20, 12, 8, 0.24)');
  g.addColorStop(1, 'rgba(20, 12, 8, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  sharedBlobShadowTex = new THREE.CanvasTexture(c);
  return sharedBlobShadowTex;
}

/**
 * Merakit model 3D skuter bergaya retro-modern & pengendara prosedural
 * tanpa file eksternal agar ringan di HP.
 * Arah hadap lokal skuter: +Z (ke depan lintasan).
 */
export function createScooterRig(bodyHex = '#ff5a36', accentHex = '#fff2e6', helmetHex = '#1e242b') {
  const group = new THREE.Group();

  // Blob shadow ringan di atas aspal (jauh lebih ringan daripada shadow map HP)
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 3.0),
    new THREE.MeshBasicMaterial({
      map: getBlobShadowTexture(),
      transparent: true,
      depthWrite: false
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Grup yang miring (leaning) saat menikung
  const leanGroup = new THREE.Group();
  group.add(leanGroup);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    roughness: 0.32,
    metalness: 0.16
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.42,
    metalness: 0.08
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x22252a,
    roughness: 0.72,
    metalness: 0.15
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6eaee,
    roughness: 0.2,
    metalness: 0.82
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a21,
    roughness: 0.82,
    metalness: 0.02
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfffbe6,
    emissive: 0xffe4a0,
    emissiveIntensity: 1.4,
    roughness: 0.15
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2e2e,
    emissive: 0xd91414,
    emissiveIntensity: 0.85,
    roughness: 0.25
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x191b1e,
    roughness: 0.9,
    metalness: 0.05
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x26323f,
    roughness: 0.7
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x3a4d63,
    roughness: 0.8
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: helmetHex,
    roughness: 0.24,
    metalness: 0.2
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x15202b,
    roughness: 0.1,
    metalness: 0.85
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe0ac82,
    roughness: 0.75
  });

  // Pembuat roda skuter
  function createWheel() {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.19, 14), tireMat);
    tire.rotation.z = Math.PI / 2;
    wg.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.21, 10), chromeMat);
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);

    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.05), darkMat);
    wg.add(spoke);
    return wg;
  }

  // Roda belakang
  const rearWheel = createWheel();
  rearWheel.position.set(0, 0.32, -0.78);
  leanGroup.add(rearWheel);

  // Roda depan & spakbor terpasang di grup setang
  const steerGroup = new THREE.Group();
  steerGroup.position.set(0, 0.32, 0.76);
  leanGroup.add(steerGroup);

  const frontWheel = createWheel();
  steerGroup.add(frontWheel);

  const frontFender = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    bodyMat
  );
  frontFender.scale.set(0.72, 0.9, 1.15);
  frontFender.position.set(0, 0.05, 0.02);
  steerGroup.add(frontFender);

  const forkTube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.92, 8), chromeMat);
  forkTube.position.set(0, 0.45, -0.14);
  forkTube.rotation.x = -0.22;
  steerGroup.add(forkTube);

  // Setang, lampu depan, spion, dan windshield mini
  const handleHead = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.24), bodyMat);
  handleHead.position.set(0, 0.9, -0.22);
  steerGroup.add(handleHead);

  const headlightRing = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.08, 12), chromeMat);
  headlightRing.rotation.x = Math.PI / 2;
  headlightRing.position.set(0, 0.9, -0.09);
  steerGroup.add(headlightRing);

  const headlightGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.09, 12), headlightMat);
  headlightGlass.rotation.x = Math.PI / 2;
  headlightGlass.position.set(0, 0.9, -0.08);
  steerGroup.add(headlightGlass);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.84, 8), chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.91, -0.26);
  steerGroup.add(bar);

  [-0.4, 0.4].forEach((gx) => {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.16, 8), darkMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(gx, 0.91, -0.26);
    steerGroup.add(grip);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 6), chromeMat);
    stem.position.set(gx * 0.72, 1.04, -0.24);
    stem.rotation.z = gx > 0 ? -0.35 : 0.35;
    steerGroup.add(stem);

    const mirror = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.025, 10), chromeMat);
    mirror.rotation.x = Math.PI / 2;
    mirror.position.set(gx * 0.9, 1.14, -0.24);
    steerGroup.add(mirror);
  });

  // Dek kaki / floorboard
  const floor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.98), darkMat);
  floor.position.set(0, 0.28, -0.02);
  leanGroup.add(floor);

  const floorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.94), bodyMat);
  floorTrim.position.set(0, 0.23, -0.02);
  leanGroup.add(floorTrim);

  // Tameng depan (leg shield) khas skuter
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.78, 0.24), bodyMat);
  apron.position.set(0, 0.68, 0.5);
  apron.rotation.x = -0.2;
  leanGroup.add(apron);

  const tieAccent = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.27), accentMat);
  tieAccent.position.set(0, 0.66, 0.51);
  tieAccent.rotation.x = -0.2;
  leanGroup.add(tieAccent);

  // Bodi belakang membulat (teardrop cowls)
  const rearShell = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), bodyMat);
  rearShell.scale.set(0.92, 0.78, 1.55);
  rearShell.position.set(0, 0.62, -0.68);
  leanGroup.add(rearShell);

  const rearStripe = new THREE.Mesh(new THREE.SphereGeometry(0.39, 10, 8), accentMat);
  rearStripe.scale.set(0.94, 0.22, 1.48);
  rearStripe.position.set(0, 0.61, -0.68);
  leanGroup.add(rearStripe);

  // Jok kulit cokelat
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.86), seatMat);
  seat.position.set(0, 0.92, -0.5);
  leanGroup.add(seat);

  const seatRound = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 10), seatMat);
  seatRound.position.set(0, 0.92, -0.92);
  leanGroup.add(seatRound);

  // Rak belakang & lampu rem (terlihat jelas dari kamera kejar)
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.08), taillightMat);
  tailLight.position.set(0, 0.72, -1.23);
  leanGroup.add(tailLight);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 0.03), accentMat);
  plate.position.set(0, 0.53, -1.24);
  plate.rotation.x = 0.25;
  leanGroup.add(plate);

  // Knalpot & api boost nitro
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.68, 8), chromeMat);
  exhaust.rotation.x = Math.PI / 2 - 0.12;
  exhaust.position.set(0.33, 0.34, -0.94);
  leanGroup.add(exhaust);

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffaa2b,
    transparent: true,
    opacity: 0.92
  });
  const boostFlame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 8), flameMat);
  boostFlame.rotation.x = -Math.PI / 2;
  boostFlame.position.set(0.33, 0.38, -1.58);
  boostFlame.visible = false;
  leanGroup.add(boostFlame);

  // Api kedua di tengah saat turbo penuh agar makin dramatis dari kamera belakang
  const centerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.95, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85 })
  );
  centerFlame.rotation.x = -Math.PI / 2;
  centerFlame.position.set(0, 0.42, -1.62);
  centerFlame.visible = false;
  leanGroup.add(centerFlame);

  // --- Pengendara ---
  const riderRoot = new THREE.Group();
  riderRoot.position.set(0, 0.96, -0.35);
  leanGroup.add(riderRoot);

  // Paha / kaki bertumpu di dek depan
  [-0.22, 0.22].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.42, 0.22), pantsMat);
    leg.position.set(lx, -0.25, 0.38);
    leg.rotation.x = 0.25;
    riderRoot.add(leg);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.28), darkMat);
    shoe.position.set(lx, -0.54, 0.44);
    riderRoot.add(shoe);
  });

  // Torso pengendara yang menunduk saat tuck-in / turbo
  const riderTorso = new THREE.Group();
  riderRoot.add(riderTorso);

  const jacket = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.28), jacketMat);
  jacket.position.set(0, 0.3, -0.02);
  riderTorso.add(jacket);

  // Garis reflektor jaket agar keren dilihat dari belakang
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.29), accentMat);
  stripe.position.set(0, 0.35, -0.02);
  riderTorso.add(stripe);

  // Lengan mengarah ke setang
  [-0.28, 0.28].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.54), jacketMat);
    arm.position.set(ax * 1.02, 0.44, 0.28);
    arm.rotation.x = 0.38;
    arm.rotation.y = ax > 0 ? -0.15 : 0.15;
    riderTorso.add(arm);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), skinMat);
    glove.position.set(ax * 1.15, 0.34, 0.56);
    riderTorso.add(glove);
  });

  // Kepala & helm bulat dengan visor
  const head = new THREE.Group();
  head.position.set(0, 0.78, 0.04);
  riderTorso.add(head);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), helmetMat);
  helmet.scale.set(0.95, 0.98, 1.08);
  head.add(helmet);

  const helmetStripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.45), accentMat);
  helmetStripe.position.set(0, 0.14, -0.01);
  head.add(helmetStripe);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.205, 10, 6, -Math.PI * 0.4, Math.PI * 0.8, Math.PI * 0.25, Math.PI * 0.32),
    visorMat
  );
  visor.position.set(0, 0.01, 0.06);
  head.add(visor);

  // Label nama mengambang di atas helm (untuk multiplayer & AI)
  const labelMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
  const labelSprite = new THREE.Sprite(labelMat);
  labelSprite.position.set(0, 2.42, -0.25);
  labelSprite.scale.set(2.45, 0.62, 1);
  labelSprite.renderOrder = 10;
  labelSprite.visible = false;
  group.add(labelSprite);

  let labelTex = null;
  let lastLabelKey = '';

  function setLabel(name, accentColorHex = '#ff6b2b') {
    const clean = String(name || '').trim().slice(0, 14);
    if (!clean) {
      labelSprite.visible = false;
      lastLabelKey = '';
      return;
    }
    const key = `${clean}|${accentColorHex}`;
    if (key === lastLabelKey) {
      labelSprite.visible = true;
      return;
    }
    lastLabelKey = key;

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);

    ctx.font = '800 28px Outfit, system-ui, sans-serif';
    const textW = Math.min(180, ctx.measureText(clean).width);
    const pillW = Math.max(106, textW + 58);
    const x = (256 - pillW) * 0.5;
    const y = 10;
    const h = 44;
    const r = 22;

    ctx.fillStyle = 'rgba(22, 16, 13, 0.78)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + pillW - r, y);
    ctx.quadraticCurveTo(x + pillW, y, x + pillW, y + r);
    ctx.lineTo(x + pillW, y + h - r);
    ctx.quadraticCurveTo(x + pillW, y + h, x + pillW - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Titik warna skuter di kiri nama
    ctx.fillStyle = accentColorHex;
    ctx.beginPath();
    ctx.arc(x + 22, y + h * 0.5, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fffaf4';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean, x + 39, y + h * 0.5 + 1, 178);

    if (labelTex) labelTex.dispose();
    labelTex = new THREE.CanvasTexture(c);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    labelMat.map = labelTex;
    labelMat.needsUpdate = true;
    labelSprite.visible = true;
  }

  let tuckCurrent = 0;
  let flamePhase = 0;

  return {
    group,
    leanGroup,
    steerGroup,
    riderTorso,
    frontWheel,
    rearWheel,
    taillightMat,
    boostFlame,
    setLabel,
    setColor(newBodyHex, newAccentHex, newHelmetHex) {
      bodyMat.color.set(newBodyHex);
      if (newAccentHex) accentMat.color.set(newAccentHex);
      if (newHelmetHex) helmetMat.color.set(newHelmetHex);
    },
    disposeLabel() {
      if (labelTex) {
        labelTex.dispose();
        labelTex = null;
      }
      labelMat.dispose();
    },
    updateVisuals({ speed = 0, steer = 0, lean = 0, tuck = false, braking = false, nitroActive = false, dt = 0.016 }) {
      const wheelRot = (speed / 0.32) * dt;
      frontWheel.rotation.x += wheelRot;
      rearWheel.rotation.x += wheelRot;

      // Miring badan + setang belok (menghadap +Z: rotasi Z positif miring ke kanan layar / -X)
      leanGroup.rotation.z = lean;
      steerGroup.rotation.y = -steer * 0.34;

      // Menunduk saat tuck-in / turbo boost
      const targetTuck = nitroActive ? 0.56 : tuck ? 0.36 : 0.08;
      tuckCurrent += (targetTuck - tuckCurrent) * (1 - Math.exp(-9 * dt));
      riderTorso.rotation.x = tuckCurrent;

      // Lampu rem menyala terang saat mengerem
      taillightMat.emissiveIntensity = braking ? 3.2 : 0.85;

      // Animasi api knalpot saat nitro aktif
      const showFlame = nitroActive && speed > 5;
      boostFlame.visible = showFlame;
      centerFlame.visible = showFlame;
      if (showFlame) {
        flamePhase += dt * 38;
        const flicker = 0.85 + Math.sin(flamePhase) * 0.25;
        boostFlame.scale.set(1, flicker, 1);
        centerFlame.scale.set(1, flicker * 1.05, 1);
        flameMat.color.setHex(Math.sin(flamePhase * 1.7) > 0 ? 0xff9e2c : 0xfff08a);
      }
    }
  };
}
