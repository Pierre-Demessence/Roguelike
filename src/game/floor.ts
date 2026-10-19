import type { EntityId, Position } from '@/components';
import type { GameMap } from '@/map/game-map';
import type { Theme } from '@/map/generation/theme';

import { makeVision } from '@/components/vision';
import { DEFAULT_FLOOR_SCHEDULE } from '@/content/floor-schedule';
import { generateDungeon } from '@/map/game-map';
import { selectThemeForFloor } from '@/map/generation/floor-schedule';
import { getTheme } from '@/map/generation/theme-registry';
import { floorSeed } from '@/mechanics/seed';

import { World } from './world';

import '@/content/loader';

export interface CarriedPlayer {
  from: World;
  playerId: EntityId;
}

export interface Floor {
  map: GameMap;
  spawn: Position;
  theme: Theme;
  world: World;
}

/** Generates `level` into a fresh World. Throws if generation fails; `carried.from` is never modified. */
export function buildFloor(level: number, worldSeed: number, carried?: CarriedPlayer): Floor {
  const { themeId } = selectThemeForFloor(DEFAULT_FLOOR_SCHEDULE, level);
  const theme = getTheme(themeId);

  const world = new World();
  if (carried) {
    // Claiming the carried ids first keeps population from allocating them, and dropping the
    // old floor's coordinates keeps them from blocking or attracting population on the new map.
    world.transferPlayer(carried.playerId, carried.from);
    world.positions.delete(carried.playerId);
  }
  world.ensureCameraEntity();

  const generated = generateDungeon(theme, level, floorSeed(worldSeed, level), world);
  const spawn: Position = { x: generated.spawn.x, y: generated.spawn.y };

  if (carried) {
    world.positions.set(carried.playerId, { ...spawn });
    world.visions.set(carried.playerId, makeVision(generated.map.width, generated.map.height));
  }

  return { map: generated.map, spawn, theme, world };
}
