import type { ComponentDef } from '@pierre/ecs/component-store';

import { asNumber, asObject } from '@pierre/ecs/validation';

/** Z-order for rendering: lower values draw first (corpses under items under actors). */
export const RenderOrder = {
  Actor: 2,
  Corpse: 0,
  Item: 1,
} as const;
export type RenderOrder = (typeof RenderOrder)[keyof typeof RenderOrder];

export interface Renderable {
  name: string;
  bgColor?: string;
  fgColor: string;
  glyph: string;
  materialId?: string;
  renderOrder: RenderOrder;
  spriteKey?: string;
}

export const RenderableDef: ComponentDef<Renderable> = {
  name: 'renderables',
  serialize: v => ({ ...v }),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    return {
      name: String(p.name ?? '?'),
      bgColor: typeof p.bgColor === 'string' ? p.bgColor : undefined,
      fgColor: String(p.fgColor ?? '#fff'),
      glyph: String(p.glyph ?? '?'),
      materialId: typeof p.materialId === 'string' ? p.materialId : undefined,
      renderOrder: asNumber(p.renderOrder, `${label}.renderOrder`) as RenderOrder,
      spriteKey: typeof p.spriteKey === 'string' ? p.spriteKey : undefined,
    };
  },
};
