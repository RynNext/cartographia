import { createDefaultConfig } from './defaultConfig.js';
import { syncMetroViewCoordinates } from './metroViewSync.js';

/**
 * Единое хранилище состояния приложения (Фэнтези, Космос, Метро) с подписками по каналам.
 */
export class Store {
  constructor() {
    this.listeners = new Map();
    const cfg = createDefaultConfig();

    const fantasyParams = structuredClone(cfg.generator.defaultParams);
    const galaxyParams = structuredClone(cfg.galaxy.defaultParams);
    const metroParams = structuredClone(cfg.metro.defaultParams);

    this.state = {
      project: {
        name: 'Кампания: Новый Мир',
        generatorId: cfg.generator.defaultId,
        generatorParams: fantasyParams,
        generatorPresets: {
          [cfg.generator.defaultId]: fantasyParams,
          [cfg.galaxy.defaultId]: galaxyParams,
          [cfg.metro.defaultId]: metroParams,
        },
        version: 6,
      },
      config: cfg,
      map: {
        kind: 'terrain',
        worldMode: 'fixed',
        chunkSize: cfg.generator.chunkSize,
        chunks: {},
        width: fantasyParams.width,
        height: fantasyParams.height,
        provinces: [],
        waterCells: [],
        rivers: [],
        hyperlanes: [],
        nebulae: [],
        backdropStars: [],
        galaxyCore: null,
        metro: { lines: [], tunnels: [], surfaceDistricts: [], cityRiver: [], bridges: [] },
        climateMeta: { windAngle: fantasyParams.windAngle, seaLevel: fantasyParams.seaLevel, archetype: fantasyParams.archetype },
      },
      nations: {},
      turns: [],
      currentTurnIndex: 0,
      ui: {
        graphicsQuality: cfg.graphicsProfiles.defaultQuality,
        mapMode: 'political',
        physicalLayer: 'biomes',
        spaceLayer: 'political',
        spaceToolMode: 'add_system',
        spaceNewStarClass: 'G',
        spaceLinkFromSystemId: null,
        metroView: 'schema',
        metroToolMode: 'add_station',
        metroSelectedLineId: null,
        metroNewTunnelType: 'normal',
        metroLinkFromStationId: null,
        uiLevel: 'user',
        activeTool: 'select',
        activeNationId: null,
        brushMode: 'single',
        brushRadiusWorld: cfg.brush.defaultRadiusWorld,
        terraformMode: cfg.terraform.defaultMode,
        terraformBrushSize: cfg.terraform.defaultBrushSize,
        terraformBiome: cfg.terraform.defaultBiome,
        linkingTradeFromCityId: null,
        activeMarkerType: 'capital',
        nationsPanelOpen: false,
        generatorPanelOpen: false,
        selection: null,
        hoverProvinceId: null,
        hoverTunnelId: null,
        hoverEntity: null,
        focusNationId: null,
        draggingLegionId: null,
        dragWorldPos: null,
        camera: { x: fantasyParams.width / 2, y: fantasyParams.height / 2, zoom: cfg.camera.defaultZoom },
      },
      runtime: {
        focusAlpha: 0,
        dirtyCanvas: true,
        terrainVersion: 0,
        ownersVersion: 0,
        mapSessionId: 0,
        chunkRevisions: {},
        animTime: 0,
      },
    };
  }

  getGraphicsProfile() {
    const q = this.state.ui.graphicsQuality || 'balanced';
    return this.state.config.graphicsProfiles[q] || this.state.config.graphicsProfiles.balanced;
  }

  bumpChunkRevision(chunkKey) {
    this.state.runtime.terrainVersion += 1;
    if (chunkKey) {
      const revs = this.state.runtime.chunkRevisions;
      revs[chunkKey] = (revs[chunkKey] || 0) + 1;
      const [cx, cy] = chunkKey.split(',').map(Number);
      if (Number.isFinite(cx) && Number.isFinite(cy)) {
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const k = `${cx + dx},${cy + dy}`;
            if (this.state.map.chunks[k]) revs[k] = (revs[k] || 0) + 1;
          }
        }
      }
    }
  }

  subscribe(channel, handler) {
    if (!this.listeners.has(channel)) this.listeners.set(channel, new Set());
    this.listeners.get(channel).add(handler);
    return () => this.listeners.get(channel)?.delete(handler);
  }

  emit(channel, payload) {
    if (channel === 'map' || channel === 'all') {
      this.state.runtime.ownersVersion += 1;
    }
    if (channel === 'map' || channel === 'ui' || channel === 'all') {
      this.state.runtime.dirtyCanvas = true;
    }
    const set = this.listeners.get(channel);
    if (set) for (const fn of set) fn(this.state, payload);
    if (channel !== 'all') {
      const allSet = this.listeners.get('all');
      if (allSet) for (const fn of allSet) fn(this.state, { channel, payload });
    }
  }

  setActiveGenerator(generatorId) {
    const { project, config } = this.state;
    if (!project.generatorPresets[generatorId]) {
      const fallback =
        generatorId === config.galaxy.defaultId
          ? config.galaxy.defaultParams
          : generatorId === config.metro.defaultId
          ? config.metro.defaultParams
          : config.generator.defaultParams;
      project.generatorPresets[generatorId] = structuredClone(fallback);
    }
    project.generatorId = generatorId;
    project.generatorParams = project.generatorPresets[generatorId];
    this.emit('ui', { reason: 'generator-switched' });
  }

  syncMetroViewCoordinates(view) {
    syncMetroViewCoordinates(this, view);
  }

  getCurrentTurn() { return this.state.turns[this.state.currentTurnIndex] || null; }
  getProvinceById(id) { return this.state.map.provinces.find((p) => p.id === id) || null; }
  getMetroTunnelById(id) { return this.state.map.metro?.tunnels?.find((t) => t.id === id) || null; }
  getCityById(id) { return this.getCurrentTurn()?.cities?.find((c) => c.id === id) || null; }
  getNationById(id) { return id ? this.state.nations[id] || null : null; }
  getProvinceOwnerId(provinceId) { return this.getCurrentTurn()?.owners[provinceId] || null; }

  setMapData(generated) {
    const kind = generated.kind || 'terrain';
    this.state.map = {
      kind,
      worldMode: generated.worldMode || 'fixed',
      chunkSize: generated.chunkSize || this.state.config.generator.chunkSize,
      chunks: generated.chunks || {},
      width: generated.width,
      height: generated.height,
      provinces: generated.provinces || [],
      waterCells: generated.waterCells || [],
      rivers: generated.rivers || [],
      hyperlanes: generated.hyperlanes || [],
      nebulae: generated.nebulae || [],
      backdropStars: generated.backdropStars || [],
      galaxyCore: generated.galaxyCore || null,
      metro: generated.metro || { lines: [], tunnels: [], surfaceDistricts: [], cityRiver: [], bridges: [] },
      climateMeta: generated.climateMeta || { windAngle: 0, seaLevel: 0.44, archetype: 'pangaea' },
    };
    this.state.nations = generated.initialNations || {};
    this.state.turns = [{
      number: 1,
      owners: generated.initialOwners || {},
      legions: generated.initialLegions || [],
      markers: generated.initialMarkers || [],
      cities: generated.initialCities || [],
      tradeRoutes: generated.initialTradeRoutes || [],
    }];
    this.state.currentTurnIndex = 0;

    // Сбрасываем несовместимые с новым типом мира инструменты
    if (kind !== 'terrain' && this.state.ui.activeTool === 'terrain') this.state.ui.activeTool = 'select';
    if (kind === 'terrain' && this.state.ui.activeTool === 'metro') this.state.ui.activeTool = 'select';

    this.state.ui.activeNationId = Object.keys(this.state.nations)[0] || null;
    this.state.ui.selection = null;
    this.state.ui.focusNationId = null;
    this.state.ui.hoverProvinceId = null;
    this.state.ui.hoverTunnelId = null;
    this.state.ui.hoverEntity = null;
    this.state.ui.linkingTradeFromCityId = null;
    this.state.ui.metroLinkFromStationId = null;
    this.state.ui.spaceLinkFromSystemId = null;
    this.state.ui.metroView = 'schema';
    this.state.ui.metroSelectedLineId = this.state.map.metro.lines?.[0]?.id || null;
    this.state.ui.spaceLayer = 'political';
    this.state.runtime.focusAlpha = 0;
    this.state.runtime.terrainVersion += 1;
    this.state.runtime.ownersVersion += 1;
    this.state.runtime.mapSessionId = (this.state.runtime.mapSessionId || 0) + 1;
    this.state.runtime.chunkRevisions = {};

    this.emit('all', { reason: 'map-loaded' });
  }

  getSerializableSnapshot() {
    return {
      project: structuredClone(this.state.project),
      config: structuredClone(this.state.config),
      map: structuredClone(this.state.map),
      nations: structuredClone(this.state.nations),
      turns: structuredClone(this.state.turns),
      currentTurnIndex: this.state.currentTurnIndex,
      uiMeta: { metroView: this.state.ui.metroView },
    };
  }

  loadSerializableSnapshot(data) {
    const baseCfg = createDefaultConfig();
    const genId = data.project.generatorId || baseCfg.generator.defaultId;
    const presets = {
      [baseCfg.generator.defaultId]: { ...baseCfg.generator.defaultParams, ...(data.project.generatorPresets?.[baseCfg.generator.defaultId] || {}) },
      [baseCfg.galaxy.defaultId]: { ...baseCfg.galaxy.defaultParams, ...(data.project.generatorPresets?.[baseCfg.galaxy.defaultId] || {}) },
      [baseCfg.metro.defaultId]: { ...baseCfg.metro.defaultParams, ...(data.project.generatorPresets?.[baseCfg.metro.defaultId] || {}) },
    };
    if (presets[genId] && data.project.generatorParams) {
      presets[genId] = { ...presets[genId], ...data.project.generatorParams };
    }
    this.state.project = { ...structuredClone(data.project), generatorId: genId, generatorPresets: presets, generatorParams: presets[genId] || presets[baseCfg.generator.defaultId] };
    this.state.config = { ...baseCfg, render: { ...baseCfg.render, ...(data.config?.render || {}) }, terrainTypes: { ...baseCfg.terrainTypes, ...(data.config?.terrainTypes || {}) } };
    this.setMapData({ ...data.map, initialNations: data.nations, initialOwners: data.turns?.[0]?.owners });
    this.state.turns = (data.turns || []).map((t) => ({
      number: t.number,
      owners: structuredClone(t.owners || {}),
      legions: structuredClone(t.legions || []),
      markers: structuredClone(t.markers || []),
      cities: structuredClone(t.cities || []),
      tradeRoutes: structuredClone(t.tradeRoutes || []),
    }));
    this.state.currentTurnIndex = Math.max(0, Math.min(data.currentTurnIndex || 0, this.state.turns.length - 1));
    if (this.state.map.kind === 'metro') {
      this.syncMetroViewCoordinates(data.uiMeta?.metroView || 'schema');
    }
    this.emit('all', { reason: 'project-imported' });
  }

  createNextTurn() {
    const cur = this.getCurrentTurn();
    if (!cur) return;
    this.state.turns.push({
      number: this.state.turns.length + 1,
      owners: structuredClone(cur.owners),
      legions: structuredClone(cur.legions),
      markers: structuredClone(cur.markers),
      cities: structuredClone(cur.cities || []),
      tradeRoutes: structuredClone(cur.tradeRoutes || []),
    });
    this.state.currentTurnIndex = this.state.turns.length - 1;
    this.emit('map', { reason: 'turn-created' });
    this.emit('ui', { reason: 'turn-changed' });
  }

  switchTurn(delta) {
    const nextIdx = this.state.currentTurnIndex + delta;
    if (nextIdx < 0 || nextIdx >= this.state.turns.length) return false;
    this.state.currentTurnIndex = nextIdx;
    this.state.ui.selection = null;
    this.emit('map', { reason: 'turn-switched' });
    this.emit('ui', { reason: 'turn-changed' });
    return true;
  }

  getNationStats(nationId) {
    const turn = this.getCurrentTurn();
    if (!turn || !nationId) return { provinceCount: 0, totalArmy: 0 };
    let provinceCount = 0;
    for (const [id, owner] of Object.entries(turn.owners)) {
      if (owner === nationId && !id.startsWith('tun_')) provinceCount += 1;
    }
    let totalArmy = 0;
    for (const legion of turn.legions) {
      if (legion.nationId === nationId) totalArmy += Number(legion.manpower) || 0;
    }
    return { provinceCount, totalArmy };
  }
}
