import {
  buildLegionHtml,
  buildMarkerHtml,
  buildNationHtml,
  buildProvinceHtml,
} from './inspectorTemplates.js';
import { buildCityHtml, buildTerraformHtml } from './cityCardTemplate.js';
import {
  buildMetroEditorHtml,
  buildMetroStationHtml,
  buildMetroTunnelHtml,
} from './metroCardTemplate.js';
import { buildSpaceEditorHtml } from './spaceEditorTemplate.js';
import { handleInspectorClick } from './inspectorEvents.js';
import { handleInspectorField } from './inspectorFields.js';

/**
 * Контроллер правой контекстной панели инспектора:
 * выбор активной цели и рендер карточек (Ландшафт T, конструкторы R для Космоса/Метро,
 * Станция, Перегон, Город, Провинция/Система, Легион, Маркер, Держава).
 * Обработчики событий вынесены в inspectorEvents.js и inspectorFields.js.
 */
export class InspectorUI {
  constructor({ container, store, history, actions, metroActions, spaceActions }) {
    this.container = container;
    this.store = store;
    this.history = history;
    this.actions = actions;
    this.metroActions = metroActions;
    this.spaceActions = spaceActions;
    this.lastRenderKey = '';

    this.container.addEventListener('click', (e) => handleInspectorClick(this, e));
    this.container.addEventListener('input', (e) => handleInspectorField(this, e, false));
    this.container.addEventListener('change', (e) => handleInspectorField(this, e, true));
    this.render(true);

    this.store.subscribe('ui', () => this.render(false));
    this.store.subscribe('map', () => this.onMapUpdated());
    this.store.subscribe('all', () => this.render(true));
  }

  getActiveTarget() {
    const { ui } = this.store.state;
    if (ui.generatorPanelOpen) return null;
    if (ui.activeTool === 'terrain') return { type: 'terrain', id: 'tool' };
    if (ui.activeTool === 'metro') return { type: 'metro_tool', id: 'tool' };
    if (ui.selection) return ui.selection;
    if (ui.focusNationId) return { type: 'nation', id: ui.focusNationId };
    return null;
  }

  onMapUpdated() {
    if (this.container.contains(document.activeElement)) {
      this.syncNationStatsOnly();
      return;
    }
    this.render(true);
  }

  syncNationStatsOnly() {
    const target = this.getActiveTarget();
    if (!target || target.type !== 'nation') return;
    const stats = this.store.getNationStats(target.id);
    const provEl = this.container.querySelector('[data-stat="provinces"]');
    const armyEl = this.container.querySelector('[data-stat="army"]');
    if (provEl) provEl.textContent = String(stats.provinceCount);
    if (armyEl) armyEl.textContent = `${stats.totalArmy.toLocaleString('ru-RU')} чел.`;
  }

  buildRenderKey(target) {
    const s = this.store.state;
    let extra = `:${s.ui.linkingTradeFromCityId || ''}`;
    if (target.type === 'terrain') {
      extra = `:${s.ui.terraformMode}:${s.ui.terraformBrushSize}:${s.ui.terraformBiome}`;
    } else if (target.type === 'metro_tool') {
      extra =
        s.map.kind === 'space'
          ? `:space:${s.ui.spaceToolMode}:${s.ui.spaceNewStarClass}:${s.ui.spaceLinkFromSystemId || ''}`
          : `:metro:${s.ui.metroToolMode}:${s.ui.metroView}:${s.ui.metroLinkFromStationId || ''}`;
    }
    return `${target.type}:${target.id}:${s.ui.uiLevel}:${s.currentTurnIndex}:${s.ui.focusNationId || ''}${extra}`;
  }

  buildHtml(target) {
    const s = this.store.state;
    const isPro = s.ui.uiLevel === 'pro';
    switch (target.type) {
      case 'terrain':
        return buildTerraformHtml(this.store);
      case 'metro_tool':
        return s.map.kind === 'space' ? buildSpaceEditorHtml(this.store) : buildMetroEditorHtml(this.store);
      case 'tunnel':
        return buildMetroTunnelHtml(this.store, target.id, isPro);
      case 'city':
        return buildCityHtml(this.store, target.id, isPro);
      case 'province':
        return s.map.kind === 'metro'
          ? buildMetroStationHtml(this.store, target.id, isPro)
          : buildProvinceHtml(this.store, target.id, isPro);
      case 'legion':
        return buildLegionHtml(this.store, target.id, isPro);
      case 'marker':
        return buildMarkerHtml(this.store, target.id, isPro);
      case 'nation':
        return buildNationHtml(this.store, target.id, isPro);
      default:
        return '';
    }
  }

  render(force) {
    const target = this.getActiveTarget();
    if (!target) {
      this.container.classList.add('hidden');
      this.lastRenderKey = '';
      return;
    }

    const renderKey = this.buildRenderKey(target);
    if (!force && renderKey === this.lastRenderKey) return;
    this.lastRenderKey = renderKey;

    const html = this.buildHtml(target);
    if (!html) {
      this.container.classList.add('hidden');
      this.lastRenderKey = '';
      return;
    }

    this.container.innerHTML = html;
    this.container.classList.remove('hidden');
  }
}
