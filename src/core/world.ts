import type { EntityId, Position } from '@/components/position';
import type { Renderable } from '@/components/renderable';
import type { Fighter } from '@/components/fighter';
import type { AI } from '@/components/ai';
import type { ItemComponent } from '@/components/item';
import type { Equippable } from '@/components/equipment';
import type { Inventory, Equipment } from '@/components/inventory';
import { EventBus } from './event-bus';

export class World {
  private nextId = 0;

  events = new EventBus();

  positions = new Map<EntityId, Position>();
  renderables = new Map<EntityId, Renderable>();
  fighters = new Map<EntityId, Fighter>();
  ais = new Map<EntityId, AI>();
  items = new Map<EntityId, ItemComponent>();
  equippables = new Map<EntityId, Equippable>();
  inventories = new Map<EntityId, Inventory>();
  equipments = new Map<EntityId, Equipment>();

  players = new Set<EntityId>();
  blockers = new Set<EntityId>();
  dead = new Set<EntityId>();

  createEntity(): EntityId {
    return this.nextId++;
  }

  destroyEntity(id: EntityId): void {
    this.positions.delete(id);
    this.renderables.delete(id);
    this.fighters.delete(id);
    this.ais.delete(id);
    this.items.delete(id);
    this.equippables.delete(id);
    this.inventories.delete(id);
    this.equipments.delete(id);
    this.players.delete(id);
    this.blockers.delete(id);
    this.dead.delete(id);
  }

  transferPlayer(playerId: EntityId, from: World): void {
    this.nextId = from.nextId;

    const pos = from.positions.get(playerId);
    if (pos) this.positions.set(playerId, pos);
    const rend = from.renderables.get(playerId);
    if (rend) this.renderables.set(playerId, rend);
    const fighter = from.fighters.get(playerId);
    if (fighter) this.fighters.set(playerId, fighter);
    const inv = from.inventories.get(playerId);
    if (inv) {
      this.inventories.set(playerId, inv);
      for (const itemId of inv.items) {
        this.transferItem(itemId, from);
      }
    }
    const equip = from.equipments.get(playerId);
    if (equip) {
      this.equipments.set(playerId, equip);
      for (const itemId of Object.values(equip.slots)) {
        if (itemId !== null) this.transferItem(itemId, from);
      }
    }
    this.players.add(playerId);
    this.blockers.add(playerId);
  }

  private transferItem(itemId: EntityId, from: World): void {
    const rend = from.renderables.get(itemId);
    if (rend) this.renderables.set(itemId, rend);
    const item = from.items.get(itemId);
    if (item) this.items.set(itemId, item);
    const eq = from.equippables.get(itemId);
    if (eq) this.equippables.set(itemId, eq);
  }

  getBlockingAt(x: number, y: number): EntityId | undefined {
    for (const [id, pos] of this.positions) {
      if (pos.x === x && pos.y === y && this.blockers.has(id) && !this.dead.has(id)) {
        return id;
      }
    }
    return undefined;
  }

  getItemsAt(x: number, y: number): EntityId[] {
    const result: EntityId[] = [];
    for (const [id, pos] of this.positions) {
      if (pos.x === x && pos.y === y && (this.items.has(id) || this.equippables.has(id)) && !this.dead.has(id)) {
        result.push(id);
      }
    }
    return result;
  }

  isOccupied(x: number, y: number): boolean {
    for (const [id, pos] of this.positions) {
      if (pos.x === x && pos.y === y && !this.dead.has(id)) return true;
    }
    return false;
  }
}
