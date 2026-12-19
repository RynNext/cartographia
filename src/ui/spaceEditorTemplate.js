/**
 * HTML-шаблон конструктора Космоса «Системы и Гиперлинии (R)» для правого инспектора:
 * добавление звёздных систем, прокладка гиперлиний и размещение туманностей.
 */

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const SPACE_MODES = [
  { id: 'add_system', label: '+ Система' },
  { id: 'add_hyperlane', label: '⇄ Гиперлиния' },
  { id: 'add_nebula', label: '☁ Туманность' },
];

export function buildSpaceEditorHtml(store) {
  const { ui, map, config } = store.state;
  const mode = ui.spaceToolMode || 'add_system';
  const starClasses = config.galaxy.starClasses;
  const linkSource = ui.spaceLinkFromSystemId ? store.getProvinceById(ui.spaceLinkFromSystemId) : null;
  const isSandbox = map.worldMode === 'infinite';

  const hints = {
    add_system: 'Клик в свободный космос создаёт новую звёздную систему выбранного класса. Сектора Вороного пересчитываются автоматически.',
    add_hyperlane: linkSource
      ? `Выбрана система «${escapeHtml(linkSource.name)}». Кликните по второй системе (Esc — отмена).`
      : 'Кликните по первой системе, затем по второй, чтобы проложить гиперлинию.',
    add_nebula: 'Клик по карте размещает полупрозрачное облако туманности.',
  };

  const classBlock =
    mode === 'add_system'
      ? `
        <div class="field">
          <label class="field__label">Класс новой звезды</label>
          <select class="select" data-role="space-star-class">
            ${Object.entries(starClasses)
              .map(
                ([id, info]) =>
                  `<option value="${id}" ${id === ui.spaceNewStarClass ? 'selected' : ''}>${escapeHtml(info.label)}</option>`
              )
              .join('')}
          </select>
        </div>
      `
      : '';

  return `
    <div class="nation-banner" style="background:var(--accent-primary)"></div>
    <div class="panel-header">
      <h3 class="panel-header__title">Системы и Гиперлинии (R)</h3>
      <button class="btn btn--icon" data-action="exit-metro-tool" title="К выбору (V)">✕</button>
    </div>
    <div class="panel-body">
      ${
        isSandbox
          ? `<div class="stat-card" style="font-size:11px;color:var(--text-secondary)">Пустая космическая песочница: стройте галактику вручную.</div>`
          : ''
      }
      <div class="field">
        <label class="field__label">Режим конструктора</label>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
          ${SPACE_MODES.map(
            (m) =>
              `<button type="button" class="btn ${mode === m.id ? 'btn--primary' : ''}" data-space-tool-mode="${m.id}" style="font-size:11px;padding:0 4px">${m.label}</button>`
          ).join('')}
        </div>
      </div>
      ${classBlock}
      <div class="stat-grid">
        <div class="stat-card">
          <div class="stat-card__label">Систем</div>
          <div class="stat-card__value" style="font-size:13px">${map.provinces.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card__label">Гиперлиний</div>
          <div class="stat-card__value" style="font-size:13px">${(map.hyperlanes || []).length}</div>
        </div>
      </div>
      <div class="stat-card" style="font-size:11px;color:var(--text-secondary);line-height:1.45">
        ${hints[mode] || ''}
      </div>
    </div>
  `;
}
