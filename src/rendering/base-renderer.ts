import type { EntityId } from '@/components';
import type { GameMap } from '@/map/game-map';
import { TILE_SIZE } from '@/config/constants';
import type { World } from '@/game/world';
import { hoveredTile } from '@/ui/store';

/** Camera viewport state in map-cell coordinates — camX/camY is the top-left map cell visible on screen. */
export interface CameraInfo {
  camX: number;
  camY: number;
  vpW: number;
  vpH: number;
  cellW: number;
  cellH: number;
}

/** Shared dungeon color palette for walls, floors, and stairs in visible/explored states. */
export const COLORS = {
  wallFg: '#826E32',
  floorFg: '#353535',
  stairsFg: '#ff0',
  wallFgDark: '#30281A',
  floorFgDark: '#1a1a1a',
  stairsFgDark: '#665500',
  background: '#000',
};

/** Abstract rendering contract — subclasses implement clear/renderMap/renderEntities for a specific visual style. */
export abstract class BaseRenderer {
  protected ctx: CanvasRenderingContext2D;
  protected cellW: number;
  protected cellH: number;
  protected vpW: number;
  protected vpH: number;
  protected canvas: HTMLCanvasElement;
  private lastCamX = 0;
  private lastCamY = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot get 2d context');
    this.ctx = ctx;

    this.cellW = TILE_SIZE;
    this.cellH = TILE_SIZE;
    this.vpW = Math.max(10, Math.floor(window.innerWidth / TILE_SIZE));
    if (this.vpW > 80) this.vpW = 80;

    this.vpH = this.calcViewportHeight();
    this.sizeCanvas();
  }

  protected calcViewportHeight(): number {
    return Math.max(10, Math.floor(window.innerHeight / this.cellH));
  }

  protected sizeCanvas(): void {
    this.canvas.width = this.vpW * this.cellW;
    this.canvas.height = this.vpH * this.cellH;
  }

  render(
    world: World,
    playerId: EntityId,
    map: GameMap,
  ): void {
    this.clear();

    const playerPos = world.positions.get(playerId)!;
    const camX = playerPos.x - Math.floor(this.vpW / 2);
    const camY = playerPos.y - Math.floor(this.vpH / 2);
    this.lastCamX = camX;
    this.lastCamY = camY;

    this.renderMap(map, camX, camY);
    this.renderEntities(world, map, camX, camY);
    this.renderHoverHighlight(map, camX, camY);
  }

  getCamera(): CameraInfo {
    return {
      camX: this.lastCamX,
      camY: this.lastCamY,
      vpW: this.vpW,
      vpH: this.vpH,
      cellW: this.cellW,
      cellH: this.cellH,
    };
  }

  protected renderHoverHighlight(map: GameMap, camX: number, camY: number): void {
    const hovered = hoveredTile.peek();
    if (!hovered) return;

    const vx = hovered.x - camX;
    const vy = hovered.y - camY;
    if (vx < 0 || vx >= this.vpW || vy < 0 || vy >= this.vpH) return;
    if (!map.isInBounds(hovered.x, hovered.y)) return;

    const tile = map.tiles[hovered.y][hovered.x];
    if (!tile.explored) return;

    const x = vx * this.cellW;
    const y = vy * this.cellH;
    this.ctx.fillStyle = tile.visible
      ? 'rgba(255, 255, 255, 0.15)'
      : 'rgba(255, 255, 255, 0.08)';
    this.ctx.fillRect(x, y, this.cellW, this.cellH);
  }

  protected abstract clear(): void;
  protected abstract renderMap(map: GameMap, camX: number, camY: number): void;
  protected abstract renderEntities(world: World, map: GameMap, camX: number, camY: number): void;
}
