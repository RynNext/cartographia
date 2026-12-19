/**
 * Выдвижная панель «Державы (N)»:
 * список стран, выбор активной державы для кисти, быстрый фокус и создание новой страны.
 */
function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pickNextDefaultColor(existingCount) {
  const palette = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#84cc16'];
  return palette[existingCount % palette.length];
}

export class NationsPanelUI {
  constructor({ container, store, actions }) {
    this.container = container;
    this.store = store;
    this.actions = actions;

    this.bindEvents();
    this.render();

    this.store.subscribe('ui', () => this.render());
    this.store.subscribe('map', () => {
      if (this.store.state.ui.nationsPanelOpen) this.render();
    });
    this.store.subscribe('all', () => this.render());
  }

  bindEvents() {
    this.container.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="close-nations"]')) {
        this.store.state.ui.nationsPanelOpen = false;
        this.store.emit('ui', { reason: 'nations-panel-closed' });
        return;
      }

      const focusBtn = e.target.closest('[data-focus-nation]');
      if (focusBtn) {
        e.stopPropagation();
        this.actions.focusOnNation(focusBtn.dataset.focusNation);
        return;
      }

      const item = e.target.closest('[data-select-nation]');
      if (item) {
        this.actions.setActiveNation(item.dataset.selectNation);
      }
    });

    this.container.addEventListener('submit', (e) => {
      if (!e.target.matches('[data-role="create-nation-form"]')) return;
      e.preventDefault();
      const form = e.target;
      const created = this.actions.createNation({
        name: form.elements.name.value,
        color: form.elements.color.value,
        rulerName: form.elements.rulerName.value,
        rulerTitle: form.elements.rulerTitle.value,
        description: form.elements.description.value,
      });
      if (created) form.reset();
    });
  }

  render() {
    const { ui, nations } = this.store.state;
    const isOpen = ui.nationsPanelOpen;
    this.container.classList.toggle('hidden', !isOpen);
    if (!isOpen) return;

    const nationList = Object.values(nations);
    const nextColor = pickNextDefaultColor(nationList.length);

    this.container.innerHTML = `
      <div class="panel-header">
        <h3 class="panel-header__title">Державы (${nationList.length})</h3>
        <button class="btn btn--icon" data-action="close-nations" title="Закрыть (Esc)">✕</button>
      </div>

      <div class="panel-body">
        <div style="display:flex;flex-direction:column;gap:6px">
          ${nationList
            .map((n) => {
              const stats = this.store.getNationStats(n.id);
              const isActive = ui.activeNationId === n.id;
              return `
                <div class="nation-item ${isActive ? 'is-active' : ''}" data-select-nation="${n.id}">
                  <div class="nation-item__meta">
                    <span class="nation-swatch" style="background:${n.color}"></span>
                    <div style="min-width:0">
                      <div class="nation-item__name">${escapeHtml(n.name)}</div>
                      <div style="font-size:11px;color:var(--text-muted)">
                        Пров: ${stats.provinceCount} · Армия: ${stats.totalArmy.toLocaleString('ru-RU')}
                      </div>
                    </div>
                  </div>
                  <button
                    class="btn"
                    style="height:24px;padding:0 8px;font-size:11px"
                    data-focus-nation="${n.id}"
                    title="Фокус на державе (F)"
                  >Фокус</button>
                </div>
              `;
            })
            .join('')}
        </div>

        <form class="pro-section" data-role="create-nation-form">
          <div class="field__label">Новая держава</div>

          <div class="field field--row">
            <input
              type="color"
              name="color"
              class="color-input"
              value="${nextColor}"
              title="Цвет державы"
            />
            <input
              type="text"
              name="name"
              class="input"
              placeholder="Название страны"
              required
            />
          </div>

          <div class="field field--row">
            <input
              type="text"
              name="rulerName"
              class="input"
              placeholder="Имя правителя"
            />
            <input
              type="text"
              name="rulerTitle"
              class="input"
              placeholder="Титул"
            />
          </div>

          <div class="field">
            <textarea
              name="description"
              class="textarea"
              style="min-height:60px"
              placeholder="Краткое описание / лор державы..."
            ></textarea>
          </div>

          <button type="submit" class="btn btn--primary" style="width:100%">+ Создать державу</button>
        </form>
      </div>
    `;
  }
}