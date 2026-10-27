// @vitest-environment jsdom
import type { EventBus } from '@pierre/ecs/event-bus';

import type { EntityId } from '@/components';
import type { World } from '@/game/world';
import type { TestGame } from '@/test/game-harness';
import type { GameEvent } from '@/types/events';
import type { MessageLog } from '@/ui/message-log';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getCarryCapacity, getTotalWeight } from '@/mechanics/weight';
import { storage } from '@/persistence/storage-provider';
import { createTestGame, pressKey } from '@/test/game-harness';
import { autoPathOverlay, gameState, popAllScreens, saveIndex, screenStack } from '@/ui/store';

let t: TestGame;

/** Fixed so the generated floor, and with it every auto-path target, is the same on every run. */
const TEST_SEED = 1;

beforeEach(() => {
  localStorage.clear();
  saveIndex.value = [];
  screenStack.value = ['main-menu'];
  t = createTestGame();
  t.actions.onNewGame({ name: 'Tester', classId: 'warrior', mode: 'adventure', raceId: 'human', seed: TEST_SEED });
});

afterEach(() => {
  t.game.dispose();
  popAllScreens();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A direction whose neighbouring tile is free, so a move key visibly moves the player. */
function freeStep(): { dx: number; dy: number; key: string } {
  const pos = t.actions.getPlayerPosition()!;
  const map = t.actions.getMap()!;
  const options = [
    { dx: 1, dy: 0, key: 'ArrowRight' },
    { dx: -1, dy: 0, key: 'ArrowLeft' },
    { dx: 0, dy: 1, key: 'ArrowDown' },
    { dx: 0, dy: -1, key: 'ArrowUp' },
  ];
  const step = options.find(o => !map.isBlocked(pos.x + o.dx, pos.y + o.dy));
  if (!step)
    throw new Error('Test setup: the spawn has no free neighbour');
  return step;
}

/** Private `Game` state the auto-path tests need to stage an enemy, a hit or a log read. */
interface GameInternals {
  events: EventBus<GameEvent>;
  log: MessageLog;
  pipeline: { turnNumber: number };
  playerId: EntityId;
  world: World;
}

function internals(): GameInternals {
  return t.game as unknown as GameInternals;
}

/** Starts an auto-path to some reachable tile a few cells away and returns that tile. */
function startAutoPath(): { x: number; y: number } {
  const pos = t.actions.getPlayerPosition()!;
  for (let dy = -6; dy <= 6; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= 3 && t.actions.requestAutoPath(pos.x + dx, pos.y + dy))
        return { x: pos.x + dx, y: pos.y + dy };
    }
  }
  throw new Error('Test setup: no reachable tile for an auto-path');
}

/** Marks every monster dead so none can come into view and interrupt the walk. */
function removeEnemies(): void {
  const { world } = internals();
  for (const [id] of world.ais) world.dead.add(id);
}

/** Puts a monster that never attacks on a visible tile away from the player and the auto-path. */
function placeVisibleEnemy(): void {
  const { playerId, world } = internals();
  const map = t.actions.getMap()!;
  const pos = t.actions.getPlayerPosition()!;
  const vision = world.visions.get(playerId)!;
  const onPath = new Set(autoPathOverlay.value.map(n => `${n.x},${n.y}`));
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const far = Math.max(Math.abs(x - pos.x), Math.abs(y - pos.y)) >= 4;
      if (far && vision.visible[y * vision.width + x] !== 0 && !map.isBlocked(x, y) && !onPath.has(`${x},${y}`)) {
        const id = world.createEntity();
        world.positions.set(id, { x, y });
        world.ais.set(id, { canAttack: false, type: 'basic' });
        return;
      }
    }
  }
  throw new Error('Test setup: no visible free tile for an enemy');
}

/** Slot indexes the save list shows for a character. */
function savedSlots(characterId: string): number[] {
  return saveIndex.value.filter(s => s.characterId === characterId).map(s => s.index).sort();
}

/** New games autosave in the background; resolves with the character id once the list shows it. */
async function waitForAutoSave(): Promise<string> {
  const characterId = t.game.getSerializableState().characterId!;
  await vi.waitFor(() => expect(savedSlots(characterId)).toEqual([0]));
  return characterId;
}

describe('pausing from the Menu launcher', () => {
  it('stops key input from taking turns', () => {
    const step = freeStep();
    const start = { ...t.actions.getPlayerPosition()! };

    t.actions.onPause();

    expect(gameState.value).toBe('paused');
    pressKey(step.key);
    expect(t.actions.getPlayerPosition()).toEqual(start);
  });

  it('resumes taking turns after onResume', () => {
    const step = freeStep();
    const start = { ...t.actions.getPlayerPosition()! };

    t.actions.onPause();
    t.actions.onResume();

    pressKey(step.key);
    expect(t.actions.getPlayerPosition()).toEqual({ x: start.x + step.dx, y: start.y + step.dy });
  });
});

describe('modifier keys', () => {
  it('ignore a move key held with Ctrl', () => {
    const step = freeStep();
    const start = { ...t.actions.getPlayerPosition()! };

    pressKey(step.key, { ctrlKey: true });

    expect(t.actions.getPlayerPosition()).toEqual(start);
  });

  it('ignore a move key held with Alt or Meta', () => {
    const step = freeStep();
    const start = { ...t.actions.getPlayerPosition()! };

    pressKey(step.key, { altKey: true });
    pressKey(step.key, { metaKey: true });

    expect(t.actions.getPlayerPosition()).toEqual(start);
  });

  it('still move on a plain or Shift-held key', () => {
    const step = freeStep();
    const start = { ...t.actions.getPlayerPosition()! };

    pressKey(step.key, { shiftKey: true });

    expect(t.actions.getPlayerPosition()).toEqual({ x: start.x + step.dx, y: start.y + step.dy });
  });

  it('keep an auto-path running when only a modifier key is pressed', () => {
    startAutoPath();
    expect(autoPathOverlay.value.length).toBeGreaterThan(0);

    pressKey('Shift', { shiftKey: true });
    pressKey('Control', { ctrlKey: true });

    expect(autoPathOverlay.value.length).toBeGreaterThan(0);
  });

  it('still cancel an auto-path on a real key', () => {
    startAutoPath();

    pressKey('.');

    expect(autoPathOverlay.value).toHaveLength(0);
  });
});

describe('auto-path', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('takes one step every 80 ms, then ends on the target and clears the overlay', () => {
    removeEnemies();
    const start = { ...t.actions.getPlayerPosition()! };
    const target = startAutoPath();
    const length = autoPathOverlay.value.length;

    vi.advanceTimersByTime(79);
    expect(t.actions.getPlayerPosition()).toEqual(start);

    vi.advanceTimersByTime(1);
    expect(autoPathOverlay.value).toHaveLength(length - 1);
    expect(t.actions.getPlayerPosition()).not.toEqual(start);

    vi.advanceTimersByTime(80 * length);
    expect(t.actions.getPlayerPosition()).toEqual(target);
    expect(autoPathOverlay.value).toHaveLength(0);
  });

  it('stops on a keypress and takes no further step', () => {
    removeEnemies();
    startAutoPath();
    vi.advanceTimersByTime(80);
    const afterStep = { ...t.actions.getPlayerPosition()! };

    pressKey('.');
    vi.advanceTimersByTime(80 * 20);

    expect(autoPathOverlay.value).toHaveLength(0);
    expect(t.actions.getPlayerPosition()).toEqual(afterStep);
  });

  it('stops when the player takes damage and takes no further step', () => {
    removeEnemies();
    startAutoPath();
    vi.advanceTimersByTime(80);
    const afterStep = { ...t.actions.getPlayerPosition()! };

    const { events, playerId } = internals();
    events.emit({
      amount: 1,
      attackerId: playerId,
      attackerName: 'Rat',
      blockBypassed: false,
      blocked: false,
      blockReduction: 0,
      critMultiplier: 1,
      defenderName: 'Tester',
      effectiveArmor: 0,
      entityId: playerId,
      hitChance: 100,
      isCrit: false,
      isPlayerAttacker: false,
      negatedBy: null,
      newHp: 1,
      preCritDamage: 1,
      rawDamage: 1,
      totalArmor: 0,
      type: 'DamageTaken',
      weaponName: '',
    });
    events.flush();
    vi.advanceTimersByTime(80 * 20);

    expect(autoPathOverlay.value).toHaveLength(0);
    expect(t.actions.getPlayerPosition()).toEqual(afterStep);
  });

  it('moves one step then stops while an enemy is in view', () => {
    removeEnemies();
    const start = { ...t.actions.getPlayerPosition()! };
    startAutoPath();
    placeVisibleEnemy();

    vi.advanceTimersByTime(80 * 20);

    const end = t.actions.getPlayerPosition()!;
    expect(Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y))).toBe(1);
    expect(autoPathOverlay.value).toHaveLength(0);
  });

  it('logs "No path to that tile." and leaves no overlay for an unreachable tile', () => {
    const map = t.actions.getMap()!;
    let wall: { x: number; y: number } | undefined;
    for (let y = 0; y < map.height && !wall; y++) {
      for (let x = 0; x < map.width && !wall; x++) {
        if (map.isBlocked(x, y))
          wall = { x, y };
      }
    }
    if (!wall)
      throw new Error('Test setup: the floor has no wall');

    expect(t.actions.requestAutoPath(wall.x, wall.y)).toBe(false);

    expect(autoPathOverlay.value).toHaveLength(0);
    expect(internals().log.getRecent(1)[0].text).toBe('No path to that tile.');
  });
});

/** Emits a hit on the player, as an enemy attack would. */
function damagePlayer(): void {
  const { events, playerId } = internals();
  events.emit({
    amount: 1,
    attackerId: playerId,
    attackerName: 'Rat',
    blockBypassed: false,
    blocked: false,
    blockReduction: 0,
    critMultiplier: 1,
    defenderName: 'Tester',
    effectiveArmor: 0,
    entityId: playerId,
    hitChance: 100,
    isCrit: false,
    isPlayerAttacker: false,
    negatedBy: null,
    newHp: 1,
    preCritDamage: 1,
    rawDamage: 1,
    totalArmor: 0,
    type: 'DamageTaken',
    weaponName: '',
  });
  events.flush();
}

function lastLogText(): string {
  return internals().log.getRecent(1)[0].text;
}

/** A free, currently visible tile 2 to 5 steps from the player, so explore reaches it before moving on. */
function visibleFreeTile(): { x: number; y: number } {
  const { playerId, world } = internals();
  const map = t.actions.getMap()!;
  const pos = t.actions.getPlayerPosition()!;
  const vision = world.visions.get(playerId)!;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const dist = Math.max(Math.abs(x - pos.x), Math.abs(y - pos.y));
      if (dist >= 2 && dist <= 5 && vision.visible[y * vision.width + x] !== 0 && !map.isBlocked(x, y) && !world.isOccupied(x, y))
        return { x, y };
    }
  }
  throw new Error('Test setup: no visible free tile near the player');
}

/** Lays an item on the floor and returns its id and tile. */
function placeGroundItem(name: string, weight: number): { id: EntityId; x: number; y: number } {
  const { world } = internals();
  const tile = visibleFreeTile();
  const id = world.createEntity();
  world.positions.set(id, tile);
  world.renderables.set(id, { name, fgColor: '#fff', glyph: '!', renderOrder: 1 });
  world.itemInfos.set(id, { category: 'consumable', weight });
  return { id, ...tile };
}

function placeGroundGold(amount: number): { id: EntityId; x: number; y: number } {
  const { world } = internals();
  const tile = visibleFreeTile();
  const id = world.createEntity();
  world.positions.set(id, tile);
  world.renderables.set(id, { name: 'Gold', fgColor: '#ff0', glyph: '$', renderOrder: 1 });
  world.goldDrops.set(id, { amount });
  return { id, ...tile };
}

function carriedItems(): EntityId[] {
  const { playerId, world } = internals();
  return world.inventories.get(playerId)!.items;
}

function logTexts(): string[] {
  return internals().log.getRecent(500).map(m => m.text);
}

/** Runs timer ticks until the condition holds or the walk ends. */
function tickUntil(done: () => boolean, maxTicks = 2000): void {
  for (let i = 0; i < maxTicks && !done(); i++)
    vi.advanceTimersByTime(80);
}

describe('explore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts on `o`, shows the path overlay and takes one step every 80 ms', () => {
    removeEnemies();
    const start = { ...t.actions.getPlayerPosition()! };

    pressKey('o');

    expect(autoPathOverlay.value.length).toBeGreaterThan(0);
    vi.advanceTimersByTime(79);
    expect(t.actions.getPlayerPosition()).toEqual(start);
    vi.advanceTimersByTime(1);
    expect(t.actions.getPlayerPosition()).not.toEqual(start);
    expect(autoPathOverlay.value.length).toBeGreaterThan(0);
  });

  it('keeps going past the first target until nothing is left, then says so', () => {
    removeEnemies();
    const vision = internals().world.visions.get(internals().playerId)!;
    const exploredBefore = vision.explored.reduce((n, v) => n + v, 0);

    pressKey('o');
    for (let i = 0; i < 20000 && autoPathOverlay.value.length > 0; i++)
      vi.advanceTimersByTime(80);

    expect(autoPathOverlay.value).toHaveLength(0);
    expect(lastLogText()).toBe('Nothing left to explore.');
    expect(vision.explored.reduce((n, v) => n + v, 0)).toBeGreaterThan(exploredBefore);
  });

  it('refuses with an enemy in view: no turn, no overlay, a log line', () => {
    removeEnemies();
    placeVisibleEnemy();
    const start = { ...t.actions.getPlayerPosition()! };
    const turn = internals().pipeline.turnNumber;

    pressKey('o');
    vi.advanceTimersByTime(80 * 5);

    expect(lastLogText()).toBe('Cannot explore: an enemy is in view.');
    expect(autoPathOverlay.value).toHaveLength(0);
    expect(t.actions.getPlayerPosition()).toEqual(start);
    expect(internals().pipeline.turnNumber).toBe(turn);
  });

  it('stops on a keypress and starts no further segment', () => {
    removeEnemies();
    pressKey('o');
    vi.advanceTimersByTime(80);
    const afterStep = { ...t.actions.getPlayerPosition()! };

    pressKey('Shift', { shiftKey: true });
    expect(autoPathOverlay.value.length).toBeGreaterThan(0);
    pressKey('.');
    vi.advanceTimersByTime(80 * 50);

    expect(autoPathOverlay.value).toHaveLength(0);
    expect(t.actions.getPlayerPosition()).toEqual(afterStep);
  });

  it('stops when the player takes damage and starts no further segment', () => {
    removeEnemies();
    pressKey('o');
    vi.advanceTimersByTime(80);
    const afterStep = { ...t.actions.getPlayerPosition()! };

    damagePlayer();
    vi.advanceTimersByTime(80 * 50);

    expect(autoPathOverlay.value).toHaveLength(0);
    expect(t.actions.getPlayerPosition()).toEqual(afterStep);
  });

  it('stops when an enemy comes into view', () => {
    removeEnemies();
    pressKey('o');
    vi.advanceTimersByTime(80);
    const start = { ...t.actions.getPlayerPosition()! };
    placeVisibleEnemy();

    vi.advanceTimersByTime(80 * 50);

    const end = t.actions.getPlayerPosition()!;
    expect(Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y))).toBe(1);
    expect(autoPathOverlay.value).toHaveLength(0);
  });

  describe('loot', () => {
    it('walks to a fitting item before any frontier, picks it up and keeps exploring', () => {
      removeEnemies();
      const item = placeGroundItem('Potion', 1);

      pressKey('o');
      expect(autoPathOverlay.value.at(-1)).toEqual({ x: item.x, y: item.y });
      tickUntil(() => carriedItems().includes(item.id));

      expect(carriedItems()).toContain(item.id);
      expect(internals().world.positions.has(item.id)).toBe(false);
      expect(autoPathOverlay.value.length).toBeGreaterThan(0);
    });

    it('takes gold', () => {
      removeEnemies();
      const { playerId, world } = internals();
      const goldBefore = world.fighters.get(playerId)!.gold;
      const gold = placeGroundGold(7);

      pressKey('o');
      tickUntil(() => !world.goldDrops.has(gold.id));

      expect(world.fighters.get(playerId)!.gold).toBe(goldBefore + 7);
    });

    it('leaves an item that would burden the player, logs it once and keeps exploring', () => {
      removeEnemies();
      const { playerId, world } = internals();
      const room = getCarryCapacity(world, playerId) - getTotalWeight(world, playerId);
      const boulder = placeGroundItem('Boulder', room + 1);

      pressKey('o');
      expect(autoPathOverlay.value.length).toBeGreaterThan(0);
      tickUntil(() => autoPathOverlay.value.length === 0);
      pressKey('o');
      tickUntil(() => autoPathOverlay.value.length === 0);

      expect(carriedItems()).not.toContain(boulder.id);
      expect(world.positions.get(boulder.id)).toEqual({ x: boulder.x, y: boulder.y });
      expect(logTexts().filter(text => text === 'You leave the Boulder: too heavy.')).toHaveLength(1);
    });

    it('takes an item that exactly fills the remaining capacity', () => {
      removeEnemies();
      const { playerId, world } = internals();
      const room = getCarryCapacity(world, playerId) - getTotalWeight(world, playerId);
      const snug = placeGroundItem('Snug Rock', room);

      pressKey('o');
      tickUntil(() => carriedItems().includes(snug.id));

      expect(carriedItems()).toContain(snug.id);
    });

    it('never picks back up an item the player dropped', () => {
      removeEnemies();
      const { world } = internals();
      const item = placeGroundItem('Potion', 1);
      pressKey('o');
      tickUntil(() => carriedItems().includes(item.id));
      pressKey('.');

      t.actions.submitAction({ itemIndex: carriedItems().indexOf(item.id), type: 'dropItem' });
      expect(world.positions.has(item.id)).toBe(true);
      pressKey('o');
      tickUntil(() => autoPathOverlay.value.length === 0, 20000);

      expect(carriedItems()).not.toContain(item.id);
      expect(world.positions.has(item.id)).toBe(true);
    });
  });

  it('on a fully revealed floor logs "Nothing left to explore." and takes no turn', () => {
    removeEnemies();
    internals().world.visions.get(internals().playerId)!.explored.fill(1);
    const turn = internals().pipeline.turnNumber;

    pressKey('o');
    expect(lastLogText()).toBe('Nothing left to explore.');
    pressKey('o');
    vi.advanceTimersByTime(80 * 5);

    expect(lastLogText()).toBe('Nothing left to explore.');
    expect(autoPathOverlay.value).toHaveLength(0);
    expect(internals().pipeline.turnNumber).toBe(turn);
  });
});

describe('save, load and delete errors', () => {
  it('reject a manual save when storage is full', async () => {
    vi.spyOn(storage, 'save').mockRejectedValue(new DOMException('full', 'QuotaExceededError'));

    await expect(t.actions.onSaveToSlot(1)).rejects.toThrow(/storage is full/i);
  });

  it('reject loading a missing slot', async () => {
    await expect(t.actions.onLoadSave('missing-character', 1)).rejects.toThrow(/empty or corrupted/i);
  });

  it('reject deleting a save when storage fails, and restore the save list', async () => {
    const characterId = await waitForAutoSave();
    vi.spyOn(storage, 'delete').mockRejectedValue(new Error('disk on fire'));

    await expect(t.actions.onDeleteSave(characterId, 0)).rejects.toThrow('disk on fire');

    expect(savedSlots(characterId)).toEqual([0]);
  });

  it('reject deleting a character when storage fails, and restore the save list', async () => {
    const characterId = await waitForAutoSave();
    vi.spyOn(storage, 'delete').mockRejectedValue(new Error('disk on fire'));

    await expect(t.actions.onDeleteCharacter(characterId)).rejects.toThrow('disk on fire');

    expect(savedSlots(characterId)).toEqual([0]);
  });

  it('resolve a manual save once it is written, and list it', async () => {
    await t.actions.onSaveToSlot(1);

    expect(savedSlots(t.game.getSerializableState().characterId!)).toContain(1);
  });
});

describe('minimap canvas size', () => {
  it('matches the displayed size of the canvas, not its default buffer', () => {
    const minimap = document.createElement('canvas');
    Object.defineProperty(minimap, 'clientWidth', { value: 400 });
    Object.defineProperty(minimap, 'clientHeight', { value: 300 });

    t.actions.setMinimapCanvas(minimap);

    expect(minimap.width).toBe(400);
    expect(minimap.height).toBe(300);
  });

  it('follows the panel when it is resized', () => {
    const minimap = document.createElement('canvas');
    let width = 400;
    Object.defineProperty(minimap, 'clientWidth', { get: () => width });
    Object.defineProperty(minimap, 'clientHeight', { value: 300 });
    t.actions.setMinimapCanvas(minimap);

    width = 250;
    t.actions.resizeMinimap();

    expect(minimap.width).toBe(250);
  });
});

describe('window resize', () => {
  it('recomputes the viewport and the canvas size', () => {
    window.innerWidth = 640;
    window.innerHeight = 480;

    window.dispatchEvent(new Event('resize'));

    const camera = t.actions.getCamera();
    expect(camera.vpW).toBe(20);
    expect(camera.vpH).toBe(15);
    expect(t.canvas.width).toBe(640);
    expect(t.canvas.height).toBe(480);
  });
});
