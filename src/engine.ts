import type { Entity, EquipmentSlot, Position } from './components';
import { EquipmentSlot as ES } from './components';
import type { ActionType } from './types';
import { TileType } from './types';
import { generateDungeon } from './map/game-map';
import type { GameMap } from './map/game-map';
import { computeFov } from './systems/fov';
import { getItemsAt, createPlayer, spawnItem, spawnEnemy } from './entity';
import { ENEMY_TEMPLATES } from './data/enemies';
import { EQUIPMENT_TEMPLATES, getItemTemplate } from './data/items';
import { meleeAttack, computeCombatStats } from './systems/combat';
import { processAI } from './systems/ai';
import { MessageLog } from './ui/message-log';
import { Renderer } from './rendering/renderer';
import { mapKeyToAction } from './ui/input';

const MAP_WIDTH = 80;
const MAP_HEIGHT = 60;
const MAX_ROOMS = 20;
const ROOM_MIN = 6;
const ROOM_MAX = 12;
const FOV_RADIUS = 8;
const MAX_MONSTERS_PER_ROOM = 2;
const MAX_ITEMS_PER_ROOM = 2;

type GameState = 'playing' | 'dead';

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export class GameEngine {
  map: GameMap = null!;
  entities: Entity[] = [];
  player: Entity = null!;
  inventory: Entity[] = [];
  equipment: Record<EquipmentSlot, Entity | null> = {
    [ES.MainHand]: null,
    [ES.OffHand]: null,
    [ES.Body]: null,
    [ES.Head]: null,
    [ES.Feet]: null,
  };
  log: MessageLog;
  renderer: Renderer;
  state: GameState = 'playing';
  dungeonLevel = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.log = new MessageLog();
    this.renderer = new Renderer(canvas);
    this.generateLevel();
    this.log.add('Welcome to the dungeon! Arrow keys / vi keys to move.', '#0ff');
    this.log.add('g=pickup  1-9=use item  >=descend stairs  .=wait', '#0ff');
    this.updateFov();
    this.render();

    window.addEventListener('keydown', (e) => this.handleInput(e));
  }

  private generateLevel(): void {
    this.map = generateDungeon(MAP_WIDTH, MAP_HEIGHT, MAX_ROOMS, ROOM_MIN, ROOM_MAX);
    this.entities = [];

    const firstRoom = this.map.rooms[0];
    const spawnPos: Position = {
      x: Math.floor((firstRoom.x1 + firstRoom.x2) / 2),
      y: Math.floor((firstRoom.y1 + firstRoom.y2) / 2),
    };

    if (this.player) {
      this.player.position = spawnPos;
    } else {
      this.player = createPlayer(spawnPos);
      const dagger = getItemTemplate('dagger')!;
      this.equipment[ES.MainHand] = spawnItem(dagger, spawnPos);
    }
    this.entities.push(this.player);

    for (let i = 1; i < this.map.rooms.length; i++) {
      this.populateRoom(this.map.rooms[i]);
    }
  }

  private populateRoom(room: { x1: number; y1: number; x2: number; y2: number }): void {
    const monsterCount = randomInt(0, MAX_MONSTERS_PER_ROOM);
    const itemCount = randomInt(0, MAX_ITEMS_PER_ROOM);

    for (let i = 0; i < monsterCount; i++) {
      const pos = this.randomInRoom(room);
      if (this.isOccupied(pos)) continue;
      const template = Math.random() < 0.8
        ? ENEMY_TEMPLATES.find(t => t.id === 'orc')!
        : ENEMY_TEMPLATES.find(t => t.id === 'troll')!;
      this.entities.push(spawnEnemy(template, pos));
    }

    for (let i = 0; i < itemCount; i++) {
      const pos = this.randomInRoom(room);
      if (this.isOccupied(pos)) continue;
      if (Math.random() < 0.4) {
        const template = EQUIPMENT_TEMPLATES[Math.floor(Math.random() * EQUIPMENT_TEMPLATES.length)];
        this.entities.push(spawnItem(template, pos));
      } else {
        const potion = getItemTemplate('healPotion')!;
        this.entities.push(spawnItem(potion, pos));
      }
    }
  }

  private randomInRoom(room: { x1: number; y1: number; x2: number; y2: number }): Position {
    return {
      x: randomInt(room.x1 + 1, room.x2 - 1),
      y: randomInt(room.y1 + 1, room.y2 - 1),
    };
  }

  private isOccupied(pos: Position): boolean {
    return this.entities.some(e => e.position.x === pos.x && e.position.y === pos.y);
  }

  private handleInput(event: KeyboardEvent): void {
    if (this.state === 'dead') return;

    const action = mapKeyToAction(event);
    if (!action) return;
    event.preventDefault();

    if (action.type === 'toggleRenderer') {
      this.renderer.toggleMode();
      this.render();
      return;
    }

    this.processAction(action);

    if (this.state === 'playing' && !this.player.isDead) {
      this.processEnemies();
    }

    this.updateFov();
    this.render();

    if (this.player.isDead) {
      this.state = 'dead';
    }
  }

  private processAction(action: ActionType): void {
    switch (action.type) {
      case 'move':
        this.movePlayer(action.dx, action.dy);
        break;
      case 'wait':
        break;
      case 'pickup':
        this.pickup();
        break;
      case 'useItem':
        this.useItem(action.itemIndex);
        break;
      case 'descend':
        this.descend();
        break;
    }
  }

  private movePlayer(dx: number, dy: number): void {
    const nx = this.player.position.x + dx;
    const ny = this.player.position.y + dy;

    if (this.map.isBlocked(nx, ny)) return;

    const blocker = this.map.getBlockingEntityAt(nx, ny, this.entities);
    if (blocker) {
      const atkStats = computeCombatStats(this.player.fighter!, this.equipment);
      const defStats = computeCombatStats(blocker.fighter!, {});
      meleeAttack(this.player, blocker, this.log, atkStats, defStats, this.equipment);
      return;
    }

    this.player.position.x = nx;
    this.player.position.y = ny;
  }

  private pickup(): void {
    const items = getItemsAt(this.entities, this.player.position.x, this.player.position.y);
    if (items.length === 0) {
      this.log.add('Nothing to pick up here.', '#aaa');
      return;
    }
    if (this.inventory.length >= 9) {
      this.log.add('Inventory is full!', '#fa0');
      return;
    }

    const item = items[0];
    this.inventory.push(item);
    this.entities = this.entities.filter(e => e.id !== item.id);
    this.log.add(`Picked up ${item.renderable.name}.`, '#0ff');
  }

  private useItem(index: number): void {
    if (index < 0 || index >= this.inventory.length) return;

    const item = this.inventory[index];

    if (item.equippable) {
      const slot = item.equippable.slot;
      const current = this.equipment[slot];
      if (current) {
        this.inventory.splice(index, 1, current);
        this.log.add(`You unequip ${current.renderable.name}.`, '#aaa');
      } else {
        this.inventory.splice(index, 1);
      }
      this.equipment[slot] = item;
      this.log.add(`You equip ${item.renderable.name}.`, '#0ff');
      return;
    }

    if (!item.item) return;

    const effect = item.item.effect;
    switch (effect.type) {
      case 'heal': {
        if (!this.player.fighter) return;
        const healed = Math.min(
          effect.amount,
          this.player.fighter.maxHp - this.player.fighter.hp,
        );
        if (healed <= 0) {
          this.log.add('You are already at full health.', '#aaa');
          return;
        }
        this.player.fighter.hp += healed;
        this.log.add(`You drink the ${item.renderable.name}, healing ${healed} HP.`, '#0f0');
        break;
      }
    }

    this.inventory.splice(index, 1);
  }

  private descend(): void {
    const tile = this.map.tiles[this.player.position.y][this.player.position.x];
    if (tile.type !== TileType.StairsDown) {
      this.log.add('There are no stairs here.', '#aaa');
      return;
    }

    this.dungeonLevel++;
    this.generateLevel();
    this.updateFov();
    this.log.add(`You descend to dungeon level ${this.dungeonLevel}.`, '#ff0');
  }

  private processEnemies(): void {
    for (const entity of this.entities) {
      if (entity.isPlayer || entity.isDead || !entity.ai) continue;
      processAI(entity, this.player, this.map, this.entities, this.log, this.equipment);
    }
  }

  private updateFov(): void {
    computeFov(this.map, this.player.position.x, this.player.position.y, FOV_RADIUS);
  }

  private render(): void {
    this.renderer.render(
      this.map,
      this.entities,
      this.player,
      this.log,
      this.dungeonLevel,
      this.inventory,
      this.equipment,
    );
  }
}
