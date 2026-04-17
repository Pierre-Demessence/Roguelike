import type { ComponentStore, TagStore } from '@pierre/ecs/component-store';

import type { AI } from '@/components/ai';
import type { Equippable } from '@/components/equipment';
import type { Fighter } from '@/components/fighter';
import type { GoldDrop } from '@/components/gold-drop';
import type { Equipment, Inventory } from '@/components/inventory';
import type { UsableItem } from '@/components/item-effect';
import type { ItemInfo } from '@/components/item-info';
import type { EntityId, Position } from '@/components/position';
import type { Renderable } from '@/components/renderable';
import type { SavedWorldData } from '@/persistence/save-load';

import { EcsWorld } from '@pierre/ecs/world';

import { AIDef } from '@/components/ai';
import { EquippableDef } from '@/components/equipment';
import { FighterDef } from '@/components/fighter';
import { GoldDropDef } from '@/components/gold-drop';
import { EquipmentDef, InventoryDef } from '@/components/inventory';
import { UsableItemDef } from '@/components/item-effect';
import { ItemInfoDef } from '@/components/item-info';
import { PositionDef } from '@/components/position';
import { RenderableDef } from '@/components/renderable';
import { ActiveTurnTag, BlockerTag, CameraTargetTag, DeadTag, PlayerControlledTag, PlayerTag } from '@/components/tags';

/**
 * Game-specific ECS world. Registers every game component and tag on top of
 * the generic `EcsWorld` engine base, and adds semantic helpers
 * (blocker/item/gold lookups, cross-world player transfer).
 *
 * The session-level `EventBus` is owned by `Game`, not by `World`, so it
 * survives world swaps during level transitions without hacks.
 */
export class World extends EcsWorld {
  readonly activeTurn: TagStore;
  readonly ais: ComponentStore<AI>;
  readonly blockers: TagStore;
  readonly cameraTarget: TagStore;
  readonly dead: TagStore;
  readonly equipments: ComponentStore<Equipment>;
  readonly equippables: ComponentStore<Equippable>;
  readonly fighters: ComponentStore<Fighter>;
  readonly goldDrops: ComponentStore<GoldDrop>;
  readonly inventories: ComponentStore<Inventory>;
  readonly itemEffects: ComponentStore<UsableItem>;
  readonly itemInfos: ComponentStore<ItemInfo>;
  readonly playerControlled: TagStore;
  readonly players: TagStore;
  readonly positions: ComponentStore<Position>;

  readonly renderables: ComponentStore<Renderable>;

  constructor() {
    super();

    this.positions = this.registerComponent(PositionDef);
    this.renderables = this.registerComponent(RenderableDef);
    this.fighters = this.registerComponent(FighterDef);
    this.goldDrops = this.registerComponent(GoldDropDef);
    this.ais = this.registerComponent(AIDef);
    this.itemInfos = this.registerComponent(ItemInfoDef);
    this.itemEffects = this.registerComponent(UsableItemDef);
    this.equippables = this.registerComponent(EquippableDef);
    this.inventories = this.registerComponent(InventoryDef);
    this.equipments = this.registerComponent(EquipmentDef);

    this.players = this.registerTag(PlayerTag);
    this.blockers = this.registerTag(BlockerTag);
    this.dead = this.registerTag(DeadTag);
    this.playerControlled = this.registerTag(PlayerControlledTag);
    this.activeTurn = this.registerTag(ActiveTurnTag);
    this.cameraTarget = this.registerTag(CameraTargetTag);

    this.enableSpatial(PositionDef);
  }

  static fromJSON(data: SavedWorldData): World {
    const world = new World();
    world.loadJSON(data);
    return world;
  }

  /** Return the first alive blocking entity at (x,y), or undefined if the tile is clear. */
  getBlockingAt(x: number, y: number): EntityId | undefined {
    const cell = this.spatial.getAt(x, y);
    if (!cell)
      return undefined;
    for (const id of cell) {
      if (this.blockers.has(id) && !this.dead.has(id))
        return id;
    }
    return undefined;
  }

  getGoldAt(x: number, y: number): EntityId | undefined {
    const cell = this.spatial.getAt(x, y);
    if (!cell)
      return undefined;
    for (const id of cell) {
      if (this.goldDrops.has(id))
        return id;
    }
    return undefined;
  }

  getItemsAt(x: number, y: number): EntityId[] {
    const cell = this.spatial.getAt(x, y);
    if (!cell)
      return [];
    const result: EntityId[] = [];
    for (const id of cell) {
      if (this.itemInfos.has(id) && !this.dead.has(id)) {
        result.push(id);
      }
    }
    return result;
  }

  isOccupied(x: number, y: number): boolean {
    const cell = this.spatial.getAt(x, y);
    if (!cell)
      return false;
    for (const id of cell) {
      if (!this.dead.has(id))
        return true;
    }
    return false;
  }

  private transferItem(itemId: EntityId, from: World): void {
    const rend = from.renderables.get(itemId);
    if (rend)
      this.renderables.set(itemId, rend);
    const info = from.itemInfos.get(itemId);
    if (info)
      this.itemInfos.set(itemId, info);
    const item = from.itemEffects.get(itemId);
    if (item)
      this.itemEffects.set(itemId, item);
    const eq = from.equippables.get(itemId);
    if (eq)
      this.equippables.set(itemId, eq);
  }

  /** Copy player and their items from another World instance (used during level transitions). */
  transferPlayer(playerId: EntityId, from: World): void {
    this._nextId = from._nextId;

    const pos = from.positions.get(playerId);
    if (pos)
      this.positions.set(playerId, pos);
    const rend = from.renderables.get(playerId);
    if (rend)
      this.renderables.set(playerId, rend);
    const fighter = from.fighters.get(playerId);
    if (fighter)
      this.fighters.set(playerId, fighter);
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
        if (itemId !== null)
          this.transferItem(itemId, from);
      }
    }
    this.players.add(playerId);
    this.blockers.add(playerId);
    this.playerControlled.add(playerId);
    this.activeTurn.add(playerId);
    this.cameraTarget.add(playerId);
  }
}
