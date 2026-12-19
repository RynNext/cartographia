import { bboxIntersects, pointInBounds, segmentIntersectsBounds } from '../../core/viewportCulling.js';

/**
 * Космические слои рендера (с поддержкой профилей FPS / Баланс / Графика и пустой песочницы):
 * - 3 слоя фоновых звёзд с эффектом параллакса и плавным мерцанием
 * - мягкие радиальные градиенты туманностей и галактического ядра
 * - спектральные ореолы звёзд на radialGradient.
 */

export function renderSpaceBackdrop(ctx, state, viewport, options = {}) {
  const { render } = state.config;
  const profile = options.profile || state.config.graphicsProfiles.balanced;
  const { width, height, camera, viewBounds } = viewport;
  const { backdropStars, galaxyCore, nebulae, worldMode, chunks } = state.map;

  // 1. Глубокий тёмный космос #090A0F
  ctx.save();
  ctx.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
  ctx.fillStyle = render.spaceBgColor;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // В бесконечной песочнице подсвечиваем границы открытых чанков
  if (worldMode === 'infinite' && chunks) {
    const chunkSize = state.map.chunkSize || 1000;
    ctx.save();
    ctx.strokeStyle = render.unexploredBorderColor;
    ctx.lineWidth = 1.0 / Math.sqrt(camera.zoom);
    for (const chunk of Object.values(chunks)) {
      if (!bboxIntersects(chunk.bbox, viewBounds)) continue;
      ctx.strokeRect(chunk.bbox.minX, chunk.bbox.minY, chunkSize, chunkSize);
    }
    ctx.restore();
  }

  // 2. 3 слоя фоновых звёзд с эффектом параллакса (и мерцанием в «Графика»)
  if (backdropStars && backdropStars.length > 0) {
    const factors = render.spaceParallaxFactors || [0.24, 0.54, 0.86];
    const refX = worldMode === 'infinite' ? 500 : state.map.width * 0.5;
    const refY = worldMode === 'infinite' ? 500 : state.map.height * 0.5;
    const animT = profile.animations ? state.runtime.animTime * render.spaceTwinkleSpeed : 0;
    const invZoom = 1 / Math.sqrt(camera.zoom);

    ctx.save();
    for (let i = 0; i < backdropStars.length; i += 1) {
      const s = backdropStars[i];
      const pFactor = profile.gradients ? (factors[s.layer || 0] ?? 0.6) : 1;
      const px = s.x + (camera.x - refX) * (1 - pFactor);
      const py = s.y + (camera.y - refY) * (1 - pFactor);
      if (!pointInBounds(px, py, viewBounds, 40)) continue;

      let alpha = s.alpha;
      if (profile.animations && s.phase !== undefined) {
        alpha *= 0.72 + 0.28 * Math.sin(animT + s.phase);
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      ctx.arc(px, py, s.r * invZoom, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Свечение галактического ядра
  if (galaxyCore && profile.gradients) {
    const glowR = galaxyCore.radius * 2.8;
    const grad = ctx.createRadialGradient(
      galaxyCore.x, galaxyCore.y, galaxyCore.radius * 0.1,
      galaxyCore.x, galaxyCore.y, glowR
    );
    grad.addColorStop(0, render.spaceCoreInnerColor);
    grad.addColorStop(0.42, render.spaceCoreMidColor);
    grad.addColorStop(1, render.spaceCoreOuterColor);

    ctx.save();
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(galaxyCore.x, galaxyCore.y, glowR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Мягкие облака туманностей (radialGradient в Баланс/Графика)
  if (nebulae && nebulae.length > 0 && profile.gradients) {
    ctx.save();
    for (let i = 0; i < nebulae.length; i += 1) {
      const n = nebulae[i];
      if (!pointInBounds(n.x, n.y, viewBounds, n.radius * 1.4)) continue;

      const g1 = ctx.createRadialGradient(n.x, n.y, n.radius * 0.06, n.x, n.y, n.radius);
      g1.addColorStop(0, n.primary);
      g1.addColorStop(1, render.spaceCoreOuterColor);
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
      ctx.fill();

      const sx = n.x + n.offsetX;
      const sy = n.y + n.offsetY;
      const sr = n.radius * 0.8;
      const g2 = ctx.createRadialGradient(sx, sy, sr * 0.05, sx, sy, sr);
      g2.addColorStop(0, n.secondary);
      g2.addColorStop(1, render.spaceCoreOuterColor);
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 5. Едва заметная координатная сетка космоса
  const step = render.oceanGridStep;
  const halfW = width / (2 * camera.zoom);
  const halfH = height / (2 * camera.zoom);
  const minX = Math.floor((camera.x - halfW) / step) * step;
  const maxX = Math.ceil((camera.x + halfW) / step) * step;
  const minY = Math.floor((camera.y - halfH) / step) * step;
  const maxY = Math.ceil((camera.y + halfH) / step) * step;

  ctx.save();
  ctx.strokeStyle = render.spaceGridColor;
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

export function renderSpaceObjects(ctx, state, viewport, options = {}) {
  const { render, galaxy } = state.config;
  const profile = options.profile || state.config.graphicsProfiles.balanced;
  const { provinces, hyperlanes } = state.map;
  const zoom = viewport.camera.zoom;
  const viewBounds = viewport.viewBounds;
  const invScale = 1 / Math.sqrt(zoom);
  const isLogistics = state.ui.mapMode === 'physical' && state.ui.spaceLayer === 'logistics';

  // 1. Гиперкоридоры
  if (hyperlanes && hyperlanes.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = (isLogistics ? render.hyperlaneLogisticsWidth : render.hyperlaneWidth) * invScale;

    ctx.strokeStyle = isLogistics ? render.hyperlaneLogisticsColor : render.hyperlaneColor;
    ctx.beginPath();
    for (let i = 0; i < hyperlanes.length; i += 1) {
      const h = hyperlanes[i];
      if (h.isLong || !segmentIntersectsBounds(h.x1, h.y1, h.x2, h.y2, viewBounds, 30)) continue;
      ctx.moveTo(h.x1, h.y1);
      ctx.lineTo(h.x2, h.y2);
    }
    ctx.stroke();

    ctx.strokeStyle = render.hyperlaneLongColor;
    ctx.setLineDash([7 * invScale, 5 * invScale]);
    ctx.beginPath();
    for (let i = 0; i < hyperlanes.length; i += 1) {
      const h = hyperlanes[i];
      if (!h.isLong || !segmentIntersectsBounds(h.x1, h.y1, h.x2, h.y2, viewBounds, 30)) continue;
      ctx.moveTo(h.x1, h.y1);
      ctx.lineTo(h.x2, h.y2);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 2. Звёздные системы со спектральным radialGradient-ореолом и подписями
  const showAllLabels = zoom >= render.starLabelMinZoom;
  const hoverId = options.isExport ? null : state.ui.hoverProvinceId;
  const selectedId = !options.isExport && state.ui.selection?.type === 'province' ? state.ui.selection.id : null;
  const linkId = options.isExport ? null : state.ui.spaceLinkFromSystemId;

  ctx.save();
  ctx.font = `500 ${Math.round(render.starLabelFontSize * invScale * 10) / 10}px var(--font-sans, sans-serif)`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  for (let i = 0; i < provinces.length; i += 1) {
    const sys = provinces[i];
    const x = sys.center.x;
    const y = sys.center.y;
    if (!pointInBounds(x, y, viewBounds, 55)) continue;

    const cls = galaxy.starClasses[sys.starClass] || galaxy.starClasses.G;
    const r = cls.radius * invScale;

    if (profile.gradients) {
      const haloR = r * render.spaceStarHaloFactor;
      const halo = ctx.createRadialGradient(x, y, r * 0.25, x, y, haloR);
      halo.addColorStop(0, cls.glow);
      halo.addColorStop(1, 'rgba(9, 10, 15, 0)');
      ctx.save();
      ctx.globalAlpha = sys.starClass === 'black_hole' ? 0.55 : 0.44;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (sys.starClass === 'black_hole') {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = cls.color;
      ctx.fill();
      ctx.lineWidth = 2.0 * invScale;
      ctx.strokeStyle = cls.glow;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = cls.color;
      ctx.fill();
      if (sys.starClass === 'neutron') {
        ctx.lineWidth = 1.1 * invScale;
        ctx.strokeStyle = cls.glow;
        ctx.beginPath();
        ctx.arc(x, y, r * 1.75, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (sys.id === linkId) {
      ctx.lineWidth = 2.2 * invScale;
      ctx.strokeStyle = render.selectedStrokeColor;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (showAllLabels || sys.id === hoverId || sys.id === selectedId) {
      ctx.fillStyle = render.starLabelColor;
      ctx.fillText(sys.name, x, y + r + 5 * invScale);
    }
  }
  ctx.restore();
}
