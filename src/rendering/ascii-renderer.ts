import type { Renderable } from '@/components';
import type { World } from '@/game/world';
import type { GameMap } from '@/map/game-map';

import { PositionDef } from '@/components/position';
import { RenderableDef } from '@/components/renderable';
import { TILE_SIZE } from '@/config/constants';
import { TileType } from '@/types';

import { BaseRenderer, COLORS } from './base-renderer';

const TILE_GLYPHS = {
  [TileType.Floor]: '.',
  [TileType.StairsDown]: '>',
  [TileType.Wall]: '#',
} as const;

function tileColor(type: TileType, visible: boolean): string {
  if (visible) {
    if (type === TileType.Wall)
      return COLORS.wallFg;
    if (type === TileType.StairsDown)
      return COLORS.stairsFg;
    return COLORS.floorFg;
  }
  if (type === TileType.Wall)
    return COLORS.wallFgDark;
  if (type === TileType.StairsDown)
    return COLORS.stairsFgDark;
  return COLORS.floorFgDark;
}

export class AsciiRenderer extends BaseRenderer {
  private asciiCharOffsetX: number;
  private asciiCharOffsetY: number;
  private asciiFontSize = 16;

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);

    this.ctx.font = `${this.asciiFontSize}px monospace`;
    const metrics = this.ctx.measureText('M');
    const naturalCharW = Math.ceil(metrics.width);

    this.asciiCharOffsetX = Math.floor((TILE_SIZE - naturalCharW) / 2);
    this.asciiCharOffsetY = Math.floor((TILE_SIZE - this.asciiFontSize) / 2);
  }

  protected clear(): void {
    this.ctx.fillStyle = COLORS.background;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.font = `${this.asciiFontSize}px monospace`;
    this.ctx.textBaseline = 'top';
  }

  private drawCell(col: number, row: number, glyph: string, fg: string, bg?: string): void {
    const x = col * this.cellW;
    const y = row * this.cellH;

    if (bg) {
      this.ctx.fillStyle = bg;
      this.ctx.fillRect(x, y, this.cellW, this.cellH);
    }

    this.ctx.fillStyle = fg;
    this.ctx.fillText(glyph, x + this.asciiCharOffsetX, y + this.asciiCharOffsetY);
  }

  protected renderEntities(world: World, map: GameMap, camX: number, camY: number): void {
    const visible: { vx: number; vy: number; r: Renderable }[] = [];

    for (const [, pos, r] of world.query(PositionDef, RenderableDef)) {
      const tile = map.tiles[pos.y]?.[pos.x];
      if (!tile?.visible)
        continue;
      const vx = pos.x - camX;
      const vy = pos.y - camY;
      if (vx < 0 || vx >= this.vpW || vy < 0 || vy >= this.vpH)
        continue;
      visible.push({ r, vx, vy });
    }

    visible.sort((a, b) => a.r.renderOrder - b.r.renderOrder);

    for (const { r, vx, vy } of visible) {
      this.drawCell(vx, vy, r.glyph, r.fgColor);
    }
  }

  protected renderMap(map: GameMap, camX: number, camY: number): void {
    for (let vy = 0; vy < this.vpH; vy++) {
      for (let vx = 0; vx < this.vpW; vx++) {
        const mx = vx + camX;
        const my = vy + camY;
        if (!map.isInBounds(mx, my))
          continue;

        const tile = map.tiles[my][mx];
        if (!tile.explored)
          continue;

        const glyph = TILE_GLYPHS[tile.type];
        const fg = tileColor(tile.type, tile.visible);
        this.drawCell(vx, vy, glyph, fg);
      }
    }
  }
}
