import {
  drawFlag,
  drawHouse,
  drawRoundTower,
  INK,
  paintSailboatSprite,
  ROOF_RED_D,
  ROOF_RED_L,
  ROOF_SLATE_D,
  ROOF_SLATE_L,
  STONE_D,
  STONE_L,
  STONE_M,
} from './citySpritePrimitives.js';

/**
 * Кэшированные в OffscreenCanvas изометрические миниатюры тушь + акварель (по референсам 4, 5, 6):
 * Столица, Город, Порт (гавань + маяк + пирсы + парусник), Крепость (донжон + 4 башни на скалах).
 */

const SPRITE_SIZE = 128;
const SPRITE_CACHE = new Map();

function createCanvas(size) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(size, size);
  const el = document.createElement('canvas');
  el.width = size;
  el.height = size;
  return el;
}

function paintCapitalSprite(ctx) {
  ctx.fillStyle = 'rgba(12, 16, 14, 0.34)';
  ctx.beginPath();
  ctx.ellipse(64, 88, 48, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = STONE_M;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(22, 72);
  ctx.lineTo(38, 52);
  ctx.lineTo(90, 52);
  ctx.lineTo(106, 72);
  ctx.lineTo(92, 92);
  ctx.lineTo(36, 92);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawRoundTower(ctx, 36, 62, 7, 20, false);
  drawRoundTower(ctx, 92, 62, 7, 20, false);

  ctx.fillStyle = STONE_L;
  ctx.fillRect(51, 38, 26, 36);
  ctx.fillStyle = STONE_M;
  ctx.fillRect(65, 38, 12, 36);
  ctx.strokeRect(51, 38, 26, 36);
  ctx.fillStyle = ROOF_RED_L;
  ctx.beginPath();
  ctx.moveTo(48, 39);
  ctx.lineTo(64, 14);
  ctx.lineTo(80, 39);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = ROOF_RED_D;
  ctx.beginPath();
  ctx.moveTo(64, 14);
  ctx.lineTo(80, 39);
  ctx.lineTo(65, 39);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawFlag(ctx, 64, 15, '#e69f2e');

  drawHouse(ctx, 41, 76, 15, 10, ROOF_RED_L, ROOF_RED_D);
  drawHouse(ctx, 86, 76, 15, 10, ROOF_RED_L, ROOF_RED_D);
  drawHouse(ctx, 56, 82, 16, 10, '#d5784f', ROOF_RED_D);
  drawHouse(ctx, 74, 83, 15, 9, ROOF_RED_L, ROOF_RED_D);

  ctx.fillStyle = STONE_L;
  ctx.fillRect(26, 80, 76, 14);
  ctx.fillStyle = STONE_D;
  ctx.fillRect(68, 80, 34, 14);
  ctx.strokeRect(26, 80, 76, 14);

  drawRoundTower(ctx, 25, 90, 8, 22, false);
  drawRoundTower(ctx, 103, 90, 8, 22, false);
  drawRoundTower(ctx, 64, 95, 9, 17, false);

  ctx.fillStyle = '#33251a';
  ctx.beginPath();
  ctx.arc(64, 94, 5.5, Math.PI, 0);
  ctx.lineTo(69.5, 98);
  ctx.lineTo(58.5, 98);
  ctx.closePath();
  ctx.fill();
}

function paintCitySprite(ctx) {
  ctx.fillStyle = 'rgba(12, 16, 14, 0.30)';
  ctx.beginPath();
  ctx.ellipse(64, 86, 38, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  drawRoundTower(ctx, 64, 68, 7.5, 24, true, ROOF_RED_D);
  drawFlag(ctx, 64, 30, '#e67e22');
  drawHouse(ctx, 46, 76, 16, 11, ROOF_RED_L, ROOF_RED_D);
  drawHouse(ctx, 82, 76, 16, 11, '#d3764d', ROOF_RED_D);
  drawHouse(ctx, 58, 84, 17, 11, ROOF_RED_L, ROOF_RED_D);
  drawHouse(ctx, 74, 85, 15, 10, '#c25b3a', ROOF_RED_D);

  ctx.fillStyle = STONE_L;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.fillRect(36, 82, 56, 9);
  ctx.strokeRect(36, 82, 56, 9);
  drawRoundTower(ctx, 36, 89, 5.5, 14, false);
  drawRoundTower(ctx, 92, 89, 5.5, 14, false);
}

function paintPortSprite(ctx) {
  ctx.fillStyle = 'rgba(54, 168, 172, 0.42)';
  ctx.beginPath();
  ctx.ellipse(76, 80, 38, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  drawHouse(ctx, 36, 66, 17, 11, ROOF_SLATE_L, ROOF_SLATE_D);
  drawHouse(ctx, 55, 62, 18, 12, '#7892a6', ROOF_SLATE_D);
  drawHouse(ctx, 30, 80, 17, 11, ROOF_SLATE_L, ROOF_SLATE_D);
  drawHouse(ctx, 49, 78, 19, 12, ROOF_SLATE_L, ROOF_SLATE_D);

  ctx.fillStyle = '#9c784e';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(58, 72, 24, 5);
  ctx.strokeRect(58, 72, 24, 5);
  ctx.fillRect(62, 82, 22, 5);
  ctx.strokeRect(62, 82, 22, 5);

  ctx.fillStyle = STONE_L;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(42, 92);
  ctx.lineTo(86, 96);
  ctx.lineTo(100, 84);
  ctx.lineTo(92, 80);
  ctx.lineTo(82, 89);
  ctx.lineTo(44, 86);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e7decb';
  ctx.beginPath();
  ctx.moveTo(86, 86);
  ctx.lineTo(89, 52);
  ctx.lineTo(97, 52);
  ctx.lineTo(100, 86);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffe58f';
  ctx.fillRect(89, 44, 8, 8);
  ctx.strokeRect(89, 44, 8, 8);
  const glow = ctx.createRadialGradient(93, 48, 2, 93, 48, 18);
  glow.addColorStop(0, 'rgba(255, 232, 130, 0.72)');
  glow.addColorStop(1, 'rgba(255, 232, 130, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(93, 48, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = ROOF_SLATE_D;
  ctx.beginPath();
  ctx.moveTo(87, 44);
  ctx.lineTo(93, 35);
  ctx.lineTo(99, 44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#754c28';
  ctx.beginPath();
  ctx.moveTo(74, 72);
  ctx.lineTo(88, 72);
  ctx.lineTo(85, 76);
  ctx.lineTo(76, 76);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f6efe0';
  ctx.beginPath();
  ctx.moveTo(81, 56);
  ctx.quadraticCurveTo(88, 63, 81, 71);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function paintFortressSprite(ctx) {
  ctx.fillStyle = 'rgba(12, 15, 16, 0.36)';
  ctx.beginPath();
  ctx.ellipse(64, 92, 46, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#767067';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(22, 86);
  ctx.lineTo(44, 98);
  ctx.lineTo(88, 97);
  ctx.lineTo(106, 84);
  ctx.lineTo(94, 74);
  ctx.lineTo(34, 74);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawRoundTower(ctx, 36, 74, 8, 28, true, ROOF_SLATE_D);
  drawRoundTower(ctx, 92, 74, 8, 28, true, ROOF_SLATE_D);

  ctx.fillStyle = STONE_L;
  ctx.fillRect(49, 26, 30, 50);
  ctx.fillStyle = STONE_D;
  ctx.fillRect(67, 26, 12, 50);
  ctx.strokeRect(49, 26, 30, 50);
  ctx.fillStyle = STONE_L;
  for (let i = 0; i < 4; i += 1) {
    ctx.fillRect(48 + i * 8, 21, 5.5, 5);
    ctx.strokeRect(48 + i * 8, 21, 5.5, 5);
  }
  drawFlag(ctx, 64, 21, '#c94c4c');

  ctx.fillStyle = STONE_L;
  ctx.fillRect(30, 68, 68, 20);
  ctx.fillStyle = STONE_M;
  ctx.fillRect(66, 68, 32, 20);
  ctx.strokeRect(30, 68, 68, 20);

  drawRoundTower(ctx, 30, 88, 9, 24, false);
  drawRoundTower(ctx, 98, 88, 9, 24, false);
  drawFlag(ctx, 30, 60, '#d97706');

  ctx.fillStyle = '#2d2218';
  ctx.beginPath();
  ctx.arc(64, 80, 7, Math.PI, 0);
  ctx.lineTo(71, 88);
  ctx.lineTo(57, 88);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

export function getCitySprite(type) {
  const key = type || 'city';
  if (SPRITE_CACHE.has(key)) return SPRITE_CACHE.get(key);

  const canvas = createCanvas(SPRITE_SIZE);
  const ctx = canvas.getContext('2d');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (key === 'capital') paintCapitalSprite(ctx);
  else if (key === 'port') paintPortSprite(ctx);
  else if (key === 'fortress') paintFortressSprite(ctx);
  else if (key === 'sailboat') paintSailboatSprite(ctx);
  else paintCitySprite(ctx);

  SPRITE_CACHE.set(key, canvas);
  return canvas;
}
