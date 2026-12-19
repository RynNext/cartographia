/**
 * Математика шума и детерминированный генератор случайных чисел:
 * поддержка строкового и числового Seed, 2D Simplex Noise и fBm.
 */

const GRAD2 = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
];

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;

export function hashSeed(seedInput) {
  if (typeof seedInput === 'number' && Number.isFinite(seedInput)) {
    return (Math.floor(seedInput) >>> 0) || 1;
  }
  const str = String(seedInput ?? 'atlas-world').trim() || 'atlas-world';
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

export function createRng(seedInput) {
  let state = hashSeed(seedInput);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSimplex2D(seedInput) {
  const rand = createRng(seedInput);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) p[i] = i;
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }

  const perm = new Uint8Array(512);
  const permMod8 = new Uint8Array(512);
  for (let i = 0; i < 512; i += 1) {
    perm[i] = p[i & 255];
    permMod8[i] = perm[i] & 7;
  }

  return function noise2D(xin, yin) {
    let n0 = 0;
    let n1 = 0;
    let n2 = 0;

    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const x0 = xin - (i - t);
    const y0 = yin - (j - t);

    const i1 = x0 > y0 ? 1 : 0;
    const j1 = x0 > y0 ? 0 : 1;

    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;

    const ii = i & 255;
    const jj = j & 255;

    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) {
      t0 *= t0;
      const g0 = GRAD2[permMod8[ii + perm[jj]]];
      n0 = t0 * t0 * (g0[0] * x0 + g0[1] * y0);
    }

    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) {
      t1 *= t1;
      const g1 = GRAD2[permMod8[ii + i1 + perm[jj + j1]]];
      n1 = t1 * t1 * (g1[0] * x1 + g1[1] * y1);
    }

    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) {
      t2 *= t2;
      const g2 = GRAD2[permMod8[ii + 1 + perm[jj + 1]]];
      n2 = t2 * t2 * (g2[0] * x2 + g2[1] * y2);
    }

    return 70 * (n0 + n1 + n2);
  };
}

export function fbm2D(noiseFn, x, y, octaves = 5, persistence = 0.5, lacunarity = 2.05) {
  let value = 0;
  let amplitude = 1;
  let frequency = 1;
  let norm = 0;
  const count = Math.max(1, Math.min(8, Math.round(octaves)));

  for (let o = 0; o < count; o += 1) {
    value += noiseFn(x * frequency, y * frequency) * amplitude;
    norm += amplitude;
    amplitude *= persistence;
    frequency *= lacunarity;
  }
  return norm > 0 ? value / norm : 0;
}

export function ridged2D(noiseFn, x, y, octaves = 4) {
  let value = 0;
  let amplitude = 1;
  let frequency = 1;
  let norm = 0;
  const count = Math.max(1, Math.min(8, Math.round(octaves)));

  for (let o = 0; o < count; o += 1) {
    const n = 1 - Math.abs(noiseFn(x * frequency, y * frequency));
    value += n * n * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2.1;
  }
  return norm > 0 ? value / norm : 0;
}
