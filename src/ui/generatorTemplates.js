/**
 * HTML-шаблоны панели «Новый мир» для всех трёх типов миров:
 * Фэнтези (включая подтипы Пангеи и масштаб климата), Космос и Метро.
 */

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatParamValue(key, val) {
  const pctKeys = [
    'seaLevel', 'mountainness', 'baseMoisture', 'rainShadowStrength',
    'hyperlaneDensity', 'habitableWorlds', 'coreRadiusRatio', 'rareObjectChance',
    'destructionLevel', 'transferDensity', 'secretLineFreq', 'surfaceRadiation',
  ];
  if (pctKeys.includes(key)) return `${Math.round(Number(val) * 100)}%`;
  if (key === 'avgTemperature') {
    const n = Number(val);
    return `${n > 0 ? '+' : ''}${n}°C`;
  }
  if (key === 'windAngle' || key === 'spiralTwist') return `${Math.round(Number(val))}°`;
  if (key === 'maxJumpDistance') return `${Math.round(Number(val))} ед.`;
  return String(val);
}

function renderSlider(key, label, value, limits) {
  const lim = limits[key];
  return `
    <div class="field">
      <label class="field__label" style="display:flex;justify-content:space-between">
        <span>${label}</span>
        <span data-out="${key}" style="font-family:var(--font-mono);color:var(--accent-primary-hover)">${formatParamValue(key, value)}</span>
      </label>
      <input type="range" data-param="${key}" min="${lim.min}" max="${lim.max}" step="${lim.step}" value="${value}" />
    </div>
  `;
}

function renderSeedField(p) {
  return `
    <div class="field">
      <label class="field__label">Seed</label>
      <div class="field field--row">
        <input class="input" data-param="seed" value="${escapeHtml(p.seed)}" />
        <button type="button" class="btn btn--icon" data-action="random-seed" title="Случайный Seed">🎲</button>
      </div>
    </div>
  `;
}

function renderWorldModeToggle(p, cfg) {
  const current = p.worldMode === 'infinite' ? 'infinite' : 'fixed';
  return `
    <div class="field">
      <label class="field__label">Режим пространства</label>
      <div class="segmented" style="width:100%">
        ${cfg.worldModes
          .map((m) => `<button type="button" class="segmented__btn ${current === m.id ? 'is-active' : ''}" data-world-mode="${m.id}" style="flex:1;font-size:11px">${m.label}</button>`)
          .join('')}
      </div>
    </div>
  `;
}

const SANDBOX_TEXT = {
  terrain: 'Пустой глубокий океан на сетке Вороного. Поднимайте острова и континенты инструментом <strong>Ландшафт (T)</strong>.',
  space: 'Пустой открытый космос с фоновыми звёздами. Ставьте системы и гиперлинии инструментом <strong>Системы и Гиперлинии (R)</strong>.',
  metro: 'Чистое рабочее поле. Стройте станции и туннели инструментом <strong>Рельсы / Туннели (R)</strong>.',
};

function renderSandboxCard(kind, chunkSize) {
  return `
    <div class="stat-card" style="font-size:11px;color:var(--text-secondary);line-height:1.5">
      <div style="color:var(--accent-primary-hover);font-weight:600;margin-bottom:3px">Песочница · чанки ${chunkSize}×${chunkSize}</div>
      ${SANDBOX_TEXT[kind]} Без авто-континентов, городов и фракций — создавайте державы через <strong>N</strong>.
    </div>
  `;
}

function renderGenerateButton(isInfinite, fixedLabel) {
  return `<button type="button" class="btn btn--primary" data-action="generate-world" style="height:34px;font-weight:600">${isInfinite ? 'Создать пустую песочницу' : fixedLabel}</button>`;
}

function buildFantasyBody(p, ui, genCfg, isPro) {
  const lim = genCfg.limits;
  if (p.worldMode === 'infinite') {
    return `
      ${renderWorldModeToggle(p, genCfg)}
      ${renderSandboxCard('terrain', genCfg.chunkSize)}
      ${renderSeedField(p)}
      ${renderSlider('seaLevel', 'Уровень моря', p.seaLevel, lim)}
      ${renderGenerateButton(true, '')}
    `;
  }

  const cScale = p.climateScale || 'planet';
  const windLabel = cScale === 'planet' ? 'Поворот поясов ветра' : 'Направление ветра';
  const pangaeaSubtypeField = p.archetype === 'pangaea' && genCfg.pangaeaSubtypes
    ? `
      <div class="field">
        <label class="field__label">Силуэт Пангеи</label>
        <select class="select" data-param="pangaeaSubtype">
          ${genCfg.pangaeaSubtypes.map((s) => `<option value="${s.id}" ${s.id === (p.pangaeaSubtype || 'auto') ? 'selected' : ''}>${s.label}</option>`).join('')}
        </select>
      </div>
    `
    : '';

  const proBlock = isPro
    ? `
      <div class="pro-section">
        <div><span class="pro-badge">PRO · ГИДРОЛОГИЯ И КЛИМАТ</span></div>
        <div class="field">
          <label class="field__label">Масштаб циркуляции</label>
          <div class="segmented" style="width:100%">
            ${genCfg.climateScales.map((s) => `<button type="button" class="segmented__btn ${cScale === s.id ? 'is-active' : ''}" data-climate-scale="${s.id}" style="flex:1;font-size:11px">${s.label}</button>`).join('')}
          </div>
        </div>
        ${renderSlider('windAngle', windLabel, p.windAngle, lim)}
        ${renderSlider('rainShadowStrength', 'Дождевая тень гор', p.rainShadowStrength, lim)}
        ${renderSlider('riverCount', 'Количество рек', p.riverCount, lim)}
        ${renderSlider('noiseOctaves', 'Октавы шума рельефа', p.noiseOctaves, lim)}
        <div class="field" style="margin-top:4px">
          <label class="field__label">Диагностический слой</label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
            ${genCfg.physicalLayers.map((l) => `<button type="button" class="btn ${ui.mapMode === 'physical' && ui.physicalLayer === l.id ? 'btn--primary' : ''}" data-physical-layer="${l.id}" style="height:28px;font-size:11px">${l.label}</button>`).join('')}
          </div>
        </div>
      </div>
    `
    : '';

  return `
    ${renderWorldModeToggle(p, genCfg)}
    <div class="field">
      <label class="field__label">Архетип формы суши</label>
      <select class="select" data-param="archetype">
        ${genCfg.archetypes.map((a) => `<option value="${a.id}" ${a.id === p.archetype ? 'selected' : ''}>${a.label}</option>`).join('')}
      </select>
    </div>
    ${pangaeaSubtypeField}
    ${renderSlider('provinceCount', 'Количество провинций', p.provinceCount, lim)}
    ${renderSeedField(p)}
    ${renderSlider('seaLevel', 'Уровень моря', p.seaLevel, lim)}
    ${renderSlider('mountainness', 'Гористость', p.mountainness, lim)}
    ${renderSlider('avgTemperature', 'Средняя температура (live)', p.avgTemperature, lim)}
    ${renderSlider('baseMoisture', 'Влажность (live)', p.baseMoisture, lim)}
    ${renderGenerateButton(false, 'Сгенерировать мир')}
    ${proBlock}
  `;
}

function buildGalaxyBody(p, ui, galCfg, isPro) {
  const lim = galCfg.limits;
  const activeSpaceLayer = ui.mapMode === 'physical' ? ui.spaceLayer : 'political';
  if (p.worldMode === 'infinite') {
    return `
      ${renderWorldModeToggle(p, galCfg)}
      ${renderSandboxCard('space', galCfg.chunkSize || 1000)}
      ${renderSeedField(p)}
      ${renderGenerateButton(true, '')}
    `;
  }

  const proBlock = isPro
    ? `
      <div class="pro-section">
        <div><span class="pro-badge">PRO · АСТРОФИЗИКА И ГИПЕРСЕТИ</span></div>
        <div class="field">
          <label class="field__label">Спиральных рукавов</label>
          <div class="segmented" style="width:100%">
            ${galCfg.spiralArmOptions.map((arms) => `<button type="button" class="segmented__btn ${Number(p.spiralArms) === arms ? 'is-active' : ''}" data-spiral-arms="${arms}" style="flex:1">${arms} рукава</button>`).join('')}
          </div>
        </div>
        ${renderSlider('spiralTwist', 'Угол закручивания спирали', p.spiralTwist, lim)}
        ${renderSlider('coreRadiusRatio', 'Радиус галактического ядра', p.coreRadiusRatio, lim)}
        ${renderSlider('rareObjectChance', 'Редкие объекты (ЧД / нейтр.)', p.rareObjectChance, lim)}
        ${renderSlider('maxJumpDistance', 'Длина гиперпрыжка', p.maxJumpDistance, lim)}
        <div class="field" style="margin-top:4px">
          <label class="field__label">Слои космической карты</label>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${galCfg.spaceLayers.map((l) => `<button type="button" class="btn ${activeSpaceLayer === l.id ? 'btn--primary' : ''}" data-space-layer="${l.id}" style="height:28px;font-size:11px;justify-content:flex-start">${l.label}</button>`).join('')}
          </div>
        </div>
      </div>
    `
    : '';

  return `
    ${renderWorldModeToggle(p, galCfg)}
    <div class="field">
      <label class="field__label">Форма галактики</label>
      <select class="select" data-param="shape">
        ${galCfg.shapes.map((s) => `<option value="${s.id}" ${s.id === p.shape ? 'selected' : ''}>${s.label}</option>`).join('')}
      </select>
    </div>
    ${renderSeedField(p)}
    ${renderSlider('systemCount', 'Количество систем', p.systemCount, lim)}
    ${renderSlider('hyperlaneDensity', 'Плотность гиперлиний', p.hyperlaneDensity, lim)}
    ${renderSlider('habitableWorlds', 'Обитаемые миры', p.habitableWorlds, lim)}
    ${renderSlider('nebulaCount', 'Туманности', p.nebulaCount, lim)}
    ${renderGenerateButton(false, 'Сгенерировать галактику')}
    ${proBlock}
  `;
}

function buildMetroBody(p, ui, mCfg, isPro) {
  const lim = mCfg.limits;
  if (p.worldMode === 'infinite') {
    return `
      ${renderWorldModeToggle(p, mCfg)}
      ${renderSandboxCard('metro', mCfg.chunkSize || 1000)}
      ${renderSeedField(p)}
      ${renderGenerateButton(true, '')}
    `;
  }

  const viewToggle = `
    <div class="field">
      <label class="field__label">Вид отображения метро</label>
      <div class="segmented" style="width:100%">
        ${mCfg.views.map((v) => `<button type="button" class="segmented__btn ${ui.metroView === v.id ? 'is-active' : ''}" data-metro-view="${v.id}" style="flex:1;font-size:11px">${v.label}</button>`).join('')}
      </div>
    </div>
  `;

  const proBlock = isPro
    ? `
      <div class="pro-section">
        <div><span class="pro-badge">PRO · АРХИТЕКТУРА ПОДЗЕМКИ</span></div>
        <div class="field">
          <label class="field__label">Кольцевая линия</label>
          <div class="segmented" style="width:100%">
            ${mCfg.ringOptions.map((o) => `<button type="button" class="segmented__btn ${Number(p.ringLines) === o.value ? 'is-active' : ''}" data-metro-rings="${o.value}" style="flex:1;font-size:11px">${o.label}</button>`).join('')}
          </div>
        </div>
        ${renderSlider('transferDensity', 'Плотность пересадок', p.transferDensity, lim)}
        ${renderSlider('secretLineFreq', 'Секретные туннели (Метро-2)', p.secretLineFreq, lim)}
        ${renderSlider('surfaceExitCount', 'Выходы на поверхность', p.surfaceExitCount, lim)}
        ${renderSlider('surfaceRadiation', 'Уровень радиации наверху', p.surfaceRadiation, lim)}
      </div>
    `
    : '';

  return `
    ${renderWorldModeToggle(p, mCfg)}
    ${viewToggle}
    ${renderSeedField(p)}
    ${renderSlider('lineCount', 'Количество веток', p.lineCount, lim)}
    ${renderSlider('stationCount', 'Размер сети (станций)', p.stationCount, lim)}
    ${renderSlider('destructionLevel', 'Разрушения и аномалии', p.destructionLevel, lim)}
    ${renderGenerateButton(false, 'Сгенерировать метро')}
    ${proBlock}
  `;
}

export function buildGeneratorPanelHtml(state) {
  const { ui, project, config } = state;
  const genId = project.generatorId;
  const isSpace = genId === config.galaxy.defaultId;
  const isMetro = genId === config.metro.defaultId;
  const isPro = ui.uiLevel === 'pro';

  const body = isMetro
    ? buildMetroBody(project.generatorParams, ui, config.metro, isPro)
    : isSpace
    ? buildGalaxyBody(project.generatorParams, ui, config.galaxy, isPro)
    : buildFantasyBody(project.generatorParams, ui, config.generator, isPro);

  return `
    <div class="panel-header">
      <h3 class="panel-header__title">Новый мир · Генератор</h3>
      <button class="btn btn--icon" data-action="close-generator" title="Закрыть">✕</button>
    </div>
    <div class="panel-body">
      <div class="field">
        <label class="field__label">Тип мира</label>
        <div class="segmented" style="width:100%">
          <button type="button" class="segmented__btn ${!isSpace && !isMetro ? 'is-active' : ''}" data-generator-id="${config.generator.defaultId}" style="flex:1;font-size:11px">Фэнтези</button>
          <button type="button" class="segmented__btn ${isSpace ? 'is-active' : ''}" data-generator-id="${config.galaxy.defaultId}" style="flex:1;font-size:11px">Космос</button>
          <button type="button" class="segmented__btn ${isMetro ? 'is-active' : ''}" data-generator-id="${config.metro.defaultId}" style="flex:1;font-size:11px">Метро</button>
        </div>
      </div>
      ${body}
    </div>
  `;
}
