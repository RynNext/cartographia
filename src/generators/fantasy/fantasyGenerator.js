import { createRng } from './noise.js';
import { generateVoronoiMesh } from './voronoiMesh.js';
import { generateReliefAndHydrology } from './reliefAndHydrology.js';
import { recomputeFantasyClimate, simulateClimateAndBiomes } from './climateAndBiomes.js';
import { placeStrategicCities } from './cityPlacement.js';
import { createInitialSandboxWorld } from '../shared/sandboxChunkManager.js';

/**
 * Фасад модульного генератора фэнтези-карт:
 * тектоническая Пангея (3 подтипа + Domain Warping + Ridged-хребты + BFS-острова),
 * органические архипелаги, 2D ветра, диаграмма Уиттекера, города в странах и дороги A*.
 */
const NAME_PREFIXES = [
  'Вал', 'Норд', 'Аст', 'Кор', 'Вест', 'Ост', 'Гар', 'Эль', 'Дор', 'Мор',
  'Кал', 'Тар', 'Бел', 'Сол', 'Вир', 'Грен', 'Рок', 'Сар', 'Фал', 'Зан',
  'Ист', 'Лор', 'Бран', 'Кель', 'Орд', 'Хал', 'Эр', 'Тир',
];

const NAME_SUFFIXES = [
  'гард', 'ланд', 'марк', 'хольм', 'град', 'дор', 'бург', 'вель', 'порт',
  'стан', 'рия', 'вия', 'толь', 'даль', 'форд', 'крест', 'бор', 'мир',
];

const DEMO_NATIONS = [
  { id: 'nat_empire', name: 'Солнечная Империя', color: '#c94c4c', rulerName: 'Аврелий IV', rulerTitle: 'Император Солнца', description: 'Централизованная держава плодородных равнин и речных долин.' },
  { id: 'nat_republic', name: 'Северная Республика', color: '#3b82f6', rulerName: 'Кассиан Векс', rulerTitle: 'Верховный Консул', description: 'Торговый союз прибрежных городов и горных перевалов.' },
  { id: 'nat_khanate', name: 'Восточный Каганат', color: '#d97706', rulerName: 'Тимур Железный', rulerTitle: 'Великий Каган', description: 'Конфедерация степных и пустынных кланов за горными хребтами.' },
  { id: 'nat_dominion', name: 'Изумрудный Доминион', color: '#10b981', rulerName: 'Лираэлла Ночная', rulerTitle: 'Архонт Лесов', description: 'Древнее государство густых лесов и туманных речных низин.' },
];

export const DEFAULT_FANTASY_PARAMS = {
  width: 2400, height: 1500, worldMode: 'fixed', climateScale: 'planet', archetype: 'pangaea',
  pangaeaSubtype: 'auto', seed: 'Атлас-4219', seaLevel: 0.44, mountainness: 0.55, avgTemperature: 14,
  baseMoisture: 0.55, provinceCount: 750, lloydIterations: 2, windAngle: 0, rainShadowStrength: 0.55,
  riverCount: 16, noiseOctaves: 5,
};

function findLandComponents(provinces) {
  const byId = new Map(provinces.map((p) => [p.id, p]));
  const visited = new Set();
  const components = [];
  for (let i = 0; i < provinces.length; i += 1) {
    const start = provinces[i];
    if (visited.has(start.id)) continue;
    const comp = [];
    const queue = [start];
    visited.add(start.id);
    while (queue.length > 0) {
      const curr = queue.shift();
      comp.push(curr);
      for (const nId of curr.neighbors || []) {
        if (!visited.has(nId) && byId.has(nId)) {
          visited.add(nId);
          queue.push(byId.get(nId));
        }
      }
    }
    components.push(comp);
  }
  components.sort((a, b) => b.length - a.length);
  return components;
}

function seedDemoPolitics(provinces, minX, minY, width, height) {
  const nations = {};
  for (const n of DEMO_NATIONS) nations[n.id] = { ...n };
  const owners = {};
  const legions = [];
  const markers = [];
  const capitals = {};
  if (provinces.length === 0) return { initialNations: nations, initialOwners: owners, initialLegions: legions, initialMarkers: markers, capitals };

  const targetSize = Math.max(9, Math.min(52, Math.round(provinces.length * 0.095)));
  const components = findLandComponents(provinces);
  const multiIsland = components.length >= 4 && components[0].length < provinces.length * 0.45;
  const anchors = [
    { nationId: 'nat_empire', tx: minX + width * 0.28, ty: minY + height * 0.48 },
    { nationId: 'nat_republic', tx: minX + width * 0.48, ty: minY + height * 0.25 },
    { nationId: 'nat_khanate', tx: minX + width * 0.72, ty: minY + height * 0.48 },
    { nationId: 'nat_dominion', tx: minX + width * 0.50, ty: minY + height * 0.74 },
  ];
  const byId = new Map(provinces.map((p) => [p.id, p]));

  for (let aIdx = 0; aIdx < anchors.length; aIdx += 1) {
    const anchor = anchors[aIdx];
    const pool = multiIsland && components[aIdx] ? components[aIdx] : provinces;
    let best = null;
    let bestScore = Infinity;

    for (let i = 0; i < pool.length; i += 1) {
      const p = pool[i];
      if (owners[p.id]) continue;
      const dist = multiIsland ? 0 : Math.hypot(p.center.x - anchor.tx, p.center.y - anchor.ty);
      const penalty = (p.biome === 'glacier' || p.biome === 'mountains' ? 350 : 0) - (p.riverFlow ? 45 : 0);
      if (dist + penalty < bestScore) { bestScore = dist + penalty; best = p; }
    }
    if (!best) continue;

    capitals[anchor.nationId] = best;
    const queue = [best.id];
    owners[best.id] = anchor.nationId;
    let count = 1;
    while (queue.length > 0 && count < targetSize) {
      const curr = byId.get(queue.shift());
      if (!curr) continue;
      for (let k = 0; k < curr.neighbors.length && count < targetSize; k += 1) {
        const nId = curr.neighbors[k];
        if (!owners[nId] && byId.has(nId)) { owners[nId] = anchor.nationId; queue.push(nId); count += 1; }
      }
    }
  }

  for (const nation of DEMO_NATIONS) {
    const cap = capitals[nation.id];
    if (!cap) continue;
    const ownedProvs = provinces.filter((p) => owners[p.id] === nation.id);
    const borderProv = ownedProvs.find((p) => p.neighbors.some((nId) => owners[nId] !== nation.id)) || cap;
    legions.push(
      { id: `leg_${nation.id}_1`, nationId: nation.id, provinceId: cap.id, name: 'I Гвардейский легион', manpower: 15000, commander: nation.rulerName, description: 'Столичный гарнизон.' },
      { id: `leg_${nation.id}_2`, nationId: nation.id, provinceId: borderProv.id, name: 'II Пограничный корпус', manpower: 9500, commander: 'Командор авангарда', description: 'Прикрывает рубежи.' }
    );
  }

  const neutralProv = provinces.find((p) => !owners[p.id]);
  if (neutralProv) {
    markers.push({ id: 'm_ruins_center', type: 'ruins', title: 'Цитадель Забытых', description: 'Древние руины в спорной нейтральной зоне.', x: neutralProv.center.x, y: neutralProv.center.y, provinceId: neutralProv.id });
  }
  return { initialNations: nations, initialOwners: owners, initialLegions: legions, initialMarkers: markers, capitals };
}

export const fantasyWorldGenerator = {
  id: 'fantasy-world',
  label: 'Фэнтези-мир (Рельеф и Климат)',
  description: 'Тектоническая Пангея, органические архипелаги, 2D ветра, диаграмма Уиттекера, города и дороги A*.',
  defaultParams: DEFAULT_FANTASY_PARAMS,

  recomputeClimate(map, inputParams = {}) {
    return recomputeFantasyClimate(map, { ...DEFAULT_FANTASY_PARAMS, ...inputParams });
  },

  generate(inputParams = {}) {
    const params = { ...DEFAULT_FANTASY_PARAMS, ...inputParams };
    if (params.worldMode === 'infinite') {
      return createInitialSandboxWorld('terrain', params);
    }

    const rand = createRng(params.seed);
    const cells = generateVoronoiMesh({ width: params.width, height: params.height, targetCount: params.provinceCount, lloydIterations: params.lloydIterations, rand });
    const { rivers, byIndex, pangaeaSubtype } = generateReliefAndHydrology(cells, params, rand);
    simulateClimateAndBiomes(cells, byIndex, params);

    const landIndexSet = new Set(cells.filter((c) => c.isLand).map((c) => c.index));
    const provinces = [];
    const waterCells = [];

    for (let i = 0; i < cells.length; i += 1) {
      const c = cells[i];
      const edges = c.edges.map((e) => ({
        x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2,
        neighborId: e.neighborIndex !== null && landIndexSet.has(e.neighborIndex) ? `prov_${e.neighborIndex}` : null,
        rawNeighborId: e.neighborIndex !== null ? `prov_${e.neighborIndex}` : null,
      }));

      if (!c.isLand) {
        waterCells.push({
          id: `prov_${c.index}`, center: c.center, bbox: c.bbox, polygon: c.polygon, edges,
          elevation: Math.round(c.elevation * 1000) / 1000, temperature: c.temperature, temperatureC: c.temperatureC,
          moisture: c.moisture, windX: c.windX, windY: c.windY, windSpeed: c.windSpeed,
          isShelf: c.isShelf, biome: c.biome,
        });
        continue;
      }

      const pref = NAME_PREFIXES[Math.floor(rand() * NAME_PREFIXES.length)];
      const suff = NAME_SUFFIXES[Math.floor(rand() * NAME_SUFFIXES.length)];
      const neighbors = c.neighborIndices.filter((idx) => landIndexSet.has(idx)).map((idx) => `prov_${idx}`);

      provinces.push({
        id: `prov_${c.index}`, name: `${pref}${suff}`, terrain: c.biome, biome: c.biome,
        elevation: Math.round(c.elevation * 1000) / 1000, heightAboveSea: Math.round(c.heightAboveSea * 1000) / 1000,
        elevationMeters: c.elevationMeters, temperature: c.temperature, temperatureC: c.temperatureC,
        moisture: c.moisture, windX: c.windX, windY: c.windY, windSpeed: c.windSpeed,
        isCoastal: c.isCoastal, riverFlow: c.riverFlow || 0, notes: '',
        polygon: c.polygon, center: c.center, bbox: c.bbox, neighbors, edges,
      });
    }

    const politics = seedDemoPolitics(provinces, 0, 0, params.width, params.height);
    const { initialCities, initialTradeRoutes } = placeStrategicCities({
      provinces,
      waterCells,
      rivers,
      owners: politics.initialOwners,
      capitals: politics.capitals,
      width: params.width,
      height: params.height,
      rand,
    });

    return {
      kind: 'terrain', worldMode: 'fixed', width: params.width, height: params.height,
      provinces, waterCells, rivers,
      climateMeta: {
        windAngle: params.windAngle,
        climateScale: params.climateScale,
        seaLevel: params.seaLevel,
        archetype: params.archetype,
        pangaeaSubtype,
      },
      initialNations: politics.initialNations, initialOwners: politics.initialOwners,
      initialLegions: politics.initialLegions, initialMarkers: politics.initialMarkers,
      initialCities, initialTradeRoutes,
    };
  },
};
