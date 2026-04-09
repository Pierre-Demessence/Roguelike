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
