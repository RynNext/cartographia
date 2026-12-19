/**
 * Контроллер камеры 2D-холста:
 * преобразование координат экран↔мир, зум строго в точку под курсором,
 * панорамирование мышью/клавиатурой и плавный перелёт (lerp) с учётом высоты TopBar.
 */
export class CameraController {
  constructor(store) {
    this.store = store;
    this.flyTarget = null;
  }

  getCamera() {
    return this.store.state.ui.camera;
  }

  getConfig() {
    return this.store.state.config.camera;
  }

  getTopBarInset(viewportHeight) {
    if (typeof document === 'undefined' || typeof getComputedStyle === 'undefined') return 0;
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--topbar-actual-height');
    const barH = parseFloat(raw);
    const safeH = Number.isFinite(barH) && barH > 0 ? barH + 18 : 68;
    return Math.min(viewportHeight * 0.24, safeH);
  }

  clampZoom(zoom) {
    const { minZoom, maxZoom } = this.getConfig();
    return Math.max(minZoom, Math.min(maxZoom, zoom));
  }

  cancelFly() {
    this.flyTarget = null;
  }

  markDirty() {
    this.store.state.runtime.dirtyCanvas = true;
  }

  screenToWorld(sx, sy, viewportWidth, viewportHeight) {
    const cam = this.getCamera();
    return {
      x: (sx - viewportWidth / 2) / cam.zoom + cam.x,
      y: (sy - viewportHeight / 2) / cam.zoom + cam.y,
    };
  }

  worldToScreen(wx, wy, viewportWidth, viewportHeight) {
    const cam = this.getCamera();
    return {
      x: (wx - cam.x) * cam.zoom + viewportWidth / 2,
      y: (wy - cam.y) * cam.zoom + viewportHeight / 2,
    };
  }

  panByScreenDelta(dx, dy) {
    const cam = this.getCamera();
    this.cancelFly();
    cam.x -= dx / cam.zoom;
    cam.y -= dy / cam.zoom;
    this.markDirty();
  }

  panByWorldDelta(dx, dy) {
    const cam = this.getCamera();
    this.cancelFly();
    cam.x += dx;
    cam.y += dy;
    this.markDirty();
  }

  zoomAtScreenPoint(sx, sy, factor, viewportWidth, viewportHeight) {
    const cam = this.getCamera();
    const nextZoom = this.clampZoom(cam.zoom * factor);
    if (Math.abs(nextZoom - cam.zoom) < 1e-6) return;

    this.cancelFly();
    const worldBefore = this.screenToWorld(sx, sy, viewportWidth, viewportHeight);
    cam.zoom = nextZoom;
    cam.x = worldBefore.x - (sx - viewportWidth / 2) / nextZoom;
    cam.y = worldBefore.y - (sy - viewportHeight / 2) / nextZoom;
    this.markDirty();
  }

  computeFitTarget(bounds, viewportWidth, viewportHeight, paddingFactor) {
    if (!bounds) return null;
    const cfg = this.getConfig();
    const pad = paddingFactor ?? cfg.focusPaddingFactor;
    const topInset = this.getTopBarInset(viewportHeight);
    const usableH = Math.max(120, viewportHeight - topInset);
    const safeW = Math.max(1, bounds.width || bounds.maxX - bounds.minX || 1);
    const safeH = Math.max(1, bounds.height || bounds.maxY - bounds.minY || 1);
    const zoom = this.clampZoom(Math.min((viewportWidth * pad) / safeW, (usableH * pad) / safeH));
    const cx = bounds.cx ?? (bounds.minX + bounds.maxX) / 2;
    const cy = bounds.cy ?? (bounds.minY + bounds.maxY) / 2;

    // Смещаем камеру чуть вверх в мировых координатах, чтобы карта оказалась строго по центру ПОД TopBar
    return {
      x: cx,
      y: cy - (topInset * 0.5) / zoom,
      zoom,
    };
  }

  fitBoundsImmediate(bounds, viewportWidth, viewportHeight, paddingFactor) {
    const target = this.computeFitTarget(bounds, viewportWidth, viewportHeight, paddingFactor);
    if (!target) return;

    this.cancelFly();
    const cam = this.getCamera();
    cam.x = target.x;
    cam.y = target.y;
    cam.zoom = target.zoom;
    this.markDirty();
  }

  flyToBounds(bounds, viewportWidth, viewportHeight, paddingFactor) {
    const target = this.computeFitTarget(bounds, viewportWidth, viewportHeight, paddingFactor);
    if (!target) return;

    this.flyTarget = target;
    this.markDirty();
  }

  update(dt) {
    if (!this.flyTarget) return;

    const cam = this.getCamera();
    const { flyLerpSpeed } = this.getConfig();
    const alpha = 1 - Math.exp(-flyLerpSpeed * dt);

    const dx = this.flyTarget.x - cam.x;
    const dy = this.flyTarget.y - cam.y;
    const dz = this.flyTarget.zoom - cam.zoom;

    if (Math.hypot(dx, dy) < 0.5 && Math.abs(dz) < 0.002) {
      cam.x = this.flyTarget.x;
      cam.y = this.flyTarget.y;
      cam.zoom = this.flyTarget.zoom;
      this.flyTarget = null;
      this.markDirty();
      return;
    }

    cam.x += dx * alpha;
    cam.y += dy * alpha;
    cam.zoom += dz * alpha;
    this.markDirty();
  }
}
