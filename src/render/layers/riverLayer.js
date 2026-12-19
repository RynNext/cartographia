import { pointInBounds, segmentIntersectsBounds } from '../../core/viewportCulling.js';
import { renderSmoothRivers } from '../riverSplines.js';

/**
 * Слой 2.5: Реки с Viewport Frustum Culling (используется в FPS и при экспорте)
 * и визуализация 2D векторного поля ветров (широтные пояса, вихри и огибание горных хребтов).
 */
function collectSampledWindCells(state, viewBounds, cellStep) {
  const buckets = new Map();
  const sources = [state.map.provinces, state.map.waterCells];

  for (let s = 0; s < sources.length; s += 1) {
    const list = sources[s];
    if (!list) continue;
    for (let i = 0; i < list.length; i += 1) {
      const cell = list[i];
      if (!cell.center || cell.windX === undefined || cell.windY === undefined) continue;
      if (viewBounds && !pointInBounds(cell.center.x, cell.center.y, viewBounds, 40)) continue;

      const gx = Math.floor(cell.center.x / cellStep);
      const gy = Math.floor(cell.center.y / cellStep);
      const key = `${gx},${gy}`;
      const cx = (gx + 0.5) * cellStep;
      const cy = (gy + 0.5) * cellStep;
      const distSq = (cell.center.x - cx) ** 2 + (cell.center.y - cy) ** 2;

      const prev = buckets.get(key);
      if (!prev || distSq < prev.distSq) {
        buckets.set(key, { cell, distSq });
      }
    }
  }
  return buckets;
}

function drawWindArrowPath(ctx, x, y, vx, vy, len, head) {
  const x1 = x - vx * (len * 0.45);
  const y1 = y - vy * (len * 0.45);
  const x2 = x + vx * (len * 0.55);
  const y2 = y + vy * (len * 0.55);

  const hx1 = vx * -head - vy * (head * 0.55);
  const hy1 = vy * -head + vx * (head * 0.55);
  const hx2 = vx * -head + vy * (head * 0.55);
  const hy2 = vy * -head - vx * (head * 0.55);

  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 + hx1, y2 + hy1);
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 + hx2, y2 + hy2);
}

function renderWindArrows(ctx, state, viewport) {
  const { render } = state.config;
  const zoom = viewport.camera.zoom;
  const invScale = 1 / Math.sqrt(zoom);
  const baseStep = Math.max(58, Math.round(render.windArrowStep * 0.66));
  const buckets = collectSampledWindCells(state, viewport.viewBounds, baseStep);

  // Резервный вариант, если загружен старый JSON без сохранённых 2D-векторов
  if (buckets.size === 0) {
    const { width, height, camera } = viewport;
    const rad = ((state.map.climateMeta?.windAngle ?? 0) * Math.PI) / 180;
    const vx = Math.cos(rad);
    const vy = Math.sin(rad);
    const step = render.windArrowStep;
    const halfW = width / (2 * zoom);
    const halfH = height / (2 * zoom);

    ctx.save();
    ctx.strokeStyle = render.windArrowColor;
    ctx.lineWidth = render.windArrowLineWidth * invScale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let x = Math.floor((camera.x - halfW) / step) * step; x <= camera.x + halfW; x += step) {
      for (let y = Math.floor((camera.y - halfH) / step) * step; y <= camera.y + halfH; y += step) {
        drawWindArrowPath(ctx, x, y, vx, vy, render.windArrowLength, render.windArrowHeadSize);
      }
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Тёмная тонкая подложка + светлая стрелка, чтобы 2D-потоки и огибание гор читались на любом фоне
  const baseLen = render.windArrowLength * 1.05;
  const head = render.windArrowHeadSize * 1.05;

  ctx.beginPath();
  for (const { cell } of buckets.values()) {
    const speed = cell.windSpeed ?? 0.75;
    const len = baseLen * (0.55 + speed * 0.65);
    drawWindArrowPath(ctx, cell.center.x, cell.center.y, cell.windX, cell.windY, len, head * (0.75 + speed * 0.35));
  }

  ctx.strokeStyle = 'rgba(10, 16, 22, 0.55)';
  ctx.lineWidth = (render.windArrowLineWidth + 1.8) * invScale;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(248, 244, 232, 0.78)';
  ctx.lineWidth = (render.windArrowLineWidth * 1.15) * invScale;
  ctx.stroke();
  ctx.restore();
}

export function renderRiverLayer(ctx, state, viewport, options = {}) {
  const rivers = state.map.rivers;
  const { render } = state.config;
  const profile = options.profile || state.config.graphicsProfiles.balanced;
  const zoom = viewport.camera.zoom;
  const viewBounds = viewport.viewBounds;

  if (rivers && rivers.length > 0) {
    const visible = viewBounds
      ? rivers.filter((seg) => segmentIntersectsBounds(seg.x1, seg.y1, seg.x2, seg.y2, viewBounds, 24))
      : rivers;
    renderSmoothRivers(ctx, visible, render, 1 / Math.sqrt(zoom), Boolean(profile.riverSplines));
  }

  if (
    !options.isExport &&
    state.ui.mapMode === 'physical' &&
    state.ui.physicalLayer === 'moisture'
  ) {
    renderWindArrows(ctx, state, viewport);
  }
}
