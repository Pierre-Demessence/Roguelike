import type { EntityId, Vision } from '@/components';
import type { World } from '@/game/world';
import type { GameMap } from '@/map/game-map';

import { TILE_SIZE } from '@/config/constants';
import { isEntityTileVisibleForRender, isTileExploredForRender, isTileVisibleForRender } from '@/dev/dev-mode';
import { autoPathOverlay, hoveredTile, targetingAoETiles, targetingState, targetingTrajectory } from '@/ui/store';
import { validateTarget } from '@/ui/targeting';

import { computeViewport } from './viewport';

/**
 * Camera viewport state in map-cell coordinates. `camX`/`camY` is the
 * top-left map cell visible on screen, derived from the world's
 * `CameraDef` (whose `x`/`y` is the viewport center) combined with the
 * renderer's own pixel scale.
 */
export interface CameraInfo {
  camX: number;
  camY: number;
  cellH: number;
  cellW: number;
  vpH: number;
  vpW: number;
}

/** Abstract rendering contract — subclasses implement clear/renderMap/renderEntities for a specific visual style. */
export abstract class BaseRenderer {
  protected canvas: HTMLCanvasElement;
  protected cellH: number;
  protected cellW: number;
  protected ctx: CanvasRenderingContext2D;
  private lastCamX = 0;
  private lastCamY = 0;
  protected lastVision: Vision | undefined;
  protected vpH: number;
  protected vpW: number;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    const ctx = canvas.getContext('2d');
    if (!ctx)
      throw new Error('Cannot get 2d context');
    this.ctx = ctx;

    this.cellW = TILE_SIZE;
    this.cellH = TILE_SIZE;
    const { vpH, vpW } = computeViewport(window.innerWidth, window.innerHeight, TILE_SIZE);
    this.vpW = vpW;
    this.vpH = vpH;
    this.sizeCanvas();
  }

  protected abstract clear(): void;

  getCamera(): CameraInfo {
    return {
      camX: this.lastCamX,
      camY: this.lastCamY,
      cellH: this.cellH,
      cellW: this.cellW,
      vpH: this.vpH,
      vpW: this.vpW,
    };
  }

  /**
   * True if the entity should persist in the player's memory on
   * explored-but-not-visible tiles. Items, corpses, and gold drops
   * qualify; mobile creatures do not (they may have moved since last
   * seen).
   */
  protected isStationary(world: World, id: EntityId): boolean {
    return world.itemInfos.has(id) || world.dead.has(id) || world.goldDrops.has(id);
  }

  render(world: World, map: GameMap): void {
    this.clear();

    const [cameraId] = world.cameraTag;
    const cam = cameraId !== undefined ? world.cameras.get(cameraId) : undefined;
    if (cam) {
      cam.viewportW = this.vpW;
      cam.viewportH = this.vpH;
    }
    const centerX = cam?.x ?? 0;
    const centerY = cam?.y ?? 0;
    const camX = centerX - Math.floor(this.vpW / 2);
    const camY = centerY - Math.floor(this.vpH / 2);
    this.lastCamX = camX;
    this.lastCamY = camY;

    const [playerId] = world.players;
    this.lastVision = playerId !== undefined ? world.visions.get(playerId) : undefined;

    this.renderMap(map, camX, camY);
    this.renderEntities(world, map, camX, camY);
    const playerPos = playerId !== undefined ? world.positions.get(playerId) : undefined;
    if (playerPos)
      this.renderPlayerIndicator(playerPos.x, playerPos.y, camX, camY);
    this.renderStackBadges(world, map, camX, camY);
    this.renderPathOverlay(map, camX, camY);
    this.renderTargetingRange(map, camX, camY);
    this.renderTargetingTrajectory(map, camX, camY);
    this.renderTargetingAoE(map, camX, camY);
    this.renderHoverHighlight(map, camX, camY);
  }

  protected abstract renderEntities(world: World, map: GameMap, camX: number, camY: number): void;

  protected renderHoverHighlight(map: GameMap, camX: number, camY: number): void {
    const hovered = hoveredTile.peek();
    if (!hovered)
      return;

    const vx = hovered.x - camX;
    const vy = hovered.y - camY;
    if (vx < 0 || vx >= this.vpW || vy < 0 || vy >= this.vpH)
      return;
    if (!map.isInBounds(hovered.x, hovered.y))
      return;

    if (!isTileExploredForRender(this.lastVision, hovered.x, hovered.y))
      return;

    const x = vx * this.cellW;
    const y = vy * this.cellH;
    this.ctx.fillStyle = isTileVisibleForRender(this.lastVision, hovered.x, hovered.y)
      ? 'rgba(255, 255, 255, 0.15)'
      : 'rgba(255, 255, 255, 0.08)';
    this.ctx.fillRect(x, y, this.cellW, this.cellH);
  }

  protected abstract renderMap(map: GameMap, camX: number, camY: number): void;

  protected renderPathOverlay(_map: GameMap, camX: number, camY: number): void {
    const path = autoPathOverlay.peek();
    if (path.length === 0)
      return;

    for (const node of path) {
      const vx = node.x - camX;
      const vy = node.y - camY;
      if (vx < 0 || vx >= this.vpW || vy < 0 || vy >= this.vpH)
        continue;

      const x = vx * this.cellW;
      const y = vy * this.cellH;
      this.ctx.fillStyle = 'rgba(80, 160, 255, 0.2)';
      this.ctx.fillRect(x, y, this.cellW, this.cellH);
    }
  }

  protected renderPlayerIndicator(px: number, py: number, camX: number, camY: number): void {
    const vx = px - camX;
    const vy = py - camY;
    if (vx < 0 || vx >= this.vpW || vy < 0 || vy >= this.vpH)
      return;

    const x = vx * this.cellW;
    const y = vy * this.cellH;
    const w = this.cellW;
    const h = this.cellH;
    const arm = Math.floor(w * 0.25);

    this.ctx.save();
    this.ctx.strokeStyle = 'rgba(0, 255, 255, 0.5)';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();

    // Top-left bracket
    this.ctx.moveTo(x, y + arm);
    this.ctx.lineTo(x, y);
    this.ctx.lineTo(x + arm, y);

    // Top-right bracket
    this.ctx.moveTo(x + w - arm, y);
    this.ctx.lineTo(x + w, y);
    this.ctx.lineTo(x + w, y + arm);

    // Bottom-left bracket
    this.ctx.moveTo(x, y + h - arm);
    this.ctx.lineTo(x, y + h);
    this.ctx.lineTo(x + arm, y + h);

    // Bottom-right bracket
    this.ctx.moveTo(x + w - arm, y + h);
    this.ctx.lineTo(x + w, y + h);
    this.ctx.lineTo(x + w, y + h - arm);

    this.ctx.stroke();
    this.ctx.restore();
  }

  protected renderStackBadges(world: World, map: GameMap, camX: number, camY: number): void {
    const fontSize = Math.floor(this.cellW * 0.38);
    const pillH = fontSize + 4;

    this.ctx.save();
    this.ctx.font = `bold ${fontSize}px monospace`;
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';

    for (let vy = 0; vy < this.vpH; vy++) {
      for (let vx = 0; vx < this.vpW; vx++) {
        const wx = vx + camX;
        const wy = vy + camY;
        if (!map.isInBounds(wx, wy))
          continue;

        if (!isTileExploredForRender(this.lastVision, wx, wy))
          continue;

        const entities = world.spatial.getAt(wx, wy);
        if (!entities)
          continue;

        // Count entities that would be rendered on this tile. On visible
        // tiles (or with showAllEntities) that's everything; on
        // explored-but-not-visible tiles only stationary entities render.
        let renderedCount: number;
        if (isEntityTileVisibleForRender(this.lastVision, wx, wy)) {
          renderedCount = entities.size;
        }
        else {
          let stationary = 0;
          for (const id of entities) {
            if (this.isStationary(world, id))
              stationary++;
          }
          renderedCount = stationary;
        }
        if (renderedCount <= 1)
          continue;

        const hiddenCount = renderedCount - 1;
        const label = `+${hiddenCount}`;

        const pillW = this.ctx.measureText(label).width + 6;
        const px = vx * this.cellW + this.cellW - pillW - 1;
        const py = vy * this.cellH + this.cellH - pillH - 1;

        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
        this.ctx.beginPath();
        this.ctx.roundRect(px, py, pillW, pillH, 3);
        this.ctx.fill();

        this.ctx.fillStyle = '#fff';
        this.ctx.fillText(label, px + pillW / 2, py + pillH / 2);
      }
    }

    this.ctx.restore();
  }

  protected renderTargetingAoE(_map: GameMap, camX: number, camY: number): void {
    const aoeTiles = targetingAoETiles.peek();
    if (aoeTiles.length === 0)
      return;

    const config = targetingState.peek();
    if (!config)
      return;

    const hovered = hoveredTile.peek();
    const isValid = hovered
      ? validateTarget(hovered.x, hovered.y, _map).valid
      : false;

    const color = isValid
      ? 'rgba(80, 160, 255, 0.25)'
      : 'rgba(220, 60, 60, 0.20)';

    for (const p of aoeTiles) {
      const vx = p.x - camX;
      const vy = p.y - camY;
      if (vx < 0 || vx >= this.vpW || vy < 0 || vy >= this.vpH)
        continue;

      this.ctx.fillStyle = color;
      this.ctx.fillRect(vx * this.cellW, vy * this.cellH, this.cellW, this.cellH);
    }
  }

  protected renderTargetingRange(map: GameMap, camX: number, camY: number): void {
    const config = targetingState.peek();
    if (!config?.origin)
      return;
    if (!(config.showRangeOverlay ?? config.maxRange !== undefined))
      return;

    const maxRange = config.maxRange ?? 0;
    const ox = config.origin.x;
    const oy = config.origin.y;

    for (let vy = 0; vy < this.vpH; vy++) {
      for (let vx = 0; vx < this.vpW; vx++) {
        const wx = vx + camX;
        const wy = vy + camY;
        if (!map.isInBounds(wx, wy))
          continue;
        if (!isTileVisibleForRender(this.lastVision, wx, wy))
          continue;

        const dist = Math.max(Math.abs(wx - ox), Math.abs(wy - oy));
        if (dist > maxRange)
          continue;
        if (config.minRange !== undefined && dist < config.minRange)
          continue;

        this.ctx.fillStyle = 'rgba(255, 200, 50, 0.10)';
        this.ctx.fillRect(vx * this.cellW, vy * this.cellH, this.cellW, this.cellH);
      }
    }
  }

  protected renderTargetingTrajectory(_map: GameMap, camX: number, camY: number): void {
    const trajectory = targetingTrajectory.peek();
    if (trajectory.length === 0)
      return;

    const config = targetingState.peek();
    if (!config)
      return;

    const hovered = hoveredTile.peek();
    const isValid = hovered
      ? validateTarget(hovered.x, hovered.y, _map).valid
      : false;

    const color = isValid
      ? 'rgba(80, 200, 120, 0.25)'
      : 'rgba(220, 60, 60, 0.25)';

    for (const p of trajectory) {
      const vx = p.x - camX;
      const vy = p.y - camY;
      if (vx < 0 || vx >= this.vpW || vy < 0 || vy >= this.vpH)
        continue;

      this.ctx.fillStyle = color;
      this.ctx.fillRect(vx * this.cellW, vy * this.cellH, this.cellW, this.cellH);
    }
  }

  /** Refits the viewport and the canvas to the current window. The caller renders afterwards. */
  resize(): void {
    const { vpH, vpW } = computeViewport(window.innerWidth, window.innerHeight, this.cellW);
    this.vpW = vpW;
    this.vpH = vpH;
    this.sizeCanvas();
  }

  protected sizeCanvas(): void {
    this.canvas.width = this.vpW * this.cellW;
    this.canvas.height = this.vpH * this.cellH;
    // Preserve hard pixel edges when drawing lower-resolution sprite art into game cells.
    this.ctx.imageSmoothingEnabled = false;
  }
}
