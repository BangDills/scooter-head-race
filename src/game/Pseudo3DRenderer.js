import { HALF_ROAD, ROAD_WIDTH, RACE_LENGTH, getTrackPoint } from './TrackBuilder.js';
import { getPaletteById } from './ScooterMesh.js';
import {
  drawScooterSprite,
  drawCarSprite,
  drawConeClusterSprite,
  drawPalmTreeSprite,
  drawHouseSprite,
  drawLampSprite,
  drawChevronSignSprite,
  drawCoinSprite,
  drawGantrySprite
} from './AnimeSprites.js';

/**
 * Engine render Canvas 2D Pseudo-3D bergaya OutRun / Horizon Chase Anime:
 * super ringan (nol WebGL, nol shader), mulus 60 FPS di HP sambil menjalankan MediaPipe.
 */
export class Pseudo3DRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.lowPower = false;
    this.width = 390;
    this.height = 844;
    this.dpr = 1;

    this.segLength = 2.5; // Panjang 1 segmen aspal halus Pseudo-3D (meter)
    this.drawDistance = 108; // Jumlah segmen yang digambar (270m ke depan)
    this.skyScroll = 0;
    this.shakeIntensity = 0;
    this.particles = [];

    this.resize();
  }

  setLowPower(enabled) {
    this.lowPower = Boolean(enabled);
    this.drawDistance = this.lowPower ? 80 : 108;
    this.resize();
  }

  resize() {
    const cssW = this.canvas.clientWidth || window.innerWidth || 390;
    const cssH = this.canvas.clientHeight || window.innerHeight || 844;
    this.width = cssW;
    this.height = cssH;
    const maxDpr = this.lowPower ? 1.0 : 1.5;
    this.dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.canvas.width = Math.max(1, Math.round(cssW * this.dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  addShake(amount) {
    this.shakeIntensity = Math.min(18, this.shakeIntensity + amount * 26);
  }

  burstCrash() {
    for (let i = 0; i < 14; i++) {
      this.particles.push({
        x: this.width * 0.5 + (Math.random() - 0.5) * 40,
        y: this.height * 0.72 + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 260,
        vy: -80 - Math.random() * 200,
        r: 4 + Math.random() * 5,
        color: i % 2 === 0 ? '#ff6b2b' : '#ffe066',
        life: 0.45 + Math.random() * 0.25,
        age: 0
      });
    }
  }

  burstNitroPad() {
    for (let i = 0; i < 10; i++) {
      this.particles.push({
        x: this.width * 0.5 + (Math.random() - 0.5) * 60,
        y: this.height * 0.78,
        vx: (Math.random() - 0.5) * 180,
        vy: -120 - Math.random() * 140,
        r: 4 + Math.random() * 4,
        color: i % 2 === 0 ? '#2ec4b6' : '#fff3b0',
        life: 0.35 + Math.random() * 0.2,
        age: 0
      });
    }
  }

  _drawPoly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  _drawSkyAndBackdrop(horizonY, timeSec, curvature) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    // Parallax lembut mengikuti tikungan
    this.skyScroll += curvature * 420;
    const sunX = w * 0.5 + Math.sin(this.skyScroll * 0.002) * w * 0.14;

    // Langit gradasi pastel-sunset anime
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0.0, '#3a6fa3');
    skyGrad.addColorStop(0.38, '#7aa4c7');
    skyGrad.addColorStop(0.68, '#f6b180');
    skyGrad.addColorStop(1.0, '#ff8859');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizonY + 4);

    // Matahari senja besar retro-anime dengan ring halo tipis
    const sunR = Math.min(w, h) * 0.165;
    const haloGrad = ctx.createRadialGradient(sunX, horizonY, sunR * 0.4, sunX, horizonY, sunR * 2.1);
    haloGrad.addColorStop(0, 'rgba(255, 232, 160, 0.72)');
    haloGrad.addColorStop(0.55, 'rgba(255, 148, 92, 0.25)');
    haloGrad.addColorStop(1, 'rgba(255, 130, 80, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(sunX, horizonY, sunR * 2.1, Math.PI, 0);
    ctx.fill();

    const sunGrad = ctx.createLinearGradient(0, horizonY - sunR, 0, horizonY);
    sunGrad.addColorStop(0, '#fff4bf');
    sunGrad.addColorStop(0.65, '#ffc45e');
    sunGrad.addColorStop(1, '#ff7b47');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, horizonY, sunR, Math.PI, 0);
    ctx.fill();

    // Awan anime geometris datar (cream highlight + peach underside)
    const drawCloud = (cx, cy, cw, ch) => {
      const px = ((cx - this.skyScroll * 0.08) % (w + cw * 2) + (w + cw * 2)) % (w + cw * 2) - cw;
      ctx.fillStyle = '#f7b999';
      ctx.beginPath();
      ctx.ellipse(px, cy + ch * 0.22, cw * 0.56, ch * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff5e4';
      ctx.beginPath();
      ctx.ellipse(px, cy, cw * 0.46, ch * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(px - cw * 0.28, cy + ch * 0.08, cw * 0.28, ch * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(px + cw * 0.28, cy + ch * 0.08, cw * 0.3, ch * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawCloud(w * 0.24, horizonY * 0.38, w * 0.36, 36);
    drawCloud(w * 0.78, horizonY * 0.28, w * 0.42, 40);
    drawCloud(w * 0.52, horizonY * 0.56, w * 0.28, 28);

    // Burung camar anime sederhana
    ctx.strokeStyle = 'rgba(42, 34, 46, 0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const bx = ((w * (0.2 + i * 0.28) + timeSec * (12 + i * 4)) % (w + 40)) - 20;
      const by = horizonY * (0.32 + (i % 2) * 0.12) + Math.sin(timeSec * 3.5 + i) * 5;
      const wing = Math.sin(timeSec * 6.5 + i * 2) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 9, by + wing);
      ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 4, bx + 9, by + wing);
      ctx.stroke();
    }

    // Siluet tebing pantai kanan (jauh)
    ctx.fillStyle = '#8b6f86';
    ctx.beginPath();
    ctx.moveTo(w * 0.52, horizonY + 2);
    ctx.quadraticCurveTo(w * 0.68, horizonY - 46, w * 0.85, horizonY - 30);
    ctx.lineTo(w, horizonY - 58);
    ctx.lineTo(w, horizonY + 2);
    ctx.closePath();
    ctx.fill();

    // Siluet pulau kiri (jauh)
    ctx.fillStyle = '#6f85a3';
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 2);
    ctx.lineTo(0, horizonY - 22);
    ctx.quadraticCurveTo(w * 0.12, horizonY - 34, w * 0.26, horizonY + 2);
    ctx.closePath();
    ctx.fill();

    // Latar tanah & laut pesisir di bawah cakrawala
    const seaGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    seaGrad.addColorStop(0, '#3ca0b8');
    seaGrad.addColorStop(0.28, '#2b869e');
    seaGrad.addColorStop(1, '#d9b382');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Kilau pantulan matahari di laut sebelah kiri
    ctx.fillStyle = 'rgba(255, 224, 150, 0.42)';
    for (let i = 0; i < 6; i++) {
      const sy = horizonY + 6 + i * 10;
      const sw = 48 + i * 14;
      const sx = Math.min(w * 0.42, sunX) - sw * 0.5 + Math.sin(timeSec * 3 + i) * 6;
      ctx.fillRect(sx, sy, sw, 3.5);
    }
  }

  _drawScreenParticles(dt) {
    const ctx = this.ctx;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
      const alpha = 1 - p.age / p.life;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#1d1615';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  _drawComicSpeedStreaks(nitroActive, speedRatio, timeSec) {
    if (!nitroActive && speedRatio < 0.86) return;
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const count = nitroActive ? 10 : 4;
    ctx.save();
    ctx.strokeStyle = nitroActive ? 'rgba(255, 245, 210, 0.58)' : 'rgba(255, 245, 224, 0.25)';
    ctx.lineWidth = nitroActive ? 3 : 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const seed = (i * 137.5 + timeSec * 180) % 100;
      const side = i % 2 === 0 ? 1 : -1;
      const y1 = h * (0.28 + (seed / 100) * 0.62);
      const x1 = w * 0.5 + side * (w * (0.28 + ((i * 19) % 20) * 0.01));
      const len = 34 + (i % 3) * 26;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + side * len * 0.45, y1 + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  render({ state, dt, timeSec, physics, playerPalette, playerName, track, racerAI }) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const isPortrait = h >= w;
    const isShowcase =
      state === 'menu' || state === 'mp-entry' || state === 'lobby' || state === 'calibrating';

    // Turunkan intensitas camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.2) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.7;
      this.shakeIntensity *= Math.exp(-9 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    const camDist = isShowcase ? 7.8 : 6.8;
    const camHeight = isShowcase ? 2.0 : 2.65;
    const baseHorizonY = isShowcase
      ? isPortrait
        ? h * 0.27
        : h * 0.36
      : isPortrait
        ? h * 0.39
        : h * 0.43;

    const playerZ = isShowcase ? 10.0 : physics.z;
    const playerPt = getTrackPoint(playerZ);
    const baseCamZ = playerZ - camDist;
    const camX = playerPt.x + (isShowcase ? 0 : physics.laneX * 0.65);
    const camY = playerPt.y + camHeight + (!isShowcase && physics.nitroActive ? -0.14 : 0);

    // FOV dinamis sedikit saat Nitro Boost
    const camDepth = (isPortrait ? 0.80 : 0.90) * (!isShowcase && physics.nitroActive ? 0.92 : 1.0);
    const roadScreenScale = isPortrait ? w * 0.68 : w * 0.56;
    const yScale = isPortrait ? h * 1.08 : h * 0.96;
    const horizonY = baseHorizonY + shakeY - playerPt.dy * 18;
    const maxDrawDist = this.drawDistance * this.segLength;

    this._drawSkyAndBackdrop(
      horizonY,
      timeSec,
      isShowcase ? 0 : playerPt.curvature * physics.speed * dt
    );

    // Proyeksi segmen halus dekat -> jauh dengan floating near-plane slice & hill clipping
    const zNear = baseCamZ + 1.1;
    const firstBoundary = Math.ceil((zNear + 0.05) / this.segLength) * this.segLength;
    const slices = [];
    let maxY = h;

    for (let n = 0; n < this.drawDistance; n++) {
      const z1 = n === 0 ? zNear : firstBoundary + (n - 1) * this.segLength;
      const z2 = n === 0 ? firstBoundary : z1 + this.segLength;
      if (z2 - z1 < 0.05) continue;

      const relZ1 = z1 - baseCamZ;
      const relZ2 = z2 - baseCamZ;
      if (relZ2 <= 1.1) continue;

      const p1 = getTrackPoint(z1);
      const p2 = getTrackPoint(z2);

      const s1 = camDepth / Math.max(1.1, relZ1);
      const s2 = camDepth / Math.max(1.1, relZ2);

      const x1 = w * 0.5 + (p1.x - camX) * s1 * roadScreenScale + shakeX;
      const y1 = horizonY + (camY - p1.y) * s1 * yScale;
      const w1 = HALF_ROAD * s1 * roadScreenScale;

      const x2 = w * 0.5 + (p2.x - camX) * s2 * roadScreenScale + shakeX;
      const y2 = horizonY + (camY - p2.y) * s2 * yScale;
      const w2 = HALF_ROAD * s2 * roadScreenScale;

      if (y1 <= y2) continue;
      if (y2 >= maxY) continue;

      const clipY = maxY;
      maxY = y2;

      slices.push({
        segIdx: Math.floor(z1 / this.segLength),
        z1,
        z2,
        x1,
        y1,
        w1,
        x2,
        y2,
        w2,
        s1,
        s2,
        clipY,
        postClipY: maxY
      });
    }

    // Helper mencari batas horizon bukit (clipY) untuk sprite pada koordinat z
    const getClipYAtZ = (z) => {
      if (slices.length === 0) return h;
      if (z < slices[0].z1) return h;
      let lo = 0;
      let hi = slices.length - 1;
      let idx = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (slices[mid].z1 <= z) {
          idx = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      const sl = slices[idx];
      return z <= sl.z2 + 0.01 ? sl.clipY : sl.postClipY;
    };

    const drawCheckeredBand = (sl, yt, yb, rows = 2) => {
      const sq = 8;
      for (let r = 0; r < rows; r++) {
        const t0 = r / rows;
        const t1 = (r + 1) / rows;
        const ryTop = yt + (yb - yt) * t0;
        const ryBot = yt + (yb - yt) * t1 + 0.35;
        const rxTop = sl.x2 + (sl.x1 - sl.x2) * t0;
        const rxBot = sl.x2 + (sl.x1 - sl.x2) * t1;
        const rwTop = sl.w2 + (sl.w1 - sl.w2) * t0;
        const rwBot = sl.w2 + (sl.w1 - sl.w2) * t1;
        for (let k = 0; k < sq; k++) {
          const f0 = -1 + (k / sq) * 2;
          const f1 = -1 + ((k + 1) / sq) * 2;
          this._drawPoly(
            ctx,
            rxTop + rwTop * f0, ryTop,
            rxTop + rwTop * f1, ryTop,
            rxBot + rwBot * f1, ryBot,
            rxBot + rwBot * f0, ryBot,
            (k + r) % 2 === 0 ? '#1e1b18' : '#fffaf4'
          );
        }
      }
    };

    // Konstanta lebar bahu jalan & posisi pagar pembatas metalik (meter)
    const grOffset = HALF_ROAD + 1.05;
    const curbWorldW = 0.65;
    const beachWorldW = HALF_ROAD * 1.45;
    const foamWorldW = 0.95;

    // Gambar permukaan jalan dari JAUH ke DEKAT (Painter's Algorithm + overlap anti-celah)
    for (let i = slices.length - 1; i >= 0; i--) {
      const sl = slices[i];
      const alt = Math.floor(sl.segIdx / 2) % 2 === 0;
      const dashOn = Math.abs(sl.segIdx) % 2 === 0;
      const yt = sl.y2 - 0.15;
      const yb = sl.y1 + 0.85;

      // Sisi kiri: laut biru toska -> buih ombak -> pasir pesisir
      const sandL1 = sl.x1 - sl.w1 - beachWorldW * sl.s1 * roadScreenScale;
      const sandL2 = sl.x2 - sl.w2 - beachWorldW * sl.s2 * roadScreenScale;
      const foamR1 = sandL1 + foamWorldW * sl.s1 * roadScreenScale;
      const foamR2 = sandL2 + foamWorldW * sl.s2 * roadScreenScale;

      if (sandL1 > 0 || sandL2 > 0) {
        this._drawPoly(
          ctx,
          0, yt,
          Math.max(0, sandL2), yt,
          Math.max(0, sandL1), yb,
          0, yb,
          alt ? '#28a2b8' : '#2495aa'
        );
        this._drawPoly(
          ctx,
          sandL2, yt,
          foamR2, yt,
          foamR1, yb,
          sandL1, yb,
          alt ? 'rgba(255, 255, 255, 0.72)' : 'rgba(232, 249, 255, 0.45)'
        );
      }

      const sandColor = alt ? '#e8c896' : '#e0c290';
      const grassColor = alt ? '#589d54' : '#51944e';
      this._drawPoly(
        ctx,
        foamR2, yt,
        sl.x2 - sl.w2, yt,
        sl.x1 - sl.w1, yb,
        foamR1, yb,
        sandColor
      );
      this._drawPoly(
        ctx,
        sl.x2 + sl.w2, yt,
        w, yt,
        w, yb,
        sl.x1 + sl.w1, yb,
        grassColor
      );

      // Curb merah-putih halus di kiri & kanan jalan
      const cw1 = curbWorldW * sl.s1 * roadScreenScale;
      const cw2 = curbWorldW * sl.s2 * roadScreenScale;
      const curbColor = alt ? '#e54835' : '#fff7ed';
      this._drawPoly(
        ctx,
        sl.x2 - sl.w2 - cw2, yt,
        sl.x2 - sl.w2, yt,
        sl.x1 - sl.w1, yb,
        sl.x1 - sl.w1 - cw1, yb,
        curbColor
      );
      this._drawPoly(
        ctx,
        sl.x2 + sl.w2, yt,
        sl.x2 + sl.w2 + cw2, yt,
        sl.x1 + sl.w1 + cw1, yb,
        sl.x1 + sl.w1, yb,
        curbColor
      );

      // Aspal mulus dengan kontras ultra-lembut agar tidak tampak potong-potong
      const roadColor = alt ? '#3b3f4b' : '#3e434f';
      this._drawPoly(
        ctx,
        sl.x2 - sl.w2, yt,
        sl.x2 + sl.w2, yt,
        sl.x1 + sl.w1, yb,
        sl.x1 - sl.w1, yb,
        roadColor
      );

      // Garis tepi putih solid
      const ew1 = Math.max(1.1, sl.w1 * 0.03);
      const ew2 = Math.max(0.9, sl.w2 * 0.03);
      this._drawPoly(
        ctx,
        sl.x2 - sl.w2 + ew2, yt,
        sl.x2 - sl.w2 + ew2 * 2, yt,
        sl.x1 - sl.w1 + ew1 * 2, yb,
        sl.x1 - sl.w1 + ew1, yb,
        '#fff5e6'
      );
      this._drawPoly(
        ctx,
        sl.x2 + sl.w2 - ew2 * 2, yt,
        sl.x2 + sl.w2 - ew2, yt,
        sl.x1 + sl.w1 - ew1, yb,
        sl.x1 + sl.w1 - ew1 * 2, yb,
        '#fff5e6'
      );

      // Marka tengah kuning kontinu (super rapi) & pembagi jalur putih putus-putus pendek
      const mw1 = Math.max(1.1, sl.w1 * 0.024);
      const mw2 = Math.max(0.9, sl.w2 * 0.024);
      this._drawPoly(
        ctx,
        sl.x2 - mw2, yt,
        sl.x2 + mw2, yt,
        sl.x1 + mw1, yb,
        sl.x1 - mw1, yb,
        '#ffd166'
      );

      if (dashOn) {
        [-0.5, 0.5].forEach((frac) => {
          const lx1 = sl.x1 + sl.w1 * frac;
          const lx2 = sl.x2 + sl.w2 * frac;
          this._drawPoly(
            ctx,
            lx2 - mw2 * 0.7, yt,
            lx2 + mw2 * 0.7, yt,
            lx1 + mw1 * 0.7, yb,
            lx1 - mw1 * 0.7, yb,
            'rgba(255, 248, 238, 0.85)'
          );
        });
      }

      // Garis start kotak-kotak tepat di depan grid (bawah gapura START z=14)
      if (sl.z1 <= 13.5 && sl.z2 > 13.5) {
        drawCheckeredBand(sl, yt, yb, 2);
      }

      // Garis finis kotak-kotak tepat di RACE_LENGTH
      if (sl.z1 <= RACE_LENGTH && sl.z2 > RACE_LENGTH) {
        drawCheckeredBand(sl, yt, yb, 2);
      }

      // Pagar pembatas (guardrail) metalik anime kontinu di kiri & kanan luar curb
      const gx1L = sl.x1 - grOffset * sl.s1 * roadScreenScale;
      const gx2L = sl.x2 - grOffset * sl.s2 * roadScreenScale;
      const gx1R = sl.x1 + grOffset * sl.s1 * roadScreenScale;
      const gx2R = sl.x2 + grOffset * sl.s2 * roadScreenScale;

      const railBot1 = sl.y1 - 0.36 * sl.s1 * yScale;
      const railTop1 = sl.y1 - 0.78 * sl.s1 * yScale;
      const railBot2 = sl.y2 - 0.36 * sl.s2 * yScale;
      const railTop2 = sl.y2 - 0.78 * sl.s2 * yScale;
      const railColor = alt ? '#e9eff5' : '#cdd7e2';

      if (Math.abs(sl.segIdx) % 3 === 0) {
        const pw = Math.max(1.0, 0.16 * sl.s1 * roadScreenScale);
        ctx.fillStyle = '#5c6672';
        ctx.fillRect(gx1L - pw * 0.5, railTop1, pw, Math.max(1, sl.y1 - railTop1));
        ctx.fillRect(gx1R - pw * 0.5, railTop1, pw, Math.max(1, sl.y1 - railTop1));
      }

      this._drawPoly(
        ctx,
        gx2L, railTop2 - 0.15,
        gx1L, railTop1 - 0.15,
        gx1L, railBot1 + 0.3,
        gx2L, railBot2 + 0.3,
        railColor
      );
      this._drawPoly(
        ctx,
        gx2R, railTop2 - 0.15,
        gx1R, railTop1 - 0.15,
        gx1R, railBot1 + 0.3,
        gx2R, railBot2 + 0.3,
        railColor
      );

      ctx.strokeStyle = 'rgba(29, 22, 21, 0.72)';
      ctx.lineWidth = Math.max(0.65, Math.min(1.6, sl.s1 * 11));
      ctx.beginPath();
      ctx.moveTo(gx2L, railTop2);
      ctx.lineTo(gx1L, railTop1);
      ctx.moveTo(gx2L, railBot2);
      ctx.lineTo(gx1L, railBot1);
      ctx.moveTo(gx2R, railTop2);
      ctx.lineTo(gx1R, railTop1);
      ctx.moveTo(gx2R, railBot2);
      ctx.lineTo(gx1R, railBot1);
      ctx.stroke();
    }

    // Helper proyeksi 1 objek dunia -> layar 2D (satu skala konsisten untuk semua entitas)
    const project = (worldX, worldY, worldZ) => {
      const relZ = worldZ - baseCamZ;
      if (relZ <= 1.1 || relZ > maxDrawDist) return null;
      const s = camDepth / relZ;
      const sx = w * 0.5 + (worldX - camX) * s * roadScreenScale + shakeX;
      const sy = horizonY + (camY - worldY) * s * yScale;
      return { sx, sy, s, relZ };
    };

    const drawClipped = (z, fn) => {
      const cy = getClipYAtZ(z);
      if (cy <= 1) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, cy);
      ctx.clip();
      fn();
      ctx.restore();
    };

    // Gambar Nitro Pad langsung di atas permukaan jalan (ter-clip bukit)
    for (let i = 0; i < track.nitroPads.length; i++) {
      const pad = track.nitroPads[i];
      if (pad.z < baseCamZ + 2 || pad.z > baseCamZ + maxDrawDist) continue;
      const pt = getTrackPoint(pad.z);
      const pNear = project(pt.x + pad.laneX, pt.y, pad.z - 2.6);
      const pFar = project(pt.x + pad.laneX, pt.y, pad.z + 3.2);
      if (!pNear || !pFar || pNear.sy <= pFar.sy) continue;
      const hwNear = 1.25 * pNear.s * roadScreenScale;
      const hwFar = 1.25 * pFar.s * roadScreenScale;
      const pulse = 0.7 + Math.sin(timeSec * 8 + i) * 0.2;
      drawClipped(pad.z, () => {
        this._drawPoly(
          ctx,
          pFar.sx - hwFar, pFar.sy,
          pFar.sx + hwFar, pFar.sy,
          pNear.sx + hwNear, pNear.sy,
          pNear.sx - hwNear, pNear.sy,
          `rgba(46, 224, 198, ${pulse.toFixed(2)})`
        );
        this._drawPoly(
          ctx,
          pFar.sx - hwFar * 0.55, pFar.sy,
          pFar.sx + hwFar * 0.55, pFar.sy,
          pNear.sx + hwNear * 0.55, pNear.sy,
          pNear.sx - hwNear * 0.55, pNear.sy,
          'rgba(255, 232, 120, 0.85)'
        );
      });
    }

    // Kumpulkan semua drawable termasuk PEMAIN LOKAL agar skala & depth sorting identik 100%
    const drawList = [];

    for (let i = 0; i < track.props.length; i++) {
      const pr = track.props[i];
      if (pr.z < baseCamZ + 1.5 || pr.z > baseCamZ + maxDrawDist) continue;
      const pt = getTrackPoint(pr.z);
      const proj = project(pt.x + pr.offset, pt.y, pr.z);
      if (!proj) continue;
      const pxPerMeter = proj.s * roadScreenScale;
      drawList.push({
        z: pr.z,
        draw: () => {
          if (pr.type === 'palm') {
            drawPalmTreeSprite(ctx, proj.sx, proj.sy, (pxPerMeter / 44) * pr.scale, pr.flip);
          } else if (pr.type === 'house') {
            drawHouseSprite(ctx, proj.sx, proj.sy, (pxPerMeter / 44) * pr.scale, pr.color);
          } else if (pr.type === 'lamp') {
            drawLampSprite(ctx, proj.sx, proj.sy, (pxPerMeter / 46) * pr.scale, pr.side);
          } else if (pr.type === 'chevron') {
            drawChevronSignSprite(ctx, proj.sx, proj.sy, (pxPerMeter / 46) * pr.scale, pr.dir);
          }
        }
      });
    }

    for (let i = 0; i < track.gantries.length; i++) {
      const g = track.gantries[i];
      if (g.z < baseCamZ + 2 || g.z > baseCamZ + maxDrawDist) continue;
      const pt = getTrackPoint(g.z);
      const projL = project(pt.x - HALF_ROAD - 0.5, pt.y, g.z);
      const projR = project(pt.x + HALF_ROAD + 0.5, pt.y, g.z);
      if (!projL || !projR) continue;
      const gantryScale = (projL.s * roadScreenScale) / 46;
      drawList.push({
        z: g.z,
        draw: () => {
          drawGantrySprite(ctx, projL.sx, projR.sx, projL.sy, gantryScale, g.label, g.bg);
        }
      });
    }

    for (let i = 0; i < track.coins.length; i++) {
      const c = track.coins[i];
      if (c.collected || c.z < baseCamZ + 2 || c.z > baseCamZ + maxDrawDist) continue;
      const pt = getTrackPoint(c.z);
      const proj = project(pt.x + c.laneX, pt.y, c.z);
      if (!proj) continue;
      const coinScale = (proj.s * roadScreenScale) / 44;
      drawList.push({
        z: c.z,
        draw: () => drawCoinSprite(ctx, proj.sx, proj.sy, coinScale, timeSec + i * 0.4)
      });
    }

    for (let i = 0; i < racerAI.activeTraffic.length; i++) {
      const t = racerAI.activeTraffic[i];
      if (t.z < baseCamZ + 2 || t.z > baseCamZ + maxDrawDist) continue;
      const pt = getTrackPoint(t.z);
      const proj = project(pt.x + t.laneX, pt.y, t.z);
      if (!proj) continue;
      const pxPerMeter = proj.s * roadScreenScale;
      drawList.push({
        z: t.z,
        draw: () => {
          if (t.isCone) drawConeClusterSprite(ctx, proj.sx, proj.sy, pxPerMeter / 46);
          else drawCarSprite(ctx, proj.sx, proj.sy, pxPerMeter / 50, t.color, t.isVan);
        }
      });
    }

    for (let i = 0; i < racerAI.rivals.length; i++) {
      const r = racerAI.rivals[i];
      if (!r.active || r.z < baseCamZ + 2 || r.z > baseCamZ + maxDrawDist) continue;
      const pt = getTrackPoint(r.z);
      const proj = project(pt.x + r.laneX, pt.y, r.z);
      if (!proj) continue;
      const pal = getPaletteById(r.paletteId);
      const scooterScale = (proj.s * roadScreenScale) / 41;
      drawList.push({
        z: r.z,
        draw: () => {
          drawScooterSprite(ctx, proj.sx, proj.sy, scooterScale, {
            palette: pal,
            lean: r.lean,
            nitroActive: r.nitroActive,
            speed: r.speed,
            timeSec,
            name: r.name,
            isPlayer: false
          });
        }
      });
    }

    racerAI.remotePlayers.forEach((rp) => {
      if (!rp.connected || rp.z < baseCamZ + 2 || rp.z > baseCamZ + maxDrawDist) return;
      const pt = getTrackPoint(rp.z);
      const proj = project(pt.x + rp.laneX, pt.y, rp.z);
      if (!proj) return;
      const pal = getPaletteById(rp.paletteId);
      const scooterScale = (proj.s * roadScreenScale) / 41;
      drawList.push({
        z: rp.z,
        draw: () => {
          drawScooterSprite(ctx, proj.sx, proj.sy, scooterScale, {
            palette: pal,
            lean: rp.lean,
            nitroActive: rp.nitroActive,
            braking: rp.braking,
            speed: rp.speed,
            timeSec,
            name: rp.name,
            isPlayer: false
          });
        }
      });
    });

    // Skuter pemain lokal menggunakan rumus proyeksi & skala world-space yang persis sama
    const playerProj = project(playerPt.x + physics.laneX, playerPt.y, playerZ);
    if (playerProj) {
      const playerScale = (playerProj.s * roadScreenScale) / 41;
      const blink =
        !isShowcase && physics.invulnTimer > 0 && Math.floor(physics.invulnTimer * 14) % 2 === 1;
      drawList.push({
        z: playerZ,
        draw: () => {
          drawScooterSprite(ctx, playerProj.sx, playerProj.sy, playerScale, {
            palette: playerPalette,
            lean: isShowcase ? Math.sin(timeSec * 1.1) * 0.08 : physics.lean,
            nitroActive: !isShowcase && physics.nitroActive,
            braking: !isShowcase && physics.braking,
            tuck: !isShowcase && physics.tucking,
            speed: isShowcase ? 0 : physics.speed,
            timeSec,
            name: state === 'lobby' ? playerName : '',
            isPlayer: true,
            blink
          });
        }
      });
    }

    // Urutkan jauh -> dekat lalu gambar dengan hill clipping per objek
    drawList.sort((a, b) => b.z - a.z);
    for (let i = 0; i < drawList.length; i++) {
      const item = drawList[i];
      drawClipped(item.z, item.draw);
    }

    // Efek kecepatan komik & partikel tabrakan
    if (!isShowcase) {
      this._drawComicSpeedStreaks(physics.nitroActive, physics.speedRatio, timeSec);
      this._drawScreenParticles(dt);
    }
  }
}
