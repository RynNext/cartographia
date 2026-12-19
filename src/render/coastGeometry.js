/**
 * Математика органических берегов и рельефа фэнтези-атласа:
 * 1) Сборка замкнутых береговых и государственных контуров из рёбер Вороного
 * 2) Сглаживание Чайкина (Chaikin Corner-Cutting) — полностью растворяет углы 120° шестиугольников
 * 3) Детерминированное многооктавное возмущение бухт/мысов по нормали
 * 4) Северо-западный Hillshading с падающей тенью от горных хребтов.
 */

function edgeHash(ax, ay, bx, by, depth) {
  let h = 2166136261 >>> 0;
  const mix = (v) => {
    h ^= Math.round(v * 10) & 0xffff;
    h = Math.imul(h, 16777619);
  };
  mix(ax);
  mix(ay);
  mix(bx);
  mix(by);
  mix(depth * 97);
  return ((h >>> 0) / 4294967296) * 2 - 1;
}

function ptKey(x, y) {
  return `${Math.round(x * 2)},${Math.round(y * 2)}`;
}

export function extractEdgeLoops(rawEdges) {
  if (!rawEdges || rawEdges.length === 0) return [];
  const adj = new Map();
  for (let i = 0; i < rawEdges.length; i += 1) {
    const e = rawEdges[i];
    const k1 = ptKey(e.x1, e.y1);
    if (!adj.has(k1)) adj.set(k1, []);
    adj.get(k1).push(i);
  }

  const used = new Uint8Array(rawEdges.length);
  const loops = [];

  for (let i = 0; i < rawEdges.length; i += 1) {
    if (used[i]) continue;
    used[i] = 1;
    const first = rawEdges[i];
    const startKey = ptKey(first.x1, first.y1);
    const pts = [{ x: first.x1, y: first.y1 }, { x: first.x2, y: first.y2 }];
    let currKey = ptKey(first.x2, first.y2);
    let closed = currKey === startKey;

    let guard = 0;
    while (!closed && guard < rawEdges.length + 2) {
      guard += 1;
      const list = adj.get(currKey);
      if (!list) break;
      let nextIdx = -1;
      for (let k = 0; k < list.length; k += 1) {
        if (!used[list[k]]) {
          nextIdx = list[k];
          break;
        }
      }
      if (nextIdx < 0) break;
      used[nextIdx] = 1;
      const ne = rawEdges[nextIdx];
      currKey = ptKey(ne.x2, ne.y2);
      if (currKey === startKey) {
        closed = true;
      } else {
        pts.push({ x: ne.x2, y: ne.y2 });
      }
    }

    if (pts.length >= 2) loops.push({ points: pts, closed });
  }
  return loops;
}

function chaikinSmooth(points, closed, iterations) {
  let pts = points;
  for (let iter = 0; iter < iterations; iter += 1) {
    const n = pts.length;
    if (n < 3) break;
    const next = [];
    if (closed) {
      for (let i = 0; i < n; i += 1) {
        const a = pts[i];
        const b = pts[(i + 1) % n];
        next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
        next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
      }
    } else {
      next.push(pts[0]);
      for (let i = 0; i < n - 1; i += 1) {
        const a = pts[i];
        const b = pts[i + 1];
        next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
        next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
      }
      next.push(pts[n - 1]);
    }
    pts = next;
  }
  return pts;
}

function displaceContour(points, closed, fractalIter, ampFactor) {
  if (fractalIter <= 0 || points.length < 2) return points;
  let pts = points;
  let amp = ampFactor;

  for (let iter = 1; iter <= fractalIter; iter += 1) {
    const n = pts.length;
    const segCount = closed ? n : n - 1;
    const next = [];
    for (let i = 0; i < segCount; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      next.push(a);

      const forward = a.x < b.x || (a.x === b.x && a.y <= b.y);
      const p0 = forward ? a : b;
      const p1 = forward ? b : a;
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy);
      if (len < 4.5) continue;

      const nx = -dy / len;
      const ny = dx / len;
      const rnd = edgeHash(p0.x, p0.y, p1.x, p1.y, iter);
      const offset = rnd * len * amp;
      next.push({
        x: (a.x + b.x) * 0.5 + nx * offset,
        y: (a.y + b.y) * 0.5 + ny * offset,
      });
    }
    if (!closed) next.push(pts[n - 1]);
    pts = next;
    amp *= 0.52;
  }
  return pts;
}

export function buildSmoothBoundaryLoops(rawEdges, smoothIters = 2, fractalIter = 1, ampFactor = 0.2) {
  const rawLoops = extractEdgeLoops(rawEdges);
  const result = [];
  for (let i = 0; i < rawLoops.length; i += 1) {
    const loop = rawLoops[i];
    let pts = loop.points;
    if (smoothIters > 0) pts = chaikinSmooth(pts, loop.closed, smoothIters);
    if (fractalIter > 0) pts = displaceContour(pts, loop.closed, fractalIter, ampFactor);
    if (smoothIters > 0 && fractalIter > 0) pts = chaikinSmooth(pts, loop.closed, 1);
    result.push({ points: pts, closed: loop.closed });
  }
  return result;
}

export function buildLandCoastLoops(provinces, fractalIter, ampFactor) {
  const coastEdges = [];
  for (let i = 0; i < provinces.length; i += 1) {
    const edges = provinces[i].edges;
    if (!edges) continue;
    for (let e = 0; e < edges.length; e += 1) {
      if (!edges[e].neighborId) coastEdges.push(edges[e]);
    }
  }
  const smoothIters = fractalIter > 0 ? 2 : 0;
  const fIter = fractalIter >= 3 ? 2 : fractalIter >= 1 ? 1 : 0;
  return buildSmoothBoundaryLoops(coastEdges, smoothIters, fIter, ampFactor);
}

export function traceLoopsPath(ctx, loops) {
  ctx.beginPath();
  for (let i = 0; i < loops.length; i += 1) {
    const { points, closed } = loops[i];
    if (!points || points.length < 2) continue;
    ctx.moveTo(points[0].x, points[0].y);
    for (let k = 1; k < points.length; k += 1) {
      ctx.lineTo(points[k].x, points[k].y);
    }
    if (closed) ctx.closePath();
  }
}

export function traceFlatProvincePath(ctx, province) {
  const poly = province.polygon;
  if (!poly || poly.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i += 1) ctx.lineTo(poly[i].x, poly[i].y);
  ctx.closePath();
}

export function traceOrganicProvincePath(ctx, province, fractalIter = 0, ampFactor = 0.2) {
  const poly = province.polygon;
  if (!poly || poly.length < 3) return;
  if (fractalIter <= 0) {
    traceFlatProvincePath(ctx, province);
    return;
  }
  const pts = chaikinSmooth(poly, true, 1);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

export function computeProvinceHillshade(prov, byId, lightX, lightY, strength, castShadowAlpha = 0.16) {
  const h0 = prov.heightAboveSea ?? prov.elevation ?? 0.2;
  if (!prov.neighbors || prov.neighbors.length === 0) return 0;

  let gx = 0;
  let gy = 0;
  let count = 0;
  let upwindShadow = 0;

  for (let i = 0; i < prov.neighbors.length; i += 1) {
    const nb = byId.get(prov.neighbors[i]);
    if (!nb) continue;
    const dx = nb.center.x - prov.center.x;
    const dy = nb.center.y - prov.center.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const hNb = nb.heightAboveSea ?? nb.elevation ?? 0.2;
    const dh = hNb - h0;

    gx += (dh / dist) * ux;
    gy += (dh / dist) * uy;
    count += 1;

    const align = ux * lightX + uy * lightY;
    if (align > 0.35 && dh > 0.10) {
      upwindShadow = Math.max(upwindShadow, Math.min(1, dh * 2.2) * align);
    }
  }
  if (count === 0) return 0;

  const reliefGain = 92 * (0.5 + h0 * 1.25);
  const slopeDot = -((gx / count) * lightX + (gy / count) * lightY) * reliefGain;
  const raw = slopeDot * strength - upwindShadow * castShadowAlpha;
  return Math.max(-strength * 1.15, Math.min(strength, raw));
}

export function parseColorToRgb(color) {
  if (!color || typeof color !== 'string') return [120, 120, 120];
  if (color.startsWith('#')) {
    const hex = color.length === 4
      ? `${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`
      : color.slice(1);
    const num = parseInt(hex, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }
  const match = color.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (match) return [Number(match[1]), Number(match[2]), Number(match[3])];
  return [120, 120, 120];
}

export function applyHillshadeToColor(color, delta) {
  if (Math.abs(delta) < 0.004) return color;
  const [r, g, b] = parseColorToRgb(color);
  const mul = 1 + delta;
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r * mul)}, ${clamp(g * mul)}, ${clamp(b * mul)})`;
}

export function lightenColor(color, factor = 0.30) {
  const [r, g, b] = parseColorToRgb(color);
  const mix = (c) => Math.min(255, Math.round(c + (255 - c) * factor));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}
