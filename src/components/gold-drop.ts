import type { ComponentDef } from '@pierre/ecs/component-store';

import { asNumber, asObject } from '@pierre/ecs/validation';

export interface GoldDrop {
  amount: number;
}

export const GoldDropDef: ComponentDef<GoldDrop> = {
  name: 'goldDrops',
  serialize: v => ({ amount: v.amount }),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    return { amount: asNumber(p.amount, `${label}.amount`) };
  },
};
