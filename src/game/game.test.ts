// @vitest-environment jsdom
import type { TestGame } from '@/test/game-harness';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { storage } from '@/persistence/storage-provider';
import { createTestGame, pressKey } from '@/test/game-harness';
import { autoPathOverlay, gameState, popAllScreens, saveIndex, screenStack } from '@/ui/store';

let t: TestGame;

beforeEach(() => {
  localStorage.clear();
  saveIndex.value = [];
  screenStack.value = ['main-menu'];
  t = createTestGame();
  t.actions.onNewGame({ name: 'Tester', classId: 'warrior', mode: 'adventure', raceId: 'human' });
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

/** Starts an auto-path to some reachable tile a few cells away. */
function startAutoPath(): void {
  const pos = t.actions.getPlayerPosition()!;
  for (let dy = -6; dy <= 6; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= 3 && t.actions.requestAutoPath(pos.x + dx, pos.y + dy))
        return;
    }
  }
  throw new Error('Test setup: no reachable tile for an auto-path');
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
