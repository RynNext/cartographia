import { bboxIntersects } from '../../core/viewportCulling.js';
import { parseColorToRgb, traceOrganicProvincePath } from '../coastGeometry.js';
import { renderPoliticalOverlayAndInnerGlow } from './politicalOverlay.js';

/**
 * Слой 2: Провинции суши (Фэнтези) и космические сектора (Космос) с поддержкой 3 профилей:
 * - FPS: плоские полигоны в обновлённой палитре атласа без фракталов и shadowBlur
 * - Баланс / Графика (Фэнтези): «стеклянный» слой держав + светящиеся объединённые контуры поверх кэша рельефа
 * - Космос: сектора Вороного и неоновые внешние границы империй (без изменений).
 */
function traceFlatPolygon(ctx, polygon) {
  if (!polygon || polygon.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(polygon[0].x, polygon[0].y);
  for (let i = 1; i < polygon.length; i += 1) ctx.lineTo(polygon[i].x, polygon[i].y);
  ctx.closePath();
}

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

function getSelectedDiplomaticNationId(state, turn) {
  if (state.ui.focusNationId) return state.ui.focusNationId;
  const sel = state.ui.selection;
  if (!sel) return state.ui.activeNationId;
  if (sel.type === 'province') return turn.owners[sel.id] || null;
  if (sel.type === 'legion') return turn.legions.find((l) => l.id === sel.id)?.nationId || null;
  return state.ui.activeNationId;
}

function resolveSpaceFill(province, state, turn, diploNationId) {
  const { render, galaxy } = state.config;
  const mode = state.ui.mapMode;
  const ownerId = turn.owners[province.id];

  if (mode === 'physical') {
    const layer = state.ui.spaceLayer || 'political';
    if (layer === 'logistics') {
      const role = galaxy.logisticsRoles[province.logisticsRole] || galaxy.logisticsRoles.standard;
      return { color: role.color, alpha: render.spaceSectorAlpha * 1.3 };
    }
    if (layer === 'resources') {
      return { color: sampleColorRamp(render.spaceResourceRamp, province.resourceScore ?? 0.3), alpha: render.spaceSectorAlpha * 1.35 };
    }
  }
  if (mode === 'diplomatic') {
    if (!ownerId) return { color: render.spaceNeutralFill, alpha: 1 };
    const c = diploNationId && ownerId === diploNationId ? render.diplomaticSelectedColor : render.diplomaticOtherNationColor;
    return { color: c, alpha: render.spaceSectorAlpha };
  }
  if (ownerId && state.nations[ownerId]) {
    return { color: state.nations[ownerId].color, alpha: render.spaceSectorAlpha };
  }
  return { color: render.spaceNeutralFill, alpha: 1 };
}

function resolveTerrainBaseColor(province, state) {
  const { render, terrainTypes } = state.config;
  if (state.ui.mapMode === 'physical') {
    const layer = state.ui.physicalLayer || 'biomes';
    if (layer === 'elevation') return sampleColorRamp(render.elevationRamp, province.heightAboveSea ?? province.elevation ?? 0.5);
    if (layer === 'temperature') return sampleColorRamp(render.temperatureRamp, province.temperature ?? 0.5);
    if (layer === 'moisture') return sampleColorRamp(render.moistureRamp, province.moisture ?? 0.5);
  }
  return terrainTypes[province.terrain || province.biome]?.color || render.neutralFill;
}

function renderFlatFantasyFps(ctx, visible, state, turn, diploNationId, zoom) {
  const { render } = state.config;
  const mode = state.ui.mapMode;
  const invScale = 1 / Math.sqrt(zoom);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = render.provinceBorderWidth * invScale;
  ctx.strokeStyle = render.provinceBorderColor;

  for (let i = 0; i < visible.length; i += 1) {
    const p = visible[i];
    traceFlatPolygon(ctx, p.polygon);
    ctx.fillStyle = resolveTerrainBaseColor(p, state);
    ctx.fill();

    if (mode !== 'physical') {
      const ownerId = turn.owners[p.id];
      if (ownerId && (mode === 'diplomatic' || state.nations[ownerId])) {
        ctx.globalAlpha = render.politicalFillAlpha;
        ctx.fillStyle =
          mode === 'diplomatic'
            ? (diploNationId && ownerId === diploNationId ? render.diplomaticSelectedColor : render.diplomaticOtherNationColor)
            : state.nations[ownerId].color;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    ctx.stroke();
  }
  ctx.restore();

  // Чёткая береговая линия без фракталов
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < visible.length; i += 1) {
    for (const edge of visible[i].edges) {
      if (!edge.neighborId) {
        ctx.moveTo(edge.x1, edge.y1);
        ctx.lineTo(edge.x2, edge.y2);
      }
    }
  }
  ctx.strokeStyle = render.coastlineStroke;
  ctx.lineWidth = render.coastlineWidth * invScale;
  ctx.stroke();
  ctx.restore();
}

export function renderProvinceLayer(ctx, state, viewport, options = {}) {
  const turn = state.turns[state.currentTurnIndex];
  if (!turn) return;

  const { provinces } = state.map;
  const { render, brush } = state.config;
  const profile = options.profile || state.config.graphicsProfiles.balanced;
  const terrainBaked = Boolean(options.terrainBaked);
  const isSpace = state.map.kind === 'space';
  const zoom = viewport.camera.zoom;
  const viewBounds = viewport.viewBounds;
  const diploNationId = state.ui.mapMode === 'diplomatic' ? getSelectedDiplomaticNationId(state, turn) : null;

  const visible = [];
  for (let i = 0; i < provinces.length; i += 1) {
    const p = provinces[i];
    if (bboxIntersects(p.bbox, viewBounds)) visible.push(p);
  }

  // 1. Заливка провинций / секторов
  if (isSpace) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineWidth = render.provinceBorderWidth / Math.sqrt(zoom);
    ctx.strokeStyle = render.spaceSectorBorderColor;

    for (let i = 0; i < visible.length; i += 1) {
      const p = visible[i];
      traceFlatPolygon(ctx, p.polygon);
      const fill = resolveSpaceFill(p, state, turn, diploNationId);
      ctx.globalAlpha = fill.alpha;
      ctx.fillStyle = fill.color;
      ctx.fill();
      ctx.globalAlpha = 1;
      if (!turn.owners[p.id]) ctx.stroke();
    }
    ctx.restore();
  } else if (!terrainBaked) {
    renderFlatFantasyFps(ctx, visible, state, turn, diploNationId, zoom);
  } else if (state.ui.mapMode !== 'physical') {
    renderPoliticalOverlayAndInnerGlow(ctx, visible, state, turn, diploNationId, zoom, profile);
  }

  // 2. Государственные границы (в Фэнтези Баланс/Графика уже нарисованы светящиеся контуры в politicalOverlay)
  const needsSimpleBorders = isSpace || (!terrainBaked && state.ui.mapMode !== 'physical');
  if (needsSimpleBorders) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (isSpace && profile.innerBorderGlow) {
      const byEmp = new Map();
      for (let i = 0; i < visible.length; i += 1) {
        const p = visible[i];
        const ownerA = turn.owners[p.id];
        if (!ownerA || !state.nations[ownerA]) continue;
        if (!byEmp.has(ownerA)) byEmp.set(ownerA, []);
        for (const edge of p.edges) {
          const ownerB = edge.neighborId ? turn.owners[edge.neighborId] : null;
          if (ownerA !== ownerB) byEmp.get(ownerA).push(edge);
        }
      }
      for (const [empId, edges] of byEmp.entries()) {
        if (edges.length === 0) continue;
        const empColor = state.nations[empId].color;
        ctx.beginPath();
        for (let k = 0; k < edges.length; k += 1) {
          ctx.moveTo(edges[k].x1, edges[k].y1);
          ctx.lineTo(edges[k].x2, edges[k].y2);
        }
        ctx.globalAlpha = render.spaceNeonOuterAlpha;
        ctx.strokeStyle = empColor;
        ctx.lineWidth = render.spaceNeonOuterWidth / Math.sqrt(zoom);
        ctx.stroke();

        ctx.globalAlpha = 0.92;
        ctx.lineWidth = render.spaceNeonCoreWidth / Math.sqrt(zoom);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.beginPath();
      for (let i = 0; i < visible.length; i += 1) {
        const p = visible[i];
        const ownerA = turn.owners[p.id] || null;
        for (const edge of p.edges) {
          if (!edge.neighborId) {
            if (isSpace && ownerA) {
              ctx.moveTo(edge.x1, edge.y1);
              ctx.lineTo(edge.x2, edge.y2);
            }
            continue;
          }
          if (p.id > edge.neighborId) continue;
          const ownerB = turn.owners[edge.neighborId] || null;
          if (ownerA !== ownerB && (ownerA || ownerB)) {
            ctx.moveTo(edge.x1, edge.y1);
            ctx.lineTo(edge.x2, edge.y2);
          }
        }
      }
      ctx.strokeStyle = isSpace ? render.spaceOuterBorderColor : render.nationBorderColor;
      ctx.lineWidth = render.nationBorderWidth / Math.sqrt(zoom);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (options.isExport) return;

  // 3. Подсветка наведения и превью кисти
  const hovered = state.ui.hoverProvinceId ? visible.find((p) => p.id === state.ui.hoverProvinceId) : null;
  if (hovered) {
    ctx.save();
    if (!isSpace && profile.fractalIter > 0) {
      traceOrganicProvincePath(ctx, hovered, profile.fractalIter, render.coastFractalAmp);
    } else {
      traceFlatPolygon(ctx, hovered.polygon);
    }
    ctx.fillStyle = render.hoverOverlayColor;
    ctx.fill();

    const isBrushTool = state.ui.activeTool === 'brush' || state.ui.activeTool === 'eraser';
    if (isBrushTool && state.ui.brushMode === 'radius') {
      ctx.beginPath();
      ctx.arc(hovered.center.x, hovered.center.y, state.ui.brushRadiusWorld, 0, Math.PI * 2);
      ctx.fillStyle = brush.previewFill;
      ctx.fill();
      ctx.strokeStyle = brush.previewStroke;
      ctx.lineWidth = 1.5 / zoom;
      ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Контур выбранной провинции / системы
  if (state.ui.selection?.type === 'province') {
    const selected = visible.find((p) => p.id === state.ui.selection.id);
    if (selected) {
      ctx.save();
      if (!isSpace && profile.fractalIter > 0) {
        traceOrganicProvincePath(ctx, selected, profile.fractalIter, render.coastFractalAmp);
      } else {
        traceFlatPolygon(ctx, selected.polygon);
      }
      ctx.strokeStyle = render.selectedStrokeColor;
      ctx.lineWidth = render.selectedStrokeWidth / Math.sqrt(zoom);
      ctx.stroke();
      ctx.restore();
    }
  }
}
