import {
  buildSmoothBoundaryLoops,
  lightenColor,
  traceFlatProvincePath,
  traceLoopsPath,
} from '../coastGeometry.js';

/**
 * Политический «стеклянный» слой Фэнтези поверх кэшированного рельефа (Баланс / Графика):
 * - кэширует сглаженные Чайкиным замкнутые контуры каждой державы по полной карте,
 *   чтобы при сильном приближении (частичном выходе страны за экран) границы не рвались в угловатые гексы
 * - полупрозрачная заливка + мягкий Inner/Outer Glow в цвете фракции.
 */

let cachedLoopKey = '';
let cachedGroups = new Map();

function collectNationPerimeterEdges(list, turn) {
  const outer = [];
  for (let i = 0; i < list.length; i += 1) {
    const p = list[i];
    const myOwner = turn.owners[p.id];
    const edges = p.edges;
    if (!edges) continue;
    for (let e = 0; e < edges.length; e += 1) {
      const edge = edges[e];
      const nbOwner = edge.neighborId ? turn.owners[edge.neighborId] : null;
      if (nbOwner !== myOwner) outer.push(edge);
    }
  }
  return outer;
}

function ensureCachedNationLoops(state, turn, diploNationId, profile) {
  const { render } = state.config;
  const { runtime, ui, map, nations } = state;
  const isDiplo = ui.mapMode === 'diplomatic';
  const key = `${runtime.mapSessionId || 0}:${runtime.ownersVersion}:${runtime.terrainVersion}:${state.currentTurnIndex}:${ui.graphicsQuality}:${ui.mapMode}:${isDiplo ? diploNationId || '' : ''}`;
  if (key === cachedLoopKey) return cachedGroups;

  const byKey = new Map();
  const allProvs = map.provinces || [];
  for (let i = 0; i < allProvs.length; i += 1) {
    const p = allProvs[i];
    const ownerId = turn.owners[p.id];
    if (!ownerId || (!isDiplo && !nations[ownerId])) continue;

    const color = isDiplo
      ? (diploNationId && ownerId === diploNationId ? render.diplomaticSelectedColor : render.diplomaticOtherNationColor)
      : nations[ownerId].color;

    const groupKey = isDiplo ? color : ownerId;
    if (!byKey.has(groupKey)) byKey.set(groupKey, { color, list: [] });
    byKey.get(groupKey).list.push(p);
  }

  const fractalIter = profile.fractalIter || 0;
  const smoothIters = fractalIter > 0 ? 2 : 0;
  const fIter = fractalIter >= 3 ? 1 : 0;
  const amp = render.coastFractalAmp;

  const built = new Map();
  for (const [groupKey, group] of byKey.entries()) {
    const outerEdges = collectNationPerimeterEdges(group.list, turn);
    const loops = buildSmoothBoundaryLoops(outerEdges, smoothIters, fIter, amp * 0.72);
    built.set(groupKey, {
      color: group.color,
      brightBorder: lightenColor(group.color, 0.36),
      list: group.list,
      loops,
      allClosed: loops.length > 0 && loops.every((l) => l.closed),
    });
  }

  cachedLoopKey = key;
  cachedGroups = built;
  return built;
}

export function renderPoliticalOverlayAndInnerGlow(ctx, visible, state, turn, diploNationId, zoom, profile) {
  const { render } = state.config;
  const isDiplo = state.ui.mapMode === 'diplomatic';
  const invScale = 1 / Math.sqrt(zoom);

  // Определяем, какие державы попадают в текущую видимую область камеры
  const activeKeys = new Set();
  for (let i = 0; i < visible.length; i += 1) {
    const ownerId = turn.owners[visible[i].id];
    if (!ownerId || (!isDiplo && !state.nations[ownerId])) continue;
    const color = isDiplo
      ? (diploNationId && ownerId === diploNationId ? render.diplomaticSelectedColor : render.diplomaticOtherNationColor)
      : state.nations[ownerId].color;
    activeKeys.add(isDiplo ? color : ownerId);
  }
  if (activeKeys.size === 0) return;

  const groups = ensureCachedNationLoops(state, turn, diploNationId, profile);

  for (const groupKey of activeKeys) {
    const group = groups.get(groupKey);
    if (!group) continue;

    ctx.save();
    if (group.allClosed) {
      traceLoopsPath(ctx, group.loops);
      ctx.globalAlpha = render.politicalFillAlpha;
      ctx.fillStyle = group.color;
      ctx.fill('evenodd');

      if (profile.innerBorderGlow) {
        ctx.clip('evenodd');
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.globalAlpha = render.politicalInnerGlowAlpha;
        ctx.strokeStyle = group.color;
        ctx.lineWidth = render.politicalInnerGlowWidth * invScale;
        ctx.stroke();
      }
    } else {
      ctx.globalAlpha = render.politicalFillAlpha;
      ctx.fillStyle = group.color;
      for (let i = 0; i < group.list.length; i += 1) {
        traceFlatProvincePath(ctx, group.list[i]);
        ctx.fill();
      }
    }
    ctx.restore();

    if (profile.outerBorderGlow && group.loops.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      traceLoopsPath(ctx, group.loops);

      ctx.globalAlpha = render.politicalOuterGlowAlpha;
      ctx.strokeStyle = group.color;
      ctx.lineWidth = render.politicalOuterGlowWidth * invScale;
      if (profile.atmosphere && profile.shadows) {
        ctx.shadowColor = group.brightBorder;
        ctx.shadowBlur = render.politicalShadowBlur * invScale;
      }
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.globalAlpha = render.politicalBorderCoreAlpha;
      ctx.strokeStyle = group.brightBorder;
      ctx.lineWidth = render.politicalBorderCoreWidth * invScale;
      ctx.stroke();
      ctx.restore();
    }
  }
}
