/**
 * Генератор верхнего слоя «Поверхность и Город» для режима Метро:
 * разрушенные городские районы с уровнем радиации, руинами, диагонально-извилистой рекой и мостами.
 */

const DISTRICT_NAMES = [
  'Старый Центр', 'Промзона', 'Заречье', 'Вокзальный', 'Портовый', 'Заводской',
  'Академгородок', 'Жилой массив', 'Северный Узел', 'Руины Цитадели', 'ТЭЦ-4', 'Деловой квартал',
  'Складской', 'Парковый', 'Арсенал', 'Слобода', 'Восточный Док', 'Радиоцентр',
];

export function hashMetroSeed(seedInput) {
  if (typeof seedInput === 'number' && Number.isFinite(seedInput)) {
    return (Math.floor(seedInput) >>> 0) || 1;
  }
  const str = String(seedInput ?? 'metro-2033').trim() || 'metro-2033';
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

export function createMetroRng(seedInput) {
  let state = hashMetroSeed(seedInput);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateMetroSurface(params, rand) {
  const { width = 2200, height = 1500, surfaceRadiation = 0.55 } = params;

  // 1. Извилистая городская река по диагональной траектории (не совпадает с горизонтальной веткой метро)
  const cityRiver = [];
  const riverSegments = 20;
  const flipSlope = rand() > 0.5 ? 1 : -1;
  const startY = flipSlope > 0 ? height * 0.72 : height * 0.28;
  const endY = flipSlope > 0 ? height * 0.26 : height * 0.74;
  const phaseA = rand() * Math.PI * 2;
  const phaseB = rand() * Math.PI * 2;

  for (let i = 0; i <= riverSegments; i += 1) {
    const t = i / riverSegments;
    const x = Math.round((-80 + t * (width + 160)) * 10) / 10;
    const baseLineY = startY + (endY - startY) * t;
    const meander =
      height * (0.095 * Math.sin(t * Math.PI * 2.2 + phaseA) + 0.042 * Math.cos(t * Math.PI * 4.0 + phaseB));
    const y = Math.round(Math.max(110, Math.min(height - 110, baseLineY + meander)) * 10) / 10;
    cityRiver.push({ x, y });
  }

  // 2. Мосты через реку
  const bridges = [];
  const bridgeIndices = [3, 7, 10, 14, 17];
  for (let i = 0; i < bridgeIndices.length; i += 1) {
    const idx = bridgeIndices[i];
    const p0 = cityRiver[idx - 1];
    const p1 = cityRiver[idx];
    const p2 = cityRiver[idx + 1];
    if (!p0 || !p1 || !p2) continue;
    const angle = Math.atan2(p2.y - p0.y, p2.x - p0.x) + Math.PI / 2;
    bridges.push({ x: p1.x, y: p1.y, angle: Math.round(angle * 1000) / 1000 });
  }

  // 3. Очаги повышенной радиации на поверхности
  const hotspots = [];
  const hotCount = 3 + Math.floor(rand() * 3);
  for (let i = 0; i < hotCount; i += 1) {
    hotspots.push({
      x: width * (0.18 + rand() * 0.64),
      y: height * (0.18 + rand() * 0.64),
      radius: 260 + rand() * 240,
      power: 0.55 + rand() * 0.45,
    });
  }

  // 4. Сетка разрушенных городских районов с радиацией и кварталами руин
  const cols = 7;
  const rows = 5;
  const cellW = width / cols;
  const cellH = height / rows;
  const surfaceDistricts = [];

  for (let gy = 0; gy < rows; gy += 1) {
    for (let gx = 0; gx < cols; gx += 1) {
      const x = gx * cellW;
      const y = gy * cellH;
      const cx = x + cellW * 0.5;
      const cy = y + cellH * 0.5;

      let radVal = 0.15 + rand() * 0.25;
      for (let h = 0; h < hotspots.length; h += 1) {
        const hs = hotspots[h];
        const d = Math.hypot(cx - hs.x, cy - hs.y);
        if (d < hs.radius) radVal += (1 - d / hs.radius) * hs.power;
      }
      const radiation = Math.max(0.05, Math.min(1, radVal * (0.45 + surfaceRadiation * 0.85)));

      const ruins = [];
      const ruinCount = 4 + Math.floor(rand() * 5);
      for (let r = 0; r < ruinCount; r += 1) {
        ruins.push({
          x: Math.round(x + 22 + rand() * (cellW - 70)),
          y: Math.round(y + 22 + rand() * (cellH - 60)),
          w: Math.round(18 + rand() * 36),
          h: Math.round(14 + rand() * 28),
        });
      }

      surfaceDistricts.push({
        id: `dist_${gy}_${gx}`,
        name: DISTRICT_NAMES[(gy * cols + gx) % DISTRICT_NAMES.length],
        bbox: { minX: x, minY: y, maxX: x + cellW, maxY: y + cellH },
        center: { x: Math.round(cx), y: Math.round(cy) },
        radiation: Math.round(radiation * 100) / 100,
        ruins,
      });
    }
  }

  return { surfaceDistricts, cityRiver, bridges };
}
