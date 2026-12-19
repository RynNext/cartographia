import { computeTradeRoutePath, findPortPlacement } from '../core/roadPathfinder.js';

/**
 * Операции управления городами и извилистыми торговыми маршрутами.
 * При основании порта привязывает его к устью реки / морскому берегу;
 * при прокладке маршрута вычисляет обход морей и гор через A* (roadPathfinder).
 */
function createId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export class CityActions {
  constructor({ store, history, notify, selectEntity }) {
    this.store = store;
    this.history = history;
    this.notify = notify || (() => {});
    this.selectEntity = selectEntity;
  }

  foundCityInProvince(provinceId) {
    const prov = this.store.getProvinceById(provinceId);
    const turn = this.store.getCurrentTurn();
    if (!prov || !turn) return null;
    if (!turn.cities) turn.cities = [];

    const existing = turn.cities.find((c) => c.provinceId === prov.id);
    if (existing) {
      this.selectEntity({ type: 'city', id: existing.id });
      return existing;
    }

    const type = prov.isCoastal ? 'port' : 'city';
    const pos =
      type === 'port'
        ? findPortPlacement(prov, this.store.state.map.rivers)
        : { x: prov.center.x, y: prov.center.y, waterAngle: 0 };

    const city = {
      id: createId('city'),
      provinceId: prov.id,
      name: prov.name,
      type,
      population: this.store.state.config.cities.defaultPopulation,
      fortification: 1,
      status: 'normal',
      buildings: type === 'port' ? ['Верфь'] : ['Рынок'],
      x: pos.x,
      y: pos.y,
      waterAngle: pos.waterAngle,
    };

    turn.cities.push(city);
    this.store.state.ui.selection = { type: 'city', id: city.id };
    this.history.commit();
    this.store.emit('map', { reason: 'city-created' });
    this.store.emit('ui', { reason: 'selection-changed' });
    this.notify(`Основан ${type === 'port' ? 'порт' : 'город'} «${city.name}»`);
    return city;
  }

  deleteCity(cityId) {
    const turn = this.store.getCurrentTurn();
    if (!turn?.cities) return false;
    const idx = turn.cities.findIndex((c) => c.id === cityId);
    if (idx < 0) return false;

    turn.cities.splice(idx, 1);
    turn.tradeRoutes = (turn.tradeRoutes || []).filter(
      (r) => r.fromCityId !== cityId && r.toCityId !== cityId
    );
    if (this.store.state.ui.selection?.id === cityId) this.store.state.ui.selection = null;
    this.history.commit();
    this.store.emit('map', { reason: 'city-deleted' });
    this.store.emit('ui', { reason: 'selection-changed' });
    return true;
  }

  toggleCityBuilding(cityId, tag) {
    const city = this.store.getCityById(cityId);
    const clean = (tag || '').trim();
    if (!city || !clean) return false;
    if (!Array.isArray(city.buildings)) city.buildings = [];

    const idx = city.buildings.indexOf(clean);
    if (idx >= 0) city.buildings.splice(idx, 1);
    else city.buildings.push(clean);

    this.history.commit();
    this.store.emit('ui', { reason: 'city-updated' });
    return true;
  }

  startLinkingTradeRoute(cityId) {
    const city = this.store.getCityById(cityId);
    if (!city) return;
    this.store.state.ui.linkingTradeFromCityId = cityId;
    this.store.emit('ui', { reason: 'trade-link-started' });
    this.notify(`Кликните по второму городу для пути из «${city.name}» (Esc — отмена)`);
  }

  connectTradeRoute(fromCityId, toCityId) {
    const turn = this.store.getCurrentTurn();
    if (!turn || !fromCityId || !toCityId || fromCityId === toCityId) return false;
    if (!turn.tradeRoutes) turn.tradeRoutes = [];

    const exists = turn.tradeRoutes.some(
      (r) =>
        (r.fromCityId === fromCityId && r.toCityId === toCityId) ||
        (r.fromCityId === toCityId && r.toCityId === fromCityId)
    );
    this.store.state.ui.linkingTradeFromCityId = null;
    if (exists) {
      this.notify('Торговый путь между этими городами уже существует.');
      this.store.emit('ui', { reason: 'trade-link-cancelled' });
      return false;
    }

    const fromCity = this.store.getCityById(fromCityId);
    const toCity = this.store.getCityById(toCityId);
    const { map } = this.store.state;
    const computed = computeTradeRoutePath(fromCity, toCity, map.provinces, map.waterCells);
    if (!computed || !computed.points || computed.points.length < 2) {
      this.notify('Путь невозможен: города разделены морем и не имеют выхода к общей акватории.');
      this.store.emit('ui', { reason: 'trade-link-cancelled' });
      return false;
    }

    turn.tradeRoutes.push({
      id: createId('tr'),
      fromCityId,
      toCityId,
      kind: computed.kind,
      points: computed.points,
    });
    this.history.commit();
    this.store.emit('map', { reason: 'trade-route-created' });
    this.store.emit('ui', { reason: 'trade-route-created' });
    this.notify(computed.kind === 'sea' ? 'Морской торговый путь проложен.' : 'Сухопутный тракт проложен.');
    return true;
  }

  deleteTradeRoute(routeId) {
    const turn = this.store.getCurrentTurn();
    if (!turn?.tradeRoutes) return false;
    const idx = turn.tradeRoutes.findIndex((r) => r.id === routeId);
    if (idx < 0) return false;

    turn.tradeRoutes.splice(idx, 1);
    this.history.commit();
    this.store.emit('map', { reason: 'trade-route-deleted' });
    this.store.emit('ui', { reason: 'trade-route-deleted' });
    return true;
  }
}
