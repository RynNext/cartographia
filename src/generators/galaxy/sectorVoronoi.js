/**
 * Ограниченная диаграмма Вороного вокруг звёздных систем:
 * каждый сектор обрезается по максимальному радиусу влияния, оставляя открытый космос
 * между спиральными рукавами, а соседние сектора одной державы делят точные общие рёбра.
 */

function createCirclePolygon(cx, cy, radius, sides = 16) {
  const verts = [];
  for (let i = 0; i < sides; i += 1) {
    const angle = (i / sides) * Math.PI * 2;
    verts.push({
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      edgeOwner: null,
    });
  }
  return verts;
}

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

function cleanVerts(verts) {
  if (verts.length < 3) return [];
  const cleaned = [];
  for (let i = 0; i < verts.length; i += 1) {
    const curr = verts[i];
    const next = verts[(i + 1) % verts.length];
    if (Math.hypot(next.x - curr.x, next.y - curr.y) > 0.6) {
      cleaned.push(curr);
    }
  }
  return cleaned;
}

function computeBbox(polygon) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < polygon.length; i += 1) {
    const p = polygon[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

export function buildBoundedSectors(stars, minSpacing) {
  const sectorRadius = Math.max(46, Math.min(92, minSpacing * 1.18));
  const clipDistSq = Math.pow(sectorRadius * 2.05, 2);
  const sectors = [];

  for (let i = 0; i < stars.length; i += 1) {
    const s = stars[i];
    let poly = createCirclePolygon(s.x, s.y, sectorRadius, 16);

    for (let j = 0; j < stars.length; j += 1) {
      if (i === j) continue;
      const other = stars[j];
      const dx = other.x - s.x;
      const dy = other.y - s.y;
      if (dx * dx + dy * dy > clipDistSq) continue;

      const mx = (s.x + other.x) * 0.5;
      const my = (s.y + other.y) * 0.5;
      poly = clipPolygonByHalfPlane(poly, mx, my, dx, dy, other.index);
      if (poly.length < 3) break;
    }

    poly = cleanVerts(poly);
    if (poly.length < 3) {
      poly = createCirclePolygon(s.x, s.y, sectorRadius * 0.45, 10);
    }

    const polygon = poly.map((v) => ({
      x: Math.round(v.x * 10) / 10,
      y: Math.round(v.y * 10) / 10,
    }));

    const neighborSet = new Set();
    const edges = [];
    for (let k = 0; k < poly.length; k += 1) {
      const a = polygon[k];
      const b = polygon[(k + 1) % polygon.length];
      const ownerIdx = poly[k].edgeOwner;
      const neighborId = ownerIdx !== null ? `sys_${ownerIdx}` : null;
      if (neighborId) neighborSet.add(neighborId);
      edges.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, neighborId });
    }

    sectors.push({
      index: s.index,
      polygon,
      bbox: computeBbox(polygon),
      neighbors: Array.from(neighborSet),
      edges,
    });
  }

  return sectors;
}
