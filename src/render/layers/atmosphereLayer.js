/**
 * Атмосферный экранный оверлей:
 * - в Фэнтези: виньетка (Баланс и Графика), текстура пергамента и тонкая декоративная рамка атласа (Графика)
 * - в Космосе и Метро: работает в профиле «Графика» без изменений.
 */

export class AtmosphereRenderer {
  constructor() {
    this.grainPattern = null;
    this.grainCanvas = null;
  }

  ensureGrainTile(size) {
    if (this.grainCanvas) return this.grainCanvas;
    const tile = document.createElement('canvas');
    tile.width = size;
    tile.height = size;
    const tCtx = tile.getContext('2d');
    const img = tCtx.createImageData(size, size);
    const data = img.data;

    let seed = 1337;
    for (let i = 0; i < data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const v = (seed >>> 24) & 255;
      data[i] = v;
      data[i + 1] = Math.max(0, v - 8);
      data[i + 2] = Math.max(0, v - 18);
      data[i + 3] = 255;
    }
    tCtx.putImageData(img, 0, 0);
    this.grainCanvas = tile;
    return tile;
  }

  drawAtlasFrame(ctx, width, height, render) {
    const pad = 4;
    ctx.strokeStyle = render.atlasFrameInner;
    ctx.lineWidth = 3;
    ctx.strokeRect(pad + 1, pad + 1, width - (pad + 1) * 2, height - (pad + 1) * 2);

    ctx.strokeStyle = render.atlasFrameOuter;
    ctx.lineWidth = 1.25;
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
  }

  render(ctx, state, viewport, profile, options = {}) {
    if (options.isExport) return;
    const isFantasy = state.map.kind === 'terrain';
    const drawGrain = Boolean(profile.atmosphere) && state.map.kind !== 'space';
    const drawVignette = isFantasy ? Boolean(profile.vignette || profile.atmosphere) : Boolean(profile.atmosphere);
    if (!drawGrain && !drawVignette) return;

    const { render } = state.config;
    const { width, height, dpr } = viewport;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (drawGrain) {
      const tile = this.ensureGrainTile(render.grainTileSize || 64);
      if (!this.grainPattern) {
        this.grainPattern = ctx.createPattern(tile, 'repeat');
      }
      if (this.grainPattern) {
        ctx.globalAlpha = render.grainAlpha;
        ctx.fillStyle = this.grainPattern;
        ctx.fillRect(0, 0, width, height);
      }
    }

    if (drawVignette) {
      const cx = width * 0.5;
      const cy = height * 0.5;
      const outerR = Math.hypot(cx, cy);
      const innerR = outerR * render.vignetteInnerRatio;

      const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, render.vignetteColor);

      ctx.globalAlpha = 1;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    if (isFantasy && profile.atmosphere) {
      this.drawAtlasFrame(ctx, width, height, render);
    }

    ctx.restore();
  }
}
