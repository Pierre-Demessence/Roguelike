import type { EntityId } from '@/components/position';
import { asArray, asNumber } from '@/persistence/save-load';

export interface ComponentDef<T> {
  readonly name: string;
  serialize(value: T): unknown;
  deserialize(raw: unknown, label: string): T;
}

export interface TagDef {
  readonly name: string;
}

export class ComponentStore<T> implements Iterable<[EntityId, T]> {
  private readonly map = new Map<EntityId, T>();

  get size(): number { return this.map.size; }

  get(id: EntityId): T | undefined { return this.map.get(id); }
  set(id: EntityId, value: T): this { this.map.set(id, value); return this; }
  has(id: EntityId): boolean { return this.map.has(id); }
  delete(id: EntityId): boolean { return this.map.delete(id); }
  keys(): MapIterator<EntityId> { return this.map.keys(); }
  entries(): MapIterator<[EntityId, T]> { return this.map.entries(); }
  [Symbol.iterator](): MapIterator<[EntityId, T]> { return this.map[Symbol.iterator](); }
  clear(): void { this.map.clear(); }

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
