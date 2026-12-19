import { createSimplex2D, fbm2D } from './noise.js';

/**
 * Полноценное 2D векторное поле ветров для каждого полигона:
 * 1) Широтные пояса циркуляции (полярные восточные, умеренные западные, экваториальные пассаты)
 *    с плавным меридиональным потоком ячеек Хэдли/Феррела без «мёртвых зон» на 35% и 65%
 * 2) Мягкий планетарный слой вихревого шума (Curl / Simplex) для естественных волн Россби
 * 3) Рельефная дефлексия: при встрече с крутым горным склоном ветер теряет часть скорости
 *    и отклоняется по касательной вдоль хребта, обтекая горы и проходя через перевалы.
 */

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function sampleLatitudeBeltWind(ny) {
  // Расстояние от экватора (ny = 0.5): 0 на экваторе, 0.5 на полюсах
  const d = Math.abs(ny - 0.5);
  const hemiSign = ny < 0.5 ? 1 : -1;

  // Плавная кусочно-тригонометрическая фаза с границами на 15%, 35%, 65%, 85%
  let phase;
  if (d <= 0.15) {
    phase = (d / 0.15) * (Math.PI * 0.5);
  } else if (d <= 0.25) {
    phase = Math.PI * 0.5 + ((d - 0.15) / 0.10) * (Math.PI * 0.5);
  } else if (d <= 0.35) {
    phase = Math.PI + ((d - 0.25) / 0.10) * (Math.PI * 0.5);
  } else {
    phase = Math.PI * 1.5 + (Math.min(0.15, d - 0.35) / 0.15) * (Math.PI * 0.5);
  }

  // u < 0: восточные (пассаты в центре и полярные); u > 0: западные в умеренных широтах
  const u = -Math.cos(phase);

  // Меридиональная циркуляция (Хэдли/Феррел): максимальна там, где u меняет знак (sin(phase)),
  // поэтому на границах поясов 35%/65% и 15%/85% нет застойных хаотических «мёртвых зон»
  const v = hemiSign * 0.42 * Math.sin(phase);

  return { u, v };
}

function sampleCurlNoise(noiseFn, nx, ny) {
  const eps = 0.025;
  const freqX = 1.65;
  const freqY = 1.45;
  const nY1 = fbm2D(noiseFn, nx * freqX, (ny + eps) * freqY, 2);
  const nY0 = fbm2D(noiseFn, nx * freqX, (ny - eps) * freqY, 2);
  const nX1 = fbm2D(noiseFn, (nx + eps) * freqX, ny * freqY, 2);
  const nX0 = fbm2D(noiseFn, (nx - eps) * freqX, ny * freqY, 2);

  // Мягкая амплитуда волн Россби (~0.18–0.28), чтобы вихри изгибали пояса, но не ломали их
  const rawX = ((nY1 - nY0) / (2 * eps)) * 0.036;
  const rawY = -((nX1 - nX0) / (2 * eps)) * 0.036;
  const mag = Math.hypot(rawX, rawY);
  const cap = 0.32;
  if (mag > cap) {
    return { cx: (rawX / mag) * cap, cy: (rawY / mag) * cap };
  }
  return { cx: rawX, cy: rawY };
}

function computeElevationGradient(cell, byIndex) {
  const h0 = cell.isLand ? cell.heightAboveSea : 0;
  let gx = 0;
  let gy = 0;
  let maxNbH = h0;
  let count = 0;

  for (let k = 0; k < cell.neighborIndices.length; k += 1) {
    const nb = byIndex.get(cell.neighborIndices[k]);
    if (!nb) continue;
    const dx = nb.center.x - cell.center.x;
    const dy = nb.center.y - cell.center.y;
    const dist = Math.hypot(dx, dy) || 1;
    const hNb = nb.isLand ? nb.heightAboveSea : 0;
    if (hNb > maxNbH) maxNbH = hNb;
    const dh = hNb - h0;
    gx += (dh / dist) * (dx / dist);
    gy += (dh / dist) * (dy / dist);
    count += 1;
  }

  if (count === 0) return { gx: 0, gy: 0, maxNbH };
  return { gx: gx / count, gy: gy / count, maxNbH };
}

export function computeWindField(cells, byIndex, params) {
  const width = Math.max(1, params.width || 2400);
  const height = Math.max(1, params.height || 1500);
  const scale = params.climateScale || 'planet';
  const angleRad = ((params.windAngle ?? 0) * Math.PI) / 180;
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const curlNoise = createSimplex2D(`${params.seed || 'atlas'}:wind-curl`);

  let curX = new Float32Array(cells.length);
  let curY = new Float32Array(cells.length);
  let curSp = new Float32Array(cells.length);
  const indexToPos = new Map();

  for (let i = 0; i < cells.length; i += 1) {
    const c = cells[i];
    indexToPos.set(c.index, i);
    const nx = clamp01(c.center.x / width);
    const ny = clamp01(c.center.y / height);

    let bx;
    let by;
    if (scale === 'region') {
      bx = cosA;
      by = sinA;
    } else {
      const belt = sampleLatitudeBeltWind(ny);
      bx = belt.u * cosA - belt.v * sinA;
      by = belt.u * sinA + belt.v * cosA;
    }

    const curl = sampleCurlNoise(curlNoise, nx, ny);
    let vx = bx + curl.cx;
    let vy = by + curl.cy;
    const baseLen = Math.hypot(vx, vy) || 1;
    vx /= baseLen;
    vy /= baseLen;

    let speed = Math.min(1.2, Math.max(0.5, baseLen));

    // Рельефная дефлексия: отклонение по касательной вдоль горного хребта
    const { gx, gy, maxNbH } = computeElevationGradient(c, byIndex);
    const gLen = Math.hypot(gx, gy);
    const barrierHeight = Math.max(c.isLand ? c.heightAboveSea : 0, maxNbH);

    if (gLen > 0.0005 && barrierHeight > 0.34) {
      const nxG = gx / gLen;
      const nyG = gy / gLen;
      const uphill = vx * nxG + vy * nyG;

      if (uphill > 0) {
        const slopeIntensity = clamp01(gLen * 210 + Math.max(0, barrierHeight - 0.38) * 1.35);
        const blockFrac = Math.min(0.88, slopeIntensity * 0.85);
        const vn = uphill;
        const tx = -nyG;
        const ty = nxG;
        let vt = vx * tx + vy * ty;
        if (Math.abs(vt) < 0.14) vt = (ny < 0.5 ? 1 : -1) * 0.38;

        const nextVn = vn * (1 - blockFrac);
        const nextVt = vt + Math.sign(vt) * vn * blockFrac * 0.78;
        vx = nxG * nextVn + tx * nextVt;
        vy = nyG * nextVn + ty * nextVt;

        const deflectedLen = Math.hypot(vx, vy) || 1;
        vx /= deflectedLen;
        vy /= deflectedLen;
        speed *= 1 - blockFrac * 0.45;
      }
    }

    curX[i] = vx;
    curY[i] = vy;
    curSp[i] = clamp01(speed);
  }

  // 2 прохода пространственного сглаживания для плавных, читаемых атмосферных потоков
  let nextX = new Float32Array(cells.length);
  let nextY = new Float32Array(cells.length);
  let nextSp = new Float32Array(cells.length);
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < cells.length; i += 1) {
      const c = cells[i];
      let sx = curX[i] * 2.4;
      let sy = curY[i] * 2.4;
      let sp = curSp[i] * 2.4;
      let wSum = 2.4;

      for (let k = 0; k < c.neighborIndices.length; k += 1) {
        const nbPos = indexToPos.get(c.neighborIndices[k]);
        if (nbPos === undefined) continue;
        sx += curX[nbPos];
        sy += curY[nbPos];
        sp += curSp[nbPos];
        wSum += 1;
      }
      const len = Math.hypot(sx, sy) || 1;
      nextX[i] = sx / len;
      nextY[i] = sy / len;
      nextSp[i] = clamp01(sp / wSum);
    }
    const tx = curX; curX = nextX; nextX = tx;
    const ty = curY; curY = nextY; nextY = ty;
    const ts = curSp; curSp = nextSp; nextSp = ts;
  }

  for (let i = 0; i < cells.length; i += 1) {
    cells[i].windX = Math.round(curX[i] * 1000) / 1000;
    cells[i].windY = Math.round(curY[i] * 1000) / 1000;
    cells[i].windSpeed = Math.round(curSp[i] * 1000) / 1000;
  }
}
