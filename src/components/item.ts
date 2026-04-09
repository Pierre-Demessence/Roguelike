export type ItemEffect = { type: 'heal'; amount: number };

export interface ItemComponent {
  effect: ItemEffect;
}
