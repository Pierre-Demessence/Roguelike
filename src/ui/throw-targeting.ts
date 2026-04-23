import type { Point } from '@pierre/ecs/modules/grid-based';

import type { GameMap } from '@/map/game-map';
import type { ActionType } from '@/types/actions';
import type { InventoryItemInfo } from '@/ui/store';

import { DEFAULT_THROW_DICE, DEFAULT_THROW_SIDES } from '@/config/constants';
import { attributeModifier, formatDice } from '@/mechanics/dice';
import { computeThrowAccuracy, computeThrowRange } from '@/mechanics/throw';
import { diceDisplayMode, playerStatus } from '@/ui/store';
import { enterTargetingMode } from '@/ui/targeting';

export function enterThrowTargeting(
  itemIndex: number,
  item: InventoryItemInfo,
  submitAction: (a: ActionType) => void,
  _map: GameMap,
  playerPos: Point,
): void {
  const status = playerStatus.peek();
  if (!status)
    return;

  const strMod = attributeModifier(status.str);
  const dexMod = attributeModifier(status.dex);
  const maxRange = computeThrowRange(strMod);

  enterTargetingMode({
    label: `Throw ${item.name}`,
    maxRange,
    minRange: 1,
    mode: 'throw',
    origin: playerPos,
    requiresLOS: true,
    showRangeOverlay: true,
    showTrajectory: true,
    onCancel: () => {},
    onConfirm: (target) => {
      submitAction({
        itemIndex,
        targetX: target.x,
        targetY: target.y,
        type: 'throwItem',
      });
    },
    tooltipInfo: (_x, _y, dist) => {
      const accuracy = dist != null ? computeThrowAccuracy(dexMod, dist) : 0;
      const mode = diceDisplayMode.peek();
      const dmgLabel = item.weaponStats
        ? formatDice(item.weaponStats.damageDice, item.weaponStats.damageSides, strMod + item.weaponStats.damageBonus, mode)
        : formatDice(DEFAULT_THROW_DICE, DEFAULT_THROW_SIDES, strMod, mode);
      return [
        `Accuracy: ${accuracy}%`,
        `Range: ${maxRange}`,
        `Damage: ${dmgLabel}`,
      ];
    },
  });
}
