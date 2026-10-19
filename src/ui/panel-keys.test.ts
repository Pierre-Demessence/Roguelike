// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { initPanelKeys } from './panel-keys';
import { panels, resetLayout } from './panel-manager';
import { gameState, popAllScreens } from './store';

function press(key: string, init: KeyboardEventInit = {}): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { cancelable: true, key, ...init }));
}

beforeAll(() => initPanelKeys());

beforeEach(() => {
  resetLayout();
  popAllScreens();
  gameState.value = 'playing';
});

describe('panel hotkeys', () => {
  it('toggle their panel on a plain key', () => {
    const wasOpen = panels.value.character.open;

    press('c');

    expect(panels.value.character.open).toBe(!wasOpen);
  });

  it('ignore Ctrl and Meta chords such as Ctrl+C (copy)', () => {
    const wasOpen = panels.value.character.open;

    press('c', { ctrlKey: true });
    press('c', { metaKey: true });

    expect(panels.value.character.open).toBe(wasOpen);
  });
});
