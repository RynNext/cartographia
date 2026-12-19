/**
 * Архитектурные примитивы тушь + акварель для изометрических спрайтов городов, портов и крепостей.
 */

export const INK = '#261d15';
export const STONE_L = '#d4c8b2';
export const STONE_M = '#b2a48d';
export const STONE_D = '#7e7261';
export const ROOF_RED_L = '#c96545';
export const ROOF_RED_D = '#96422b';
export const ROOF_SLATE_L = '#6c8598';
export const ROOF_SLATE_D = '#435869';

export function drawHouse(ctx, x, y, w, h, roofL, roofD) {
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#e5dac3';
  ctx.fillRect(x - w * 0.5, y - h, w, h);
  ctx.strokeRect(x - w * 0.5, y - h, w, h);
  ctx.fillStyle = STONE_M;
  ctx.fillRect(x + w * 0.1, y - h, w * 0.4, h);

  ctx.fillStyle = roofL;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.62, y - h + 1);
  ctx.lineTo(x, y - h * 1.85);
  ctx.lineTo(x + w * 0.62, y - h + 1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = roofD;
  ctx.beginPath();
  ctx.moveTo(x, y - h * 1.85);
  ctx.lineTo(x + w * 0.62, y - h + 1);
  ctx.lineTo(x + w * 0.05, y - h + 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

export function drawRoundTower(ctx, x, y, r, h, hasCone, coneColor) {
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = INK;
  ctx.fillStyle = STONE_L;
  ctx.fillRect(x - r, y - h, r * 2, h);
  ctx.fillStyle = STONE_D;
  ctx.fillRect(x + r * 0.1, y - h, r * 0.9, h);
  ctx.strokeRect(x - r, y - h, r * 2, h);

  if (hasCone) {
    ctx.fillStyle = coneColor || ROOF_SLATE_D;
    ctx.beginPath();
    ctx.moveTo(x - r * 1.25, y - h + 1);
    ctx.lineTo(x, y - h - r * 1.85);
    ctx.lineTo(x + r * 1.25, y - h + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = STONE_L;
    ctx.fillRect(x - r * 1.15, y - h - 4, r * 2.3, 5);
    ctx.strokeRect(x - r * 1.15, y - h - 4, r * 2.3, 5);
  }
}

export function drawFlag(ctx, x, y, color = '#d97706') {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 12);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 12);
  ctx.lineTo(x + 9, y - 9);
  ctx.lineTo(x, y - 6);
  ctx.closePath();
  ctx.fill();
}

export function paintSailboatSprite(ctx) {
  ctx.fillStyle = 'rgba(10, 22, 34, 0.35)';
  ctx.beginPath();
  ctx.ellipse(64, 78, 22, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#734925';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(40, 68);
  ctx.lineTo(88, 68);
  ctx.lineTo(80, 79);
  ctx.lineTo(48, 79);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f5eedc';
  ctx.beginPath();
  ctx.moveTo(64, 30);
  ctx.quadraticCurveTo(84, 48, 64, 65);
  ctx.quadraticCurveTo(54, 52, 64, 30);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e5dbc5';
  ctx.beginPath();
  ctx.moveTo(54, 40);
  ctx.quadraticCurveTo(42, 52, 54, 65);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
