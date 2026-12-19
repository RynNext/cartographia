import { createSimplex2D, fbm2D, ridged2D } from './noise.js';
import { createLandformLayout, sampleLandformField } from './landforms.js';
import { filterPangaeaIslandsBFS } from './pangaeaTectonics.js';

/**
 * Расчёт высот (на базе органических масок и тектонических Ridged Multifractal хребтов)
 * и гидрология: трассировка рек строго вниз по рёбрам полигонов от горных истоков до океана.
 */
function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothMaskGain(m) {
  const t = clamp01((m - 0.10) / 0.45);
  return t * t * (3 - 2 * t);
}

function ridgedMultifractal2D(noiseFn, x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let weight = 1;
  let norm = 0;

  for (let i = 0; i < octaves; i += 1) {
    let signal = 1 - Math.abs(noiseFn(x * freq, y * freq));
    signal = signal * signal * weight;
    weight = clamp01(signal * 1.9);
    sum += signal * amp;
    norm += amp;
    freq *= 2.08;
    amp *= 0.5;
  }
  return clamp01(sum / Math.max(1e-5, norm));
}

function cornerKey(x, y) {
  return `${Math.round(x * 0.5) * 2},${Math.round(y * 0.5) * 2}`;
}

function buildHydrologyGraph(cells, width, height) {
  const corners = new Map();
  const edgeMap = new Map();

  function getOrAddCorner(x, y, cell) {
    const key = cornerKey(x, y);
    let node = corners.get(key);
    if (!node) {
      node = { key, x, y, cells: [], neighbors: new Set(), elevation: 0, isOcean: false, oceanDist: Infinity };
      corners.set(key, node);
    }
    if (!node.cells.includes(cell)) node.cells.push(cell);
    return node;
  }

  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i];
    for (let e = 0; e < cell.edges.length; e += 1) {
      const edge = cell.edges[e];
      const a = getOrAddCorner(edge.x1, edge.y1, cell);
      const b = getOrAddCorner(edge.x2, edge.y2, cell);
      if (a.key === b.key) continue;
      a.neighbors.add(b.key);
      b.neighbors.add(a.key);
      const eKey = a.key < b.key ? `${a.key}|${b.key}` : `${b.key}|${a.key}`;
      if (!edgeMap.has(eKey)) {
        edgeMap.set(eKey, { key: eKey, a, b, cells: [cell], flow: 0 });
      } else {
        const rec = edgeMap.get(eKey);
        if (!rec.cells.includes(cell)) rec.cells.push(cell);
      }
    }
  }

  const queue = [];
  for (const node of corners.values()) {
    let sumElev = 0;
    let touchesWater = node.x <= 2 || node.y <= 2 || node.x >= width - 2 || node.y >= height - 2;
    for (let i = 0; i < node.cells.length; i += 1) {
      const c = node.cells[i];
      sumElev += c.elevation;
      if (!c.isLand) touchesWater = true;
    }
    node.elevation = sumElev / Math.max(1, node.cells.length);
    node.isOcean = touchesWater;
    if (touchesWater) {
      node.oceanDist = 0;
      queue.push(node);
    }
  }

  for (let q = 0; q < queue.length; q += 1) {
    const curr = queue[q];
    for (const nKey of curr.neighbors) {
      const next = corners.get(nKey);
      if (next && next.oceanDist > curr.oceanDist + 1) {
        next.oceanDist = curr.oceanDist + 1;
        queue.push(next);
      }
    }
  }
  return { corners, edgeMap };
}

function traceRivers(cells, width, height, seaLevel, riverCount, rand) {
  if (riverCount <= 0) return [];
  const { corners, edgeMap } = buildHydrologyGraph(cells, width, height);

  // Порог истока привязан к реальной высоте над уровнем моря (работает при любом seaLevel 22%–68%)
  const sourceMinElev = seaLevel + Math.max(0.08, 1 - seaLevel) * 0.24;
  const candidates = [];
  for (const node of corners.values()) {
    if (!node.isOcean && node.oceanDist >= 2 && node.elevation >= sourceMinElev) candidates.push(node);
  }
  candidates.sort((a, b) => b.elevation - a.elevation);

  const chosenSources = [];
  const minSourceDist = Math.min(width, height) * 0.08;
  const maxCheck = Math.min(candidates.length, riverCount * 10 + 40);

  for (let i = 0; i < maxCheck && chosenSources.length < riverCount; i += 1) {
    const pickIdx = Math.min(candidates.length - 1, i + Math.floor(rand() * 3));
    const cand = candidates[pickIdx];
    const tooClose = chosenSources.some((s) => Math.hypot(s.x - cand.x, s.y - cand.y) < minSourceDist);
    if (!tooClose) chosenSources.push(cand);
  }

  for (let r = 0; r < chosenSources.length; r += 1) {
    let curr = chosenSources[r];
    const visited = new Set([curr.key]);
    let steps = 0;

    while (curr && !curr.isOcean && steps < 90) {
      steps += 1;
      let bestNext = null;
      let bestScore = Infinity;

      for (const nKey of curr.neighbors) {
        if (visited.has(nKey)) continue;
        const next = corners.get(nKey);
        if (!next) continue;
        const score = next.elevation * 0.82 + (next.oceanDist / 40) * 0.18;
        if (score < bestScore && (next.elevation <= curr.elevation + 0.02 || next.oceanDist < curr.oceanDist)) {
          bestScore = score;
          bestNext = next;
        }
      }
      if (!bestNext) break;

      const eKey = curr.key < bestNext.key ? `${curr.key}|${bestNext.key}` : `${bestNext.key}|${curr.key}`;
      const edgeRec = edgeMap.get(eKey);
      if (edgeRec) {
        edgeRec.flow += 1 + steps * 0.18;
        for (let c = 0; c < edgeRec.cells.length; c += 1) {
          const cell = edgeRec.cells[c];
          if (cell.isLand) cell.riverFlow = (cell.riverFlow || 0) + 1;
        }
      }
      visited.add(bestNext.key);
      curr = bestNext;
    }
  }

  const rivers = [];
  for (const edgeRec of edgeMap.values()) {
    if (edgeRec.flow > 0) {
      rivers.push({
        x1: Math.round(edgeRec.a.x * 10) / 10, y1: Math.round(edgeRec.a.y * 10) / 10,
        x2: Math.round(edgeRec.b.x * 10) / 10, y2: Math.round(edgeRec.b.y * 10) / 10,
        flow: Math.round(edgeRec.flow * 100) / 100,
      });
    }
  }
  return rivers;
}

export function generateReliefAndHydrology(cells, params, rand) {
  const { width, height, seed, archetype, seaLevel, mountainness, noiseOctaves, riverCount } = params;
  const noiseBase = createSimplex2D(`${seed}:relief`);
  const noiseDetail = createSimplex2D(`${seed}:detail`);
  const noiseRidge = createSimplex2D(`${seed}:ridge`);
  const layout = createLandformLayout(archetype, rand, params);
  const byIndex = new Map(cells.map((c) => [c.index, c]));

  let minRaw = Infinity;
  let maxRaw = -Infinity;
  const ridgeAdd = new Float32Array(cells.length);

  for (let i = 0; i < cells.length; i += 1) {
    const c = cells[i];
    const nx = c.center.x / width;
    const ny = c.center.y / height;
    const { landMask, tectonicRidge } = sampleLandformField(archetype, nx, ny, noiseBase, noiseDetail, layout);
    const fbm = fbm2D(noiseBase, nx * 3.6, ny * 2.8, noiseOctaves) * 0.5 + 0.5;

    // Независимое разделение базовой суши и горных хребтов во всех 4 архетипах:
    // изменение «Гористости» растит хребты, не затапливая береговую линию и острова
    if (archetype === 'pangaea') {
      const shaped = Math.pow(landMask, 0.76);
      c.rawElev = shaped * 0.72 + fbm * (0.09 + 0.21 * smoothMaskGain(landMask));
      const ridgedMF = ridgedMultifractal2D(noiseRidge, nx * 4.8 + 1.9, ny * 3.8 - 1.4, Math.max(3, noiseOctaves - 1));
      const spine = Math.pow(tectonicRidge, 0.85) * (0.16 + ridgedMF * 0.35) * (0.45 + mountainness * 0.95);
      const hills = Math.pow(ridgedMF, 2.2) * (0.04 + mountainness * 0.09) * smoothMaskGain(landMask);
      ridgeAdd[i] = spine + hills;
    } else {
      const fbmWeight = archetype === 'archipelago' ? 0.16 * smoothMaskGain(landMask) : 0.28;
      const maskWeight = archetype === 'archipelago' ? 0.80 : 0.70;
      c.rawElev = landMask * maskWeight + fbm * fbmWeight;
      const ridge = ridged2D(noiseRidge, nx * 4.4 + 2.1, ny * 3.4 - 1.7, Math.max(2, noiseOctaves - 1));
      ridgeAdd[i] = Math.pow(ridge, 1.65) * (0.08 + mountainness * 0.34) * smoothMaskGain(landMask);
    }

    if (c.rawElev < minRaw) minRaw = c.rawElev;
    if (c.rawElev > maxRaw) maxRaw = c.rawElev;
  }

  const span = Math.max(1e-4, maxRaw - minRaw);
  const baseScale = archetype === 'pangaea' ? 0.80 : 0.82;

  for (let i = 0; i < cells.length; i += 1) {
    const c = cells[i];
    const baseNorm = clamp01((c.rawElev - minRaw) / span) * baseScale;
    const norm = clamp01(baseNorm + ridgeAdd[i]);
    c.elevation = norm;
    c.isLand = norm >= seaLevel;
    c.heightAboveSea = c.isLand ? clamp01((norm - seaLevel) / Math.max(0.08, 1 - seaLevel)) : 0;
    c.elevationMeters = c.isLand ? Math.round(c.heightAboveSea * 4800) : Math.round((norm - seaLevel) * 2600);
    c.riverFlow = 0;
  }

  if (archetype === 'pangaea') {
    filterPangaeaIslandsBFS(cells, byIndex, seaLevel);
  }

  for (let i = 0; i < cells.length; i += 1) {
    const c = cells[i];
    c.isCoastal = false;
    c.isShelf = false;
    for (let k = 0; k < c.neighborIndices.length; k += 1) {
      const nb = byIndex.get(c.neighborIndices[k]);
      if (!nb) continue;
      if (c.isLand && !nb.isLand) c.isCoastal = true;
      if (!c.isLand && nb.isLand) c.isShelf = true;
    }
  }

  const rivers = traceRivers(cells, width, height, seaLevel, riverCount, rand);
  return { rivers, byIndex, pangaeaSubtype: layout.subtype || null };
}
