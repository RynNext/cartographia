import { buildBoundedSectors } from '../generators/galaxy/sectorVoronoi.js';

/**
 * Конструктор Космоса «Системы и Гиперлинии (R)»:
 * ручное добавление звёздных систем, соединение гиперлиниями и размещение туманностей
 * (особенно для пустой бесконечной космической песочницы).
 */

const NEBULA_PALETTES = [
  { primary: 'rgba(139, 92, 246, 0.20)', secondary: 'rgba(236, 72, 153, 0.13)' },
  { primary: 'rgba(56, 189, 248, 0.19)', secondary: 'rgba(34, 211, 238, 0.12)' },
  { primary: 'rgba(230, 126, 34, 0.19)', secondary: 'rgba(239, 68, 68, 0.12)' },
  { primary: 'rgba(16, 185, 129, 0.18)', secondary: 'rgba(59, 130, 246, 0.11)' },
];

function createId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
}

export class SpaceActions {
  constructor({ store, history, notify }) {
    this.store = store;
    this.history = history;
    this.notify = notify || (() => {});
  }

  rebuildSpaceSectors() {
    const { provinces, hyperlanes } = this.store.state.map;
    if (provinces.length === 0) return;

    const stars = provinces.map((p, idx) => {
      p.starIndex = idx;
      return { index: idx, x: p.center.x, y: p.center.y, id: p.id };
    });

    const sectors = buildBoundedSectors(stars, 64);
    const idByIndex = new Map(stars.map((s) => [s.index, s.id]));

    for (let i = 0; i < provinces.length; i += 1) {
      const p = provinces[i];
      const sec = sectors[i];
      p.polygon = sec.polygon;
      p.bbox = sec.bbox;
      p.neighbors = [];
      p.edges = sec.edges.map((e) => {
        let nbId = null;
        if (e.neighborId) {
          const rawIdx = Number(String(e.neighborId).replace('sys_', ''));
          nbId = idByIndex.get(rawIdx) || null;
        }
        if (nbId && !p.neighbors.includes(nbId)) p.neighbors.push(nbId);
        return { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, neighborId: nbId };
      });
    }

    // Обновляем логистическую роль каждой системы по числу гиперлиний
    const degMap = new Map();
    for (const h of hyperlanes || []) {
      degMap.set(h.fromId, (degMap.get(h.fromId) || 0) + 1);
      degMap.set(h.toId, (degMap.get(h.toId) || 0) + 1);
    }
    for (const p of provinces) {
      const deg = degMap.get(p.id) || 0;
      p.hyperlaneCount = deg;
      p.logisticsRole = deg <= 1 ? 'dead_end' : deg >= 4 ? 'hub' : deg === 2 ? 'chokepoint' : 'standard';
    }
  }

  addSystemAt(worldPos) {
    const s = this.store.state;
    const starClass = s.ui.spaceNewStarClass || 'G';
    const x = Math.round(worldPos.x * 10) / 10;
    const y = Math.round(worldPos.y * 10) / 10;

    const tooClose = s.map.provinces.some((p) => Math.hypot(p.center.x - x, p.center.y - y) < 38);
    if (tooClose) {
      this.notify('Слишком близко к существующей системе.');
      return null;
    }

    const habitablePlanets = starClass === 'G' ? 2 : starClass === 'M' ? 1 : 0;
    const resources =
      starClass === 'black_hole'
        ? { energy: 3, minerals: 3, research: 7 }
        : starClass === 'neutron'
        ? { energy: 5, minerals: 2, research: 5 }
        : { energy: 3, minerals: 3, research: 2 };

    const sys = {
      id: createId('sys'),
      starIndex: s.map.provinces.length,
      name: `Система-${s.map.provinces.length + 1}`,
      terrain: starClass,
      starClass,
      habitablePlanets,
      resources,
      resourceScore: 0.55,
      hyperlaneCount: 0,
      logisticsRole: 'dead_end',
      notes: '',
      center: { x, y },
      polygon: [],
      bbox: { minX: x - 50, minY: y - 50, maxX: x + 50, maxY: y + 50 },
      neighbors: [],
      edges: [],
    };

    s.map.provinces.push(sys);
    this.rebuildSpaceSectors();
    s.runtime.terrainVersion += 1;
    this.history.commit();
    this.store.emit('map', { reason: 'space-system-added' });
    this.notify(`Создана система «${sys.name}»`);
    return sys;
  }

  connectSystems(sysAId, sysBId) {
    if (!sysAId || !sysBId || sysAId === sysBId) return null;
    const s = this.store.state;
    const a = this.store.getProvinceById(sysAId);
    const b = this.store.getProvinceById(sysBId);
    if (!a || !b) return null;

    if (!s.map.hyperlanes) s.map.hyperlanes = [];
    const exists = s.map.hyperlanes.some(
      (h) => (h.fromId === sysAId && h.toId === sysBId) || (h.fromId === sysBId && h.toId === sysAId)
    );
    if (exists) {
      s.ui.spaceLinkFromSystemId = null;
      this.notify('Гиперлиния между этими системами уже существует.');
      this.store.emit('ui', { reason: 'space-link-cancelled' });
      return null;
    }

    const dist = Math.round(Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y));
    const lane = {
      fromId: a.id,
      toId: b.id,
      x1: a.center.x,
      y1: a.center.y,
      x2: b.center.x,
      y2: b.center.y,
      dist,
      isLong: dist > 260,
    };
    s.map.hyperlanes.push(lane);
    s.ui.spaceLinkFromSystemId = null;
    this.rebuildSpaceSectors();
    s.runtime.terrainVersion += 1;
    this.history.commit();
    this.store.emit('map', { reason: 'space-hyperlane-added' });
    this.store.emit('ui', { reason: 'space-hyperlane-added' });
    this.notify(`Проложена гиперлиния: ${a.name} ⇄ ${b.name}`);
    return lane;
  }

  addNebulaAt(worldPos) {
    const s = this.store.state;
    if (!s.map.nebulae) s.map.nebulae = [];
    const pal = NEBULA_PALETTES[s.map.nebulae.length % NEBULA_PALETTES.length];
    s.map.nebulae.push({
      x: Math.round(worldPos.x),
      y: Math.round(worldPos.y),
      radius: 165,
      offsetX: 28,
      offsetY: -22,
      primary: pal.primary,
      secondary: pal.secondary,
    });
    s.runtime.terrainVersion += 1;
    this.history.commit();
    this.store.emit('map', { reason: 'space-nebula-added' });
    this.notify('Добавлена туманность.');
    return true;
  }

  deleteSystem(systemId) {
    const s = this.store.state;
    const idx = s.map.provinces.findIndex((p) => p.id === systemId);
    if (idx < 0) return false;
    s.map.provinces.splice(idx, 1);
    s.map.hyperlanes = (s.map.hyperlanes || []).filter(
      (h) => h.fromId !== systemId && h.toId !== systemId
    );
    const turn = this.store.getCurrentTurn();
    if (turn) {
      delete turn.owners[systemId];
      turn.legions = turn.legions.filter((l) => l.provinceId !== systemId);
      turn.markers = turn.markers.filter((m) => m.provinceId !== systemId);
    }
    if (s.ui.selection?.id === systemId) s.ui.selection = null;
    this.rebuildSpaceSectors();
    s.runtime.terrainVersion += 1;
    this.history.commit();
    this.store.emit('all', { reason: 'space-system-deleted' });
    return true;
  }

  applySpaceToolAt(worldPos, hitSystem) {
    const { ui } = this.store.state;
    const mode = ui.spaceToolMode || 'add_system';

    if (mode === 'add_system') {
      if (hitSystem) {
        this.notify('Кликните в свободный космос для новой системы.');
        return false;
      }
      return Boolean(this.addSystemAt(worldPos));
    }

    if (mode === 'add_hyperlane') {
      if (!hitSystem) {
        this.notify('Кликните по звёздной системе для прокладки гиперлинии.');
        return false;
      }
      if (!ui.spaceLinkFromSystemId) {
        ui.spaceLinkFromSystemId = hitSystem.id;
        this.store.emit('ui', { reason: 'space-link-started' });
        this.notify(`Выбрана «${hitSystem.name}». Кликните по второй системе.`);
        return true;
      }
      return Boolean(this.connectSystems(ui.spaceLinkFromSystemId, hitSystem.id));
    }

    if (mode === 'add_nebula') {
      return this.addNebulaAt(worldPos);
    }

    return false;
  }
}
