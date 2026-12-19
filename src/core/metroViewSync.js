/**
 * Синхронизация координат станций Метро между видами «Схема (45°/90°)» и «Поверхность и Город»:
 * перестраивает полигоны станций и переносит привязанные маркеры. Выделено из Store.
 */
export function buildStationPolygon(cx, cy, radius = 18) {
  const poly = [];
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    poly.push({
      x: Math.round((cx + Math.cos(a) * radius) * 10) / 10,
      y: Math.round((cy + Math.sin(a) * radius) * 10) / 10,
    });
  }
  return {
    polygon: poly,
    bbox: { minX: cx - radius, minY: cy - radius, maxX: cx + radius, maxY: cy + radius },
  };
}

export function syncMetroViewCoordinates(store, view) {
  const state = store.state;
  if (state.map.kind !== 'metro') return;
  const isSurface = view === 'surface';
  state.ui.metroView = isSurface ? 'surface' : 'schema';

  const byId = new Map();
  for (const st of state.map.provinces) {
    const x = (isSurface ? st.worldX : st.schemaX) ?? st.center.x;
    const y = (isSurface ? st.worldY : st.schemaY) ?? st.center.y;
    st.center = { x, y };
    const geom = buildStationPolygon(x, y, st.isHub ? 22 : 18);
    st.polygon = geom.polygon;
    st.bbox = geom.bbox;
    byId.set(st.id, st);
  }

  const turn = store.getCurrentTurn();
  if (turn) {
    for (const m of turn.markers) {
      if (m.provinceId && byId.has(m.provinceId)) {
        const st = byId.get(m.provinceId);
        m.x = st.center.x;
        m.y = st.center.y - 18;
      }
    }
  }

  store.emit('map', { reason: 'metro-view-changed' });
  store.emit('ui', { reason: 'metro-view-changed' });
}
