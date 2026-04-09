import type { EntityId, Position } from './components';
import { EquipmentSlot } from './components';
import type { ActionType } from './types';
import { TileType } from './types';
import { generateDungeon } from './map/game-map';
import type { GameMap } from './map/game-map';
import { computeFov } from './systems/fov';
import { createPlayer, spawnItem, spawnEnemy } from './entity';
import { ENEMY_TEMPLATES } from './data/enemies';
import { EQUIPMENT_TEMPLATES, getItemTemplate } from './data/items';
import { meleeAttack, computeCombatStats } from './systems/combat';
import { processAI } from './systems/ai';
import { MessageLog } from './ui/message-log';
import { Renderer } from './rendering/renderer';
import { mapKeyToAction } from './ui/input';
import { World } from './world';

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
  world = new World();
  playerId: EntityId = -1;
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

    const firstRoom = this.map.rooms[0];
    const spawnPos: Position = {
      x: Math.floor((firstRoom.x1 + firstRoom.x2) / 2),
      y: Math.floor((firstRoom.y1 + firstRoom.y2) / 2),
    };

    if (this.playerId >= 0) {
      // Preserve player across levels — clear world but keep player components
      const oldWorld = this.world;
      this.world = new World();
      this.world.transferPlayer(this.playerId, oldWorld);
      this.world.positions.set(this.playerId, spawnPos);
    } else {
      this.playerId = createPlayer(this.world, spawnPos);
      const dagger = getItemTemplate('dagger')!;
      const daggerId = spawnItem(this.world, dagger, spawnPos);
      // Auto-equip starting dagger
      this.world.positions.delete(daggerId);
      const equip = this.world.equipments.get(this.playerId)!;
      equip.slots[EquipmentSlot.MainHand] = daggerId;
    }

    for (let i = 1; i < this.map.rooms.length; i++) {
      this.populateRoom(this.map.rooms[i]);
    }
  }

  private populateRoom(room: { x1: number; y1: number; x2: number; y2: number }): void {
    const monsterCount = randomInt(0, MAX_MONSTERS_PER_ROOM);
    const itemCount = randomInt(0, MAX_ITEMS_PER_ROOM);

    for (let i = 0; i < monsterCount; i++) {
      const pos = this.randomInRoom(room);
      if (this.world.isOccupied(pos.x, pos.y)) continue;
      const template = Math.random() < 0.8
        ? ENEMY_TEMPLATES.find(t => t.id === 'orc')!
        : ENEMY_TEMPLATES.find(t => t.id === 'troll')!;
      spawnEnemy(this.world, template, pos);
    }

    for (let i = 0; i < itemCount; i++) {
      const pos = this.randomInRoom(room);
      if (this.world.isOccupied(pos.x, pos.y)) continue;
      if (Math.random() < 0.4) {
        const template = EQUIPMENT_TEMPLATES[Math.floor(Math.random() * EQUIPMENT_TEMPLATES.length)];
        spawnItem(this.world, template, pos);
      } else {
        const potion = getItemTemplate('healPotion')!;
        spawnItem(this.world, potion, pos);
      }
    }
  }

  private randomInRoom(room: { x1: number; y1: number; x2: number; y2: number }): Position {
    return {
      x: randomInt(room.x1 + 1, room.x2 - 1),
      y: randomInt(room.y1 + 1, room.y2 - 1),
    };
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

    if (this.state === 'playing' && !this.world.dead.has(this.playerId)) {
      this.processEnemies();
    }

    this.updateFov();
    this.render();

    if (this.world.dead.has(this.playerId)) {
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
    const pos = this.world.positions.get(this.playerId)!;
    const nx = pos.x + dx;
    const ny = pos.y + dy;

    if (this.map.isBlocked(nx, ny)) return;

    const blockerId = this.world.getBlockingAt(nx, ny);
    if (blockerId !== undefined) {
      const atkStats = computeCombatStats(this.world, this.playerId);
      const defStats = computeCombatStats(this.world, blockerId);
      meleeAttack(this.world, this.playerId, blockerId, this.log, atkStats, defStats);
      return;
    }

    pos.x = nx;
    pos.y = ny;
  }

  private pickup(): void {
    const pos = this.world.positions.get(this.playerId)!;
    const itemIds = this.world.getItemsAt(pos.x, pos.y);
    if (itemIds.length === 0) {
      this.log.add('Nothing to pick up here.', '#aaa');
      return;
    }

    const inv = this.world.inventories.get(this.playerId)!;
    if (inv.items.length >= 9) {
      this.log.add('Inventory is full!', '#fa0');
      return;
    }

    const itemId = itemIds[0];
    inv.items.push(itemId);
    // Remove from world map (no longer on the floor)
    this.world.positions.delete(itemId);
    const name = this.world.renderables.get(itemId)?.name ?? '?';
    this.log.add(`Picked up ${name}.`, '#0ff');
  }

  private useItem(index: number): void {
    const inv = this.world.inventories.get(this.playerId)!;
    if (index < 0 || index >= inv.items.length) return;

    const itemId = inv.items[index];
    const equippable = this.world.equippables.get(itemId);

    if (equippable) {
      const slot = equippable.slot;
      const equip = this.world.equipments.get(this.playerId)!;
      const currentId = equip.slots[slot];
      if (currentId !== null) {
        inv.items.splice(index, 1, currentId);
        const currentName = this.world.renderables.get(currentId)?.name ?? '?';
        this.log.add(`You unequip ${currentName}.`, '#aaa');
      } else {
        inv.items.splice(index, 1);
      }
      equip.slots[slot] = itemId;
      const itemName = this.world.renderables.get(itemId)?.name ?? '?';
      this.log.add(`You equip ${itemName}.`, '#0ff');
      return;
    }

    const item = this.world.items.get(itemId);
    if (!item) return;

    const effect = item.effect;
    switch (effect.type) {
      case 'heal': {
        const fighter = this.world.fighters.get(this.playerId);
        if (!fighter) return;
        const healed = Math.min(
          effect.amount,
          fighter.maxHp - fighter.hp,
        );
        if (healed <= 0) {
          this.log.add('You are already at full health.', '#aaa');
          return;
        }
        fighter.hp += healed;
        const itemName = this.world.renderables.get(itemId)?.name ?? '?';
        this.log.add(`You drink the ${itemName}, healing ${healed} HP.`, '#0f0');
        break;
      }
    }

    inv.items.splice(index, 1);
    // Consumable used — destroy entity
    this.world.destroyEntity(itemId);
  }

  private descend(): void {
    const pos = this.world.positions.get(this.playerId)!;
    const tile = this.map.tiles[pos.y][pos.x];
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
    for (const id of this.world.ais.keys()) {
      if (this.world.dead.has(id) || this.world.players.has(id)) continue;
      processAI(this.world, id, this.playerId, this.map, this.log);
    }
  }

  private updateFov(): void {
    const pos = this.world.positions.get(this.playerId)!;
    computeFov(this.map, pos.x, pos.y, FOV_RADIUS);
  }

  private render(): void {
    this.renderer.render(this.world, this.playerId, this.map, this.log, this.dungeonLevel);
  }
}
