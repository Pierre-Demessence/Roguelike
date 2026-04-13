import type { SpritePackConfig } from './sprite-config';
import type { SpriteMap } from './tiles';
import type { EntityId, Renderable } from '@/components';
import type { World } from '@/game/world';
import type { GameMap } from '@/map/game-map';

import { PositionDef } from '@/components/position';
import { RenderableDef } from '@/components/renderable';
import { TileType } from '@/types';

import { BaseRenderer, COLORS } from './base-renderer';
import { loadSpritePack } from './sprite-loader';
import { generateSprites } from './tiles';

const TILE_SPRITE_KEYS: Record<TileType, string> = {
  [TileType.Floor]: 'floor',
  [TileType.StairsDown]: 'stairsDown',
  [TileType.Wall]: 'wall',
};

export class TileRenderer extends BaseRenderer {
  private sprites: SpriteMap;

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.sprites = generateSprites();
  }

  async applySpritePack(
    config: SpritePackConfig,
    materials: { id: string; fgColor: string }[],
  ): Promise<void> {
    this.sprites = await loadSpritePack(config, materials, this.sprites);
  }

  protected clear(): void {
    this.ctx.fillStyle = COLORS.background;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.textBaseline = 'top';
  }

  private drawEntityFallback(col: number, row: number, r: Renderable): void {
    const x = col * this.cellW;
    const y = row * this.cellH;
    this.ctx.save();
    this.ctx.font = `${Math.floor(this.cellW * 0.8)}px monospace`;
    this.ctx.fillStyle = r.fgColor;
    this.ctx.fillText(r.glyph, x + 2, y + 2);
    this.ctx.restore();
  }

  private drawTileSprite(col: number, row: number, key: string, visible: boolean): void {
    const x = col * this.cellW;
    const y = row * this.cellH;
    const sprite = this.sprites[key];

    if (sprite) {
      this.ctx.drawImage(sprite, x, y, this.cellW, this.cellH);
    }
    else {
      this.ctx.fillStyle = '#f0f';
      this.ctx.fillRect(x, y, this.cellW, this.cellH);
    }

    if (!visible) {
      this.ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      this.ctx.fillRect(x, y, this.cellW, this.cellH);
    }
  }

  getSprites(): SpriteMap {
    return this.sprites;
  }

  protected renderEntities(world: World, map: GameMap, camX: number, camY: number): void {
    const visible: { id: EntityId; vx: number; vy: number; r: Renderable }[] = [];

    for (const [id, pos, r] of world.query(PositionDef, RenderableDef)) {
      const tile = map.tiles[pos.y]?.[pos.x];
      if (!tile?.visible)
        continue;
      const vx = pos.x - camX;
      const vy = pos.y - camY;
      if (vx < 0 || vx >= this.vpW || vy < 0 || vy >= this.vpH)
        continue;
      visible.push({ id, r, vx, vy });
    }

    visible.sort((a, b) => a.r.renderOrder - b.r.renderOrder);

    for (const { r, vx, vy } of visible) {
      const key = this.resolveSpriteKey(r);
      this.drawTileSprite(vx, vy, 'floor', true);
      if (key) {
        const x = vx * this.cellW;
        const y = vy * this.cellH;
        this.ctx.drawImage(this.sprites[key], x, y, this.cellW, this.cellH);
      }
      else {
        this.drawEntityFallback(vx, vy, r);
      }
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

        this.drawTileSprite(vx, vy, TILE_SPRITE_KEYS[tile.type], tile.visible);
      }
    }
  }

  private resolveSpriteKey(r: Renderable): string | undefined {
    if (r.spriteKey && r.materialId) {
      const compositeKey = `${r.spriteKey}-${r.materialId}`;
      if (this.sprites[compositeKey])
        return compositeKey;
    }
    if (r.spriteKey && this.sprites[r.spriteKey])
      return r.spriteKey;
    if (this.sprites[r.glyph])
      return r.glyph;
    return undefined;
  }
}
