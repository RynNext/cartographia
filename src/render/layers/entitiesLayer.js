import { getEntityScale, getLegionWorldPos } from '../../core/spatial.js';
import { pointInBounds } from '../../core/viewportCulling.js';

/**
 * Слой 4: Фишки легионов/флотов/отрядов (с Drag & Drop, в т.ч. на перегонах Метро)
 * и иконки маркеров с Viewport Frustum Culling.
 */
export function formatManpower(value) {
  const num = Number(value) || 0;
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return String(Math.round(num));
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawMarker(ctx, marker, state, scale, isSelected, isHovered) {
  const cfg = state.config.markers;
  const style = cfg.types[marker.type] || cfg.types.capital;
  const r = cfg.radius * scale;

  ctx.save();
  ctx.translate(marker.x, marker.y);

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = style.bg;
  ctx.fill();

  ctx.lineWidth = (isSelected || isHovered ? 2.4 : 1.5) * scale;
  ctx.strokeStyle = isSelected ? '#ffffff' : style.color;
  ctx.stroke();

  ctx.fillStyle = style.color;
  ctx.font = `700 ${Math.round(13 * scale)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(style.symbol, 0, 0.5 * scale);

  ctx.restore();
}

function drawLegionBadge(ctx, legion, pos, nationColor, cfg, scale, isSelected, alpha = 1) {
  const w = cfg.badgeWidth * scale;
  const h = cfg.badgeHeight * scale;
  const r = cfg.badgeRadius * scale;
  const x = pos.x - w / 2;
  const y = pos.y - h / 2;

  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 6 * scale;
  ctx.shadowOffsetY = 2 * scale;

  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = nationColor;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = (isSelected ? 2.2 : 1.3) * scale;
  ctx.strokeStyle = isSelected ? cfg.selectedBorderColor : cfg.borderColor;
  ctx.stroke();

  const innerPad = 2 * scale;
  drawRoundedRect(ctx, x + 16 * scale, y + innerPad, w - 18 * scale, h - innerPad * 2, r * 0.65);
  ctx.fillStyle = 'rgba(9, 14, 24, 0.72)';
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(cfg.fontSize * scale)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚔', x + 9 * scale, pos.y + 0.5 * scale);

  ctx.font = `700 ${Math.round(cfg.fontSize * scale)}px monospace`;
  ctx.fillText(formatManpower(legion.manpower), x + 16 * scale + (w - 18 * scale) / 2, pos.y + 0.5 * scale);

  ctx.restore();
}

export function renderEntitiesLayer(ctx, state, viewport, options = {}) {
  const turn = state.turns[state.currentTurnIndex];
  if (!turn) return;

  const { provinces } = state.map;
  const metroTunnels = state.map.kind === 'metro' ? state.map.metro?.tunnels : null;
  const { legions: legCfg, markers: mrkCfg, render } = state.config;
  const zoom = viewport.camera.zoom;
  const viewBounds = viewport.viewBounds;

  const markerScale = getEntityScale(zoom, mrkCfg.minScaleZoom, mrkCfg.maxScaleZoom);
  const legionScale = getEntityScale(zoom, legCfg.minScaleZoom, legCfg.maxScaleZoom);
  const focusAlpha = state.runtime.focusAlpha;
  const focusNationId = state.ui.focusNationId;

  for (let i = 0; i < turn.markers.length; i += 1) {
    const marker = turn.markers[i];
    if (!pointInBounds(marker.x, marker.y, viewBounds, 40)) continue;
    const isSelected = !options.isExport && state.ui.selection?.type === 'marker' && state.ui.selection.id === marker.id;
    const isHovered = !options.isExport && state.ui.hoverEntity?.type === 'marker' && state.ui.hoverEntity.id === marker.id;
    drawMarker(ctx, marker, state, markerScale, isSelected, isHovered);
  }

  let draggedLegion = null;
  let draggedOrigin = null;

  for (let i = 0; i < turn.legions.length; i += 1) {
    const legion = turn.legions[i];
    const pos = getLegionWorldPos(legion, provinces, turn.legions, legCfg, metroTunnels);
    const nationColor = state.nations[legion.nationId]?.color || render.neutralFill;

    if (!options.isExport && state.ui.draggingLegionId === legion.id && state.ui.dragWorldPos) {
      draggedLegion = { legion, nationColor };
      draggedOrigin = pos;
      continue;
    }

    if (!pointInBounds(pos.x, pos.y, viewBounds, 60)) continue;

    const isSelected = !options.isExport && state.ui.selection?.type === 'legion' && state.ui.selection.id === legion.id;
    const dimmed = focusNationId && legion.nationId !== focusNationId ? 1 - focusAlpha * 0.65 : 1;
    drawLegionBadge(ctx, legion, pos, nationColor, legCfg, legionScale, isSelected, dimmed);
  }

  if (draggedLegion && draggedOrigin && state.ui.dragWorldPos) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(draggedOrigin.x, draggedOrigin.y);
    ctx.lineTo(state.ui.dragWorldPos.x, state.ui.dragWorldPos.y);
    ctx.strokeStyle = legCfg.selectedBorderColor;
    ctx.lineWidth = 2 * legionScale;
    ctx.setLineDash([6 * legionScale, 4 * legionScale]);
    ctx.stroke();
    ctx.restore();

    drawLegionBadge(
      ctx,
      draggedLegion.legion,
      state.ui.dragWorldPos,
      draggedLegion.nationColor,
      legCfg,
      legionScale,
      true,
      legCfg.dragAlpha
    );
  }
}
