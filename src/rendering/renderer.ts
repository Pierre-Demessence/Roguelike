import type { EntityId, Renderable } from '../components';
import { EquipmentSlot } from '../components';
import type { GameMap } from '../map/game-map';
import type { MessageLog } from '../ui/message-log';
import type { RenderMode } from '../types';
import { TileType } from '../types';
import { generateSprites, TILE_SIZE } from './tiles';
import type { SpriteMap } from './tiles';
import type { World } from '../world';

const COLORS = {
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

const TILE_GLYPHS = {
  [TileType.Wall]: '#',
  [TileType.Floor]: '.',
  [TileType.StairsDown]: '>',
} as const;

const TILE_SPRITE_KEYS: Record<TileType, string> = {
  [TileType.Wall]: 'wall',
  [TileType.Floor]: 'floor',
  [TileType.StairsDown]: 'stairsDown',
};

function tileColor(type: TileType, visible: boolean): string {
  if (visible) {
    if (type === TileType.Wall) return COLORS.wallFg;
    if (type === TileType.StairsDown) return COLORS.stairsFg;
    return COLORS.floorFg;
  }
  if (type === TileType.Wall) return COLORS.wallFgDark;
  if (type === TileType.StairsDown) return COLORS.stairsFgDark;
  return COLORS.floorFgDark;
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private cellW: number;
  private cellH: number;
  private vpW: number;
  private vpH: number;
  private logLines = 7;
  private canvas: HTMLCanvasElement;
  private sprites: SpriteMap;

  private asciiFontSize = 16;
  private asciiCellW: number;
  private asciiCellH: number;
  private asciiCharOffsetX: number;
  private asciiCharOffsetY: number;

  private hudFontSize = 14;
  private hudLineH = 18;
  private fixedBottomPx: number;

  mode: RenderMode = 'ascii';

  constructor(
    canvas: HTMLCanvasElement,
  ) {
    this.canvas = canvas;
    this.sprites = generateSprites();

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot get 2d context');
    this.ctx = ctx;

    this.ctx.font = `${this.asciiFontSize}px monospace`;
    const metrics = this.ctx.measureText('M');
    const naturalCharW = Math.ceil(metrics.width);

    // Square cells: both modes use TILE_SIZE so the viewport is identical
    this.asciiCellW = TILE_SIZE;
    this.asciiCellH = TILE_SIZE;
    this.asciiCharOffsetX = Math.floor((TILE_SIZE - naturalCharW) / 2);
    this.asciiCharOffsetY = Math.floor((TILE_SIZE - this.asciiFontSize) / 2);

    this.cellW = this.asciiCellW;
    this.cellH = this.asciiCellH;
    this.vpW = Math.max(10, Math.floor(window.innerWidth / TILE_SIZE));
    if (this.vpW > 80) this.vpW = 80;

    this.fixedBottomPx = (2 + this.logLines) * this.hudLineH;

    this.vpH = this.calcViewportHeight();
    this.sizeCanvas();
  }

  private calcViewportHeight(): number {
    const mapAreaH = window.innerHeight - this.fixedBottomPx;
    return Math.max(10, Math.floor(mapAreaH / this.cellH));
  }

  private sizeCanvas(): void {
    this.canvas.width = this.vpW * this.cellW;
    this.canvas.height = this.vpH * this.cellH + this.fixedBottomPx;
  }

  toggleMode(): void {
    this.mode = this.mode === 'ascii' ? 'tiles' : 'ascii';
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

  private clear(): void {
    this.ctx.fillStyle = COLORS.background;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.mode === 'ascii') {
      this.ctx.font = `${this.asciiFontSize}px monospace`;
    }
    this.ctx.textBaseline = 'top';
  }

  private renderMap(map: GameMap, camX: number, camY: number): void {
    for (let vy = 0; vy < this.vpH; vy++) {
      for (let vx = 0; vx < this.vpW; vx++) {
        const mx = vx + camX;
        const my = vy + camY;
        if (!map.isInBounds(mx, my)) continue;

        const tile = map.tiles[my][mx];
        if (!tile.explored) continue;

        if (this.mode === 'tiles') {
          this.drawTileSprite(vx, vy, TILE_SPRITE_KEYS[tile.type], tile.visible);
        } else {
          const glyph = TILE_GLYPHS[tile.type];
          const fg = tileColor(tile.type, tile.visible);
          this.drawCell(vx, vy, glyph, fg);
        }
      }
    }
  }

  private renderEntities(world: World, map: GameMap, camX: number, camY: number): void {
    const visible: { id: EntityId; vx: number; vy: number; r: Renderable }[] = [];

    for (const [id, pos] of world.positions) {
      const tile = map.tiles[pos.y]?.[pos.x];
      if (!tile?.visible) continue;
      const r = world.renderables.get(id);
      if (!r) continue;
      const vx = pos.x - camX;
      const vy = pos.y - camY;
      if (vx < 0 || vx >= this.vpW || vy < 0 || vy >= this.vpH) continue;
      visible.push({ id, vx, vy, r });
    }

    visible.sort((a, b) => a.r.renderOrder - b.r.renderOrder);

    for (const { vx, vy, r } of visible) {
      if (this.mode === 'tiles') {
        if (this.sprites[r.glyph]) {
          this.drawTileSprite(vx, vy, 'floor', true);
          const x = vx * this.cellW;
          const y = vy * this.cellH;
          this.ctx.drawImage(this.sprites[r.glyph], x, y, this.cellW, this.cellH);
        } else {
          this.drawTileSprite(vx, vy, 'floor', true);
          this.drawEntityFallback(vx, vy, r);
        }
      } else {
        this.drawCell(vx, vy, r.glyph, r.fgColor);
      }
    }
  }

  private drawTileSprite(col: number, row: number, key: string, visible: boolean): void {
    const x = col * this.cellW;
    const y = row * this.cellH;
    const sprite = this.sprites[key];

    if (sprite) {
      this.ctx.drawImage(sprite, x, y, this.cellW, this.cellH);
    } else {
      this.ctx.fillStyle = '#f0f';
      this.ctx.fillRect(x, y, this.cellW, this.cellH);
    }

    // Dim explored-but-not-visible tiles
    if (!visible) {
      this.ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      this.ctx.fillRect(x, y, this.cellW, this.cellH);
    }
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
}
