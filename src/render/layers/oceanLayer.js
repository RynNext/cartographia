import { bboxIntersects } from '../../core/viewportCulling.js';

/**
 * Слой 1 (Фэнтези): глубокий сапфировый градиент океана (#091E33 — #16426A),
 * навигационные румбы, золочёная орнаментальная роза ветров (Compass Rose) в открытой воде
 * и бесшовная заливка открытых чанков песочницы.
 */
function tracePolygon(ctx, polygon) {
  if (!polygon || polygon.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(polygon[0].x, polygon[0].y);
  for (let i = 1; i < polygon.length; i += 1) {
    ctx.lineTo(polygon[i].x, polygon[i].y);
  }
  ctx.closePath();
}

function sampleHexRamp(ramp, t) {
  if (!ramp || ramp.length === 0) return '#1d5e70';
  const clamped = Math.max(0, Math.min(1, t));
  return ramp[Math.round(clamped * (ramp.length - 1))] || ramp[0];
}

function buildOceanGradient(ctx, width, height, render) {
  const cx = width * 0.5;
  const cy = height * 0.48;
  const maxR = Math.hypot(cx, cy) * 1.08;
  const grad = ctx.createRadialGradient(cx, cy, maxR * 0.08, cx, cy, maxR);
  grad.addColorStop(0, render.oceanShallowBgColor);
  grad.addColorStop(0.55, render.oceanMidColor);
  grad.addColorStop(1, render.oceanDeepColor);
  return grad;
}

function pickBestOceanRoseCenter(map) {
  if (map.worldMode === 'infinite') return { x: 500, y: 500 };
  const w = map.width;
  const h = map.height;
  const candidates = [
    { x: w * 0.46, y: h * 0.22 },
    { x: w * 0.46, y: h * 0.78 },
    { x: w * 0.13, y: h * 0.76 },
    { x: w * 0.87, y: h * 0.78 },
    { x: w * 0.13, y: h * 0.22 },
    { x: w * 0.87, y: h * 0.22 },
  ];
  const provs = map.provinces || [];
  if (provs.length === 0) return candidates[0];

  let best = candidates[0];
  let bestDist = -1;
  for (let c = 0; c < candidates.length; c += 1) {
    const pt = candidates[c];
    let nearest = Infinity;
    for (let i = 0; i < provs.length; i += 1) {
      const d = Math.hypot(provs[i].center.x - pt.x, provs[i].center.y - pt.y);
      if (d < nearest) nearest = d;
    }
    if (nearest > bestDist) {
      bestDist = nearest;
      best = pt;
    }
  }
  return best;
}

function drawCompassRose(ctx, x, y, radius, render) {
  ctx.save();
  ctx.translate(x, y);

  // Внешнее двойное золочёное кольцо
  ctx.strokeStyle = render.compassGoldDark;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.66, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = render.compassGoldLight;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.58, 0, Math.PI * 2);
  ctx.stroke();

  // 4 малых диагональных луча (СВ, ЮВ, ЮЗ, СЗ)
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = render.compassGoldDark;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.74);
    ctx.lineTo(radius * 0.13, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = render.compassGoldLight;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.74);
    ctx.lineTo(-radius * 0.13, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 4 главных кардинальных луча (С, В, Ю, З) с объёмной светотенью
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2;
    const len = i === 0 ? radius * 1.12 : radius;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = render.compassGoldLight;
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(-radius * 0.18, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = render.compassGoldDark;
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(radius * 0.18, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = render.compassInkColor;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(-radius * 0.18, 0);
    ctx.lineTo(0, radius * 0.18);
    ctx.lineTo(radius * 0.18, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // Центральный медальон
  ctx.fillStyle = render.compassGoldLight;
  ctx.strokeStyle = render.compassInkColor;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function renderRhumbLinesAndCompass(ctx, state, viewport, profile) {
  const { render } = state.config;
  const { map } = state;
  const zoom = viewport.camera.zoom;
  const rose = pickBestOceanRoseCenter(map);
  const maxSpan = map.worldMode === 'infinite' ? 2400 : Math.hypot(map.width, map.height) * 1.05;
  const rays = render.rhumbRayCount || 16;
  const ringStep = render.rhumbRingStep || 360;

  ctx.save();
  ctx.lineWidth = render.rhumbLineWidth / Math.sqrt(zoom);
  ctx.strokeStyle = render.rhumbLineColor;
  ctx.beginPath();
  for (let i = 0; i < rays; i += 1) {
    const ang = (i / rays) * Math.PI * 2;
    ctx.moveTo(rose.x, rose.y);
    ctx.lineTo(rose.x + Math.cos(ang) * maxSpan, rose.y + Math.sin(ang) * maxSpan);
  }
  for (let r = ringStep; r <= maxSpan * 0.72; r += ringStep) {
    ctx.moveTo(rose.x + r, rose.y);
    ctx.arc(rose.x, rose.y, r, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.restore();

  if (profile.gradients) {
    drawCompassRose(ctx, rose.x, rose.y, 46, render);
  }
}

export function renderOceanLayer(ctx, state, viewport, options = {}) {
  const { render } = state.config;
  const { width, height, viewBounds } = viewport;
  const profile = options.profile || state.config.graphicsProfiles.balanced;
  const isInfinite = state.map.worldMode === 'infinite';
  const terrainBaked = Boolean(options.terrainBaked);

  ctx.save();
  ctx.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
  if (isInfinite) {
    ctx.fillStyle = render.unexploredBgColor;
  } else {
    ctx.fillStyle = profile.gradients ? buildOceanGradient(ctx, width, height, render) : render.oceanColor;
  }
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  if (isInfinite && state.map.chunks) {
    const chunkSize = state.map.chunkSize || 1000;
    ctx.save();
    ctx.beginPath();
    let hasVisibleChunk = false;
    for (const chunk of Object.values(state.map.chunks)) {
      if (!bboxIntersects(chunk.bbox, viewBounds)) continue;
      ctx.rect(chunk.bbox.minX, chunk.bbox.minY, chunkSize, chunkSize);
      hasVisibleChunk = true;
    }
    if (hasVisibleChunk) {
      ctx.clip();
      ctx.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
      ctx.fillStyle = profile.gradients ? buildOceanGradient(ctx, width, height, render) : render.oceanColor;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  if (profile.rhumbLines) {
    renderRhumbLinesAndCompass(ctx, state, viewport, profile);
  }

  if (!terrainBaked) {
    const waterCells = state.map.waterCells;
    if (waterCells && waterCells.length > 0) {
      const isPhys = state.ui.mapMode === 'physical';
      const layer = state.ui.physicalLayer;
      const isDiag = isPhys && (layer === 'temperature' || layer === 'moisture');

      ctx.save();
      for (let i = 0; i < waterCells.length; i += 1) {
        const cell = waterCells[i];
        if (!cell.isShelf && !isDiag) continue;
        if (cell.bbox && !bboxIntersects(cell.bbox, viewBounds)) continue;
        tracePolygon(ctx, cell.polygon);
        if (isDiag) {
          const ramp = layer === 'temperature' ? render.temperatureRamp : render.moistureRamp;
          const val = layer === 'temperature' ? cell.temperature : cell.moisture;
          ctx.globalAlpha = render.oceanDiagnosticAlpha;
          ctx.fillStyle = sampleHexRamp(ramp, val ?? 0.5);
          ctx.fill();
        } else {
          ctx.globalAlpha = 1;
          ctx.fillStyle = render.coastalShelfColor;
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }
}

export function renderOceanGridOverlay(ctx, state, viewport, options = {}) {
  const { render } = state.config;
  const { width, height, camera, viewBounds } = viewport;
  const profile = options.profile || state.config.graphicsProfiles.balanced;
  const isInfinite = state.map.worldMode === 'infinite';

  if (isInfinite && state.map.chunks) {
    const chunkSize = state.map.chunkSize || 1000;
    ctx.save();
    ctx.strokeStyle = render.unexploredBorderColor;
    ctx.lineWidth = 1.1 / Math.sqrt(camera.zoom);
    for (const chunk of Object.values(state.map.chunks)) {
      if (!bboxIntersects(chunk.bbox, viewBounds)) continue;
      ctx.strokeRect(chunk.bbox.minX, chunk.bbox.minY, chunkSize, chunkSize);
    }
    ctx.restore();
  }

  if (!isInfinite && profile.rhumbLines) return;

  const step = render.oceanGridStep;
  const halfW = width / (2 * camera.zoom);
  const halfH = height / (2 * camera.zoom);
  const minX = Math.floor((camera.x - halfW) / step) * step;
  const maxX = Math.ceil((camera.x + halfW) / step) * step;
  const minY = Math.floor((camera.y - halfH) / step) * step;
  const maxY = Math.ceil((camera.y + halfH) / step) * step;

  ctx.save();
  ctx.strokeStyle = isInfinite ? render.unexploredGridColor : render.oceanGridColor;
  ctx.lineWidth = 1 / camera.zoom;
  ctx.beginPath();
  for (let x = minX; x <= maxX; x += step) {
    ctx.moveTo(x, minY);
    ctx.lineTo(x, maxY);
  }
  for (let y = minY; y <= maxY; y += step) {
    ctx.moveTo(minX, y);
    ctx.lineTo(maxX, y);
  }
  ctx.stroke();
  ctx.restore();
}
