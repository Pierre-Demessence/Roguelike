import type { Point } from '@pierre/ecs/modules/grid-based';

import type { EquipmentSlot, WeaponStats } from '@/components/equipment';
import type { ActionType } from '@/types/actions';

import { attributeModifier, formatDice } from '@/mechanics/dice';
import { computeRangedAccuracy } from '@/mechanics/ranged';
import { diceDisplayMode, playerStatus } from '@/ui/store';
import { enterTargetingMode } from '@/ui/targeting';

export function enterRangedTargeting(
  weaponSlot: EquipmentSlot,
  weaponName: string,
  weaponStats: WeaponStats,
  submitAction: (a: ActionType) => void,
  playerPos: Point,
): void {
  const status = playerStatus.peek();
  if (!status)
    return;

  const strMod = attributeModifier(status.str);
  const dexMod = attributeModifier(status.dex);
  const maxRange = weaponStats.range ?? 1;
  const falloff = weaponStats.accuracyFalloffPerTile ?? 0;

  enterTargetingMode({
    label: `Fire ${weaponName}`,
    maxRange,
    minRange: 1,
    mode: 'ranged',
    origin: playerPos,
    requiresLOS: true,
    showRangeOverlay: true,
    showTrajectory: true,
    onCancel: () => {},
    onConfirm: (target) => {
      submitAction({
        targetX: target.x,
        targetY: target.y,
        type: 'rangedAttack',
        weaponSlot,
      });
    },
    tooltipInfo: (_x, _y, dist) => {
      const accuracy = dist != null ? computeRangedAccuracy(dexMod, dist, weaponStats.accuracyBonus, falloff) : 0;
      const mode = diceDisplayMode.peek();
      const dmgLabel = formatDice(weaponStats.damageDice, weaponStats.damageSides, strMod + weaponStats.damageBonus, mode);
      return [
        `Accuracy: ${accuracy}%`,
        `Range: ${maxRange}`,
        `Damage: ${dmgLabel}`,
      ];
    },
  });
}
