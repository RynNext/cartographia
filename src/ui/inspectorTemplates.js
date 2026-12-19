import { buildNationOptions, buildProvinceHtml } from './provinceCardTemplate.js';

export { buildProvinceHtml };

/**
 * HTML-шаблоны карточек Легиона/Флота, Маркера и Досье державы для правого инспектора.
 */
function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildLegionHtml(store, legionId, isPro) {
  const leg = store.getCurrentTurn()?.legions.find((l) => l.id === legionId);
  if (!leg) return '';
  const nation = store.getNationById(leg.nationId);
  const prov = store.getProvinceById(leg.provinceId);
  const isSpace = store.state.map.kind === 'space';

  const proBlock = isPro
    ? `
      <div class="pro-section">
        <div><span class="pro-badge">PRO · ТЕХНИЧЕСКИЕ ДАННЫЕ</span></div>
        <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-secondary)">
          ID: ${leg.id}<br/>
          Дислокация: ${prov ? `${escapeHtml(prov.name)} (${prov.id})` : leg.provinceId}
        </div>
      </div>
    `
    : '';

  return `
    <div class="nation-banner" style="background:${nation ? nation.color : '#54453d'}"></div>
    <div class="panel-header">
      <h3 class="panel-header__title">${isSpace ? 'Флот / Легион' : 'Легион'}</h3>
      <button class="btn btn--icon" data-action="close-inspector" title="Закрыть">✕</button>
    </div>
    <div class="panel-body">
      <div class="field">
        <label class="field__label">Название соединения</label>
        <input class="input" data-field="name" value="${escapeHtml(leg.name)}" />
      </div>
      <div class="field">
        <label class="field__label">Держава</label>
        <select class="select" data-field="nationId">${buildNationOptions(store.state.nations, leg.nationId, false)}</select>
      </div>
      <div class="field">
        <label class="field__label">${isSpace ? 'Мощь / Численность' : 'Численность (чел.)'}</label>
        <input class="input" type="number" min="0" step="500" data-field="manpower" value="${leg.manpower}" />
      </div>
      <div class="field">
        <label class="field__label">${isSpace ? 'Адмирал / Командующий' : 'Полководец'}</label>
        <input class="input" data-field="commander" value="${escapeHtml(leg.commander)}" />
      </div>
      <div class="field">
        <label class="field__label">Описание</label>
        <textarea class="textarea" data-field="description" placeholder="Состав сил, приказы, боевой дух...">${escapeHtml(leg.description)}</textarea>
      </div>
      <button class="btn btn--danger" data-action="delete-legion" data-id="${leg.id}">Удалить отряд</button>
      ${proBlock}
    </div>
  `;
}

export function buildMarkerHtml(store, markerId, isPro) {
  const mrk = store.getCurrentTurn()?.markers.find((m) => m.id === markerId);
  if (!mrk) return '';
  const types = store.state.config.markers.types;
  const style = types[mrk.type] || types.capital;

  const proBlock = isPro
    ? `
      <div class="pro-section">
        <div><span class="pro-badge">PRO · ТЕХНИЧЕСКИЕ ДАННЫЕ</span></div>
        <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-secondary)">
          ID: ${mrk.id} · Позиция: (${Math.round(mrk.x)}, ${Math.round(mrk.y)})<br/>
          Локация: ${mrk.provinceId || 'Открытое пространство'}
        </div>
      </div>
    `
    : '';

  return `
    <div class="nation-banner" style="background:${style.color}"></div>
    <div class="panel-header">
      <h3 class="panel-header__title">Маркер · ${style.symbol} ${style.label}</h3>
      <button class="btn btn--icon" data-action="close-inspector" title="Закрыть">✕</button>
    </div>
    <div class="panel-body">
      <div class="field">
        <label class="field__label">Тип иконки</label>
        <select class="select" data-field="type">
          ${Object.entries(types)
            .map(
              ([id, t]) =>
                `<option value="${id}" ${id === mrk.type ? 'selected' : ''}>${t.symbol} ${t.label}</option>`
            )
            .join('')}
        </select>
      </div>
      <div class="field">
        <label class="field__label">Заголовок</label>
        <input class="input" data-field="title" value="${escapeHtml(mrk.title)}" />
      </div>
      <div class="field">
        <label class="field__label">Описание</label>
        <textarea class="textarea" data-field="description" placeholder="Подробности точки интереса...">${escapeHtml(mrk.description)}</textarea>
      </div>
      <button class="btn btn--danger" data-action="delete-marker" data-id="${mrk.id}">Удалить маркер</button>
      ${proBlock}
    </div>
  `;
}

export function buildNationHtml(store, nationId, isPro) {
  const nation = store.getNationById(nationId);
  if (!nation) return '';
  const stats = store.getNationStats(nation.id);
  const isSpace = store.state.map.kind === 'space';

  const proBlock = isPro
    ? `
      <div class="pro-section">
        <div><span class="pro-badge">PRO · ТЕХНИЧЕСКИЕ ДАННЫЕ</span></div>
        <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-secondary)">
          ID: ${nation.id} · HEX: ${nation.color}
        </div>
      </div>
    `
    : '';

  return `
    <div class="nation-banner" style="background:${nation.color}"></div>
    <div class="panel-header">
      <h3 class="panel-header__title">Досье державы</h3>
      <button class="btn btn--icon" data-action="close-inspector" title="Закрыть (Esc)">✕</button>
    </div>
    <div class="panel-body">
      <div class="field field--row">
        <input type="color" class="color-input" data-field="color" value="${nation.color}" title="Цвет державы" />
        <input class="input" data-field="name" value="${escapeHtml(nation.name)}" placeholder="Название страны" />
      </div>
      <div class="stat-grid">
        <div class="stat-card">
          <div class="stat-card__label">${isSpace ? 'Систем' : 'Провинций'}</div>
          <div class="stat-card__value" data-stat="provinces">${stats.provinceCount}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card__label">${isSpace ? 'Флот' : 'Общая армия'}</div>
          <div class="stat-card__value" data-stat="army">${stats.totalArmy.toLocaleString('ru-RU')} чел.</div>
        </div>
      </div>
      <div class="field">
        <label class="field__label">Имя правителя</label>
        <input class="input" data-field="rulerName" value="${escapeHtml(nation.rulerName)}" />
      </div>
      <div class="field">
        <label class="field__label">Титул</label>
        <input class="input" data-field="rulerTitle" value="${escapeHtml(nation.rulerTitle)}" />
      </div>
      <div class="field">
        <label class="field__label">Описание / Лор</label>
        <textarea class="textarea" style="min-height:110px" data-field="description" placeholder="История, идеология, дипломатические цели...">${escapeHtml(nation.description)}</textarea>
      </div>
      ${proBlock}
    </div>
  `;
}
