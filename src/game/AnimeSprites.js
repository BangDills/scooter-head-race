/**
 * Sprite vektor anime Canvas 2D bergaya OutRun / Horizon Chase:
 * garis tinta gelap tegas (ink outline), warna datar cel-shaded cerah,
 * dan nol file gambar eksternal agar loading instan & 60 FPS di HP kentang.
 */

const INK = '#1d1615';

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function drawScooterSprite(ctx, x, y, scale, opts) {
  if (scale < 0.04) return;
  const {
    palette,
    lean = 0,
    nitroActive = false,
    braking = false,
    tuck = false,
    speed = 0,
    timeSec = 0,
    name = '',
    isPlayer = false,
    blink = false
  } = opts;

  if (blink) return;

  ctx.save();
  ctx.translate(x, y);

  // Bayangan elips di atas aspal
  ctx.fillStyle = 'rgba(24, 15, 12, 0.38)';
  ctx.beginPath();
  ctx.ellipse(lean * 18 * scale, -4 * scale, 48 * scale, 13 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Miring tubuh skuter saat menikung
  ctx.rotate(lean * 0.55);
  const bob = speed > 4 ? Math.sin(timeSec * 18 + (isPlayer ? 0 : 2)) * 2.2 * scale : 0;
  ctx.translate(0, bob);
  ctx.scale(scale, scale);

  const lw = Math.max(1.4, Math.min(3.4, 2.8));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;

  // Kepulan asap / debu ban saat ngebut atau miring tajam
  if (speed > 18 && (Math.abs(lean) > 0.14 || nitroActive)) {
    const puff = Math.sin(timeSec * 22) * 4;
    ctx.save();
    ctx.fillStyle = nitroActive ? 'rgba(255, 240, 179, 0.72)' : 'rgba(255, 245, 232, 0.55)';
    ctx.beginPath();
    ctx.arc(-28 + puff, -10, 13, 0, Math.PI * 2);
    ctx.arc(28 - puff, -10, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Api turbo anime di knalpot saat Nitro aktif
  if (nitroActive && speed > 6) {
    const flicker = 0.85 + Math.sin(timeSec * 42) * 0.25;
    ctx.save();
    ctx.fillStyle = '#ff7b29';
    ctx.beginPath();
    ctx.moveTo(22, -22);
    ctx.lineTo(34, -22);
    ctx.lineTo(28 + lean * 8, 22 * flicker);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffe566';
    ctx.beginPath();
    ctx.moveTo(25, -22);
    ctx.lineTo(31, -22);
    ctx.lineTo(28 + lean * 5, 10 * flicker);
    ctx.closePath();
    ctx.fill();

    // Api tengah kecil untuk efek dorongan kencang
    ctx.fillStyle = '#38e8d4';
    ctx.beginPath();
    ctx.moveTo(-10, -16);
    ctx.lineTo(10, -16);
    ctx.lineTo(0, 18 * flicker);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Roda belakang
  ctx.fillStyle = '#21242b';
  roundRectPath(ctx, -11, -34, 22, 34, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#47505c';
  ctx.fillRect(-3, -30, 6, 20);

  // Knalpot krom di sisi kanan
  ctx.fillStyle = '#d7dee6';
  roundRectPath(ctx, 22, -32, 13, 18, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2b2d34';
  ctx.beginPath();
  ctx.ellipse(28.5, -18, 4.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bodi belakang skuter membulat (teardrop retro Vespa)
  ctx.fillStyle = palette.body;
  ctx.beginPath();
  ctx.ellipse(0, -48, 36, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Bayangan cel-shading bawah bodi
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -48, 34.5, 28.5, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = palette.shade;
  ctx.beginPath();
  ctx.ellipse(6, -34, 38, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  // Highlight anime mengilap di sisi kiri atas bodi
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.ellipse(-16, -60, 12, 6, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Garis aksen putih di bodi belakang
  ctx.fillStyle = palette.accent;
  roundRectPath(ctx, -31, -54, 14, 7, 3);
  ctx.fill();
  roundRectPath(ctx, 17, -54, 14, 7, 3);
  ctx.fill();

  // Plat nomor putih kecil
  ctx.fillStyle = '#fff9f0';
  roundRectPath(ctx, -13, -38, 26, 15, 3);
  ctx.fill();
  ctx.stroke();

  // Lampu rem belakang merah (menyala terang saat mengerem)
  ctx.fillStyle = braking ? '#ff2a2a' : '#d92626';
  roundRectPath(ctx, -14, -64, 28, 12, 4);
  ctx.fill();
  ctx.stroke();
  if (braking) {
    ctx.fillStyle = 'rgba(255, 90, 90, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, -58, 24, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Jok kulit cokelat
  ctx.fillStyle = '#5c3822';
  roundRectPath(ctx, -20, -82, 40, 20, 8);
  ctx.fill();
  ctx.stroke();

  // Kaki & sepatu pengendara (jeans biru anime)
  ctx.fillStyle = '#3b6790';
  roundRectPath(ctx, -28, -90, 16, 36, 6);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, 12, -90, 16, 36, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#26201f';
  roundRectPath(ctx, -30, -56, 17, 10, 4);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, 13, -56, 17, 10, 4);
  ctx.fill();
  ctx.stroke();

  // Setang & spion bulat di kiri-kanan
  ctx.fillStyle = '#dce4ec';
  ctx.beginPath();
  ctx.moveTo(-34, -124);
  ctx.lineTo(-42, -138);
  ctx.moveTo(34, -124);
  ctx.lineTo(42, -138);
  ctx.stroke();

  ctx.fillStyle = '#eef5ff';
  ctx.beginPath();
  ctx.arc(-44, -142, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(44, -142, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Punggung & jaket pengendara (menunduk saat tuck-in / turbo)
  const tuckOffset = nitroActive ? 14 : tuck ? 8 : 0;
  ctx.translate(0, tuckOffset);

  // Lengan ke setang
  ctx.fillStyle = palette.jacket;
  ctx.beginPath();
  ctx.moveTo(-22, -124);
  ctx.lineTo(-39, -112 - tuckOffset * 0.5);
  ctx.lineTo(-35, -100 - tuckOffset * 0.5);
  ctx.lineTo(-18, -108);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(22, -124);
  ctx.lineTo(39, -112 - tuckOffset * 0.5);
  ctx.lineTo(35, -100 - tuckOffset * 0.5);
  ctx.lineTo(18, -108);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Jaket utama
  ctx.fillStyle = palette.jacket;
  roundRectPath(ctx, -26, -134, 52, 56, 16);
  ctx.fill();
  ctx.stroke();

  // Strip racing putih di punggung jaket
  ctx.fillStyle = '#fff9f0';
  ctx.fillRect(-24, -114, 48, 9);
  ctx.strokeRect(-24, -114, 48, 9);

  // Syal kecil / kerah berkibar
  const flap = Math.sin(timeSec * 16) * (speed > 10 ? 7 : 2);
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.moveTo(-14, -132);
  ctx.lineTo(14, -132);
  ctx.lineTo(18 + flap, -122);
  ctx.lineTo(-10 + flap * 0.6, -125);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Helm bulat anime dengan garis & kilap
  ctx.fillStyle = palette.helmet;
  ctx.beginPath();
  ctx.arc(0, -152, 23, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Strip helm
  ctx.fillStyle = palette.body;
  roundRectPath(ctx, -5, -174, 10, 40, 4);
  ctx.fill();

  // Highlight lengkung di helm
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-9, -162, 7, 3.8, -0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Nametag mengambang di atas helm (lawan AI & teman multiplayer)
  if (name && scale > 0.14) {
    ctx.save();
    const tagY = y - 196 * scale + bob;
    const fontSize = Math.max(10, Math.min(14, Math.round(13 * Math.max(0.78, scale))));
    ctx.font = `800 ${fontSize}px Outfit, system-ui, sans-serif`;
    const clean = String(name).trim().slice(0, 14);
    const tw = ctx.measureText(clean).width;
    const pw = tw + 26;
    const ph = fontSize + 10;
    const px = x - pw * 0.5;
    const py = tagY - ph;

    ctx.fillStyle = 'rgba(22, 16, 13, 0.84)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, px, py, pw, ph, ph * 0.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = palette.body;
    ctx.beginPath();
    ctx.arc(px + 10, py + ph * 0.5, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fffaf4';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean, px + 18, py + ph * 0.5 + 0.5);
    ctx.restore();
  }
}

export function drawCarSprite(ctx, x, y, scale, colorHex, isVan) {
  if (scale < 0.03) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const w = isVan ? 132 : 124;
  const bodyH = isVan ? 66 : 44;
  const cabH = isVan ? 42 : 34;

  // Bayangan
  ctx.fillStyle = 'rgba(24, 15, 12, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, -2, w * 0.55, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';

  // Ban kiri & kanan
  ctx.fillStyle = '#1f2229';
  roundRectPath(ctx, -w * 0.45, -24, 24, 24, 6);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, w * 0.45 - 24, -24, 24, 24, 6);
  ctx.fill();
  ctx.stroke();

  // Bodi utama
  ctx.fillStyle = colorHex;
  roundRectPath(ctx, -w * 0.5, -14 - bodyH, w, bodyH, 10);
  ctx.fill();
  ctx.stroke();

  // Kabin & kaca belakang anime
  const cabW = isVan ? w * 0.88 : w * 0.78;
  ctx.fillStyle = colorHex;
  roundRectPath(ctx, -cabW * 0.5, -14 - bodyH - cabH, cabW, cabH + 6, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#243a4f';
  roundRectPath(ctx, -cabW * 0.42, -14 - bodyH - cabH + 7, cabW * 0.84, cabH - 8, 6);
  ctx.fill();
  ctx.stroke();

  // Pantulan diagonal di kaca belakang
  ctx.fillStyle = 'rgba(255, 240, 210, 0.35)';
  ctx.beginPath();
  ctx.moveTo(-cabW * 0.3, -14 - bodyH - 4);
  ctx.lineTo(-cabW * 0.12, -14 - bodyH - cabH + 9);
  ctx.lineTo(cabW * 0.02, -14 - bodyH - cabH + 9);
  ctx.lineTo(-cabW * 0.16, -14 - bodyH - 4);
  ctx.closePath();
  ctx.fill();

  // Lampu belakang merah
  ctx.fillStyle = '#ff3838';
  roundRectPath(ctx, -w * 0.46, -14 - bodyH * 0.65, 26, 13, 4);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, w * 0.46 - 26, -14 - bodyH * 0.65, 26, 13, 4);
  ctx.fill();
  ctx.stroke();

  // Plat nomor
  ctx.fillStyle = '#fff9f0';
  roundRectPath(ctx, -18, -14 - bodyH * 0.56, 36, 14, 3);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawConeClusterSprite(ctx, x, y, scale) {
  if (scale < 0.03) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';

  [-28, 28].forEach((ox) => {
    ctx.fillStyle = '#24201f';
    roundRectPath(ctx, ox - 20, -10, 40, 10, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ff6b2b';
    ctx.beginPath();
    ctx.moveTo(ox - 15, -10);
    ctx.lineTo(ox - 5, -56);
    ctx.lineTo(ox + 5, -56);
    ctx.lineTo(ox + 15, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff8f0';
    ctx.beginPath();
    ctx.moveTo(ox - 11, -26);
    ctx.lineTo(ox - 8, -39);
    ctx.lineTo(ox + 8, -39);
    ctx.lineTo(ox + 11, -26);
    ctx.closePath();
    ctx.fill();
  });

  ctx.restore();
}

export function drawPalmTreeSprite(ctx, x, y, scale, flip = false) {
  if (scale < 0.025) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -scale : scale, scale);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';

  // Batang melengkung tropis
  ctx.fillStyle = '#8b5e3c';
  ctx.beginPath();
  ctx.moveTo(-16, 0);
  ctx.quadraticCurveTo(-24, -140, 22, -260);
  ctx.lineTo(42, -254);
  ctx.quadraticCurveTo(4, -140, 16, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Daun palem anime berlapis
  const cx = 32;
  const cy = -256;
  const fronds = [
    { angle: -2.55, len: 120, color: '#2b7a4b' },
    { angle: -2.0, len: 132, color: '#3b9b5e' },
    { angle: -1.15, len: 118, color: '#45b26b' },
    { angle: -0.45, len: 126, color: '#3b9b5e' },
    { angle: 0.2, len: 112, color: '#2b7a4b' },
    { angle: 2.8, len: 105, color: '#25663f' }
  ];
  for (const f of fronds) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(f.angle);
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(f.len * 0.5, -28, f.len, 12);
    ctx.quadraticCurveTo(f.len * 0.55, -2, 0, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

export function drawHouseSprite(ctx, x, y, scale, colorHex = '#f6d8ae') {
  if (scale < 0.025) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';

  // Dinding rumah pesisir
  ctx.fillStyle = colorHex;
  roundRectPath(ctx, -110, -148, 220, 148, 6);
  ctx.fill();
  ctx.stroke();

  // Atap genteng terakota
  ctx.fillStyle = '#c84b31';
  ctx.beginPath();
  ctx.moveTo(-130, -142);
  ctx.lineTo(-78, -214);
  ctx.lineTo(78, -214);
  ctx.lineTo(130, -142);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Jendela hangat
  ctx.fillStyle = '#ffe599';
  roundRectPath(ctx, -78, -108, 48, 44, 4);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, 30, -108, 48, 44, 4);
  ctx.fill();
  ctx.stroke();

  // Pintu kayu
  ctx.fillStyle = '#6c4128';
  roundRectPath(ctx, -18, -68, 36, 68, 4);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawLampSprite(ctx, x, y, scale, side = -1) {
  if (scale < 0.025) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side > 0 ? -scale : scale, scale);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;

  ctx.fillStyle = '#4a5568';
  ctx.fillRect(-5, -210, 10, 210);
  ctx.strokeRect(-5, -210, 10, 210);

  ctx.beginPath();
  ctx.moveTo(0, -206);
  ctx.lineTo(48, -206);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#4a5568';
  ctx.stroke();

  ctx.fillStyle = '#fff5c2';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(52, -200, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawChevronSignSprite(ctx, x, y, scale, dir = 1) {
  if (scale < 0.03) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;

  // Tiang
  ctx.fillStyle = '#9aa5b1';
  ctx.fillRect(-4, -62, 8, 62);
  ctx.strokeRect(-4, -62, 8, 62);

  // Papan rambu kuning-hitam gaya anime
  ctx.fillStyle = '#ffd166';
  roundRectPath(ctx, -26, -104, 52, 46, 5);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (dir > 0) {
    ctx.moveTo(-10, -94);
    ctx.lineTo(10, -81);
    ctx.lineTo(-10, -68);
  } else {
    ctx.moveTo(10, -94);
    ctx.lineTo(-10, -81);
    ctx.lineTo(10, -68);
  }
  ctx.stroke();

  ctx.restore();
}

export function drawCoinSprite(ctx, x, y, scale, timeSec) {
  if (scale < 0.025) return;
  ctx.save();
  ctx.translate(x, y - 34 * scale);
  const spinX = Math.max(0.28, Math.abs(Math.cos(timeSec * 4.5)));
  ctx.scale(scale * spinX, scale);

  ctx.fillStyle = '#ffd43b';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ff9f1c';
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawGantrySprite(ctx, leftX, rightX, baseY, scale, label, bg) {
  if (scale < 0.02) return;
  const poleW = Math.max(3, 18 * scale);
  const h = 230 * scale;
  const boardH = Math.max(14, 58 * scale);
  const boardY = baseY - h;

  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, 2.8 * scale);

  // Tiang kiri & kanan
  ctx.fillStyle = '#e6edf5';
  ctx.fillRect(leftX - poleW, boardY, poleW, h);
  ctx.strokeRect(leftX - poleW, boardY, poleW, h);
  ctx.fillRect(rightX, boardY, poleW, h);
  ctx.strokeRect(rightX, boardY, poleW, h);

  // Papan spanduk
  ctx.fillStyle = bg;
  ctx.fillRect(leftX - poleW * 0.5, boardY, rightX - leftX + poleW, boardH);
  ctx.strokeRect(leftX - poleW * 0.5, boardY, rightX - leftX + poleW, boardH);

  // Teks spanduk
  if (boardH > 16) {
    ctx.fillStyle = '#fffaf4';
    ctx.font = `900 ${Math.round(boardH * 0.52)}px Outfit, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, (leftX + rightX) * 0.5, boardY + boardH * 0.52, rightX - leftX - 8);
  }

  ctx.restore();
}
