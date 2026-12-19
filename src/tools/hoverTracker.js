import { findCityAt, findMarkerAt } from '../core/spatial.js';

/**
 * Отслеживание наведения мыши: подсветка провинций/перегонов и
 * всплывающие подсказки маркеров и городов. Выделено из InputController.
 */
export function updateHoverState(store, e, world, province, tunnel, turn) {
  const s = store.state;
  const nextHoverProv = province ? province.id : null;
  const nextHoverTun = tunnel ? tunnel.id : null;
  const hoveredMarker = findMarkerAt(turn.markers, world.x, world.y, s.ui.camera.zoom, s.config.markers);
  const hoveredCity = hoveredMarker
    ? null
    : findCityAt(turn.cities || [], world.x, world.y, s.ui.camera.zoom, s.config.cities);

  const nextHoverEntity = hoveredMarker
    ? { type: 'marker', id: hoveredMarker.id, screenX: e.clientX, screenY: e.clientY }
    : hoveredCity
    ? { type: 'city', id: hoveredCity.id, screenX: e.clientX, screenY: e.clientY }
    : null;

  if (s.ui.hoverProvinceId !== nextHoverProv || s.ui.hoverTunnelId !== nextHoverTun) {
    s.ui.hoverProvinceId = nextHoverProv;
    s.ui.hoverTunnelId = nextHoverTun;
    s.runtime.dirtyCanvas = true;
  }

  const prevId = s.ui.hoverEntity?.id || null;
  const nextId = nextHoverEntity?.id || null;
  s.ui.hoverEntity = nextHoverEntity;
  if (prevId !== nextId || nextHoverEntity) {
    store.emit('hover', nextHoverEntity);
    if (prevId !== nextId) s.runtime.dirtyCanvas = true;
  }
}
