import { createSimplex2D, fbm2D } from './noise.js';
import { computeWindField } from './windField.js';
import { classifyBiome } from './biomeClassifier.js';

/**
 * Реалистичная климатическая симуляция Фэнтези:
 * 1) 2D векторное поле ветров (windField.js)
 * 2) Итеративный перенос влаги с адекватной дождевой тенью (30–55%), морским бризом со всех берегов и реками
 * 3) Температура с широтным (±20°C) и высотным градиентом
 * 4) Классификация биомов Уиттекера (biomeClassifier.js) и live-пересчёт (recomputeFantasyClimate).
 */

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function computeOceanDistances(cells, byIndex) {
  const queue = [];
  for (let i = 0; i < cells.length; i += 1) {
    const c = cells[i];
    if (!c.isLand) {
      c.oceanHops = 0;
      queue.push(c);
    } else {
      c.oceanHops = Infinity;
    }
  }

  for (let q = 0; q < queue.length; q += 1) {
    const curr = queue[q];
    for (let k = 0; k < curr.neighborIndices.length; k += 1) {
      const nb = byIndex.get(curr.neighborIndices[k]);
      if (nb && nb.oceanHops > curr.oceanHops + 1) {
        nb.oceanHops = curr.oceanHops + 1;
        queue.push(nb);
      }
    }
  }
}

function simulateTemperature(cells, params) {
  const width = Math.max(1, params.width || 2400);
  const height = Math.max(1, params.height || 1500);
  const avgT = params.avgTemperature ?? 14;
  const scale = params.climateScale || 'planet';
  const tempNoise = createSimplex2D(`${params.seed || 'atlas'}:temp`);
  const currentNoise = createSimplex2D(`${params.seed || 'atlas'}:currents`);
  const latAmplitude = scale === 'region' ? 8 : 20;

  for (let i = 0; i < cells.length; i += 1) {
    const c = cells[i];
    const nx = c.center.x / width;
    const ny = c.center.y / height;

    // cos((ny - 0.5) * 2π): +1 на экваторе (0.5), 0 в умеренных (0.25/0.75), -1 на полюсах (0/1)
    const latDelta = Math.cos((ny - 0.5) * Math.PI * 2) * latAmplitude;
    const coastFactor = Math.exp(-Math.min(c.oceanHops, 10) * 0.42);
    const currentDelta = fbm2D(currentNoise, nx * 2.2, ny * 2.2, 2) * 3.4 * coastFactor;
    const lapseCooling = c.isLand ? Math.pow(c.heightAboveSea, 1.15) * 22 : 0;
    const micro = fbm2D(tempNoise, nx * 3.8, ny * 3.0, 2) * 2.0;

    const tempC = avgT + latDelta + currentDelta - lapseCooling + micro;
    c.temperatureC = Math.round(tempC);
    c.temperature = Math.round(clamp01((tempC + 25) / 65) * 1000) / 1000;
  }
}

function simulateMoisture(cells, byIndex, params) {
  const width = Math.max(1, params.width || 2400);
  const height = Math.max(1, params.height || 1500);
  const rainShadow = clamp01(params.rainShadowStrength ?? 0.55);
  const baseMoisture = clamp01(params.baseMoisture ?? 0.55);
  const moistNoise = createSimplex2D(`${params.seed || 'atlas'}:moisture`);

  const n = cells.length;
  const indexToPos = new Map();
  let air = new Float32Array(n);
  let nextAir = new Float32Array(n);
  const orographic = new Float32Array(n);

  const oceanCharge = 0.72 + baseMoisture * 0.28;
  for (let i = 0; i < n; i += 1) {
    indexToPos.set(cells[i].index, i);
    air[i] = cells[i].isLand ? 0.34 + baseMoisture * 0.36 : oceanCharge;
  }

  const upwindLists = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const c = cells[i];
    const list = [];
    for (let k = 0; k < c.neighborIndices.length; k += 1) {
      const nb = byIndex.get(c.neighborIndices[k]);
      if (!nb) continue;
      const dx = c.center.x - nb.center.x;
      const dy = c.center.y - nb.center.y;
      const dist = Math.hypot(dx, dy) || 1;
      const align = (dx * nb.windX + dy * nb.windY) / dist;
      if (align <= 0.04) continue;
      const weight = align * align * (0.45 + (nb.windSpeed || 0.7));
      list.push({
        pos: indexToPos.get(nb.index),
        weight,
        elev: nb.isLand ? nb.heightAboveSea : 0,
      });
    }
    upwindLists[i] = list;
  }

  // 16 итераций адвекции влаги по 2D векторному полю
  const iterations = 16;
  for (let iter = 0; iter < iterations; iter += 1) {
    for (let i = 0; i < n; i += 1) {
      const c = cells[i];
      if (!c.isLand) {
        nextAir[i] = clamp01(air[i] * 0.3 + oceanCharge * 0.7);
        continue;
      }

      const ups = upwindLists[i];
      let inSum = 0;
      let elevSum = 0;
      let wSum = 0;
      for (let u = 0; u < ups.length; u += 1) {
        const ref = ups[u];
        inSum += air[ref.pos] * ref.weight;
        elevSum += ref.elev * ref.weight;
        wSum += ref.weight;
      }

      const incoming = wSum > 0 ? inSum / wSum : air[i];
      const upwindElev = wSum > 0 ? elevSum / wSum : 0;

      // Мягкое затухание над равнинами + адекватная дождевая тень гор (30%–55% потери)
      const elevGain = Math.max(0, c.heightAboveSea - upwindElev);
      const ridgeStrength = clamp01(elevGain * 2.1 + Math.max(0, c.heightAboveSea - 0.48) * 1.35);
      const shadowLossRatio = ridgeStrength * (0.30 + rainShadow * 0.25);
      const plainLoss = 0.014;

      if (iter === iterations - 1) {
        orographic[i] = incoming * shadowLossRatio * 0.72;
      }
      nextAir[i] = clamp01(incoming * (1 - shadowLossRatio) - plainLoss);
    }

    const tmp = air;
    air = nextAir;
    nextAir = tmp;
  }

  // Морской бриз со всех побережий (1–3 полигона), речные долины и честный ползунок влажности
  const sliderShift = (baseMoisture - 0.5) * 0.68;

  for (let i = 0; i < n; i += 1) {
    const c = cells[i];
    if (!c.isLand) {
      c.moisture = Math.round(clamp01(air[i]) * 1000) / 1000;
      continue;
    }

    const coastBreeze = c.oceanHops <= 3 ? 0.22 * Math.exp(-(c.oceanHops - 1) * 0.68) : 0;

    let riverBonus = 0;
    if ((c.riverFlow || 0) > 0) {
      riverBonus = Math.min(0.32, 0.14 + Math.sqrt(c.riverFlow) * 0.08);
    } else {
      for (let k = 0; k < c.neighborIndices.length; k += 1) {
        const nb = byIndex.get(c.neighborIndices[k]);
        if (nb && nb.isLand && (nb.riverFlow || 0) > 0) {
          riverBonus = 0.09;
          break;
        }
      }
    }

    const micro = fbm2D(moistNoise, (c.center.x / width) * 4.2, (c.center.y / height) * 3.4, 2) * 0.06;
    const localM = clamp01(air[i] * 0.66 + orographic[i] + coastBreeze + riverBonus + micro + sliderShift);
    c.moisture = Math.round(localM * 1000) / 1000;
  }
}

export function simulateClimateAndBiomes(cells, byIndex, params) {
  computeOceanDistances(cells, byIndex);
  computeWindField(cells, byIndex, params);
  simulateTemperature(cells, params);
  simulateMoisture(cells, byIndex, params);

  for (let i = 0; i < cells.length; i += 1) {
    const c = cells[i];
    c.biome = classifyBiome(c);
  }
}

/**
 * Мгновенный live-пересчёт климата и биомов на уже существующей карте Фэнтези
 * без перегенерации рельефа, рек, держав, городов и отрядов.
 */
export function recomputeFantasyClimate(map, params) {
  if (!map || map.kind !== 'terrain' || map.worldMode !== 'fixed') return false;
  const provinces = map.provinces || [];
  const waterCells = map.waterCells || [];
  if (provinces.length === 0 && waterCells.length === 0) return false;

  const cells = [];
  const byId = new Map();
  const byIndex = new Map();

  for (let i = 0; i < provinces.length; i += 1) {
    const p = provinces[i];
    const node = {
      index: i,
      ref: p,
      isLand: true,
      isCoastal: Boolean(p.isCoastal),
      isShelf: false,
      center: p.center,
      heightAboveSea: p.heightAboveSea ?? 0.2,
      riverFlow: p.riverFlow || 0,
      neighborIndices: [],
    };
    cells.push(node);
    byId.set(p.id, node);
    byIndex.set(i, node);
  }

  for (let i = 0; i < waterCells.length; i += 1) {
    const w = waterCells[i];
    const idx = provinces.length + i;
    const node = {
      index: idx,
      ref: w,
      isLand: false,
      isCoastal: false,
      isShelf: Boolean(w.isShelf),
      center: w.center,
      heightAboveSea: 0,
      riverFlow: 0,
      neighborIndices: [],
    };
    cells.push(node);
    byId.set(w.id, node);
    byIndex.set(idx, node);
  }

  for (let i = 0; i < cells.length; i += 1) {
    const node = cells[i];
    const edges = node.ref.edges || [];
    const seen = new Set();
    for (let e = 0; e < edges.length; e += 1) {
      const rawId = edges[e].rawNeighborId ?? edges[e].neighborId;
      if (!rawId || seen.has(rawId)) continue;
      const nb = byId.get(rawId);
      if (nb) {
        seen.add(rawId);
        node.neighborIndices.push(nb.index);
      }
    }
  }

  simulateClimateAndBiomes(cells, byIndex, {
    ...params,
    width: map.width,
    height: map.height,
  });

  for (let i = 0; i < cells.length; i += 1) {
    const node = cells[i];
    const target = node.ref;
    target.temperature = node.temperature;
    target.temperatureC = node.temperatureC;
    target.moisture = node.moisture;
    target.windX = node.windX;
    target.windY = node.windY;
    target.windSpeed = node.windSpeed;
    target.biome = node.biome;
    if (node.isLand) target.terrain = node.biome;
  }

  map.climateMeta = {
    ...(map.climateMeta || {}),
    windAngle: params.windAngle ?? 0,
    climateScale: params.climateScale || 'planet',
    seaLevel: params.seaLevel ?? map.climateMeta?.seaLevel ?? 0.44,
    archetype: params.archetype ?? map.climateMeta?.archetype ?? 'pangaea',
  };
  return true;
}
