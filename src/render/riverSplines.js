/**
 * Сглаживание рек фэнтези-атласа квадратичными B-сплайнами (кривыми Безье):
 * объединяет смежные сегменты рек в непрерывные цепочки и рисует их
 * с плавным утолщением от истока в горах к устью, тёмной кромкой и бликом.
 */

function ptKey(x, y) {
  return `${Math.round(x * 2)},${Math.round(y * 2)}`;
}

function buildRiverChains(rivers) {
  const byStart = new Map();
  for (let i = 0; i < rivers.length; i += 1) {
    const k = ptKey(rivers[i].x1, rivers[i].y1);
    if (!byStart.has(k)) byStart.set(k, []);
    byStart.get(k).push(i);
  }

  const used = new Uint8Array(rivers.length);
  const chains = [];

  for (let i = 0; i < rivers.length; i += 1) {
    if (used[i]) continue;
    used[i] = 1;
    const chain = [rivers[i]];
    let curr = rivers[i];

    while (true) {
      const nextList = byStart.get(ptKey(curr.x2, curr.y2));
      if (!nextList) break;
      let chosen = -1;
      for (let n = 0; n < nextList.length; n += 1) {
        if (!used[nextList[n]]) {
          chosen = nextList[n];
          break;
        }
      }
      if (chosen < 0) break;
      used[chosen] = 1;
      curr = rivers[chosen];
      chain.push(curr);
    }
    chains.push(chain);
  }
  return chains;
}

export function renderSmoothRivers(ctx, rivers, renderCfg, invScale, useSplines) {
  if (!rivers || rivers.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const calcW = (flow, mul) =>
    Math.max(
      0.55,
      Math.min(renderCfg.riverMaxWidth, renderCfg.riverMinWidth + Math.sqrt(flow || 1) * renderCfg.riverFlowScale) *
        invScale *
        mul
    );

  if (!useSplines) {
    ctx.strokeStyle = renderCfg.riverColor;
    for (let i = 0; i < rivers.length; i += 1) {
      const seg = rivers[i];
      ctx.lineWidth = calcW(seg.flow, 1.0);
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const chains = buildRiverChains(rivers);
  const passes = [
    { style: renderCfg.riverBankColor, widthMul: 1.48 },
    { style: renderCfg.riverColor, widthMul: 1.0 },
    { style: renderCfg.riverHighlightColor, widthMul: 0.34 },
  ];

  for (let p = 0; p < passes.length; p += 1) {
    ctx.strokeStyle = passes[p].style;
    const mul = passes[p].widthMul;

    for (let c = 0; c < chains.length; c += 1) {
      const chain = chains[c];
      const len = chain.length;
      if (len === 1) {
        const s = chain[0];
        ctx.lineWidth = calcW(s.flow, mul);
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();
        continue;
      }

      // Начальный участок истока: V[0] -> M[0]
      const first = chain[0];
      const m0x = (first.x1 + first.x2) * 0.5;
      const m0y = (first.y1 + first.y2) * 0.5;
      ctx.lineWidth = calcW(first.flow, mul);
      ctx.beginPath();
      ctx.moveTo(first.x1, first.y1);
      ctx.lineTo(m0x, m0y);
      ctx.stroke();

      // Плавные квадратичные B-сплайны вокруг внутренних вершин без перекрытий
      for (let i = 0; i < len - 1; i += 1) {
        const a = chain[i];
        const b = chain[i + 1];
        const ax = (a.x1 + a.x2) * 0.5;
        const ay = (a.y1 + a.y2) * 0.5;
        const bx = (b.x1 + b.x2) * 0.5;
        const by = (b.y1 + b.y2) * 0.5;
        ctx.lineWidth = calcW(((a.flow || 1) + (b.flow || 1)) * 0.5, mul);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(a.x2, a.y2, bx, by);
        ctx.stroke();
      }

      // Конечный участок устья: M[last] -> V[last]
      const last = chain[len - 1];
      const mlX = (last.x1 + last.x2) * 0.5;
      const mlY = (last.y1 + last.y2) * 0.5;
      ctx.lineWidth = calcW(last.flow, mul);
      ctx.beginPath();
      ctx.moveTo(mlX, mlY);
      ctx.lineTo(last.x2, last.y2);
      ctx.stroke();
    }
  }
  ctx.restore();
}
