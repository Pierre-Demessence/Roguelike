import { describe, expect, it } from 'vitest';

import { createClickSuppressor } from './click-suppressor';

describe('createClickSuppressor', () => {
  it('swallows the click that follows being armed', () => {
    let now = 0;
    const suppressor = createClickSuppressor(300, () => now);

    suppressor.arm();
    now = 50;

    expect(suppressor.consume()).toBe(true);
  });

  it('swallows only one click', () => {
    const now = 0;
    const suppressor = createClickSuppressor(300, () => now);

    suppressor.arm();
    suppressor.consume();

    expect(suppressor.consume()).toBe(false);
  });

  it('lets a click through that never came for the armed gesture, such as after a drag-drop', () => {
    let now = 0;
    const suppressor = createClickSuppressor(300, () => now);

    suppressor.arm();
    now = 5000;

    expect(suppressor.consume()).toBe(false);
  });

  it('lets a click through when never armed', () => {
    const suppressor = createClickSuppressor(300, () => 0);

    expect(suppressor.consume()).toBe(false);
  });
});
