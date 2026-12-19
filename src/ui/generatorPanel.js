import { generatorRegistry } from '../core/generatorRegistry.js';
import { computeProvincesBounds } from '../core/spatial.js';
import { buildGeneratorPanelHtml, formatParamValue } from './generatorTemplates.js';

/**
 * Контроллер правой панели «Новый мир»:
 * переключение типа мира (Фэнтези / Космос / Метро), выбор силуэта Пангеи, вида метро,
 * live-пересчёт климата (debounce 150 мс) без перегенерации рельефа и запуск генератора.
 */
const FANTASY_SEEDS = ['Аэтерия', 'Валгард', 'Нордмарк', 'Солярис', 'Кельдор', 'Тарвия', 'Эльдор', 'Гренхольм'];
const SPACE_SEEDS = ['Андромеда', 'Орион', 'Центавр', 'Гиперион', 'Альтаир', 'Кассиопея', 'Персей', 'Сириус'];
const METRO_SEEDS = ['Метро-2033', 'Полис-35', 'Тоннель-7', 'Бункер-Д6', 'Кольцо-99', 'Станция-42', 'Исход-2034'];

const STRING_PARAMS = new Set(['seed', 'archetype', 'pangaeaSubtype', 'shape', 'worldMode', 'climateScale']);
const LIVE_CLIMATE_PARAMS = new Set(['avgTemperature', 'baseMoisture', 'windAngle', 'rainShadowStrength']);
const CLIMATE_DEBOUNCE_MS = 150;

export class GeneratorPanelUI {
  constructor({ container, store, history, camera, renderer, notify }) {
    this.container = container;
    this.store = store;
    this.history = history;
    this.camera = camera;
    this.renderer = renderer;
    this.notify = notify || (() => {});
    this.lastRenderKey = '';
    this.climateTimer = null;

    this.bindEvents();
    this.render(true);

    this.store.subscribe('ui', (_, payload) => {
      if (
        this.store.state.ui.generatorPanelOpen &&
        (payload?.reason === 'selection-changed' || payload?.reason === 'focus-entered') &&
        this.store.state.ui.selection
      ) {
        this.store.state.ui.generatorPanelOpen = false;
      }
      this.render(false);
    });
    this.store.subscribe('all', (_, meta) => {
      if (meta?.payload?.reason === 'climate-recomputed') return;
      this.render(true);
    });
  }

  scheduleClimateRecompute() {
    if (this.climateTimer) clearTimeout(this.climateTimer);
    this.climateTimer = setTimeout(() => {
      this.climateTimer = null;
      this.applyLiveClimateRecompute();
    }, CLIMATE_DEBOUNCE_MS);
  }

  applyLiveClimateRecompute() {
    const { project, map, runtime } = this.store.state;
    if (map.kind !== 'terrain' || map.worldMode !== 'fixed') return;
    const generator = generatorRegistry.get(project.generatorId);
    if (!generator || typeof generator.recomputeClimate !== 'function') return;

    const updated = generator.recomputeClimate(map, project.generatorParams);
    if (updated) {
      runtime.terrainVersion += 1;
      runtime.dirtyCanvas = true;
      this.store.emit('map', { reason: 'climate-recomputed' });
    }
  }

  bindEvents() {
    this.container.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="close-generator"]')) {
        this.store.state.ui.generatorPanelOpen = false;
        this.store.emit('ui', { reason: 'generator-panel-closed' });
        return;
      }

      const genBtn = e.target.closest('[data-generator-id]');
      if (genBtn) {
        const nextId = genBtn.dataset.generatorId;
        if (nextId !== this.store.state.project.generatorId) {
          this.store.setActiveGenerator(nextId);
          this.render(true);
        }
        return;
      }

      const worldModeBtn = e.target.closest('[data-world-mode]');
      if (worldModeBtn) {
        this.store.state.project.generatorParams.worldMode = worldModeBtn.dataset.worldMode;
        this.render(true);
        return;
      }

      const scaleBtn = e.target.closest('[data-climate-scale]');
      if (scaleBtn) {
        this.store.state.project.generatorParams.climateScale = scaleBtn.dataset.climateScale;
        this.render(true);
        this.scheduleClimateRecompute();
        return;
      }

      const armsBtn = e.target.closest('[data-spiral-arms]');
      if (armsBtn) {
        this.store.state.project.generatorParams.spiralArms = Number(armsBtn.dataset.spiralArms);
        this.render(true);
        return;
      }

      const ringsBtn = e.target.closest('[data-metro-rings]');
      if (ringsBtn) {
        this.store.state.project.generatorParams.ringLines = Number(ringsBtn.dataset.metroRings);
        this.render(true);
        return;
      }

      const metroViewBtn = e.target.closest('[data-metro-view]');
      if (metroViewBtn) {
        const view = metroViewBtn.dataset.metroView;
        if (this.store.state.map.kind === 'metro') {
          this.store.syncMetroViewCoordinates(view);
        } else {
          this.store.state.ui.metroView = view;
          this.store.emit('ui', { reason: 'metro-view-changed' });
        }
        this.render(true);
        return;
      }

      if (e.target.closest('[data-action="random-seed"]')) {
        const { project, config } = this.store.state;
        const pool =
          project.generatorId === config.metro.defaultId
            ? METRO_SEEDS
            : project.generatorId === config.galaxy.defaultId
            ? SPACE_SEEDS
            : FANTASY_SEEDS;
        const word = pool[Math.floor(Math.random() * pool.length)];
        const num = Math.floor(100 + Math.random() * 899);
        const nextSeed = `${word}-${num}`;
        project.generatorParams.seed = nextSeed;
        const input = this.container.querySelector('[data-param="seed"]');
        if (input) input.value = nextSeed;
        return;
      }

      if (e.target.closest('[data-action="generate-world"]')) {
        this.runGeneration();
        return;
      }

      const layerBtn = e.target.closest('[data-physical-layer]');
      if (layerBtn) {
        this.store.state.ui.physicalLayer = layerBtn.dataset.physicalLayer;
        this.store.state.ui.mapMode = 'physical';
        this.store.emit('map', { reason: 'physical-layer-changed' });
        this.store.emit('ui', { reason: 'physical-layer-changed' });
        return;
      }

      const spaceLayerBtn = e.target.closest('[data-space-layer]');
      if (spaceLayerBtn) {
        const layerId = spaceLayerBtn.dataset.spaceLayer;
        this.store.state.ui.spaceLayer = layerId;
        this.store.state.ui.mapMode = layerId === 'political' ? 'political' : 'physical';
        this.store.emit('map', { reason: 'space-layer-changed' });
        this.store.emit('ui', { reason: 'space-layer-changed' });
      }
    });

    this.container.addEventListener('input', (e) => {
      const key = e.target.dataset.param;
      if (!key) return;
      const params = this.store.state.project.generatorParams;
      params[key] = STRING_PARAMS.has(key) ? e.target.value : Number(e.target.value);

      const out = this.container.querySelector(`[data-out="${key}"]`);
      if (out) out.textContent = formatParamValue(key, params[key]);

      if (LIVE_CLIMATE_PARAMS.has(key)) {
        this.scheduleClimateRecompute();
      }
    });

    this.container.addEventListener('change', (e) => {
      const key = e.target.dataset.param;
      if (!key) return;
      const params = this.store.state.project.generatorParams;
      params[key] = STRING_PARAMS.has(key) ? e.target.value : Number(e.target.value);
      if (key === 'archetype') {
        this.render(true);
      }
    });
  }

  runGeneration() {
    if (this.climateTimer) {
      clearTimeout(this.climateTimer);
      this.climateTimer = null;
    }
    const { project } = this.store.state;
    const generator = generatorRegistry.get(project.generatorId);
    const t0 = performance.now();
    const generated = generator.generate(project.generatorParams);
    const ms = Math.round(performance.now() - t0);

    this.store.setMapData(generated);
    this.history.reset();

    if (this.store.state.map.worldMode === 'infinite') {
      const cam = this.store.state.ui.camera;
      cam.x = 500;
      cam.y = 500;
      cam.zoom = 0.72;
      this.store.state.runtime.dirtyCanvas = true;
      const kind = this.store.state.map.kind;
      const toolHint =
        kind === 'terrain'
          ? 'T — поднимайте сушу из океана'
          : kind === 'space'
          ? 'R — ставьте системы и гиперлинии'
          : 'R — стройте станции и туннели';
      this.notify(`Пустая песочница готова (${ms} мс): N — державы, ${toolHint}`);
      return;
    }

    const bounds = computeProvincesBounds(this.store.state.map.provinces);
    if (bounds) {
      this.camera.fitBoundsImmediate(bounds, this.renderer.width, this.renderer.height, 0.82);
    }

    const kind = this.store.state.map.kind;
    if (kind === 'metro') {
      const stCount = this.store.state.map.provinces.length;
      const tunCount = this.store.state.map.metro.tunnels.length;
      this.notify(`Метро создано за ${ms} мс: ${stCount} станций, ${tunCount} перегонов`);
    } else if (kind === 'space') {
      const sysCount = this.store.state.map.provinces.length;
      const laneCount = this.store.state.map.hyperlanes.length;
      this.notify(`Галактика создана за ${ms} мс: ${sysCount} систем, ${laneCount} гиперлиний`);
    } else {
      const provCount = this.store.state.map.provinces.length;
      const cityCount = (this.store.getCurrentTurn()?.cities || []).length;
      this.notify(`Мир создан за ${ms} мс: ${provCount} пров., ${cityCount} городов`);
    }
  }

  render(force) {
    const { ui, project } = this.store.state;
    if (!ui.generatorPanelOpen) {
      this.container.classList.add('hidden');
      this.lastRenderKey = '';
      return;
    }

    const p = project.generatorParams || {};
    const key = `${ui.uiLevel}:${ui.physicalLayer}:${ui.spaceLayer}:${ui.metroView}:${ui.mapMode}:${project.generatorId}:${p.worldMode || ''}:${p.archetype || ''}:${p.pangaeaSubtype || ''}:${p.climateScale || ''}:${p.spiralArms || ''}:${p.ringLines ?? ''}`;
    if (!force && key === this.lastRenderKey) return;
    this.lastRenderKey = key;

    this.container.innerHTML = buildGeneratorPanelHtml(this.store.state);
    this.container.classList.remove('hidden');
  }
}
