import type { Position } from './position';

export interface AI {
  type: 'basic' | 'confused';
  turnsRemaining?: number;
  lastKnownPlayerPos?: Position;
}
