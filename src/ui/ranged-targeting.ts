import type { Point } from '@pierre/ecs/modules/grid-based';

import type { EquipmentSlot, WeaponStats } from '@/components/equipment';
import type { ActionType } from '@/types/actions';

import { attributeModifier, formatDice } from '@/mechanics/dice';
import { diceDisplayMode, playerStatus } from '@/ui/store';
import { enterTargetingMode } from '@/ui/targeting';

/** Hit chance of the shot the resolver would take at that tile, or null when no visible fighter is on the line. */
export type RangedShotPreview = (x: number, y: number) => { hitChance: number; targetName: string } | null;

export function enterRangedTargeting(
  weaponSlot: EquipmentSlot,
  weaponName: string,
  weaponStats: WeaponStats,
  submitAction: (a: ActionType) => void,
  playerPos: Point,
  previewShot: RangedShotPreview,
): void {
  const status = playerStatus.peek();
  if (!status)
    return;

  const dexMod = attributeModifier(status.dex);
  const maxRange = weaponStats.range ?? 1;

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
    tooltipInfo: (x, y) => {
      const preview = previewShot(x, y);
      const mode = diceDisplayMode.peek();
      const dmgLabel = formatDice(weaponStats.damageDice, weaponStats.damageSides, dexMod + weaponStats.damageBonus, mode);
      return [
        preview ? `Hit chance: ${Math.round(preview.hitChance)}% (${preview.targetName})` : 'Hit chance: no target',
        `Range: ${maxRange}`,
        `Damage: ${dmgLabel}`,
      ];
    },
  });
}
