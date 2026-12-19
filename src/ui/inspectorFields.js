/**
 * Обработчики полей ввода правого инспектора (input / change):
 * селекторы конструкторов, параметры рендера, перегоны, города, провинции/системы/станции,
 * легионы, маркеры и державы. Получает экземпляр InspectorUI.
 */
export function handleInspectorField(inspector, e, commit) {
  const { store, history, container } = inspector;
  const s = store.state;

  if (e.target.matches('[data-role="metro-line-select"]')) {
    s.ui.metroSelectedLineId = e.target.value;
    return;
  }
  if (e.target.matches('[data-role="metro-tunnel-type"]')) {
    s.ui.metroNewTunnelType = e.target.value;
    return;
  }
  if (e.target.matches('[data-role="space-star-class"]')) {
    s.ui.spaceNewStarClass = e.target.value;
    return;
  }

  const field = e.target.dataset.field;
  if (!field) return;

  const target = inspector.getActiveTarget();
  if (!target) return;

  const turn = store.getCurrentTurn();
  const val = e.target.value;

  if (field === 'cfg.provinceBorderWidth' || field === 'cfg.oceanGridStep') {
    const key = field.split('.')[1];
    s.config.render[key] = Number(val);
    s.runtime.terrainVersion += 1;
    s.runtime.dirtyCanvas = true;
    const out = container.querySelector(`[data-out="${field}"]`);
    if (out) out.textContent = val;
    return;
  }

  if (target.type === 'tunnel') {
    const tun = store.getMetroTunnelById(target.id);
    if (!tun || !turn) return;
    if (field === 'owner') {
      if (val) turn.owners[tun.id] = val;
      else delete turn.owners[tun.id];
    } else if (field === 'tunnelType') {
      tun.type = val;
      s.runtime.terrainVersion += 1;
    }
    s.runtime.dirtyCanvas = true;
    if (commit) {
      history.commit();
      store.emit('map', { reason: 'metro-tunnel-updated' });
      inspector.render(true);
    }
    return;
  }

  if (target.type === 'city') {
    const city = store.getCityById(target.id);
    if (!city) return;
    if (field === 'population' || field === 'fortification') {
      city[field] = Math.max(0, Number(val) || 0);
      const out = container.querySelector(`[data-out="${field}"]`);
      if (out) out.textContent = String(city[field]);
    } else {
      city[field] = val;
    }
    s.runtime.dirtyCanvas = true;
    if (commit) {
      history.commit();
      store.emit('map', { reason: 'city-updated' });
      if (field === 'type' || field === 'status') inspector.render(true);
    }
    return;
  }

  if (target.type === 'province') {
    const prov = store.getProvinceById(target.id);
    if (!prov || !turn) return;
    if (field === 'owner') {
      if (val) turn.owners[prov.id] = val;
      else delete turn.owners[prov.id];
    } else if (field === 'terrain') {
      prov.terrain = val;
      prov.biome = val;
      if (prov.chunkKey) store.bumpChunkRevision(prov.chunkKey);
      else s.runtime.terrainVersion += 1;
    } else if (field === 'starClass') {
      prov.starClass = val;
      prov.terrain = val;
    } else if (field === 'population') {
      prov.population = Math.max(0, Number(val) || 0);
    } else if (field === 'name' || field === 'notes' || field === 'status') {
      prov[field] = val;
    }
    s.runtime.dirtyCanvas = true;
    if (commit) {
      history.commit();
      store.emit('map', { reason: 'province-updated' });
      if (['owner', 'terrain', 'starClass', 'status'].includes(field)) inspector.render(true);
    }
    return;
  }

  if (target.type === 'legion') {
    const leg = turn?.legions.find((l) => l.id === target.id);
    if (!leg) return;
    leg[field] = field === 'manpower' ? Math.max(0, Number(val) || 0) : val;
    s.runtime.dirtyCanvas = true;
    if (commit) {
      history.commit();
      store.emit('map', { reason: 'legion-updated' });
      if (field === 'nationId') inspector.render(true);
    }
    return;
  }

  if (target.type === 'marker') {
    const mrk = turn?.markers.find((m) => m.id === target.id);
    if (!mrk) return;
    mrk[field] = val;
    s.runtime.dirtyCanvas = true;
    if (commit) {
      history.commit();
      store.emit('map', { reason: 'marker-updated' });
    }
    return;
  }

  if (target.type === 'nation') {
    const nation = store.getNationById(target.id);
    if (!nation) return;
    nation[field] = val;
    if (field === 'color') {
      const banner = container.querySelector('.nation-banner');
      if (banner) banner.style.background = val;
    }
    s.runtime.dirtyCanvas = true;
    if (commit) {
      history.commit();
      store.emit('map', { reason: 'nation-updated' });
      store.emit('ui', { reason: 'nation-updated' });
    }
  }
}
