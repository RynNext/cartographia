/**
 * Операции с фишками на карте: легионы/флоты/отряды и маркеры.
 * Выделено из ToolActions для соблюдения лимита размера файлов.
 */
function createId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export class UnitActions {
  constructor({ store, history, notify }) {
    this.store = store;
    this.history = history;
    this.notify = notify || (() => {});
  }

  placeLegionAt(province) {
    if (!province) {
      this.notify('Кликните по провинции, системе, станции или перегону, чтобы разместить отряд.');
      return null;
    }
    const turn = this.store.getCurrentTurn();
    const { ui, config } = this.store.state;
    const nationId = ui.activeNationId || turn.owners[province.id] || Object.keys(this.store.state.nations)[0];
    if (!nationId) {
      this.notify('Создайте хотя бы одну державу перед размещением отрядов.');
      return null;
    }

    const legion = {
      id: createId('leg'),
      nationId,
      provinceId: province.id,
      name: config.legions.defaultName,
      manpower: this.store.state.map.kind === 'metro' ? config.legions.metroManpower ?? 800 : config.legions.defaultManpower,
      commander: config.legions.defaultCommander,
      description: '',
    };

    turn.legions.push(legion);
    ui.selection = { type: 'legion', id: legion.id };
    this.history.commit();
    this.store.emit('map', { reason: 'legion-created' });
    this.store.emit('ui', { reason: 'selection-changed' });
    return legion;
  }

  moveLegionToProvince(legionId, targetLocation) {
    if (!targetLocation) return false;
    const turn = this.store.getCurrentTurn();
    const legion = turn?.legions.find((l) => l.id === legionId);
    if (!legion || legion.provinceId === targetLocation.id) return false;

    legion.provinceId = targetLocation.id;
    this.history.commit();
    this.store.emit('map', { reason: 'legion-moved' });
    this.store.emit('ui', { reason: 'selection-changed' });
    return true;
  }

  deleteLegion(legionId) {
    const turn = this.store.getCurrentTurn();
    if (!turn) return false;
    const idx = turn.legions.findIndex((l) => l.id === legionId);
    if (idx < 0) return false;

    turn.legions.splice(idx, 1);
    if (this.store.state.ui.selection?.id === legionId) this.store.state.ui.selection = null;
    this.history.commit();
    this.store.emit('map', { reason: 'legion-deleted' });
    this.store.emit('ui', { reason: 'selection-changed' });
    return true;
  }

  placeMarkerAt(worldPos, province) {
    const turn = this.store.getCurrentTurn();
    if (!turn) return null;
    const { ui, config } = this.store.state;
    const type = ui.activeMarkerType || 'capital';
    const typeInfo = config.markers.types[type] || config.markers.types.capital;

    const marker = {
      id: createId('mrk'),
      type,
      title: province ? `${typeInfo.label}: ${province.name}` : typeInfo.label,
      description: '',
      x: Math.round(worldPos.x * 10) / 10,
      y: Math.round(worldPos.y * 10) / 10,
      provinceId: province ? province.id : null,
    };

    turn.markers.push(marker);
    ui.selection = { type: 'marker', id: marker.id };
    this.history.commit();
    this.store.emit('map', { reason: 'marker-created' });
    this.store.emit('ui', { reason: 'selection-changed' });
    return marker;
  }

  deleteMarker(markerId) {
    const turn = this.store.getCurrentTurn();
    if (!turn) return false;
    const idx = turn.markers.findIndex((m) => m.id === markerId);
    if (idx < 0) return false;

    turn.markers.splice(idx, 1);
    if (this.store.state.ui.selection?.id === markerId) this.store.state.ui.selection = null;
    this.history.commit();
    this.store.emit('map', { reason: 'marker-deleted' });
    this.store.emit('ui', { reason: 'selection-changed' });
    return true;
  }
}
