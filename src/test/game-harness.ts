import type { EngineActions } from '@/ui/UIContext';

import { vi } from 'vitest';

import { Game } from '@/game/game';

/** A 2D context that accepts every call and property write, so renderers run without a real canvas. */
function createFakeContext(): CanvasRenderingContext2D {
  const props: Record<string | symbol, unknown> = {};
  return new Proxy(props, {
    get: (target, key) => {
      if (key in target)
        return target[key];
      if (key === 'measureText')
        return () => ({ width: 9 });
      return () => undefined;
    },
    set: (target, key, value) => {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

export interface TestGame {
  actions: EngineActions;
  canvas: HTMLCanvasElement;
  game: Game;
}

/**
 * Builds a real `Game` on a jsdom page. Test files using it need the
 * `@vitest-environment jsdom` docblock. jsdom has no canvas, so the 2D context
 * is faked and `fetch` (the sprite pack probe) is made to fail quietly.
 */
export function createTestGame(): TestGame {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(createFakeContext as never);
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('no network in tests')));
  vi.spyOn(console, 'warn').mockImplementation(() => {});

  const canvas = document.createElement('canvas');
  const game = new Game(canvas);
  return { actions: game.getActions(), canvas, game };
}

export function pressKey(key: string, init: KeyboardEventInit = {}): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...init }));
}
