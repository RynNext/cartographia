/**
 * Палитра и визуальные параметры живописного фэнтези-атласа (стиль тушь + акварель по референсам 1–6):
 * сапфировый океан с золочёной розой ветров и румбами, многослойный бирюзовый шельф с пеной прибоя,
 * благородная палитра 15 биомов Уиттекера, каскадные горные хребты, сросшиеся лесные массивы,
 * фактуры биомов, извилистые тракты и «стеклянный» политический слой со сглаженными светящимися границами.
 */

export const FANTASY_RENDER_STYLE = {
  // Глубокий сапфировый океан и навигационные румбы
  oceanColor: '#0E2D4C',
  oceanDeepColor: '#091E33',
  oceanMidColor: '#103152',
  oceanShallowBgColor: '#16426A',
  coastalShelfColor: '#1D5E70',

  // Многослойный акварельный переход бирюзового шельфа к береговой кромке
  shelfLayers: [
    { width: 52, color: 'rgba(18, 86, 110, 0.28)' },
    { width: 32, color: 'rgba(32, 134, 140, 0.36)' },
    { width: 18, color: 'rgba(46, 166, 158, 0.45)' },
    { width: 8, color: 'rgba(92, 204, 196, 0.44)' },
  ],
  surfGlowColor: 'rgba(210, 248, 246, 0.28)',
  surfGlowWidth: 4.5,
  surfStrokeColor: 'rgba(255, 255, 255, 0.50)',
  surfStrokeWidth: 1.6,
  coastlineStroke: 'rgba(32, 34, 30, 0.72)',
  coastlineWidth: 1.45,
  coastFractalAmp: 0.24,

  // Навигационные линии (румбы) и золочёная роза ветров
  rhumbLineColor: 'rgba(186, 220, 238, 0.068)',
  rhumbAccentColor: 'rgba(218, 186, 126, 0.14)',
  rhumbRayCount: 16,
  rhumbRingStep: 360,
  rhumbLineWidth: 0.85,
  compassGoldLight: '#e3c07b',
  compassGoldDark: '#8b6430',
  compassInkColor: '#251a0c',

  // Деликатная сетка провинций (континент воспринимается как цельное художественное полотно)
  provinceBorderColor: 'rgba(36, 28, 18, 0.13)',
  provinceBorderWidth: 0.6,

  // Однопроходное акварельное сглаживание биомов и плавный NW Hillshading
  biomeBlendBlurPx: 20,
  biomeBlendAlpha: 0.84,
  hillshadeBlurPx: 14,
  hillshadeLightX: -0.707,
  hillshadeLightY: -0.707,
  hillshadeStrength: 0.34,
  hillshadeCastShadowAlpha: 0.18,

  // Художественные хребты гор, сросшиеся леса и фактуры биомов (тушь + акварель)
  reliefDetails: {
    mountainLightColor: '#a79e8e',
    mountainMidColor: '#81796c',
    mountainShadowColor: '#4e4841',
    mountainInkColor: 'rgba(32, 25, 19, 0.72)',
    mountainHatchColor: 'rgba(24, 19, 15, 0.36)',
    mountainSnowColor: '#edf3f6',
    mountainSnowShadow: '#c7d5de',
    mountainSnowMinHeight: 0.64,
    mountainCastShadow: 'rgba(18, 22, 24, 0.22)',
    forestOutlineColor: 'rgba(22, 34, 18, 0.62)',
    treeShadowColor: 'rgba(18, 26, 14, 0.28)',
    treeColors: {
      temperate_forest: ['#4a7038', '#5b8244', '#3d5f2f', '#668c4b'],
      taiga: ['#335746', '#3f6855', '#29483a', '#48735e'],
      snow_taiga: ['#53736c', '#668780', '#44605a'],
      jungle: ['#28613a', '#347848', '#1f4f2f', '#3d8550'],
    },
    treeHighlightColor: 'rgba(196, 226, 144, 0.30)',
    snowTreeHighlightColor: 'rgba(236, 246, 252, 0.76)',
    duneLightColor: 'rgba(236, 212, 154, 0.55)',
    duneShadowColor: 'rgba(148, 108, 54, 0.34)',
    hillStrokeColor: 'rgba(66, 58, 34, 0.26)',
    hillHighlightColor: 'rgba(238, 228, 178, 0.28)',
    marshWaterColor: 'rgba(54, 134, 138, 0.48)',
    marshReedColor: 'rgba(34, 58, 38, 0.42)',
    iceCrackColor: 'rgba(120, 162, 188, 0.42)',
    iceFloeColor: 'rgba(226, 240, 248, 0.72)',
  },

  // Сплайновые реки бирюзово-голубого оттенка с бережком и бликом
  riverColor: '#3699ad',
  riverBankColor: 'rgba(22, 56, 66, 0.50)',
  riverHighlightColor: 'rgba(205, 245, 248, 0.44)',
  riverMinWidth: 1.25,
  riverMaxWidth: 5.8,
  riverFlowScale: 0.52,

  // Извилистые сухопутные тракты и морские торговые пути
  roadLandCasing: 'rgba(54, 38, 20, 0.56)',
  roadLandCore: '#d8be88',
  roadLandHighlight: 'rgba(250, 240, 212, 0.48)',
  roadSeaColor: 'rgba(226, 204, 152, 0.62)',

  // «Стеклянный» политический слой и плавные светящиеся границы держав (как на фото 1–3)
  neutralFill: '#a6a164',
  politicalFillAlpha: 0.22,
  politicalOuterGlowWidth: 11.0,
  politicalOuterGlowAlpha: 0.34,
  politicalBorderCoreWidth: 2.35,
  politicalBorderCoreAlpha: 0.95,
  politicalInnerGlowWidth: 13.5,
  politicalInnerGlowAlpha: 0.38,
  politicalShadowBlur: 12,
  nationBorderColor: 'rgba(248, 242, 226, 0.74)',
  nationBorderWidth: 1.9,

  // Типографика, виньетка и декоративная рамка атласа
  fantasyFontFamily: "'Cinzel', 'Cormorant Garamond', Georgia, serif",
  fantasyCurveFactor: 0.14,
  fantasyLabelMaxSpanRatio: 0.86,
  vignetteInnerRatio: 0.46,
  vignetteColor: 'rgba(5, 13, 24, 0.52)',
  grainAlpha: 0.042,
  grainTileSize: 64,
  atlasFrameOuter: 'rgba(172, 144, 98, 0.55)',
  atlasFrameInner: 'rgba(64, 48, 28, 0.75)',
  exportBackground: '#091E33',
};

export const FANTASY_TERRAIN_TYPES = {
  ocean: { label: 'Океан', color: '#0E2D4C' },
  coast: { label: 'Побережье', color: '#d4c38d' },
  glacier: { label: 'Ледники / Арктика', color: '#dce7ee' },
  tundra: { label: 'Тундра', color: '#a5b0a2' },
  snow_taiga: { label: 'Снежная тайга', color: '#799086' },
  cold_steppe: { label: 'Холодная степь', color: '#a5a379' },
  taiga: { label: 'Тайга', color: '#4c6d56' },
  steppe: { label: 'Степь / Прерия', color: '#c4b16e' },
  grassland: { label: 'Луга', color: '#9aa85e' },
  temperate_forest: { label: 'Умеренный лес', color: '#5b7f49' },
  marsh: { label: 'Болото', color: '#597462' },
  desert: { label: 'Пустыня', color: '#d4b370' },
  savanna: { label: 'Саванна', color: '#c2a75f' },
  jungle: { label: 'Джунгли', color: '#396d46' },
  mountains: { label: 'Горы', color: '#8a8275' },
};
