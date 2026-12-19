import {
  exportMapPng,
  exportProjectJson,
  importProjectJson,
} from '../core/io.js';

/**
 * Верхняя панель (Top Bar) с динамической синхронизацией высоты (--topbar-actual-height),
 * компактным селектором качества графики (FPS / Баланс / Графика) и уровнем интерфейса.
 */
const MAP_MODES = [
  { id: 'political', label: 'Политический' },
  { id: 'physical', label: 'Физический' },
  { id: 'diplomatic', label: 'Дипломатический' },
];

export class TopBarUI {
  constructor({ container, fileInput, store, history, renderer, camera, notify }) {
    this.container = container;
    this.fileInput = fileInput;
    this.store = store;
    this.history = history;
    this.renderer = renderer;
    this.camera = camera;
    this.notify = notify;

    this.buildStaticDom();
    this.bindEvents();
    this.observeHeight();
    this.sync();

    this.store.subscribe('ui', () => this.sync());
    this.store.subscribe('history', () => this.sync());
    this.store.subscribe('all', () => this.sync());
  }

  observeHeight() {
    const updateVar = () => {
      const h = Math.ceil(this.container.getBoundingClientRect().height);
      if (h > 0) {
        document.documentElement.style.setProperty('--topbar-actual-height', `${h}px`);
      }
    };
    updateVar();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(updateVar);
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('resize', updateVar);
  }

  buildStaticDom() {
    const gfxOptions = this.store.state.config.graphicsProfiles.options;
    this.container.innerHTML = `
      <div class="top-bar__left">
        <input
          type="text"
          class="project-title-input"
          data-role="project-title"
          aria-label="Название проекта"
          placeholder="Название кампании"
        />
        <span class="divider-v"></span>
        <button class="btn" data-action="toggle-generator" title="Открыть генератор нового мира">Новый мир</button>
        <button class="btn" data-action="save-json" title="Сохранить проект в JSON">JSON ↓</button>
        <button class="btn" data-action="load-json" title="Загрузить проект из JSON">JSON ↑</button>
        <button class="btn" data-action="export-png" title="Экспортировать чистую карту в PNG">PNG</button>
        <span class="divider-v"></span>
        <button class="btn btn--icon" data-action="undo" title="Отменить (Ctrl+Z)">↶</button>
        <button class="btn btn--icon" data-action="redo" title="Повторить (Ctrl+Y)">↷</button>
      </div>

      <div class="top-bar__center">
        <div class="segmented" data-role="map-modes">
          ${MAP_MODES.map(
            (m) => `<button class="segmented__btn" data-mode="${m.id}">${m.label}</button>`
          ).join('')}
        </div>
        <div class="turn-control">
          <button class="btn btn--icon" data-action="prev-turn" title="Предыдущий ход">‹</button>
          <span class="turn-control__label" data-role="turn-label">Ход 1</span>
          <button class="btn btn--icon" data-action="next-turn" title="Следующий ход">›</button>
          <button class="btn btn--primary" data-action="new-turn" title="Создать новый ход">+ Ход</button>
        </div>
      </div>

      <div class="top-bar__right">
        <div class="segmented" data-role="graphics-quality" title="Качество рендера карты">
          ${gfxOptions
            .map(
              (o) => `<button class="segmented__btn" data-graphics-quality="${o.id}" title="${o.title}">${o.label}</button>`
            )
            .join('')}
        </div>
        <div class="segmented" data-role="ui-level" title="Сложность интерфейса инспектора и генератора">
          <button class="segmented__btn" data-level="user" title="Пользовательский режим">Базовый</button>
          <button class="segmented__btn" data-level="pro" title="Профессиональный режим">PRO</button>
        </div>
      </div>
    `;

    this.titleInput = this.container.querySelector('[data-role="project-title"]');
    this.turnLabel = this.container.querySelector('[data-role="turn-label"]');
    this.generatorBtn = this.container.querySelector('[data-action="toggle-generator"]');
    this.undoBtn = this.container.querySelector('[data-action="undo"]');
    this.redoBtn = this.container.querySelector('[data-action="redo"]');
    this.prevTurnBtn = this.container.querySelector('[data-action="prev-turn"]');
    this.nextTurnBtn = this.container.querySelector('[data-action="next-turn"]');
  }

  bindEvents() {
    this.titleInput.addEventListener('input', () => {
      this.store.state.project.name = this.titleInput.value;
    });
    this.titleInput.addEventListener('change', () => {
      this.history.commit();
    });

    this.container.addEventListener('click', async (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;

      const action = btn.dataset.action;
      const mode = btn.dataset.mode;
      const level = btn.dataset.level;
      const quality = btn.dataset.graphicsQuality;

      if (quality) {
        if (this.store.state.ui.graphicsQuality !== quality) {
          this.store.state.ui.graphicsQuality = quality;
          this.store.state.runtime.dirtyCanvas = true;
          this.store.emit('ui', { reason: 'graphics-quality-changed' });
          const label = this.store.state.config.graphicsProfiles.options.find((o) => o.id === quality)?.label;
          this.notify(`Качество графики: ${label}`);
        }
        return;
      }

      if (mode) {
        this.store.state.ui.mapMode = mode;
        this.store.emit('map', { reason: 'map-mode-changed' });
        this.store.emit('ui', { reason: 'map-mode-changed' });
        return;
      }

      if (level) {
        this.store.state.ui.uiLevel = level;
        this.store.emit('ui', { reason: 'ui-level-changed' });
        return;
      }

      if (action === 'toggle-generator') {
        this.store.state.ui.generatorPanelOpen = !this.store.state.ui.generatorPanelOpen;
        this.store.emit('ui', { reason: 'generator-panel-toggled' });
      } else if (action === 'save-json') {
        const file = exportProjectJson(this.store);
        this.notify(`Сохранено: ${file}`);
      } else if (action === 'load-json') {
        this.fileInput.value = '';
        this.fileInput.click();
      } else if (action === 'export-png') {
        try {
          const file = await exportMapPng(this.renderer, this.store);
          this.notify(`Экспортировано: ${file}`);
        } catch (err) {
          this.notify(`Ошибка экспорта: ${err.message}`);
        }
      } else if (action === 'undo') {
        this.history.undo();
      } else if (action === 'redo') {
        this.history.redo();
      } else if (action === 'prev-turn') {
        this.store.switchTurn(-1);
      } else if (action === 'next-turn') {
        this.store.switchTurn(1);
      } else if (action === 'new-turn') {
        this.store.createNextTurn();
        this.history.commit();
        const turnNum = this.store.getCurrentTurn()?.number;
        this.notify(`Создан Ход ${turnNum}`);
      }
    });

    this.fileInput.addEventListener('change', async () => {
      const file = this.fileInput.files?.[0];
      if (!file) return;
      try {
        await importProjectJson(file, this.store, this.history, () => {
          const { map } = this.store.state;
          this.camera.fitBoundsImmediate(
            {
              minX: 0,
              minY: 0,
              maxX: map.width,
              maxY: map.height,
              width: map.width,
              height: map.height,
              cx: map.width / 2,
              cy: map.height / 2,
            },
            this.renderer.width,
            this.renderer.height
          );
        });
        this.notify(`Проект загружен: ${file.name}`);
      } catch (err) {
        this.notify(`Ошибка загрузки JSON: ${err.message}`);
      }
    });
  }

  sync() {
    const { project, ui, turns, currentTurnIndex } = this.store.state;
    if (document.activeElement !== this.titleInput) {
      this.titleInput.value = project.name;
    }

    this.generatorBtn.classList.toggle('btn--primary', Boolean(ui.generatorPanelOpen));

    this.container.querySelectorAll('[data-mode]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.mode === ui.mapMode);
    });

    this.container.querySelectorAll('[data-level]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.level === ui.uiLevel);
    });

    this.container.querySelectorAll('[data-graphics-quality]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.graphicsQuality === ui.graphicsQuality);
    });

    const currentTurn = turns[currentTurnIndex];
    this.turnLabel.textContent = currentTurn
      ? `Ход ${currentTurn.number}`
      : 'Ход 1';

    this.prevTurnBtn.disabled = currentTurnIndex <= 0;
    this.nextTurnBtn.disabled = currentTurnIndex >= turns.length - 1;
    this.undoBtn.disabled = !this.history.canUndo();
    this.redoBtn.disabled = !this.history.canRedo();
  }
}
