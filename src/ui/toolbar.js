/**
 * Левая вертикальная панель инструментов (Toolbar) и плавающая суб-панель
 * контекстных параметров (кисть, активная держава, тип маркера, быстрый вид Метро).
 */
const TOOLS = [
  {
    id: 'select',
    label: 'Выбор',
    hotkey: 'V',
    icon: `<svg class="tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 3l14 9-7 2-3 7z"/></svg>`,
  },
  {
    id: 'brush',
    label: 'Кисть территорий',
    hotkey: 'B',
    icon: `<svg class="tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18.37 2.63L14 7l-1.59-1.59a2 2 0 00-2.82 0L8 7l9 9 1.59-1.59a2 2 0 000-2.82L17 10l4.37-4.37a2.12 2.12 0 00-3-3z"/><path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7"/></svg>`,
  },
  {
    id: 'terrain',
    label: 'Ландшафт и биомы',
    hotkey: 'T',
    icon: `<svg class="tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 19l6-11 4 7 3-4 5 8H3z"/></svg>`,
  },
  {
    id: 'metro',
    label: 'Конструктор сети: Рельсы / Гиперлинии',
    hotkey: 'R',
    icon: `<svg class="tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8 16l8-8"/><path d="M6 6h4v4"/></svg>`,
  },
  {
    id: 'nations',
    label: 'Державы',
    hotkey: 'N',
    icon: `<svg class="tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>`,
  },
  {
    id: 'legion',
    label: 'Легионы / Отряды',
    hotkey: 'L',
    icon: `<svg class="tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  },
  {
    id: 'marker',
    label: 'Маркеры',
    hotkey: 'M',
    icon: `<svg class="tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  },
  {
    id: 'eraser',
    label: 'Ластик',
    hotkey: 'E',
    icon: `<svg class="tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 20H7L3 16c-.8-.8-.8-2 0-2.8L13.2 3c.8-.8 2-.8 2.8 0l5 5c.8.8.8 2 0 2.8L12 20"/></svg>`,
  },
];

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class ToolbarUI {
  constructor({ toolbarEl, optionsEl, store, actions }) {
    this.toolbarEl = toolbarEl;
    this.optionsEl = optionsEl;
    this.store = store;
    this.actions = actions;

    this.buildToolbar();
    this.bindEvents();
    this.render();

    this.store.subscribe('ui', () => this.render());
    this.store.subscribe('all', () => this.render());
  }

  buildToolbar() {
    this.toolbarEl.innerHTML = TOOLS.map(
      (t) => `
        <button class="tool-btn" data-tool="${t.id}" title="${t.label} (${t.hotkey})" aria-label="${t.label}">
          ${t.icon}
          <span class="tool-btn__key">${t.hotkey}</span>
        </button>
      `
    ).join('');
  }

  bindEvents() {
    this.toolbarEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tool]');
      if (!btn) return;
      this.actions.setActiveTool(btn.dataset.tool);
    });

    this.optionsEl.addEventListener('click', (e) => {
      const brushBtn = e.target.closest('[data-brush-mode]');
      if (brushBtn) {
        this.store.state.ui.brushMode = brushBtn.dataset.brushMode;
        this.store.emit('ui', { reason: 'brush-mode-changed' });
        return;
      }

      const markerBtn = e.target.closest('[data-marker-type]');
      if (markerBtn) {
        this.store.state.ui.activeMarkerType = markerBtn.dataset.markerType;
        this.store.emit('ui', { reason: 'marker-type-changed' });
        return;
      }

      const metroViewBtn = e.target.closest('[data-quick-metro-view]');
      if (metroViewBtn) {
        this.store.syncMetroViewCoordinates(metroViewBtn.dataset.quickMetroView);
      }
    });

    this.optionsEl.addEventListener('input', (e) => {
      if (e.target.matches('[data-role="brush-radius"]')) {
        this.store.state.ui.brushRadiusWorld = Number(e.target.value);
        this.store.state.runtime.dirtyCanvas = true;
        const valLabel = this.optionsEl.querySelector('[data-role="brush-radius-val"]');
        if (valLabel) valLabel.textContent = `${e.target.value}px`;
      }
    });

    this.optionsEl.addEventListener('change', (e) => {
      if (e.target.matches('[data-role="active-nation-select"]')) {
        this.actions.setActiveNation(e.target.value);
      }
    });
  }

  render() {
    const { ui, nations, config, map } = this.store.state;

    this.toolbarEl.querySelectorAll('[data-tool]').forEach((btn) => {
      const id = btn.dataset.tool;
      const isActive = id === 'nations' ? ui.nationsPanelOpen : ui.activeTool === id;
      btn.classList.toggle('is-active', isActive);
      const unavailable =
        (id === 'terrain' && map.kind !== 'terrain') ||
        (id === 'metro' && map.kind !== 'metro' && map.kind !== 'space');
      btn.style.opacity = unavailable ? '0.38' : '';
    });

    if (ui.nationsPanelOpen) {
      this.optionsEl.classList.add('hidden');
      return;
    }

    const html = this.buildOptionsHtml(ui, nations, config, map);
    if (!html) {
      this.optionsEl.classList.add('hidden');
      this.optionsEl.innerHTML = '';
      return;
    }

    this.optionsEl.classList.remove('hidden');
    this.optionsEl.innerHTML = html;
  }

  buildNationSelectHtml(nations, activeNationId) {
    const list = Object.values(nations);
    if (list.length === 0) return `<span style="color:var(--text-muted)">Нет держав (N)</span>`;
    const activeColor = nations[activeNationId]?.color || '#64748b';
    return `
      <span class="nation-swatch" style="background:${activeColor}"></span>
      <select class="select" style="width:170px;height:28px;padding:2px 6px" data-role="active-nation-select">
        ${list.map((n) => `<option value="${n.id}" ${n.id === activeNationId ? 'selected' : ''}>${escapeHtml(n.name)}</option>`).join('')}
      </select>
    `;
  }

  buildOptionsHtml(ui, nations, config, map) {
    if (ui.activeTool === 'brush' || ui.activeTool === 'eraser') {
      const bCfg = config.brush;
      const nationBlock =
        ui.activeTool === 'brush'
          ? `${this.buildNationSelectHtml(nations, ui.activeNationId)}<span class="divider-v"></span>`
          : `<span style="color:var(--text-secondary)">Ластик (нейтральные зоны)</span><span class="divider-v"></span>`;

      const radiusBlock =
        ui.brushMode === 'radius'
          ? `
            <input type="range" data-role="brush-radius" min="${bCfg.minRadiusWorld}" max="${bCfg.maxRadiusWorld}" step="${bCfg.stepRadiusWorld}" value="${ui.brushRadiusWorld}" style="width:96px" />
            <span data-role="brush-radius-val" style="font-family:var(--font-mono);font-size:11px;color:var(--text-secondary)">${ui.brushRadiusWorld}px</span>
          `
          : '';

      return `
        ${nationBlock}
        <div class="segmented">
          <button class="segmented__btn ${ui.brushMode === 'single' ? 'is-active' : ''}" data-brush-mode="single">${map.kind === 'metro' ? '1 узел' : '1 пров.'}</button>
          <button class="segmented__btn ${ui.brushMode === 'radius' ? 'is-active' : ''}" data-brush-mode="radius">Радиус</button>
        </div>
        ${radiusBlock}
        <span style="font-size:11px;color:var(--text-muted)">Alt+ЛКМ — пипетка</span>
      `;
    }

    if (ui.activeTool === 'legion') {
      return `
        <span style="color:var(--text-secondary)">Новый отряд:</span>
        ${this.buildNationSelectHtml(nations, ui.activeNationId)}
        <span style="font-size:11px;color:var(--text-muted)">${map.kind === 'metro' ? 'Клик по станции или перегону' : 'Клик по провинции'}</span>
      `;
    }

    if (ui.activeTool === 'marker') {
      const types = Object.entries(config.markers.types);
      return `
        <span style="color:var(--text-secondary)">Маркер:</span>
        <div class="segmented">
          ${types.map(([id, info]) => `<button class="segmented__btn ${ui.activeMarkerType === id ? 'is-active' : ''}" data-marker-type="${id}">${info.symbol} ${info.label}</button>`).join('')}
        </div>
      `;
    }

    // В режиме Метро показываем быстрый переключатель «Схема (45°/90°) / Поверхность и Город»
    if (map.kind === 'metro' && ui.activeTool === 'select') {
      return `
        <span style="color:var(--text-secondary);font-size:11px">Вид Метро:</span>
        <div class="segmented">
          ${config.metro.views
            .map(
              (v) => `<button class="segmented__btn ${ui.metroView === v.id ? 'is-active' : ''}" data-quick-metro-view="${v.id}">${v.label}</button>`
            )
            .join('')}
        </div>
      `;
    }

    return '';
  }
}
