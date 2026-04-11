import type { ComponentDef } from '@/ecs/component-store';
import { asNumber, asObject } from '@/ecs/validation';
import { PositionDef, type Position } from './position';

/** AI behavior state — lastKnownPlayerPos drives pursuit when the player leaves line of sight. */
export interface AI {
  type: 'basic' | 'confused';
  turnsRemaining?: number;
  lastKnownPlayerPos?: Position;
}

export const AIDef: ComponentDef<AI> = {
  name: 'ais',
  requires: ['positions', 'fighters'],
  serialize: (v) => structuredClone(v),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    const type = String(p.type);
    if (type !== 'basic' && type !== 'confused') {
      throw new Error(`${label}.type is not a supported AI type.`);
    }
    return {
      type,
      turnsRemaining: p.turnsRemaining == null ? undefined : asNumber(p.turnsRemaining, `${label}.turnsRemaining`),
      lastKnownPlayerPos: p.lastKnownPlayerPos
        ? PositionDef.deserialize(p.lastKnownPlayerPos, `${label}.lastKnownPlayerPos`)
        : undefined,
    };
  },
};
