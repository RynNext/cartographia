import { bboxIntersects } from '../core/viewportCulling.js';
import { bakeFantasyRegion } from './fantasyBaker.js';

/**
 * Менеджер OffscreenCanvas-кэша для Фэнтези:
 * - единый переиспользуемый буфер для фиксированной карты (0 лишних GPU-аллокаций при live-климате)
 * - независимые чанк-буферы 1000×1000 (+ отступ под шельф) для песочницы с мгновенным сбросом при Undo/новой карте.
 */

function createBuffer(w, h) {
  const safeW = Math.max(4, Math.round(w));
  const safeH = Math.max(4, Math.round(h));
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(safeW, safeH);
  const el = document.createElement('canvas');
  el.width = safeW;
  el.height = safeH;
  return el;
}

export class TerrainCacheManager {
  constructor() {
    this.fixedBuffer = null;
    this.fixedKey = '';
    this.chunkBuffers = new Map();
    this.chunkCacheMeta = '';
  }

  clear() {
    this.fixedKey = '';
    this.chunkBuffers.clear();
  }

  getZoomBucket(zoom) {
    if (zoom < 0.75) return 1.0;
    if (zoom < 1.6) return 1.35;
    return 1.75;
  }

  renderTerrain(ctx, state, viewport, profile) {
    if (state.map.worldMode === 'infinite') {
      this.renderInfiniteChunks(ctx, state, viewport, profile);
      return;
    }
    this.renderFixedMap(ctx, state, viewport, profile);
  }

  renderFixedMap(ctx, state, viewport, profile) {
    const { map, ui, runtime } = state;
    const bucket = this.getZoomBucket(viewport.camera.zoom);
    const maxDim = 3600;
    const scale = Math.min(bucket, maxDim / Math.max(1, map.width), maxDim / Math.max(1, map.height));
    const layerTag = ui.mapMode === 'physical' ? ui.physicalLayer : 'biomes';
    const cacheKey = `${runtime.mapSessionId || 0}:${runtime.terrainVersion}:${ui.graphicsQuality}:${layerTag}:${scale.toFixed(2)}:${map.width}x${map.height}`;

    if (!this.fixedBuffer || this.fixedKey !== cacheKey) {
      const bufW = Math.round(map.width * scale);
      const bufH = Math.round(map.height * scale);
      if (!this.fixedBuffer || this.fixedBuffer.width !== bufW || this.fixedBuffer.height !== bufH) {
        this.fixedBuffer = createBuffer(bufW, bufH);
      }
      const bCtx = this.fixedBuffer.getContext('2d');
      bCtx.clearRect(0, 0, bufW, bufH);
      bCtx.save();
      bCtx.scale(scale, scale);
      const byId = new Map(map.provinces.map((p) => [p.id, p]));
      bakeFantasyRegion(bCtx, state, profile, map.provinces, map.waterCells || [], map.rivers || [], byId, scale);
      bCtx.restore();
      this.fixedKey = cacheKey;
    }

    ctx.drawImage(this.fixedBuffer, 0, 0, map.width, map.height);
  }

  renderInfiniteChunks(ctx, state, viewport, profile) {
    const { map, ui, runtime } = state;
    const chunkSize = map.chunkSize || 1000;
    const pad = 110;
    const scale = 1.0;
    const layerTag = ui.mapMode === 'physical' ? ui.physicalLayer : 'biomes';
    const globalMeta = `${runtime.mapSessionId || 0}:${ui.graphicsQuality}:${layerTag}`;
    if (this.chunkCacheMeta !== globalMeta) {
      this.chunkBuffers.clear();
      this.chunkCacheMeta = globalMeta;
    }

    const byId = new Map(map.provinces.map((p) => [p.id, p]));

    for (const chunk of Object.values(map.chunks || {})) {
      if (!bboxIntersects(chunk.bbox, viewport.viewBounds)) continue;
      const rev = runtime.chunkRevisions[chunk.key] || 0;
      const entry = this.chunkBuffers.get(chunk.key);

      if (!entry || entry.rev !== rev) {
        const expBox = {
          minX: chunk.bbox.minX - pad,
          minY: chunk.bbox.minY - pad,
          maxX: chunk.bbox.maxX + pad,
          maxY: chunk.bbox.maxY + pad,
        };
        const bufW = (chunkSize + pad * 2) * scale;
        const bufH = (chunkSize + pad * 2) * scale;
        const canvas = entry?.canvas || createBuffer(bufW, bufH);
        const bCtx = canvas.getContext('2d');
        bCtx.clearRect(0, 0, bufW, bufH);
        bCtx.save();
        bCtx.scale(scale, scale);
        bCtx.translate(-expBox.minX, -expBox.minY);

        const provs = map.provinces.filter((p) => bboxIntersects(p.bbox, expBox));
        const waters = (map.waterCells || []).filter((w) => bboxIntersects(w.bbox, expBox));
        const rivers = (map.rivers || []).filter(
          (r) => r.x1 >= expBox.minX && r.x1 <= expBox.maxX && r.y1 >= expBox.minY && r.y1 <= expBox.maxY
        );
        bakeFantasyRegion(bCtx, state, profile, provs, waters, rivers, byId, scale);
        bCtx.restore();
        this.chunkBuffers.set(chunk.key, { canvas, rev, expBox });
      }

      const ready = this.chunkBuffers.get(chunk.key);
      ctx.save();
      ctx.beginPath();
      ctx.rect(chunk.bbox.minX, chunk.bbox.minY, chunkSize, chunkSize);
      ctx.clip();
      ctx.drawImage(
        ready.canvas,
        ready.expBox.minX,
        ready.expBox.minY,
        chunkSize + pad * 2,
        chunkSize + pad * 2
      );
      ctx.restore();
    }
  }
}
