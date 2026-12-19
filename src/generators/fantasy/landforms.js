import { fbm2D } from './noise.js';
import { createPangaeaLayout, samplePangaeaField } from './pangaeaTectonics.js';

/**
 * Генератор органических форм суши для 4 архетипов Фэнтези:
 * - pangaea: 4-этапный тектонический алгоритм (делегируется в pangaeaTectonics.js)
 * - archipelago: 2–3 тектонические островные дуги с иерархией изолированных островов и проливов
 * - inland_sea: подковообразный континент с глубоким внутренним морем, проливом и островками внутри
 * - continents: 2–3 материка с центральной островной цепью в проливе и южной грядой.
 */

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0, edge1, x) {
  const denom = edge1 - edge0;
  if (Math.abs(denom) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / denom);
  return t * t * (3 - 2 * t);
}

function quadBezier(p0, p1, p2, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    tx: 2 * u * (p1.x - p0.x) + 2 * t * (p2.x - p1.x),
    ty: 2 * u * (p1.y - p0.y) + 2 * t * (p2.y - p1.y),
  };
}

function evaluateEllipseBlob(x, y, blob) {
  const dx = x - blob.x;
  const dy = y - blob.y;
  const rx = dx * blob.cos + dy * blob.sin;
  const ry = -dx * blob.sin + dy * blob.cos;
  const d = Math.hypot(rx / blob.rx, ry / blob.ry);
  if (d >= 1.18) return 0;
  return Math.pow(smoothstep(1.18, 0.0, d), blob.sharpness || 1.15) * (blob.weight || 1);
}

function makeBlob(x, y, rx, ry, angle, weight = 1, sharpness = 1.15) {
  return { x, y, rx, ry, cos: Math.cos(angle), sin: Math.sin(angle), weight, sharpness };
}

function buildArchipelagoLayout(rand) {
  const islands = [];
  const arcCount = rand() > 0.45 ? 3 : 2;
  const arcs = [];

  if (arcCount === 2) {
    arcs.push([
      { x: 0.16 + rand() * 0.08, y: 0.24 + rand() * 0.12 },
      { x: 0.46 + (rand() - 0.5) * 0.12, y: 0.34 + (rand() - 0.5) * 0.12 },
      { x: 0.80 + (rand() - 0.5) * 0.08, y: 0.26 + rand() * 0.16 },
    ]);
    arcs.push([
      { x: 0.20 + rand() * 0.08, y: 0.72 + (rand() - 0.5) * 0.10 },
      { x: 0.52 + (rand() - 0.5) * 0.12, y: 0.64 + (rand() - 0.5) * 0.10 },
      { x: 0.82 + (rand() - 0.5) * 0.06, y: 0.70 + (rand() - 0.5) * 0.12 },
    ]);
  } else {
    arcs.push([
      { x: 0.16 + rand() * 0.06, y: 0.30 + rand() * 0.12 },
      { x: 0.36 + (rand() - 0.5) * 0.08, y: 0.22 + rand() * 0.08 },
      { x: 0.56 + (rand() - 0.5) * 0.08, y: 0.36 + (rand() - 0.5) * 0.08 },
    ]);
    arcs.push([
      { x: 0.48 + (rand() - 0.5) * 0.08, y: 0.56 + (rand() - 0.5) * 0.08 },
      { x: 0.68 + (rand() - 0.5) * 0.06, y: 0.42 + (rand() - 0.5) * 0.08 },
      { x: 0.84 + (rand() - 0.5) * 0.05, y: 0.54 + (rand() - 0.5) * 0.10 },
    ]);
    arcs.push([
      { x: 0.20 + rand() * 0.06, y: 0.74 + (rand() - 0.5) * 0.08 },
      { x: 0.46 + (rand() - 0.5) * 0.08, y: 0.76 + (rand() - 0.5) * 0.08 },
      { x: 0.74 + (rand() - 0.5) * 0.08, y: 0.74 + (rand() - 0.5) * 0.08 },
    ]);
  }

  const canPlace = (x, y, rad, pad) => {
    if (x < 0.11 || x > 0.89 || y < 0.12 || y > 0.88) return false;
    for (let i = 0; i < islands.length; i += 1) {
      if (Math.hypot(islands[i].x - x, islands[i].y - y) < (islands[i].rx + rad) * pad) return false;
    }
    return true;
  };

  for (let a = 0; a < arcs.length; a += 1) {
    const [p0, p1, p2] = arcs[a];
    const majorCount = a === 0 ? 2 : 1;
    for (let m = 0; m < majorCount; m += 1) {
      const t = majorCount === 1 ? 0.45 + (rand() - 0.5) * 0.25 : m === 0 ? 0.24 + rand() * 0.14 : 0.68 + rand() * 0.14;
      const pt = quadBezier(p0, p1, p2, t);
      const ang = Math.atan2(pt.ty, pt.tx) + (rand() - 0.5) * 0.5;
      const rx = 0.095 + rand() * 0.032;
      const ry = 0.055 + rand() * 0.022;
      if (canPlace(pt.x, pt.y, rx, 0.92)) islands.push(makeBlob(pt.x, pt.y, rx, ry, ang, 1.05, 1.05));
    }
  }

  for (let tries = 0; tries < 90 && islands.length < 13; tries += 1) {
    const [p0, p1, p2] = arcs[Math.floor(rand() * arcs.length)];
    const pt = quadBezier(p0, p1, p2, 0.06 + rand() * 0.88);
    const len = Math.hypot(pt.tx, pt.ty) || 1;
    const off = (rand() - 0.5) * 0.16;
    const x = pt.x + (-pt.ty / len) * off;
    const y = pt.y + (pt.tx / len) * off;
    const rx = 0.048 + rand() * 0.028;
    const ry = 0.032 + rand() * 0.020;
    if (canPlace(x, y, rx, 0.98)) {
      islands.push(makeBlob(x, y, rx, ry, Math.atan2(pt.ty, pt.tx) + (rand() - 0.5) * 0.9, 0.92, 1.15));
    }
  }

  const baseLen = islands.length;
  for (let tries = 0; tries < 100 && islands.length < baseLen + 10; tries += 1) {
    const parent = islands[Math.floor(rand() * Math.min(baseLen, islands.length))];
    if (!parent) break;
    const a = rand() * Math.PI * 2;
    const dist = parent.rx * (1.25 + rand() * 0.75);
    const x = parent.x + Math.cos(a) * dist;
    const y = parent.y + Math.sin(a) * dist * 0.85;
    const rx = 0.024 + rand() * 0.018;
    const ry = 0.018 + rand() * 0.013;
    if (canPlace(x, y, rx, 1.02)) {
      islands.push(makeBlob(x, y, rx * 1.18, ry * 1.18, rand() * Math.PI, 0.88, 0.95));
    }
  }
  return { islands };
}

function buildContinentsLayout(rand) {
  const blobs = [
    makeBlob(0.24 + (rand() - 0.5) * 0.04, 0.44 + (rand() - 0.5) * 0.06, 0.18, 0.28, (rand() - 0.5) * 0.35, 1.04, 0.95),
    makeBlob(0.26 + (rand() - 0.5) * 0.05, 0.70 + (rand() - 0.5) * 0.05, 0.13, 0.15, 0.3, 0.92, 1.0),
    makeBlob(0.75 + (rand() - 0.5) * 0.04, 0.46 + (rand() - 0.5) * 0.06, 0.20, 0.29, (rand() - 0.5) * 0.35, 1.06, 0.95),
    makeBlob(0.70 + (rand() - 0.5) * 0.05, 0.25 + (rand() - 0.5) * 0.04, 0.14, 0.13, -0.25, 0.94, 1.0),
  ];

  const straitIslands = [];
  for (let i = 0; i < 6; i += 1) {
    straitIslands.push(
      makeBlob(0.44 + rand() * 0.13, 0.34 + i * 0.07 + (rand() - 0.5) * 0.04, 0.028 + rand() * 0.022, 0.022 + rand() * 0.016, rand() * Math.PI, 0.84, 1.1)
    );
  }
  for (let i = 0; i < 4; i += 1) {
    straitIslands.push(
      makeBlob(0.56 + i * 0.075, 0.83 + (rand() - 0.5) * 0.03, 0.032 + rand() * 0.018, 0.020 + rand() * 0.012, (rand() - 0.5) * 0.6, 0.82, 1.1)
    );
  }
  return { blobs, straitIslands };
}

function buildInlandSeaLayout(rand) {
  const seaX = 0.48 + (rand() - 0.5) * 0.06;
  const seaY = 0.50 + (rand() - 0.5) * 0.06;
  const straitAngle = (rand() > 0.5 ? 0 : Math.PI) + (rand() - 0.5) * 0.7;
  const innerIslands = [];
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + rand() * 0.9;
    const r = 0.04 + rand() * 0.085;
    innerIslands.push(
      makeBlob(seaX + Math.cos(a) * r, seaY + Math.sin(a) * r * 0.85, 0.036 + rand() * 0.022, 0.028 + rand() * 0.018, rand() * Math.PI, 0.96, 0.95)
    );
  }
  return { seaX, seaY, straitAngle, innerIslands };
}

export function createLandformLayout(archetype, rand, params = {}) {
  if (archetype === 'archipelago') return buildArchipelagoLayout(rand);
  if (archetype === 'continents') return buildContinentsLayout(rand);
  if (archetype === 'inland_sea') return buildInlandSeaLayout(rand);
  return createPangaeaLayout(params.pangaeaSubtype, rand);
}

export function sampleLandformField(archetype, nx, ny, noiseA, noiseB, layout) {
  if (archetype === 'pangaea') {
    return samplePangaeaField(nx, ny, noiseA, noiseB, layout);
  }

  const wx = nx + fbm2D(noiseA, nx * 3.4 + 1.7, ny * 2.8 - 0.9, 3) * 0.052;
  const wy = ny + fbm2D(noiseB, nx * 3.1 - 2.3, ny * 3.2 + 1.4, 3) * 0.052;
  const rxEdge = (wx - 0.5) / 0.48;
  const ryEdge = (wy - 0.5) / 0.47;
  const oceanFade = clamp01(1 - Math.pow(Math.max(0, (Math.hypot(rxEdge, ryEdge) - 0.78) / 0.30), 2.1));

  if (archetype === 'archipelago') {
    let best = 0;
    let second = 0;
    for (let i = 0; i < layout.islands.length; i += 1) {
      const v = evaluateEllipseBlob(wx, wy, layout.islands[i]);
      if (v > best) { second = best; best = v; }
      else if (v > second) { second = v; }
    }
    const straitCarve = second > 0.28 ? (second - 0.28) * 0.42 : 0;
    const fineCoast = (fbm2D(noiseA, nx * 6.5, ny * 5.2, 3) * 0.5 + 0.5) * 0.16;
    return { landMask: clamp01((best - straitCarve) * 0.96 + (best > 0.18 ? fineCoast : 0)) * oceanFade, tectonicRidge: 0 };
  }

  if (archetype === 'inland_sea') {
    const dx = (wx - layout.seaX) / 0.44;
    const dy = (wy - layout.seaY) / 0.42;
    const dist = Math.hypot(dx, dy);
    const ring = clamp01(1 - Math.abs(dist - 0.66) / 0.36);
    let angDiff = Math.abs(Math.atan2(dy, dx) - layout.straitAngle);
    if (angDiff > Math.PI) angDiff = Math.PI * 2 - angDiff;
    const straitCut = dist > 0.32 ? smoothstep(0.18, 0.42, angDiff) : 1;
    let innerVal = 0;
    for (let i = 0; i < layout.innerIslands.length; i += 1) {
      innerVal = Math.max(innerVal, evaluateEllipseBlob(wx, wy, layout.innerIslands[i]));
    }
    return { landMask: clamp01(Math.max(ring * straitCut * 1.06, innerVal * 0.95)) * oceanFade, tectonicRidge: 0 };
  }

  let best = 0;
  for (let i = 0; i < layout.blobs.length; i += 1) best = Math.max(best, evaluateEllipseBlob(wx, wy, layout.blobs[i]));
  for (let i = 0; i < layout.straitIslands.length; i += 1) best = Math.max(best, evaluateEllipseBlob(wx, wy, layout.straitIslands[i]));
  return { landMask: clamp01(best) * oceanFade, tectonicRidge: 0 };
}
