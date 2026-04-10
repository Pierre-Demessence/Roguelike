import type { EntityId } from '@/components';
import type { GameMap } from '@/map/game-map';
import type { MessageLog } from '@/ui/message-log';
import { TILE_SIZE } from '@/config/constants';
import type { World } from '@/core/world';

export const COLORS = {
  wallFg: '#826E32',
  floorFg: '#353535',
  stairsFg: '#ff0',
  wallFgDark: '#30281A',
  floorFgDark: '#1a1a1a',
  stairsFgDark: '#665500',
  background: '#000',
};

export abstract class BaseRenderer {
  protected ctx: CanvasRenderingContext2D;
  protected cellW: number;
  protected cellH: number;
  protected vpW: number;
  protected vpH: number;
  protected logLines = 7;
  protected canvas: HTMLCanvasElement;

  protected hudFontSize = 14;
  protected hudLineH = 18;
  protected fixedBottomPx: number;

  // Must match .status-panel width (220px) + border-left (1px) in style.css
  private static readonly SIDEBAR_PX = 221;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot get 2d context');
    this.ctx = ctx;

    this.cellW = TILE_SIZE;
    this.cellH = TILE_SIZE;
    const availableW = window.innerWidth - BaseRenderer.SIDEBAR_PX;
    this.vpW = Math.max(10, Math.floor(availableW / TILE_SIZE));
    if (this.vpW > 80) this.vpW = 80;

    this.fixedBottomPx = (1 + this.logLines) * this.hudLineH;
    this.vpH = this.calcViewportHeight();
    this.sizeCanvas();
  }

  protected calcViewportHeight(): number {
    const mapAreaH = window.innerHeight - this.fixedBottomPx;
    return Math.max(10, Math.floor(mapAreaH / this.cellH));
  }

  protected sizeCanvas(): void {
    this.canvas.width = this.vpW * this.cellW;
    this.canvas.height = this.vpH * this.cellH + this.fixedBottomPx;
  }

  render(
    world: World,
    playerId: EntityId,
    map: GameMap,
    log: MessageLog,
    _dungeonLevel: number,
  ): void {
    this.clear();

    const playerPos = world.positions.get(playerId)!;
    const camX = playerPos.x - Math.floor(this.vpW / 2);
    const camY = playerPos.y - Math.floor(this.vpH / 2);

    this.renderMap(map, camX, camY);
    this.renderEntities(world, map, camX, camY);
    this.renderInventory(world, playerId);
    this.renderLog(log);
  }

  protected abstract clear(): void;
  protected abstract renderMap(map: GameMap, camX: number, camY: number): void;
  protected abstract renderEntities(world: World, map: GameMap, camX: number, camY: number): void;

  private renderInventory(world: World, playerId: EntityId): void {
    const inv = world.inventories.get(playerId);
    if (!inv || inv.items.length === 0) return;

    const y = this.vpH * this.cellH;
    const parts = inv.items.map((itemId, i) => {
      const r = world.renderables.get(itemId);
      return `[${i + 1}]${r?.name ?? '?'}`;
    });
    this.ctx.font = `${this.hudFontSize}px monospace`;
    this.ctx.textBaseline = 'top';
    this.ctx.fillStyle = '#aaf';
    this.ctx.fillText(parts.join(' '), 4, y + 3);
  }

  private renderLog(log: MessageLog): void {
    const logTop = this.vpH * this.cellH + this.hudLineH;
    this.ctx.font = `${this.hudFontSize}px monospace`;
    this.ctx.textBaseline = 'top';

    const messages = log.getRecent(this.logLines);
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      const text = msg.count > 1 ? `${msg.text} (x${msg.count})` : msg.text;
      this.ctx.fillStyle = msg.color;
      this.ctx.fillText(text, 8, logTop + i * this.hudLineH);
    }
  }
}
