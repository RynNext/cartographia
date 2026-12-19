import { traceFlatProvincePath, traceLoopsPath } from './coastGeometry.js';

/**
 * Художественные фактуры и акварельное сглаживание биомов фэнтези-атласа (профиль «Графика»):
 * - переиспользуемый scratch-буфер и однопроходное размытие стыков биомов
 * - песчаные барханы, пологие холмы, болотные протоки и камыши, арктические трещины и шхеры/льдины.
 */

let sharedScratch = null;

export function getReusableScratchBuffer(w, h) {
  const safeW = Math.max(8, Math.round(w));
  const safeH = Math.max(8, Math.round(h));
  if (!sharedScratch) {
    sharedScratch =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(safeW, safeH)
        : Object.assign(document.createElement('canvas'), { width: safeW, height: safeH });
  } else if (sharedScratch.width !== safeW || sharedScratch.height !== safeH) {
    sharedScratch.width = safeW;
    sharedScratch.height = safeH;
  }
  return sharedScratch;
}

export function renderBlendedBiomes(ctx, provinces, resolveColorFn, coastLoops, renderCfg, bounds, useLoopClip) {
  if (provinces.length === 0) return;

  ctx.save();
  if (useLoopClip && coastLoops && coastLoops.length > 0) {
    traceLoopsPath(ctx, coastLoops);
    ctx.clip('evenodd');
  }

  ctx.lineJoin = 'round';
  ctx.lineWidth = 7;
  for (let i = 0; i < provinces.length; i += 1) {
    const p = provinces[i];
    const col = resolveColorFn(p);
    traceFlatProvincePath(ctx, p);
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.fill();
    ctx.stroke();
  }

  if ('filter' in ctx && renderCfg.biomeBlendBlurPx > 0 && bounds) {
    const bw = Math.max(1, bounds.maxX - bounds.minX);
    const bh = Math.max(1, bounds.maxY - bounds.minY);
    const down = 0.35;
    const scratch = getReusableScratchBuffer(bw * down, bh * down);
    const sCtx = scratch.getContext('2d');
    sCtx.clearRect(0, 0, scratch.width, scratch.height);
    sCtx.save();
    sCtx.scale(down, down);
    sCtx.translate(-bounds.minX, -bounds.minY);
    sCtx.lineWidth = 5;
    sCtx.lineJoin = 'round';
    for (let i = 0; i < provinces.length; i += 1) {
      const p = provinces[i];
      const col = resolveColorFn(p);
      traceFlatProvincePath(sCtx, p);
      sCtx.fillStyle = col;
      sCtx.strokeStyle = col;
      sCtx.fill();
      sCtx.stroke();
    }
    sCtx.restore();

    ctx.save();
    ctx.filter = `blur(${Math.round(renderCfg.biomeBlendBlurPx * 0.65)}px)`;
    ctx.globalAlpha = renderCfg.biomeBlendAlpha;
    ctx.drawImage(scratch, bounds.minX, bounds.minY, bw, bh);
    ctx.restore();
  }

  ctx.restore();
}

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

function drawDesertDunes(ctx, cx, cy, span, rnd, cfg) {
  const count = span > 55 ? 4 : 3;
  for (let k = 0; k < count; k += 1) {
    const x = cx + (rnd() - 0.5) * span * 0.52;
    const y = cy + (rnd() - 0.5) * span * 0.44;
    const w = Math.min(26, Math.max(11, span * (0.24 + rnd() * 0.14)));
    const h = w * 0.28;

    ctx.fillStyle = cfg.duneShadowColor;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, y + h * 0.4);
    ctx.quadraticCurveTo(x - w * 0.05, y - h, x + w * 0.5, y + h * 0.35);
    ctx.quadraticCurveTo(x + w * 0.08, y + h * 0.1, x - w * 0.5, y + h * 0.4);
    ctx.fill();

    ctx.strokeStyle = cfg.duneLightColor;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.46, y + h * 0.22);
    ctx.quadraticCurveTo(x - w * 0.06, y - h * 0.95, x + w * 0.44, y + h * 0.18);
    ctx.stroke();
  }
}

function drawRollingHills(ctx, cx, cy, span, rnd, cfg, isSavanna) {
  const count = span > 55 ? 3 : 2;
  for (let k = 0; k < count; k += 1) {
    const x = cx + (rnd() - 0.5) * span * 0.46;
    const y = cy + (rnd() - 0.5) * span * 0.36;
    const w = Math.min(24, Math.max(10, span * (0.22 + rnd() * 0.12)));
    const h = w * 0.32;

    ctx.fillStyle = cfg.hillHighlightColor;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, y);
    ctx.quadraticCurveTo(x, y - h * 1.45, x + w * 0.5, y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = cfg.hillStrokeColor;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, y);
    ctx.quadraticCurveTo(x, y - h * 1.4, x + w * 0.5, y);
    ctx.moveTo(x + w * 0.12, y - h * 0.55);
    ctx.lineTo(x + w * 0.25, y - h * 0.12);
    ctx.moveTo(x + w * 0.26, y - h * 0.40);
    ctx.lineTo(x + w * 0.38, y - h * 0.06);
    ctx.stroke();

    if (isSavanna && k === 0) {
      const ax = x - w * 0.2;
      const ay = y - h * 0.2;
      ctx.strokeStyle = cfg.hillStrokeColor;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax, ay - 4.5);
      ctx.stroke();
      ctx.fillStyle = 'rgba(72, 92, 46, 0.55)';
      ctx.beginPath();
      ctx.ellipse(ax, ay - 5.2, 5.2, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawMarshPools(ctx, cx, cy, span, rnd, cfg) {
  const count = span > 55 ? 3 : 2;
  for (let k = 0; k < count; k += 1) {
    const x = cx + (rnd() - 0.5) * span * 0.45;
    const y = cy + (rnd() - 0.5) * span * 0.38;
    const rx = Math.min(13, Math.max(5, span * (0.12 + rnd() * 0.07)));
    const ry = rx * 0.42;

    ctx.fillStyle = cfg.marshWaterColor;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rnd() - 0.5) * 0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = cfg.marshReedColor;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let t = -1; t <= 1; t += 1) {
      const tx = x + t * 3.5;
      ctx.moveTo(tx, y - ry * 0.6);
      ctx.lineTo(tx + t * 0.8, y - ry * 0.6 - 4.2);
    }
    ctx.stroke();
  }
}

function drawArcticCracks(ctx, cx, cy, span, rnd, cfg) {
  ctx.strokeStyle = cfg.iceCrackColor;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  for (let k = 0; k < 3; k += 1) {
    const x = cx + (rnd() - 0.5) * span * 0.45;
    const y = cy + (rnd() - 0.5) * span * 0.4;
    const a = rnd() * Math.PI;
    const len = Math.min(18, Math.max(7, span * 0.2));
    ctx.moveTo(x - Math.cos(a) * len * 0.5, y - Math.sin(a) * len * 0.5);
    ctx.lineTo(x + Math.cos(a) * len * 0.1, y + Math.sin(a) * len * 0.1 + 2);
    ctx.lineTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5);
  }
  ctx.stroke();
}

export function renderBiomeTextures(ctx, provinces, renderCfg) {
  const cfg = renderCfg.reliefDetails;
  if (!cfg || provinces.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < provinces.length; i += 1) {
    const p = provinces[i];
    const biome = p.terrain || p.biome;
    const b = p.bbox;
    if (!b) continue;
    const span = Math.min(b.maxX - b.minX, b.maxY - b.minY);
    if (span < 18) continue;

    const rnd = seededRand(hashId(p.id) ^ 0x9e3779b9);
    if (biome === 'desert') drawDesertDunes(ctx, p.center.x, p.center.y, span, rnd, cfg);
    else if (biome === 'grassland' || biome === 'steppe' || biome === 'cold_steppe' || biome === 'savanna') {
      if ((p.heightAboveSea || 0) > 0.22 || rnd() > 0.45) {
        drawRollingHills(ctx, p.center.x, p.center.y, span, rnd, cfg, biome === 'savanna');
      }
    } else if (biome === 'marsh') drawMarshPools(ctx, p.center.x, p.center.y, span, rnd, cfg);
    else if ((biome === 'glacier' || biome === 'tundra') && (p.heightAboveSea || 0) <= 0.56) {
      drawArcticCracks(ctx, p.center.x, p.center.y, span, rnd, cfg);
    }
  }
  ctx.restore();
}

export function renderCoastalSkerries(ctx, provinces, renderCfg) {
  const cfg = renderCfg.reliefDetails;
  if (!cfg || provinces.length === 0) return;

  ctx.save();
  for (let i = 0; i < provinces.length; i += 1) {
    const p = provinces[i];
    if (!p.isCoastal || !p.edges) continue;
    const rnd = seededRand(hashId(p.id) ^ 0x517cc1b7);
    if (rnd() > 0.34) continue;

    const coastEdge = p.edges.find((e) => !e.neighborId);
    if (!coastEdge) continue;
    const mx = (coastEdge.x1 + coastEdge.x2) * 0.5;
    const my = (coastEdge.y1 + coastEdge.y2) * 0.5;
    const dx = mx - p.center.x;
    const dy = my - p.center.y;
    const len = Math.hypot(dx, dy) || 1;
    const outDist = 8 + rnd() * 11;
    const sx = mx + (dx / len) * outDist;
    const sy = my + (dy / len) * outDist;
    const r = 2.2 + rnd() * 2.8;
    const isArctic = p.biome === 'glacier' || p.biome === 'tundra';

    ctx.fillStyle = isArctic ? cfg.iceFloeColor : '#8e8a6b';
    ctx.strokeStyle = isArctic ? 'rgba(255, 255, 255, 0.55)' : 'rgba(26, 36, 36, 0.55)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.3, r * 0.78, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
