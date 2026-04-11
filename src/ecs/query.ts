import type { EntityId } from './entity-id';
import type { ComponentStore, TagStore } from './component-store';

/**
 * Fluent, iterable query over component stores with tag filtering.
 * Iterates the smallest store first for performance.
 */
export class QueryBuilder<T extends unknown[]> {
  private stores: ComponentStore<unknown>[];
  private requiredTags: TagStore[] = [];
  private excludedTags: TagStore[] = [];

  constructor(stores: ComponentStore<unknown>[]) {
    this.stores = stores;
  }

  /** Require entities to have all given tags. */
  withTag(...tags: TagStore[]): this {
    this.requiredTags.push(...tags);
    return this;
  }

  /** Exclude entities that have any of the given tags. */
  without(...tags: TagStore[]): this {
    this.excludedTags.push(...tags);
    return this;
  }

  *[Symbol.iterator](): Generator<[EntityId, ...T]> {
    if (this.stores.length === 0) return;

    let smallestIdx = 0;
    for (let i = 1; i < this.stores.length; i++) {
      if (this.stores[i].size < this.stores[smallestIdx].size) smallestIdx = i;
    }

    outer:
    for (const id of this.stores[smallestIdx].keys()) {
      const values: unknown[] = new Array(this.stores.length);
      for (let i = 0; i < this.stores.length; i++) {
        if (i === smallestIdx) {
          values[i] = this.stores[i].get(id);
          continue;
        }
        const val = this.stores[i].get(id);
        if (val === undefined) continue outer;
        values[i] = val;
      }

      for (const tag of this.requiredTags) {
        if (!tag.has(id)) continue outer;
      }
      for (const tag of this.excludedTags) {
        if (tag.has(id)) continue outer;
      }

      yield [id, ...values] as [EntityId, ...T];
    }
  }

  /** Collect all matching results into an array. */
  run(): Array<[EntityId, ...T]> {
    return [...this];
  }

  /** Return the first match, or `undefined` if none. */
  first(): [EntityId, ...T] | undefined {
    for (const result of this) return result;
    return undefined;
  }

  /** Count matching entities without allocating a results array. */
  count(): number {
    let n = 0;
    for (const _ of this) n++;
    return n;
  }
}
