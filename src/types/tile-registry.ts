export type TileId = string & { __brand: 'TileId' };

export type TileEffect
  = | string
    | { effect: string; type?: string; amount?: number; [k: string]: unknown };

export interface TileDef {
  id: TileId;
  name: string;
  blocksSight: boolean;
  darkTint?: string;

  digTo?: TileId;
  flags?: string[];

  glyph: string;
  movementCost?: number;
  // Trigger slots (shape only — no executor hookup in this plan)
  onAttemptEnter?: TileEffect;

  onEnter?: TileEffect;
  onTurn?: TileEffect;
  // Tile-swap action metadata (shape only)
  opensTo?: TileId;

  passable: boolean;
  revealTo?: TileId;
  sprite: string;

  tint?: string;
}

const registry = new Map<TileId, TileDef>();

export function defineTile(def: TileDef): void {
  if (registry.has(def.id)) {
    throw new Error(`Tile "${def.id}" is already registered.`);
  }
  registry.set(def.id, def);
}

export function getTileDef(id: TileId): TileDef {
  const def = registry.get(id);
  if (!def) {
    throw new Error(`Unknown tile id: "${id}".`);
  }
  return def;
}

export function tryGetTileDef(id: TileId): TileDef | undefined {
  return registry.get(id);
}

export function isPassable(id: TileId): boolean {
  return getTileDef(id).passable;
}

export function blocksSight(id: TileId): boolean {
  return getTileDef(id).blocksSight;
}

export function getMovementCost(id: TileId): number {
  return getTileDef(id).movementCost ?? 1;
}

export function allTileDefs(): TileDef[] {
  return [...registry.values()];
}
