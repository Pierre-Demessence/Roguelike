import type { EntityId } from './entity-id';

function key(x: number, y: number): string {
  return `${x},${y}`;
}

export class SpatialIndex {
  private cells = new Map<string, Set<EntityId>>();

  add(id: EntityId, x: number, y: number): void {
    const k = key(x, y);
    let set = this.cells.get(k);
    if (!set) {
      set = new Set();
      this.cells.set(k, set);
    }
    set.add(id);
  }

  remove(id: EntityId, x: number, y: number): void {
    const k = key(x, y);
    const set = this.cells.get(k);
    if (!set) return;
    set.delete(id);
    if (set.size === 0) this.cells.delete(k);
  }

  move(id: EntityId, oldX: number, oldY: number, newX: number, newY: number): void {
    const oldK = key(oldX, oldY);
    const newK = key(newX, newY);
    if (oldK === newK) return;
    this.remove(id, oldX, oldY);
    this.add(id, newX, newY);
  }

  getAt(x: number, y: number): ReadonlySet<EntityId> | undefined {
    return this.cells.get(key(x, y));
  }

  getInRect(x1: number, y1: number, x2: number, y2: number): EntityId[] {
    const result: EntityId[] = [];
    for (let y = y1; y <= y2; y++) {
      for (let x = x1; x <= x2; x++) {
        const set = this.cells.get(key(x, y));
        if (set) {
          for (const id of set) result.push(id);
        }
      }
    }
    return result;
  }

  clear(): void {
    this.cells.clear();
  }
}
