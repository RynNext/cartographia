/**
 * HTML-шаблоны правого инспектора для:
 * 1) Города (название, тип, население, укрепления 1–5, статус, теги построек, торговые пути)
 * 2) Панели инструмента «Ландшафт (T)» (размер кисти 1–5, Рельеф, Кисть биомов, Ручные реки)
 */

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildCityHtml(store, cityId, isPro) {
  const city = store.getCityById(cityId);
  if (!city) return '';

  const turn = store.getCurrentTurn();
  const cfg = store.state.config.cities;
  const typeInfo = cfg.types[city.type] || cfg.types.city;
  const prov = store.getProvinceById(city.provinceId);
  const ownerId = prov ? store.getProvinceOwnerId(prov.id) : null;
  const owner = store.getNationById(ownerId);
  const isLinking = store.state.ui.linkingTradeFromCityId === city.id;

  const buildings = Array.isArray(city.buildings) ? city.buildings : [];
  const allPresets = Array.from(new Set([...cfg.buildingPresets, ...buildings]));

  const routes = (turn?.tradeRoutes || []).filter(
    (r) => r.fromCityId === city.id || r.toCityId === city.id
  );
  const otherCities = (turn?.cities || []).filter((c) => c.id !== city.id);

  const routesHtml =
    routes.length === 0
      ? `<div style="font-size:11px;color:var(--text-muted)">Нет активных торговых путей</div>`
      : routes
          .map((r) => {
            const otherId = r.fromCityId === city.id ? r.toCityId : r.fromCityId;
            const other = store.getCityById(otherId);
            return `
              <div class="nation-item" style="padding:5px 8px;cursor:default">
                <span style="font-size:12px">⇄ ${escapeHtml(other?.name || otherId)}</span>
                <button type="button" class="btn btn--icon" style="width:22px;height:22px" data-action="delete-trade-route" data-route-id="${r.id}" title="Удалить путь">✕</button>
              </div>
            `;
          })
          .join('');

  const proBlock = isPro
    ? `
      <div class="pro-section">
        <div><span class="pro-badge">PRO · ГОРОДСКАЯ СВОДКА</span></div>
        <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-secondary)">
          ID: ${city.id} · Пров: ${prov ? escapeHtml(prov.name) : city.provinceId}<br/>
          Координаты: (${Math.round(city.x)}, ${Math.round(city.y)})
        </div>
      </div>
    `
    : '';

  return `
    <div class="nation-banner" style="background:${owner ? owner.color : typeInfo.color}"></div>
    <div class="panel-header">
      <h3 class="panel-header__title">${typeInfo.symbol} Город · ${typeInfo.label}</h3>
      <button class="btn btn--icon" data-action="close-inspector" title="Закрыть">✕</button>
    </div>
    <div class="panel-body">
      <div class="field">
        <label class="field__label">Название</label>
        <input class="input" data-field="name" value="${escapeHtml(city.name)}" />
      </div>

      <div class="field field--row">
        <div class="field" style="flex:1">
          <label class="field__label">Тип</label>
          <select class="select" data-field="type">
            ${Object.entries(cfg.types)
              .map(([id, t]) => `<option value="${id}" ${id === city.type ? 'selected' : ''}>${t.symbol} ${t.label}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field" style="flex:1">
          <label class="field__label">Статус</label>
          <select class="select" data-field="status">
            ${Object.entries(cfg.statuses)
              .map(([id, st]) => `<option value="${id}" ${id === city.status ? 'selected' : ''}>${st.label}</option>`)
              .join('')}
          </select>
        </div>
      </div>

      <div class="field field--row">
        <div class="field" style="flex:1">
          <label class="field__label">Население</label>
          <input class="input" type="number" min="0" step="500" data-field="population" value="${city.population}" />
        </div>
        <div class="field" style="width:115px">
          <label class="field__label">Укрепл.: <span data-out="fortification">${city.fortification}</span>/5</label>
          <input type="range" min="1" max="5" step="1" data-field="fortification" value="${city.fortification}" />
        </div>
      </div>

      <div class="field">
        <label class="field__label">Постройки и модификаторы</label>
        <div style="display:flex;flex-wrap:wrap;gap:5px">
          ${allPresets
            .map((tag) => {
              const active = buildings.includes(tag);
              return `<button type="button" class="btn ${active ? 'btn--primary' : ''}" style="height:24px;padding:0 8px;font-size:11px" data-action="toggle-building" data-city-id="${city.id}" data-tag="${escapeHtml(tag)}">${active ? '✓ ' : '+ '}${escapeHtml(tag)}</button>`;
            })
            .join('')}
        </div>
        <div class="field field--row" style="margin-top:4px">
          <input class="input" data-role="custom-building-input" placeholder="Свой тег постройки..." style="height:28px;font-size:12px" />
          <button type="button" class="btn" style="height:28px" data-action="add-custom-building" data-city-id="${city.id}">+</button>
        </div>
      </div>

      <div class="pro-section">
        <label class="field__label">Торговые пути (${routes.length})</label>
        <div style="display:flex;flex-direction:column;gap:5px">${routesHtml}</div>
        <button type="button" class="btn ${isLinking ? 'btn--primary' : ''}" data-action="start-trade-link" data-city-id="${city.id}">
          ${isLinking ? 'Кликните по 2-му городу (Esc)...' : '⇄ Соединить кликом по карте'}
        </button>
        ${
          otherCities.length > 0
            ? `
              <div class="field field--row">
                <select class="select" data-role="trade-target-select" style="height:28px;padding:2px 6px;font-size:12px">
                  ${otherCities.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}
                </select>
                <button type="button" class="btn btn--primary" style="height:28px" data-action="connect-trade-select" data-city-id="${city.id}">Связать</button>
              </div>
            `
            : ''
        }
      </div>

      <button type="button" class="btn btn--danger" data-action="delete-city" data-id="${city.id}">Удалить город</button>
      ${proBlock}
    </div>
  `;
}

export function buildTerraformHtml(store) {
  const { ui, config } = store.state;
  const tfCfg = config.terraform;
  const mode = ui.terraformMode;
  const size = ui.terraformBrushSize;

  const modeHints = {
    relief: 'ЛКМ — поднять сушу/горы · ПКМ — опустить/затопить · СКМ или WASD — камера',
    biome: 'ЛКМ — перекрасить провинции суши выбранным биомом',
    river: 'ЛКМ по ребру — проложить реку · ПКМ — удалить реку',
  };

  const biomeGrid =
    mode === 'biome'
      ? `
        <div class="field">
          <label class="field__label">Выберите биом</label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
            ${tfCfg.biomes
              .map((id) => {
                const info = config.terrainTypes[id];
                if (!info) return '';
                const active = ui.terraformBiome === id;
                return `
                  <button
                    type="button"
                    class="btn ${active ? 'btn--primary' : ''}"
                    data-terraform-biome="${id}"
                    style="height:30px;justify-content:flex-start;padding:0 8px;font-size:11px"
                  >
                    <span class="nation-swatch" style="background:${info.color}"></span>
                    <span>${info.label}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

  return `
    <div class="nation-banner" style="background:var(--accent-primary)"></div>
    <div class="panel-header">
      <h3 class="panel-header__title">Ландшафт и биомы (T)</h3>
      <button class="btn btn--icon" data-action="exit-terrain-tool" title="К выбору (V)">✕</button>
    </div>
    <div class="panel-body">
      <div class="field">
        <label class="field__label">Режим терраформинга</label>
        <div class="segmented" style="width:100%">
          <button type="button" class="segmented__btn ${mode === 'relief' ? 'is-active' : ''}" data-terraform-mode="relief" style="flex:1">Рельеф</button>
          <button type="button" class="segmented__btn ${mode === 'biome' ? 'is-active' : ''}" data-terraform-mode="biome" style="flex:1">Биомы</button>
          <button type="button" class="segmented__btn ${mode === 'river' ? 'is-active' : ''}" data-terraform-mode="river" style="flex:1">Реки</button>
        </div>
      </div>

      ${
        mode !== 'river'
          ? `
            <div class="field">
              <label class="field__label">Размер кисти: <span style="color:var(--accent-primary-hover)">${size} пров.</span></label>
              <div class="segmented" style="width:100%">
                ${[1, 2, 3, 4, 5]
                  .map(
                    (n) =>
                      `<button type="button" class="segmented__btn ${size === n ? 'is-active' : ''}" data-terraform-size="${n}" style="flex:1">${n}</button>`
                  )
                  .join('')}
              </div>
            </div>
          `
          : ''
      }

      ${biomeGrid}

      <div class="stat-card" style="font-size:11px;color:var(--text-secondary);line-height:1.45">
        ${modeHints[mode] || ''}
      </div>
    </div>
  `;
}
