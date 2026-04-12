import { describe, expect, it } from 'vitest';

import { AIDef } from '@/components/ai';

describe('aI serialization', () => {
  it('round-trips canMove and canAttack flags', () => {
    const ai = { canAttack: false, canMove: false, type: 'basic' as const };
    const serialized = AIDef.serialize(ai);
    const deserialized = AIDef.deserialize(serialized, 'test');
    expect(deserialized.canMove).toBe(false);
    expect(deserialized.canAttack).toBe(false);
  });

  it('omits flags when undefined (backward compat)', () => {
    const ai = { type: 'basic' as const };
    const serialized = AIDef.serialize(ai);
    const deserialized = AIDef.deserialize(serialized, 'test');
    expect(deserialized.canMove).toBeUndefined();
    expect(deserialized.canAttack).toBeUndefined();
  });

  it('treats old saves without flags as undefined', () => {
    const oldSave = { type: 'basic' };
    const deserialized = AIDef.deserialize(oldSave, 'test');
    expect(deserialized.canMove).toBeUndefined();
    expect(deserialized.canAttack).toBeUndefined();
  });

  it('deserializes canMove: true as undefined (only false is stored)', () => {
    const data = { canAttack: true, canMove: true, type: 'basic' };
    const deserialized = AIDef.deserialize(data, 'test');
    expect(deserialized.canMove).toBeUndefined();
    expect(deserialized.canAttack).toBeUndefined();
  });
});
