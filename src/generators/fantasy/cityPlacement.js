import { computeTradeRoutePath, findPortPlacement } from '../../core/roadPathfinder.js';

/**
 * Стратегическая авто-генерация городов и извилистых торговых путей:
 * - ~75–80% городов концентрируются внутри держав (Столица, Порт, 1–2 города, приграничная Крепость)
 * - 2–3 отдельных вольных города/порта в нейтральных землях
 * - Порты ставятся с приоритетом: устье реки у моря -> морской берег -> крупная река (с углом к воде)
 * - Дороги прокладываются строго по суше (A* в обход морей/гор) и по воде между прибрежными портами.
 */

const CITY_PREFIXES = [
  'Альт', 'Бел', 'Вал', 'Гранд', 'Дор', 'Зол', 'Ист', 'Кал', 'Лор', 'Мир',
  'Норд', 'Ост', 'Порт-', 'Рейн', 'Сол', 'Тар', 'Фал', 'Хейм', 'Эль', 'Янт',
];

const CITY_SUFFIXES = [
  'град', 'бург', 'порт', 'гард', 'хольм', 'форд', 'вель', 'марк', 'крест', 'хейвен',
  'дор', 'даль', 'стан', 'бор', 'таун',
];

const FERTILE_BIOMES = new Set([
  'grassland', 'temperate_forest', 'savanna', 'coast', 'steppe', 'taiga', 'jungle',
]);

function createCityName(used, rand, fallbackName, isPort) {
  for (let i = 0; i < 16; i += 1) {
    const p = isPort && i < 3 && rand() > 0.55
      ? 'Порт-'
      : CITY_PREFIXES[Math.floor(rand() * CITY_PREFIXES.length)];
    let s = isPort && !p.endsWith('-') && rand() > 0.6
      ? 'порт'
      : CITY_SUFFIXES[Math.floor(rand() * CITY_SUFFIXES.length)];
    if (p.endsWith('-') && s === 'порт') s = 'хейвен';
    const clean = p.endsWith('-') ? `${p}${s.charAt(0).toUpperCase()}${s.slice(1)}` : `${p}${s}`;
    if (!used.has(clean)) {
      used.add(clean);
      return clean;
    }
  }
  const fb = `${fallbackName}-Град`;
  used.add(fb);
  return fb;
}

function portPriorityScore(p) {
  if (p.biome === 'glacier') return -100;
  if (p.isCoastal && (p.riverFlow || 0) > 0) return 120 + (p.riverFlow || 0) * 5;
  if (p.isCoastal) return 70 + (p.moisture || 0.5) * 10;
  if ((p.riverFlow || 0) > 0) return 30 + (p.riverFlow || 0) * 4;
  return -10;
}

function inlandCityScore(p) {
  if (p.biome === 'glacier' || p.biome === 'mountains') return -50;
  const fertile = FERTILE_BIOMES.has(p.biome) ? 25 : 0;
  return fertile + (p.riverFlow || 0) * 8 + (p.moisture || 0.5) * 14 - (p.heightAboveSea || 0) * 12;
}

function fortScore(p, owners) {
  const ownerId = owners[p.id];
  const touchesOther = p.neighbors.some((nId) => owners[nId] && owners[nId] !== ownerId);
  const touchesNeutral = p.neighbors.some((nId) => !owners[nId]);
  const isMtn = p.biome === 'mountains' || (p.heightAboveSea || 0) > 0.5;
  return (touchesOther ? 65 : 0) + (touchesNeutral ? 28 : 0) + (isMtn ? 38 : 0);
}

export function placeStrategicCities({ provinces, waterCells, rivers, owners, capitals, width, height, rand }) {
  const cities = [];
  const usedNames = new Set();
  const occupiedProvIds = new Set();
  const minDist = Math.max(85, Math.min(width, height) * 0.072);

  const isFarEnough = (x, y, factor = 1) =>
    cities.every((c) => Math.hypot(c.x - x, c.y - y) >= minDist * factor);

  const addCity = (prov, type, nameOverride) => {
    occupiedProvIds.add(prov.id);
    const isCap = type === 'capital';
    const isFort = type === 'fortress';
    const isPort = type === 'port';
    const name = nameOverride || createCityName(usedNames, rand, prov.name, isPort);
    usedNames.add(name);

    const pos = isPort
      ? findPortPlacement(prov, rivers)
      : { x: prov.center.x, y: prov.center.y, waterAngle: 0, portKind: null };

    const population = isCap
      ? Math.round(45000 + rand() * 35000)
      : isPort
      ? Math.round(20000 + rand() * 18000)
      : isFort
      ? Math.round(6000 + rand() * 7000)
      : Math.round(12000 + rand() * 16000);

    const fortification = isCap ? 4 : isFort ? 4 : isPort ? 2 : 1 + Math.floor(rand() * 2);
    const buildings = isCap
      ? ['Рынок', 'Стены', 'Казармы']
      : isPort
      ? ['Верфь', 'Рынок']
      : isFort
      ? ['Стены', 'Казармы']
      : ['Рынок'];

    const city = {
      id: `city_${prov.id}`,
      provinceId: prov.id,
      name,
      type,
      population,
      fortification,
      status: 'normal',
      buildings,
      x: pos.x,
      y: pos.y,
      waterAngle: pos.waterAngle,
    };
    cities.push(city);
    return city;
  };

  const nationProvs = new Map();
  const neutralProvs = [];
  for (let i = 0; i < provinces.length; i += 1) {
    const p = provinces[i];
    const oid = owners[p.id];
    if (oid) {
      if (!nationProvs.has(oid)) nationProvs.set(oid, []);
      nationProvs.get(oid).push(p);
    } else {
      neutralProvs.push(p);
    }
  }

  // 1. Концентрируем основную сеть городов ВНУТРИ держав
  const nationCities = new Map();
  for (const [nationId, provList] of nationProvs.entries()) {
    const nList = [];
    nationCities.set(nationId, nList);

    const cap = capitals?.[nationId];
    if (cap && !occupiedProvIds.has(cap.id)) {
      nList.push(addCity(cap, 'capital', cap.name));
    }

    const portCands = provList
      .filter((p) => !occupiedProvIds.has(p.id) && portPriorityScore(p) > 0)
      .sort((a, b) => portPriorityScore(b) - portPriorityScore(a));
    for (let i = 0; i < portCands.length; i += 1) {
      const p = portCands[i];
      const pos = findPortPlacement(p, rivers);
      if (!isFarEnough(pos.x, pos.y, 0.78)) continue;
      nList.push(addCity(p, 'port'));
      break;
    }

    const targetInland = provList.length >= 22 ? 2 : 1;
    let addedInland = 0;
    const cityCands = provList
      .filter((p) => !occupiedProvIds.has(p.id) && inlandCityScore(p) > 0)
      .sort((a, b) => inlandCityScore(b) - inlandCityScore(a));
    for (let i = 0; i < cityCands.length && addedInland < targetInland; i += 1) {
      const p = cityCands[i];
      if (!isFarEnough(p.center.x, p.center.y, 0.85)) continue;
      nList.push(addCity(p, 'city'));
      addedInland += 1;
    }

    const fortCands = provList
      .filter((p) => !occupiedProvIds.has(p.id) && fortScore(p, owners) >= 28)
      .sort((a, b) => fortScore(b, owners) - fortScore(a, owners));
    for (let i = 0; i < fortCands.length; i += 1) {
      const p = fortCands[i];
      if (!isFarEnough(p.center.x, p.center.y, 0.82)) continue;
      nList.push(addCity(p, 'fortress'));
      break;
    }
  }

  // 2. Отдельные вольные города/порты за пределами стран (2–3 штуки на карту)
  const freePortCands = neutralProvs
    .filter((p) => !occupiedProvIds.has(p.id) && p.isCoastal && portPriorityScore(p) >= 70)
    .sort((a, b) => portPriorityScore(b) - portPriorityScore(a));
  for (let i = 0; i < freePortCands.length; i += 1) {
    const p = freePortCands[i];
    const pos = findPortPlacement(p, rivers);
    if (!isFarEnough(pos.x, pos.y, 1.35)) continue;
    addCity(p, 'port');
    break;
  }

  const freeCityCands = neutralProvs
    .filter((p) => !occupiedProvIds.has(p.id) && inlandCityScore(p) > 18)
    .sort((a, b) => inlandCityScore(b) - inlandCityScore(a));
  let freeAdded = 0;
  for (let i = 0; i < freeCityCands.length && freeAdded < 2; i += 1) {
    const p = freeCityCands[i];
    if (!isFarEnough(p.center.x, p.center.y, 1.45)) continue;
    addCity(p, 'city');
    freeAdded += 1;
  }

  // 3. Строим реалистичную сеть извилистых дорог (внутри стран + межгосударственные + морские)
  const tradeRoutes = [];
  const routeSet = new Set();

  const tryConnect = (a, b, allowSea = false) => {
    if (!a || !b || a.id === b.id) return false;
    const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    if (routeSet.has(key)) return false;

    const path = computeTradeRoutePath(a, b, provinces, waterCells);
    if (!path || !path.points || path.points.length < 2) return false;
    if (path.kind === 'sea' && !allowSea) return false;

    routeSet.add(key);
    tradeRoutes.push({
      id: `tr_${tradeRoutes.length + 1}`,
      fromCityId: a.id,
      toCityId: b.id,
      kind: path.kind,
      points: path.points,
    });
    return true;
  };

  for (const nList of nationCities.values()) {
    const cap = nList[0];
    if (!cap) continue;
    for (let i = 1; i < nList.length; i += 1) {
      tryConnect(cap, nList[i], nList[i].type === 'port');
    }
  }

  const maxInterDist = Math.min(width, height) * 0.44;
  for (let i = 0; i < cities.length && tradeRoutes.length < 18; i += 1) {
    const a = cities[i];
    const ownerA = owners[a.provinceId] || null;
    let best = null;
    let bestD = maxInterDist;
    for (let j = i + 1; j < cities.length; j += 1) {
      const b = cities[j];
      const ownerB = owners[b.provinceId] || null;
      if (ownerA && ownerA === ownerB) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < bestD) { bestD = d; best = b; }
    }
    if (best) tryConnect(a, best, a.type === 'port' && best.type === 'port');
  }

  const provById = new Map(provinces.map((p) => [p.id, p]));
  const coastalPorts = cities.filter((c) => c.type === 'port' && provById.get(c.provinceId)?.isCoastal);
  for (let i = 0; i < coastalPorts.length && tradeRoutes.length < 22; i += 1) {
    let nearest = null;
    let bestD = Infinity;
    for (let j = i + 1; j < coastalPorts.length; j += 1) {
      const d = Math.hypot(coastalPorts[i].x - coastalPorts[j].x, coastalPorts[i].y - coastalPorts[j].y);
      if (d < bestD) { bestD = d; nearest = coastalPorts[j]; }
    }
    if (nearest) tryConnect(coastalPorts[i], nearest, true);
  }

  return { initialCities: cities, initialTradeRoutes: tradeRoutes };
}
