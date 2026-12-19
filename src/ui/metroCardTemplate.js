import { buildNationOptions } from './provinceCardTemplate.js';

/**
 * HTML-шаблоны режима Метро для правого инспектора:
 * 1) Станция метро (статус, население, гермоворота, выход на поверхность, владелец)
 * 2) Перегон / туннель (тип, блокпост державы, отряд)
 * 3) Редактор графа «Рельсы / Туннели (R)»
 */

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildMetroStationHtml(store, stationId, isPro) {
  const st = store.getProvinceById(stationId);
  if (!st) return '';
  const ownerId = store.getProvinceOwnerId(st.id);
  const owner = store.getNationById(ownerId);
  const mCfg = store.state.config.metro;
  const statusInfo = mCfg.stationStatuses[st.status] || mCfg.stationStatuses.inhabited;
  const doorInfo = mCfg.doorStates[st.hermeticDoors] || mCfg.doorStates.open;

  const lineNames = (store.state.map.metro?.lines || [])
    .filter((l) => (st.lineIds || []).includes(l.id))
    .map((l) => l.name)
    .join(', ');

  const proBlock = isPro
    ? `
      <div class="pro-section">
        <div><span class="pro-badge">PRO · УЗЕЛ ПОДЗЕМКИ</span></div>
        <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-secondary)">
          ID: ${st.id} · Соседей: ${st.neighbors.length} · ${st.isHub ? 'Пересадочный хаб' : st.isDepot ? 'Депо' : 'Обычная'}<br/>
          Схема: (${st.schemaX}, ${st.schemaY}) · Мир: (${st.worldX}, ${st.worldY})
        </div>
      </div>
    `
    : '';

  return `
    <div class="nation-banner" style="background:${owner ? owner.color : st.lineColor}"></div>
    <div class="panel-header">
      <h3 class="panel-header__title">Станция метро</h3>
      <button class="btn btn--icon" data-action="close-inspector" title="Закрыть">✕</button>
    </div>
    <div class="panel-body">
      <div class="field">
        <label class="field__label">Название станции</label>
        <input class="input" data-field="name" value="${escapeHtml(st.name)}" />
      </div>
      <div style="font-size:11px;color:var(--text-secondary);display:flex;align-items:center;gap:6px">
        <span class="nation-swatch" style="background:${st.lineColor}"></span>
        <span>${escapeHtml(lineNames || 'Ветка метро')}</span>
      </div>
      <div class="field">
        <label class="field__label">Контроль фракции</label>
        <select class="select" data-field="owner">${buildNationOptions(store.state.nations, ownerId, true)}</select>
      </div>
      ${owner ? `<button class="btn btn--primary" data-action="focus-nation" data-nation-id="${owner.id}">Фокус на фракции (F)</button>` : ''}
      <div class="stat-grid">
        <div class="stat-card">
          <div class="stat-card__label">Статус</div>
          <div class="stat-card__value" style="font-size:12px;font-family:var(--font-sans);color:${statusInfo.color}">${statusInfo.label}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card__label">Гермоворота</div>
          <div class="stat-card__value" style="font-size:12px;font-family:var(--font-sans);color:${doorInfo.color}">${doorInfo.label}</div>
        </div>
      </div>
      <div class="field field--row">
        <div class="field" style="flex:1">
          <label class="field__label">Статус станции</label>
          <select class="select" data-field="status">
            ${Object.entries(mCfg.stationStatuses)
              .map(([id, s]) => `<option value="${id}" ${id === st.status ? 'selected' : ''}>${s.label}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field" style="flex:1">
          <label class="field__label">Население</label>
          <input class="input" type="number" min="0" step="100" data-field="population" value="${st.population ?? 0}" />
        </div>
      </div>
      <div class="field field--row">
        <button type="button" class="btn ${st.hermeticDoors === 'sealed' ? 'btn--danger' : ''}" style="flex:1" data-action="toggle-station-doors" data-station-id="${st.id}">
          ${st.hermeticDoors === 'sealed' ? '🔒 Запечатаны' : '🔓 Открыты'}
        </button>
        <button type="button" class="btn ${st.hasSurfaceExit ? 'btn--primary' : ''}" style="flex:1" data-action="toggle-surface-exit" data-station-id="${st.id}">
          ${st.hasSurfaceExit ? '▲ Выход есть' : 'Нет выхода'}
        </button>
      </div>
      <div class="field">
        <label class="field__label">Заметки</label>
        <textarea class="textarea" data-field="notes" placeholder="Торговцы, блокпосты, аномалии...">${escapeHtml(st.notes)}</textarea>
      </div>
      <button type="button" class="btn btn--danger" data-action="delete-metro-station" data-id="${st.id}">Удалить станцию</button>
      ${proBlock}
    </div>
  `;
}

export function buildMetroTunnelHtml(store, tunnelId, isPro) {
  const tun = store.getMetroTunnelById(tunnelId);
  if (!tun) return '';
  const stA = store.getProvinceById(tun.fromId);
  const stB = store.getProvinceById(tun.toId);
  const ownerId = store.getProvinceOwnerId(tun.id);
  const owner = store.getNationById(ownerId);
  const mCfg = store.state.config.metro;

  const proBlock = isPro
    ? `
      <div class="pro-section">
        <div><span class="pro-badge">PRO · ПЕРЕГОН</span></div>
        <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-secondary)">
          ID: ${tun.id} · Ветка: ${tun.lineId}
        </div>
      </div>
    `
    : '';

  return `
    <div class="nation-banner" style="background:${owner ? owner.color : tun.lineColor}"></div>
    <div class="panel-header">
      <h3 class="panel-header__title">Перегон (Туннель)</h3>
      <button class="btn btn--icon" data-action="close-inspector" title="Закрыть">✕</button>
    </div>
    <div class="panel-body">
      <div class="stat-card" style="font-size:12px;font-weight:600">
        ${escapeHtml(stA?.name || tun.fromId)} ⇄ ${escapeHtml(stB?.name || tun.toId)}
      </div>
      <div class="field">
        <label class="field__label">Контроль перегона (Блокпост)</label>
        <select class="select" data-field="owner">${buildNationOptions(store.state.nations, ownerId, true)}</select>
      </div>
      <div class="field">
        <label class="field__label">Тип перегона</label>
        <select class="select" data-field="tunnelType">
          ${Object.entries(mCfg.tunnelTypes)
            .map(([id, t]) => `<option value="${id}" ${id === tun.type ? 'selected' : ''}>${t.label}</option>`)
            .join('')}
        </select>
      </div>
      <button type="button" class="btn btn--primary" data-action="place-tunnel-squad" data-tunnel-id="${tun.id}">
        + Поставить блокпост (отряд)
      </button>
      <button type="button" class="btn btn--danger" data-action="delete-metro-tunnel" data-id="${tun.id}">
        Удалить перегон
      </button>
      ${proBlock}
    </div>
  `;
}

export function buildMetroEditorHtml(store) {
  const { ui, map, config } = store.state;
  const mode = ui.metroToolMode || 'add_station';
  const lines = map.metro?.lines || [];
  const mCfg = config.metro;
  const linkSource = ui.metroLinkFromStationId ? store.getProvinceById(ui.metroLinkFromStationId) : null;

  const hints = {
    add_station: 'Клик по свободному месту на карте создаёт новую станцию на выбранной ветке.',
    add_tunnel: linkSource
      ? `Выбрана станция «${escapeHtml(linkSource.name)}». Кликните по второй станции для прокладки перегона (Esc — отмена).`
      : 'Кликните по первой станции, затем по второй, чтобы соединить их перегоном.',
    doors: 'Клик по любой станции мгновенно открывает или запечатывает гермоворота.',
    collapse: 'Клик по любому перегону отмечает его как заваленный (Обвал) или расчищает.',
  };

  return `
    <div class="nation-banner" style="background:var(--accent-primary)"></div>
    <div class="panel-header">
      <h3 class="panel-header__title">Рельсы и Туннели (R)</h3>
      <button class="btn btn--icon" data-action="exit-metro-tool" title="К выбору (V)">✕</button>
    </div>
    <div class="panel-body">
      <div class="field">
        <label class="field__label">Вид карты метро</label>
        <div class="segmented" style="width:100%">
          ${mCfg.views
            .map(
              (v) =>
                `<button type="button" class="segmented__btn ${ui.metroView === v.id ? 'is-active' : ''}" data-metro-view="${v.id}" style="flex:1;font-size:11px">${v.label}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="field">
        <label class="field__label">Режим редактора графа</label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <button type="button" class="btn ${mode === 'add_station' ? 'btn--primary' : ''}" data-metro-mode="add_station">+ Станция</button>
          <button type="button" class="btn ${mode === 'add_tunnel' ? 'btn--primary' : ''}" data-metro-mode="add_tunnel">⇄ Перегон</button>
          <button type="button" class="btn ${mode === 'doors' ? 'btn--primary' : ''}" data-metro-mode="doors">🔒 Гермоворота</button>
          <button type="button" class="btn ${mode === 'collapse' ? 'btn--primary' : ''}" data-metro-mode="collapse">✕ Обвал</button>
        </div>
      </div>

      ${
        mode === 'add_station' || mode === 'add_tunnel'
          ? `
            <div class="field">
              <label class="field__label">Активная ветка</label>
              <select class="select" data-role="metro-line-select">
                ${lines
                  .map(
                    (l) => `<option value="${l.id}" ${l.id === ui.metroSelectedLineId ? 'selected' : ''}>${escapeHtml(l.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>
          `
          : ''
      }

      ${
        mode === 'add_tunnel'
          ? `
            <div class="field">
              <label class="field__label">Тип нового перегона</label>
              <select class="select" data-role="metro-tunnel-type">
                ${Object.entries(mCfg.tunnelTypes)
                  .map(([id, t]) => `<option value="${id}" ${id === ui.metroNewTunnelType ? 'selected' : ''}>${t.label}</option>`)
                  .join('')}
              </select>
            </div>
          `
          : ''
      }

      <div class="stat-card" style="font-size:11px;color:var(--text-secondary);line-height:1.45">
        ${hints[mode] || ''}
      </div>
    </div>
  `;
}
