import { pointInBounds, segmentIntersectsBounds } from '../../core/viewportCulling.js';

/**
 * Профессиональный транспортный рендер графа Метро:
 * - двойная обводка веток (тёмная подложка под цветной линией для идеальных пересечений)
 * - пересадочные хабы в виде объёмных белых капсул с тенью и цветными точками веток
 * - подписи станций на аккуратной плашке с защитой от наложения текста.
 */

function resolveFactionColor(ownerId, state, diploNationId) {
  if (!ownerId) return null;
  const { render } = state.config;
  if (state.ui.mapMode === 'diplomatic') {
    return diploNationId && ownerId === diploNationId
      ? render.diplomaticSelectedColor
      : render.diplomaticOtherNationColor;
  }
  return state.nations[ownerId]?.color || null;
}

function drawCapsulePath(ctx, halfLen, r) {
  ctx.beginPath();
  ctx.moveTo(-halfLen, -r);
  ctx.lineTo(halfLen, -r);
  ctx.arc(halfLen, 0, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(-halfLen, r);
  ctx.arc(-halfLen, 0, r, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.closePath();
}

function drawPillRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function boxesOverlap(a, b) {
  return !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);
}

export function renderMetroLayer(ctx, state, viewport, activeFocusNationId, options = {}) {
  const turn = state.turns[state.currentTurnIndex];
  const metro = state.map.metro;
  if (!turn || !metro) return;

  const { render, metro: mCfg } = state.config;
  const profile = options.profile || state.config.graphicsProfiles.balanced;
  const { provinces: stations } = state.map;
  const tunnels = metro.tunnels || [];
  const lineById = new Map((metro.lines || []).map((l) => [l.id, l]));
  const byId = new Map(stations.map((s) => [s.id, s]));
  const zoom = viewport.camera.zoom;
  const invScale = 1 / Math.sqrt(zoom);
  const viewBounds = viewport.viewBounds;
  const isSurface = state.ui.metroView === 'surface';
  const focusAlpha = options.isExport ? 0 : state.runtime.focusAlpha;
  const diploNationId = state.ui.focusNationId || state.ui.activeNationId;

  const getDimAlpha = (ownerId) => {
    if (focusAlpha <= 0.005 || !activeFocusNationId) return 1;
    return ownerId === activeFocusNationId ? 1 : 1 - focusAlpha * (1 - render.metroDimAlpha);
  };

  // 1. Перегоны с двойной обводкой (контроль державы -> тёмный кант -> цветная линия)
  for (let i = 0; i < tunnels.length; i += 1) {
    const t = tunnels[i];
    const a = byId.get(t.fromId);
    const b = byId.get(t.toId);
    if (!a || !b) continue;
    if (!segmentIntersectsBounds(a.center.x, a.center.y, b.center.x, b.center.y, viewBounds, 40)) continue;

    const ownerId = turn.owners[t.id] || null;
    const ownerColor = resolveFactionColor(ownerId, state, diploNationId);
    const isSelected = !options.isExport && state.ui.selection?.type === 'tunnel' && state.ui.selection.id === t.id;
    const isHovered = !options.isExport && state.ui.hoverTunnelId === t.id;

    ctx.save();
    ctx.globalAlpha = getDimAlpha(ownerId) * (isSurface ? 0.88 : 1);
    ctx.lineCap = 'round';

    if (ownerColor || isSelected || isHovered) {
      ctx.beginPath();
      ctx.moveTo(a.center.x, a.center.y);
      ctx.lineTo(b.center.x, b.center.y);
      ctx.lineWidth = (isSelected ? render.metroControlCasingWidth + 3 : render.metroControlCasingWidth) * invScale;
      ctx.strokeStyle = isSelected ? render.selectedStrokeColor : ownerColor || render.hoverOverlayColor;
      if (profile.shadows && focusAlpha > 0.05 && ownerId === activeFocusNationId) {
        ctx.shadowColor = ownerColor;
        ctx.shadowBlur = render.focusGlowBlur;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    if (t.type === 'secret') ctx.setLineDash([9 * invScale, 6 * invScale]);
    else if (t.type === 'collapsed') ctx.setLineDash([4 * invScale, 6 * invScale]);

    ctx.beginPath();
    ctx.moveTo(a.center.x, a.center.y);
    ctx.lineTo(b.center.x, b.center.y);
    ctx.lineWidth = (render.metroLineWidth + render.metroLineCasingExtra) * invScale;
    ctx.strokeStyle = render.metroLineCasingColor;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(a.center.x, a.center.y);
    ctx.lineTo(b.center.x, b.center.y);
    ctx.lineWidth = render.metroLineWidth * invScale;
    ctx.strokeStyle =
      t.type === 'collapsed' ? '#5c4b47'
        : t.type === 'secret' ? mCfg.secretLineColor
        : t.type === 'surface_exit' ? mCfg.tunnelTypes.surface_exit.color
        : t.lineColor;
    ctx.stroke();
    ctx.setLineDash([]);

    if (t.type === 'collapsed') {
      const mx = (a.center.x + b.center.x) / 2;
      const my = (a.center.y + b.center.y) / 2;
      const sz = 6.5 * invScale;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.4 * invScale;
      ctx.beginPath();
      ctx.moveTo(mx - sz, my - sz);
      ctx.lineTo(mx + sz, my + sz);
      ctx.moveTo(mx + sz, my - sz);
      ctx.lineTo(mx - sz, my + sz);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Станции, объёмные капсулы хабов и подписи с защитой от наложения
  const showLabels = zoom >= render.metroLabelMinZoom;
  const linkSourceId = options.isExport ? null : state.ui.metroLinkFromStationId;
  const placedBoxes = [];

  for (let i = 0; i < stations.length; i += 1) {
    const st = stations[i];
    if (!pointInBounds(st.center.x, st.center.y, viewBounds, 70)) continue;
    const rad = (st.isHub ? render.metroHubRadius + 6 : render.metroStationRadius + 3) * invScale;
    placedBoxes.push({ minX: st.center.x - rad, minY: st.center.y - rad, maxX: st.center.x + rad, maxY: st.center.y + rad });
  }

  for (let i = 0; i < stations.length; i += 1) {
    const st = stations[i];
    if (!pointInBounds(st.center.x, st.center.y, viewBounds, 70)) continue;

    const ownerId = turn.owners[st.id] || null;
    const ownerColor = resolveFactionColor(ownerId, state, diploNationId);
    const statusInfo = mCfg.stationStatuses[st.status] || mCfg.stationStatuses.inhabited;
    const isSelected = !options.isExport && state.ui.selection?.type === 'province' && state.ui.selection.id === st.id;
    const isHovered = !options.isExport && state.ui.hoverProvinceId === st.id;
    const isLinkSource = linkSourceId === st.id;
    const r = (st.isHub ? render.metroHubRadius * 0.82 : render.metroStationRadius) * invScale;
    const halfCap = st.isHub ? render.metroHubCapsuleHalfLen * invScale : 0;

    ctx.save();
    ctx.globalAlpha = getDimAlpha(ownerId);
    ctx.translate(st.center.x, st.center.y);

    if (isSurface && st.hasSurfaceExit) {
      drawCapsulePath(ctx, halfCap, r + 6.5 * invScale);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2 * invScale;
      ctx.setLineDash([4 * invScale, 3 * invScale]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (ownerColor || isSelected || isLinkSource || isHovered) {
      drawCapsulePath(ctx, halfCap, r + 4.2 * invScale);
      ctx.fillStyle = ownerColor || 'rgba(243, 236, 225, 0.16)';
      if (profile.shadows && focusAlpha > 0.05 && ownerId === activeFocusNationId) {
        ctx.shadowColor = ownerColor;
        ctx.shadowBlur = render.focusGlowBlur;
      }
      ctx.fill();
      ctx.shadowBlur = 0;
      if (isSelected || isLinkSource) {
        ctx.lineWidth = 2.4 * invScale;
        ctx.strokeStyle = render.selectedStrokeColor;
        ctx.stroke();
      }
    }

    if (profile.shadows) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
      ctx.shadowBlur = 6 * invScale;
      ctx.shadowOffsetY = 1.8 * invScale;
    }

    if (st.isHub) {
      drawCapsulePath(ctx, halfCap, r);
      ctx.fillStyle = '#fdfbf7';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 2.4 * invScale;
      ctx.strokeStyle = '#181412';
      ctx.stroke();

      const hubLines = (st.lineIds || []).slice(0, 3);
      const dotStep = hubLines.length > 1 ? (halfCap * 1.4) / (hubLines.length - 1) : 0;
      for (let d = 0; d < hubLines.length; d += 1) {
        const lColor = lineById.get(hubLines[d])?.color || st.lineColor;
        const dx = hubLines.length > 1 ? -halfCap * 0.7 + d * dotStep : 0;
        ctx.beginPath();
        ctx.arc(dx, 0, r * 0.44, 0, Math.PI * 2);
        ctx.fillStyle = lColor;
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      if (st.isDepot) ctx.rect(-r, -r, r * 2, r * 2);
      else ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = state.ui.mapMode === 'physical' ? statusInfo.color : '#f8f5ef';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 2.6 * invScale;
      ctx.strokeStyle = st.lineColor;
      ctx.stroke();
    }

    if (st.hermeticDoors === 'sealed') {
      ctx.strokeStyle = '#e05a47';
      ctx.lineWidth = 2.2 * invScale;
      ctx.beginPath();
      ctx.moveTo(-(r + halfCap) * 0.65, 0);
      ctx.lineTo((r + halfCap) * 0.65, 0);
      ctx.stroke();
    }
    ctx.restore();

    const priority = isSelected || isHovered;
    if (showLabels || st.isHub || priority) {
      const fontSize = Math.round(render.metroLabelFontSize * invScale * 10) / 10;
      ctx.save();
      ctx.globalAlpha = getDimAlpha(ownerId);
      ctx.font = `${st.isHub ? '700' : '500'} ${fontSize}px var(--font-sans, sans-serif)`;
      const label = `${st.hasSurfaceExit && isSurface ? '▲ ' : ''}${st.name}`;
      const textW = ctx.measureText(label).width;
      const padX = render.metroLabelPadX * invScale;
      const padY = render.metroLabelPadY * invScale;
      const boxW = textW + padX * 2;
      const boxH = fontSize + padY * 2;
      const off = r + 5 * invScale;

      const candidates = [
        { x: st.center.x - boxW / 2, y: st.center.y + off },
        { x: st.center.x - boxW / 2, y: st.center.y - off - boxH },
        { x: st.center.x + halfCap + off, y: st.center.y - boxH / 2 },
        { x: st.center.x - halfCap - off - boxW, y: st.center.y - boxH / 2 },
      ];

      let chosen = priority ? candidates[0] : null;
      if (!chosen) {
        for (let c = 0; c < candidates.length; c += 1) {
          const cand = candidates[c];
          const rect = { minX: cand.x, minY: cand.y, maxX: cand.x + boxW, maxY: cand.y + boxH };
          if (!placedBoxes.some((b) => boxesOverlap(rect, b))) {
            chosen = cand;
            placedBoxes.push(rect);
            break;
          }
        }
      }

      if (chosen) {
        drawPillRect(ctx, chosen.x, chosen.y, boxW, boxH, 4 * invScale);
        ctx.fillStyle = render.metroLabelBgColor;
        ctx.fill();
        ctx.fillStyle = render.metroLabelColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, chosen.x + padX, chosen.y + boxH / 2 + 0.5 * invScale);
      }
      ctx.restore();
    }
  }
}
