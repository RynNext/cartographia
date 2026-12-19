import { Store } from './core/store.js';
import { HistoryManager } from './core/history.js';
import { CameraController } from './core/camera.js';
import { computeProvincesBounds } from './core/spatial.js';
import { generatorRegistry } from './core/generatorRegistry.js';
import { fantasyWorldGenerator } from './generators/fantasy/fantasyGenerator.js';
import { galaxyWorldGenerator } from './generators/galaxy/galaxyGenerator.js';
import { metroWorldGenerator } from './generators/metro/metroGenerator.js';
import { SandboxChunkManager } from './generators/shared/sandboxChunkManager.js';
import { MapRenderer } from './render/renderer.js';
import { ToolActions } from './tools/toolActions.js';
import { TerraformActions } from './tools/terraformActions.js';
import { MetroActions } from './tools/metroActions.js';
import { SpaceActions } from './tools/spaceActions.js';
import { InputController } from './tools/inputController.js';
import { TopBarUI } from './ui/topBar.js';
import { ToolbarUI } from './ui/toolbar.js';
import { NationsPanelUI } from './ui/nationsPanel.js';
import { InspectorUI } from './ui/inspector.js';
import { GeneratorPanelUI } from './ui/generatorPanel.js';
import { OverlayUI } from './ui/overlayUi.js';

/**
 * Точка сборки приложения.
 * Связывает ядро, 3 изолированных генератора (Фэнтези, Космос, Метро), менеджер пустых чанков-песочниц,
 * инструменты (включая конструктор Космоса), рендер с профилями графики и UI.
 */
function bootstrap() {
  // 1. Регистрация изолированных генераторов
  generatorRegistry.register(fantasyWorldGenerator);
  generatorRegistry.register(galaxyWorldGenerator);
  generatorRegistry.register(metroWorldGenerator);

  // 2. Инициализация ядра и менеджера чанков песочницы
  const store = new Store();
  const history = new HistoryManager(store);
  const camera = new CameraController(store);
  const chunkManager = new SandboxChunkManager(store);

  const canvas = document.getElementById('map-canvas');
  const renderer = new MapRenderer(canvas, store, camera, chunkManager);

  // 3. Оверлеи и уведомления
  const overlayUi = new OverlayUI({
    focusBannerEl: document.getElementById('focus-banner'),
    tooltipEl: document.getElementById('map-tooltip'),
    toastEl: document.getElementById('toast-container'),
    store,
  });

  const notify = (msg) => overlayUi.notify(msg);

  // 4. Инструменты: ВПИ, терраформинг, конструкторы Метро и Космоса, ввод
  const actions = new ToolActions({ store, history, camera, renderer, notify });
  const terraform = new TerraformActions({ store, notify });
  const metroActions = new MetroActions({ store, history, notify });
  const spaceActions = new SpaceActions({ store, history, notify });

  overlayUi.setExitFocusHandler(() => actions.exitFocus());

  new InputController({
    canvas,
    store,
    camera,
    renderer,
    history,
    actions,
    terraform,
    metroActions,
    spaceActions,
  });

  // 5. Плавающие панели интерфейса
  new TopBarUI({
    container: document.getElementById('top-bar'),
    fileInput: document.getElementById('json-file-input'),
    store,
    history,
    renderer,
    camera,
    notify,
  });

  new ToolbarUI({
    toolbarEl: document.getElementById('left-toolbar'),
    optionsEl: document.getElementById('tool-options-bar'),
    store,
    actions,
  });

  new NationsPanelUI({
    container: document.getElementById('nations-panel'),
    store,
    actions,
  });

  new InspectorUI({
    container: document.getElementById('right-inspector'),
    store,
    history,
    actions,
    metroActions,
    spaceActions,
  });

  new GeneratorPanelUI({
    container: document.getElementById('generator-panel'),
    store,
    history,
    camera,
    renderer,
    notify,
  });

  // 6. Первичная генерация мира через реестр генераторов
  const { generatorId, generatorParams } = store.state.project;
  const generator = generatorRegistry.get(generatorId);
  const generated = generator.generate(generatorParams);

  store.setMapData(generated);
  history.reset();

  const bounds = computeProvincesBounds(store.state.map.provinces);
  if (bounds) {
    camera.fitBoundsImmediate(bounds, renderer.width, renderer.height, 0.84);
  }

  renderer.start();
}

bootstrap();
