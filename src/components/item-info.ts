import type { ComponentDef } from '@pierre/ecs/component-store';

import { asNumber, asObject, asString } from '@pierre/ecs/validation';

const VALID_CATEGORIES = ['consumable', 'currency', 'equipment', 'junk'] as const;
export type ItemCategory = (typeof VALID_CATEGORIES)[number];

const validCategorySet = new Set<string>(VALID_CATEGORIES);

export interface ItemInfo {
  category: ItemCategory;
  description?: string;
  weight: number;
}

export const ItemInfoDef: ComponentDef<ItemInfo> = {
  name: 'itemInfos',
  serialize: v => structuredClone(v),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    const category = asString(p.category, `${label}.category`);
    if (!validCategorySet.has(category)) {
      throw new Error(`${label}.category must be one of: ${VALID_CATEGORIES.join(', ')}`);
    }
    return {
      category: category as ItemCategory,
      description: p.description != null ? asString(p.description, `${label}.description`) : undefined,
      weight: p.weight != null ? Math.max(0, asNumber(p.weight, `${label}.weight`)) : 0,
    };
  },
};
