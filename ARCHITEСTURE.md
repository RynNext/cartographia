# ARCHITECTURE.md

## Принцип архитектуры
Общее ядро (`src/core/*`, `src/render/*`, `src/tools/*`, `src/ui/*`) строго отделено от генераторов контента (`src/generators/*`). Приложение поддерживает 3 изолированных режима мира (`Фэнтези`, `Космос`, `Метро`), подключаемых через `generatorRegistry` по контракту `{ id, label, description, defaultParams, generate(params), recomputeClimate?(map, params) }`. Каждый режим имеет вариант `Фиксированный` и `Песочница (Чанки)` (пустые чанки `1000×1000`). Все параметры рендера, профилей графики, терраформинга, городов, чанков и генераторов централизованы в JSON (`store.state.config` и `store.state.project.generatorPresets`). Все 77 JS-модулей укладываются в лимит ≤ 300 строк.

## Структура проекта

### Точка входа, запуск и стили
- `index.html` — каркас: холст `100vw × 100vh`, шрифты атласа (`Cinzel`, `Cormorant Garamond`), контейнеры панелей, предупреждение для `file://`.
- `start-server.bat` / `start-server.ps1` — локальный HTTP-сервер на PowerShell для `http://localhost:8080/`.
- `styles/tokens.css`, `styles/layout.css`, `styles/components.css` — тёплая угольно-янтарная палитра, адаптивный TopBar (`--topbar-actual-height`) и UI-компоненты.

### Ядро (`src/core/`)
- `worldConfigs.js` — пресеты, палитры, лимиты, подтипы Пангеи (`pangaeaSubtypes`), `worldModes` и `climateScales` (`Вся планета` / `Регион`) для Фэнтези, Космоса и Метро.
- `graphicsConfig.js` — профили качества `FPS / Баланс / Графика`.
- `fantasyVisualConfig.js` — палитра и параметры живописного фэнтези-атласа тушь + акварель (сапфировый океан, золочёная роза ветров, 4-слойный бирюзовый шельф с прибоем, 15 биомов Уиттекера, хребты/леса/фактуры биомов, дороги, стеклянные границы, рамка атласа).
- `defaultConfig.js` — единый JSON-конфиг камеры, кисти, терраформинга, городов, рендера и хоткеев.
- `roadPathfinder.js` — поиск извилистых сухопутных трактов `A*` по графу провинций (обход морей/озёр и крутых гор), морские маршруты строго между прибрежными гаванями по водному графу, Чайкин-сглаживание и точное размещение портов на устье реки / реальном берегу (`findPortPlacement`).
- `store.js`, `metroViewSync.js`, `history.js`, `camera.js`, `spatial.js`, `viewportCulling.js`, `io.js`, `generatorRegistry.js` — состояние с автосбросом несовместимых инструментов, синхронизация Метро, полный Undo/Redo (включая гиперлинии, туманности и кэш чанков), камера с отступом под TopBar, геометрия, Frustum Culling, JSON/PNG, реестр генераторов.

### Генераторы (`src/generators/`)
- `fantasy/noise.js` — детерминированный PRNG и Simplex / fBm / Ridged 2D шум.
- `fantasy/voronoiMesh.js` — сетка Вороного с релаксацией Ллойда.
- `fantasy/pangaeaTectonics.js` — 4-этапный тектонический генератор Пангеи: композитные субплиты-метасферы + вырезатели воды для 3 подтипов (`Серповидная / Тетис`, `Кольцевая / Внутреннее море`, `Диагональная / S-образная`), двухслойный Domain Warping с безопасными 8–10% океана по краям, швы тектонических хребтов и BFS-фильтр прибрежных/удалённых островов.
- `fantasy/landforms.js` — диспетчер органических форм суши (`Пангея` → `pangaeaTectonics.js`, тектонические дуги `Архипелага`, `Внутреннее море`, `Разбитые континенты`).
- `fantasy/reliefAndHydrology.js` — независимое разделение суши и горных хребтов (`Ridged Multifractal`) во всех архетипах, постобработка связности Пангеи и трассировка рек от реальных горных истоков (`seaLevel`-адаптивный порог).
- `fantasy/windField.js` — 2D векторное поле ветров: широтные пояса Хэдли/Феррела без мёртвых зон, сбалансированный Curl-шум волн Россби и рельефная дефлексия вокруг горных хребтов.
- `fantasy/biomeClassifier.js` — диаграмма Уиттекера со строгим приоритетом температуры над влажностью.
- `fantasy/climateAndBiomes.js` — адвекция влаги по 2D ветрам, дождевая тень 30%–55%, морской бриз, речные долины, температура `±20°C` и live-пересчёт `recomputeFantasyClimate`.
- `fantasy/cityPlacement.js` — концентрация ~75–80% городов внутри держав (столица, береговой/устьевой порт, внутренние города, приграничная крепость) + 2–3 вольных поселения и автоматическая сухопутная/морская дорожная сеть.
- `fantasy/fantasyGenerator.js` — фасад генератора Фэнтези (`generate` + `recomputeClimate`).
- `galaxy/` — `galaxyLayout.js`, `hyperlanes.js` (триангуляция Делоне в обход пустого ядра), `sectorVoronoi.js`, `galaxyGenerator.js` (связный рост империй вдоль спиральных рукавов).
- `metro/` — `metroSurface.js` (диагональная река и кварталы радиации), `metroNetwork.js` (вывод станций на берег реки, Fisher-Yates), `metroFactions.js` (уникальные пограничные блокпосты), `metroGenerator.js`.
- `shared/sandboxChunkManager.js` — пустые чанки песочницы для всех 3 режимов с полными климатическими полями.

### Рендер (`src/render/`)
- `renderer.js` — цикл `requestAnimationFrame`, DPR по профилю, маршрутизация слоёв, кэш рельефа, подписи держав, атмосфера, PNG-экспорт (включая автоподгонку под чанки Песочницы).
- `coastGeometry.js` — сборка замкнутых береговых и государственных контуров, сглаживание Чайкина (устранение углов 120°), органическое возмущение бухт и NW Hillshading.
- `biomeTextures.js` — фактуры биомов (песчаные барханы, холмы, болотные протоки и камыши, арктические трещины, прибрежные шхеры и льдины).
- `fantasyDetails.js` — однопроходное акварельное сглаживание биомов, каскадные горные хребты со штриховкой тушью и плотные сросшиеся лесные массивы.
- `riverSplines.js` — сглаженные квадратичные B-сплайны рек с утолщением к устью и бликом.
- `fantasyBaker.js` & `terrainCache.js` — пайплайн запекания Фэнтези и переиспользуемый `OffscreenCanvas`-кэш (фиксированная карта и чанки `1000×1000` со сбросом по `mapSessionId`).
- `citySpritePrimitives.js` & `citySprites.js` — кэшированные в `OffscreenCanvas` изометрические миниатюры тушь + акварель (Столица, Город, Порт с маяком и гаванью, Крепость с донжоном, парусник).
- `layers/oceanLayer.js` — сапфировый океан, румбы и золочёная орнаментальная роза ветров в открытой воде.
- `layers/politicalOverlay.js` & `layers/provinceLayer.js` — «стеклянный» политический слой с кэшированными сглаженными контурами держав (без разрыва при зуме), космические сектора и неоновые границы.
- `layers/citiesLayer.js` — извилистые сухопутные тракты, морские маршруты с парусниками, спрайты городов и классические подписи.
- `layers/riverLayer.js`, `layers/spaceLayer.js`, `layers/metroSurfaceLayer.js`, `layers/metroLayer.js`, `layers/nationLabelsLayer.js`, `layers/atmosphereLayer.js`, `layers/focusLayer.js`, `layers/entitiesLayer.js`.

### Инструменты (`src/tools/`) и Интерфейс (`src/ui/`)
- `toolActions.js`, `unitActions.js`, `cityActions.js` (с привязкой портов к берегу и валидацией A*-путей), `terraformActions.js` (биомы Уиттекера), `metroActions.js`, `spaceActions.js`, `inputController.js`, `hoverTracker.js`, `keyboardController.js`.
- `topBar.js`, `toolbar.js`, `nationsPanel.js`, `overlayUi.js`, `generatorPanel.js`, `generatorTemplates.js`, `inspector.js`, `inspectorEvents.js`, `inspectorFields.js`, шаблоны карточек.

### Сборка
- `src/main.js` — регистрация генераторов, `SandboxChunkManager`, инструменты и UI.
