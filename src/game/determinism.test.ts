// @vitest-environment jsdom
import type { SaveBlob } from '@/persistence/save-load';
import type { TestGame } from '@/test/game-harness';
import type { WorldAction } from '@/types/actions';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createTestGame } from '@/test/game-harness';
import { popAllScreens, saveIndex, screenStack } from '@/ui/store';

import { World } from './world';

// The bot walks into every monster; this seed keeps it alive past the save point and into combat. Pick another if a balance change kills it first.
const SEED = 2;
const ACTIONS_BEFORE_SAVE = 40;
const ACTIONS_AFTER_SAVE = 60;

let games: TestGame[] = [];

beforeEach(() => {
  localStorage.clear();
  saveIndex.value = [];
  screenStack.value = ['main-menu'];
  games = [];
});

afterEach(() => {
  for (const g of games)
    g.game.dispose();
  popAllScreens();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function startGame(seed: number): TestGame {
  const t = createTestGame();
  games.push(t);
  t.actions.onNewGame({ name: 'Tester', classId: 'warrior', mode: 'adventure', raceId: 'human', seed });
  return t;
}

/** New games autosave in the background and log it; wait so the log is the same in both runs. */
async function settleAutoSave(t: TestGame): Promise<void> {
  const characterId = t.game.getSerializableState().characterId!;
  await vi.waitFor(() => expect(saveIndex.value.some(s => s.characterId === characterId)).toBe(true));
}

/**
 * A pure function of the game state: walk toward the nearest living monster and attack it once adjacent.
 * Two games in the same state therefore pick the same action, and a divergence shows up as a mismatch.
 */
function chooseAction(t: TestGame): WorldAction {
  const state = t.game.getSerializableState();
  const world = World.fromJSON(state.world);
  const map = t.actions.getMap()!;
  const [playerId] = [...world.players];
  const player = world.positions.get(playerId!)!;

  let target: { x: number; y: number } | undefined;
  let best = Infinity;
  for (const [id] of world.ais) {
    const pos = world.positions.get(id);
    if (!pos || world.dead.has(id))
      continue;
    const distance = Math.max(Math.abs(pos.x - player.x), Math.abs(pos.y - player.y));
    if (distance < best) {
      best = distance;
      target = pos;
    }
  }
  if (!target)
    return { type: 'wait' };

  const steps = [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dy => ({ dx, dy }))).filter(s => s.dx !== 0 || s.dy !== 0);
  const remaining = (s: { dx: number; dy: number }): number =>
    Math.max(Math.abs(target.x - (player.x + s.dx)), Math.abs(target.y - (player.y + s.dy)));
  const open = steps
    .filter(s => !map.isBlocked(player.x + s.dx, player.y + s.dy))
    .sort((a, b) => remaining(a) - remaining(b));
  const step = open[0];
  return step ? { dx: step.dx, dy: step.dy, type: 'move' } : { type: 'wait' };
}

/** Both games choose from their own state, and the test checks they chose the same thing. */
function playInLockstep(a: TestGame, b: TestGame, count: number): void {
  for (let i = 0; i < count; i++) {
    const action = chooseAction(a);
    expect(chooseAction(b), `action ${i}`).toEqual(action);
    a.actions.submitAction(action);
    b.actions.submitAction(action);
  }
}

/** The blob minus what legitimately differs between two runs: wall-clock fields, the character's random UUID and autosave notices. */
function comparable(blob: SaveBlob): unknown {
  return {
    ...blob,
    characterId: undefined,
    engine: { ...blob.engine, elapsedTime: undefined },
    savedAt: undefined,
    log: {
      ...blob.log,
      messages: blob.log.messages
        .filter(m => m.text !== 'Game auto-saved.')
        .map(({ id: _id, ...rest }) => rest),
    },
  };
}

function combatMessages(blob: SaveBlob): number {
  return blob.log.messages.filter(m => m.category === 'combat').length;
}

describe('run determinism', () => {
  it('replays the same run from the same seed and actions', async () => {
    const a = startGame(SEED);
    const b = startGame(SEED);
    await Promise.all([settleAutoSave(a), settleAutoSave(b)]);
    expect(comparable(a.game.getSerializableState())).toEqual(comparable(b.game.getSerializableState()));

    playInLockstep(a, b, ACTIONS_BEFORE_SAVE + ACTIONS_AFTER_SAVE);

    const finalA = a.game.getSerializableState();
    expect(combatMessages(finalA), 'the seed must reach combat, or the rolls are not under test').toBeGreaterThan(0);
    expect(comparable(finalA)).toEqual(comparable(b.game.getSerializableState()));
  });

  it('rolls the same outcomes after a save and load as the run that was never saved', async () => {
    const a = startGame(SEED);
    await settleAutoSave(a);
    for (let i = 0; i < ACTIONS_BEFORE_SAVE; i++)
      a.actions.submitAction(chooseAction(a));

    const loaded = createTestGame();
    games.push(loaded);
    loaded.game.loadFromState(structuredClone(a.game.getSerializableState()));
    const combatBefore = combatMessages(a.game.getSerializableState());

    playInLockstep(a, loaded, ACTIONS_AFTER_SAVE);

    const finalA = a.game.getSerializableState();
    expect(combatMessages(finalA), 'combat must happen after the load').toBeGreaterThan(combatBefore);
    expect(comparable(finalA)).toEqual(comparable(loaded.game.getSerializableState()));
  });

  it('plays a different run from a different seed', async () => {
    const a = startGame(SEED);
    const b = startGame(SEED + 1);
    await Promise.all([settleAutoSave(a), settleAutoSave(b)]);

    expect(comparable(a.game.getSerializableState())).not.toEqual(comparable(b.game.getSerializableState()));
  });
});
