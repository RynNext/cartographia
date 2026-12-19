/**
 * Распределение звёздных систем по 4 архетипам галактик
 * (Спиральная, Эллиптическая, Кольцевая, Звёздные кластеры),
 * пустое галактическое ядро, туманности и 3-слойный фон звёзд с параллаксом.
 */

const NEBULA_PALETTES = [
  { primary: 'rgba(139, 92, 246, 0.21)', secondary: 'rgba(236, 72, 153, 0.13)' },
  { primary: 'rgba(56, 189, 248, 0.19)', secondary: 'rgba(34, 211, 238, 0.12)' },
  { primary: 'rgba(230, 126, 34, 0.19)', secondary: 'rgba(239, 68, 68, 0.12)' },
  { primary: 'rgba(16, 185, 129, 0.18)', secondary: 'rgba(59, 130, 246, 0.12)' },
  { primary: 'rgba(192, 132, 252, 0.19)', secondary: 'rgba(99, 102, 241, 0.13)' },
];

export function hashGalaxySeed(seedInput) {
  if (typeof seedInput === 'number' && Number.isFinite(seedInput)) {
    return (Math.floor(seedInput) >>> 0) || 1;
  }
  const str = String(seedInput ?? 'andromeda-7').trim() || 'andromeda-7';
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

export function createGalaxyRng(seedInput) {
  let state = hashGalaxySeed(seedInput);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randNormal(rand) {
  return (rand() + rand() + rand()) / 3 - 0.5;
}

function sampleClusterCenters(clusterCount, cx, cy, coreR, maxR, aspectX, aspectY, rand) {
  const centers = [];
  const baseAngle = rand() * Math.PI * 2;
  for (let i = 0; i < clusterCount; i += 1) {
    const angle = baseAngle + (i / clusterCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const dist = coreR * 1.65 + (0.45 + rand() * 0.36) * (maxR - coreR * 1.65);
    centers.push({
      x: cx + Math.cos(angle) * dist * aspectX,
      y: cy + Math.sin(angle) * dist * aspectY,
      spread: maxR * (0.17 + rand() * 0.06),
    });
  }
  return centers;
}

function sampleCandidatePoint(params, geom, rand, indexHint) {
  const { shape, spiralArms, spiralTwist } = params;
  const { cx, cy, coreR, maxR, aspectX, aspectY, clusters, rotOffset } = geom;

  if (shape === 'elliptical') {
    const angle = rand() * Math.PI * 2;
    const t = Math.pow(rand(), 1.45);
    const r = coreR + t * (maxR - coreR);
    return { x: cx + Math.cos(angle) * r * aspectX * 1.06, y: cy + Math.sin(angle) * r * aspectY * 0.94 };
  }

  if (shape === 'ring') {
    const angle = rand() * Math.PI * 2;
    const ringCenter = Math.max(coreR + 120, maxR * 0.72);
    const r = Math.max(coreR + 24, Math.min(maxR, ringCenter + randNormal(rand) * maxR * 0.34));
    return { x: cx + Math.cos(angle) * r * aspectX, y: cy + Math.sin(angle) * r * aspectY };
  }

  if (shape === 'clusters') {
    const cluster = clusters[indexHint % clusters.length];
    const angle = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.72) * cluster.spread;
    return { x: cluster.x + Math.cos(angle) * dist * 1.1, y: cluster.y + Math.sin(angle) * dist * 0.95 };
  }

  const arms = [2, 4, 6].includes(Number(spiralArms)) ? Number(spiralArms) : 4;
  const armIndex = indexHint % arms;
  const t = 0.06 + Math.pow(rand(), 0.82) * 0.94;
  const r = coreR + t * (maxR - coreR);
  const twistRad = ((spiralTwist ?? 210) * Math.PI) / 180;
  const armAngle = rotOffset + (armIndex / arms) * Math.PI * 2 + t * twistRad;
  const angularJitter = randNormal(rand) * (0.42 + (1 - t) * 0.25) * (4 / Math.max(2, arms));
  const radialJitter = randNormal(rand) * (maxR * 0.11);
  const finalR = Math.max(coreR + 14, Math.min(maxR, r + radialJitter));

  return {
    x: cx + Math.cos(armAngle + angularJitter) * finalR * aspectX,
    y: cy + Math.sin(armAngle + angularJitter) * finalR * aspectY,
  };
}

function generateBackdropStars(width, height, rand) {
  const stars = [];
  const count = 330;
  const margin = 520;
  const tints = ['#f3ece1', '#dbeafe', '#fde68a', '#fed7aa', '#c7d2fe'];

  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: Math.round((-margin + rand() * (width + margin * 2)) * 10) / 10,
      y: Math.round((-margin + rand() * (height + margin * 2)) * 10) / 10,
      r: Math.round((0.55 + rand() * 1.55) * 100) / 100,
      alpha: Math.round((0.18 + rand() * 0.6) * 100) / 100,
      tint: tints[Math.floor(rand() * tints.length)],
      layer: i % 3,
      phase: Math.round(rand() * 628) / 100,
    });
  }
  return stars;
}

function generateNebulae(stars, nebulaCount, rand) {
  const nebulae = [];
  if (nebulaCount <= 0 || stars.length === 0) return nebulae;

  const minNebDist = 250;
  let attempts = 0;

  while (nebulae.length < nebulaCount && attempts < nebulaCount * 24) {
    attempts += 1;
    const anchor = stars[Math.floor(rand() * stars.length)];
    const tooClose = nebulae.some((n) => Math.hypot(n.x - anchor.x, n.y - anchor.y) < minNebDist);
    if (tooClose) continue;

    const palette = NEBULA_PALETTES[nebulae.length % NEBULA_PALETTES.length];
    nebulae.push({
      x: Math.round(anchor.x),
      y: Math.round(anchor.y),
      radius: Math.round(145 + rand() * 120),
      offsetX: Math.round((rand() - 0.5) * 58),
      offsetY: Math.round((rand() - 0.5) * 58),
      primary: palette.primary,
      secondary: palette.secondary,
    });
  }
  return nebulae;
}

export function generateGalaxyLayout(params, rand) {
  const { width, height, systemCount, coreRadiusRatio, nebulaCount } = params;
  const cx = width / 2;
  const cy = height / 2;
  const maxR = Math.min(width, height) * 0.44;
  const coreR = Math.max(55, maxR * (coreRadiusRatio ?? 0.16));
  const aspectX = 1.24;
  const aspectY = 0.94;

  const clusterCount = Math.max(4, Math.min(7, Math.round(3.5 + systemCount / 55)));
  const geom = {
    cx, cy, coreR, maxR, aspectX, aspectY,
    rotOffset: rand() * Math.PI * 2,
    clusters: sampleClusterCenters(clusterCount, cx, cy, coreR, maxR, aspectX, aspectY, rand),
  };

  const areaApprox = Math.PI * maxR * maxR * aspectX * aspectY * 0.72;
  let minSpacing = Math.max(38, Math.min(82, Math.sqrt(areaApprox / Math.max(40, systemCount)) * 0.62));
  const pad = 75;
  const stars = [];
  let attempts = 0;
  const maxAttempts = systemCount * 45;

  while (stars.length < systemCount && attempts < maxAttempts) {
    attempts += 1;
    if (attempts > systemCount * 22) minSpacing = Math.max(30, minSpacing * 0.92);

    const pt = sampleCandidatePoint(params, geom, rand, stars.length);
    if (pt.x < pad || pt.x > width - pad || pt.y < pad || pt.y > height - pad) continue;
    if (Math.hypot((pt.x - cx) / aspectX, (pt.y - cy) / aspectY) < coreR) continue;

    let overlaps = false;
    for (let i = 0; i < stars.length; i += 1) {
      const dx = stars[i].x - pt.x;
      const dy = stars[i].y - pt.y;
      if (dx * dx + dy * dy < minSpacing * minSpacing) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    stars.push({ index: stars.length, x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 });
  }

  return {
    stars,
    minSpacing,
    galaxyCore: { x: cx, y: cy, radius: Math.round(coreR) },
    backdropStars: generateBackdropStars(width, height, rand),
    nebulae: generateNebulae(stars, nebulaCount ?? 6, rand),
  };
}
