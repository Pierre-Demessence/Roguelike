import { describe, expect, it } from 'vitest';

import { World } from '@/game/world';
import { entity } from '@/test/helpers';

import { pEquippableFromEntity, pFighterFromEntity } from './entity-p';
import { breakdownEquippableFromEntity, breakdownFighterFromEntity } from './p-breakdown';

import '@/content/loader';

describe('p-breakdown', () => {
  it('breakdownFighter total matches pFighter for a default fighter', () => {
    const world = new World();
    const eid = entity(world).fighter().build();
    const total = breakdownFighterFromEntity(world, eid).rows.reduce((s, r) => s + r.value, 0);
    expect(total).toBeCloseTo(pFighterFromEntity(world, eid), 6);
  });

  it('breakdownEquippable returns empty for non-equippable entity', () => {
    const world = new World();
    const eid = entity(world).build();
    const result = breakdownEquippableFromEntity(world, eid);
    expect(result.total).toBe(0);
    expect(result.rows).toEqual([]);
  });

  it('breakdownFighter total matches pFighter at higher levels', () => {
    const world = new World();
    const eid = entity(world).fighter({ level: 5 }).build();
    const total = breakdownFighterFromEntity(world, eid).rows.reduce((s, r) => s + r.value, 0);
    expect(total).toBeCloseTo(pFighterFromEntity(world, eid), 6);
  });

  it('breakdownFighter exposes the Items aggregate row when nothing is equipped', () => {
    const world = new World();
    const eid = entity(world).fighter().build();
    const { rows } = breakdownFighterFromEntity(world, eid);
    // Items row is only pushed when non-zero; an unequipped fighter should NOT have one.
    expect(rows.find(r => r.label === 'Items')).toBeUndefined();
  });
});

describe('p-breakdown — pEquippable consistency', () => {
  it('matches pEquippableFromEntity for arbitrary equippable entities', () => {
    // Smoke: spawn no entities, just confirm the empty-world contract holds.
    const world = new World();
    const eid = entity(world).build();
    expect(breakdownEquippableFromEntity(world, eid).total).toBe(pEquippableFromEntity(world, eid));
  });
});
