import type { CameraInfo } from './base-renderer';
import type { EntityId, Vision } from '@/components';
import type { World } from '@/game/world';
import type { GameMap } from '@/map/game-map';

import { PositionDef } from '@/components';
import { RenderableDef } from '@/components/renderable';
import { isEntityTileVisibleForRender, isTileExploredForRender, isTileVisibleForRender } from '@/dev/dev-mode';
import { getTileDef } from '@/types';

const MINIMAP_COLORS = {
  background: '#000',
  floorExplored: '#1a1a1a',
  floorVisible: '#353535',
  stairsExplored: '#665500',
  stairsVisible: '#ff0',
  viewportRect: 'rgba(255, 255, 255, 0.5)',
  wallExplored: '#30281A',
  wallVisible: '#826E32',
} as const;

const ENTITY_COLORS = {
  enemy: '#f44',
  item: '#0ff',
  player: '#0f0',
} as const;

export class MinimapRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private cellSize = 1;
  private ctx: CanvasRenderingContext2D | null = null;
  private offsetX = 0;
  private offsetY = 0;

  /**
   * Sizes the drawing buffer to the canvas's displayed size, so the browser
   * never stretches it. Skipped while the canvas has no layout (hidden or
   * not yet mounted).
   */
  fit(mapW: number, mapH: number): void {
    if (!this.canvas)
      return;
    const { clientHeight, clientWidth } = this.canvas;
    if (clientWidth <= 0 || clientHeight <= 0)
      return;
    this.updateSize(clientWidth, clientHeight, mapW, mapH);
  }

  getCanvas(): HTMLCanvasElement | null {
    return this.canvas;
  }

  render(map: GameMap, world: World, playerId: EntityId, camera: CameraInfo): void {
    if (!this.canvas || !this.ctx)
      return;

    const { ctx } = this;
    ctx.fillStyle = MINIMAP_COLORS.background;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const playerVision = world.visions.get(playerId);

    this.renderTiles(map, playerVision, ctx);
    this.renderEntities(map, world, playerId, playerVision, ctx);
    this.renderViewportRect(camera, ctx);
  }

  private renderEntities(
    map: GameMap,
    world: World,
    playerId: EntityId,
    playerVision: Vision | undefined,
    ctx: CanvasRenderingContext2D,
  ): void {
    for (const [id, pos] of world.query(PositionDef, RenderableDef)) {
      if (!map.isInBounds(pos.x, pos.y))
        continue;
      if (!isEntityTileVisibleForRender(playerVision, pos.x, pos.y))
        continue;
      if (world.dead.has(id))
        continue;

      // Only player, AI, and item entities get minimap dots — extend here for new entity types
      let color: string;
      if (id === playerId) {
        color = ENTITY_COLORS.player;
      }
      else if (world.ais.has(id)) {
        color = ENTITY_COLORS.enemy;
      }
      else if (world.itemInfos.has(id)) {
        color = ENTITY_COLORS.item;
      }
      else {
        continue;
      }

      ctx.fillStyle = color;
      ctx.fillRect(
        this.offsetX + pos.x * this.cellSize,
        this.offsetY + pos.y * this.cellSize,
        this.cellSize,
        this.cellSize,
      );
    }
  }

  private renderTiles(map: GameMap, playerVision: Vision | undefined, ctx: CanvasRenderingContext2D): void {
    for (let my = 0; my < map.height; my++) {
      for (let mx = 0; mx < map.width; mx++) {
        const tile = map.tiles[my][mx];
        if (!isTileExploredForRender(playerVision, mx, my))
          continue;

        const color = this.tileColor(tile.tileId, isTileVisibleForRender(playerVision, mx, my));
        ctx.fillStyle = color;
        ctx.fillRect(
          this.offsetX + mx * this.cellSize,
          this.offsetY + my * this.cellSize,
          this.cellSize,
          this.cellSize,
        );
      }
    }
  }

  private renderViewportRect(camera: CameraInfo, ctx: CanvasRenderingContext2D): void {
    const x = this.offsetX + camera.camX * this.cellSize;
    const y = this.offsetY + camera.camY * this.cellSize;
    const w = camera.vpW * this.cellSize;
    const h = camera.vpH * this.cellSize;

    ctx.strokeStyle = MINIMAP_COLORS.viewportRect;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  setCanvas(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
    this.ctx = canvas?.getContext('2d') ?? null;
  }

  private tileColor(tileId: string, visible: boolean): string {
    const def = getTileDef(tileId as import('@/types/tile').TileId);
    if (!def.passable && def.blocksSight)
      return visible ? MINIMAP_COLORS.wallVisible : MINIMAP_COLORS.wallExplored;
    if (def.passable && !def.blocksSight && tileId !== 'flagstone_floor')
      return visible ? MINIMAP_COLORS.stairsVisible : MINIMAP_COLORS.stairsExplored;
    return visible ? MINIMAP_COLORS.floorVisible : MINIMAP_COLORS.floorExplored;
  }

  updateSize(panelW: number, panelH: number, mapW: number, mapH: number): void {
    if (!this.canvas || !this.ctx)
      return;

    this.cellSize = Math.max(1, Math.floor(Math.min(panelW / mapW, panelH / mapH)));
    const totalW = mapW * this.cellSize;
    const totalH = mapH * this.cellSize;
    this.offsetX = Math.floor((panelW - totalW) / 2);
    this.offsetY = Math.floor((panelH - totalH) / 2);

    this.canvas.width = panelW;
    this.canvas.height = panelH;
  }
}
