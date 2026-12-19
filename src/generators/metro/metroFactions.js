/**
 * Стартовая рассадка подземных фракций Метро:
 * - Союз Кольца (Ганза) на кольцевой ветке
 * - Красная Линия и Изумрудная Коммуна на радиусах
 * - Полис в центральном пересадочном узле
 * - Изолированный Бункер Д-6 на секретной ветке
 * + отряды на станциях и уникальных пограничных перегонах (без конфликтов блокпостов).
 */

const METRO_FACTIONS = [
  {
    id: 'met_hanza',
    name: 'Союз Кольца (Ганза)',
    color: '#e67e22',
    rulerName: 'Совет Директоров',
    rulerTitle: 'Торговая Конфедерация',
    description: 'Богатейшая торговая федерация, контролирующая ключевые станции и гермоворота Кольцевой линии.',
  },
  {
    id: 'met_red',
    name: 'Красная Линия',
    color: '#d94848',
    rulerName: 'Товарищ Москвин',
    rulerTitle: 'Генсек',
    description: 'Милитаризированная держава радиальной ветки с укреплёнными блокпостами в туннелях.',
  },
  {
    id: 'met_polis',
    name: 'Полис (Центр)',
    color: '#3b82f6',
    rulerName: 'Полковник Мельник',
    rulerTitle: 'Командор Ордена',
    description: 'Научный и дипломатический центр подземки у главного пересадочного узла.',
  },
  {
    id: 'met_green',
    name: 'Изумрудная Коммуна',
    color: '#10b981',
    rulerName: 'Староста Ветров',
    rulerTitle: 'Хранитель Ферм',
    description: 'Мирная сеть гидропонных станций и грибных ферм на зелёной ветке.',
  },
  {
    id: 'met_bunker',
    name: 'Бункер Д-6',
    color: '#9c36b5',
    rulerName: 'Командир Дельта',
    rulerTitle: 'Начальник Объекта',
    description: 'Закрытый военный комплекс, соединённый с сетью секретными перегонами Метро-2.',
  },
];

const DANGEROUS = new Set(['abandoned', 'flooded', 'irradiated']);

export function seedMetroFactions(stations, tunnels) {
  const nations = {};
  for (const f of METRO_FACTIONS) nations[f.id] = { ...f };

  const owners = {};
  const legions = [];
  const markers = [];
  const byId = new Map(stations.map((s) => [s.id, s]));

  const claimCluster = (factionId, seedStation, maxCount, preferLineId = null) => {
    if (!seedStation || owners[seedStation.id]) return [];
    const claimed = [seedStation];
    owners[seedStation.id] = factionId;
    if (DANGEROUS.has(seedStation.status)) seedStation.status = 'inhabited';

    const queue = [seedStation];
    while (queue.length > 0 && claimed.length < maxCount) {
      const curr = queue.shift();
      const nbs = curr.neighbors
        .map((id) => byId.get(id))
        .filter((s) => s && !owners[s.id] && !DANGEROUS.has(s.status))
        .sort((a, b) => {
          const aMatch = preferLineId && a.lineIds.includes(preferLineId) ? 0 : 1;
          const bMatch = preferLineId && b.lineIds.includes(preferLineId) ? 0 : 1;
          return aMatch - bMatch;
        });

      for (let i = 0; i < nbs.length && claimed.length < maxCount; i += 1) {
        owners[nbs[i].id] = factionId;
        claimed.push(nbs[i]);
        queue.push(nbs[i]);
      }
    }
    return claimed;
  };

  const ringSeed = stations.find((s) => s.lineIds.includes('line_ring_1') && !DANGEROUS.has(s.status)) || stations[0];
  const hanzaStations = claimCluster('met_hanza', ringSeed, 6, 'line_ring_1');

  const hubSeed = stations.find((s) => s.isHub && !owners[s.id] && !DANGEROUS.has(s.status)) ||
    stations.find((s) => !owners[s.id]);
  const polisStations = claimCluster('met_polis', hubSeed, 4);

  const redSeed = stations.find((s) => s.lineIds.includes('line_rad_1') && !owners[s.id] && !DANGEROUS.has(s.status)) ||
    stations.find((s) => !owners[s.id]);
  const redStations = claimCluster('met_red', redSeed, 5, 'line_rad_1');

  const greenSeed = stations.find((s) => s.lineIds.includes('line_rad_2') && !owners[s.id] && !DANGEROUS.has(s.status)) ||
    stations.find((s) => !owners[s.id]);
  const greenStations = claimCluster('met_green', greenSeed, 4, 'line_rad_2');

  const bunkerSeed = stations.find((s) => s.isSecret && !owners[s.id]);
  const bunkerStations = bunkerSeed ? claimCluster('met_bunker', bunkerSeed, 2, 'line_secret') : [];

  for (let i = 0; i < tunnels.length; i += 1) {
    const t = tunnels[i];
    const oa = owners[t.fromId];
    const ob = owners[t.toId];
    if (oa && oa === ob && t.type !== 'collapsed') owners[t.id] = oa;
  }

  const factionClaims = [
    { id: 'met_hanza', list: hanzaStations, squad: 'I Караванная рота', power: 1200 },
    { id: 'met_polis', list: polisStations, squad: 'Отряд Спарты', power: 850 },
    { id: 'met_red', list: redStations, squad: 'I Гвардейский полк', power: 1600 },
    { id: 'met_green', list: greenStations, squad: 'Ополчение Коммуны', power: 750 },
    { id: 'met_bunker', list: bunkerStations, squad: 'Гарнизон Д-6', power: 600 },
  ];

  const claimedCheckpoints = new Set();

  for (const fc of factionClaims) {
    const cap = fc.list[0];
    if (!cap) continue;

    markers.push({
      id: `m_cap_${fc.id}`,
      type: 'capital',
      title: `Штаб: ${cap.name}`,
      description: `Центральная станция фракции «${nations[fc.id].name}».`,
      x: cap.center.x,
      y: cap.center.y - 18,
      provinceId: cap.id,
    });

    legions.push({
      id: `sq_${fc.id}_1`,
      nationId: fc.id,
      provinceId: cap.id,
      name: fc.squad,
      manpower: fc.power,
      commander: nations[fc.id].rulerName,
      description: 'Основной гарнизон столичной станции.',
    });

    // Блокпост на свободном пограничном перегоне (без дублирования на чужом блокпосте)
    const borderTunnel = tunnels.find(
      (t) =>
        t.type !== 'collapsed' &&
        !owners[t.id] &&
        !claimedCheckpoints.has(t.id) &&
        ((owners[t.fromId] === fc.id && owners[t.toId] !== fc.id) ||
          (owners[t.toId] === fc.id && owners[t.fromId] !== fc.id))
    );
    if (borderTunnel) {
      claimedCheckpoints.add(borderTunnel.id);
      owners[borderTunnel.id] = fc.id;
      legions.push({
        id: `sq_${fc.id}_cp`,
        nationId: fc.id,
        provinceId: borderTunnel.id,
        name: 'Туннельный блокпост',
        manpower: 350,
        commander: 'Комендант гермоворот',
        description: 'Укреплённый пост в перегоне на границе контролируемой зоны.',
      });
    }
  }

  return { initialNations: nations, initialOwners: owners, initialLegions: legions, initialMarkers: markers };
}
