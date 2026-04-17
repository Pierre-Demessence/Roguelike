import type { ComponentDef } from '@pierre/ecs/component-store';

import { asNumber, asObject } from '@pierre/ecs/validation';

export type { EntityId } from '@pierre/ecs/entity-id';

export interface Position {
  x: number;
  y: number;
}

export const PositionDef: ComponentDef<Position> = {
  name: 'positions',
  serialize: v => ({ ...v }),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    return { x: asNumber(p.x, `${label}.x`), y: asNumber(p.y, `${label}.y`) };
  },
};
