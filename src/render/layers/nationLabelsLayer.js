import { pointInBounds } from '../../core/viewportCulling.js';

/**
 * Динамические названия держав поверх карты:
 * - Фэнтези: классический шрифт с засечками (Cinzel / Cormorant Garamond / Georgia),
 *   автоподгонка кегля строго в границы территории и лёгкий изгиб по дуге.
 * - Космос и Метро: тактический шрифт без изменений.
 */

function extractMainCluster(ownedProvinces, ownedIds) {
  if (ownedProvinces.length <= 2) return ownedProvinces;
  const byId = new Map(ownedProvinces.map((p) => [p.id, p]));
  const visited = new Set();
  let largest = [];

  for (let i = 0; i < ownedProvinces.length; i += 1) {
    const start = ownedProvinces[i];
    if (visited.has(start.id)) continue;
    const cluster = [];
    const queue = [start];
    visited.add(start.id);

    while (queue.length > 0) {
      const curr = queue.shift();
      cluster.push(curr);
      const nbs = curr.neighbors || [];
      for (let k = 0; k < nbs.length; k += 1) {
        const nId = nbs[k];
        if (!visited.has(nId) && ownedIds.has(nId) && byId.has(nId)) {
          visited.add(nId);
          queue.push(byId.get(nId));
        }
      }
    }
    if (cluster.length > largest.length) largest = cluster;
  }

  return largest.length > 0 ? largest : ownedProvinces;
}

function computeLabelMetrics(nation, cluster, cfg) {
  let sumX = 0;
  let sumY = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < cluster.length; i += 1) {
    const p = cluster[i];
    const x = p.center.x;
    const y = p.center.y;
    sumX += x;
    sumY += y;
    const b = p.bbox;
    if (b) {
      if (b.minX < minX) minX = b.minX;
      if (b.minY < minY) minY = b.minY;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.maxY > maxY) maxY = b.maxY;
    } else {
      if (x - 40 < minX) minX = x - 40;
      if (y - 40 < minY) minY = y - 40;
      if (x + 40 > maxX) maxX = x + 40;
      if (y + 40 > maxY) maxY = y + 40;
    }
  }

  const n = cluster.length;
  const cx = sumX / n;
  const cy = sumY / n;

  let covXX = 0;
  let covYY = 0;
  let covXY = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = cluster[i].center.x - cx;
    const dy = cluster[i].center.y - cy;
    covXX += dx * dx;
    covYY += dy * dy;
    covXY += dx * dy;
  }

  let angle = 0;
  if (n >= 2 && Math.abs(covXX - covYY) + Math.abs(covXY) > 25) {
    angle = 0.5 * Math.atan2(2 * covXY, covXX - covYY);
    if (angle > Math.PI / 2) angle -= Math.PI;
    if (angle < -Math.PI / 2) angle += Math.PI;
    angle = Math.max(-cfg.maxTiltRad, Math.min(cfg.maxTiltRad, angle * 0.65));
  }

  // Проекция всех провинций на главную ось даёт точную допустимую длину подписи внутри страны
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let minProj = Infinity;
  let maxProj = -Infinity;
  for (let i = 0; i < n; i += 1) {
    const p = cluster[i];
    const proj = (p.center.x - cx) * cos + (p.center.y - cy) * sin;
    const r = p.bbox ? Math.min(p.bbox.maxX - p.bbox.minX, p.bbox.maxY - p.bbox.minY) * 0.45 : 28;
    if (proj - r < minProj) minProj = proj - r;
    if (proj + r > maxProj) maxProj = proj + r;
  }
  const axisSpan = Math.max(90, maxProj - minProj);
  const span = Math.hypot(maxX - minX, maxY - minY);
  const rawFont = Math.max(cfg.minFontWorld, Math.min(cfg.maxFontWorld, span * cfg.spanScaleFactor));
  const lenAdjust = Math.min(1, 11 / Math.max(5, nation.name.length));

  return {
    nationId: nation.id,
    name: nation.name.toUpperCase(),
    color: nation.color,
    cx,
    cy,
    angle,
    axisSpan,
    fontWorld: rawFont * (0.72 + 0.28 * lenAdjust),
    span,
  };
}

function drawCurvedAtlasText(ctx, text, fontWorld, curveFactor, strokeStyle, fillStyle, strokeWidth, shadowBlur) {
  const chars = Array.from(text);
  const tracking = fontWorld * 0.11;
  const widths = chars.map((ch) => ctx.measureText(ch).width + tracking);
  const totalW = widths.reduce((a, b) => a + b, 0) - tracking;
  if (totalW <= 1) return;

  const arcHalfAngle = Math.min(0.32, Math.max(0.10, curveFactor * Math.min(1.4, chars.length / 9)));
  const radius = totalW / (arcHalfAngle * 2);

  let cursor = -totalW * 0.5;
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const cw = widths[i];
    const midX = cursor + (cw - tracking) * 0.5;
    const theta = midX / radius;

    ctx.save();
    ctx.translate(
      Math.sin(theta) * radius,
      (1 - Math.cos(theta)) * radius - radius * (1 - Math.cos(arcHalfAngle)) * 0.45
    );
    ctx.rotate(theta);

    if (shadowBlur > 0) {
      ctx.shadowColor = 'rgba(4, 8, 14, 0.78)';
      ctx.shadowBlur = shadowBlur;
    }
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = strokeStyle;
    ctx.strokeText(ch, 0, 0);

    ctx.shadowBlur = 0;
    ctx.fillStyle = fillStyle;
    ctx.fillText(ch, 0, 0);
    ctx.restore();

    cursor += cw;
  }
}

export class NationLabelsRenderer {
  constructor() {
    this.cachedKey = '';
    this.cachedLabels = [];
  }

  ensureLabels(state) {
    const { runtime, ui, map, nations } = state;
    const key = `${runtime.ownersVersion}:${runtime.terrainVersion}:${state.currentTurnIndex}:${ui.metroView}`;
    if (key === this.cachedKey) return this.cachedLabels;

    const turn = state.turns[state.currentTurnIndex];
    const cfg = state.config.render.nationLabels;
    const list = [];

    if (turn && map.provinces.length > 0) {
      const byNation = new Map();
      for (let i = 0; i < map.provinces.length; i += 1) {
        const p = map.provinces[i];
        const ownerId = turn.owners[p.id];
        if (!ownerId || !nations[ownerId]) continue;
        if (!byNation.has(ownerId)) byNation.set(ownerId, []);
        byNation.get(ownerId).push(p);
      }

      for (const [nationId, provList] of byNation.entries()) {
        if (provList.length === 0) continue;
        const idSet = new Set(provList.map((p) => p.id));
        const mainCluster = extractMainCluster(provList, idSet);
        list.push(computeLabelMetrics(nations[nationId], mainCluster, cfg));
      }
    }

    this.cachedKey = key;
    this.cachedLabels = list;
    return list;
  }

  render(ctx, state, viewport, profile, options = {}) {
    if (!profile.nationLabels) return;
    if (state.ui.mapMode === 'physical' && state.map.kind === 'terrain') return;

    const renderCfg = state.config.render;
    const cfg = renderCfg.nationLabels;
    const zoom = viewport.camera.zoom;
    if (zoom < cfg.minZoom || zoom > cfg.maxZoom) return;

    let zoomAlpha = 1;
    if (zoom < cfg.minZoom + cfg.fadeSpan) zoomAlpha = (zoom - cfg.minZoom) / cfg.fadeSpan;
    else if (zoom > cfg.maxZoom - cfg.fadeSpan) zoomAlpha = (cfg.maxZoom - zoom) / cfg.fadeSpan;
    zoomAlpha = Math.max(0, Math.min(1, zoomAlpha));
    if (zoomAlpha <= 0.02) return;

    const labels = this.ensureLabels(state);
    if (labels.length === 0) return;

    const isFantasy = state.map.kind === 'terrain';
    const focusId = !options.isExport ? state.ui.focusNationId : null;
    const focusAlpha = !options.isExport ? state.runtime.focusAlpha : 0;

    for (let i = 0; i < labels.length; i += 1) {
      const lbl = labels[i];
      if (!pointInBounds(lbl.cx, lbl.cy, viewport.viewBounds, lbl.span * 0.6 + 120)) continue;

      let fontWorld = lbl.fontWorld;
      if (isFantasy) {
        // Автоподгонка размера шрифта строго в ширину территории страны
        const probeSize = Math.min(44, fontWorld);
        ctx.font = `700 ${probeSize}px ${renderCfg.fantasyFontFamily}`;
        const approxW = ctx.measureText(lbl.name).width + lbl.name.length * probeSize * 0.11;
        const maxAllowedW = lbl.axisSpan * (renderCfg.fantasyLabelMaxSpanRatio || 0.86);
        const fitRatio = approxW > 1 ? Math.min(1, maxAllowedW / approxW) : 1;
        fontWorld = Math.max(12, probeSize * fitRatio);
      }

      const screenPx = fontWorld * zoom;
      if (screenPx < 8 || screenPx > 125) continue;

      let alpha = zoomAlpha;
      if (focusId && lbl.nationId !== focusId) {
        alpha *= Math.max(0.15, 1 - focusAlpha * 0.8);
      }

      const fontSize = Math.round(fontWorld * 10) / 10;
      const strokeW = Math.max(2 / zoom, fontWorld * cfg.strokeWidthFactor);
      const blur = profile.shadows ? cfg.shadowBlur / Math.sqrt(zoom) : 0;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(lbl.cx, lbl.cy);
      ctx.rotate(lbl.angle);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';

      if (isFantasy) {
        ctx.font = `700 ${fontSize}px ${renderCfg.fantasyFontFamily}`;
        if (profile.curvedLabels && lbl.name.length >= 3) {
          drawCurvedAtlasText(
            ctx,
            lbl.name,
            fontWorld,
            renderCfg.fantasyCurveFactor,
            cfg.strokeColor,
            cfg.fillColor,
            strokeW,
            blur
          );
          ctx.restore();
          continue;
        }
      } else {
        ctx.font = `800 ${fontSize}px var(--font-sans, sans-serif)`;
      }

      if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(fontWorld * 0.14)}px`;
      if (blur > 0) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
        ctx.shadowBlur = blur;
      }
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = cfg.strokeColor;
      ctx.strokeText(lbl.name, 0, 0);

      ctx.shadowBlur = 0;
      ctx.fillStyle = cfg.fillColor;
      ctx.fillText(lbl.name, 0, 0);
      ctx.restore();
    }
  }
}
