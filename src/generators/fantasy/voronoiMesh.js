/**
 * Генерация сетки Вороного с 1–2 итерациями релаксации Ллойда
 * и пространственным индексированием (оптимизировано для 200–3000 полигонов).
 */

function clipPolygonByHalfPlane(verts, px, py, nx, ny, cutOwner) {
  if (verts.length < 3) return [];
  const out = [];
  const eps = 1e-6;

  for (let i = 0; i < verts.length; i += 1) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    const dA = (a.x - px) * nx + (a.y - py) * ny;
    const dB = (b.x - px) * nx + (b.y - py) * ny;
    const aIn = dA <= eps;
    const bIn = dB <= eps;

    if (aIn && bIn) {
      out.push({ x: a.x, y: a.y, edgeOwner: a.edgeOwner });
    } else if (aIn && !bIn) {
      const t = dA / (dA - dB);
      out.push({ x: a.x, y: a.y, edgeOwner: a.edgeOwner });
      out.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        edgeOwner: cutOwner,
      });
    } else if (!aIn && bIn) {
      const t = dA / (dA - dB);
      out.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        edgeOwner: a.edgeOwner,
      });
    }
  }
  return out;
}

function cleanDegenerateVerts(verts) {
  if (verts.length < 3) return [];
  const cleaned = [];
  for (let i = 0; i < verts.length; i += 1) {
    const curr = verts[i];
    const next = verts[(i + 1) % verts.length];
    if (Math.hypot(next.x - curr.x, next.y - curr.y) > 0.5) {
      cleaned.push(curr);
    }
  }
  return cleaned;
}

function computePolygonMetrics(polygon) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let area2 = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    if (a.x < minX) minX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.x > maxX) maxX = a.x;
    if (a.y > maxY) maxY = a.y;
    const cross = a.x * b.y - b.x * a.y;
    area2 += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }

  const center =
    Math.abs(area2) > 1e-3
      ? { x: cx / (3 * area2), y: cy / (3 * area2) }
      : { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };

  return {
    center,
    bbox: { minX, minY, maxX, maxY },
  };
}

function buildSpatialGrid(sites, width, height, cols, rows) {
  const buckets = Array.from({ length: cols * rows }, () => []);
  const invW = cols / width;
  const invH = rows / height;

  for (let i = 0; i < sites.length; i += 1) {
    const s = sites[i];
    const gx = Math.max(0, Math.min(cols - 1, Math.floor(s.x * invW)));
    const gy = Math.max(0, Math.min(rows - 1, Math.floor(s.y * invH)));
    s.gx = gx;
    s.gy = gy;
    buckets[gy * cols + gx].push(s);
  }
  return buckets;
}

function computeVoronoiCells(sites, width, height, cols, rows, searchRing, captureFullGeometry) {
  const buckets = buildSpatialGrid(sites, width, height, cols, rows);
  const cells = [];

  for (let idx = 0; idx < sites.length; idx += 1) {
    const s = sites[idx];
    let poly = [
      { x: 0, y: 0, edgeOwner: null },
      { x: width, y: 0, edgeOwner: null },
      { x: width, y: height, edgeOwner: null },
      { x: 0, y: height, edgeOwner: null },
    ];

    const gxMin = Math.max(0, s.gx - searchRing);
    const gxMax = Math.min(cols - 1, s.gx + searchRing);
    const gyMin = Math.max(0, s.gy - searchRing);
    const gyMax = Math.min(rows - 1, s.gy + searchRing);

    for (let gy = gyMin; gy <= gyMax; gy += 1) {
      for (let gx = gxMin; gx <= gxMax; gx += 1) {
        const list = buckets[gy * cols + gx];
        for (let k = 0; k < list.length; k += 1) {
          const other = list[k];
          if (other.index === s.index) continue;
          const dx = other.x - s.x;
          const dy = other.y - s.y;
          const mx = (s.x + other.x) * 0.5;
          const my = (s.y + other.y) * 0.5;
          poly = clipPolygonByHalfPlane(poly, mx, my, dx, dy, other.index);
          if (poly.length < 3) break;
        }
        if (poly.length < 3) break;
      }
      if (poly.length < 3) break;
    }

    poly = cleanDegenerateVerts(poly);
    if (poly.length < 3) {
      cells.push({ index: s.index, center: { x: s.x, y: s.y }, valid: false });
      continue;
    }

    const polygon = poly.map((v) => ({
      x: Math.round(v.x * 10) / 10,
      y: Math.round(v.y * 10) / 10,
    }));
    const metrics = computePolygonMetrics(polygon);

    if (!captureFullGeometry) {
      cells.push({ index: s.index, center: metrics.center, valid: true });
      continue;
    }

    const neighborSet = new Set();
    const edges = [];
    for (let i = 0; i < poly.length; i += 1) {
      const a = polygon[i];
      const b = polygon[(i + 1) % polygon.length];
      const neighborIndex = poly[i].edgeOwner;
      if (neighborIndex !== null) neighborSet.add(neighborIndex);
      edges.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, neighborIndex });
    }

    cells.push({
      index: s.index,
      valid: true,
      polygon,
      center: metrics.center,
      bbox: metrics.bbox,
      neighborIndices: Array.from(neighborSet),
      edges,
    });
  }

  return cells;
}

export function generateVoronoiMesh({ width, height, targetCount, lloydIterations = 2, rand }) {
  const aspect = width / height;
  const rows = Math.max(8, Math.round(Math.sqrt(targetCount / aspect)));
  const cols = Math.max(10, Math.round(rows * aspect));
  const stepX = width / cols;
  const stepY = height / rows;

  const sites = [];
  let index = 0;
  for (let gy = 0; gy < rows; gy += 1) {
    for (let gx = 0; gx < cols; gx += 1) {
      sites.push({
        index,
        x: (gx + 0.16 + rand() * 0.68) * stepX,
        y: (gy + 0.16 + rand() * 0.68) * stepY,
        gx,
        gy,
      });
      index += 1;
    }
  }

  const effectiveIters = targetCount > 1500 ? 1 : Math.max(1, Math.min(2, Math.round(lloydIterations)));
  const searchRing = targetCount > 1400 ? 2 : 3;

  for (let iter = 0; iter < effectiveIters; iter += 1) {
    const relaxed = computeVoronoiCells(sites, width, height, cols, rows, searchRing, false);
    for (let i = 0; i < sites.length; i += 1) {
      if (relaxed[i]?.valid) {
        sites[i].x = Math.max(2, Math.min(width - 2, relaxed[i].center.x));
        sites[i].y = Math.max(2, Math.min(height - 2, relaxed[i].center.y));
      }
    }
  }

  return computeVoronoiCells(sites, width, height, cols, rows, searchRing, true).filter((c) => c.valid);
}
