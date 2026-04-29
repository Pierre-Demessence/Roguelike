import { describe, expect, it } from 'vitest';

import { evaluateScalable } from './scalable';

describe('evaluateScalable', () => {
  it('returns plain numbers as-is', () => {
    expect(evaluateScalable(42, 5)).toBe(42);
  });

  it('evaluates base + perDepth * depth', () => {
    expect(evaluateScalable({ base: 6, perDepth: 0.5 }, 0)).toBe(6);
    expect(evaluateScalable({ base: 6, perDepth: 0.5 }, 4)).toBe(8);
    expect(evaluateScalable({ base: 6, perDepth: 2 }, 5)).toBe(16);
  });

  it('clamps at max', () => {
    expect(evaluateScalable({ base: 6, max: 10, perDepth: 1 }, 10)).toBe(10);
  });

  it('clamps at min', () => {
    expect(evaluateScalable({ base: 6, min: 3, perDepth: -1 }, 10)).toBe(3);
  });

  it('defaults perDepth to 0', () => {
    expect(evaluateScalable({ base: 6 }, 100)).toBe(6);
  });
});
