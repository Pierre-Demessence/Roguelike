import type { Entity } from './types';
import type { GameMap } from './game-map';
import type { MessageLog } from './message-log';
import type { RenderMode } from './types';
import { TileType } from './types';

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
  private fontSize: number;
  private logLines = 7;
  private canvas: HTMLCanvasElement;
  mode: RenderMode = 'ascii';

  constructor(
    canvas: HTMLCanvasElement,
    vpW = 80,
  ) {
    this.canvas = canvas;
    this.vpW = vpW;
    this.fontSize = 16;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot get 2d context');
    this.ctx = ctx;

    this.ctx.font = `${this.fontSize}px monospace`;
    const metrics = this.ctx.measureText('M');
    this.cellW = Math.ceil(metrics.width);
    this.cellH = this.fontSize + 2;

    // HUD (1 row) + log lines are fixed; map viewport fills the rest
    const fixedRows = 1 + this.logLines;
    const availableHeight = window.innerHeight;
    const totalRows = Math.floor(availableHeight / this.cellH);
    this.vpH = Math.max(10, totalRows - fixedRows);

    this.canvas.width = this.vpW * this.cellW;
    this.canvas.height = (this.vpH + fixedRows) * this.cellH;
  }

  toggleMode(): void {
    this.mode = this.mode === 'ascii' ? 'tiles' : 'ascii';
  }

  render(
    map: GameMap,
    entities: Entity[],
    player: Entity,
    log: MessageLog,
    dungeonLevel: number,
    inventory: Entity[],
  ): void {
    this.clear();

    const camX = player.position.x - Math.floor(this.vpW / 2);
    const camY = player.position.y - Math.floor(this.vpH / 2);

    this.renderMap(map, camX, camY);
    this.renderEntities(entities, map, camX, camY);
    this.renderHud(player, dungeonLevel, inventory);
    this.renderLog(log);
  }

  private clear(): void {
    this.ctx.fillStyle = COLORS.background;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.font = `${this.fontSize}px monospace`;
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

        const glyph = TILE_GLYPHS[tile.type];
        const fg = tileColor(tile.type, tile.visible);
        this.drawCell(vx, vy, glyph, fg);
      }
    }
  }

  private renderEntities(entities: Entity[], map: GameMap, camX: number, camY: number): void {
    const visible = entities
      .filter((e) => {
        const tile = map.tiles[e.position.y]?.[e.position.x];
        return tile?.visible;
      })
      .sort((a, b) => a.renderable.renderOrder - b.renderable.renderOrder);

    for (const e of visible) {
      const vx = e.position.x - camX;
      const vy = e.position.y - camY;
      if (vx < 0 || vx >= this.vpW || vy < 0 || vy >= this.vpH) continue;
      this.drawCell(vx, vy, e.renderable.glyph, e.renderable.fgColor);
    }
  }

  private renderHud(player: Entity, dungeonLevel: number, inventory: Entity[]): void {
    const hudY = this.vpH;
    if (!player.fighter) return;

    const { hp, maxHp } = player.fighter;
    const hpLabel = `HP: ${hp}/${maxHp}`;
    const barWidth = 20;
    const filled = Math.max(0, Math.round((hp / maxHp) * barWidth));

    for (let i = 0; i < barWidth; i++) {
      const bg = i < filled ? COLORS.hpBarFilled : COLORS.hpBarEmpty;
      const ch = i < hpLabel.length ? hpLabel[i] : ' ';
      this.drawCell(i, hudY, ch, '#fff', bg);
    }

    this.drawText(barWidth + 2, hudY, `Dlvl:${dungeonLevel}`, COLORS.hudText);

    if (inventory.length > 0) {
      const invParts = inventory.map((item, i) => `[${i + 1}]${item.renderable.name}`);
      this.drawText(barWidth + 12, hudY, invParts.join(' '), '#aaf');
    }
  }

  private renderLog(log: MessageLog): void {
    const logY = this.vpH + 1;
    const messages = log.getRecent(this.logLines);
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      const text = msg.count > 1 ? `${msg.text} (x${msg.count})` : msg.text;
      this.drawText(1, logY + i, text, msg.color);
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
    this.ctx.fillText(glyph, x, y + 1);
  }

  private drawText(col: number, row: number, text: string, color: string): void {
    for (let i = 0; i < text.length && col + i < this.vpW; i++) {
      this.drawCell(col + i, row, text[i], color);
    }
  }
}
