import type { EntityId } from './entity-id';
import { asArray, asNumber } from './validation';

/** Schema definition for a component type — handles serialization and optional dependency declarations. */
export interface ComponentDef<T> {
  readonly name: string;
  /** Other component names that must be present on the same entity. */
  readonly requires?: readonly string[];
  serialize(value: T): unknown;
  deserialize(raw: unknown, label: string): T;
}

/** Schema definition for a boolean tag (presence/absence, no associated data). */
export interface TagDef {
  readonly name: string;
}

/**
 * Map from EntityId to component data, with dirty-tracking and lifecycle callbacks.
 * Hooks (`onSet`, `onDelete`) are used by World to keep the SpatialIndex in sync.
 */
export class ComponentStore<T> implements Iterable<[EntityId, T]> {
  private readonly map = new Map<EntityId, T>();
  private readonly dirty = new Set<EntityId>();

  /** Called after a value is inserted or replaced. */
  onSet?: (id: EntityId, value: T) => void;
  /** Called when a value is removed (including replacement via `set()`). */
  onDelete?: (id: EntityId, oldValue: T) => void;
  /** Called before `set()` commits — used for dependency validation. */
  onValidate?: (id: EntityId) => void;

  get size(): number { return this.map.size; }
  isDirty(id: EntityId): boolean { return this.dirty.has(id); }
  hasChanges(): boolean { return this.dirty.size > 0; }
  clearDirty(): void { this.dirty.clear(); }
  markDirty(id: EntityId): void { this.dirty.add(id); }

  get(id: EntityId): T | undefined { return this.map.get(id); }

  /** Insert or replace a component value. Fires onValidate → onDelete (if replacing) → onSet. */
  set(id: EntityId, value: T): this {
    this.onValidate?.(id);
    if (this.onDelete) {
      const old = this.map.get(id);
      if (old !== undefined) this.onDelete(id, old);
    }
    this.map.set(id, value);
    this.dirty.add(id);
    this.onSet?.(id, value);
    return this;
  }

  has(id: EntityId): boolean { return this.map.has(id); }

  delete(id: EntityId): boolean {
    const old = this.map.get(id);
    const deleted = this.map.delete(id);
    if (deleted) {
      this.dirty.add(id);
      if (old !== undefined) this.onDelete?.(id, old);
    }
    return deleted;
  }

  keys(): MapIterator<EntityId> { return this.map.keys(); }
  entries(): MapIterator<[EntityId, T]> { return this.map.entries(); }
  [Symbol.iterator](): MapIterator<[EntityId, T]> { return this.map[Symbol.iterator](); }

  clear(): void {
    if (this.onDelete) {
      for (const [id, value] of this.map) this.onDelete(id, value);
    }
    this.map.clear();
    this.dirty.clear();
  }

  /** Serialize all entries as `[id, serializedValue]` tuples for persistence. */
  toSerialized(def: ComponentDef<T>): Array<[EntityId, unknown]> {
    return [...this.map.entries()].map(([id, value]) => [id, def.serialize(value)]);
  }

  /** Reconstruct a store from serialized `[id, value]` tuples. */
  static fromSerialized<T>(
    raw: unknown,
    label: string,
    def: ComponentDef<T>,
  ): ComponentStore<T> {
    const store = new ComponentStore<T>();
    const entries = asArray(raw, label);

    entries.forEach((entry, index) => {
      const tuple = asArray(entry, `${label}[${index}]`);
      if (tuple.length !== 2) {
        throw new Error(`${label}[${index}] must contain an id and value.`);
      }
      const id = asNumber(tuple[0], `${label}[${index}].id`);
      store.set(id, def.deserialize(tuple[1], `${label}[${index}].value`));
    });

    return store;
  }
}

/** Boolean-only store — tracks entity presence without associated data. Supports dirty-tracking. */
export class TagStore implements Iterable<EntityId> {
  private readonly set = new Set<EntityId>();
  private readonly dirty = new Set<EntityId>();

  get size(): number { return this.set.size; }
  isDirty(id: EntityId): boolean { return this.dirty.has(id); }
  hasChanges(): boolean { return this.dirty.size > 0; }
  clearDirty(): void { this.dirty.clear(); }

  add(id: EntityId): this { this.set.add(id); this.dirty.add(id); return this; }
  has(id: EntityId): boolean { return this.set.has(id); }
  delete(id: EntityId): boolean { const ok = this.set.delete(id); if (ok) this.dirty.add(id); return ok; }
  [Symbol.iterator](): SetIterator<EntityId> { return this.set[Symbol.iterator](); }
  clear(): void { this.set.clear(); this.dirty.clear(); }

  /** Serialize as an array of entity IDs for persistence. */
  toSerialized(): EntityId[] {
    return [...this.set];
  }

  /** Reconstruct a tag store from a serialized array of entity IDs. */
  static fromSerialized(raw: unknown, label: string): TagStore {
    const store = new TagStore();
    const entries = asArray(raw, label);
    entries.forEach((entry, index) => {
      store.add(asNumber(entry, `${label}[${index}]`));
    });
    return store;
  }
}
