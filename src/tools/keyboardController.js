/**
 * Обработка клавиатуры:
 * хоткеи инструментов (V/B/T/R/N/L/M/E/F/Esc), история (Ctrl+Z / Ctrl+Y) и панорамирование WASD/стрелками.
 */
export class KeyboardController {
  constructor({ store, camera, renderer, history, actions }) {
    this.store = store;
    this.camera = camera;
    this.renderer = renderer;
    this.history = history;
    this.actions = actions;
    this.pressedKeys = new Set();

    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
    window.addEventListener('blur', () => this.pressedKeys.clear());
    this.renderer.addFrameHook((dt) => this.handleKeyPan(dt));
  }

  isTextFieldFocused() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  onKeyDown(e) {
    const key = e.key.toLowerCase();

    if (e.key === 'Escape') {
      if (this.isTextFieldFocused()) {
        document.activeElement.blur();
        return;
      }
      const { ui } = this.store.state;
      if (ui.linkingTradeFromCityId) {
        ui.linkingTradeFromCityId = null;
        this.store.emit('ui', { reason: 'trade-link-cancelled' });
      } else if (ui.metroLinkFromStationId) {
        ui.metroLinkFromStationId = null;
        this.store.emit('ui', { reason: 'metro-link-cancelled' });
      } else if (ui.spaceLinkFromSystemId) {
        ui.spaceLinkFromSystemId = null;
        this.store.emit('ui', { reason: 'space-link-cancelled' });
      } else if (ui.focusNationId) {
        this.actions.exitFocus();
      } else if (ui.generatorPanelOpen) {
        ui.generatorPanelOpen = false;
        this.store.emit('ui', { reason: 'generator-panel-closed' });
      } else if (ui.nationsPanelOpen) {
        ui.nationsPanelOpen = false;
        this.store.emit('ui', { reason: 'nations-panel-closed' });
      }
      return;
    }

    if (this.isTextFieldFocused()) return;

    if (e.ctrlKey || e.metaKey) {
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        this.history.undo();
        return;
      }
      if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        this.history.redo();
        return;
      }
    }

    this.pressedKeys.add(e.code);

    const hk = this.store.state.config.hotkeys;
    if (key === hk.select) this.actions.setActiveTool('select');
    else if (key === hk.brush) this.actions.setActiveTool('brush');
    else if (key === hk.terrain) this.actions.setActiveTool('terrain');
    else if (key === hk.metro) this.actions.setActiveTool('metro');
    else if (key === hk.nations) this.actions.setActiveTool('nations');
    else if (key === hk.legion) this.actions.setActiveTool('legion');
    else if (key === hk.marker) this.actions.setActiveTool('marker');
    else if (key === hk.eraser) this.actions.setActiveTool('eraser');
    else if (key === hk.focus) this.triggerFocusHotkey();
  }

  onKeyUp(e) {
    this.pressedKeys.delete(e.code);
  }

  triggerFocusHotkey() {
    const sel = this.store.state.ui.selection;
    if (!sel) return;
    if (sel.type === 'province' || sel.type === 'tunnel') {
      const ownerId = this.store.getProvinceOwnerId(sel.id);
      if (ownerId) this.actions.focusOnNation(ownerId);
    } else if (sel.type === 'legion') {
      const leg = this.store.getCurrentTurn()?.legions.find((l) => l.id === sel.id);
      if (leg) this.actions.focusOnNation(leg.nationId);
    } else if (sel.type === 'city') {
      const city = this.store.getCityById(sel.id);
      const ownerId = city ? this.store.getProvinceOwnerId(city.provinceId) : null;
      if (ownerId) this.actions.focusOnNation(ownerId);
    }
  }

  handleKeyPan(dt) {
    if (this.pressedKeys.size === 0 || this.isTextFieldFocused()) return;

    let dx = 0;
    let dy = 0;
    if (this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp')) dy -= 1;
    if (this.pressedKeys.has('KeyS') || this.pressedKeys.has('ArrowDown')) dy += 1;
    if (this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft')) dx -= 1;
    if (this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight')) dx += 1;

    if (dx === 0 && dy === 0) return;

    const len = Math.hypot(dx, dy);
    const speed = this.store.state.config.camera.panKeySpeed / this.store.state.ui.camera.zoom;
    this.camera.panByWorldDelta((dx / len) * speed * dt, (dy / len) * speed * dt);
  }
}
