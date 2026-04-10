import type { ComponentDef } from '@/core/component-store';
import { asNumber, asObject } from '@/persistence/save-load';

export const RenderOrder = {
  Corpse: 0,
  Item: 1,
  Actor: 2,
} as const;
export type RenderOrder = (typeof RenderOrder)[keyof typeof RenderOrder];

export interface Renderable {
  glyph: string;
  fgColor: string;
  bgColor?: string;
  name: string;
  renderOrder: RenderOrder;
}

export const RenderableDef: ComponentDef<Renderable> = {
  name: 'renderables',
  serialize: (v) => ({ ...v }),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    return {
      glyph: String(p.glyph ?? '?'),
      fgColor: String(p.fgColor ?? '#fff'),
      bgColor: typeof p.bgColor === 'string' ? p.bgColor : undefined,
      name: String(p.name ?? '?'),
      renderOrder: asNumber(p.renderOrder, `${label}.renderOrder`) as RenderOrder,
    };
  },
};
