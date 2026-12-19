/**
 * Обработчики кликов правого инспектора:
 * Ландшафт (T), конструкторы Метро/Космоса (R), станции, перегоны, системы,
 * города, торговые пути, легионы, маркеры и фокус на державе.
 * Функция получает экземпляр InspectorUI (container, store, history, actions, metroActions, spaceActions).
 */
export function handleInspectorClick(inspector, e) {
  const { store, history, actions, metroActions, spaceActions, container } = inspector;
  const ui = store.state.ui;
  const hit = (sel) => e.target.closest(sel);

  if (hit('[data-action="exit-terrain-tool"]') || hit('[data-action="exit-metro-tool"]')) {
    actions.setActiveTool('select');
    return;
  }

  const tfMode = hit('[data-terraform-mode]');
  if (tfMode) {
    ui.terraformMode = tfMode.dataset.terraformMode;
    store.emit('ui', { reason: 'terraform-mode-changed' });
    return;
  }

  const tfSize = hit('[data-terraform-size]');
  if (tfSize) {
    ui.terraformBrushSize = Number(tfSize.dataset.terraformSize);
    store.emit('ui', { reason: 'terraform-size-changed' });
    return;
  }

  const tfBiome = hit('[data-terraform-biome]');
  if (tfBiome) {
    ui.terraformBiome = tfBiome.dataset.terraformBiome;
    store.emit('ui', { reason: 'terraform-biome-changed' });
    return;
  }

  const spaceMode = hit('[data-space-tool-mode]');
  if (spaceMode) {
    ui.spaceToolMode = spaceMode.dataset.spaceToolMode;
    ui.spaceLinkFromSystemId = null;
    store.emit('ui', { reason: 'space-mode-changed' });
    return;
  }

  const delSystem = hit('[data-action="delete-space-system"]');
  if (delSystem && spaceActions) {
    spaceActions.deleteSystem(delSystem.dataset.id);
    return;
  }

  const metroView = hit('[data-metro-view]');
  if (metroView) {
    store.syncMetroViewCoordinates(metroView.dataset.metroView);
    return;
  }

  const metroMode = hit('[data-metro-mode]');
  if (metroMode) {
    ui.metroToolMode = metroMode.dataset.metroMode;
    ui.metroLinkFromStationId = null;
    store.emit('ui', { reason: 'metro-mode-changed' });
    return;
  }

  const toggleDoors = hit('[data-action="toggle-station-doors"]');
  if (toggleDoors) {
    const st = store.getProvinceById(toggleDoors.dataset.stationId);
    if (st && metroActions) metroActions.toggleHermeticDoors(st);
    return;
  }

  const toggleExit = hit('[data-action="toggle-surface-exit"]');
  if (toggleExit) {
    const st = store.getProvinceById(toggleExit.dataset.stationId);
    if (st) {
      st.hasSurfaceExit = !st.hasSurfaceExit;
      store.state.runtime.terrainVersion += 1;
      history.commit();
      store.emit('map', { reason: 'metro-exit-toggled' });
      inspector.render(true);
    }
    return;
  }

  const delStation = hit('[data-action="delete-metro-station"]');
  if (delStation && metroActions) {
    metroActions.deleteStation(delStation.dataset.id);
    return;
  }

  const delTunnel = hit('[data-action="delete-metro-tunnel"]');
  if (delTunnel && metroActions) {
    metroActions.deleteTunnel(delTunnel.dataset.id);
    return;
  }

  const placeTunSquad = hit('[data-action="place-tunnel-squad"]');
  if (placeTunSquad && metroActions) {
    const tun = store.getMetroTunnelById(placeTunSquad.dataset.tunnelId);
    if (tun) metroActions.placeSquadOnTunnel(tun);
    return;
  }

  if (hit('[data-action="close-inspector"]')) {
    if (ui.focusNationId && inspector.getActiveTarget()?.type === 'nation') actions.exitFocus();
    else actions.selectEntity(null);
    return;
  }

  const focusBtn = hit('[data-action="focus-nation"]');
  if (focusBtn) {
    actions.focusOnNation(focusBtn.dataset.nationId);
    return;
  }

  const foundCity = hit('[data-action="found-city"]');
  if (foundCity) {
    actions.foundCityInProvince(foundCity.dataset.provinceId);
    return;
  }

  const openCity = hit('[data-action="open-city"]');
  if (openCity) {
    actions.selectEntity({ type: 'city', id: openCity.dataset.cityId });
    return;
  }

  const delCity = hit('[data-action="delete-city"]');
  if (delCity) {
    actions.deleteCity(delCity.dataset.id);
    return;
  }

  const toggleBld = hit('[data-action="toggle-building"]');
  if (toggleBld) {
    actions.toggleCityBuilding(toggleBld.dataset.cityId, toggleBld.dataset.tag);
    inspector.render(true);
    return;
  }

  const addCustomBld = hit('[data-action="add-custom-building"]');
  if (addCustomBld) {
    const input = container.querySelector('[data-role="custom-building-input"]');
    if (input && input.value.trim()) {
      actions.toggleCityBuilding(addCustomBld.dataset.cityId, input.value.trim());
      inspector.render(true);
    }
    return;
  }

  const startTrade = hit('[data-action="start-trade-link"]');
  if (startTrade) {
    actions.startLinkingTradeRoute(startTrade.dataset.cityId);
    inspector.render(true);
    return;
  }

  const connectTrade = hit('[data-action="connect-trade-select"]');
  if (connectTrade) {
    const sel = container.querySelector('[data-role="trade-target-select"]');
    if (sel && sel.value) {
      actions.connectTradeRoute(connectTrade.dataset.cityId, sel.value);
      inspector.render(true);
    }
    return;
  }

  const delRoute = hit('[data-action="delete-trade-route"]');
  if (delRoute) {
    actions.deleteTradeRoute(delRoute.dataset.routeId);
    inspector.render(true);
    return;
  }

  const delLegion = hit('[data-action="delete-legion"]');
  if (delLegion) {
    actions.deleteLegion(delLegion.dataset.id);
    return;
  }

  const delMarker = hit('[data-action="delete-marker"]');
  if (delMarker) actions.deleteMarker(delMarker.dataset.id);
}
