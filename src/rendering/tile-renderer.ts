import type { LoadedSpriteSource, SpriteMap, SpritePackConfig, SpriteTransform } from './sprite-config';
import type { EntityId, Renderable } from '@/components';
import type { World } from '@/game/world';
import type { GameMap } from '@/map/game-map';
import type { Tile } from '@/types';

import { PositionDef } from '@/components';
import { RenderableDef } from '@/components/renderable';
import { isEntityTileVisibleForRender, isTileExploredForRender, isTileVisibleForRender } from '@/dev/dev-mode';
import { allTileDefs, getTileDef } from '@/types';

import { resolveAutotileVariant } from './autotile-resolver';
import { BaseRenderer } from './base-renderer';
import { ensureTintedSprite, loadSpritePack } from './sprite-loader';
import { resolveSpriteKey } from './sprite-resolver';
import { resolveTerrainSpriteKey } from './terrain-visuals';

export class TileRenderer extends BaseRenderer {
  private memoryCanvas: HTMLCanvasElement;
  private memoryCtx: CanvasRenderingContext2D;
  private spriteSource: LoadedSpriteSource;

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.spriteSource = { autotile: {}, spriteRefs: {}, spriteRules: [], sprites: {} };
    this.memoryCanvas = document.createElement('canvas');
    const ctx = this.memoryCanvas.getContext('2d');
    if (!ctx)
      throw new Error('Failed to acquire 2D context for memory canvas');
    this.memoryCtx = ctx;
    // Memory compositing should preserve the same pixel-art sampling as live rendering.
    this.memoryCtx.imageSmoothingEnabled = false;
  }

  async applySpritePack(
    config: SpritePackConfig,
    tintSources: { id: string; fgColor: string }[],
  ): Promise<void> {
    const terrainTintSources = allTileDefs()
      .filter(d => d.tint)
      .map(d => ({ id: d.id, fgColor: d.tint! }));
    this.spriteSource = await loadSpritePack(config, [...tintSources, ...terrainTintSources], this.spriteSource);
  }

  protected clear(): void {
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.textBaseline = 'top';
  }

  private drawEntityFallback(ctx: CanvasRenderingContext2D, col: number, row: number, r: Renderable): void {
    const x = col * this.cellW;
    const y = row * this.cellH;
    const cx = x + this.cellW / 2;
    const cy = y + this.cellH / 2;
    const glyph = r.glyph;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (glyph) {
      ctx.font = `${Math.floor(this.cellW * 0.8)}px monospace`;
      ctx.fillStyle = r.fgColor;
      ctx.fillText(glyph, cx, cy);
    }
    else {
      ctx.fillStyle = '#c00';
      ctx.fillRect(x, y, this.cellW, this.cellH);
      ctx.font = `bold ${Math.floor(this.cellW * 0.7)}px monospace`;
      ctx.fillStyle = '#fff';
      ctx.fillText('?', cx, cy);
    }
    ctx.restore();
  }

  private drawEntitySprite(ctx: CanvasRenderingContext2D, x: number, y: number, r: Renderable): void {
    const key = resolveSpriteKey(this.spriteSource, r);
    if (key) {
      ctx.drawImage(this.sprites[key], x, y, this.cellW, this.cellH);
    }
    else {
      this.drawEntityFallback(ctx, x / this.cellW, y / this.cellH, r);
    }
  }

  private drawSpriteWithTransform(
    sprite: HTMLCanvasElement,
    x: number,
    y: number,
    transform: SpriteTransform,
  ): void {
    const cx = x + this.cellW / 2;
    const cy = y + this.cellH / 2;
    this.ctx.save();
    this.ctx.translate(cx, cy);
    if (transform.flipX)
      this.ctx.scale(-1, 1);
    if (transform.flipY)
      this.ctx.scale(1, -1);
    if (transform.rotate) {
      this.ctx.rotate((transform.rotate * Math.PI) / 180);
    }
    this.ctx.drawImage(sprite, -this.cellW / 2, -this.cellH / 2, this.cellW, this.cellH);
    this.ctx.restore();
  }

  private drawTileSprite(col: number, row: number, tile: Tile, map: GameMap, mx: number, my: number): void {
    const x = col * this.cellW;
    const y = row * this.cellH;
    const spriteKey = resolveTerrainSpriteKey(this.spriteSource, tile);

    // Autotile path: sprite key has autotile data → resolve variant.
    const autotileResult = resolveAutotileVariant(spriteKey, mx, my, (nx, ny) => {
      if (!map.isInBounds(nx, ny))
        return null;
      const nt = map.tiles[ny][nx];
      return resolveTerrainSpriteKey(this.spriteSource, nt);
    }, this.spriteSource.autotile);

    let key: string | undefined;
    let transform: SpriteTransform | undefined;

    if (autotileResult) {
      key = autotileResult.spriteKey;
      transform = autotileResult.transform;
      // Apply material tinting via lazy chromakey generation.
      const tinted = ensureTintedSprite(this.spriteSource, key, tile.tileId);
      if (tinted)
        key = tinted;
    }
    else {
      key = resolveSpriteKey(this.spriteSource, {
        glyph: getTileDef(tile.tileId).glyph,
        materialId: tile.tileId,
        spriteKey,
      });
    }

    const sprite = key ? this.sprites[key] : undefined;

    if (sprite) {
      if (transform) {
        this.drawSpriteWithTransform(sprite, x, y, transform);
      }
      else {
        this.ctx.drawImage(sprite, x, y, this.cellW, this.cellH);
      }
    }
    else {
      const def = getTileDef(tile.tileId);
      const glyph = def.glyph;
      if (glyph) {
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(x, y, this.cellW, this.cellH);
        this.ctx.save();
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.font = `${Math.floor(this.cellW * 0.8)}px monospace`;
        this.ctx.fillStyle = def.tint ?? '#fff';
        this.ctx.fillText(glyph, x + this.cellW / 2, y + this.cellH / 2);
        this.ctx.restore();
      }
      else {
        this.ctx.fillStyle = '#f0f';
        this.ctx.fillRect(x, y, this.cellW, this.cellH);
      }
    }

    if (!isTileVisibleForRender(this.lastVision, mx, my)) {
      this.ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      this.ctx.fillRect(x, y, this.cellW, this.cellH);
    }
  }

  getSprites(): SpriteMap {
    return this.sprites;
  }

  getSpriteSource(): LoadedSpriteSource {
    return this.spriteSource;
  }

  protected renderEntities(world: World, map: GameMap, camX: number, camY: number): void {
    const entries: { id: EntityId; memory: boolean; r: Renderable; vx: number; vy: number }[] = [];

    for (const [id, pos, r] of world.query(PositionDef, RenderableDef)) {
      const tile = map.tiles[pos.y]?.[pos.x];
      if (!tile)
        continue;
      let memory = false;
      if (!isEntityTileVisibleForRender(this.lastVision, pos.x, pos.y)) {
        if (!isTileExploredForRender(this.lastVision, pos.x, pos.y))
          continue;
        if (!this.isStationary(world, id))
          continue;
        memory = true;
      }
      const vx = pos.x - camX;
      const vy = pos.y - camY;
      if (vx < 0 || vx >= this.vpW || vy < 0 || vy >= this.vpH)
        continue;
      entries.push({ id, memory, r, vx, vy });
    }

    entries.sort((a, b) => a.r.renderOrder - b.r.renderOrder);

    // Group memory entries by tile so each stack composites uniformly.
    const liveEntries: typeof entries = [];
    const memoryByTile = new Map<number, typeof entries>();
    for (const e of entries) {
      if (!e.memory) {
        liveEntries.push(e);
        continue;
      }
      const tk = e.vy * this.vpW + e.vx;
      const list = memoryByTile.get(tk);
      if (list)
        list.push(e);
      else
        memoryByTile.set(tk, [e]);
    }

    for (const e of liveEntries)
      this.drawEntitySprite(this.ctx, e.vx * this.cellW, e.vy * this.cellH, e.r);

    if (memoryByTile.size > 0) {
      if (this.memoryCanvas.width !== this.cellW || this.memoryCanvas.height !== this.cellH) {
        this.memoryCanvas.width = this.cellW;
        this.memoryCanvas.height = this.cellH;
        // Resizing a canvas resets its 2D context state.
        this.memoryCtx.imageSmoothingEnabled = false;
      }
      for (const [, list] of memoryByTile) {
        this.memoryCtx.clearRect(0, 0, this.cellW, this.cellH);
        for (const e of list)
          this.drawEntitySprite(this.memoryCtx, 0, 0, e.r);
        const { vx, vy } = list[0];
        this.ctx.save();
        this.ctx.globalAlpha = 0.5;
        this.ctx.drawImage(this.memoryCanvas, vx * this.cellW, vy * this.cellH);
        this.ctx.restore();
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
        if (!isTileExploredForRender(this.lastVision, mx, my))
          continue;

        this.drawTileSprite(vx, vy, tile, map, mx, my);
      }
    }
  }

  private get sprites(): SpriteMap {
    return this.spriteSource.sprites;
  }
}
