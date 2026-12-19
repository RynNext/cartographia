/**
 * Построение сети гиперкоридоров на базе 2D-триангуляции Делоне (Bowyer-Watson):
 * 1) Минимальное остовное дерево гарантирует связность всей галактики и межкластерные мосты,
 *    обходя пустое галактическое ядро вместо его прорезания.
 * 2) Прореживание лишних рёбер формирует стратегические узкие проходы и тупики.
 */

function computeCircumcircle(a, b, c) {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-8) return null;

  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;

  const ux = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const uy = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  const dx = a.x - ux;
  const dy = a.y - uy;
  return { x: ux, y: uy, rSq: dx * dx + dy * dy };
}

function segmentToPointDist(ax, ay, bx, by, px, py) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq)) : 0;
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function delaunayEdges(points) {
  if (points.length < 2) return [];
  if (points.length === 2) {
    return [{ a: 0, b: 1, dist: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) }];
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const span = Math.max(maxX - minX, maxY - minY, 100) * 10;
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  const s0 = { index: -1, x: midX - span, y: midY - span };
  const s1 = { index: -2, x: midX, y: midY + span * 2 };
  const s2 = { index: -3, x: midX + span, y: midY - span };

  let triangles = [{ a: s0, b: s1, c: s2, cc: computeCircumcircle(s0, s1, s2) }];

  for (let i = 0; i < points.length; i += 1) {
    const pt = points[i];
    const bad = [];
    const good = [];

    for (let t = 0; t < triangles.length; t += 1) {
      const tri = triangles[t];
      if (!tri.cc) continue;
      const dx = pt.x - tri.cc.x;
      const dy = pt.y - tri.cc.y;
      if (dx * dx + dy * dy <= tri.cc.rSq + 1e-6) bad.push(tri);
      else good.push(tri);
    }

    const edgeCount = new Map();
    const edgeRef = new Map();
    const registerEdge = (u, v) => {
      const k = u.index < v.index ? `${u.index}|${v.index}` : `${v.index}|${u.index}`;
      edgeCount.set(k, (edgeCount.get(k) || 0) + 1);
      if (!edgeRef.has(k)) edgeRef.set(k, [u, v]);
    };

    for (let t = 0; t < bad.length; t += 1) {
      registerEdge(bad[t].a, bad[t].b);
      registerEdge(bad[t].b, bad[t].c);
      registerEdge(bad[t].c, bad[t].a);
    }

    triangles = good;
    for (const [k, count] of edgeCount.entries()) {
      if (count !== 1) continue;
      const [u, v] = edgeRef.get(k);
      const cc = computeCircumcircle(u, v, pt);
      if (cc) triangles.push({ a: u, b: v, c: pt, cc });
    }
  }

  const seen = new Set();
  const edges = [];
  const addEdge = (u, v) => {
    if (u.index < 0 || v.index < 0) return;
    const a = Math.min(u.index, v.index);
    const b = Math.max(u.index, v.index);
    const key = `${a}|${b}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ a, b, dist: Math.hypot(u.x - v.x, u.y - v.y) });
  };

  for (let t = 0; t < triangles.length; t += 1) {
    const tri = triangles[t];
    if (tri.a.index < 0 || tri.b.index < 0 || tri.c.index < 0) continue;
    addEdge(tri.a, tri.b);
    addEdge(tri.b, tri.c);
    addEdge(tri.c, tri.a);
  }
  return edges;
}

function createUnionFind(n) {
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return false;
    parent[ra] = rb;
    return true;
  };
  return { union };
}

export function buildHyperlanes(stars, params, rand, galaxyCore = null) {
  const { hyperlaneDensity = 0.42, maxJumpDistance = 210 } = params;
  const rawEdges = delaunayEdges(stars);

  // Помечаем рёбра, режущие пустое галактическое ядро, чтобы гиперсети огибали его по кругу
  const coreAvoidR = galaxyCore ? galaxyCore.radius * 0.74 : 0;
  const allEdges = rawEdges
    .map((e) => {
      const sa = stars[e.a];
      const sb = stars[e.b];
      const crossesCore =
        coreAvoidR > 0 && segmentToPointDist(sa.x, sa.y, sb.x, sb.y, galaxyCore.x, galaxyCore.y) < coreAvoidR;
      return { ...e, crossesCore, sortCost: e.dist + (crossesCore ? 12000 : 0) };
    })
    .sort((e1, e2) => e1.sortCost - e2.sortCost);

  const uf = createUnionFind(stars.length);
  const kept = [];
  const remaining = [];
  const degrees = new Int32Array(stars.length);

  for (let i = 0; i < allEdges.length; i += 1) {
    const e = allEdges[i];
    if (uf.union(e.a, e.b)) {
      kept.push({ ...e, isBridge: true });
      degrees[e.a] += 1;
      degrees[e.b] += 1;
    } else if (!e.crossesCore) {
      remaining.push(e);
    }
  }

  const maxDegree = hyperlaneDensity > 0.7 ? 5 : 4;
  for (let i = 0; i < remaining.length; i += 1) {
    const e = remaining[i];
    if (e.dist > maxJumpDistance) continue;
    if (degrees[e.a] >= maxDegree || degrees[e.b] >= maxDegree) continue;

    const distWeight = 1 - (e.dist / Math.max(1, maxJumpDistance)) * 0.55;
    const chance = Math.max(0.02, hyperlaneDensity * distWeight * 0.78);
    if (rand() < chance) {
      kept.push({ ...e, isBridge: false });
      degrees[e.a] += 1;
      degrees[e.b] += 1;
    }
  }

  const adjacency = Array.from({ length: stars.length }, () => []);
  const longBridgeSet = new Set();
  const hyperlanes = kept.map((e) => {
    const sa = stars[e.a];
    const sb = stars[e.b];
    const isLong = e.dist > maxJumpDistance * 0.92;
    adjacency[e.a].push({ index: e.b, dist: e.dist, isLong });
    adjacency[e.b].push({ index: e.a, dist: e.dist, isLong });
    if (isLong) {
      longBridgeSet.add(e.a);
      longBridgeSet.add(e.b);
    }
    return {
      fromId: `sys_${e.a}`,
      toId: `sys_${e.b}`,
      x1: sa.x,
      y1: sa.y,
      x2: sb.x,
      y2: sb.y,
      dist: Math.round(e.dist),
      isLong,
    };
  });

  const starLogistics = stars.map((s) => {
    const deg = degrees[s.index];
    let role = 'standard';
    if (deg <= 1) role = 'dead_end';
    else if (deg >= 4) role = 'hub';
    else if (longBridgeSet.has(s.index) || deg === 2) role = 'chokepoint';
    return {
      degree: deg,
      role,
      neighbors: adjacency[s.index].map((n) => n.index),
      links: adjacency[s.index],
    };
  });

  return { hyperlanes, starLogistics };
}
