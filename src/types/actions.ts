export type ActionType =
  | { type: 'move'; dx: number; dy: number }
  | { type: 'wait' }
  | { type: 'pickup' }
  | { type: 'useItem'; itemIndex: number }
  | { type: 'descend' }
  | { type: 'toggleRenderer' };
