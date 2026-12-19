import { fbm2D } from './noise.js';

/**
 * 4-этапный тектонический генератор «Пангея»:
 * 1) Композитный скелет из 5–7 перекрывающихся эллипсов-субплит (метасфер) + отрицательные вырезатели воды
 *    для 3 подтипов: Серповидная (Тетис), Кольцевая (Внутреннее море), Диагональная (S-образная)
 * 2) Двухслойный Domain Warping (среднечастотный + высокочастотный fBm) + безопасные 8–10% океана по краям
 * 3) Тектонические линии столкновения субплит для наложения Ridged Multifractal горных хребтов
 * 4) Постобработка связности островов (BFS): прибрежные осколки 1–4 полигонов сохраняются, далёкие тонут.
 */

const SUBTYPES = ['crescent', 'ring', 'diagonal'];

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0, edge1, x) {
  const d = edge1 - edge0;
  if (Math.abs(d) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / d);
  return t * t * (3 - 2 * t);
}

function smoothMax(a, b, k = 0.22) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

function makeEllipse(x, y, rx, ry, angle, weight = 1.0, sharpness = 1.0) {
  return { x, y, rx, ry, cos: Math.cos(angle), sin: Math.sin(angle), weight, sharpness };
}

function evalEllipse(x, y, el) {
  const dx = x - el.x;
  const dy = y - el.y;
  const rx = dx * el.cos + dy * el.sin;
  const ry = -dx * el.sin + dy * el.cos;
  const d = Math.hypot(rx / el.rx, ry / el.ry);
  if (d >= 1.15) return 0;
  return Math.pow(smoothstep(1.15, 0.0, d), el.sharpness) * el.weight;
}

function distToSegment(px, py, seg) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 1e-6 ? clamp01(((px - seg.x1) * dx + (py - seg.y1) * dy) / lenSq) : 0;
  return Math.hypot(px - (seg.x1 + dx * t), py - (seg.y1 + dy * t));
}

function buildCrescentSkeleton(rand) {
  const flip = rand() > 0.5 ? 1 : -1;
  const fx = (x) => (flip === 1 ? x : 1 - x);
  const plates = [
    makeEllipse(fx(0.28 + (rand() - 0.5) * 0.03), 0.34 + (rand() - 0.5) * 0.03, 0.20, 0.18, flip * 0.35, 1.02, 0.95),
    makeEllipse(fx(0.27 + (rand() - 0.5) * 0.03), 0.54 + (rand() - 0.5) * 0.03, 0.22, 0.20, flip * -0.15, 1.06, 0.95),
    makeEllipse(fx(0.33 + (rand() - 0.5) * 0.03), 0.74 + (rand() - 0.5) * 0.03, 0.21, 0.15, flip * -0.42, 1.00, 0.95),
    makeEllipse(fx(0.47 + (rand() - 0.5) * 0.03), 0.23 + (rand() - 0.5) * 0.025, 0.19, 0.115, flip * 0.12, 0.96, 1.0),
    makeEllipse(fx(0.68 + (rand() - 0.5) * 0.03), 0.29 + (rand() - 0.5) * 0.03, 0.16, 0.095, flip * 0.38, 0.91, 1.04),
    makeEllipse(fx(0.55 + (rand() - 0.5) * 0.03), 0.79 + (rand() - 0.5) * 0.025, 0.19, 0.105, flip * -0.12, 0.95, 1.0),
    makeEllipse(fx(0.74 + (rand() - 0.5) * 0.03), 0.74 + (rand() - 0.5) * 0.03, 0.145, 0.085, flip * -0.45, 0.88, 1.06),
  ];

  const carvers = [
    makeEllipse(fx(0.64 + (rand() - 0.5) * 0.03), 0.51 + (rand() - 0.5) * 0.04, 0.24, 0.21, flip * -0.18, 1.18, 0.92),
    makeEllipse(fx(0.84), 0.52 + (rand() - 0.5) * 0.05, 0.18, 0.165, 0, 1.05, 0.95),
  ];

  // Чёткий узкий тектонический хребет-водораздел вдоль внешней дуги спины материка
  const ridgeSegments = [
    { x1: fx(0.45), y1: 0.22, x2: fx(0.28), y2: 0.35, width: 0.062 },
    { x1: fx(0.28), y1: 0.35, x2: fx(0.24), y2: 0.55, width: 0.068 },
    { x1: fx(0.24), y1: 0.55, x2: fx(0.32), y2: 0.74, width: 0.065 },
    { x1: fx(0.32), y1: 0.74, x2: fx(0.51), y2: 0.80, width: 0.056 },
  ];

  return { subtype: 'crescent', plates, carvers, ridgeSegments };
}

function buildRingSkeleton(rand) {
  const plates = [];
  const count = 6;
  const basePhase = rand() * Math.PI * 0.5;
  for (let i = 0; i < count; i += 1) {
    const a = basePhase + (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.20;
    const radX = 0.265 + (rand() - 0.5) * 0.04;
    const radY = 0.235 + (rand() - 0.5) * 0.035;
    const px = 0.5 + Math.cos(a) * radX;
    const py = 0.5 + Math.sin(a) * radY;
    plates.push(
      makeEllipse(px, py, 0.215 + rand() * 0.045, 0.15 + rand() * 0.035, a + Math.PI * 0.5 + (rand() - 0.5) * 0.3, 1.0, 0.94)
    );
  }

  const carvers = [
    makeEllipse(0.50 + (rand() - 0.5) * 0.04, 0.50 + (rand() - 0.5) * 0.04, 0.21, 0.17, (rand() - 0.5) * 0.6, 1.18, 0.90),
  ];
  const straitCount = rand() > 0.35 ? 2 : 1;
  const straitAngle0 = (rand() > 0.5 ? 0 : Math.PI) + (rand() - 0.5) * 0.60;
  for (let s = 0; s < straitCount; s += 1) {
    const a = straitAngle0 + s * (Math.PI * (0.80 + rand() * 0.38));
    carvers.push(
      makeEllipse(0.5 + Math.cos(a) * 0.30, 0.5 + Math.sin(a) * 0.27, 0.18, 0.050, a, 0.96, 0.95)
    );
  }

  const ridgeSegments = [
    { x1: 0.23, y1: 0.27, x2: 0.50, y2: 0.23, width: 0.058 },
    { x1: 0.50, y1: 0.23, x2: 0.77, y2: 0.29, width: 0.058 },
    { x1: 0.25, y1: 0.73, x2: 0.52, y2: 0.78, width: 0.060 },
    { x1: 0.74, y1: 0.57, x2: 0.63, y2: 0.76, width: 0.056 },
  ];

  return { subtype: 'ring', plates, carvers, ridgeSegments };
}

function buildDiagonalSkeleton(rand) {
  const flip = rand() > 0.5 ? 1 : -1;
  const fx = (x) => (flip === 1 ? x : 1 - x);

  const plates = [
    makeEllipse(fx(0.22 + (rand() - 0.5) * 0.03), 0.73 + (rand() - 0.5) * 0.03, 0.19, 0.16, flip * -0.42, 1.00, 0.95),
    makeEllipse(fx(0.41 + (rand() - 0.5) * 0.03), 0.65 + (rand() - 0.5) * 0.03, 0.22, 0.18, flip * -0.22, 1.05, 0.94),
    makeEllipse(fx(0.54 + (rand() - 0.5) * 0.03), 0.49 + (rand() - 0.5) * 0.03, 0.22, 0.19, flip * -0.52, 1.06, 0.94),
    makeEllipse(fx(0.65 + (rand() - 0.5) * 0.03), 0.30 + (rand() - 0.5) * 0.03, 0.22, 0.16, flip * -0.15, 1.02, 0.95),
    makeEllipse(fx(0.80 + (rand() - 0.5) * 0.025), 0.35 + (rand() - 0.5) * 0.03, 0.16, 0.145, flip * 0.32, 0.94, 0.97),
    makeEllipse(fx(0.43 + (rand() - 0.5) * 0.03), 0.27 + (rand() - 0.5) * 0.025, 0.16, 0.11, flip * 0.15, 0.90, 1.02),
  ];

  const carvers = [
    makeEllipse(fx(0.23), 0.34 + (rand() - 0.5) * 0.04, 0.21, 0.175, flip * -0.25, 1.08, 0.92),
    makeEllipse(fx(0.77), 0.71 + (rand() - 0.5) * 0.04, 0.22, 0.185, flip * -0.30, 1.12, 0.92),
    makeEllipse(fx(0.56), 0.80 + (rand() - 0.5) * 0.03, 0.12, 0.10, flip * 0.2, 0.74, 1.0),
  ];

  const ridgeSegments = [
    { x1: fx(0.36), y1: 0.74, x2: fx(0.50), y2: 0.54, width: 0.064 },
    { x1: fx(0.50), y1: 0.54, x2: fx(0.60), y2: 0.34, width: 0.068 },
    { x1: fx(0.60), y1: 0.34, x2: fx(0.76), y2: 0.26, width: 0.058 },
    { x1: fx(0.55), y1: 0.38, x2: fx(0.42), y2: 0.27, width: 0.054 },
  ];

  return { subtype: 'diagonal', plates, carvers, ridgeSegments };
}

export function createPangaeaLayout(subtypeParam, rand) {
  const chosen =
    subtypeParam && SUBTYPES.includes(subtypeParam)
      ? subtypeParam
      : SUBTYPES[Math.floor(rand() * SUBTYPES.length)];

  if (chosen === 'crescent') return buildCrescentSkeleton(rand);
  if (chosen === 'ring') return buildRingSkeleton(rand);
  return buildDiagonalSkeleton(rand);
}

export function samplePangaeaField(nx, ny, noiseA, noiseB, layout) {
  // Этап 2: Двухслойный Domain Warping (среднечастотный крупный изгиб + высокочастотные фьорды/бухты)
  const q1x = nx + fbm2D(noiseA, nx * 2.35 + 1.4, ny * 2.15 - 0.9, 3) * 0.084;
  const q1y = ny + fbm2D(noiseB, nx * 2.25 - 2.2, ny * 2.35 + 1.6, 3) * 0.084;
  const wx = q1x + fbm2D(noiseA, q1x * 6.1 + 4.8, q1y * 5.7 - 3.5, 3) * 0.030;
  const wy = q1y + fbm2D(noiseB, q1x * 5.8 - 4.1, q1y * 6.2 + 2.7, 3) * 0.030;

  let plateMask = 0;
  let max1 = 0;
  let max2 = 0;
  for (let i = 0; i < layout.plates.length; i += 1) {
    const v = evalEllipse(wx, wy, layout.plates[i]);
    plateMask = i === 0 ? v : smoothMax(plateMask, v, 0.20);
    if (v > max1) {
      max2 = max1;
      max1 = v;
    } else if (v > max2) {
      max2 = v;
    }
  }

  let carve = 0;
  for (let i = 0; i < layout.carvers.length; i += 1) {
    carve = Math.max(carve, evalEllipse(wx, wy, layout.carvers[i]));
  }
  let landMask = clamp01(plateMask - carve * 0.88);

  // Безопасная зона глубокого океана по периметру (8–10% от краёв холста без обрезания суши)
  const borderJitter = fbm2D(noiseB, nx * 4.5, ny * 4.5, 2) * 0.014;
  const minEdgeX = Math.min(nx, 1 - nx) + borderJitter;
  const minEdgeY = Math.min(ny, 1 - ny) - borderJitter;
  const safeBorder = smoothstep(0.052, 0.122, minEdgeX) * smoothstep(0.052, 0.122, minEdgeY);
  landMask *= safeBorder;

  // Этап 3: Узкие тектонические горные хребты (осевые сегменты + чёткая линия шва столкновения субплит)
  let ridgeMask = 0;
  for (let i = 0; i < layout.ridgeSegments.length; i += 1) {
    const seg = layout.ridgeSegments[i];
    const band = smoothstep(seg.width, 0.0, distToSegment(q1x, q1y, seg));
    if (band > ridgeMask) ridgeMask = band;
  }
  const sutureLine = smoothstep(0.20, 0.0, max1 - max2) * smoothstep(0.35, 0.65, max2) * 0.62;
  const tectonicRidge = clamp01(Math.max(ridgeMask, sutureLine)) * smoothstep(0.22, 0.56, landMask);

  return { landMask, tectonicRidge };
}

export function filterPangaeaIslandsBFS(cells, byIndex, seaLevel) {
  const visited = new Set();
  const components = [];

  for (let i = 0; i < cells.length; i += 1) {
    const start = cells[i];
    if (!start.isLand || visited.has(start.index)) continue;
    const comp = [];
    const queue = [start];
    visited.add(start.index);
    for (let q = 0; q < queue.length; q += 1) {
      const curr = queue[q];
      comp.push(curr);
      for (let k = 0; k < curr.neighborIndices.length; k += 1) {
        const nb = byIndex.get(curr.neighborIndices[k]);
        if (nb && nb.isLand && !visited.has(nb.index)) {
          visited.add(nb.index);
          queue.push(nb);
        }
      }
    }
    components.push(comp);
  }

  if (components.length <= 1) return;
  components.sort((a, b) => b.length - a.length);

  // Многоисточниковый BFS от основного суперконтинента (1–4 полигона воды = hops <= 5)
  const hopsFromMain = new Map();
  const bfsQueue = [];
  for (let i = 0; i < components[0].length; i += 1) {
    const c = components[0][i];
    hopsFromMain.set(c.index, 0);
    bfsQueue.push(c);
  }

  for (let q = 0; q < bfsQueue.length; q += 1) {
    const curr = bfsQueue[q];
    const nextDist = hopsFromMain.get(curr.index) + 1;
    if (nextDist > 6) continue;
    for (let k = 0; k < curr.neighborIndices.length; k += 1) {
      const nIdx = curr.neighborIndices[k];
      if (hopsFromMain.has(nIdx)) continue;
      const nb = byIndex.get(nIdx);
      if (nb) {
        hopsFromMain.set(nIdx, nextDist);
        bfsQueue.push(nb);
      }
    }
  }

  for (let cIdx = 1; cIdx < components.length; cIdx += 1) {
    const comp = components[cIdx];
    let minHops = Infinity;
    for (let i = 0; i < comp.length; i += 1) {
      const h = hopsFromMain.get(comp[i].index);
      if (h !== undefined && h < minHops) minHops = h;
    }
    if (minHops > 5) {
      for (let i = 0; i < comp.length; i += 1) {
        const cell = comp[i];
        cell.elevation = Math.max(0.04, seaLevel - 0.06);
        cell.isLand = false;
        cell.heightAboveSea = 0;
        cell.elevationMeters = Math.round((cell.elevation - seaLevel) * 2600);
      }
    }
  }
}
