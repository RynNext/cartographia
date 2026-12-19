import { METRO_CONFIG } from '../../core/worldConfigs.js';
import { createMetroRng, generateMetroSurface } from './metroSurface.js';
import { generateMetroNetwork } from './metroNetwork.js';
import { seedMetroFactions } from './metroFactions.js';
import { createInitialSandboxWorld } from '../shared/sandboxChunkManager.js';

/**
 * Фасад изолированного генератора режима «Метро» (Фиксированная сеть и Пустая песочница).
 */
export const metroWorldGenerator = {
  id: METRO_CONFIG.defaultId,
  label: 'Метро (Подземка и Поверхность)',
  description: 'Кольцевые и радиальные ветки, пересадки, Метро-2, обвалы, поверхность и пустая песочница.',
  defaultParams: METRO_CONFIG.defaultParams,

  generate(inputParams = {}) {
    const params = { ...METRO_CONFIG.defaultParams, ...inputParams };
    if (params.worldMode === 'infinite') {
      return createInitialSandboxWorld('metro', params);
    }

    const rand = createMetroRng(params.seed);
    const surface = generateMetroSurface(params, rand);
    const { stations, tunnels, lines } = generateMetroNetwork(params, rand, surface.cityRiver);
    const politics = seedMetroFactions(stations, tunnels);

    return {
      kind: 'metro',
      worldMode: 'fixed',
      width: params.width,
      height: params.height,
      provinces: stations,
      waterCells: [],
      rivers: [],
      metro: {
        lines,
        tunnels,
        surfaceDistricts: surface.surfaceDistricts,
        cityRiver: surface.cityRiver,
        bridges: surface.bridges,
      },
      climateMeta: {
        surfaceRadiation: params.surfaceRadiation,
        destructionLevel: params.destructionLevel,
      },
      ...politics,
      initialCities: [],
      initialTradeRoutes: [],
    };
  },
};
