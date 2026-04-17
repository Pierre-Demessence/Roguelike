import type { ComponentDef } from '@pierre/ecs/component-store';

import { asNumber, asObject } from '@pierre/ecs/validation';

export interface ItemEffect { amount: number; type: 'heal' }

export interface UsableItem {
  effect: ItemEffect;
}

export const UsableItemDef: ComponentDef<UsableItem> = {
  name: 'itemEffects',
  serialize: v => structuredClone(v),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    const effect = asObject(p.effect, `${label}.effect`);
    const type = String(effect.type);
    if (type !== 'heal') {
      throw new Error(`${label}.effect.type is not a supported item effect.`);
    }
    return { effect: { amount: asNumber(effect.amount, `${label}.effect.amount`), type } };
  },
};
