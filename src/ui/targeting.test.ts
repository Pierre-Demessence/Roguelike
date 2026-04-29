import type { TargetingConfig } from '@/types/targeting';
import type { TileId } from '@/types/tile';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTestMap } from '@/test/helpers';
import { targetingAoETiles, targetingState, targetingTrajectory } from '@/ui/store';

import { cancelTargeting, confirmTarget, enterTargetingMode, updateTargetingHover, validateTarget } from './targeting';

function makeConfig(overrides: Partial<TargetingConfig> = {}): TargetingConfig {
  return {
    label: 'Test',
    mode: 'test',
    onCancel: vi.fn(),
    onConfirm: vi.fn(),
    ...overrides,
  };
}

afterEach(() => {
  targetingState.value = null;
  targetingTrajectory.value = [];
  targetingAoETiles.value = [];
});

describe('enterTargetingMode', () => {
  it('sets the targeting state signal', () => {
    const config = makeConfig();
    enterTargetingMode(config);
    expect(targetingState.peek()).toBe(config);
  });

  it('clears trajectory and AoE signals', () => {
    targetingTrajectory.value = [{ x: 1, y: 1 }];
    targetingAoETiles.value = [{ x: 2, y: 2 }];
    enterTargetingMode(makeConfig());
    expect(targetingTrajectory.peek()).toEqual([]);
    expect(targetingAoETiles.peek()).toEqual([]);
  });
});

describe('cancelTargeting', () => {
  it('calls onCancel and clears signals', () => {
    const config = makeConfig();
    enterTargetingMode(config);
    cancelTargeting();
    expect(config.onCancel).toHaveBeenCalledOnce();
    expect(targetingState.peek()).toBeNull();
  });

  it('does nothing if not in targeting mode', () => {
    cancelTargeting();
    expect(targetingState.peek()).toBeNull();
  });
});

describe('validateTarget', () => {
  it('returns invalid when out of bounds', () => {
    const map = createTestMap(10, 10);
    enterTargetingMode(makeConfig());
    expect(validateTarget(15, 15, map)).toEqual({ reason: 'Out of bounds', valid: false });
  });

  it('returns valid for a tile in range', () => {
    const map = createTestMap(20, 20);
    enterTargetingMode(makeConfig({ maxRange: 10, origin: { x: 5, y: 5 } }));
    expect(validateTarget(8, 8, map).valid).toBe(true);
  });

  it('returns invalid when too far', () => {
    const map = createTestMap(20, 20);
    enterTargetingMode(makeConfig({ maxRange: 2, origin: { x: 5, y: 5 } }));
    expect(validateTarget(15, 15, map)).toEqual({ reason: 'Too far', valid: false });
  });

  it('returns invalid when too close', () => {
    const map = createTestMap(20, 20);
    enterTargetingMode(makeConfig({ minRange: 3, origin: { x: 5, y: 5 } }));
    expect(validateTarget(5, 5, map)).toEqual({ reason: 'Too close', valid: false });
  });

  it('returns invalid when LOS is blocked', () => {
    const map = createTestMap(20, 20);
    map.setTile(7, 5, 'basalt_wall' as TileId);
    enterTargetingMode(makeConfig({ origin: { x: 5, y: 5 }, requiresLOS: true }));
    expect(validateTarget(10, 5, map)).toEqual({ reason: 'No line of sight', valid: false });
  });

  it('runs custom validate function', () => {
    const map = createTestMap(20, 20);
    enterTargetingMode(makeConfig({
      validate: (x, _y) => x > 10
        ? { reason: 'Custom fail', valid: false }
        : { valid: true },
    }));
    expect(validateTarget(12, 5, map)).toEqual({ reason: 'Custom fail', valid: false });
    expect(validateTarget(5, 5, map).valid).toBe(true);
  });

  it('checks range before LOS before custom', () => {
    const map = createTestMap(20, 20);
    map.setTile(7, 5, 'basalt_wall' as TileId);
    const customValidate = vi.fn(() => ({ valid: true }));
    enterTargetingMode(makeConfig({
      maxRange: 2,
      origin: { x: 5, y: 5 },
      requiresLOS: true,
      validate: customValidate,
    }));
    // Out of range — should not even check LOS or custom
    const result = validateTarget(15, 5, map);
    expect(result.reason).toBe('Too far');
    expect(customValidate).not.toHaveBeenCalled();
  });
});

describe('confirmTarget', () => {
  it('calls onConfirm with target and affected tiles for valid target', () => {
    const map = createTestMap(20, 20);
    const config = makeConfig({ maxRange: 10, origin: { x: 5, y: 5 } });
    enterTargetingMode(config);
    confirmTarget(8, 8, map);
    expect(config.onConfirm).toHaveBeenCalledWith(
      { x: 8, y: 8 },
      [{ x: 8, y: 8 }],
    );
    expect(targetingState.peek()).toBeNull();
  });

  it('does nothing for invalid target', () => {
    const map = createTestMap(20, 20);
    const config = makeConfig({ maxRange: 2, origin: { x: 5, y: 5 } });
    enterTargetingMode(config);
    confirmTarget(15, 15, map);
    expect(config.onConfirm).not.toHaveBeenCalled();
    expect(targetingState.peek()).toBe(config);
  });

  it('computes AoE tiles for radius shape', () => {
    const map = createTestMap(20, 20);
    const config = makeConfig({
      aoeShape: { radius: 1, type: 'radius' },
      maxRange: 10,
      origin: { x: 5, y: 5 },
    });
    enterTargetingMode(config);
    confirmTarget(10, 10, map);
    const affected = (config.onConfirm as ReturnType<typeof vi.fn>).mock.calls[0][1];
    expect(affected.length).toBeGreaterThan(1);
  });
});

describe('updateTargetingHover', () => {
  it('updates trajectory signal when showTrajectory is true', () => {
    const map = createTestMap(20, 20);
    enterTargetingMode(makeConfig({ origin: { x: 0, y: 0 }, showTrajectory: true }));
    updateTargetingHover(5, 0, map);
    expect(targetingTrajectory.peek().length).toBeGreaterThan(0);
  });

  it('updates AoE signal when shape is set', () => {
    const map = createTestMap(20, 20);
    enterTargetingMode(makeConfig({
      aoeShape: { radius: 2, type: 'radius' },
      origin: { x: 5, y: 5 },
    }));
    updateTargetingHover(10, 10, map);
    expect(targetingAoETiles.peek().length).toBeGreaterThan(0);
  });

  it('clears trajectory when origin is not set', () => {
    const map = createTestMap(20, 20);
    enterTargetingMode(makeConfig());
    updateTargetingHover(5, 5, map);
    expect(targetingTrajectory.peek()).toEqual([]);
  });
});
