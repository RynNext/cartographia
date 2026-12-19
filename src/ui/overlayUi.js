/**
 * Лёгкие вспомогательные оверлеи:
 * - верхний баннер выхода из режима фокуса на державе («Вернуться к карте мира»)
 * - всплывающая подсказка (Tooltip) при наведении на маркеры и города
 * - короткие системные уведомления (Toast)
 */
function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class OverlayUI {
  constructor({ focusBannerEl, tooltipEl, toastEl, store }) {
    this.focusBannerEl = focusBannerEl;
    this.tooltipEl = tooltipEl;
    this.toastEl = toastEl;
    this.store = store;
    this.onExitFocus = null;

    this.focusBannerEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="exit-focus"]') && this.onExitFocus) {
        this.onExitFocus();
      }
    });

    this.store.subscribe('ui', () => this.renderFocusBanner());
    this.store.subscribe('all', () => this.renderFocusBanner());
    this.store.subscribe('hover', (_, hoverEntity) => this.renderTooltip(hoverEntity));

    this.renderFocusBanner();
  }

  setExitFocusHandler(fn) {
    this.onExitFocus = fn;
  }

  renderFocusBanner() {
    const focusId = this.store.state.ui.focusNationId;
    const nation = this.store.getNationById(focusId);

    if (!nation) {
      this.focusBannerEl.classList.add('hidden');
      return;
    }

    this.focusBannerEl.innerHTML = `
      <span class="nation-swatch" style="background:${nation.color}"></span>
      <span style="font-weight:600;font-size:12px">Фокус: ${escapeHtml(nation.name)}</span>
      <button class="btn btn--primary" style="height:26px;padding:0 10px" data-action="exit-focus">
        Вернуться к карте мира (Esc)
      </button>
    `;
    this.focusBannerEl.classList.remove('hidden');
  }

  renderTooltip(hoverEntity) {
    if (!hoverEntity || this.store.state.ui.draggingLegionId) {
      this.tooltipEl.classList.add('hidden');
      return;
    }

    const turn = this.store.getCurrentTurn();
    let html = '';

    if (hoverEntity.type === 'marker') {
      const marker = turn?.markers.find((m) => m.id === hoverEntity.id);
      if (marker) {
        const typeInfo =
          this.store.state.config.markers.types[marker.type] ||
          this.store.state.config.markers.types.capital;
        html = `
          <div style="display:flex;align-items:center;gap:6px;font-weight:600;color:${typeInfo.color}">
            <span>${typeInfo.symbol}</span>
            <span>${escapeHtml(marker.title)}</span>
          </div>
          ${
            marker.description
              ? `<div style="margin-top:4px;color:var(--text-secondary)">${escapeHtml(marker.description)}</div>`
              : `<div style="margin-top:2px;color:var(--text-muted)">${typeInfo.label}</div>`
          }
        `;
      }
    } else if (hoverEntity.type === 'city') {
      const city = turn?.cities?.find((c) => c.id === hoverEntity.id);
      if (city) {
        const cfg = this.store.state.config.cities;
        const typeInfo = cfg.types[city.type] || cfg.types.city;
        const statusInfo = cfg.statuses[city.status] || cfg.statuses.normal;
        html = `
          <div style="display:flex;align-items:center;gap:6px;font-weight:600;color:${typeInfo.color}">
            <span>${typeInfo.symbol}</span>
            <span>${escapeHtml(city.name)}</span>
          </div>
          <div style="margin-top:3px;color:var(--text-secondary)">
            ${typeInfo.label} · Нас.: ${Number(city.population || 0).toLocaleString('ru-RU')}<br/>
            Укрепления: ${city.fortification}/5 · <span style="color:${statusInfo.color}">${statusInfo.label}</span>
          </div>
        `;
      }
    }

    if (!html) {
      this.tooltipEl.classList.add('hidden');
      return;
    }

    this.tooltipEl.innerHTML = html;
    this.tooltipEl.classList.remove('hidden');

    const pad = 14;
    const rect = this.tooltipEl.getBoundingClientRect();
    const maxX = window.innerWidth - rect.width - 12;
    const maxY = window.innerHeight - rect.height - 12;
    const x = Math.max(12, Math.min(hoverEntity.screenX + pad, maxX));
    const y = Math.max(12, Math.min(hoverEntity.screenY + pad, maxY));

    this.tooltipEl.style.left = `${x}px`;
    this.tooltipEl.style.top = `${y}px`;
  }

  notify(message, durationMs = 2400) {
    const item = document.createElement('div');
    item.className = 'toast';
    item.textContent = message;
    this.toastEl.appendChild(item);

    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transition = 'opacity 180ms ease';
      setTimeout(() => item.remove(), 200);
    }, durationMs);
  }
}
