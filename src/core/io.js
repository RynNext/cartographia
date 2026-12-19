/**
 * Импорт/экспорт проекта в JSON и экспорт чистой карты в PNG.
 */
function sanitizeFilename(name, fallback) {
  const cleaned = (name || fallback)
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_');
  return cleaned || fallback;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportProjectJson(store) {
  const snapshot = store.getSerializableSnapshot();
  const payload = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const filename = `${sanitizeFilename(snapshot.project.name, 'atlas_project')}.json`;
  triggerDownload(blob, filename);
  return filename;
}

export function validateProjectData(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Файл не содержит корректный JSON-объект.');
  }
  if (!data.project || !data.map || !Array.isArray(data.map.provinces)) {
    throw new Error('Отсутствует структура карты или провинций.');
  }
  if (!Array.isArray(data.turns) || data.turns.length === 0) {
    throw new Error('Отсутствуют данные ходов кампании.');
  }
  return true;
}

export async function importProjectJson(file, store, history, onLoaded) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  validateProjectData(parsed);
  store.loadSerializableSnapshot(parsed);
  history.reset();
  if (onLoaded) onLoaded();
}

export function exportMapPng(renderer, store) {
  const { map, config, project } = store.state;
  const scale = config.render.exportScale;
  const offscreen = document.createElement('canvas');
  offscreen.width = Math.round(map.width * scale);
  offscreen.height = Math.round(map.height * scale);

  const ctx = offscreen.getContext('2d');
  renderer.renderStaticExport(ctx, offscreen.width, offscreen.height);

  const filename = `${sanitizeFilename(project.name, 'atlas_map')}.png`;
  return new Promise((resolve, reject) => {
    offscreen.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Не удалось сформировать PNG-изображение.'));
        return;
      }
      triggerDownload(blob, filename);
      resolve(filename);
    }, 'image/png');
  });
}