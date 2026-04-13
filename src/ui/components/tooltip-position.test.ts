import { describe, expect, it } from 'vitest';

import { computeTooltipPosition } from './tooltip-position';

describe('computeTooltipPosition', () => {
  const W = 1024;
  const H = 768;

  it('places tooltip bottom-left at top-right of cursor by default', () => {
    const pos = computeTooltipPosition(100, 200, 200, 100, W, H);
    expect(pos).toEqual({ left: 112, top: 88 });
  });

  it('flips horizontally when tooltip would overflow right edge', () => {
    const pos = computeTooltipPosition(900, 200, 200, 100, W, H);
    expect(pos.left).toBe(900 - 12 - 200);
    expect(pos.top).toBe(88);
  });

  it('flips vertically when tooltip would overflow top edge', () => {
    const pos = computeTooltipPosition(100, 50, 200, 100, W, H);
    expect(pos.left).toBe(112);
    expect(pos.top).toBe(50 + 12);
  });

  it('flips both axes when tooltip overflows both edges', () => {
    const pos = computeTooltipPosition(900, 50, 200, 100, W, H);
    expect(pos.left).toBe(900 - 12 - 200);
    expect(pos.top).toBe(50 + 12);
  });

  it('clamps to 0 when flipped position would be negative', () => {
    const pos = computeTooltipPosition(5, 5, 200, 200, 100, 100);
    // left: 5+12+200 > 100 → flip: 5-12-200 = -207 → clamp to 0
    // top: 5-12-200 = -207 < 0 → flip: 5+12 = 17 → min(17, 100-200) = -100 → clamp to 0
    expect(pos.left).toBe(0);
    expect(pos.top).toBe(0);
  });

  it('handles zero-dimension tooltip', () => {
    const pos = computeTooltipPosition(500, 400, 0, 0, W, H);
    expect(pos).toEqual({ left: 512, top: 388 });
  });

  it('handles cursor at viewport origin', () => {
    const pos = computeTooltipPosition(0, 0, 150, 80, W, H);
    // top: 0-12-80 = -92 → flip: 0+12 = 12
    expect(pos).toEqual({ left: 12, top: 12 });
  });

  it('handles cursor near bottom', () => {
    const pos = computeTooltipPosition(100, 700, 150, 80, W, H);
    // top: 700-12-80 = 608, fits (> 0)
    expect(pos.left).toBe(112);
    expect(pos.top).toBe(608);
  });
});
