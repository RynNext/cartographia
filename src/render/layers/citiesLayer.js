import { getEntityScale } from '../../core/spatial.js';
import { pointInBounds } from '../../core/viewportCulling.js';
import { getCitySprite } from '../citySprites.js';

/**
 * Слой городов и извилистых торговых путей Фэнтези:
 * - Сухопутные дороги (A* в обход морей и гор): тёплый тракт с каймой и пунктиром-колеёй
 * - Морские пути между портами: морской пунктир в обход суши + миниатюрный парусник
 * - Изометрические спрайты тушь+акварель (Баланс/Графика) и быстрые значки (FPS).
 */

function routeVisible(points, viewBounds) {
  if (!viewBounds) return true;
  for (let i = 0; i < points.length; i += 1) {
    if (pointInBounds(points[i].x, points[i].y, viewBounds, 60)) return true;
  }
  return false;
}

function tracePolyline(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    ctx.lineTo(points[i].x, points[i].y);
  }
}

function renderTradeRoutes(ctx, routes, cityById, renderCfg, scale, viewBounds, profile) {
  if (!routes || routes.length === 0) return;

  const boat = profile.gradients ? getCitySprite('sailboat') : null;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < routes.length; i += 1) {
    const r = routes[i];
    const a = cityById.get(r.fromCityId);
    const b = cityById.get(r.toCityId);
    if (!a || !b) continue;

    const pts = r.points && r.points.length >= 2 ? r.points : [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
    if (!routeVisible(pts, viewBounds)) continue;

    if (r.kind === 'sea') {
      // Морской торговый путь по водному графу
      ctx.setLineDash([7 * scale, 6 * scale]);
      ctx.strokeStyle = renderCfg.roadSeaColor;
      ctx.lineWidth = 1.65 * scale;
      tracePolyline(ctx, pts);
      ctx.stroke();
      ctx.setLineDash([]);

      // Миниатюрный парусник на середине морского маршрута
      if (boat && pts.length >= 3) {
        const mid = pts[Math.floor(pts.length * 0.5)];
        if (pointInBounds(mid.x, mid.y, viewBounds, 40)) {
          const s = 22 * scale;
          ctx.drawImage(boat, mid.x - s * 0.5, mid.y - s * 0.58, s, s);
        }
      }
    } else {
      // Сухопутный извилистый тракт: тёплая кайма-тень + охристое полотно + тонкий блик
      ctx.setLineDash([]);
      tracePolyline(ctx, pts);
      ctx.strokeStyle = renderCfg.roadLandCasing;
      ctx.lineWidth = 3.5 * scale;
      ctx.stroke();

      ctx.strokeStyle = renderCfg.roadLandCore;
      ctx.lineWidth = 1.85 * scale;
      ctx.stroke();

      if (profile.gradients) {
        ctx.setLineDash([3.5 * scale, 4.5 * scale]);
        ctx.strokeStyle = renderCfg.roadLandHighlight;
        ctx.lineWidth = 0.85 * scale;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
  ctx.restore();
}

function drawFastCityIcon(ctx, city, cfg, scale, isSelected, isHovered, isLinkSource) {
  const typeInfo = cfg.types[city.type] || cfg.types.city;
  const statusInfo = cfg.statuses[city.status] || cfg.statuses.normal;
  const r = (cfg.radius + (city.type === 'capital' ? 2.5 : 0)) * scale;

  ctx.save();
  ctx.translate(city.x, city.y);
  if (city.status === 'ruined') ctx.globalAlpha = 0.58;

  ctx.beginPath();
  if (city.type === 'fortress') ctx.rect(-r, -r, r * 2, r * 2);
  else if (city.type === 'port') {
    ctx.moveTo(0, -r * 1.15);
    ctx.lineTo(r * 1.15, 0);
    ctx.lineTo(0, r * 1.15);
    ctx.lineTo(-r * 1.15, 0);
    ctx.closePath();
  } else ctx.arc(0, 0, r, 0, Math.PI * 2);

  ctx.fillStyle = typeInfo.bg;
  ctx.fill();
  ctx.lineWidth = (isSelected || isHovered || isLinkSource ? 2.2 : 1.5) * scale;
  ctx.strokeStyle = isLinkSource ? '#f39c12' : city.status === 'besieged' ? statusInfo.color : typeInfo.color;
  ctx.stroke();

  ctx.fillStyle = typeInfo.color;
  ctx.font = `700 ${Math.round(10.5 * scale)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(typeInfo.symbol, 0, 0.5 * scale);
  ctx.restore();
}

function drawAtlasCitySprite(ctx, city, cfg, scale, isSelected, isHovered, isLinkSource) {
  const statusInfo = cfg.statuses[city.status] || cfg.statuses.normal;
  const baseSize =
    city.type === 'capital' ? 58 : city.type === 'fortress' ? 48 : city.type === 'port' ? 50 : 44;
  const drawSize = baseSize * scale;
  const sprite = getCitySprite(city.type);
  const flipPort = city.type === 'port' && Math.cos(city.waterAngle || 0) < 0;

  ctx.save();
  ctx.translate(city.x, city.y);

  // Кольцо выделения, наведения или осады у основания
  if (isSelected || isHovered || isLinkSource || city.status === 'besieged') {
    ctx.beginPath();
    ctx.ellipse(0, drawSize * 0.14, drawSize * 0.44, drawSize * 0.22, 0, 0, Math.PI * 2);
    ctx.lineWidth = (isSelected || isLinkSource ? 2.4 : 1.7) * scale;
    ctx.strokeStyle = isLinkSource
      ? '#f39c12'
      : city.status === 'besieged'
      ? statusInfo.color
      : isSelected
      ? '#fff5d6'
      : 'rgba(255, 240, 200, 0.65)';
    ctx.stroke();
  }

  if (city.status === 'ruined') ctx.globalAlpha = 0.54;
  if (flipPort) ctx.scale(-1, 1);
  ctx.drawImage(sprite, -drawSize * 0.5, -drawSize * 0.58, drawSize, drawSize);

  if (city.status === 'ruined') {
    ctx.strokeStyle = statusInfo.color;
    ctx.lineWidth = 2.0 * scale;
    ctx.beginPath();
    ctx.moveTo(-drawSize * 0.24, -drawSize * 0.2);
    ctx.lineTo(drawSize * 0.24, drawSize * 0.22);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderCitiesLayer(ctx, state, viewport, options = {}) {
  const turn = state.turns[state.currentTurnIndex];
  const cities = turn?.cities;
  if (!cities || cities.length === 0) return;

  const cfg = state.config.cities;
  const renderCfg = state.config.render;
  const profile = options.profile || state.config.graphicsProfiles.balanced;
  const zoom = viewport.camera.zoom;
  const viewBounds = viewport.viewBounds;
  const scale = getEntityScale(zoom, cfg.minScaleZoom, cfg.maxScaleZoom);
  const cityById = new Map(cities.map((c) => [c.id, c]));

  // 1. Извилистые сухопутные дороги и морские пути
  renderTradeRoutes(ctx, turn.tradeRoutes || [], cityById, renderCfg, scale, viewBounds, profile);

  // 2. Спрайты (или быстрые иконки в FPS) и подписи видимых городов
  const showLabels = zoom >= cfg.labelMinZoom;
  const linkSourceId = options.isExport ? null : state.ui.linkingTradeFromCityId;
  const useSprites = Boolean(profile.gradients);
  const sorted = cities.slice().sort((a, b) => a.y - b.y);

  ctx.save();
  const fontFamily = useSprites ? renderCfg.fantasyFontFamily : 'var(--font-sans, sans-serif)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';

  for (let i = 0; i < sorted.length; i += 1) {
    const city = sorted[i];
    if (!pointInBounds(city.x, city.y, viewBounds, 70)) continue;

    const isSelected = !options.isExport && state.ui.selection?.type === 'city' && state.ui.selection.id === city.id;
    const isHovered = !options.isExport && state.ui.hoverEntity?.type === 'city' && state.ui.hoverEntity.id === city.id;
    const isLinkSource = linkSourceId === city.id;

    if (useSprites) {
      drawAtlasCitySprite(ctx, city, cfg, scale, isSelected, isHovered, isLinkSource);
    } else {
      drawFastCityIcon(ctx, city, cfg, scale, isSelected, isHovered, isLinkSource);
    }

    if (showLabels || city.type === 'capital' || isSelected || isHovered) {
      const fSize = (city.type === 'capital' ? cfg.labelFontSize + 1.8 : cfg.labelFontSize) * scale;
      const labelY = city.y + (useSprites ? (city.type === 'capital' ? 18 : 14) : cfg.radius + 5) * scale;
      ctx.font = `${city.type === 'capital' ? 700 : 600} ${Math.round(fSize * 10) / 10}px ${fontFamily}`;
      ctx.lineWidth = 3.0 * scale;
      ctx.strokeStyle = 'rgba(14, 11, 8, 0.84)';
      ctx.strokeText(city.name, city.x, labelY);
      ctx.fillStyle = city.status === 'besieged' ? cfg.statuses.besieged.color : '#f7f0de';
      ctx.fillText(city.name, city.x, labelY);
    }
  }
  ctx.restore();
}
