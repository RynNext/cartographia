import { computeProvincesBounds } from '../core/spatial.js';
import { computeViewportBounds } from '../core/viewportCulling.js';
import { bakeFantasyRegion } from './fantasyBaker.js';
import { TerrainCacheManager } from './terrainCache.js';
import { renderOceanGridOverlay, renderOceanLayer } from './layers/oceanLayer.js';
import { renderProvinceLayer } from './layers/provinceLayer.js';
import { renderRiverLayer } from './layers/riverLayer.js';
import { renderSpaceBackdrop, renderSpaceObjects } from './layers/spaceLayer.js';
import { renderMetroSurfaceLayer } from './layers/metroSurfaceLayer.js';
import { renderMetroLayer } from './layers/metroLayer.js';
import { renderCitiesLayer } from './layers/citiesLayer.js';
import { renderFocusLayer } from './layers/focusLayer.js';
import { NationLabelsRenderer } from './layers/nationLabelsLayer.js';
import { renderEntitiesLayer } from './layers/entitiesLayer.js';
import { AtmosphereRenderer } from './layers/atmosphereLayer.js';

/**
 * Главный слоистый рендер Canvas 2D:
 * управляет 3 профилями графики (FPS / Баланс / Графика), OffscreenCanvas-кэшированием,
 * динамическими названиями держав, атмосферным оверлеем, чанками песочницы и PNG-экспортом.
 */
export class MapRenderer {
  constructor(canvas, store, camera, chunkManager = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.store = store;
    this.camera = camera;
    this.chunkManager = chunkManager;

    this.terrainCache = new TerrainCacheManager();
    this.nationLabels = new NationLabelsRenderer();
    this.atmosphere = new AtmosphereRenderer();

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = 1;
    this.appliedDprCap = 0;
    this.lastTime = 0;
    this.rafId = null;
    this.activeRenderFocusId = null;
    this.frameHooks = [];

    this.handleResize = this.resize.bind(this);
    window.addEventListener('resize', this.handleResize);
    this.resize();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        this.store.state.runtime.dirtyCanvas = true;
      });
    }
  }

  addFrameHook(fn) {
    this.frameHooks.push(fn);
  }

  resize() {
    const profile = this.store.getGraphicsProfile();
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.appliedDprCap = profile.dprCap;
    this.dpr = Math.min(window.devicePixelRatio || 1, profile.dprCap);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.store.state.runtime.dirtyCanvas = true;
  }

  start() {
    if (this.rafId) return;
    this.lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.step(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
  }

  updateFocusAnimation(dt) {
    const s = this.store.state;
    const targetAlpha = s.ui.focusNationId ? 1 : 0;
    if (s.ui.focusNationId) this.activeRenderFocusId = s.ui.focusNationId;

    const diff = targetAlpha - s.runtime.focusAlpha;
    if (Math.abs(diff) > 0.004) {
      s.runtime.focusAlpha += diff * (1 - Math.exp(-s.config.render.focusFadeSpeed * dt));
      s.runtime.dirtyCanvas = true;
    } else if (s.runtime.focusAlpha !== targetAlpha) {
      s.runtime.focusAlpha = targetAlpha;
      if (targetAlpha === 0) this.activeRenderFocusId = null;
      s.runtime.dirtyCanvas = true;
    }
  }

  buildCurrentViewport() {
    const state = this.store.state;
    const viewport = {
      width: this.width,
      height: this.height,
      dpr: this.dpr,
      camera: state.ui.camera,
    };
    viewport.viewBounds = computeViewportBounds(viewport, state.config.render.cullMarginWorld);
    return viewport;
  }

  step(dt) {
    const profile = this.store.getGraphicsProfile();
    if (profile.dprCap !== this.appliedDprCap) this.resize();

    for (const hook of this.frameHooks) hook(dt);
    this.camera.update(dt);
    this.updateFocusAnimation(dt);

    if (profile.animations && this.store.state.map.kind === 'space') {
      this.store.state.runtime.animTime += dt;
      this.store.state.runtime.dirtyCanvas = true;
    }

    if (this.chunkManager && this.store.state.map.worldMode === 'infinite') {
      const vp = this.buildCurrentViewport();
      this.chunkManager.ensureVisibleChunks(vp.viewBounds);
    }

    if (this.store.state.runtime.dirtyCanvas) {
      this.render();
      this.store.state.runtime.dirtyCanvas = false;
    }
  }

  applyCameraTransform(ctx, viewport) {
    const { x, y, zoom } = viewport.camera;
    ctx.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
    ctx.translate(viewport.width / 2, viewport.height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-x, -y);
  }

  renderScene(ctx, viewport, profile, isExport) {
    const state = this.store.state;
    const kind = state.map.kind;
    const opts = { isExport, profile };

    if (kind === 'space') {
      renderSpaceBackdrop(ctx, state, viewport, opts);
      renderProvinceLayer(ctx, state, viewport, opts);
      renderSpaceObjects(ctx, state, viewport, opts);
      if (!isExport) renderFocusLayer(ctx, state, viewport, this.activeRenderFocusId);
    } else if (kind === 'metro') {
      renderMetroSurfaceLayer(ctx, state, viewport, opts);
      renderMetroLayer(ctx, state, viewport, isExport ? null : this.activeRenderFocusId, opts);
    } else {
      const richTerrain = Boolean(profile.useOffscreenCache);
      renderOceanLayer(ctx, state, viewport, { ...opts, terrainBaked: richTerrain });
      if (richTerrain) {
        if (isExport) {
          const byId = new Map(state.map.provinces.map((p) => [p.id, p]));
          bakeFantasyRegion(
            ctx, state, profile, state.map.provinces,
            state.map.waterCells || [], state.map.rivers || [], byId, viewport.camera.zoom
          );
        } else {
          this.terrainCache.renderTerrain(ctx, state, viewport, profile);
        }
      }
      renderOceanGridOverlay(ctx, state, viewport, opts);
      renderProvinceLayer(ctx, state, viewport, { ...opts, terrainBaked: richTerrain });
      if (!richTerrain) {
        renderRiverLayer(ctx, state, viewport, opts);
      } else if (!isExport && state.ui.mapMode === 'physical' && state.ui.physicalLayer === 'moisture') {
        renderRiverLayer(ctx, { ...state, map: { ...state.map, rivers: [] } }, viewport, opts);
      }
      renderCitiesLayer(ctx, state, viewport, opts);
      if (!isExport) renderFocusLayer(ctx, state, viewport, this.activeRenderFocusId);
    }

    this.nationLabels.render(ctx, state, viewport, profile, opts);
    renderEntitiesLayer(ctx, state, viewport, opts);
  }

  render() {
    const profile = this.store.getGraphicsProfile();
    const viewport = this.buildCurrentViewport();

    this.ctx.save();
    this.applyCameraTransform(this.ctx, viewport);
    this.renderScene(this.ctx, viewport, profile, false);
    this.ctx.restore();

    this.atmosphere.render(this.ctx, this.store.state, viewport, profile, { isExport: false });
  }

  resolveExportCamera(outW, outH) {
    const { map, ui } = this.store.state;
    if (map.worldMode === 'infinite') {
      const bounds = computeProvincesBounds(map.provinces);
      if (bounds) {
        const pad = 160;
        const w = Math.max(400, bounds.width + pad * 2);
        const h = Math.max(300, bounds.height + pad * 2);
        return { x: bounds.cx, y: bounds.cy, zoom: Math.min(outW / w, outH / h) };
      }
      return { x: ui.camera.x, y: ui.camera.y, zoom: ui.camera.zoom * (outW / Math.max(1, this.width)) };
    }
    return { x: map.width / 2, y: map.height / 2, zoom: Math.min(outW / map.width, outH / map.height) };
  }

  renderStaticExport(targetCtx, outW, outH) {
    const state = this.store.state;
    const { map, config } = state;
    const profile = this.store.getGraphicsProfile();
    const exportViewport = {
      width: outW,
      height: outH,
      dpr: 1,
      camera: this.resolveExportCamera(outW, outH),
      viewBounds: null,
    };

    targetCtx.save();
    targetCtx.fillStyle =
      map.kind === 'space'
        ? config.render.spaceBgColor
        : map.kind === 'metro'
        ? config.render.metroSchemaBg
        : config.render.exportBackground;
    targetCtx.fillRect(0, 0, outW, outH);
    this.applyCameraTransform(targetCtx, exportViewport);
    this.renderScene(targetCtx, exportViewport, profile, true);
    targetCtx.restore();
  }
}
