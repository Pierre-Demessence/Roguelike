import { describe, expect, it } from 'vitest';

import { computeViewport } from './viewport';

describe('computeViewport', () => {
  it('covers the whole window, so the last partial cell is clipped rather than the canvas stretched', () => {
    expect(computeViewport(1000, 700, 32)).toEqual({ vpH: 22, vpW: 32 });
  });

  it('uses an exact fit when the window is a multiple of the cell size', () => {
    expect(computeViewport(640, 480, 32)).toEqual({ vpH: 15, vpW: 20 });
  });

  it('keeps a minimum of 10 cells each way', () => {
    expect(computeViewport(100, 100, 32)).toEqual({ vpH: 10, vpW: 10 });
  });

  it('caps the width at 80 cells', () => {
    expect(computeViewport(5000, 700, 32).vpW).toBe(80);
  });
});
