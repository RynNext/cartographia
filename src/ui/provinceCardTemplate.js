/**
 * HTML-шаблон карточки Провинции (Фэнтези) и Звёздной системы (Космос) для правого инспектора.
 */

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildNationOptions(nations, selectedId, includeNeutral) {
  const list = Object.values(nations);
  const neutral = includeNeutral
    ? `<option value="" ${!selectedId ? 'selected' : ''}>Нейтральная территория</option>`
    : '';
  return (
    neutral +
    list
      .map(
        (n) =>
          `<option value="${n.id}" ${n.id === selectedId ? 'selected' : ''}>${escapeHtml(n.name)}</option>`
      )
      .join('')
  );
}

function buildStarSystemHtml(store, sys, ownerId, owner, isPro) {
  const { galaxy, render } = store.state.config;
  const starInfo = galaxy.starClasses[sys.starClass] || galaxy.starClasses.G;
  const roleInfo = galaxy.logisticsRoles[sys.logisticsRole] || galaxy.logisticsRoles.standard;
  const res = sys.resources || { energy: 0, minerals: 0, research: 0 };

  const proBlock = isPro
    ? `
      <div class="pro-section">
        <div><span class="pro-badge">PRO · АСТРОМЕТРИЯ</span></div>
        <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-secondary)">
          ID: ${sys.id} · Сектор: ${sys.polygon.length} верш. · Роль: ${roleInfo.label}<br/>
          Координаты: (${Math.round(sys.center.x)}, ${Math.round(sys.center.y)}) · Индекс: ${Math.round((sys.resourceScore ?? 0) * 100)}%
        </div>
        <div class="field">
          <label class="field__label">Шаг сетки космоса: <span data-out="cfg.oceanGridStep">${render.oceanGridStep}</span></label>
          <input type="range" data-field="cfg.oceanGridStep" min="60" max="260" step="20" value="${render.oceanGridStep}" />
        </div>
      </div>
    `
    : '';

  return `
    <div class="nation-banner" style="background:${owner ? owner.color : starInfo.glow}"></div>
    <div class="panel-header">
      <h3 class="panel-header__title">Звёздная система</h3>
      <button class="btn btn--icon" data-action="close-inspector" title="Закрыть">✕</button>
    </div>
    <div class="panel-body">
      <div class="field">
        <label class="field__label">Название системы</label>
        <input class="input" data-field="name" value="${escapeHtml(sys.name)}" />
      </div>
      <div class="field">
        <label class="field__label">Контроль державы</label>
        <select class="select" data-field="owner">${buildNationOptions(store.state.nations, ownerId, true)}</select>
      </div>
      ${
        owner
          ? `<button class="btn btn--primary" data-action="focus-nation" data-nation-id="${owner.id}">Фокус на державе (F)</button>`
          : ''
      }
      <div class="stat-grid">
        <div class="stat-card">
          <div class="stat-card__label">Класс звезды</div>
          <div class="stat-card__value" style="font-size:12px;font-family:var(--font-sans);display:flex;align-items:center;gap:6px">
            <span class="nation-swatch" style="background:${starInfo.glow};border-radius:50%"></span>
            <span>${escapeHtml(starInfo.label)}</span>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-card__label">Обитаемые миры</div>
          <div class="stat-card__value" style="font-size:13px">${sys.habitablePlanets ?? 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card__label">Гиперлинии</div>
          <div class="stat-card__value" style="font-size:13px">${sys.hyperlaneCount ?? 0} · ${roleInfo.label.split(' ')[0]}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card__label">Ресурсы (Э/М/Н)</div>
          <div class="stat-card__value" style="font-size:12px">⚡${res.energy} · ⛏${res.minerals} · ✦${res.research}</div>
        </div>
      </div>
      <div class="field">
        <label class="field__label">Изменить класс звезды</label>
        <select class="select" data-field="starClass">
          ${Object.entries(galaxy.starClasses)
            .map(
              ([id, info]) =>
                `<option value="${id}" ${id === sys.starClass ? 'selected' : ''}>${info.label}</option>`
            )
            .join('')}
        </select>
      </div>
      <div class="field">
        <label class="field__label">Заметки</label>
        <textarea class="textarea" data-field="notes" placeholder="Верфи, аномалии, колонии, события...">${escapeHtml(sys.notes)}</textarea>
      </div>
      <button type="button" class="btn btn--danger" data-action="delete-space-system" data-id="${sys.id}">Удалить систему</button>
      ${proBlock}
    </div>
  `;
}

export function buildProvinceHtml(store, provinceId, isPro) {
  const prov = store.getProvinceById(provinceId);
  if (!prov) return '';
  const ownerId = store.getProvinceOwnerId(prov.id);
  const owner = store.getNationById(ownerId);

  if (store.state.map.kind === 'space' || prov.starClass) {
    return buildStarSystemHtml(store, prov, ownerId, owner, isPro);
  }

  const { terrainTypes, render } = store.state.config;
  const biomeKey = prov.terrain || prov.biome || 'grassland';
  const biomeLabel = terrainTypes[biomeKey]?.label || biomeKey;
  const elevText = prov.elevationMeters !== undefined
    ? `${prov.elevationMeters} м`
    : `${Math.round((prov.elevation ?? 0.5) * 100)}%`;
  const tempText = prov.temperatureC !== undefined
    ? `${prov.temperatureC > 0 ? '+' : ''}${prov.temperatureC}°C`
    : `${Math.round((prov.temperature ?? 0.5) * 100)}%`;
  const moistText = `${Math.round((prov.moisture ?? 0.5) * 100)}%`;
  const existingCity = (store.getCurrentTurn()?.cities || []).find((c) => c.provinceId === prov.id);

  const proBlock = isPro
    ? `
      <div class="pro-section">
        <div><span class="pro-badge">PRO · ТЕХНИЧЕСКИЕ ДАННЫЕ</span></div>
        <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-secondary)">
          ID: ${prov.id} · Вершин: ${prov.polygon.length} · Соседей: ${prov.neighbors.length}<br/>
          Центр: (${Math.round(prov.center.x)}, ${Math.round(prov.center.y)}) · Сток рек: ${prov.riverFlow || 0}
        </div>
        <div class="field">
          <label class="field__label">Толщина границ: <span data-out="cfg.provinceBorderWidth">${render.provinceBorderWidth}</span></label>
          <input type="range" data-field="cfg.provinceBorderWidth" min="0.4" max="3" step="0.1" value="${render.provinceBorderWidth}" />
        </div>
        <div class="field">
          <label class="field__label">Шаг сетки океана: <span data-out="cfg.oceanGridStep">${render.oceanGridStep}</span></label>
          <input type="range" data-field="cfg.oceanGridStep" min="60" max="260" step="20" value="${render.oceanGridStep}" />
        </div>
      </div>
    `
    : '';

  return `
    <div class="nation-banner" style="background:${owner ? owner.color : '#3d322c'}"></div>
    <div class="panel-header">
      <h3 class="panel-header__title">Провинция</h3>
      <button class="btn btn--icon" data-action="close-inspector" title="Закрыть">✕</button>
    </div>
    <div class="panel-body">
      <div class="field">
        <label class="field__label">Название</label>
        <input class="input" data-field="name" value="${escapeHtml(prov.name)}" />
      </div>
      <div class="field">
        <label class="field__label">Владелец</label>
        <select class="select" data-field="owner">${buildNationOptions(store.state.nations, ownerId, true)}</select>
      </div>
      <div class="field field--row">
        ${
          owner
            ? `<button class="btn btn--primary" style="flex:1" data-action="focus-nation" data-nation-id="${owner.id}">Фокус (F)</button>`
            : ''
        }
        ${
          existingCity
            ? `<button class="btn" style="flex:1" data-action="open-city" data-city-id="${existingCity.id}">Город: ${escapeHtml(existingCity.name)}</button>`
            : `<button class="btn" style="flex:1" data-action="found-city" data-province-id="${prov.id}">+ Основать город</button>`
        }
      </div>
      <div class="stat-grid">
        <div class="stat-card">
          <div class="stat-card__label">Биом</div>
          <div class="stat-card__value" style="font-size:12px;font-family:var(--font-sans)">${escapeHtml(biomeLabel)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card__label">Высота</div>
          <div class="stat-card__value" style="font-size:13px">${elevText}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card__label">Температура</div>
          <div class="stat-card__value" style="font-size:13px">${tempText}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card__label">Влажность</div>
          <div class="stat-card__value" style="font-size:13px">${moistText}</div>
        </div>
      </div>
      <div class="field">
        <label class="field__label">Изменить биом вручную</label>
        <select class="select" data-field="terrain">
          ${Object.entries(terrainTypes)
            .filter(([id]) => id !== 'ocean')
            .map(
              ([id, t]) =>
                `<option value="${id}" ${id === biomeKey ? 'selected' : ''}>${t.label}</option>`
            )
            .join('')}
        </select>
      </div>
      <div class="field">
        <label class="field__label">Заметки</label>
        <textarea class="textarea" data-field="notes" placeholder="Гарнизоны, ресурсы, события...">${escapeHtml(prov.notes)}</textarea>
      </div>
      ${proBlock}
    </div>
  `;
}
