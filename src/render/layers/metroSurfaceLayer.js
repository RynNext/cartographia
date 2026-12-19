import { bboxIntersects } from '../../core/viewportCulling.js';

/**
 * Верхний/фоновый слой режима Метро:
 * - «Схема (45°/90°)»: чистый тёмный фон с тактической сеткой
 * - «Поверхность и Город»: тактическая сетка кварталов, предупреждающая диагональная штриховка
 *   зон радиации, контрастные подписи районов, контуры набережных водной артерии и мосты.
 */

function drawRadiationHatching(ctx, box, step, color, zoom) {
  const { minX, minY, maxX, maxY } = box;
  const w = maxX - minX;
  const h = maxY - minY;

  ctx.save();
  ctx.beginPath();
  ctx.rect(minX, minY, w, h);
  ctx.clip();

  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25 / Math.sqrt(zoom);
  ctx.beginPath();
  for (let offset = -h; offset < w + h; offset += step) {
    ctx.moveTo(minX + offset, minY);
    ctx.lineTo(minX + offset - h, maxY);
  }
  ctx.stroke();
  ctx.restore();
}

export function renderMetroSurfaceLayer(ctx, state, viewport, options = {}) {
  const { render } = state.config;
  const profile = options.profile || state.config.graphicsProfiles.balanced;
  const { width, height, camera, viewBounds } = viewport;
  const isSurface = state.ui.metroView === 'surface';
  const metro = state.map.metro || {};
  const isInfinite = state.map.worldMode === 'infinite';

  ctx.save();
  ctx.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
  ctx.fillStyle = isInfinite
    ? render.unexploredBgColor
    : isSurface
    ? render.metroSurfaceBg
    : render.metroSchemaBg;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  if (isInfinite && state.map.chunks) {
    const chunkSize = state.map.chunkSize || 1000;
    ctx.save();
    for (const chunk of Object.values(state.map.chunks)) {
      if (!bboxIntersects(chunk.bbox, viewBounds)) continue;
      ctx.fillStyle = isSurface ? render.metroSurfaceBg : render.metroSchemaBg;
      ctx.fillRect(chunk.bbox.minX, chunk.bbox.minY, chunkSize, chunkSize);
      ctx.strokeStyle = render.unexploredBorderColor;
      ctx.lineWidth = 1.0 / Math.sqrt(camera.zoom);
      ctx.strokeRect(chunk.bbox.minX, chunk.bbox.minY, chunkSize, chunkSize);
    }
    ctx.restore();
  }

  if (isSurface) {
    const districts = metro.surfaceDistricts || [];
    ctx.save();
    for (let i = 0; i < districts.length; i += 1) {
      const d = districts[i];
      if (!bboxIntersects(d.bbox, viewBounds)) continue;
      const w = d.bbox.maxX - d.bbox.minX;
      const h = d.bbox.maxY - d.bbox.minY;

      ctx.fillStyle = render.metroDistrictFill;
      ctx.fillRect(d.bbox.minX, d.bbox.minY, w, h);

      const rad = d.radiation || 0;
      const radAlpha = Math.max(0.03, Math.min(0.34, rad * 0.32));
      ctx.fillStyle = `rgba(163, 230, 53, ${radAlpha.toFixed(3)})`;
      ctx.fillRect(d.bbox.minX, d.bbox.minY, w, h);

      if (rad >= 0.48 && profile.gradients) {
        drawRadiationHatching(ctx, d.bbox, render.metroRadHatchStep, render.metroRadHatchColor, camera.zoom);
      }

      ctx.fillStyle = 'rgba(12, 10, 9, 0.38)';
      for (let r = 0; r < (d.ruins || []).length; r += 1) {
        const blk = d.ruins[r];
        ctx.fillRect(blk.x, blk.y, blk.w, blk.h);
      }

      ctx.strokeStyle = render.metroDistrictBorder;
      ctx.lineWidth = 1.15 / Math.sqrt(camera.zoom);
      ctx.strokeRect(d.bbox.minX, d.bbox.minY, w, h);

      if (camera.zoom >= 0.42) {
        const fontSize = Math.round(11.5 / Math.sqrt(camera.zoom));
        ctx.font = `600 ${fontSize}px var(--font-sans, sans-serif)`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const radMark = rad >= 0.55 ? ` ☢${Math.round(rad * 100)}%` : '';
        const text = `${d.name}${radMark}`;
        ctx.lineWidth = 2.6 / Math.sqrt(camera.zoom);
        ctx.strokeStyle = 'rgba(14, 12, 10, 0.72)';
        ctx.strokeText(text, d.center.x, d.center.y);
        ctx.fillStyle = rad >= 0.55 ? 'rgba(220, 245, 165, 0.80)' : 'rgba(226, 214, 198, 0.72)';
        ctx.fillText(text, d.center.x, d.center.y);
      }
    }
    ctx.restore();

    const river = metro.cityRiver || [];
    if (river.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(river[0].x, river[0].y);
      for (let i = 1; i < river.length; i += 1) ctx.lineTo(river[i].x, river[i].y);

      ctx.strokeStyle = render.metroRiverEmbankmentColor;
      ctx.lineWidth = render.metroCityRiverWidth + 7;
      ctx.stroke();

      ctx.strokeStyle = render.metroCityRiverColor;
      ctx.lineWidth = render.metroCityRiverWidth;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(147, 197, 253, 0.22)';
      ctx.lineWidth = 2 / Math.sqrt(camera.zoom);
      ctx.stroke();
      ctx.restore();
    }

    const bridges = metro.bridges || [];
    if (bridges.length > 0) {
      ctx.save();
      ctx.fillStyle = render.metroBridgeColor;
      ctx.strokeStyle = '#120f0d';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < bridges.length; i += 1) {
        const b = bridges[i];
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        ctx.fillRect(-29, -6, 58, 12);
        ctx.strokeRect(-29, -6, 58, 12);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  const step = isSurface ? render.metroSubGridStep : render.oceanGridStep;
  const halfW = width / (2 * camera.zoom);
  const halfH = height / (2 * camera.zoom);
  const minX = Math.floor((camera.x - halfW) / step) * step;
  const maxX = Math.ceil((camera.x + halfW) / step) * step;
  const minY = Math.floor((camera.y - halfH) / step) * step;
  const maxY = Math.ceil((camera.y + halfH) / step) * step;

  ctx.save();
  ctx.strokeStyle = isSurface ? render.metroSubGridColor : 'rgba(243, 236, 225, 0.052)';
  ctx.lineWidth = 1 / camera.zoom;
  ctx.beginPath();
  for (let x = minX; x <= maxX; x += step) { ctx.moveTo(x, minY); ctx.lineTo(x, maxY); }
  for (let y = minY; y <= maxY; y += step) { ctx.moveTo(minX, y); ctx.lineTo(maxX, y); }
  ctx.stroke();
  ctx.restore();
}
