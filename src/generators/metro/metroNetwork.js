import { METRO_CONFIG } from '../../core/worldConfigs.js';

/**
 * Процедурная генерация графа подземки по Seed:
 * 1–2 кольцевые ветки, 4–8 радиальных линий под 45°/90° (Схема) и реальными координатами (Поверхность
 * с выводом станций и депо на берег городской реки), хабы, депо, Метро-2, обвалы и выходы.
 */

const STATION_NAMES = [
  'Проспект Мира', 'ВДНХ', 'Полис', 'Октябрьская', 'Киевская', 'Белорусская', 'Курская',
  'Таганская', 'Павелецкая', 'Парк Культуры', 'Тверская', 'Лубянка', 'Арбатская', 'Смоленская',
  'Сокольники', 'Заводская', 'Электрозаводская', 'Ботанический Сад', 'Рижская', 'Кузнецкий Мост',
  'Китай-Город', 'Пушкинская', 'Баррикадная', 'Красные Ворота', 'Маяковская', 'Авиамоторная',
  'Перово', 'Текстильщики', 'Севастопольская', 'Библиотека', 'Театральная', 'Охотный Ряд',
  'Кропоткинская', 'Фрунзенская', 'Спортивная', 'Университет', 'Академическая', 'Профсоюзная',
  'Калужская', 'Новые Черёмушки', 'Бауманская', 'Семёновская', 'Измайловская', 'Первомайская',
  'Щёлковская', 'Выхино', 'Кузьминки', 'Рязанский', 'Тульская', 'Нагатинская', 'Варшавская',
  'Каширская', 'Коломенская', 'Автозаводская', 'Дубровка', 'Волгоградская', 'Пролетарская',
  'Крестьянская', 'Римская', 'Чкаловская', 'Сретенская', 'Трубная', 'Достоевская', 'Марьина Роща',
  'Менделеевская', 'Савёловская', 'Дмитровская', 'Тимирязевская', 'Владыкино', 'Отрадное',
  'Алтуфьево', 'Войковская', 'Сокол', 'Аэропорт', 'Динамо', 'Полежаевская', 'Беговая',
  'Щукинская', 'Тушинская', 'Митино', 'Строгино', 'Крылатское', 'Кунцевская', 'Филёвский Парк',
  'Кутузовская', 'Деловой Центр', 'Северная', 'Южная', 'Западная', 'Восточная', 'Окружная',
  'Лихоборы', 'Речной Вокзал', 'Планерная', 'Медведково', 'Бабушкинская', 'Свиблово', 'Алексеевская',
  'Новокузнецкая', 'Третьяковская', 'Добрынинская', 'Серпуховская', 'Шаболовская', 'Ленинская',
  'Бункер Д-6', 'Объект-42', 'Сектор-9', 'Спецпост-3', 'Командный Пункт', 'Архив-7',
];

function buildCirclePoly(cx, cy, r = 18) {
  const poly = [];
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    poly.push({ x: Math.round((cx + Math.cos(a) * r) * 10) / 10, y: Math.round((cy + Math.sin(a) * r) * 10) / 10 });
  }
  return { polygon: poly, bbox: { minX: cx - r, minY: cy - r, maxX: cx + r, maxY: cy + r } };
}

function snapGrid(val, step = 40) {
  return Math.round(val / step) * step;
}

function fisherYates(items, rand) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function nudgeOutOfRiver(x, y, cityRiver, width, height) {
  if (!cityRiver || cityRiver.length < 2) return { x, y };
  const clearance = 48;
  let bestDist = Infinity;
  let nearestX = x;
  let nearestY = y;

  for (let i = 0; i < cityRiver.length - 1; i += 1) {
    const a = cityRiver[i];
    const b = cityRiver[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / lenSq)) : 0;
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (d < bestDist) { bestDist = d; nearestX = px; nearestY = py; }
  }

  if (bestDist >= clearance) return { x, y };
  const dx = x - nearestX;
  const dy = y - nearestY;
  const len = Math.hypot(dx, dy);
  const nx = len > 0.1 ? dx / len : 0;
  const ny = len > 0.1 ? dy / len : -1;
  return {
    x: Math.round(Math.max(95, Math.min(width - 95, nearestX + nx * clearance))),
    y: Math.round(Math.max(95, Math.min(height - 95, nearestY + ny * clearance))),
  };
}

export function generateMetroNetwork(params, rand, cityRiver = []) {
  const {
    width = 2200, height = 1500, lineCount = 5, stationCount = 56,
    destructionLevel = 0.24, ringLines = 1, transferDensity = 0.65,
    secretLineFreq = 0.35, surfaceExitCount = 9,
  } = params;

  const cx = snapGrid(width / 2, 40);
  const cy = snapGrid(height / 2, 40);
  const stations = [];
  const tunnels = [];
  const lines = [];
  const tunnelSet = new Set();
  const usedNames = new Set();

  const pickName = (isSecret, isDepot) => {
    const startIdx = isSecret ? STATION_NAMES.length - 6 : 0;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const idx = isSecret ? startIdx + Math.floor(rand() * 6) : Math.floor(rand() * (STATION_NAMES.length - 6));
      const base = STATION_NAMES[idx] || `Станция-${stations.length + 1}`;
      const name = isDepot ? `Депо «${base}»` : base;
      if (!usedNames.has(name)) { usedNames.add(name); return name; }
    }
    const fb = isDepot ? `Депо-${stations.length + 1}` : `Станция-${stations.length + 1}`;
    usedNames.add(fb);
    return fb;
  };

  const findSnapStation = (sx, sy, snapDist) => {
    let best = null;
    let bestD = snapDist;
    for (let i = 0; i < stations.length; i += 1) {
      const d = Math.hypot(stations[i].schemaX - sx, stations[i].schemaY - sy);
      if (d < bestD) { bestD = d; best = stations[i]; }
    }
    return best;
  };

  const createOrSnapStation = ({ sx, sy, lineId, lineColor, isDepot = false, isSecret = false, snapDist = 52 }) => {
    const existing = findSnapStation(sx, sy, snapDist);
    if (existing) {
      if (!existing.lineIds.includes(lineId)) { existing.lineIds.push(lineId); existing.isHub = true; }
      return existing;
    }

    const rawWx = Math.max(95, Math.min(width - 95, Math.round(sx + (rand() - 0.5) * 64)));
    const rawWy = Math.max(95, Math.min(height - 95, Math.round(sy + (rand() - 0.5) * 58)));
    const safePos = nudgeOutOfRiver(rawWx, rawWy, cityRiver, width, height);
    const geom = buildCirclePoly(sx, sy, 18);
    const st = {
      id: `st_${stations.length + 1}`, entityKind: 'station', name: pickName(isSecret, isDepot),
      schemaX: sx, schemaY: sy, worldX: safePos.x, worldY: safePos.y,
      center: { x: sx, y: sy }, polygon: geom.polygon, bbox: geom.bbox,
      lineIds: [lineId], lineColor, isHub: false, isDepot, isSecret, hasSurfaceExit: false,
      status: 'inhabited', population: Math.round(600 + rand() * 3600), hermeticDoors: 'open',
      notes: '', neighbors: [], edges: [],
    };
    stations.push(st);
    return st;
  };

  const addTunnel = (a, b, lineId, lineColor, type = 'normal') => {
    if (!a || !b || a.id === b.id) return null;
    const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    if (tunnelSet.has(key)) return null;
    tunnelSet.add(key);
    if (!a.neighbors.includes(b.id)) a.neighbors.push(b.id);
    if (!b.neighbors.includes(a.id)) b.neighbors.push(a.id);
    const tun = { id: `tun_${tunnels.length + 1}`, fromId: a.id, toId: b.id, lineId, lineColor, type };
    tunnels.push(tun);
    return tun;
  };

  const rings = Math.max(0, Math.min(2, Number(ringLines) || 0));
  const ringRadii = [200, 380];
  for (let rIdx = 0; rIdx < rings; rIdx += 1) {
    const rCfg = METRO_CONFIG.ringPalette[rIdx] || METRO_CONFIG.ringPalette[0];
    const lineId = `line_ring_${rIdx + 1}`;
    lines.push({ id: lineId, name: rCfg.name, color: rCfg.color, isRing: true, isSecret: false });
    const rad = ringRadii[rIdx];
    const count = rIdx === 0 ? 8 : 12;
    const ringStations = [];
    for (let k = 0; k < count; k += 1) {
      const ang = (k / count) * Math.PI * 2;
      const sx = snapGrid(cx + Math.cos(ang) * rad * 1.15, 40);
      const sy = snapGrid(cy + Math.sin(ang) * rad * 0.92, 40);
      ringStations.push(createOrSnapStation({ sx, sy, lineId, lineColor: rCfg.color, snapDist: 44 }));
    }
    for (let k = 0; k < ringStations.length; k += 1) {
      addTunnel(ringStations[k], ringStations[(k + 1) % ringStations.length], lineId, rCfg.color, 'normal');
    }
  }

  const radCount = Math.max(4, Math.min(8, Math.round(lineCount)));
  const radialSpecs = [
    { dx: 1, dy: 0, ox: 0, oy: 0 }, { dx: 0, dy: 1, ox: 0, oy: 0 },
    { dx: 1, dy: 1, ox: 0, oy: 0 }, { dx: 1, dy: -1, ox: 0, oy: 0 },
    { dx: 1, dy: 0, ox: 0, oy: -120 }, { dx: 0, dy: 1, ox: 160, oy: 0 },
    { dx: 1, dy: 1, ox: -160, oy: 80 }, { dx: 1, dy: -1, ox: 160, oy: 80 },
  ];

  const remainingBudget = Math.max(16, stationCount - stations.length);
  const perLine = Math.max(5, Math.min(13, Math.round(remainingBudget / radCount) + 1));
  const snapRadius = 42 + transferDensity * 52;

  for (let l = 0; l < radCount; l += 1) {
    const pal = METRO_CONFIG.linePalette[l % METRO_CONFIG.linePalette.length];
    const lineId = `line_rad_${l + 1}`;
    lines.push({ id: lineId, name: pal.name, color: pal.color, isRing: false, isSecret: false });
    const spec = radialSpecs[l % radialSpecs.length];
    const halfSpanX = spec.dx !== 0 ? 640 : 0;
    const halfSpanY = spec.dy !== 0 ? 480 : 0;
    const lineStations = [];
    for (let stepIdx = 0; stepIdx < perLine; stepIdx += 1) {
      const t = (stepIdx / (perLine - 1)) * 2 - 1;
      const sx = snapGrid(cx + spec.ox + spec.dx * t * halfSpanX, 40);
      const sy = snapGrid(cy + spec.oy + spec.dy * t * halfSpanY, 40);
      const isDepot = stepIdx === 0 || stepIdx === perLine - 1;
      lineStations.push(createOrSnapStation({
        sx: Math.max(120, Math.min(width - 120, sx)), sy: Math.max(120, Math.min(height - 120, sy)),
        lineId, lineColor: pal.color, isDepot, snapDist: isDepot ? 36 : snapRadius,
      }));
    }
    for (let k = 0; k < lineStations.length - 1; k += 1) {
      addTunnel(lineStations[k], lineStations[k + 1], lineId, pal.color, 'normal');
    }
  }

  const secretLineId = 'line_secret';
  lines.push({ id: secretLineId, name: 'Метро-2 (Секретная)', color: METRO_CONFIG.secretLineColor, isRing: false, isSecret: true });
  const secretLinks = Math.round(secretLineFreq * 7);
  for (let s = 0; s < secretLinks; s += 1) {
    if (s < 2) {
      const angle = (s === 0 ? 0.35 : 3.55) + (rand() - 0.5) * 0.4;
      const bunker = createOrSnapStation({
        sx: Math.max(120, Math.min(width - 120, snapGrid(cx + Math.cos(angle) * 520, 40))),
        sy: Math.max(120, Math.min(height - 120, snapGrid(cy + Math.sin(angle) * 380, 40))),
        lineId: secretLineId, lineColor: METRO_CONFIG.secretLineColor, isSecret: true, snapDist: 30,
      });
      bunker.status = 'military';
      bunker.hermeticDoors = 'sealed';
      let nearest = stations[0];
      let bestD = Infinity;
      for (let i = 0; i < stations.length; i += 1) {
        if (stations[i].id === bunker.id) continue;
        const d = Math.hypot(stations[i].schemaX - bunker.schemaX, stations[i].schemaY - bunker.schemaY);
        if (d < bestD) { bestD = d; nearest = stations[i]; }
      }
      addTunnel(bunker, nearest, secretLineId, METRO_CONFIG.secretLineColor, 'secret');
    } else if (stations.length >= 6) {
      const a = stations[Math.floor(rand() * stations.length)];
      const candidates = stations
        .filter((b) => b.id !== a.id && !a.neighbors.includes(b.id))
        .sort((u, v) => Math.hypot(u.schemaX - a.schemaX, u.schemaY - a.schemaY) - Math.hypot(v.schemaX - a.schemaX, v.schemaY - a.schemaY));
      if (candidates[0]) addTunnel(a, candidates[0], secretLineId, METRO_CONFIG.secretLineColor, 'secret');
    }
  }

  const shuffled = fisherYates(stations, rand);
  const exitCount = Math.min(stations.length, Math.max(2, Math.round(surfaceExitCount)));
  for (let i = 0; i < exitCount; i += 1) shuffled[i].hasSurfaceExit = true;

  for (let i = 0; i < stations.length; i += 1) {
    const st = stations[i];
    if (st.isHub) {
      const geom = buildCirclePoly(st.schemaX, st.schemaY, 22);
      st.polygon = geom.polygon;
      st.bbox = geom.bbox;
    }
    if (st.isSecret) continue;
    const roll = rand();
    if (roll < destructionLevel * 0.45) { st.status = 'abandoned'; st.population = Math.round(rand() * 120); }
    else if (roll < destructionLevel * 0.72) { st.status = 'flooded'; st.population = 0; st.hermeticDoors = 'sealed'; }
    else if (roll < destructionLevel) { st.status = 'irradiated'; st.population = Math.round(rand() * 80); st.hermeticDoors = 'sealed'; }
    else if (st.isHub || rand() < 0.28) { st.status = 'trade'; st.population = Math.round(2500 + rand() * 4500); }
    else if (st.isDepot || rand() < 0.24) { st.status = 'military'; st.population = Math.round(1400 + rand() * 2600); }
    else st.status = 'inhabited';
  }

  for (let i = 0; i < tunnels.length; i += 1) {
    const t = tunnels[i];
    if (t.type === 'normal' && rand() < destructionLevel * 0.28) t.type = 'collapsed';
    else if (t.type === 'normal' && rand() < 0.06) t.type = 'surface_exit';
  }

  return { stations, tunnels, lines };
}
