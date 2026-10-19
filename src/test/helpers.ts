import type { EntityId } from '@/components';
import type { AI } from '@/components/ai';
import type { Fighter } from '@/components/fighter';
import type { Equipment } from '@/components/inventory';
import type { Renderable } from '@/components/renderable';
import type { Vision } from '@/components/vision';
import type { TurnOutcome } from '@/game/turn-pipeline';
import type { BaseRenderer } from '@/rendering/base-renderer';
import type { ActionType } from '@/types/actions';
import type { GameEvent } from '@/types/events';
import type { TurnContext } from '@/types/system';

import { EventBus } from '@pierre/ecs/event-bus';

import { EquipmentSlot } from '@/components/equipment';
import { RenderOrder } from '@/components/renderable';
import { makeVision } from '@/components/vision';
import { NO_ENTITY } from '@/config/constants';
import { buildFloor } from '@/game/floor';
import { TurnPipeline } from '@/game/turn-pipeline';
import { World } from '@/game/world';
import { GameMap } from '@/map/game-map';
import { MessageLog } from '@/ui/message-log';

export function createTestMap(width = 20, height = 20): GameMap {
  const map = new GameMap(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      map.setTile(x, y, 'flagstone_floor' as import('@/types/tile').TileId);
    }
  }
  return map;
}

export function createMockRenderer(): BaseRenderer {
  return { render() {} } as unknown as BaseRenderer;
}

export function createTestContext(overrides: Partial<TurnContext> = {}): TurnContext {
  const world = overrides.world ?? new World();
  const playerId = overrides.playerId ?? NO_ENTITY;
  return {
    activeEntityId: overrides.activeEntityId ?? playerId,
    dungeonLevel: overrides.dungeonLevel ?? 1,
    events: overrides.events ?? new EventBus(),
    gameState: overrides.gameState ?? 'playing',
    log: overrides.log ?? new MessageLog(),
    map: overrides.map ?? createTestMap(),
    pendingAction: overrides.pendingAction ?? null,
    playerId,
    renderer: overrides.renderer ?? createMockRenderer(),
    requestDescend: overrides.requestDescend ?? (() => {}),
    turnSpent: overrides.turnSpent ?? false,
    world,
  };
}

export function emptyEquipmentSlots(): Equipment['slots'] {
  return Object.fromEntries(Object.values(EquipmentSlot).map(slot => [slot, null])) as Equipment['slots'];
}

const DEFAULT_AI: AI = {
  type: 'basic',
};

const DEFAULT_RENDERABLE: Renderable = {
  name: 'Test Entity',
  fgColor: '#fff',
  glyph: '?',
  renderOrder: RenderOrder.Actor,
};

const DEFAULT_FIGHTER: Fighter = {
  attributes: { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 10, wil: 10 },
  blocksRemaining: 0,
  gold: 0,
  hp: 10,
  hpRegenAccum: 0,
  level: 1,
  maxHp: 10,
  maxMp: 0,
  mp: 0,
  mpRegenAccum: 0,
  raceId: 'human',
  statGrowthCarry: {},
  xp: 0,
};

export class EntityBuilder {
  private id: EntityId;
  private world: World;

  constructor(world: World) {
    this.world = world;
    this.id = world.createEntity();
  }

  ai(overrides: Partial<AI> = {}): this {
    this.world.ais.set(this.id, { ...DEFAULT_AI, ...overrides });
    return this;
  }

  at(x: number, y: number): this {
    this.world.positions.set(this.id, { x, y });
    return this;
  }

  build(): EntityId {
    return this.id;
  }

  fighter(overrides: Partial<Fighter> = {}): this {
    this.world.fighters.set(this.id, { ...DEFAULT_FIGHTER, ...overrides });
    return this;
  }

  renderable(overrides: Partial<Renderable> = {}): this {
    this.world.renderables.set(this.id, { ...DEFAULT_RENDERABLE, ...overrides });
    return this;
  }

  tagged(...tags: ('player' | 'blocker' | 'dead' | 'playerControlled' | 'activeTurn' | 'cameraTarget')[]): this {
    for (const tag of tags) {
      if (tag === 'player')
        this.world.players.add(this.id);
      else if (tag === 'blocker')
        this.world.blockers.add(this.id);
      else if (tag === 'dead')
        this.world.dead.add(this.id);
      else if (tag === 'playerControlled')
        this.world.playerControlled.add(this.id);
      else if (tag === 'activeTurn')
        this.world.activeTurn.add(this.id);
      else if (tag === 'cameraTarget')
        this.world.cameraTarget.add(this.id);
    }
    return this;
  }
}

export function entity(world: World): EntityBuilder {
  return new EntityBuilder(world);
}

/**
 * Ensure `world.visions` has a Vision for `id` sized to `map`, then return it.
 * Tests use this to seed/mutate per-perceiver fog-of-war state without driving the FOV system.
 */
export function ensureVision(world: World, id: EntityId, map: GameMap): Vision {
  if (!world.positions.has(id))
    world.positions.set(id, { x: 0, y: 0 });
  let v = world.visions.get(id);
  if (!v || v.width !== map.width || v.height !== map.height) {
    v = makeVision(map.width, map.height);
    world.visions.set(id, v);
  }
  return v;
}

/** Mark a single tile as currently visible (and explored) in the perceiver's Vision. */
export function setTileVisible(world: World, id: EntityId, map: GameMap, x: number, y: number, value = true): void {
  const v = ensureVision(world, id, map);
  const idx = y * v.width + x;
  v.visible[idx] = value ? 1 : 0;
  if (value)
    v.explored[idx] = 1;
}

/** Mark a single tile as explored (without changing current visibility) in the perceiver's Vision. */
export function setTileExplored(world: World, id: EntityId, map: GameMap, x: number, y: number, value = true): void {
  const v = ensureVision(world, id, map);
  v.explored[y * v.width + x] = value ? 1 : 0;
}

/** Mark every tile in `map` as explored (and optionally visible) in the perceiver's Vision. */
export function revealAll(world: World, id: EntityId, map: GameMap, alsoVisible = false): void {
  const v = ensureVision(world, id, map);
  v.explored.fill(1);
  if (alsoVisible)
    v.visible.fill(1);
}

export interface TurnHarness {
  dungeonLevel: number;
  readonly events: EventBus<GameEvent>;
  readonly log: MessageLog;
  map: GameMap;
  readonly pipeline: TurnPipeline;
  world: World;
  runTestTurn: (action: ActionType | null) => TurnOutcome;
}

/**
 * Drives one tick through the real `TurnPipeline` (scheduler, tick runner,
 * transition queue) on a hand-built world. A descent builds a real floor and
 * swaps `world`, `map` and `dungeonLevel` on the harness, as `Game` does.
 * Combat rolls use `Math.random`; stub it with `vi.spyOn` for a sure hit or kill.
 */
export function createTurnHarness(options: { world: World; map: GameMap; playerId: EntityId; dungeonLevel?: number }): TurnHarness {
  return new RealTurnHarness(options);
}

class RealTurnHarness implements TurnHarness {
  dungeonLevel: number;
  readonly events = new EventBus<GameEvent>();
  readonly log = new MessageLog();
  map: GameMap;
  readonly pipeline: TurnPipeline;
  private readonly playerId: EntityId;
  private readonly renderer = createMockRenderer();
  runTestTurn = (action: ActionType | null): TurnOutcome => this.pipeline.run(action);

  world: World;

  constructor(options: { world: World; map: GameMap; playerId: EntityId; dungeonLevel?: number }) {
    this.dungeonLevel = options.dungeonLevel ?? 1;
    this.map = options.map;
    this.playerId = options.playerId;
    this.world = options.world;
    this.pipeline = new TurnPipeline({
      buildContext: () => this.buildContext(),
      getWorld: () => this.world,
    });
  }

  private buildContext(): TurnContext {
    return createTestContext({
      dungeonLevel: this.dungeonLevel,
      events: this.events,
      gameState: 'playing',
      log: this.log,
      map: this.map,
      playerId: this.playerId,
      renderer: this.renderer,
      world: this.world,
      requestDescend: () => this.pipeline.transitions.replace(() => this.descend()),
    });
  }

  private descend(): void {
    const floor = buildFloor(this.dungeonLevel + 1, { from: this.world, playerId: this.playerId });
    this.world = floor.world;
    this.map = floor.map;
    this.dungeonLevel++;
  }
}
