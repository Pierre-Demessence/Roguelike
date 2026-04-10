import type { ComponentDef } from '@/ecs/component-store';
import { asNumber, asObject } from '@/ecs/validation';

export type { EntityId } from '@/ecs/entity-id';

export interface Position {
  x: number;
  y: number;
}

export const PositionDef: ComponentDef<Position> = {
  name: 'positions',
  serialize: (v) => ({ ...v }),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    return { x: asNumber(p.x, `${label}.x`), y: asNumber(p.y, `${label}.y`) };
  },
};
