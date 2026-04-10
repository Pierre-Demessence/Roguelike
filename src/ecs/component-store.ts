import type { EntityId } from './entity-id';
import { asArray, asNumber } from './validation';

export interface ComponentDef<T> {
  readonly name: string;
  readonly requires?: readonly string[];
  serialize(value: T): unknown;
  deserialize(raw: unknown, label: string): T;
}

export interface TagDef {
  readonly name: string;
}

export class ComponentStore<T> implements Iterable<[EntityId, T]> {
  private readonly map = new Map<EntityId, T>();

  onSet?: (id: EntityId, value: T) => void;
  onDelete?: (id: EntityId, oldValue: T) => void;
  onValidate?: (id: EntityId) => void;

  get size(): number { return this.map.size; }

  get(id: EntityId): T | undefined { return this.map.get(id); }

  set(id: EntityId, value: T): this {
    this.onValidate?.(id);
    if (this.onDelete) {
      const old = this.map.get(id);
      if (old !== undefined) this.onDelete(id, old);
    }
    this.map.set(id, value);
    this.onSet?.(id, value);
    return this;
  }

  has(id: EntityId): boolean { return this.map.has(id); }

  delete(id: EntityId): boolean {
    const old = this.map.get(id);
    const deleted = this.map.delete(id);
    if (deleted && old !== undefined) this.onDelete?.(id, old);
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
  }

  toSerialized(def: ComponentDef<T>): Array<[EntityId, unknown]> {
    return [...this.map.entries()].map(([id, value]) => [id, def.serialize(value)]);
  }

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

export class TagStore implements Iterable<EntityId> {
  private readonly set = new Set<EntityId>();

  get size(): number { return this.set.size; }

  add(id: EntityId): this { this.set.add(id); return this; }
  has(id: EntityId): boolean { return this.set.has(id); }
  delete(id: EntityId): boolean { return this.set.delete(id); }
  [Symbol.iterator](): SetIterator<EntityId> { return this.set[Symbol.iterator](); }
  clear(): void { this.set.clear(); }

  toSerialized(): EntityId[] {
    return [...this.set];
  }

  static fromSerialized(raw: unknown, label: string): TagStore {
    const store = new TagStore();
    const entries = asArray(raw, label);
    entries.forEach((entry, index) => {
      store.add(asNumber(entry, `${label}[${index}]`));
    });
    return store;
  }
}
