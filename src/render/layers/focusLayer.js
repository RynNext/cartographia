import { computeNationOuterEdges } from '../../core/spatial.js';

/**
 * Слой 3: Эффект «Фокус на державе».
 * Плавно затемняет все остальные провинции (rgba(10, 14, 23, 0.7))
 * и подсвечивает внешние границы выбранной страны ярким контуром.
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

export function renderFocusLayer(ctx, state, viewport, activeFocusNationId) {
  const alpha = state.runtime.focusAlpha;
  if (alpha <= 0.005 || !activeFocusNationId) return;

  const turn = state.turns[state.currentTurnIndex];
  if (!turn) return;

  const { provinces } = state.map;
  const { render } = state.config;
  const zoom = viewport.camera.zoom;
  const nation = state.nations[activeFocusNationId];

  // 1. Затемнение всех провинций, не принадлежащих сфокусированной державе
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = render.focusDimColor;

  for (let i = 0; i < provinces.length; i += 1) {
    const p = provinces[i];
    if (turn.owners[p.id] === activeFocusNationId) continue;
    tracePolygon(ctx, p.polygon);
    ctx.fill();
  }
  ctx.restore();

  // 2. Яркий внешний контур державы со свечением
  const outerEdges = computeNationOuterEdges(provinces, turn.owners, activeFocusNationId);
  if (outerEdges.length === 0) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < outerEdges.length; i += 1) {
    const e = outerEdges[i];
    ctx.moveTo(e.x1, e.y1);
    ctx.lineTo(e.x2, e.y2);
  }

  ctx.shadowColor = nation?.color || render.focusGlowColor;
  ctx.shadowBlur = render.focusGlowBlur;
  ctx.strokeStyle = render.focusContourColor;
  ctx.lineWidth = render.focusContourWidth / Math.sqrt(zoom);
  ctx.stroke();
  ctx.restore();
}