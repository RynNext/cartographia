import { createRng } from '../fantasy/noise.js';
import { METRO_CONFIG } from '../../core/worldConfigs.js';
import { getVisibleChunkCoords } from '../../core/viewportCulling.js';

/**
 * Универсальный менеджер бесконечной пустой Песочницы на чанках (1000×1000) для всех 3 миров:
 * - Фэнтези: бесшовная сетка полигонов глубокого океана (height < seaLevel) под ручной терраформинг.
 * - Космос: пустое пространство с многослойными фоновыми звёздами параллакса под ручную расстановку систем.
 * - Метро: пустое рабочее поле (и сетка кварталов поверхности) под ручное строительство станций и туннелей.
 */

function clipHalfPlane(verts, px, py, nx, ny, cutOwner) {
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
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, edgeOwner: cutOwner });
    } else if (!aIn && bIn) {
      const t = dA / (dA - dB);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, edgeOwner: a.edgeOwner });
    }
  }
  return out;
}

function generateChunkSeeds(seed, cx, cy, chunkSize, gridN) {
  const rand = createRng(`${seed}:sbx_seeds:${cx}:${cy}`);
  const step = chunkSize / gridN;
  const ox = cx * chunkSize;
  const oy = cy * chunkSize;
  const seeds = [];
  let idx = 0;

  for (let gy = 0; gy < gridN; gy += 1) {
    for (let gx = 0; gx < gridN; gx += 1) {
      seeds.push({
        id: `ch_${cx}_${cy}_${idx}`,
        x: ox + (gx + 0.18 + rand() * 0.64) * step,
        y: oy + (gy + 0.18 + rand() * 0.64) * step,
      });
      idx += 1;
    }
  }
  return seeds;
}

function generateEmptyOceanChunk(cx, cy, params, chunkSize, gridN) {
  const seed = params.seed ?? 'sandbox';
  const seaLevel = params.seaLevel ?? 0.44;
  const deepElev = Math.round(Math.max(0.08, seaLevel - 0.18) * 1000) / 1000;

  const ownSeeds = generateChunkSeeds(seed, cx, cy, chunkSize, gridN);
  const allSeeds = [...ownSeeds];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      allSeeds.push(...generateChunkSeeds(seed, cx + dx, cy + dy, chunkSize, gridN));
    }
  }

  const step = chunkSize / gridN;
  const reach = step * 2.55;
  const reachSq = reach * reach;
  const chunkKey = `${cx},${cy}`;
  const waterCells = [];

  for (let i = 0; i < ownSeeds.length; i += 1) {
    const s = ownSeeds[i];
    let poly = [
      { x: s.x - reach, y: s.y - reach, edgeOwner: null },
      { x: s.x + reach, y: s.y - reach, edgeOwner: null },
      { x: s.x + reach, y: s.y + reach, edgeOwner: null },
      { x: s.x - reach, y: s.y + reach, edgeOwner: null },
    ];

    for (let j = 0; j < allSeeds.length; j += 1) {
      const o = allSeeds[j];
      if (o.id === s.id) continue;
      const dx = o.x - s.x;
      const dy = o.y - s.y;
      if (dx * dx + dy * dy > reachSq * 1.4) continue;
      poly = clipHalfPlane(poly, (s.x + o.x) * 0.5, (s.y + o.y) * 0.5, dx, dy, o.id);
      if (poly.length < 3) break;
    }
    if (poly.length < 3) continue;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const polygon = poly.map((v) => {
      const rx = Math.round(v.x * 10) / 10;
      const ry = Math.round(v.y * 10) / 10;
      if (rx < minX) minX = rx;
      if (ry < minY) minY = ry;
      if (rx > maxX) maxX = rx;
      if (ry > maxY) maxY = ry;
      return { x: rx, y: ry };
    });

    const edges = [];
    for (let k = 0; k < poly.length; k += 1) {
      const a = polygon[k];
      const b = polygon[(k + 1) % polygon.length];
      edges.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, neighborId: null, rawNeighborId: poly[k].edgeOwner });
    }

    waterCells.push({
      id: s.id,
      chunkKey,
      center: { x: Math.round(s.x * 10) / 10, y: Math.round(s.y * 10) / 10 },
      bbox: { minX, minY, maxX, maxY },
      polygon,
      edges,
      elevation: deepElev,
      temperature: 0.60,
      temperatureC: 14,
      moisture: 0.62,
      windX: 0.94,
      windY: 0.16,
      windSpeed: 0.7,
      isShelf: false,
      biome: 'ocean',
    });
  }

  return { waterCells, backdropStars: [], surfaceDistricts: [] };
}

function generateEmptySpaceChunk(cx, cy, params, chunkSize) {
  const rand = createRng(`${params.seed ?? 'space'}:sbx_stars:${cx}:${cy}`);
  const tints = ['#f3ece1', '#dbeafe', '#fde68a', '#fed7aa', '#c7d2fe'];
  const ox = cx * chunkSize;
  const oy = cy * chunkSize;
  const backdropStars = [];

  for (let i = 0; i < 42; i += 1) {
    backdropStars.push({
      x: Math.round((ox + rand() * chunkSize) * 10) / 10,
      y: Math.round((oy + rand() * chunkSize) * 10) / 10,
      r: Math.round((0.55 + rand() * 1.45) * 100) / 100,
      alpha: Math.round((0.2 + rand() * 0.56) * 100) / 100,
      tint: tints[Math.floor(rand() * tints.length)],
      layer: i % 3,
      phase: Math.round(rand() * 628) / 100,
      chunkKey: `${cx},${cy}`,
    });
  }
  return { waterCells: [], backdropStars, surfaceDistricts: [] };
}

function generateEmptyMetroChunk(cx, cy, params, chunkSize) {
  const rand = createRng(`${params.seed ?? 'metro'}:sbx_metro:${cx}:${cy}`);
  const ox = cx * chunkSize;
  const oy = cy * chunkSize;
  const step = chunkSize / 2;
  const surfaceDistricts = [];

  for (let gy = 0; gy < 2; gy += 1) {
    for (let gx = 0; gx < 2; gx += 1) {
      const x = ox + gx * step;
      const y = oy + gy * step;
      surfaceDistricts.push({
        id: `dist_${cx}_${cy}_${gy}_${gx}`,
        chunkKey: `${cx},${cy}`,
        name: `Сектор (${cx * 2 + gx}, ${cy * 2 + gy})`,
        bbox: { minX: x, minY: y, maxX: x + step, maxY: y + step },
        center: { x: x + step / 2, y: y + step / 2 },
        radiation: Math.round((0.08 + rand() * 0.16) * 100) / 100,
        ruins: [],
      });
    }
  }
  return { waterCells: [], backdropStars: [], surfaceDistricts };
}

export function generateSandboxChunk(kind, cx, cy, params, chunkSize = 1000, gridN = 7) {
  const key = `${cx},${cy}`;
  const meta = {
    cx, cy, key,
    bbox: { minX: cx * chunkSize, minY: cy * chunkSize, maxX: (cx + 1) * chunkSize, maxY: (cy + 1) * chunkSize },
  };

  if (kind === 'space') return { meta, ...generateEmptySpaceChunk(cx, cy, params, chunkSize) };
  if (kind === 'metro') return { meta, ...generateEmptyMetroChunk(cx, cy, params, chunkSize) };
  return { meta, ...generateEmptyOceanChunk(cx, cy, params, chunkSize, gridN) };
}

export function createInitialSandboxWorld(kind, params) {
  const chunkSize = 1000;
  const chunks = {};
  const waterCells = [];
  const backdropStars = [];
  const surfaceDistricts = [];

  for (let cy = -1; cy <= 1; cy += 1) {
    for (let cx = -1; cx <= 1; cx += 1) {
      const ch = generateSandboxChunk(kind, cx, cy, params, chunkSize, 7);
      chunks[ch.meta.key] = ch.meta;
      waterCells.push(...ch.waterCells);
      backdropStars.push(...ch.backdropStars);
      surfaceDistricts.push(...ch.surfaceDistricts);
    }
  }

  const defaultMetroLines =
    kind === 'metro'
      ? METRO_CONFIG.linePalette.slice(0, 6).map((p, idx) => ({
          id: `line_rad_${idx + 1}`, name: p.name, color: p.color, isRing: false, isSecret: false,
        }))
      : [];

  return {
    kind, worldMode: 'infinite', chunkSize, chunks,
    width: chunkSize * 3, height: chunkSize * 3,
    provinces: [], waterCells, rivers: [], hyperlanes: [], nebulae: [], backdropStars, galaxyCore: null,
    metro: { lines: defaultMetroLines, tunnels: [], surfaceDistricts, cityRiver: [], bridges: [] },
    climateMeta: { windAngle: params.windAngle ?? 0, seaLevel: params.seaLevel ?? 0.44, archetype: 'sandbox' },
    initialNations: {}, initialOwners: {}, initialLegions: [], initialMarkers: [],
    initialCities: [], initialTradeRoutes: [],
  };
}

export class SandboxChunkManager {
  constructor(store) {
    this.store = store;
  }

  ensureVisibleChunks(viewBounds) {
    const s = this.store.state;
    if (s.map.worldMode !== 'infinite') return false;

    const chunkSize = s.map.chunkSize || s.config.generator.chunkSize || 1000;
    const gridN = s.config.generator.chunkGridN || 7;
    const maxPerFrame = s.config.generator.maxChunksPerFrame || 2;
    const visible = getVisibleChunkCoords(viewBounds, chunkSize);
    let generatedCount = 0;

    for (let i = 0; i < visible.length && generatedCount < maxPerFrame; i += 1) {
      const { cx, cy, key } = visible[i];
      if (s.map.chunks[key]) continue;

      const ch = generateSandboxChunk(s.map.kind, cx, cy, s.project.generatorParams, chunkSize, gridN);
      s.map.chunks[key] = ch.meta;
      if (ch.waterCells.length > 0) s.map.waterCells.push(...ch.waterCells);
      if (ch.backdropStars.length > 0) s.map.backdropStars.push(...ch.backdropStars);
      if (ch.surfaceDistricts.length > 0) s.map.metro.surfaceDistricts.push(...ch.surfaceDistricts);
      this.store.bumpChunkRevision(key);
      generatedCount += 1;
    }

    if (generatedCount > 0) {
      s.runtime.dirtyCanvas = true;
      return true;
    }
    return false;
  }
}
