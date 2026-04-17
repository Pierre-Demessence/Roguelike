import type { ComponentDef } from '@pierre/ecs/component-store';

import type { Position } from './position';
import type { WorldAction } from '@/types/actions';

import { asNumber, asObject } from '@pierre/ecs/validation';

import { PositionDef } from './position';

export type WorldActionType = WorldAction['type'];

/** AI behavior state — lastKnownPlayerPos drives pursuit when the player leaves line of sight. */
export interface AI {
  allowedActions?: Set<WorldActionType>;
  canAttack?: boolean;
  canMove?: boolean;
  lastKnownPlayerPos?: Position;
  turnsRemaining?: number;
  type: 'basic' | 'confused';
}

export const AIDef: ComponentDef<AI> = {
  name: 'ais',
  requires: ['positions', 'fighters'],
  deserialize(raw, label) {
    const p = asObject(raw, label);
    const type = String(p.type);
    if (type !== 'basic' && type !== 'confused') {
      throw new Error(`${label}.type is not a supported AI type.`);
    }
    return {
      canAttack: p.canAttack === false ? false : undefined,
      canMove: p.canMove === false ? false : undefined,
      turnsRemaining: p.turnsRemaining == null ? undefined : asNumber(p.turnsRemaining, `${label}.turnsRemaining`),
      type,
      allowedActions: Array.isArray(p.allowedActions)
        ? new Set(p.allowedActions as WorldActionType[])
        : undefined,
      lastKnownPlayerPos: p.lastKnownPlayerPos
        ? PositionDef.deserialize(p.lastKnownPlayerPos, `${label}.lastKnownPlayerPos`)
        : undefined,
    };
  },
  serialize: (v) => {
    const base = structuredClone({ ...v, allowedActions: undefined });
    if (v.allowedActions) {
      (base as Record<string, unknown>).allowedActions = [...v.allowedActions];
    }
    return base;
  },
};
