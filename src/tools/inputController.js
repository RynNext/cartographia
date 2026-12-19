import {
  findCityAt,
  findLegionAt,
  findMarkerAt,
  findMetroTunnelAt,
  findProvinceAt,
} from '../core/spatial.js';
import { KeyboardController } from './keyboardController.js';
import { updateHoverState } from './hoverTracker.js';

/**
 * Контроллер ввода мышью: pan, zoom, кисти, терраформинг (T), конструктор Космоса/Метро (R),
 * Drag & Drop отрядов, выбор городов/систем/станций/туннелей и Alt+ЛКМ пипетка.
 */
export class InputController {
  constructor({ canvas, store, camera, renderer, history, actions, terraform, metroActions, spaceActions }) {
    this.canvas = canvas;
    this.store = store;
    this.camera = camera;
    this.renderer = renderer;
    this.history = history;
    this.actions = actions;
    this.terraform = terraform;
    this.metroActions = metroActions;
    this.spaceActions = spaceActions;

    this.isPanning = false;
    this.panLastX = 0;
    this.panLastY = 0;
    this.isPainting = false;
    this.paintButton = 0;
    this.strokeChanged = false;
    this.dragCandidate = null;

    this.keyboard = new KeyboardController({ store, camera, renderer, history, actions });
    this.bindEvents();
  }

  bindEvents() {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
    window.addEventListener('mousemove', (e) => this.onMouseMove(e));
    window.addEventListener('mouseup', (e) => this.onMouseUp(e));
    this.canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    this.canvas.addEventListener('dblclick', (e) => this.onDoubleClick(e));
  }

  getWorldPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    return { sx, sy, world: this.camera.screenToWorld(sx, sy, this.renderer.width, this.renderer.height) };
  }

  findTunnel(world) {
    const s = this.store.state;
    if (s.map.kind !== 'metro') return null;
    const tol = s.config.render.metroTunnelHitTolerance / Math.sqrt(s.ui.camera.zoom);
    return findMetroTunnelAt(s.map.metro.tunnels, s.map.provinces, world.x, world.y, tol);
  }

  updateCursor() {
    const ui = this.store.state.ui;
    if (this.isPanning || ui.draggingLegionId) { this.canvas.style.cursor = 'grabbing'; return; }
    if (ui.linkingTradeFromCityId || ui.metroLinkFromStationId || ui.spaceLinkFromSystemId) {
      this.canvas.style.cursor = 'crosshair';
      return;
    }
    if (['brush', 'eraser', 'terrain', 'metro', 'legion', 'marker'].includes(ui.activeTool)) {
      this.canvas.style.cursor = 'crosshair';
      return;
    }
    this.canvas.style.cursor = ui.hoverEntity || ui.hoverTunnelId ? 'pointer' : 'default';
  }

  onMouseDown(e) {
    const s = this.store.state;
    const isTerrainTool = s.ui.activeTool === 'terrain';
    const isTerrainRmb =
      isTerrainTool && e.button === 2 && (s.ui.terraformMode === 'relief' || s.ui.terraformMode === 'river');

    if (e.button === 1 || (e.button === 2 && !isTerrainRmb)) {
      e.preventDefault();
      this.isPanning = true;
      this.panLastX = e.clientX;
      this.panLastY = e.clientY;
      this.updateCursor();
      return;
    }
    if (e.button !== 0 && !isTerrainRmb) return;

    const { world } = this.getWorldPos(e);
    const turn = this.store.getCurrentTurn();
    if (!turn) return;

    if (isTerrainTool) {
      this.isPainting = true;
      this.paintButton = e.button;
      this.strokeChanged = this.terraform.applyAtWorldPos(world, e.button === 2);
      return;
    }

    const province = findProvinceAt(s.map.provinces, world.x, world.y);
    const tunnel = province ? null : this.findTunnel(world);

    if (s.ui.activeTool === 'metro') {
      if (s.map.kind === 'space' && this.spaceActions) this.spaceActions.applySpaceToolAt(world, province);
      else if (s.map.kind === 'metro') this.metroActions.applyMetroToolAt(world, province, tunnel);
      return;
    }

    if (e.altKey) {
      e.preventDefault();
      if (province) this.actions.pickNationFromProvince(province);
      else if (tunnel) this.metroActions.pickNationFromTunnel(tunnel);
      return;
    }

    const tool = s.ui.activeTool;
    if (tool === 'brush' || tool === 'eraser') {
      this.isPainting = true;
      this.paintButton = 0;
      const isEraser = tool === 'eraser';
      this.strokeChanged = province
        ? this.actions.paintAtProvince(province, isEraser)
        : tunnel
        ? this.metroActions.paintTunnel(tunnel, isEraser)
        : false;
      return;
    }

    if (tool === 'legion') {
      if (province) this.actions.placeLegionAt(province);
      else if (tunnel) this.metroActions.placeSquadOnTunnel(tunnel);
      else this.actions.placeLegionAt(null);
      return;
    }

    if (tool === 'marker') {
      this.actions.placeMarkerAt(world, province);
      return;
    }

    const city = findCityAt(turn.cities || [], world.x, world.y, s.ui.camera.zoom, s.config.cities);
    if (s.ui.linkingTradeFromCityId) {
      if (city) this.actions.connectTradeRoute(s.ui.linkingTradeFromCityId, city.id);
      else {
        s.ui.linkingTradeFromCityId = null;
        this.store.emit('ui', { reason: 'trade-link-cancelled' });
      }
      return;
    }

    const metroTunnels = s.map.kind === 'metro' ? s.map.metro.tunnels : null;
    const legion = findLegionAt(turn.legions, s.map.provinces, world.x, world.y, s.ui.camera.zoom, s.config.legions, metroTunnels);
    if (legion) {
      this.actions.selectEntity({ type: 'legion', id: legion.id });
      this.dragCandidate = { legionId: legion.id, startX: e.clientX, startY: e.clientY };
      return;
    }
    if (city) { this.actions.selectEntity({ type: 'city', id: city.id }); return; }

    const marker = findMarkerAt(turn.markers, world.x, world.y, s.ui.camera.zoom, s.config.markers);
    if (marker) { this.actions.selectEntity({ type: 'marker', id: marker.id }); return; }
    if (province) { this.actions.selectEntity({ type: 'province', id: province.id }); return; }
    if (tunnel) { this.actions.selectEntity({ type: 'tunnel', id: tunnel.id }); return; }

    if (s.ui.focusNationId) this.actions.exitFocus();
    else if (s.ui.selection) this.actions.selectEntity(null);
  }

  onMouseMove(e) {
    if (this.isPanning) {
      const dx = e.clientX - this.panLastX;
      const dy = e.clientY - this.panLastY;
      this.panLastX = e.clientX;
      this.panLastY = e.clientY;
      this.camera.panByScreenDelta(dx, dy);
      return;
    }

    const { world } = this.getWorldPos(e);
    const s = this.store.state;
    const turn = this.store.getCurrentTurn();
    if (!turn) return;

    if (this.dragCandidate) {
      if (Math.hypot(e.clientX - this.dragCandidate.startX, e.clientY - this.dragCandidate.startY) > 5) {
        s.ui.draggingLegionId = this.dragCandidate.legionId;
        s.ui.dragWorldPos = world;
        s.runtime.dirtyCanvas = true;
        this.updateCursor();
      }
    }

    const province = findProvinceAt(s.map.provinces, world.x, world.y);
    const tunnel = province ? null : this.findTunnel(world);

    if (this.isPainting) {
      if (s.ui.activeTool === 'terrain') {
        if (this.terraform.applyAtWorldPos(world, this.paintButton === 2)) this.strokeChanged = true;
      } else {
        const isEraser = s.ui.activeTool === 'eraser';
        const changed = province
          ? this.actions.paintAtProvince(province, isEraser)
          : tunnel
          ? this.metroActions.paintTunnel(tunnel, isEraser)
          : false;
        if (changed) this.strokeChanged = true;
      }
    }

    updateHoverState(this.store, e, world, province, tunnel, turn);
    this.updateCursor();
  }

  onMouseUp(e) {
    if (this.isPanning && (e.button === 1 || e.button === 2)) {
      this.isPanning = false;
      this.updateCursor();
      return;
    }

    if (this.isPainting && e.button === this.paintButton) {
      this.isPainting = false;
      if (this.strokeChanged) {
        this.history.commit();
        this.strokeChanged = false;
      }
    }

    if (e.button === 0 && this.dragCandidate) {
      const s = this.store.state;
      const draggedId = s.ui.draggingLegionId;
      if (draggedId) {
        const { world } = this.getWorldPos(e);
        const targetProv = findProvinceAt(s.map.provinces, world.x, world.y);
        const targetTun = targetProv ? null : this.findTunnel(world);
        this.actions.moveLegionToProvince(draggedId, targetProv || targetTun);
        s.ui.draggingLegionId = null;
        s.ui.dragWorldPos = null;
        s.runtime.dirtyCanvas = true;
      }
      this.dragCandidate = null;
      this.updateCursor();
    }
  }

  onWheel(e) {
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const step = this.store.state.config.camera.wheelZoomStep;
    const factor = e.deltaY < 0 ? step : 1 / step;
    this.camera.zoomAtScreenPoint(e.clientX - rect.left, e.clientY - rect.top, factor, this.renderer.width, this.renderer.height);
  }

  onDoubleClick(e) {
    if (this.store.state.ui.activeTool !== 'select') return;
    const { world } = this.getWorldPos(e);
    const province = findProvinceAt(this.store.state.map.provinces, world.x, world.y);
    const tunnel = province ? null : this.findTunnel(world);
    const targetId = province?.id || tunnel?.id;
    if (!targetId) return;
    const ownerId = this.store.getProvinceOwnerId(targetId);
    if (ownerId) this.actions.focusOnNation(ownerId);
  }
}
