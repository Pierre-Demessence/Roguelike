import { TILE_SIZE } from '@/config/constants';

type SpriteMap = Record<string, HTMLCanvasElement>;

function canvas(size = TILE_SIZE): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

function noise(ctx: CanvasRenderingContext2D, count: number, color: string, alpha: number, size = TILE_SIZE): void {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = color;
    ctx.globalAlpha = Math.random() * alpha;
    ctx.fillRect(
      Math.floor(Math.random() * size),
      Math.floor(Math.random() * size),
      1,
      1,
    );
  }
  ctx.globalAlpha = 1;
}

function drawWall(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  // Stone block base
  ctx.fillStyle = '#4a4035';
  ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

  // Mortar lines
  ctx.fillStyle = '#2a2520';
  ctx.fillRect(0, 0, TILE_SIZE, 1);
  ctx.fillRect(0, TILE_SIZE - 1, TILE_SIZE, 1);
  ctx.fillRect(0, 0, 1, TILE_SIZE);
  ctx.fillRect(TILE_SIZE / 2, 0, 1, TILE_SIZE / 2);
  ctx.fillRect(TILE_SIZE / 4, TILE_SIZE / 2, 1, TILE_SIZE / 2);
  ctx.fillRect(TILE_SIZE * 3 / 4, TILE_SIZE / 2, 1, TILE_SIZE / 2);

  // Subtle grain
  noise(ctx, 15, '#fff', 0.08);
  noise(ctx, 10, '#000', 0.1);

  return c;
}

function drawFloor(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

  // Subtle stone pattern
  noise(ctx, 8, '#fff', 0.04);

  // Center dot for grid reference
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(TILE_SIZE / 2, TILE_SIZE / 2, 1, 1);

  return c;
}

function drawStairsDown(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  // Floor base
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

  // Stair symbol — descending steps
  ctx.fillStyle = '#cc0';
  const s = TILE_SIZE;
  ctx.fillRect(s * 0.2, s * 0.3, s * 0.6, 2);
  ctx.fillRect(s * 0.3, s * 0.5, s * 0.5, 2);
  ctx.fillRect(s * 0.4, s * 0.7, s * 0.4, 2);

  // Arrow tip
  ctx.fillRect(s * 0.45, s * 0.75, 2, 3);

  return c;
}

function drawPlayer(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  const s = TILE_SIZE;

  // Head
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(s / 2, s * 0.25, 3, 0, Math.PI * 2);
  ctx.fill();

  // Body
  ctx.fillRect(s / 2 - 1, s * 0.35, 3, s * 0.25);

  // Arms
  ctx.fillRect(s / 2 - 5, s * 0.38, 11, 2);

  // Legs
  ctx.fillRect(s / 2 - 3, s * 0.6, 2, s * 0.25);
  ctx.fillRect(s / 2 + 2, s * 0.6, 2, s * 0.25);

  return c;
}

function drawOrc(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  const s = TILE_SIZE;

  // Head
  ctx.fillStyle = '#3f3';
  ctx.beginPath();
  ctx.arc(s / 2, s * 0.3, 3, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#f00';
  ctx.fillRect(s / 2 - 2, s * 0.27, 1, 1);
  ctx.fillRect(s / 2 + 1, s * 0.27, 1, 1);

  // Body — slightly hunched
  ctx.fillStyle = '#3f3';
  ctx.fillRect(s / 2 - 2, s * 0.4, 5, s * 0.2);

  // Legs
  ctx.fillRect(s / 2 - 2, s * 0.6, 2, s * 0.2);
  ctx.fillRect(s / 2 + 1, s * 0.6, 2, s * 0.2);

  return c;
}

function drawTroll(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  const s = TILE_SIZE;

  // Larger head
  ctx.fillStyle = '#0a0';
  ctx.beginPath();
  ctx.arc(s / 2, s * 0.25, 4, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#ff0';
  ctx.fillRect(s / 2 - 2, s * 0.22, 2, 2);
  ctx.fillRect(s / 2 + 1, s * 0.22, 2, 2);

  // Bulky body
  ctx.fillStyle = '#0a0';
  ctx.fillRect(s / 2 - 4, s * 0.35, 9, s * 0.3);

  // Arms
  ctx.fillRect(s / 2 - 6, s * 0.4, 3, s * 0.2);
  ctx.fillRect(s / 2 + 4, s * 0.4, 3, s * 0.2);

  // Legs
  ctx.fillRect(s / 2 - 3, s * 0.65, 3, s * 0.2);
  ctx.fillRect(s / 2 + 1, s * 0.65, 3, s * 0.2);

  return c;
}

function drawPotion(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  const s = TILE_SIZE;

  // Bottle neck
  ctx.fillStyle = '#606';
  ctx.fillRect(s / 2 - 1, s * 0.2, 3, s * 0.15);

  // Cork
  ctx.fillStyle = '#a86';
  ctx.fillRect(s / 2 - 1, s * 0.15, 3, 2);

  // Bottle body
  ctx.fillStyle = '#a0f';
  ctx.beginPath();
  ctx.arc(s / 2, s * 0.55, 5, 0, Math.PI * 2);
  ctx.fill();

  // Highlight
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(s / 2 - 3, s * 0.48, 2, 3);

  return c;
}

function drawCorpse(): HTMLCanvasElement {
  const [c, ctx] = canvas();

  // Blood pool
  ctx.fillStyle = '#600';
  ctx.beginPath();
  ctx.arc(TILE_SIZE / 2, TILE_SIZE / 2 + 2, 5, 0, Math.PI * 2);
  ctx.fill();

  // Bone fragments
  ctx.fillStyle = '#ddd';
  ctx.fillRect(TILE_SIZE / 2 - 3, TILE_SIZE / 2, 6, 1);
  ctx.fillRect(TILE_SIZE / 2, TILE_SIZE / 2 - 2, 1, 5);

  return c;
}

function drawSword(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  const s = TILE_SIZE;
  // Blade
  ctx.fillStyle = '#ccc';
  ctx.fillRect(s * 0.55, s * 0.15, 2, s * 0.5);
  // Guard
  ctx.fillStyle = '#a80';
  ctx.fillRect(s * 0.4, s * 0.6, s * 0.3, 2);
  // Grip
  ctx.fillStyle = '#640';
  ctx.fillRect(s * 0.55, s * 0.65, 2, s * 0.2);
  return c;
}

function drawShield(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  const s = TILE_SIZE;
  ctx.fillStyle = '#886';
  ctx.beginPath();
  ctx.moveTo(s / 2, s * 0.8);
  ctx.lineTo(s * 0.2, s * 0.35);
  ctx.lineTo(s * 0.2, s * 0.2);
  ctx.lineTo(s * 0.8, s * 0.2);
  ctx.lineTo(s * 0.8, s * 0.35);
  ctx.closePath();
  ctx.fill();
  // Emboss
  ctx.fillStyle = '#aa8';
  ctx.fillRect(s / 2 - 1, s * 0.3, 2, s * 0.3);
  return c;
}

function drawArmor(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  const s = TILE_SIZE;
  // Torso shape
  ctx.fillStyle = '#668';
  ctx.fillRect(s * 0.3, s * 0.2, s * 0.4, s * 0.5);
  // Shoulders
  ctx.fillRect(s * 0.2, s * 0.2, s * 0.6, s * 0.1);
  // Belt
  ctx.fillStyle = '#a80';
  ctx.fillRect(s * 0.3, s * 0.55, s * 0.4, 2);
  return c;
}

function drawHelm(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  const s = TILE_SIZE;
  // Dome
  ctx.fillStyle = '#888';
  ctx.beginPath();
  ctx.arc(s / 2, s * 0.45, 5, Math.PI, 0);
  ctx.fill();
  // Brim
  ctx.fillRect(s * 0.25, s * 0.45, s * 0.5, 3);
  // Visor slit
  ctx.fillStyle = '#222';
  ctx.fillRect(s * 0.35, s * 0.4, s * 0.3, 2);
  return c;
}

function drawBoots(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  const s = TILE_SIZE;
  // Left boot
  ctx.fillStyle = '#864';
  ctx.fillRect(s * 0.15, s * 0.35, s * 0.2, s * 0.35);
  ctx.fillRect(s * 0.1, s * 0.6, s * 0.3, s * 0.1);
  // Right boot
  ctx.fillRect(s * 0.55, s * 0.35, s * 0.2, s * 0.35);
  ctx.fillRect(s * 0.5, s * 0.6, s * 0.3, s * 0.1);
  return c;
}

// Tile types keyed by semantic name; entity sprites keyed by their glyph character
/** Procedurally generate all tile and entity sprites as offscreen canvases at TILE_SIZE resolution. */
export function generateSprites(): SpriteMap {
  return {
    '!': drawPotion(),
    '"': drawBoots(),
    '%': drawCorpse(),
    ')': drawShield(),
    '/': drawSword(),
    '@': drawPlayer(),
    '[': drawArmor(),
    '^': drawHelm(),
    'floor': drawFloor(),
    'o': drawOrc(),
    'stairsDown': drawStairsDown(),
    'T': drawTroll(),
    'wall': drawWall(),
  };
}

export { TILE_SIZE };
export type { SpriteMap };
