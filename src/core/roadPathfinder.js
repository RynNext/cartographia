/**
 * Поиск и сглаживание извилистых торговых путей (ядро, используется и генератором, и ручным редактором):
 * - findPortPlacement: ставит порт точно на устье реки у моря, реальный морской берег или речной берег
 * - computeTradeRoutePath: A* строго по сухопутным провинциям (обход морей/гор)
 *   или морской путь строго между прибрежными городами по водному графу, со сглаживанием Чайкина.
 */

const BIOME_MOVE_COST = {
  grassland: 1.0, steppe: 1.05, coast: 1.05, savanna: 1.1, cold_steppe: 1.15,
  temperate_forest: 1.32, taiga: 1.45, snow_taiga: 1.6, jungle: 1.65,
  tundra: 1.55, desert: 1.7, marsh: 2.3, mountains: 3.3, glacier: 3.1,
};

function pointSegDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq)) : 0;
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

export function findPortPlacement(prov, rivers = []) {
  const cx = prov.center.x;
  const cy = prov.center.y;
  // Учитываем только реальные береговые рёбра, граничащие с водой (rawNeighborId !== null), а не край холста
  const coastEdges = (prov.edges || []).filter((e) => !e.neighborId && e.rawNeighborId);

  if (coastEdges.length > 0 && rivers && rivers.length > 0) {
    let bestMouth = null;
    let bestFlow = -1;
    for (let i = 0; i < rivers.length; i += 1) {
      const r = rivers[i];
      const ends = [{ x: r.x1, y: r.y1 }, { x: r.x2, y: r.y2 }];
      for (let k = 0; k < ends.length; k += 1) {
        const pt = ends[k];
        for (let c = 0; c < coastEdges.length; c += 1) {
          const ce = coastEdges[c];
          if (pointSegDist(pt.x, pt.y, ce.x1, ce.y1, ce.x2, ce.y2) < 8 && (r.flow || 1) > bestFlow) {
            bestFlow = r.flow || 1;
            bestMouth = { x: pt.x, y: pt.y, coastMidX: (ce.x1 + ce.x2) * 0.5, coastMidY: (ce.y1 + ce.y2) * 0.5 };
          }
        }
      }
    }
    if (bestMouth) {
      const x = cx + (bestMouth.x - cx) * 0.78;
      const y = cy + (bestMouth.y - cy) * 0.78;
      return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, waterAngle: Math.atan2(bestMouth.coastMidY - cy, bestMouth.coastMidX - cx), portKind: 'estuary' };
    }
  }

  if (coastEdges.length > 0) {
    let bestEdge = coastEdges[0];
    let bestLen = -1;
    for (let i = 0; i < coastEdges.length; i += 1) {
      const len = Math.hypot(coastEdges[i].x2 - coastEdges[i].x1, coastEdges[i].y2 - coastEdges[i].y1);
      if (len > bestLen) { bestLen = len; bestEdge = coastEdges[i]; }
    }
    const mx = (bestEdge.x1 + bestEdge.x2) * 0.5;
    const my = (bestEdge.y1 + bestEdge.y2) * 0.5;
    return {
      x: Math.round((cx + (mx - cx) * 0.76) * 10) / 10,
      y: Math.round((cy + (my - cy) * 0.76) * 10) / 10,
      waterAngle: Math.atan2(my - cy, mx - cx),
      portKind: 'coastal',
    };
  }

  if (rivers && rivers.length > 0) {
    let bestDist = 90;
    let bestPt = null;
    for (let i = 0; i < rivers.length; i += 1) {
      const mx = (rivers[i].x1 + rivers[i].x2) * 0.5;
      const my = (rivers[i].y1 + rivers[i].y2) * 0.5;
      const d = Math.hypot(mx - cx, my - cy);
      if (d < bestDist) { bestDist = d; bestPt = { x: mx, y: my }; }
    }
    if (bestPt) {
      return {
        x: Math.round((cx + (bestPt.x - cx) * 0.65) * 10) / 10,
        y: Math.round((cy + (bestPt.y - cy) * 0.65) * 10) / 10,
        waterAngle: Math.atan2(bestPt.y - cy, bestPt.x - cx),
        portKind: 'river',
      };
    }
  }

  return { x: cx, y: cy, waterAngle: 0.4, portKind: 'inland' };
}

function chaikinOpen(points, iterations = 2) {
  let pts = points;
  for (let iter = 0; iter < iterations; iter += 1) {
    if (pts.length < 3) break;
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
      next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
}

function runAStar(startId, goalId, byId, getNeighbors, getStepCost) {
  const goal = byId.get(goalId);
  if (!byId.has(startId) || !goal) return null;

  const open = [startId];
  const openSet = new Set([startId]);
  const closed = new Set();
  const cameFrom = new Map();
  const gScore = new Map([[startId, 0]]);
  const fScore = new Map([[startId, Math.hypot(byId.get(startId).center.x - goal.center.x, byId.get(startId).center.y - goal.center.y)]]);

  while (open.length > 0) {
    let bestIdx = 0;
    let bestF = fScore.get(open[0]) ?? Infinity;
    for (let i = 1; i < open.length; i += 1) {
      const f = fScore.get(open[i]) ?? Infinity;
      if (f < bestF) { bestF = f; bestIdx = i; }
    }

    const currId = open[bestIdx];
    if (currId === goalId) {
      const path = [currId];
      let k = currId;
      while (cameFrom.has(k)) { k = cameFrom.get(k); path.push(k); }
      path.reverse();
      return path;
    }

    open.splice(bestIdx, 1);
    openSet.delete(currId);
    closed.add(currId);

    const curr = byId.get(currId);
    const currG = gScore.get(currId) ?? Infinity;
    const nbs = getNeighbors(curr);

    for (let i = 0; i < nbs.length; i += 1) {
      const nId = nbs[i];
      if (closed.has(nId)) continue;
      const nb = byId.get(nId);
      if (!nb) continue;
      const tentativeG = currG + getStepCost(curr, nb);
      if (tentativeG < (gScore.get(nId) ?? Infinity)) {
        cameFrom.set(nId, currId);
        gScore.set(nId, tentativeG);
        fScore.set(nId, tentativeG + Math.hypot(nb.center.x - goal.center.x, nb.center.y - goal.center.y));
        if (!openSet.has(nId)) { open.push(nId); openSet.add(nId); }
      }
    }
  }
  return null;
}

function findSharedEdgeMid(provA, provB) {
  const edges = provA.edges || [];
  for (let i = 0; i < edges.length; i += 1) {
    if (edges[i].neighborId === provB.id) {
      return { x: (edges[i].x1 + edges[i].x2) * 0.5, y: (edges[i].y1 + edges[i].y2) * 0.5 };
    }
  }
  return { x: (provA.center.x + provB.center.x) * 0.5, y: (provA.center.y + provB.center.y) * 0.5 };
}

function hashWiggle(ax, ay, idx) {
  let h = (Math.round(ax * 7) ^ Math.imul(Math.round(ay * 13), 374761393) ^ (idx * 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h >>> 0) / 4294967296) * 2 - 1;
}

function findAdjacentHarborWater(prov, city, waterById) {
  if (!prov || !prov.isCoastal || !prov.edges) return null;
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < prov.edges.length; i += 1) {
    const e = prov.edges[i];
    if (e.neighborId || !e.rawNeighborId) continue;
    const w = waterById.get(e.rawNeighborId);
    if (!w) continue;
    const d = Math.hypot(w.center.x - city.x, w.center.y - city.y);
    if (d < bestD) { bestD = d; best = w; }
  }
  return best;
}

function buildWaterRoute(cityA, cityB, provA, provB, waterCells) {
  if (!waterCells || waterCells.length === 0 || !provA?.isCoastal || !provB?.isCoastal) return null;
  const waterById = new Map(waterCells.map((w) => [w.id, w]));

  // Морской путь стартует и финиширует ТОЛЬКО в водных полигонах, непосредственно смежных с обоими берегами
  const wA = findAdjacentHarborWater(provA, cityA, waterById);
  const wB = findAdjacentHarborWater(provB, cityB, waterById);
  if (!wA || !wB) return null;

  const idPath = runAStar(
    wA.id,
    wB.id,
    waterById,
    (w) => (w.edges || []).map((e) => e.rawNeighborId).filter((id) => id && waterById.has(id)),
    (a, b) => Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y) * (b.isShelf ? 1.24 : 1.0)
  );
  if (!idPath) return null;

  const rawPts = [{ x: cityA.x, y: cityA.y }];
  for (let i = 0; i < idPath.length; i += 1) {
    rawPts.push({ ...waterById.get(idPath[i]).center });
  }
  rawPts.push({ x: cityB.x, y: cityB.y });
  return { kind: 'sea', points: chaikinOpen(rawPts, 2) };
}

function buildLandPoints(cityA, cityB, landPath, byId) {
  const rawPts = [{ x: cityA.x, y: cityA.y }];
  for (let i = 0; i < landPath.length; i += 1) {
    const curr = byId.get(landPath[i]);
    if (i > 0) rawPts.push(findSharedEdgeMid(byId.get(landPath[i - 1]), curr));
    if (i > 0 && i < landPath.length - 1) {
      const b = curr.bbox;
      const rad = b ? Math.min(b.maxX - b.minX, b.maxY - b.minY) * 0.16 : 8;
      rawPts.push({
        x: curr.center.x + hashWiggle(curr.center.x, curr.center.y, i) * rad,
        y: curr.center.y + hashWiggle(curr.center.y, curr.center.x, i + 17) * rad,
      });
    }
  }
  rawPts.push({ x: cityB.x, y: cityB.y });
  return { kind: 'land', points: chaikinOpen(rawPts, 2) };
}

export function computeTradeRoutePath(cityA, cityB, provinces, waterCells) {
  if (!cityA || !cityB) return null;
  const byId = new Map((provinces || []).map((p) => [p.id, p]));
  const provA = byId.get(cityA.provinceId);
  const provB = byId.get(cityB.provinceId);

  const landPath = runAStar(
    cityA.provinceId,
    cityB.provinceId,
    byId,
    (p) => p.neighbors || [],
    (a, b) => {
      const d = Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y);
      const mult = BIOME_MOVE_COST[b.terrain || b.biome] || 1.25;
      return d * mult * ((b.riverFlow || 0) > 0 ? 0.88 : 1.0);
    }
  );

  const bothCoastalPorts = cityA.type === 'port' && cityB.type === 'port' && provA?.isCoastal && provB?.isCoastal;
  if (bothCoastalPorts && (!landPath || landPath.length > 7)) {
    const sea = buildWaterRoute(cityA, cityB, provA, provB, waterCells);
    if (sea) return sea;
  }

  if (landPath) {
    return buildLandPoints(cityA, cityB, landPath, byId);
  }

  // Сухопутной связности нет: прокладываем морской маршрут, только если оба города выходят к воде
  const sea = buildWaterRoute(cityA, cityB, provA, provB, waterCells);
  if (sea) return sea;

  // Не строим невозможных прямых дорог через океан или сушу
  return null;
}
