import type { ComponentStoreLike, TagStore } from '@pierre/ecs/component-store';
import type { Camera } from '@pierre/ecs/modules/camera';

import type { EntityId, Position } from '@/components';
import type { AI } from '@/components/ai';
import type { Equippable } from '@/components/equipment';
import type { Fighter } from '@/components/fighter';
import type { GoldDrop } from '@/components/gold-drop';
import type { Equipment, Inventory } from '@/components/inventory';
import type { UsableItem } from '@/components/item-effect';
import type { ItemInfo } from '@/components/item-info';
import type { Renderable } from '@/components/renderable';
import type { Vision } from '@/components/vision';
import type { SavedWorldData } from '@/persistence/save-load';

import { CameraDef, makeCamera } from '@pierre/ecs/modules/camera';
import { transferEntities } from '@pierre/ecs/modules/scene-transition';
import { HashGrid2D } from '@pierre/ecs/modules/spatial';
import { PositionDef } from '@pierre/ecs/modules/transform';
import { EcsWorld } from '@pierre/ecs/world';

import { AIDef } from '@/components/ai';
import { EquippableDef } from '@/components/equipment';
import { FighterDef } from '@/components/fighter';
import { GoldDropDef } from '@/components/gold-drop';
import { EquipmentDef, InventoryDef } from '@/components/inventory';
import { UsableItemDef } from '@/components/item-effect';
import { ItemInfoDef } from '@/components/item-info';
import { RenderableDef } from '@/components/renderable';
import { ActiveTurnTag, BlockerTag, CameraTag, CameraTargetTag, DeadTag, PlayerControlledTag, PlayerTag } from '@/components/tags';
import { VisionDef } from '@/components/vision';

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
  readonly ais: ComponentStoreLike<AI>;
  readonly blockers: TagStore;
  readonly cameras: ComponentStoreLike<Camera>;
  readonly cameraTag: TagStore;
  readonly cameraTarget: TagStore;
  readonly dead: TagStore;
  readonly equipments: ComponentStoreLike<Equipment>;
  readonly equippables: ComponentStoreLike<Equippable>;
  readonly fighters: ComponentStoreLike<Fighter>;
  readonly goldDrops: ComponentStoreLike<GoldDrop>;
  readonly inventories: ComponentStoreLike<Inventory>;
  readonly itemEffects: ComponentStoreLike<UsableItem>;
  readonly itemInfos: ComponentStoreLike<ItemInfo>;
  readonly playerControlled: TagStore;
  readonly players: TagStore;
  readonly positions: ComponentStoreLike<Position>;

  readonly renderables: ComponentStoreLike<Renderable>;
  /** Position index; typed as the concrete grid so `getAt` / `findAt` stay available. */
  readonly spatial: HashGrid2D;
  readonly visions: ComponentStoreLike<Vision>;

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
    this.cameras = this.registerComponent(CameraDef);
    this.visions = this.registerComponent(VisionDef);

    this.players = this.registerTag(PlayerTag);
    this.blockers = this.registerTag(BlockerTag);
    this.dead = this.registerTag(DeadTag);
    this.playerControlled = this.registerTag(PlayerControlledTag);
    this.activeTurn = this.registerTag(ActiveTurnTag);
    this.cameraTag = this.registerTag(CameraTag);
    this.cameraTarget = this.registerTag(CameraTargetTag);

    this.spatial = this.enableSpatial(PositionDef, new HashGrid2D());
  }

  /**
   * Creates a camera entity if none exists yet and returns its id.
   * Idempotent — returns the existing camera's id on subsequent calls.
   * Game calls this after `new World()` / `fromJSON` to ensure the
   * renderer and follow system have a camera to read/write.
   */
  ensureCameraEntity(): EntityId {
    const [existing] = this.cameraTag;
    if (existing !== undefined)
      return existing;
    const id = this.createEntity();
    this.cameras.set(id, makeCamera({ viewportH: 0, viewportW: 0, x: 0, y: 0 }));
    this.cameraTag.add(id);
    return id;
  }

  static fromJSON(data: SavedWorldData): World {
    const world = new World();
    world.loadJSON(data);
    return world;
  }

  /** Return the first alive blocking entity at (x,y), or undefined if the tile is clear. */
  getBlockingAt(x: number, y: number): EntityId | undefined {
    return this.spatial.findFirstAt(x, y, id => this.blockers.has(id) && !this.dead.has(id));
  }

  getGoldAt(x: number, y: number): EntityId | undefined {
    return this.spatial.findFirstAt(x, y, id => this.goldDrops.has(id));
  }

  getItemsAt(x: number, y: number): EntityId[] {
    return this.spatial.findAt(x, y, id => this.itemInfos.has(id) && !this.dead.has(id));
  }

  isOccupied(x: number, y: number): boolean {
    return this.spatial.findFirstAt(x, y, id => !this.dead.has(id)) !== undefined;
  }

  /**
   * Copy the player and their carried items from another World instance (used during level
   * transitions). Throws before copying anything if one of the ids is already live here,
   * because a merge would silently overwrite an unrelated entity.
   */
  transferPlayer(playerId: EntityId, from: World): void {
    const idsToTransfer = new Set<EntityId>();
    const inv = from.inventories.get(playerId);
    if (inv) {
      for (const itemId of inv.items) {
        idsToTransfer.add(itemId);
      }
    }

    const equip = from.equipments.get(playerId);
    if (equip) {
      for (const itemId of Object.values(equip.slots)) {
        if (itemId !== null)
          idsToTransfer.add(itemId);
      }
    }

    for (const id of [playerId, ...idsToTransfer]) {
      if (this.isAlive(id))
        throw new Error(`Cannot transfer entity ${id}: its id is already live in the target world`);
    }

    this.transferEntity(playerId, from);
    transferEntities(this, from, [...idsToTransfer]);

    this.players.add(playerId);
    this.blockers.add(playerId);
    this.playerControlled.add(playerId);
    this.activeTurn.add(playerId);
    this.cameraTarget.add(playerId);
  }
}
