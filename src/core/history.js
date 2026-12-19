/**
 * Стек Undo / Redo с полной поддержкой Фэнтези (города, пути, терраформинг, чанки),
 * Космоса (системы, гиперлинии, туманности) и Метро (станции, туннели).
 */
export class HistoryManager {
  constructor(store) {
    this.store = store;
    this.entries = [];
    this.cursor = -1;
    this.cachedTerrainVersion = -1;
    this.cachedTerrainSnapshot = null;
  }

  captureTerrainSnapshot() {
    const s = this.store.state;
    if (
      this.cachedTerrainSnapshot &&
      this.cachedTerrainVersion === s.runtime.terrainVersion
    ) {
      return this.cachedTerrainSnapshot;
    }

    const snap = {
      version: s.runtime.terrainVersion,
      provinces: structuredClone(s.map.provinces),
      waterCells: structuredClone(s.map.waterCells),
      rivers: structuredClone(s.map.rivers),
      hyperlanes: structuredClone(s.map.hyperlanes || []),
      nebulae: structuredClone(s.map.nebulae || []),
      metro: structuredClone(s.map.metro),
    };
    this.cachedTerrainVersion = s.runtime.terrainVersion;
    this.cachedTerrainSnapshot = snap;
    return snap;
  }

  captureState() {
    const s = this.store.state;
    return {
      projectName: s.project.name,
      nations: structuredClone(s.nations),
      turns: structuredClone(s.turns),
      currentTurnIndex: s.currentTurnIndex,
      terrainSnapshot: this.captureTerrainSnapshot(),
      provinceMeta: s.map.provinces.map((p) => ({
        id: p.id,
        name: p.name,
        terrain: p.terrain,
        biome: p.biome,
        starClass: p.starClass,
        status: p.status,
        population: p.population,
        hermeticDoors: p.hermeticDoors,
        hasSurfaceExit: p.hasSurfaceExit,
        notes: p.notes,
      })),
    };
  }

  applyEntry(entry) {
    const s = this.store.state;
    s.project.name = entry.projectName;
    s.nations = structuredClone(entry.nations);
    s.turns = structuredClone(entry.turns);
    s.currentTurnIndex = Math.max(0, Math.min(entry.currentTurnIndex, s.turns.length - 1));

    if (entry.terrainSnapshot && entry.terrainSnapshot.version !== s.runtime.terrainVersion) {
      s.map.provinces = structuredClone(entry.terrainSnapshot.provinces);
      s.map.waterCells = structuredClone(entry.terrainSnapshot.waterCells);
      s.map.rivers = structuredClone(entry.terrainSnapshot.rivers);
      s.map.hyperlanes = structuredClone(entry.terrainSnapshot.hyperlanes || []);
      s.map.nebulae = structuredClone(entry.terrainSnapshot.nebulae || []);
      s.map.metro = structuredClone(entry.terrainSnapshot.metro);
      s.runtime.terrainVersion = entry.terrainSnapshot.version;
      s.runtime.chunkRevisions = {};
      s.runtime.mapSessionId = (s.runtime.mapSessionId || 0) + 1;
      this.cachedTerrainVersion = entry.terrainSnapshot.version;
      this.cachedTerrainSnapshot = entry.terrainSnapshot;
    }

    const metaById = new Map(entry.provinceMeta.map((m) => [m.id, m]));
    for (const province of s.map.provinces) {
      const meta = metaById.get(province.id);
      if (meta) {
        province.name = meta.name;
        province.terrain = meta.terrain;
        if (meta.biome !== undefined) province.biome = meta.biome;
        if (meta.starClass !== undefined) province.starClass = meta.starClass;
        if (meta.status !== undefined) province.status = meta.status;
        if (meta.population !== undefined) province.population = meta.population;
        if (meta.hermeticDoors !== undefined) province.hermeticDoors = meta.hermeticDoors;
        if (meta.hasSurfaceExit !== undefined) province.hasSurfaceExit = meta.hasSurfaceExit;
        province.notes = meta.notes;
      }
    }

    if (s.ui.focusNationId && !s.nations[s.ui.focusNationId]) s.ui.focusNationId = null;
    if (s.ui.activeNationId && !s.nations[s.ui.activeNationId]) {
      s.ui.activeNationId = Object.keys(s.nations)[0] || null;
    }
    s.ui.linkingTradeFromCityId = null;
    s.ui.metroLinkFromStationId = null;
    s.ui.spaceLinkFromSystemId = null;
    this.validateSelection();

    this.store.emit('all', { reason: 'history-applied' });
  }

  validateSelection() {
    const sel = this.store.state.ui.selection;
    const turn = this.store.getCurrentTurn();
    if (!sel || !turn) return;

    if (sel.type === 'legion' && !turn.legions.some((l) => l.id === sel.id)) {
      this.store.state.ui.selection = null;
    } else if (sel.type === 'marker' && !turn.markers.some((m) => m.id === sel.id)) {
      this.store.state.ui.selection = null;
    } else if (sel.type === 'city' && !(turn.cities || []).some((c) => c.id === sel.id)) {
      this.store.state.ui.selection = null;
    } else if (sel.type === 'province' && !this.store.getProvinceById(sel.id)) {
      this.store.state.ui.selection = null;
    } else if (sel.type === 'tunnel' && !this.store.getMetroTunnelById(sel.id)) {
      this.store.state.ui.selection = null;
    }
  }

  reset() {
    this.cachedTerrainVersion = -1;
    this.cachedTerrainSnapshot = null;
    this.entries = [this.captureState()];
    this.cursor = 0;
    this.store.emit('history');
  }

  commit() {
    const maxSteps = this.store.state.config.history.maxSteps;
    this.entries = this.entries.slice(0, this.cursor + 1);
    this.entries.push(this.captureState());

    if (this.entries.length > maxSteps) this.entries.shift();
    this.cursor = this.entries.length - 1;
    this.store.emit('history');
  }

  canUndo() {
    return this.cursor > 0;
  }

  canRedo() {
    return this.cursor < this.entries.length - 1;
  }

  undo() {
    if (!this.canUndo()) return false;
    this.cursor -= 1;
    this.applyEntry(this.entries[this.cursor]);
    this.store.emit('history');
    return true;
  }

  redo() {
    if (!this.canRedo()) return false;
    this.cursor += 1;
    this.applyEntry(this.entries[this.cursor]);
    this.store.emit('history');
    return true;
  }
}
