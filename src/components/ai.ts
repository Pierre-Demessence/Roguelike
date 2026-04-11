import type { Position } from './position';
import type { ComponentDef } from '@/ecs/component-store';

import { asNumber, asObject } from '@/ecs/validation';

import { PositionDef } from './position';

/** AI behavior state — lastKnownPlayerPos drives pursuit when the player leaves line of sight. */
export interface AI {
  lastKnownPlayerPos?: Position;
  turnsRemaining?: number;
  type: 'basic' | 'confused';
}

export const AIDef: ComponentDef<AI> = {
  name: 'ais',
  requires: ['positions', 'fighters'],
  serialize: v => structuredClone(v),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    const type = String(p.type);
    if (type !== 'basic' && type !== 'confused') {
      throw new Error(`${label}.type is not a supported AI type.`);
    }
    return {
      turnsRemaining: p.turnsRemaining == null ? undefined : asNumber(p.turnsRemaining, `${label}.turnsRemaining`),
      type,
      lastKnownPlayerPos: p.lastKnownPlayerPos
        ? PositionDef.deserialize(p.lastKnownPlayerPos, `${label}.lastKnownPlayerPos`)
        : undefined,
    };
  },
};
