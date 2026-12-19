/**
 * Геометрия и пространственные запросы, независимые от конкретного генератора.
 */
export function pointInPolygon(px, py, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function findProvinceAt(provinces, wx, wy) {
  for (let i = 0; i < provinces.length; i += 1) {
    const p = provinces[i];
    const b = p.bbox;
    if (b && (wx < b.minX || wx > b.maxX || wy < b.minY || wy > b.maxY)) continue;
    if (pointInPolygon(wx, wy, p.polygon)) return p;
  }
  return null;
}

export function findWaterCellAt(waterCells, wx, wy) {
  if (!waterCells || waterCells.length === 0) return null;
  for (let i = 0; i < waterCells.length; i += 1) {
    const w = waterCells[i];
    const b = w.bbox;
    if (b && (wx < b.minX || wx > b.maxX || wy < b.minY || wy > b.maxY)) continue;
    if (pointInPolygon(wx, wy, w.polygon)) return w;
  }
  return null;
}

export function getProvincesInBrush(provinces, originProvince, mode, radiusWorld) {
  if (!originProvince) return [];
  if (mode !== 'radius') return [originProvince];

  const rSq = radiusWorld * radiusWorld;
  const ox = originProvince.center.x;
  const oy = originProvince.center.y;

  return provinces.filter((p) => {
    const dx = p.center.x - ox;
    const dy = p.center.y - oy;
    return dx * dx + dy * dy <= rSq;
  });
}

export function getNearestCells(cells, originCell, count) {
  if (!originCell || count <= 1) return originCell ? [originCell] : [];
  const ox = originCell.center.x;
  const oy = originCell.center.y;
  const scored = cells.map((c) => ({
    cell: c,
    dSq: (c.center.x - ox) ** 2 + (c.center.y - oy) ** 2,
  }));
  scored.sort((a, b) => a.dSq - b.dSq);
  return scored.slice(0, count).map((item) => item.cell);
}

export function getNationProvinces(provinces, owners, nationId) {
  if (!nationId) return [];
  return provinces.filter((p) => owners[p.id] === nationId);
}

export function computeProvincesBounds(provinces) {
  if (!provinces || provinces.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const p of provinces) {
    if (p.bbox.minX < minX) minX = p.bbox.minX;
    if (p.bbox.minY < minY) minY = p.bbox.minY;
    if (p.bbox.maxX > maxX) maxX = p.bbox.maxX;
    if (p.bbox.maxY > maxY) maxY = p.bbox.maxY;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

export function computeNationOuterEdges(provinces, owners, nationId) {
  const segments = [];
  if (!nationId) return segments;

  for (const p of provinces) {
    if (owners[p.id] !== nationId) continue;
    for (const edge of p.edges) {
      const neighborOwner = edge.neighborId ? owners[edge.neighborId] : null;
      if (neighborOwner !== nationId) segments.push(edge);
    }
  }
  return segments;
}

export function getEntityScale(zoom, minZoom, maxZoom) {
  const clamped = Math.max(minZoom, Math.min(maxZoom, zoom));
  return clamped / zoom;
}

function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return (px - x1) ** 2 + (py - y1) ** 2;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return (px - (x1 + t * dx)) ** 2 + (py - (y1 + t * dy)) ** 2;
}

export function getMetroTunnelMidpoint(tunnel, provinces) {
  const a = provinces.find((p) => p.id === tunnel.fromId);
  const b = provinces.find((p) => p.id === tunnel.toId);
  if (!a || !b) return null;
  return { x: (a.center.x + b.center.x) / 2, y: (a.center.y + b.center.y) / 2 };
}

export function findMetroTunnelAt(tunnels, provinces, wx, wy, maxDistWorld) {
  if (!tunnels || tunnels.length === 0) return null;
  const byId = new Map(provinces.map((p) => [p.id, p]));
  let best = null;
  let bestDistSq = maxDistWorld * maxDistWorld;

  for (let i = 0; i < tunnels.length; i += 1) {
    const t = tunnels[i];
    const a = byId.get(t.fromId);
    const b = byId.get(t.toId);
    if (!a || !b) continue;
    const dSq = pointToSegmentDistSq(wx, wy, a.center.x, a.center.y, b.center.x, b.center.y);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = t;
    }
  }
  return best;
}

export function getLegionWorldPos(legion, provinces, legionsInTurn, legionConfig, metroTunnels = null) {
  let basePos = null;
  const province = provinces.find((p) => p.id === legion.provinceId);
  if (province) {
    basePos = province.center;
  } else if (metroTunnels) {
    const tun = metroTunnels.find((t) => t.id === legion.provinceId);
    if (tun) basePos = getMetroTunnelMidpoint(tun, provinces);
  }
  if (!basePos) return { x: 0, y: 0 };

  const siblings = legionsInTurn.filter((l) => l.provinceId === legion.provinceId);
  const idx = siblings.findIndex((l) => l.id === legion.id);
  const count = siblings.length;
  if (count <= 1 || idx < 0) return { x: basePos.x, y: basePos.y };

  const offsetIndex = idx - (count - 1) / 2;
  return {
    x: basePos.x + offsetIndex * legionConfig.stackOffsetX,
    y: basePos.y + offsetIndex * legionConfig.stackOffsetY,
  };
}

export function findLegionAt(legions, provinces, wx, wy, zoom, legionConfig, metroTunnels = null) {
  const scale = getEntityScale(zoom, legionConfig.minScaleZoom, legionConfig.maxScaleZoom);
  const halfW = (legionConfig.badgeWidth * scale) / 2;
  const halfH = (legionConfig.badgeHeight * scale) / 2;

  for (let i = legions.length - 1; i >= 0; i -= 1) {
    const legion = legions[i];
    const pos = getLegionWorldPos(legion, provinces, legions, legionConfig, metroTunnels);
    if (
      wx >= pos.x - halfW &&
      wx <= pos.x + halfW &&
      wy >= pos.y - halfH &&
      wy <= pos.y + halfH
    ) {
      return legion;
    }
  }
  return null;
}

export function findCityAt(cities, wx, wy, zoom, cityConfig) {
  if (!cities || cities.length === 0) return null;
  const scale = getEntityScale(zoom, cityConfig.minScaleZoom, cityConfig.maxScaleZoom);
  const hitR = (cityConfig.radius + cityConfig.hitPadding) * scale;
  const hitRSq = hitR * hitR;

  for (let i = cities.length - 1; i >= 0; i -= 1) {
    const c = cities[i];
    const dx = wx - c.x;
    const dy = wy - c.y;
    if (dx * dx + dy * dy <= hitRSq) return c;
  }
  return null;
}

export function findMarkerAt(markers, wx, wy, zoom, markerConfig) {
  const scale = getEntityScale(zoom, markerConfig.minScaleZoom, markerConfig.maxScaleZoom);
  const hitR = (markerConfig.radius + markerConfig.hitPadding) * scale;
  const hitRSq = hitR * hitR;

  for (let i = markers.length - 1; i >= 0; i -= 1) {
    const m = markers[i];
    const dx = wx - m.x;
    const dy = wy - m.y;
    if (dx * dx + dy * dy <= hitRSq) return m;
  }
  return null;
}

export function findNearestLandEdge(provinces, wx, wy, maxDistWorld) {
  let best = null;
  let bestDistSq = maxDistWorld * maxDistWorld;

  for (let i = 0; i < provinces.length; i += 1) {
    const p = provinces[i];
    const b = p.bbox;
    if (
      b &&
      (wx < b.minX - maxDistWorld ||
        wx > b.maxX + maxDistWorld ||
        wy < b.minY - maxDistWorld ||
        wy > b.maxY + maxDistWorld)
    ) {
      continue;
    }
    for (let e = 0; e < p.edges.length; e += 1) {
      const edge = p.edges[e];
      const dSq = pointToSegmentDistSq(wx, wy, edge.x1, edge.y1, edge.x2, edge.y2);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = edge;
      }
    }
  }
  return best;
}
