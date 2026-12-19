/**
 * Художественная графика рельефа фэнтези-атласа в стиле тушь + акварель (по референсам 1–3):
 * 1) Каскадные горные хребты с изогнутыми гребнями, штриховкой теневых склонов и снежными шапками
 * 2) Плотные сросшиеся лесные массивы с тушевым внешним контуром и многослойной листвой / ельниками.
 */

function seededRand(seed) {
  let h = seed >>> 0;
  return () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return (h >>> 0) / 4294967296;
  };
}

function hashId(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function drawInkMountainPeak(ctx, x, y, w, h, hasSnow, tilt, cfg) {
  const halfW = w * 0.5;
  const topX = x + tilt * w * 0.14;
  const topY = y - h;
  const ridgeMidX = topX + (tilt >= 0 ? -w * 0.05 : w * 0.06);
  const ridgeMidY = topY + h * 0.52;
  const baseMidX = x + w * 0.06;
  const baseMidY = y + h * 0.10;

  ctx.fillStyle = cfg.mountainCastShadow;
  ctx.beginPath();
  ctx.moveTo(topX + halfW * 0.2, topY + h * 0.32);
  ctx.lineTo(x + halfW * 1.42, y + h * 0.12);
  ctx.lineTo(x + halfW * 0.72, y + h * 0.22);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = cfg.mountainLightColor;
  ctx.beginPath();
  ctx.moveTo(topX, topY);
  ctx.lineTo(x - halfW * 0.55, topY + h * 0.56);
  ctx.lineTo(x - halfW, y);
  ctx.lineTo(baseMidX, baseMidY);
  ctx.lineTo(ridgeMidX, ridgeMidY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = cfg.mountainShadowColor;
  ctx.beginPath();
  ctx.moveTo(topX, topY);
  ctx.lineTo(ridgeMidX, ridgeMidY);
  ctx.lineTo(baseMidX, baseMidY);
  ctx.lineTo(x + halfW, y);
  ctx.lineTo(x + halfW * 0.62, topY + h * 0.52);
  ctx.closePath();
  ctx.fill();

  if (hasSnow) {
    const sH = h * 0.44;
    const sWL = halfW * 0.48;
    const sWR = halfW * 0.44;
    ctx.fillStyle = cfg.mountainSnowColor;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.lineTo(topX - sWL, topY + sH);
    ctx.lineTo(topX - sWL * 0.35, topY + sH * 0.80);
    ctx.lineTo(ridgeMidX, topY + sH * 1.04);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = cfg.mountainSnowShadow;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.lineTo(ridgeMidX, topY + sH * 1.04);
    ctx.lineTo(topX + sWR * 0.38, topY + sH * 0.82);
    ctx.lineTo(topX + sWR, topY + sH * 0.96);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = cfg.mountainHatchColor;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let s = 1; s <= 3; s += 1) {
    const t = s / 4;
    const sx = topX + (baseMidX - topX) * t + (s === 2 ? -1 : 0.5);
    const sy = topY + (baseMidY - topY) * t;
    const ex = topX + (x + halfW - topX) * (t + 0.16);
    const ey = topY + (y - topY) * (t + 0.16);
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
  }
  ctx.stroke();

  ctx.strokeStyle = cfg.mountainInkColor;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(x - halfW, y);
  ctx.lineTo(x - halfW * 0.55, topY + h * 0.56);
  ctx.lineTo(topX, topY);
  ctx.lineTo(x + halfW * 0.62, topY + h * 0.52);
  ctx.lineTo(x + halfW, y);
  ctx.moveTo(topX, topY);
  ctx.lineTo(ridgeMidX, ridgeMidY);
  ctx.lineTo(baseMidX, baseMidY);
  ctx.stroke();
}

function drawDenseForestCluster(ctx, p, span, biome, rnd, cfg) {
  const palette = cfg.treeColors[biome] || cfg.treeColors.temperate_forest;
  const isConifer = biome === 'taiga' || biome === 'snow_taiga';
  const isSnowy = biome === 'snow_taiga';
  const count = span > 58 ? 13 : 9;
  const trees = [];

  for (let k = 0; k < count; k += 1) {
    const ang = (k / count) * Math.PI * 2 + rnd() * 0.65;
    const ring = k < 3 ? 0.08 + rnd() * 0.12 : 0.16 + rnd() * 0.26;
    const r = Math.min(8.5, Math.max(4.4, span * (0.09 + rnd() * 0.042)));
    trees.push({
      x: p.center.x + Math.cos(ang) * span * ring,
      y: p.center.y + Math.sin(ang) * span * ring * 0.86,
      r,
      color: palette[Math.floor(rnd() * palette.length)],
    });
  }
  trees.sort((a, b) => a.y - b.y);

  ctx.fillStyle = cfg.treeShadowColor;
  ctx.beginPath();
  for (let k = 0; k < trees.length; k += 1) {
    const t = trees[k];
    ctx.moveTo(t.x + t.r * 1.35, t.y + t.r * 0.45);
    ctx.ellipse(t.x + t.r * 0.35, t.y + t.r * 0.45, t.r * 1.05, t.r * 0.62, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  if (isConifer) {
    for (let k = 0; k < trees.length; k += 1) {
      const t = trees[k];
      ctx.fillStyle = t.color;
      ctx.strokeStyle = cfg.forestOutlineColor;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y - t.r * 1.65);
      ctx.lineTo(t.x - t.r * 0.88, t.y + t.r * 0.45);
      ctx.lineTo(t.x + t.r * 0.88, t.y + t.r * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (isSnowy) {
        ctx.fillStyle = cfg.snowTreeHighlightColor;
        ctx.beginPath();
        ctx.moveTo(t.x, t.y - t.r * 1.65);
        ctx.lineTo(t.x - t.r * 0.42, t.y - t.r * 0.55);
        ctx.lineTo(t.x + t.r * 0.42, t.y - t.r * 0.55);
        ctx.closePath();
        ctx.fill();
      }
    }
    return;
  }

  ctx.fillStyle = cfg.forestOutlineColor;
  ctx.beginPath();
  for (let k = 0; k < trees.length; k += 1) {
    const t = trees[k];
    ctx.moveTo(t.x + t.r + 1.1, t.y);
    ctx.arc(t.x, t.y, t.r + 1.1, 0, Math.PI * 2);
  }
  ctx.fill();

  for (let k = 0; k < trees.length; k += 1) {
    const t = trees[k];
    ctx.fillStyle = t.color;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = cfg.treeHighlightColor;
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.28, t.y - t.r * 0.30, t.r * 0.46, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function renderReliefDetails(ctx, provinces, renderCfg) {
  const cfg = renderCfg.reliefDetails;
  if (!cfg || provinces.length === 0) return;

  const sorted = provinces.slice().sort((a, b) => a.center.y - b.center.y);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (let i = 0; i < sorted.length; i += 1) {
    const p = sorted[i];
    const biome = p.terrain || p.biome;
    const b = p.bbox;
    if (!b) continue;
    const span = Math.min(b.maxX - b.minX, b.maxY - b.minY);
    if (span < 15) continue;

    const rnd = seededRand(hashId(p.id) ^ Math.round(p.center.x * 13));
    const hVal = p.heightAboveSea ?? p.elevation ?? 0.3;

    if (biome === 'mountains' || (biome === 'glacier' && hVal > 0.54)) {
      const peakCount = span > 56 ? 5 : 4;
      const peaks = [];
      for (let k = 0; k < peakCount; k += 1) {
        const isMain = k === 0;
        const ox = isMain ? (rnd() - 0.5) * span * 0.18 : (rnd() - 0.5) * span * 0.62;
        const oy = isMain ? (rnd() - 0.5) * span * 0.14 : (rnd() - 0.5) * span * 0.44 + span * 0.08;
        const pw = Math.min(44, Math.max(15, span * (isMain ? 0.54 : 0.30 + rnd() * 0.18)));
        const ph = pw * (isMain ? 0.78 : 0.62 + rnd() * 0.22);
        peaks.push({ x: p.center.x + ox, y: p.center.y + oy, w: pw, h: ph, tilt: rnd() - 0.5 });
      }
      peaks.sort((a, bPk) => a.y - bPk.y);
      const snow = biome === 'glacier' || hVal >= cfg.mountainSnowMinHeight;
      for (let k = 0; k < peaks.length; k += 1) {
        drawInkMountainPeak(ctx, peaks[k].x, peaks[k].y, peaks[k].w, peaks[k].h, snow, peaks[k].tilt, cfg);
      }
    } else if (
      biome === 'temperate_forest' ||
      biome === 'taiga' ||
      biome === 'snow_taiga' ||
      biome === 'jungle'
    ) {
      drawDenseForestCluster(ctx, p, span, biome, rnd, cfg);
    }
  }
  ctx.restore();
}
