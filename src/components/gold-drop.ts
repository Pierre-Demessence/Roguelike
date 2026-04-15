import type { ComponentDef } from '@/ecs/component-store';

import { asNumber, asObject } from '@/ecs/validation';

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
