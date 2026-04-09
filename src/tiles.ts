const TILE_SIZE = 20;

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
      1, 1,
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

// Tile types keyed by semantic name; entity sprites keyed by their glyph character
export function generateSprites(): SpriteMap {
  return {
    wall: drawWall(),
    floor: drawFloor(),
    stairsDown: drawStairsDown(),
    '@': drawPlayer(),
    o: drawOrc(),
    T: drawTroll(),
    '!': drawPotion(),
    '%': drawCorpse(),
  };
}

export { TILE_SIZE };
export type { SpriteMap };
