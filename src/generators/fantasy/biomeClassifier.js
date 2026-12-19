/**
 * Классификация биомов по диаграмме Уиттекера со строгим приоритетом температуры над влажностью:
 * сухой холод никогда не превращается в жёлтую пустыню.
 */

export function classifyBiome(c) {
  if (!c.isLand) return c.isShelf ? 'coast' : 'ocean';

  const h = c.heightAboveSea ?? 0;
  const tC = c.temperatureC ?? 14;
  const m = c.moisture ?? 0.5;

  // Высокогорные хребты и ледниковые вершины
  if (h > 0.66) return tC < -2 ? 'glacier' : 'mountains';

  // T < -5°C: Ледники / Арктическая пустошь
  if (tC < -5) return 'glacier';

  // -5°C <= T < 3°C: Тундра (сухо/средне) или Снежная тайга (влажно)
  if (tC < 3) {
    return m >= 0.55 ? 'snow_taiga' : 'tundra';
  }

  // 3°C <= T < 12°C: Холодная степь (< 25%), Тайга (25%–75%), Болото (> 75% в низинах)
  if (tC < 12) {
    if (m < 0.25) return 'cold_steppe';
    if (m > 0.75 && h < 0.26) return 'marsh';
    return 'taiga';
  }

  // 12°C <= T < 22°C: Степь (< 30%), Луга (30%–50%), Умеренный лес (50%–80%), Болото (> 80% в низинах)
  if (tC < 22) {
    if (c.isCoastal && h < 0.06 && m < 0.48) return 'coast';
    if (m < 0.30) return 'steppe';
    if (m < 0.50) return 'grassland';
    if (m > 0.80 && h < 0.26) return 'marsh';
    return 'temperate_forest';
  }

  // T >= 22°C: Пустыня (< 25%), Саванна (25%–55%), Тропические джунгли (> 55%)
  if (c.isCoastal && h < 0.06 && m < 0.45) return 'coast';
  if (m < 0.25) return 'desert';
  if (m <= 0.55) return 'savanna';
  return 'jungle';
}
