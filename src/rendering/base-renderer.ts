import type { EntityId } from '@/components';
import { EquipmentSlot } from '@/components';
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
  hpBarFilled: '#0f0',
  hpBarEmpty: '#600',
  hudText: '#fff',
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

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot get 2d context');
    this.ctx = ctx;

    this.cellW = TILE_SIZE;
    this.cellH = TILE_SIZE;
    this.vpW = Math.max(10, Math.floor(window.innerWidth / TILE_SIZE));
    if (this.vpW > 80) this.vpW = 80;

    this.fixedBottomPx = (2 + this.logLines) * this.hudLineH;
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
    dungeonLevel: number,
  ): void {
    this.clear();

    const playerPos = world.positions.get(playerId)!;
    const camX = playerPos.x - Math.floor(this.vpW / 2);
    const camY = playerPos.y - Math.floor(this.vpH / 2);

    this.renderMap(map, camX, camY);
    this.renderEntities(world, map, camX, camY);
    this.renderHud(world, playerId, dungeonLevel);
    this.renderLog(log);
  }

  protected abstract clear(): void;
  protected abstract renderMap(map: GameMap, camX: number, camY: number): void;
  protected abstract renderEntities(world: World, map: GameMap, camX: number, camY: number): void;

  private renderHud(
    world: World,
    playerId: EntityId,
    dungeonLevel: number,
  ): void {
    const mapBottom = this.vpH * this.cellH;
    const fighter = world.fighters.get(playerId);
    if (!fighter) return;

    this.ctx.font = `${this.hudFontSize}px monospace`;
    this.ctx.textBaseline = 'top';

    const { hp, maxHp, mp, maxMp } = fighter;
    const barWidthPx = 150;
    let cursorX = 4;

    const hpFilled = Math.max(0, Math.round((hp / maxHp) * barWidthPx));
    this.ctx.fillStyle = COLORS.hpBarEmpty;
    this.ctx.fillRect(cursorX, mapBottom + 2, barWidthPx, this.hudLineH - 4);
    this.ctx.fillStyle = COLORS.hpBarFilled;
    this.ctx.fillRect(cursorX, mapBottom + 2, hpFilled, this.hudLineH - 4);
    this.ctx.fillStyle = '#fff';
    this.ctx.fillText(`HP:${hp}/${maxHp}`, cursorX + 4, mapBottom + 3);
    cursorX += barWidthPx + 8;

    const mpFilled = maxMp > 0 ? Math.max(0, Math.round((mp / maxMp) * barWidthPx)) : 0;
    this.ctx.fillStyle = '#006';
    this.ctx.fillRect(cursorX, mapBottom + 2, barWidthPx, this.hudLineH - 4);
    this.ctx.fillStyle = '#33f';
    this.ctx.fillRect(cursorX, mapBottom + 2, mpFilled, this.hudLineH - 4);
    this.ctx.fillStyle = '#fff';
    this.ctx.fillText(`MP:${mp}/${maxMp}`, cursorX + 4, mapBottom + 3);
    cursorX += barWidthPx + 8;

    this.ctx.fillStyle = COLORS.hudText;
    this.ctx.fillText(`Dlvl:${dungeonLevel}`, cursorX, mapBottom + 3);
    cursorX += 80;

    const equip = world.equipments.get(playerId);
    if (equip) {
      const slotLabels: [string, string][] = [
        [EquipmentSlot.MainHand, 'MH'], [EquipmentSlot.OffHand, 'OH'],
        [EquipmentSlot.Body, 'Bo'], [EquipmentSlot.Head, 'He'], [EquipmentSlot.Feet, 'Fe'],
      ];
      const parts = slotLabels.map(([slot, label]) => {
        const itemId = equip.slots[slot as keyof typeof equip.slots];
        if (!itemId) return `${label}:-`;
        const r = world.renderables.get(itemId);
        return r ? `${label}:${r.name}` : `${label}:-`;
      });
      this.ctx.fillStyle = '#aaf';
      this.ctx.fillText(parts.join(' '), cursorX, mapBottom + 3);
    }

    const inv = world.inventories.get(playerId);
    if (inv && inv.items.length > 0) {
      const invParts = inv.items.map((itemId, i) => {
        const r = world.renderables.get(itemId);
        return `[${i + 1}]${r?.name ?? '?'}`;
      });
      this.ctx.fillStyle = '#aaf';
      this.ctx.fillText(invParts.join(' '), 4, mapBottom + 3 + this.hudLineH);
    }
  }

  private renderLog(log: MessageLog): void {
    const logTop = this.vpH * this.cellH + 2 * this.hudLineH;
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
