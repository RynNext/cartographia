/**
 * Отсечение невидимых объектов за пределами камеры (Viewport Frustum Culling)
 * и расчёт видимых чанков для бесконечного мира.
 */

export function computeViewportBounds(viewport, marginWorld = 60) {
  const { width, height, camera } = viewport;
  const halfW = width / (2 * camera.zoom) + marginWorld;
  const halfH = height / (2 * camera.zoom) + marginWorld;
  return {
    minX: camera.x - halfW,
    minY: camera.y - halfH,
    maxX: camera.x + halfW,
    maxY: camera.y + halfH,
  };
}

export function bboxIntersects(bbox, viewBounds) {
  if (!bbox || !viewBounds) return true;
  return !(
    bbox.maxX < viewBounds.minX ||
    bbox.minX > viewBounds.maxX ||
    bbox.maxY < viewBounds.minY ||
    bbox.minY > viewBounds.maxY
  );
}

export function pointInBounds(x, y, viewBounds, pad = 0) {
  if (!viewBounds) return true;
  return (
    x >= viewBounds.minX - pad &&
    x <= viewBounds.maxX + pad &&
    y >= viewBounds.minY - pad &&
    y <= viewBounds.maxY + pad
  );
}

export function segmentIntersectsBounds(x1, y1, x2, y2, viewBounds, pad = 0) {
  if (!viewBounds) return true;
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  return !(
    maxX < viewBounds.minX - pad ||
    minX > viewBounds.maxX + pad ||
    maxY < viewBounds.minY - pad ||
    minY > viewBounds.maxY + pad
  );
}

export function getVisibleChunkCoords(viewBounds, chunkSize = 1000) {
  const minCx = Math.floor(viewBounds.minX / chunkSize);
  const maxCx = Math.floor(viewBounds.maxX / chunkSize);
  const minCy = Math.floor(viewBounds.minY / chunkSize);
  const maxCy = Math.floor(viewBounds.maxY / chunkSize);
  const coords = [];

  for (let cy = minCy; cy <= maxCy; cy += 1) {
    for (let cx = minCx; cx <= maxCx; cx += 1) {
      coords.push({ cx, cy, key: `${cx},${cy}` });
    }
  }
  return coords;
}
