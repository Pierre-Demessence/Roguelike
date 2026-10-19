import type { RandomFn } from '@pierre/ecs/modules/rng';

import type { EntityId } from '@/components';
import type { TurnHarness } from '@/test/helpers';
import type { TurnContext } from '@/types';
import type { GameEvent } from '@/types/events';
import type { TileId } from '@/types/tile-registry';

import { Scheduler } from '@pierre/ecs/scheduler';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { VisionDef } from '@/components';
import { DEFAULT_TIME_CONFIG } from '@/config/time';
import { killEntity } from '@/mechanics/combat';
import { aiSystem, fovSystem } from '@/systems';
import { constantRng, createTestMap, createTurnHarness, emptyEquipmentSlots, ensureVision, entity, revealAll } from '@/test/helpers';

import { TURN_SYSTEMS } from './turn-pipeline';
import { World } from './world';

const WALL = 'basalt_wall' as TileId;
const STAIRS = 'stairs_down' as TileId;

interface SetupOptions {
  /** A fixed stream for every tick, instead of the per-turn stream derived from the world seed. */
  playerAt?: [number, number];
  playerHp?: number;
  rng?: RandomFn;
  /** Tile under the player. */
  playerTile?: TileId;
  /** Cells to wall off before the harness is built. */
  walls?: Array<[number, number]>;
}

function setup(options: SetupOptions = {}) {
  const world = new World();
  world.ensureCameraEntity();
  const map = createTestMap(20, 20);
  for (const [x, y] of options.walls ?? [])
    map.setTile(x, y, WALL);
  const [px, py] = options.playerAt ?? [5, 5];
  if (options.playerTile)
    map.setTile(px, py, options.playerTile);

  const player = entity(world).at(px, py).renderable({ name: 'Hero' }).fighter({ hp: options.playerHp ?? 10 }).tagged('player', 'blocker', 'playerControlled', 'activeTurn', 'cameraTarget').build();
  world.inventories.set(player, { items: [] });
  world.equipments.set(player, { slots: emptyEquipmentSlots() });

  const harness = createTurnHarness({ map, playerId: player, rng: options.rng, world });
  return { harness, map, player, world };
}

function spawnMonster(world: World, x: number, y: number, hp = 10): EntityId {
  return entity(world).at(x, y).renderable({ name: 'Rat' }).fighter({ hp }).ai().tagged('blocker').build();
}

function posOf(world: World, id: EntityId) {
  return { ...world.positions.get(id)! };
}

/**
 * Kills the player once the systems have run, before the tick's end-of-tick handling.
 * Used where the death itself is not under test, so the case does not depend on how the AI pass kills.
 */
function killPlayerAtTickEnd(harness: TurnHarness, player: EntityId, killer: EntityId): void {
  harness.events.on('TickCompleted', () => killEntity(harness.world, harness.events, player, killer));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('turn pipeline: turn cost', () => {
  // Criterion 1
  it('a wall bump costs nothing: no AI, no regen, counters unchanged', () => {
    const { harness, map, player, world } = setup({ playerHp: 5, walls: [[6, 5]] });
    const monster = spawnMonster(world, 9, 5);
    revealAll(world, player, map, true);
    const before = posOf(world, monster);

    const outcome = harness.runTestTurn({ dx: 1, dy: 0, type: 'move' });

    expect(outcome.turnSpent).toBe(false);
    expect(harness.pipeline.turnNumber).toBe(0);
    expect(harness.pipeline.gameSeconds).toBe(0);
    expect(posOf(world, monster)).toEqual(before);
    expect(world.fighters.get(player)!.hpRegenAccum).toBe(0);
    expect(world.fighters.get(player)!.hp).toBe(5);
  });

  // Criterion 1
  it('descend off the stairs costs nothing', () => {
    const { harness, map, player, world } = setup();
    const monster = spawnMonster(world, 9, 5);
    revealAll(world, player, map, true);
    const before = posOf(world, monster);

    const outcome = harness.runTestTurn({ type: 'descend' });

    expect(outcome.turnSpent).toBe(false);
    expect(outcome.transitioned).toBe(false);
    expect(harness.pipeline.turnNumber).toBe(0);
    expect(harness.pipeline.gameSeconds).toBe(0);
    expect(posOf(world, monster)).toEqual(before);
  });

  // Criterion 2
  it('a wait advances the counters and lets the monsters act', () => {
    const { harness, map, player, world } = setup();
    const monster = spawnMonster(world, 9, 5);
    revealAll(world, player, map, true);
    const before = posOf(world, monster);

    harness.runTestTurn({ type: 'wait' });

    expect(harness.pipeline.turnNumber).toBe(1);
    expect(harness.pipeline.gameSeconds).toBe(DEFAULT_TIME_CONFIG.secondsPerTurn);
    expect(posOf(world, monster)).not.toEqual(before);
  });

  // Criterion 2
  it('a wait reports the turn as spent', () => {
    const { harness } = setup();

    const outcome = harness.runTestTurn({ type: 'wait' });

    expect(outcome.turnSpent).toBe(true);
  });

  // Criterion 3
  it('a tick with no action leaves the counters alone and the monsters idle', () => {
    const { harness, map, player, world } = setup();
    const monster = spawnMonster(world, 9, 5);
    revealAll(world, player, map, true);
    const before = posOf(world, monster);

    const outcome = harness.runTestTurn(null);

    expect(outcome.turnSpent).toBe(false);
    expect(harness.pipeline.turnNumber).toBe(0);
    expect(harness.pipeline.gameSeconds).toBe(0);
    expect(posOf(world, monster)).toEqual(before);
  });

  // Criterion 4
  it('emits TickCompleted after a rejected action', () => {
    const { harness } = setup({ walls: [[6, 5]] });
    const seen: GameEvent[] = [];
    harness.events.on('TickCompleted', event => seen.push(event));
    harness.runTestTurn({ type: 'wait' });
    seen.length = 0;

    harness.runTestTurn({ dx: 1, dy: 0, type: 'move' });

    expect(seen).toEqual([{ turnNumber: 1, turnSpent: false, type: 'TickCompleted' }]);
  });
});

describe('turn pipeline: order within a tick', () => {
  function buildScheduler() {
    const scheduler = new Scheduler<TurnContext>();
    for (const system of TURN_SYSTEMS)
      scheduler.add(system);
    return scheduler;
  }

  // Criterion 5
  it('runs PlayerAction, FOV, AI, Regen, CameraFollow, Render', () => {
    const order = buildScheduler().build().map(system => system.name);

    expect(order).toEqual(['PlayerAction', 'FOV', 'AI', 'Regen', 'CameraFollow', 'Render']);
  });

  // Criterion 6
  it('lets a monster that comes into view after the player steps act the same tick', () => {
    const { harness, map, player, world } = setup({ playerAt: [9, 5], walls: [[10, 0], [10, 1], [10, 2], [10, 3], [10, 4], [10, 5]] });
    const monster = spawnMonster(world, 12, 5);
    ensureVision(world, player, map);
    harness.runTestTurn(null);
    const vision = world.visions.get(player)!;
    expect(vision.visible[5 * map.width + 12]).toBe(0);
    const before = posOf(world, monster);

    harness.runTestTurn({ dx: 0, dy: 1, type: 'move' });

    expect(posOf(world, player)).toEqual({ x: 9, y: 6 });
    expect(world.visions.get(player)!.visible[5 * map.width + 12]).toBe(1);
    expect(posOf(world, monster)).not.toEqual(before);
  });

  // Criterion 7
  it('declares Vision access and builds without scheduler warnings', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    buildScheduler().build();

    expect(fovSystem.writes ?? []).toContain(VisionDef);
    expect(aiSystem.reads ?? []).toContain(VisionDef);
    expect(warn.mock.calls.filter(([message]) => String(message).includes('[ecs/scheduler]'))).toEqual([]);
  });
});

describe('turn pipeline: death', () => {
  // Criterion 8
  it('drops the queued descent when the player dies on the same tick', () => {
    const { harness, map, player, world } = setup({ playerHp: 1, playerTile: STAIRS });
    const monster = spawnMonster(world, 15, 15);
    revealAll(world, player, map, true);
    killPlayerAtTickEnd(harness, player, monster);
    // Control: the descent is queued during the tick, before the death is handled.
    let queuedDuringTick = false;
    harness.events.on('TickCompleted', () => {
      queuedDuringTick = harness.pipeline.transitions.hasPending();
    });

    const outcome = harness.runTestTurn({ type: 'descend' });

    expect(queuedDuringTick).toBe(true);
    expect(outcome.playerDied).toBe(true);
    expect(outcome.transitioned).toBe(false);
    expect(harness.world).toBe(world);
    expect(harness.dungeonLevel).toBe(1);
    expect(harness.pipeline.transitions.hasPending()).toBe(false);
  });

  // Criterion 11
  it('applies the descent and asks for an autosave when the player survives', () => {
    const { harness, player, world } = setup({ playerTile: STAIRS });

    const outcome = harness.runTestTurn({ type: 'descend' });

    expect(outcome).toMatchObject({ playerDied: false, saveDue: true, transitioned: true });
    expect(harness.dungeonLevel).toBe(2);
    expect(harness.world).not.toBe(world);
    expect(harness.world.dead.has(player)).toBe(false);
    expect(harness.world.positions.has(player)).toBe(true);
  });

  function setupSurroundedPlayer() {
    const { harness, map, player, world } = setup({ playerHp: 1, rng: constantRng(0.01) });
    const first = spawnMonster(world, 6, 5);
    const second = spawnMonster(world, 4, 5);
    revealAll(world, player, map, true);
    return { first, harness, player, second, world };
  }

  // Criterion 9
  it('does not throw when the player dies during the AI pass', () => {
    const { harness, player, world } = setupSurroundedPlayer();

    let outcome;
    expect(() => {
      outcome = harness.runTestTurn({ type: 'wait' });
    }).not.toThrow();

    expect(outcome).toMatchObject({ playerDied: true });
    expect(world.dead.has(player)).toBe(true);
  });

  // Criterion 9
  it('stops the AI pass once the player is dead', () => {
    const { first, harness, player, second, world } = setupSurroundedPlayer();
    const startPositions = new Map([first, second].map(id => [id, posOf(world, id)]));
    const attackerIds: EntityId[] = [];
    const movedIds: EntityId[] = [];
    harness.events.on('DamageTaken', (event) => {
      if (event.entityId === player)
        attackerIds.push(event.attackerId);
    });
    harness.events.on('EntityMoved', event => movedIds.push(event.entityId));

    harness.runTestTurn({ type: 'wait' });

    // Which monster acts first is an AI iteration detail; the other one must stay idle.
    expect(attackerIds).toHaveLength(1);
    const idle = attackerIds[0] === first ? second : first;
    expect(movedIds).not.toContain(idle);
    expect(posOf(world, idle)).toEqual(startPositions.get(idle));
  });

  // Criterion 10
  it('does not ask for an autosave when the player dies in the tick', () => {
    const { harness, map, player, world } = setup();
    const monster = spawnMonster(world, 15, 15);
    revealAll(world, player, map, true);
    harness.events.on('EntityDied', () => harness.pipeline.requestAutoSave());
    killPlayerAtTickEnd(harness, player, monster);

    const outcome = harness.runTestTurn({ type: 'wait' });

    expect(outcome).toMatchObject({ playerDied: true, saveDue: false });
  });

  // Criterion 11
  it('asks for an autosave when an autosave request lands in a tick the player survives', () => {
    const { harness, map, player, world } = setup({ rng: constantRng(0.01) });
    const monster = spawnMonster(world, 6, 5, 1);
    revealAll(world, player, map, true);
    harness.events.on('EntityDied', () => harness.pipeline.requestAutoSave());

    const outcome = harness.runTestTurn({ dx: 1, dy: 0, type: 'move' });

    expect(world.dead.has(monster)).toBe(true);
    expect(outcome).toMatchObject({ playerDied: false, saveDue: true });
  });
});
