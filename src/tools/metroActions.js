/**
 * Инструмент редактирования графа «Рельсы / Туннели (R)» и операции над перегонами Метро:
 * добавление станций, прокладка перегонов (обычный/Метро-2/обвал/выход), гермоворота,
 * покраска, пипетка и блокпосты (отряды) прямо на перегонах.
 */

function createId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
}

function buildStationGeom(cx, cy, r = 18) {
  const poly = [];
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    poly.push({ x: Math.round((cx + Math.cos(a) * r) * 10) / 10, y: Math.round((cy + Math.sin(a) * r) * 10) / 10 });
  }
  return { polygon: poly, bbox: { minX: cx - r, minY: cy - r, maxX: cx + r, maxY: cy + r } };
}

export class MetroActions {
  constructor({ store, history, notify }) {
    this.store = store;
    this.history = history;
    this.notify = notify || (() => {});
  }

  getSelectedLine() {
    const { map, ui, config } = this.store.state;
    const lines = map.metro?.lines || [];
    return lines.find((l) => l.id === ui.metroSelectedLineId) || lines[0] || {
      id: 'line_rad_1',
      name: 'Ветка 1',
      color: config.metro.linePalette[0].color,
    };
  }

  addStationAt(worldPos) {
    const s = this.store.state;
    const line = this.getSelectedLine();
    const isSchema = s.ui.metroView === 'schema';
    const sx = isSchema ? Math.round(worldPos.x / 20) * 20 : Math.round(worldPos.x);
    const sy = isSchema ? Math.round(worldPos.y / 20) * 20 : Math.round(worldPos.y);
    const geom = buildStationGeom(sx, sy, 18);

    const st = {
      id: createId('st'), entityKind: 'station', name: `Станция-${s.map.provinces.length + 1}`,
      schemaX: sx, schemaY: sy, worldX: sx, worldY: sy, center: { x: sx, y: sy },
      polygon: geom.polygon, bbox: geom.bbox, lineIds: [line.id], lineColor: line.color,
      isHub: false, isDepot: false, isSecret: Boolean(line.isSecret), hasSurfaceExit: false,
      status: 'inhabited', population: 1200, hermeticDoors: 'open', notes: '', neighbors: [], edges: [],
    };

    s.map.provinces.push(st);
    s.runtime.terrainVersion += 1;
    this.history.commit();
    this.store.emit('map', { reason: 'metro-station-added' });
    this.notify(`Добавлена станция «${st.name}»`);
    return st;
  }

  connectStations(stationAId, stationBId) {
    if (!stationAId || !stationBId || stationAId === stationBId) return null;
    const s = this.store.state;
    const a = this.store.getProvinceById(stationAId);
    const b = this.store.getProvinceById(stationBId);
    if (!a || !b) return null;

    const tunnels = s.map.metro.tunnels;
    const exists = tunnels.some(
      (t) => (t.fromId === stationAId && t.toId === stationBId) || (t.fromId === stationBId && t.toId === stationAId)
    );
    if (exists) {
      s.ui.metroLinkFromStationId = null;
      this.store.emit('ui', { reason: 'metro-link-cancelled' });
      this.notify('Перегон между этими станциями уже существует.');
      return null;
    }

    const line = this.getSelectedLine();
    const type = s.ui.metroNewTunnelType || 'normal';
    const isSecret = type === 'secret';
    const lineId = isSecret ? 'line_secret' : line.id;
    const color = isSecret ? s.config.metro.secretLineColor : line.color;

    const tun = { id: createId('tun'), fromId: a.id, toId: b.id, lineId, lineColor: color, type };
    tunnels.push(tun);
    if (!a.neighbors.includes(b.id)) a.neighbors.push(b.id);
    if (!b.neighbors.includes(a.id)) b.neighbors.push(a.id);

    if (!isSecret) {
      for (const st of [a, b]) {
        if (!st.lineIds.includes(lineId)) {
          st.lineIds.push(lineId);
          st.isHub = true;
          const geom = buildStationGeom(st.center.x, st.center.y, 22);
          st.polygon = geom.polygon;
          st.bbox = geom.bbox;
        }
      }
    }

    s.ui.metroLinkFromStationId = null;
    s.runtime.terrainVersion += 1;
    this.history.commit();
    this.store.emit('map', { reason: 'metro-tunnel-added' });
    this.store.emit('ui', { reason: 'metro-tunnel-added' });
    this.notify(`Проложен перегон: ${a.name} — ${b.name}`);
    return tun;
  }

  toggleHermeticDoors(station) {
    if (!station) return false;
    station.hermeticDoors = station.hermeticDoors === 'sealed' ? 'open' : 'sealed';
    this.store.state.runtime.terrainVersion += 1;
    this.history.commit();
    this.store.emit('map', { reason: 'metro-doors-toggled' });
    this.store.emit('ui', { reason: 'metro-doors-toggled' });
    this.notify(`Гермоворота «${station.name}»: ${station.hermeticDoors === 'sealed' ? 'Запечатаны' : 'Открыты'}`);
    return true;
  }

  toggleTunnelCollapse(tunnel) {
    if (!tunnel) return false;
    tunnel.type = tunnel.type === 'collapsed' ? 'normal' : 'collapsed';
    this.store.state.runtime.terrainVersion += 1;
    this.history.commit();
    this.store.emit('map', { reason: 'metro-tunnel-toggled' });
    this.store.emit('ui', { reason: 'metro-tunnel-toggled' });
    this.notify(tunnel.type === 'collapsed' ? 'Перегон отмечен как заваленный (Обвал).' : 'Перегон расчищен.');
    return true;
  }

  applyMetroToolAt(worldPos, hitStation, hitTunnel) {
    const { ui } = this.store.state;
    const mode = ui.metroToolMode || 'add_station';

    if (mode === 'add_station') {
      if (hitStation) { this.notify('Здесь уже есть станция — кликните по свободному месту.'); return false; }
      return Boolean(this.addStationAt(worldPos));
    }
    if (mode === 'add_tunnel') {
      if (!hitStation) { this.notify('Кликните по станции для соединения туннелем.'); return false; }
      if (!ui.metroLinkFromStationId) {
        ui.metroLinkFromStationId = hitStation.id;
        this.store.emit('ui', { reason: 'metro-link-started' });
        this.notify(`Выбрана станция «${hitStation.name}». Кликните по второй станции.`);
        return true;
      }
      return Boolean(this.connectStations(ui.metroLinkFromStationId, hitStation.id));
    }
    if (mode === 'doors') {
      if (!hitStation) { this.notify('Кликните по станции, чтобы открыть/запечатать гермоворота.'); return false; }
      return this.toggleHermeticDoors(hitStation);
    }
    if (mode === 'collapse') {
      if (!hitTunnel) { this.notify('Кликните по перегону между станциями для отметки обвала.'); return false; }
      return this.toggleTunnelCollapse(hitTunnel);
    }
    return false;
  }

  paintTunnel(tunnel, isEraser = false) {
    if (!tunnel) return false;
    const turn = this.store.getCurrentTurn();
    const { ui } = this.store.state;
    if (!turn) return false;
    const targetNationId = isEraser ? null : ui.activeNationId;
    if (!isEraser && !targetNationId) { this.notify('Сначала выберите или создайте державу (N).'); return false; }
    const current = turn.owners[tunnel.id] || null;
    if (current === targetNationId) return false;
    if (targetNationId) turn.owners[tunnel.id] = targetNationId;
    else delete turn.owners[tunnel.id];
    this.store.emit('map', { reason: 'metro-tunnel-painted' });
    return true;
  }

  pickNationFromTunnel(tunnel) {
    if (!tunnel) return false;
    const ownerId = this.store.getProvinceOwnerId(tunnel.id);
    if (!ownerId || !this.store.state.nations[ownerId]) {
      this.notify('Перегон нейтрален — пипетке нечего выбрать.');
      return false;
    }
    this.store.state.ui.activeNationId = ownerId;
    this.store.emit('ui', { reason: 'eyedropper' });
    this.notify(`Активная держава: ${this.store.state.nations[ownerId].name}`);
    return true;
  }

  placeSquadOnTunnel(tunnel) {
    if (!tunnel) return null;
    const turn = this.store.getCurrentTurn();
    const { ui, config } = this.store.state;
    const nationId = ui.activeNationId || turn.owners[tunnel.id] || Object.keys(this.store.state.nations)[0];
    if (!nationId) { this.notify('Создайте хотя бы одну державу перед размещением отрядов.'); return null; }

    const squad = {
      id: createId('sq'), nationId, provinceId: tunnel.id, name: 'Блокпост в перегоне',
      manpower: 400, commander: config.legions.defaultCommander, description: 'Укреплённый пост контроля туннеля.',
    };
    turn.legions.push(squad);
    ui.selection = { type: 'legion', id: squad.id };
    this.history.commit();
    this.store.emit('map', { reason: 'legion-created' });
    this.store.emit('ui', { reason: 'selection-changed' });
    return squad;
  }

  deleteStation(stationId) {
    const s = this.store.state;
    const idx = s.map.provinces.findIndex((p) => p.id === stationId);
    if (idx < 0) return false;
    s.map.provinces.splice(idx, 1);

    const removedTunnels = new Set();
    s.map.metro.tunnels = s.map.metro.tunnels.filter((t) => {
      if (t.fromId === stationId || t.toId === stationId) { removedTunnels.add(t.id); return false; }
      return true;
    });
    for (const p of s.map.provinces) p.neighbors = p.neighbors.filter((n) => n !== stationId);

    const turn = this.store.getCurrentTurn();
    if (turn) {
      delete turn.owners[stationId];
      for (const tid of removedTunnels) delete turn.owners[tid];
      turn.legions = turn.legions.filter((l) => l.provinceId !== stationId && !removedTunnels.has(l.provinceId));
      turn.markers = turn.markers.filter((m) => m.provinceId !== stationId);
    }
    if (s.ui.selection?.id === stationId) s.ui.selection = null;
    s.runtime.terrainVersion += 1;
    this.history.commit();
    this.store.emit('all', { reason: 'metro-station-deleted' });
    return true;
  }

  deleteTunnel(tunnelId) {
    const s = this.store.state;
    const idx = s.map.metro.tunnels.findIndex((t) => t.id === tunnelId);
    if (idx < 0) return false;
    const [tun] = s.map.metro.tunnels.splice(idx, 1);
    const a = this.store.getProvinceById(tun.fromId);
    const b = this.store.getProvinceById(tun.toId);
    if (a) a.neighbors = a.neighbors.filter((n) => n !== tun.toId);
    if (b) b.neighbors = b.neighbors.filter((n) => n !== tun.fromId);

    const turn = this.store.getCurrentTurn();
    if (turn) {
      delete turn.owners[tunnelId];
      turn.legions = turn.legions.filter((l) => l.provinceId !== tunnelId);
    }
    if (s.ui.selection?.id === tunnelId) s.ui.selection = null;
    s.runtime.terrainVersion += 1;
    this.history.commit();
    this.store.emit('all', { reason: 'metro-tunnel-deleted' });
    return true;
  }
}
