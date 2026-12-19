import {
  applyHillshadeToColor,
  buildLandCoastLoops,
  computeProvinceHillshade,
  parseColorToRgb,
  traceFlatProvincePath,
  traceLoopsPath,
} from './coastGeometry.js';
import { renderReliefDetails } from './fantasyDetails.js';
import {
  getReusableScratchBuffer,
  renderBiomeTextures,
  renderBlendedBiomes,
  renderCoastalSkerries,
} from './biomeTextures.js';
import { renderSmoothRivers } from './riverSplines.js';

/**
 * Пайплайн запекания одного региона Фэнтези (всей карты или чанка 1000×1000):
 * 1) Гладкие сглаженные Чайкиным береговые кольца (без углов 120° шестиугольников)
 * 2) Многослойный акварельно-бирюзовый шельф вокруг сглаженных островов и материков
 * 3) Биомы (однопроходное сглаживание в «Графика») + NW Hillshading + деликатные внутренние границы
 * 4) Сплайновые реки, фактуры биомов (дюны/холмы/болота/льды), каскадные хребты и плотные леса
 * 5) Пена прибоя, тонкая тушевая береговая кромка и прибрежные шхеры/льдины.
 */

function sampleColorRamp(ramp, t) {
  if (!ramp || ramp.length === 0) return '#777777';
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (ramp.length - 1);
  const idx = Math.min(ramp.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const c0 = parseColorToRgb(ramp[idx]);
  const c1 = parseColorToRgb(ramp[idx + 1]);
  return `rgb(${Math.round(c0[0] + (c1[0] - c0[0]) * frac)}, ${Math.round(c0[1] + (c1[1] - c0[1]) * frac)}, ${Math.round(c0[2] + (c1[2] - c0[2]) * frac)})`;
}

function resolvePhysicalBaseColor(prov, state) {
  const { render, terrainTypes } = state.config;
  const layer = state.ui.mapMode === 'physical' ? state.ui.physicalLayer || 'biomes' : 'biomes';
  if (layer === 'elevation') return sampleColorRamp(render.elevationRamp, prov.heightAboveSea ?? prov.elevation ?? 0.5);
  if (layer === 'temperature') return sampleColorRamp(render.temperatureRamp, prov.temperature ?? 0.5);
  if (layer === 'moisture') return sampleColorRamp(render.moistureRamp, prov.moisture ?? 0.5);
  return terrainTypes[prov.terrain || prov.biome]?.color || render.neutralFill;
}

function computeProvincesSpan(provinces) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < provinces.length; i += 1) {
    const b = provinces[i].bbox;
    if (!b) continue;
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  if (!Number.isFinite(minX)) return null;
  return { minX: minX - 28, minY: minY - 28, maxX: maxX + 28, maxY: maxY + 28 };
}

function renderSmoothHillshade(bCtx, regionProvinces, byId, coastLoops, useLoopClip, render, bounds) {
  if (!bounds) return;
  const bw = Math.max(1, bounds.maxX - bounds.minX);
  const bh = Math.max(1, bounds.maxY - bounds.minY);
  const down = 0.35;
  const scratch = getReusableScratchBuffer(bw * down, bh * down);
  const sCtx = scratch.getContext('2d');
  sCtx.clearRect(0, 0, scratch.width, scratch.height);
  sCtx.save();
  sCtx.scale(down, down);
  sCtx.translate(-bounds.minX, -bounds.minY);

  for (let i = 0; i < regionProvinces.length; i += 1) {
    const p = regionProvinces[i];
    const shade = computeProvinceHillshade(
      p,
      byId,
      render.hillshadeLightX,
      render.hillshadeLightY,
      render.hillshadeStrength,
      render.hillshadeCastShadowAlpha
    );
    if (Math.abs(shade) < 0.012) continue;
    traceFlatProvincePath(sCtx, p);
    sCtx.fillStyle =
      shade > 0
        ? `rgba(255, 250, 224, ${Math.min(0.28, shade * 0.78)})`
        : `rgba(8, 16, 24, ${Math.min(0.36, -shade * 0.92)})`;
    sCtx.fill();
  }
  sCtx.restore();

  bCtx.save();
  if (useLoopClip && coastLoops.length > 0) {
    traceLoopsPath(bCtx, coastLoops);
    bCtx.clip('evenodd');
  }
  if ('filter' in bCtx && render.hillshadeBlurPx > 0) {
    bCtx.filter = `blur(${Math.round(render.hillshadeBlurPx * 0.65)}px)`;
  }
  bCtx.drawImage(scratch, bounds.minX, bounds.minY, bw, bh);
  bCtx.restore();
}

export function bakeFantasyRegion(bCtx, state, profile, regionProvinces, regionWater, regionRivers, byId, scale) {
  const { render } = state.config;
  const fractalIter = profile.fractalIter || 0;
  const amp = render.coastFractalAmp;
  const invScale = 1 / Math.sqrt(Math.max(0.5, scale));
  const isPhys = state.ui.mapMode === 'physical';
  const layer = state.ui.physicalLayer || 'biomes';
  const isOceanDiag = isPhys && (layer === 'temperature' || layer === 'moisture');
  const isNaturalView = !isPhys || layer === 'biomes' || layer === 'elevation';

  // 1. Диагностические ячейки океана (температура / влажность)
  if (isOceanDiag && regionWater.length > 0) {
    const ramp = layer === 'temperature' ? render.temperatureRamp : render.moistureRamp;
    bCtx.save();
    bCtx.globalAlpha = render.oceanDiagnosticAlpha;
    for (let i = 0; i < regionWater.length; i += 1) {
      const cell = regionWater[i];
      const poly = cell.polygon;
      if (!poly || poly.length < 3) continue;
      bCtx.beginPath();
      bCtx.moveTo(poly[0].x, poly[0].y);
      for (let k = 1; k < poly.length; k += 1) bCtx.lineTo(poly[k].x, poly[k].y);
      bCtx.closePath();
      const val = layer === 'temperature' ? cell.temperature : cell.moisture;
      bCtx.fillStyle = sampleColorRamp(ramp, val ?? 0.5);
      bCtx.fill();
    }
    bCtx.restore();
  }

  if (regionProvinces.length === 0) return;

  // 2. Сглаженные Чайкиным органические береговые кольца
  const coastLoops = buildLandCoastLoops(regionProvinces, fractalIter, amp);
  const useLoopClip = coastLoops.length > 0 && coastLoops.every((l) => l.closed);

  // 3. Многослойный бирюзовый шельф вокруг всех континентов и островов
  if (profile.shelfGlow && render.shelfLayers && coastLoops.length > 0) {
    bCtx.save();
    bCtx.lineCap = 'round';
    bCtx.lineJoin = 'round';
    traceLoopsPath(bCtx, coastLoops);
    for (let i = 0; i < render.shelfLayers.length; i += 1) {
      bCtx.strokeStyle = render.shelfLayers[i].color;
      bCtx.lineWidth = render.shelfLayers[i].width;
      bCtx.stroke();
    }
    bCtx.restore();
  }

  // 4. Заливка биомов и Hillshading строго внутри сглаженной береговой маски
  const useBiomeBlend = Boolean(profile.biomeBlend) && isNaturalView;
  if (useBiomeBlend) {
    const bounds = computeProvincesSpan(regionProvinces);
    renderBlendedBiomes(
      bCtx,
      regionProvinces,
      (p) => resolvePhysicalBaseColor(p, state),
      coastLoops,
      render,
      bounds,
      useLoopClip
    );
    if (profile.hillshading) {
      renderSmoothHillshade(bCtx, regionProvinces, byId, coastLoops, useLoopClip, render, bounds);
    }
  } else {
    bCtx.save();
    if (useLoopClip) {
      traceLoopsPath(bCtx, coastLoops);
      bCtx.clip('evenodd');
    }
    bCtx.lineJoin = 'round';
    bCtx.lineWidth = 6;
    for (let i = 0; i < regionProvinces.length; i += 1) {
      const p = regionProvinces[i];
      traceFlatProvincePath(bCtx, p);
      let fill = resolvePhysicalBaseColor(p, state);
      if (profile.hillshading && isNaturalView) {
        const shade = computeProvinceHillshade(
          p,
          byId,
          render.hillshadeLightX,
          render.hillshadeLightY,
          render.hillshadeStrength,
          render.hillshadeCastShadowAlpha
        );
        fill = applyHillshadeToColor(fill, shade);
      }
      bCtx.fillStyle = fill;
      bCtx.strokeStyle = fill;
      bCtx.fill();
      if (useLoopClip) bCtx.stroke();
    }
    bCtx.restore();
  }

  // 5. Деликатные внутренние границы провинций, реки, фактуры биомов, хребты и леса — всё внутри маски суши
  bCtx.save();
  if (useLoopClip) {
    traceLoopsPath(bCtx, coastLoops);
    bCtx.clip('evenodd');
  }

  bCtx.strokeStyle = render.provinceBorderColor;
  bCtx.lineWidth = render.provinceBorderWidth * invScale;
  bCtx.lineCap = 'round';
  bCtx.beginPath();
  for (let i = 0; i < regionProvinces.length; i += 1) {
    const p = regionProvinces[i];
    for (let e = 0; e < p.edges.length; e += 1) {
      const edge = p.edges[e];
      if (!edge.neighborId || p.id > edge.neighborId) continue;
      bCtx.moveTo(edge.x1, edge.y1);
      bCtx.lineTo(edge.x2, edge.y2);
    }
  }
  bCtx.stroke();

  renderSmoothRivers(bCtx, regionRivers, render, invScale, Boolean(profile.riverSplines));

  if (profile.reliefDetails && (!isPhys || layer === 'biomes')) {
    renderBiomeTextures(bCtx, regionProvinces, render);
    renderReliefDetails(bCtx, regionProvinces, render);
  }
  bCtx.restore();

  // 6. Светлая пена прибоя, тонкая тушевая береговая кромка и прибрежные шхеры/льдины
  if (coastLoops.length > 0) {
    bCtx.save();
    bCtx.lineCap = 'round';
    bCtx.lineJoin = 'round';
    traceLoopsPath(bCtx, coastLoops);
    if (profile.surfLine) {
      bCtx.strokeStyle = render.surfGlowColor;
      bCtx.lineWidth = render.surfGlowWidth * invScale;
      bCtx.stroke();
      bCtx.strokeStyle = render.surfStrokeColor;
      bCtx.lineWidth = render.surfStrokeWidth * invScale;
      bCtx.stroke();
    }
    bCtx.strokeStyle = render.coastlineStroke;
    bCtx.lineWidth = render.coastlineWidth * invScale;
    bCtx.stroke();
    bCtx.restore();
  }

  if (profile.reliefDetails && (!isPhys || layer === 'biomes')) {
    renderCoastalSkerries(bCtx, regionProvinces, render);
  }
}
