import {
  findNearestLandEdge,
  findProvinceAt,
  findWaterCellAt,
  getNearestCells,
} from '../core/spatial.js';
import { classifyBiome } from '../generators/fantasy/biomeClassifier.js';

/**
 * Логика инструмента «Терраформинг и Биомы (T)»:
 * 1) Рельеф (ЛКМ поднять / ПКМ опустить с автоматическим переходом суша ↔ вода и биомом Уиттекера)
 * 2) Кисть биомов (1–5 провинций)
 * 3) Ручные реки по рёбрам полигонов (ЛКМ создать / ПКМ удалить)
 * Синхронизирует ревизии чанков для мгновенной перерисовки OffscreenCanvas-кэша.
 */

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function edgeKey(x1, y1, x2, y2) {
  const a = `${Math.round(x1)},${Math.round(y1)}`;
  const b = `${Math.round(x2)},${Math.round(y2)}`;
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export class TerraformActions {
  constructor({ store, notify }) {
    this.store = store;
    this.notify = notify || (() => {});
  }

  bumpTouchedChunks(cells) {
    const chunkKeys = new Set();
    for (let i = 0; i < cells.length; i += 1) {
      if (cells[i]?.chunkKey) chunkKeys.add(cells[i].chunkKey);
    }
    if (chunkKeys.size > 0) {
      for (const ck of chunkKeys) this.store.bumpChunkRevision(ck);
    } else {
      this.store.state.runtime.terrainVersion += 1;
    }
  }

  bumpPointChunk(x, y) {
    const { map } = this.store.state;
    if (map.worldMode === 'infinite' && map.chunkSize > 0) {
      const cx = Math.floor(x / map.chunkSize);
      const cy = Math.floor(y / map.chunkSize);
      this.store.bumpChunkRevision(`${cx},${cy}`);
    } else {
      this.store.state.runtime.terrainVersion += 1;
    }
  }

  relinkCellConnectivity() {
    const { provinces, waterCells } = this.store.state.map;
    const landIds = new Set(provinces.map((p) => p.id));

    for (let i = 0; i < provinces.length; i += 1) {
      const p = provinces[i];
      const nbs = [];
      let coastal = false;
      for (let e = 0; e < p.edges.length; e += 1) {
        const edge = p.edges[e];
        const raw = edge.rawNeighborId ?? edge.neighborId;
        if (raw && landIds.has(raw)) {
          edge.neighborId = raw;
          if (!nbs.includes(raw)) nbs.push(raw);
        } else {
          edge.neighborId = null;
          if (raw) coastal = true;
        }
      }
      p.neighbors = nbs;
      p.isCoastal = coastal;
    }

    for (let i = 0; i < waterCells.length; i += 1) {
      const w = waterCells[i];
      let shelf = false;
      if (w.edges) {
        for (let e = 0; e < w.edges.length; e += 1) {
          const raw = w.edges[e].rawNeighborId;
          if (raw && landIds.has(raw)) {
            shelf = true;
            break;
          }
        }
      }
      w.isShelf = shelf;
      w.biome = shelf ? 'coast' : 'ocean';
    }
  }

  convertWaterToLand(waterCell, seaLevel) {
    const { map } = this.store.state;
    const idx = map.waterCells.indexOf(waterCell);
    if (idx >= 0) map.waterCells.splice(idx, 1);

    const h = clamp01((waterCell.elevation - seaLevel) / Math.max(0.08, 1 - seaLevel));
    const temp = waterCell.temperature ?? 0.6;
    const tempC = waterCell.temperatureC ?? Math.round(-25 + temp * 65);
    const moist = waterCell.moisture ?? 0.55;
    const biome = classifyBiome({ isLand: true, heightAboveSea: h, temperatureC: tempC, moisture: moist, isCoastal: true });

    const newProv = {
      id: waterCell.id || `prov_tf_${Date.now().toString(36)}`,
      chunkKey: waterCell.chunkKey,
      name: `Остров ${String(waterCell.id || '').slice(-3) || 'Новый'}`,
      terrain: biome,
      biome,
      elevation: Math.round(waterCell.elevation * 1000) / 1000,
      heightAboveSea: Math.round(h * 1000) / 1000,
      elevationMeters: Math.round(h * 4800),
      temperature: temp,
      temperatureC: tempC,
      moisture: moist,
      windX: waterCell.windX ?? 0.94,
      windY: waterCell.windY ?? 0.16,
      windSpeed: waterCell.windSpeed ?? 0.7,
      isCoastal: true,
      riverFlow: 0,
      notes: '',
      polygon: waterCell.polygon,
      center: waterCell.center,
      bbox: waterCell.bbox,
      neighbors: [],
      edges: (waterCell.edges || []).map((e) => ({ ...e })),
    };

    map.provinces.push(newProv);
    return newProv;
  }

  convertLandToWater(prov) {
    const { map, ui } = this.store.state;
    const turn = this.store.getCurrentTurn();
    const idx = map.provinces.indexOf(prov);
    if (idx >= 0) map.provinces.splice(idx, 1);

    if (turn) {
      delete turn.owners[prov.id];
      turn.legions = turn.legions.filter((l) => l.provinceId !== prov.id);
      const removedCityIds = new Set(
        (turn.cities || []).filter((c) => c.provinceId === prov.id).map((c) => c.id)
      );
      if (removedCityIds.size > 0) {
        turn.cities = turn.cities.filter((c) => !removedCityIds.has(c.id));
        turn.tradeRoutes = (turn.tradeRoutes || []).filter(
          (r) => !removedCityIds.has(r.fromCityId) && !removedCityIds.has(r.toCityId)
        );
      }
    }
    if (ui.selection?.id === prov.id) ui.selection = null;

    map.waterCells.push({
      id: prov.id,
      chunkKey: prov.chunkKey,
      center: prov.center,
      bbox: prov.bbox,
      polygon: prov.polygon,
      edges: prov.edges.map((e) => ({ ...e, neighborId: null })),
      elevation: Math.round(prov.elevation * 1000) / 1000,
      temperature: prov.temperature ?? 0.6,
      temperatureC: prov.temperatureC ?? 14,
      moisture: prov.moisture ?? 0.7,
      windX: prov.windX ?? 0.94,
      windY: prov.windY ?? 0.16,
      windSpeed: prov.windSpeed ?? 0.7,
      isShelf: true,
      biome: 'coast',
    });
  }

  applyRelief(worldPos, isLower) {
    const s = this.store.state;
    const { map, ui, config } = s;
    const seaLevel = map.climateMeta?.seaLevel ?? 0.44;
    const step = config.terraform.elevationStep * (isLower ? -1 : 1);

    const originLand = findProvinceAt(map.provinces, worldPos.x, worldPos.y);
    const originWater = originLand ? null : findWaterCellAt(map.waterCells, worldPos.x, worldPos.y);
    const origin = originLand || originWater;
    if (!origin) return false;

    const allCells = [...map.provinces, ...map.waterCells];
    const targets = getNearestCells(allCells, origin, ui.terraformBrushSize || 1);
    let topologyChanged = false;

    for (let i = 0; i < targets.length; i += 1) {
      const cell = targets[i];
      const falloff = i === 0 ? 1 : 0.72;
      const wasLand = map.provinces.includes(cell);
      cell.elevation = clamp01((cell.elevation ?? (wasLand ? seaLevel + 0.1 : seaLevel - 0.1)) + step * falloff);

      if (!wasLand && cell.elevation >= seaLevel) {
        this.convertWaterToLand(cell, seaLevel);
        topologyChanged = true;
      } else if (wasLand && cell.elevation < seaLevel) {
        this.convertLandToWater(cell);
        topologyChanged = true;
      } else if (wasLand) {
        const h = clamp01((cell.elevation - seaLevel) / Math.max(0.08, 1 - seaLevel));
        cell.heightAboveSea = Math.round(h * 1000) / 1000;
        cell.elevationMeters = Math.round(h * 4800);
        if (h > 0.66 && cell.biome !== 'glacier') {
          cell.biome = (cell.temperatureC ?? 14) < -2 ? 'glacier' : 'mountains';
          cell.terrain = cell.biome;
        } else if (h <= 0.60 && cell.biome === 'mountains') {
          const nextBiome = classifyBiome({ ...cell, isLand: true, heightAboveSea: h });
          cell.biome = nextBiome;
          cell.terrain = nextBiome;
        }
      }
    }

    if (topologyChanged) this.relinkCellConnectivity();
    this.bumpTouchedChunks(targets);
    this.store.emit('map', { reason: 'terrain-relief-changed' });
    return true;
  }

  applyBiomeBrush(worldPos) {
    const s = this.store.state;
    const { map, ui } = s;
    const origin = findProvinceAt(map.provinces, worldPos.x, worldPos.y);
    if (!origin) return false;

    const targets = getNearestCells(map.provinces, origin, ui.terraformBrushSize || 1);
    let changed = false;
    for (let i = 0; i < targets.length; i += 1) {
      const p = targets[i];
      if (p.terrain !== ui.terraformBiome) {
        p.terrain = ui.terraformBiome;
        p.biome = ui.terraformBiome;
        changed = true;
      }
    }

    if (changed) {
      this.bumpTouchedChunks(targets);
      this.store.emit('map', { reason: 'terrain-biome-painted' });
    }
    return changed;
  }

  applyManualRiver(worldPos, isErase) {
    const s = this.store.state;
    const { map, ui, config } = s;
    const tol = config.terraform.edgeHitTolerance / Math.sqrt(ui.camera.zoom);
    const edge = findNearestLandEdge(map.provinces, worldPos.x, worldPos.y, tol);
    if (!edge) return false;

    const targetKey = edgeKey(edge.x1, edge.y1, edge.x2, edge.y2);
    const idx = map.rivers.findIndex((r) => edgeKey(r.x1, r.y1, r.x2, r.y2) === targetKey);
    const midX = (edge.x1 + edge.x2) * 0.5;
    const midY = (edge.y1 + edge.y2) * 0.5;

    if (isErase) {
      if (idx < 0) return false;
      map.rivers.splice(idx, 1);
      this.bumpPointChunk(midX, midY);
      this.store.emit('map', { reason: 'river-erased' });
      return true;
    }

    if (idx >= 0) {
      map.rivers[idx].flow = Math.min(14, (map.rivers[idx].flow || 2) + 0.8);
    } else {
      map.rivers.push({
        x1: edge.x1, y1: edge.y1, x2: edge.x2, y2: edge.y2,
        flow: config.terraform.manualRiverFlow,
      });
    }
    this.bumpPointChunk(midX, midY);
    this.store.emit('map', { reason: 'river-painted' });
    return true;
  }

  applyAtWorldPos(worldPos, isSecondary = false) {
    const s = this.store.state;
    if (s.map.kind !== 'terrain') {
      this.notify('Терраформинг доступен только в режиме Фэнтези.');
      return false;
    }

    const mode = s.ui.terraformMode;
    if (mode === 'relief') return this.applyRelief(worldPos, isSecondary);
    if (mode === 'biome') return isSecondary ? false : this.applyBiomeBrush(worldPos);
    if (mode === 'river') return this.applyManualRiver(worldPos, isSecondary);
    return false;
  }
}
