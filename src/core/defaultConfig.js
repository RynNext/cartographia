import { FANTASY_CONFIG, GALAXY_CONFIG, METRO_CONFIG } from './worldConfigs.js';
import { GRAPHICS_PROFILES } from './graphicsConfig.js';
import { FANTASY_RENDER_STYLE, FANTASY_TERRAIN_TYPES } from './fantasyVisualConfig.js';

/**
 * Единая JSON-конфигурация карты, камеры, профилей графики, инструментов, городов и рендера.
 * Ни одна функция отрисовки не должна содержать жёстко зашитых чисел.
 */
export const DEFAULT_CONFIG = {
  camera: {
    minZoom: 0.2,
    maxZoom: 4.8,
    wheelZoomStep: 1.12,
    panKeySpeed: 680,
    flyLerpSpeed: 7.5,
    focusPaddingFactor: 0.72,
    defaultZoom: 0.68,
  },

  history: {
    maxSteps: 60,
  },

  graphicsProfiles: GRAPHICS_PROFILES,

  brush: {
    defaultMode: 'single',
    defaultRadiusWorld: 135,
    minRadiusWorld: 60,
    maxRadiusWorld: 320,
    stepRadiusWorld: 15,
    previewStroke: 'rgba(243, 156, 18, 0.9)',
    previewFill: 'rgba(230, 126, 34, 0.14)',
  },

  terraform: {
    defaultMode: 'relief',
    defaultBrushSize: 1,
    minBrushSize: 1,
    maxBrushSize: 5,
    defaultBiome: 'grassland',
    elevationStep: 0.085,
    edgeHitTolerance: 24,
    manualRiverFlow: 2.6,
    biomes: ['grassland', 'temperate_forest', 'taiga', 'desert', 'jungle', 'marsh', 'tundra', 'mountains'],
  },

  cities: {
    radius: 8.5,
    minScaleZoom: 0.45,
    maxScaleZoom: 1.45,
    hitPadding: 7,
    labelMinZoom: 0.56,
    labelFontSize: 10.5,
    labelColor: '#f3ece1',
    tradeRouteColor: 'rgba(243, 156, 18, 0.78)',
    tradeRouteWidth: 2.0,
    tradeRouteDash: [8, 6],
    defaultPopulation: 12000,
    types: {
      capital: { label: 'Столица', symbol: '♛', color: '#f39c12', bg: '#2b1e0a' },
      city: { label: 'Город', symbol: '●', color: '#f3ece1', bg: '#241e1b' },
      port: { label: 'Порт', symbol: '⚓', color: '#60a5fa', bg: '#152538' },
      fortress: { label: 'Крепость', symbol: '♜', color: '#d4c5b2', bg: '#2a221d' },
    },
    statuses: {
      normal: { label: 'Обычный', color: '#52b788' },
      besieged: { label: 'В осаде', color: '#e05a47' },
      ruined: { label: 'Разрушен', color: '#7d6f64' },
    },
    buildingPresets: ['Рынок', 'Верфь', 'Казармы', 'Стены', 'Академия', 'Храм', 'Кузница'],
  },

  generator: FANTASY_CONFIG,
  galaxy: GALAXY_CONFIG,
  metro: METRO_CONFIG,

  render: {
    ...FANTASY_RENDER_STYLE,

    unexploredBgColor: '#0b1622',
    unexploredGridColor: 'rgba(168, 200, 224, 0.05)',
    unexploredBorderColor: 'rgba(230, 126, 34, 0.25)',
    oceanGridColor: 'rgba(190, 225, 245, 0.04)',
    oceanGridStep: 140,
    cullMarginWorld: 80,

    nationLabels: {
      minZoom: 0.24,
      maxZoom: 2.35,
      fadeSpan: 0.2,
      minFontWorld: 18,
      maxFontWorld: 68,
      spanScaleFactor: 0.165,
      maxTiltRad: 0.78,
      fillColor: 'rgba(252, 247, 234, 0.94)',
      strokeColor: 'rgba(12, 10, 8, 0.86)',
      strokeWidthFactor: 0.17,
      shadowBlur: 10,
    },

    spaceBgColor: '#090A0F',
    spaceParallaxFactors: [0.24, 0.54, 0.86],
    spaceTwinkleSpeed: 2.2,
    spaceStarHaloFactor: 3.4,
    spaceNeonOuterWidth: 7.5,
    spaceNeonOuterAlpha: 0.34,
    spaceNeonCoreWidth: 2.0,
    spaceCoreInnerColor: 'rgba(255, 224, 170, 0.34)',
    spaceCoreMidColor: 'rgba(230, 126, 34, 0.13)',
    spaceCoreOuterColor: 'rgba(9, 10, 15, 0)',
    spaceGridColor: 'rgba(243, 236, 225, 0.032)',
    spaceNeutralFill: 'rgba(38, 42, 58, 0.18)',
    spaceSectorAlpha: 0.26,
    spaceSectorBorderColor: 'rgba(243, 236, 225, 0.09)',
    spaceOuterBorderColor: 'rgba(243, 236, 225, 0.65)',
    hyperlaneColor: 'rgba(186, 214, 247, 0.25)',
    hyperlaneLongColor: 'rgba(243, 156, 18, 0.46)',
    hyperlaneLogisticsColor: 'rgba(243, 156, 18, 0.68)',
    hyperlaneWidth: 1.15,
    hyperlaneLogisticsWidth: 1.85,
    starLabelMinZoom: 0.92,
    starLabelFontSize: 10.5,
    starLabelColor: 'rgba(243, 236, 225, 0.9)',
    spaceResourceRamp: ['#242a3a', '#355c72', '#4a8f6f', '#c9973e', '#f39c12'],

    metroSchemaBg: '#12100f',
    metroSurfaceBg: '#1a1715',
    metroDistrictFill: '#24201d',
    metroDistrictBorder: 'rgba(168, 153, 140, 0.2)',
    metroSubGridStep: 60,
    metroSubGridColor: 'rgba(243, 236, 225, 0.035)',
    metroCityRiverColor: '#1f445c',
    metroCityRiverWidth: 38,
    metroRiverEmbankmentColor: '#5c6b73',
    metroBridgeColor: '#7d6f64',
    metroRadHatchStep: 18,
    metroRadHatchColor: 'rgba(190, 242, 100, 0.24)',
    metroLineCasingColor: '#090807',
    metroLineCasingExtra: 3.8,
    metroLineWidth: 5.5,
    metroControlCasingWidth: 12.0,
    metroStationRadius: 7.5,
    metroHubRadius: 11.5,
    metroHubCapsuleHalfLen: 6.5,
    metroLabelBgColor: 'rgba(18, 15, 13, 0.84)',
    metroLabelPadX: 5,
    metroLabelPadY: 2.5,
    metroTunnelHitTolerance: 16,
    metroLabelMinZoom: 0.5,
    metroLabelFontSize: 10.5,
    metroLabelColor: '#f3ece1',
    metroDimAlpha: 0.18,

    hoverOverlayColor: 'rgba(255, 248, 230, 0.16)',
    selectedStrokeColor: '#f39c12',
    selectedStrokeWidth: 2.4,

    focusDimColor: 'rgba(12, 15, 20, 0.72)',
    focusFadeSpeed: 9.0,
    focusGlowColor: '#e67e22',
    focusGlowBlur: 14,
    focusContourColor: '#fff0d9',
    focusContourWidth: 3.0,

    diplomaticSelectedColor: '#52b788',
    diplomaticOtherNationColor: '#5c5047',
    diplomaticNeutralColor: '#2d2622',

    elevationRamp: ['#2f6f4e', '#76a85a', '#c9b36b', '#9f7852', '#7c6f68', '#e6ecef'],
    temperatureRamp: ['#3a7ec2', '#6cbde0', '#86cc74', '#e3bd57', '#e67e22', '#c0392b'],
    moistureRamp: ['#cca05e', '#b5ad65', '#68a678', '#3c8dad', '#205b8a'],
    oceanDiagnosticAlpha: 0.34,

    windArrowColor: 'rgba(243, 236, 225, 0.52)',
    windArrowStep: 165,
    windArrowLength: 34,
    windArrowHeadSize: 7,
    windArrowLineWidth: 1.4,

    exportScale: 1.5,
  },

  terrainTypes: FANTASY_TERRAIN_TYPES,

  legions: {
    badgeWidth: 58,
    badgeHeight: 22,
    badgeRadius: 5,
    fontSize: 11,
    minScaleZoom: 0.45,
    maxScaleZoom: 1.5,
    stackOffsetX: 16,
    stackOffsetY: 14,
    defaultManpower: 10000,
    defaultName: 'Новый отряд',
    defaultCommander: 'Командир',
    borderColor: '#f3ece1',
    selectedBorderColor: '#f39c12',
    dragAlpha: 0.85,
  },

  markers: {
    radius: 13,
    minScaleZoom: 0.5,
    maxScaleZoom: 1.4,
    hitPadding: 5,
    types: {
      capital: { label: 'Столица', symbol: '★', color: '#f39c12', bg: '#2b1e0a' },
      fortress: { label: 'Крепость', symbol: '♜', color: '#d4c5b2', bg: '#261f1b' },
      battle: { label: 'Битва', symbol: '⚔', color: '#e05a47', bg: '#301414' },
      ruins: { label: 'Руины', symbol: '❖', color: '#e67e22', bg: '#291a10' },
    },
  },

  hotkeys: {
    select: 'v',
    brush: 'b',
    terrain: 't',
    metro: 'r',
    nations: 'n',
    legion: 'l',
    marker: 'm',
    eraser: 'e',
    focus: 'f',
  },
};

export function createDefaultConfig() {
  return structuredClone(DEFAULT_CONFIG);
}
