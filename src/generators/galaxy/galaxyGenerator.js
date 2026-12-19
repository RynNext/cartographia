import { createGalaxyRng, generateGalaxyLayout } from './galaxyLayout.js';
import { buildHyperlanes } from './hyperlanes.js';
import { buildBoundedSectors } from './sectorVoronoi.js';
import { createInitialSandboxWorld } from '../shared/sandboxChunkManager.js';

/**
 * Фасад изолированного космического генератора (поддерживает Фиксированную галактику и Пустую песочницу).
 */

const STAR_ROOTS = [
  'Альтаир', 'Антарес', 'Арктур', 'Вега', 'Сириус', 'Ригель', 'Кастор', 'Поллукс',
  'Проксима', 'Денеб', 'Спика', 'Беллатрикс', 'Канопус', 'Фомальгаут', 'Мира', 'Регул',
  'Орион', 'Драконис', 'Лира', 'Центавр', 'Кеплер', 'Гиперион', 'Аурига', 'Кронос',
  'Валькирия', 'Солярис', 'Тартар', 'Эридан', 'Персей', 'Андромеда', 'Цигнус', 'Капелла',
];
const STAR_SUFFIXES = ['', ' Прайм', ' II', ' IV', ' VII', ' IX', ' Майор', ' Минор', '-А', '-Б'];

const DEMO_EMPIRES = [
  { id: 'emp_terran', name: 'Звёздная Федерация', color: '#3b82f6', rulerName: 'Адмирал Елена Вэнс', rulerTitle: 'Гранд-Канцлер', description: 'Технологический союз колоний центральных рукавов.' },
  { id: 'emp_crimson', name: 'Алый Доминион', color: '#d94848', rulerName: 'Архонт Малкор', rulerTitle: 'Верховный Флотоводец', description: 'Милитаристская империя на узких проходах гиперсети.' },
  { id: 'emp_syndicate', name: 'Янтарный Синдикат', color: '#e67e22', rulerName: 'Вектор Кейн', rulerTitle: 'Глава Консорциума', description: 'Корпоративная коалиция добывающих станций.' },
  { id: 'emp_concord', name: 'Изумрудный Конкорд', color: '#10b981', rulerName: 'Сильвия Таль', rulerTitle: 'Хранитель Звёзд', description: 'Научный орден богатых обитаемыми планетами секторов.' },
];

export const DEFAULT_GALAXY_PARAMS = {
  width: 2400, height: 1500, worldMode: 'fixed', shape: 'spiral', seed: 'Андромеда-704',
  systemCount: 150, hyperlaneDensity: 0.42, habitableWorlds: 0.45, nebulaCount: 6,
  spiralArms: 4, spiralTwist: 215, coreRadiusRatio: 0.16, rareObjectChance: 0.1, maxJumpDistance: 215,
};

function rollStarClass(rareChance, rand) {
  if (rand() < rareChance) return rand() < 0.42 ? 'black_hole' : 'neutron';
  const r = rand();
  return r < 0.44 ? 'G' : r < 0.8 ? 'M' : 'B';
}

function rollSystemResources(starClass, habitableChance, rand) {
  let habitablePlanets = 0;
  const maxWorlds = starClass === 'G' ? 4 : starClass === 'M' ? 3 : starClass === 'B' ? 2 : 1;
  const mul = starClass === 'G' ? 1.25 : starClass === 'M' ? 0.9 : starClass === 'B' ? 0.55 : 0.2;
  for (let w = 0; w < maxWorlds; w += 1) {
    if (rand() < habitableChance * mul * (w === 0 ? 0.95 : 0.45)) habitablePlanets += 1;
  }

  let energy = 1 + Math.floor(rand() * 4);
  let minerals = 1 + Math.floor(rand() * 4);
  let research = 1 + Math.floor(rand() * 3);
  if (starClass === 'B') energy += 3;
  if (starClass === 'M') minerals += 2;
  if (starClass === 'neutron') { energy += 2; research += 4; }
  if (starClass === 'black_hole') { research += 6; minerals += 2; }
  if (habitablePlanets > 0) { energy += habitablePlanets; research += habitablePlanets; }

  const total = energy + minerals + research + habitablePlanets * 3;
  return { habitablePlanets, resources: { energy, minerals, research }, resourceScore: Math.round(Math.max(0, Math.min(1, (total - 4) / 18)) * 1000) / 1000 };
}

function generateUniqueStarName(usedNames, rand, idx) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = `${STAR_ROOTS[Math.floor(rand() * STAR_ROOTS.length)]}${STAR_SUFFIXES[Math.floor(rand() * STAR_SUFFIXES.length)]}`;
    if (!usedNames.has(candidate)) { usedNames.add(candidate); return candidate; }
  }
  const fb = `Сектор-${idx + 1}`;
  usedNames.add(fb);
  return fb;
}

function seedDemoSpaceEmpires(provinces, starLogistics, width, height) {
  const nations = {};
  for (const e of DEMO_EMPIRES) nations[e.id] = { ...e };
  const owners = {};
  const legions = [];
  const markers = [];
  if (provinces.length === 0) return { initialNations: nations, initialOwners: owners, initialLegions: legions, initialMarkers: markers };

  const targetSize = Math.max(5, Math.min(16, Math.round(provinces.length * 0.09)));
  const anchors = [
    { nationId: 'emp_terran', tx: width * 0.25, ty: height * 0.45 },
    { nationId: 'emp_crimson', tx: width * 0.5, ty: height * 0.23 },
    { nationId: 'emp_syndicate', tx: width * 0.75, ty: height * 0.52 },
    { nationId: 'emp_concord', tx: width * 0.48, ty: height * 0.77 },
  ];
  const byId = new Map(provinces.map((p) => [p.id, p]));
  const capitals = {};

  // Связный рост каждой империи строго по смежным секторам вдоль своего рукава (без скачков через пустоту)
  for (const anchor of anchors) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < provinces.length; i += 1) {
      const p = provinces[i];
      if (owners[p.id]) continue;
      const d = Math.hypot(p.center.x - anchor.tx, p.center.y - anchor.ty);
      const degBonus = p.neighbors.length >= 2 ? 0 : 120;
      if (d + degBonus < bestDist) { bestDist = d + degBonus; best = p; }
    }
    if (!best) continue;

    capitals[anchor.nationId] = best;
    owners[best.id] = anchor.nationId;
    const claimed = [best];

    while (claimed.length < targetSize) {
      let nextBest = null;
      let nextScore = Infinity;

      for (let i = 0; i < claimed.length; i += 1) {
        const curr = claimed[i];
        const links = starLogistics[curr.starIndex]?.links || [];
        const localLinks = new Set(links.filter((l) => !l.isLong).map((l) => `sys_${l.index}`));
        const sectorNbs = curr.neighbors || [];

        for (let k = 0; k < sectorNbs.length; k += 1) {
          const nId = sectorNbs[k];
          if (owners[nId]) continue;
          const nb = byId.get(nId);
          if (!nb) continue;
          // Приоритет: смежный сектор + короткая гиперлиния, ближе к ядру империи
          const distToCap = Math.hypot(nb.center.x - best.center.x, nb.center.y - best.center.y);
          const linkBonus = localLinks.has(nId) ? -65 : 0;
          const score = distToCap + linkBonus;
          if (score < nextScore) { nextScore = score; nextBest = nb; }
        }
      }

      if (!nextBest) break;
      owners[nextBest.id] = anchor.nationId;
      claimed.push(nextBest);
    }
  }

  for (const empire of DEMO_EMPIRES) {
    const cap = capitals[empire.id];
    if (!cap) continue;
    markers.push({ id: `m_cap_${empire.id}`, type: 'capital', title: `Столица: ${cap.name}`, description: `Центральный сектор (${empire.rulerName}).`, x: cap.center.x, y: cap.center.y - 16, provinceId: cap.id });
    const owned = provinces.filter((p) => owners[p.id] === empire.id);
    // Разносим флоты от центрального ярлыка империи к крайним системам для идеальной читаемости названий
    const sortedByDist = owned
      .slice()
      .sort((a, b) => Math.hypot(b.center.x - cap.center.x, b.center.y - cap.center.y) - Math.hypot(a.center.x - cap.center.x, a.center.y - cap.center.y));
    const frontier1 = sortedByDist[0] || cap;
    const frontier2 = sortedByDist.find((p) => p.id !== frontier1.id && Math.hypot(p.center.x - frontier1.center.x, p.center.y - frontier1.center.y) > 90) || cap;
    legions.push(
      { id: `flt_${empire.id}_1`, nationId: empire.id, provinceId: frontier2.id, name: 'I Флот Обороны', manpower: 18000, commander: empire.rulerName, description: 'Главная боевая эскадра.' },
      { id: `flt_${empire.id}_2`, nationId: empire.id, provinceId: frontier1.id, name: 'II Разведывательный флот', manpower: 9000, commander: 'Коммодор Фронтира', description: 'Контролирует гиперпереход.' }
    );
  }
  return { initialNations: nations, initialOwners: owners, initialLegions: legions, initialMarkers: markers };
}

export const galaxyWorldGenerator = {
  id: 'galaxy-space',
  label: 'Космическая галактика',
  description: 'Звёздные системы, ограниченные сектора Вороного, гиперсети Делоне в обход ядра, туманности и песочница.',
  defaultParams: DEFAULT_GALAXY_PARAMS,

  generate(inputParams = {}) {
    const params = { ...DEFAULT_GALAXY_PARAMS, ...inputParams };
    if (params.worldMode === 'infinite') {
      return createInitialSandboxWorld('space', params);
    }

    const rand = createGalaxyRng(params.seed);
    const { stars, minSpacing, galaxyCore, backdropStars, nebulae } = generateGalaxyLayout(params, rand);
    const { hyperlanes, starLogistics } = buildHyperlanes(stars, params, rand, galaxyCore);
    const sectors = buildBoundedSectors(stars, minSpacing);

    const usedNames = new Set();
    const provinces = stars.map((star, idx) => {
      const sector = sectors[idx];
      const log = starLogistics[idx];
      const starClass = rollStarClass(params.rareObjectChance ?? 0.1, rand);
      const { habitablePlanets, resources, resourceScore } = rollSystemResources(starClass, params.habitableWorlds ?? 0.45, rand);

      return {
        id: `sys_${star.index}`, starIndex: star.index, name: generateUniqueStarName(usedNames, rand, idx),
        terrain: starClass, starClass, habitablePlanets, resources, resourceScore,
        hyperlaneCount: log.degree, logisticsRole: log.role, notes: '',
        center: { x: star.x, y: star.y }, polygon: sector.polygon, bbox: sector.bbox,
        neighbors: sector.neighbors, edges: sector.edges,
      };
    });

    const politics = seedDemoSpaceEmpires(provinces, starLogistics, params.width, params.height);
    return {
      kind: 'space', worldMode: 'fixed', width: params.width, height: params.height,
      provinces, waterCells: [], rivers: [], hyperlanes, nebulae, backdropStars, galaxyCore,
      climateMeta: { shape: params.shape }, ...politics,
    };
  },
};
