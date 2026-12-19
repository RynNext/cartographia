import {
  computeProvincesBounds,
  getNationProvinces,
  getProvincesInBrush,
} from '../core/spatial.js';
import { CityActions } from './cityActions.js';
import { UnitActions } from './unitActions.js';

/**
 * Бизнес-логика инструментов мастера игры (фасад):
 * выбор инструмента, кисть, ластик, пипетка, державы и фокус.
 * Делегирует города/торговлю в CityActions, легионы/маркеры — в UnitActions.
 */
function createId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export class ToolActions {
  constructor({ store, history, camera, renderer, notify }) {
    this.store = store;
    this.history = history;
    this.camera = camera;
    this.renderer = renderer;
    this.notify = notify || (() => {});
    this.cities = new CityActions({
      store,
      history,
      notify: this.notify,
      selectEntity: (sel) => this.selectEntity(sel),
    });
    this.units = new UnitActions({ store, history, notify: this.notify });
  }

  setActiveTool(toolId) {
    const { ui, map } = this.store.state;
    if (toolId === 'nations') {
      ui.nationsPanelOpen = !ui.nationsPanelOpen;
      this.store.emit('ui', { reason: 'nations-panel-toggled' });
      return;
    }

    if (toolId === 'terrain' && map.kind !== 'terrain') {
      this.notify('Инструмент «Ландшафт (T)» доступен для фэнтези-карт.');
      return;
    }

    if (toolId === 'metro' && map.kind !== 'metro' && map.kind !== 'space') {
      this.notify('Конструктор сети (R) доступен в режимах Космос и Метро.');
      return;
    }

    ui.activeTool = toolId;
    ui.linkingTradeFromCityId = null;
    ui.metroLinkFromStationId = null;
    ui.spaceLinkFromSystemId = null;
    if (toolId === 'terrain') {
      ui.generatorPanelOpen = false;
      ui.selection = null;
      if (ui.mapMode !== 'physical') {
        ui.mapMode = 'physical';
        ui.physicalLayer = 'biomes';
      }
    } else if (toolId === 'metro') {
      ui.generatorPanelOpen = false;
      ui.selection = null;
    }
    if (toolId !== 'select') {
      ui.draggingLegionId = null;
      ui.dragWorldPos = null;
    }
    this.store.emit('ui', { reason: 'tool-changed' });
  }

  setActiveNation(nationId) {
    if (!this.store.state.nations[nationId]) return;
    this.store.state.ui.activeNationId = nationId;
    this.store.emit('ui', { reason: 'active-nation-changed' });
  }

  selectEntity(selection) {
    this.store.state.ui.selection = selection;
    this.store.emit('ui', { reason: 'selection-changed' });
  }

  paintAtProvince(originProvince, isEraser = false) {
    if (!originProvince) return false;
    const { map, ui } = this.store.state;
    const turn = this.store.getCurrentTurn();
    if (!turn) return false;

    const targetNationId = isEraser ? null : ui.activeNationId;
    if (!isEraser && !targetNationId) {
      this.notify('Сначала выберите или создайте державу (N).');
      return false;
    }

    const targets = getProvincesInBrush(map.provinces, originProvince, ui.brushMode, ui.brushRadiusWorld);

    let changed = false;
    for (const prov of targets) {
      const currentOwner = turn.owners[prov.id] || null;
      if (currentOwner !== targetNationId) {
        if (targetNationId) turn.owners[prov.id] = targetNationId;
        else delete turn.owners[prov.id];
        changed = true;
      }
    }

    if (changed) this.store.emit('map', { reason: 'provinces-painted' });
    return changed;
  }

  pickNationFromProvince(province) {
    if (!province) return false;
    const ownerId = this.store.getProvinceOwnerId(province.id);
    if (!ownerId || !this.store.state.nations[ownerId]) {
      this.notify('Территория нейтральна — пипетке нечего выбрать.');
      return false;
    }
    this.store.state.ui.activeNationId = ownerId;
    this.store.emit('ui', { reason: 'eyedropper' });
    this.notify(`Активная держава: ${this.store.state.nations[ownerId].name}`);
    return true;
  }

  // Делегаты легионов и маркеров
  placeLegionAt(province) { return this.units.placeLegionAt(province); }
  moveLegionToProvince(legionId, target) { return this.units.moveLegionToProvince(legionId, target); }
  deleteLegion(legionId) { return this.units.deleteLegion(legionId); }
  placeMarkerAt(worldPos, province) { return this.units.placeMarkerAt(worldPos, province); }
  deleteMarker(markerId) { return this.units.deleteMarker(markerId); }

  // Делегаты городов и торговых путей
  foundCityInProvince(provinceId) { return this.cities.foundCityInProvince(provinceId); }
  deleteCity(cityId) { return this.cities.deleteCity(cityId); }
  toggleCityBuilding(cityId, tag) { return this.cities.toggleCityBuilding(cityId, tag); }
  startLinkingTradeRoute(cityId) { return this.cities.startLinkingTradeRoute(cityId); }
  connectTradeRoute(fromCityId, toCityId) { return this.cities.connectTradeRoute(fromCityId, toCityId); }
  deleteTradeRoute(routeId) { return this.cities.deleteTradeRoute(routeId); }

  createNation({ name, color, rulerName, rulerTitle, description }) {
    const trimmed = (name || '').trim();
    if (!trimmed) {
      this.notify('Введите название державы.');
      return null;
    }

    const nation = {
      id: createId('nat'),
      name: trimmed,
      color: color || '#e67e22',
      rulerName: (rulerName || '').trim() || 'Неизвестный правитель',
      rulerTitle: (rulerTitle || '').trim() || 'Правитель',
      description: (description || '').trim(),
    };

    this.store.state.nations[nation.id] = nation;
    this.store.state.ui.activeNationId = nation.id;
    this.history.commit();
    this.store.emit('map', { reason: 'nation-created' });
    this.store.emit('ui', { reason: 'nation-created' });
    this.notify(`Создана держава «${nation.name}»`);
    return nation;
  }

  focusOnNation(nationId) {
    const nation = this.store.getNationById(nationId);
    const turn = this.store.getCurrentTurn();
    if (!nation || !turn) return false;

    const { map, ui, config } = this.store.state;
    const focusSet = [...getNationProvinces(map.provinces, turn.owners, nationId)];

    if (map.kind === 'metro' && map.metro?.tunnels) {
      const seen = new Set(focusSet.map((p) => p.id));
      for (const tun of map.metro.tunnels) {
        if (turn.owners[tun.id] !== nationId) continue;
        for (const stId of [tun.fromId, tun.toId]) {
          const st = this.store.getProvinceById(stId);
          if (st && !seen.has(st.id)) {
            focusSet.push(st);
            seen.add(st.id);
          }
        }
      }
    }

    if (focusSet.length === 0) {
      this.notify(`У державы «${nation.name}» пока нет территорий на карте.`);
      return false;
    }

    const bounds = computeProvincesBounds(focusSet);
    ui.focusNationId = nationId;
    ui.selection = { type: 'nation', id: nationId };
    ui.nationsPanelOpen = false;

    this.camera.flyToBounds(bounds, this.renderer.width, this.renderer.height, config.camera.focusPaddingFactor);
    this.store.emit('ui', { reason: 'focus-entered' });
    return true;
  }

  exitFocus() {
    const { ui } = this.store.state;
    if (!ui.focusNationId) return false;
    ui.focusNationId = null;
    if (ui.selection?.type === 'nation') ui.selection = null;
    this.store.emit('ui', { reason: 'focus-exited' });
    return true;
  }
}
