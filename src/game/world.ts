import type { AI } from '@/components/ai';
import type { Equippable } from '@/components/equipment';
import type { Fighter } from '@/components/fighter';
import type { GoldDrop } from '@/components/gold-drop';
import type { Equipment, Inventory } from '@/components/inventory';
import type { UsableItem } from '@/components/item-effect';
import type { ItemInfo } from '@/components/item-info';
import type { EntityId, Position } from '@/components/position';
import type { Renderable } from '@/components/renderable';
import type { ComponentDef, TagDef } from '@/ecs/component-store';
import type { EntityTemplate } from '@/ecs/template';
import type { SavedWorldData } from '@/persistence/save-load';
import type { GameEvent } from '@/types/events';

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
import { ComponentStore, TagStore } from '@/ecs/component-store';
import { EventBus } from '@/ecs/event-bus';
import { QueryBuilder } from '@/ecs/query';
import { SpatialIndex } from '@/ecs/spatial';
import { asNumber, asObject } from '@/ecs/validation';

export class World {
  private _activeTurn: TagStore;

  private _ais: ComponentStore<AI>;
  private _blockers: TagStore;
  private _cameraTarget: TagStore;
  private _dead: TagStore;

  private _equipments: ComponentStore<Equipment>;
  private _equippables: ComponentStore<Equippable>;
  private _fighters: ComponentStore<Fighter>;
  private _goldDrops: ComponentStore<GoldDrop>;
  private _inventories: ComponentStore<Inventory>;

  private _itemEffects: ComponentStore<UsableItem>;
  private _itemInfos: ComponentStore<ItemInfo>;
  private _playerControlled: TagStore;
  private _players: TagStore;
  private _positions: ComponentStore<Position>;
  private _renderables: ComponentStore<Renderable>;
  private _spatial = new SpatialIndex();
  private componentRegistry: Array<{ def: ComponentDef<unknown>; store: ComponentStore<unknown> }> = [];
  events = new EventBus<GameEvent>();
  private nextId = 0;
  private spawning = false;

  private storeByName = new Map<string, ComponentStore<unknown>>();
  private tagByName = new Map<string, TagStore>();
  private tagRegistry: Array<{ def: TagDef; store: TagStore }> = [];

  constructor() {
    this._positions = this.registerComponent(PositionDef);
    this._renderables = this.registerComponent(RenderableDef);
    this._fighters = this.registerComponent(FighterDef);
    this._goldDrops = this.registerComponent(GoldDropDef);
    this._ais = this.registerComponent(AIDef);
    this._itemInfos = this.registerComponent(ItemInfoDef);
    this._itemEffects = this.registerComponent(UsableItemDef);
    this._equippables = this.registerComponent(EquippableDef);
    this._inventories = this.registerComponent(InventoryDef);
    this._equipments = this.registerComponent(EquipmentDef);

    this._players = this.registerTag(PlayerTag);
    this._blockers = this.registerTag(BlockerTag);
    this._dead = this.registerTag(DeadTag);
    this._playerControlled = this.registerTag(PlayerControlledTag);
    this._activeTurn = this.registerTag(ActiveTurnTag);
    this._cameraTarget = this.registerTag(CameraTargetTag);

    this._positions.onSet = (id, pos) => {
      this._spatial.add(id, pos.x, pos.y);
    };
    this._positions.onDelete = (id, pos) => {
      this._spatial.remove(id, pos.x, pos.y);
    };
  }

  get activeTurn() { return this._activeTurn; }

  get ais() { return this._ais; }

  get blockers() { return this._blockers; }

  get cameraTarget() { return this._cameraTarget; }

  clearAllDirty(): void {
    for (const { store } of this.componentRegistry) store.clearDirty();
    for (const { store } of this.tagRegistry) store.clearDirty();
  }

  createEntity(): EntityId {
    return this.nextId++;
  }

  get dead() { return this._dead; }
  destroyEntity(id: EntityId): void {
    for (const { store } of this.componentRegistry) store.delete(id);
    for (const { store } of this.tagRegistry) store.delete(id);
  }

  get equipments() { return this._equipments; }
  get equippables() { return this._equippables; }
  get fighters() { return this._fighters; }
  static fromJSON(data: SavedWorldData): World {
    const source = asObject(data, 'World save payload');
    const world = new World();
    world.nextId = asNumber(source.nextId, 'World.nextId');

    for (const { def, store } of world.componentRegistry) {
      const raw = source[def.name];
      if (raw == null)
        continue;
      const loaded = ComponentStore.fromSerialized(raw, `World.${def.name}`, def as ComponentDef<unknown>);
      store.clear();
      for (const [id, value] of loaded) {
        store.set(id, value);
      }
    }
    for (const { def, store } of world.tagRegistry) {
      const raw = source[def.name];
      if (raw == null)
        continue;
      const loaded = TagStore.fromSerialized(raw, `World.${def.name}`);
      store.clear();
      for (const id of loaded) {
        store.add(id);
      }
    }

    return world;
  }

  /** Return the first alive blocking entity at (x,y), or undefined if the tile is clear. */
  getBlockingAt(x: number, y: number): EntityId | undefined {
    const cell = this._spatial.getAt(x, y);
    if (!cell)
      return undefined;
    for (const id of cell) {
      if (this.blockers.has(id) && !this.dead.has(id))
        return id;
    }
    return undefined;
  }

  getGoldAt(x: number, y: number): EntityId | undefined {
    const cell = this._spatial.getAt(x, y);
    if (!cell)
      return undefined;
    for (const id of cell) {
      if (this._goldDrops.has(id))
        return id;
    }
    return undefined;
  }

  getItemsAt(x: number, y: number): EntityId[] {
    const cell = this._spatial.getAt(x, y);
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

  get goldDrops() { return this._goldDrops; }

  get inventories() { return this._inventories; }

  isOccupied(x: number, y: number): boolean {
    const cell = this._spatial.getAt(x, y);
    if (!cell)
      return false;
    for (const id of cell) {
      if (!this.dead.has(id))
        return true;
    }
    return false;
  }

  get itemEffects() { return this._itemEffects; }

  get itemInfos() { return this._itemInfos; }

  /** Move an entity — updates SpatialIndex; never mutate positions directly. */
  move(id: EntityId, x: number, y: number): void {
    const pos = this._positions.get(id);
    if (!pos)
      return;
    this._spatial.move(id, pos.x, pos.y, x, y);
    pos.x = x;
    pos.y = y;
    this._positions.markDirty(id);
  }

  get playerControlled() { return this._playerControlled; }

  get players() { return this._players; }

  get positions() { return this._positions; }

  /** Build a multi-component query — pass ComponentDefs, get an iterable of [EntityId, ...components]. */
  query<A>(d1: ComponentDef<A>): QueryBuilder<[A]>;
  query<A, B>(d1: ComponentDef<A>, d2: ComponentDef<B>): QueryBuilder<[A, B]>;
  query<A, B, C>(d1: ComponentDef<A>, d2: ComponentDef<B>, d3: ComponentDef<C>): QueryBuilder<[A, B, C]>;
  query<A, B, C, D>(d1: ComponentDef<A>, d2: ComponentDef<B>, d3: ComponentDef<C>, d4: ComponentDef<D>): QueryBuilder<[A, B, C, D]>;
  query(...defs: ComponentDef<unknown>[]): QueryBuilder<unknown[]> {
    const stores = defs.map((def) => {
      const store = this.storeByName.get(def.name);
      if (!store)
        throw new Error(`Component "${def.name}" not registered`);
      return store;
    });
    return new QueryBuilder(stores);
  }

  private registerComponent<T>(def: ComponentDef<T>): ComponentStore<T> {
    const store = new ComponentStore<T>();
    this.componentRegistry.push({ def: def as ComponentDef<unknown>, store: store as ComponentStore<unknown> });
    this.storeByName.set(def.name, store as ComponentStore<unknown>);

    if (import.meta.env.DEV && def.requires?.length) {
      store.onValidate = (id) => {
        if (this.spawning)
          return;
        for (const reqName of def.requires!) {
          const reqStore = this.storeByName.get(reqName);
          if (reqStore && !reqStore.has(id)) {
            console.warn(`[ECS] Setting "${def.name}" on entity ${id}, but required component "${reqName}" is missing.`);
          }
        }
      };
    }

    return store;
  }

  private registerTag(def: TagDef): TagStore {
    const store = new TagStore();
    this.tagRegistry.push({ def, store });
    this.tagByName.set(def.name, store);
    return store;
  }

  get renderables() { return this._renderables; }

  get spatial(): SpatialIndex { return this._spatial; }

  /** Create an entity from a template, merging per-component overrides (shallow merge per component). */
  spawn(template: EntityTemplate, overrides?: Record<string, unknown>): EntityId {
    const id = this.createEntity();

    const allComponentNames = new Set<string>();
    if (template.components) {
      for (const name of Object.keys(template.components)) allComponentNames.add(name);
    }
    if (overrides) {
      for (const name of Object.keys(overrides)) allComponentNames.add(name);
    }

    // Suppress per-component validation during spawn (components arrive in arbitrary order)
    this.spawning = true;
    for (const name of allComponentNames) {
      const templateData = template.components?.[name];
      const overrideData = overrides?.[name];
      const merged = templateData && overrideData
        ? { ...(templateData as object), ...(overrideData as object) }
        : structuredClone(overrideData ?? templateData);
      const store = this.storeByName.get(name);
      if (!store)
        throw new Error(`Component "${name}" not registered`);
      store.set(id, merged);
    }
    this.spawning = false;

    // Validate requirements now that all components are present
    if (import.meta.env.DEV) {
      for (const { def, store } of this.componentRegistry) {
        if (def.requires?.length && (store as ComponentStore<unknown>).has(id)) {
          (store as ComponentStore<unknown>).onValidate?.(id);
        }
      }
    }

    if (template.tags) {
      for (const tagName of template.tags) {
        const store = this.tagByName.get(tagName);
        if (!store)
          throw new Error(`Tag "${tagName}" not registered`);
        store.add(id);
      }
    }
    return id;
  }

  toJSON(): SavedWorldData {
    const result: Record<string, unknown> = { nextId: this.nextId };
    for (const { def, store } of this.componentRegistry) {
      result[def.name] = store.toSerialized(def as ComponentDef<unknown>);
    }
    for (const { def, store } of this.tagRegistry) {
      result[def.name] = store.toSerialized();
    }
    return result as unknown as SavedWorldData;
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
    this.nextId = from.nextId;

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
