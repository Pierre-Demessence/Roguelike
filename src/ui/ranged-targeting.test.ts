import { describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { enterRangedTargeting } from '@/ui/ranged-targeting';
import { playerStatus, targetingState } from '@/ui/store';
import { cancelTargeting } from '@/ui/targeting';

// Only str/dex are read by enterRangedTargeting; cast through unknown for a minimal stub.
function fakePlayerStatus(): NonNullable<typeof playerStatus.value> {
  return { dex: 10, str: 10 } as unknown as NonNullable<typeof playerStatus.value>;
}

describe('enterRangedTargeting', () => {
  it('builds a TargetingConfig with mode "ranged" and weapon range', () => {
    playerStatus.value = fakePlayerStatus();
    const weaponStats = {
      accuracyBonus: 0,
      accuracyFalloffPerTile: 5,
      armorPenFlat: 0,
      armorPenPercent: 0,
      baseCritChance: 5,
      blockBypass: 0,
      critMultiplier: 2,
      damageBonus: 0,
      damageDice: 1,
      damageSides: 6,
      range: 6,
      twoHanded: false,
    };

    enterRangedTargeting(EquipmentSlot.MainHand, 'Hand Crossbow', weaponStats, () => {}, { x: 5, y: 5 });

    const config = targetingState.value;
    expect(config).not.toBeNull();
    expect(config!.mode).toBe('ranged');
    expect(config!.maxRange).toBe(6);
    expect(config!.minRange).toBe(1);
    expect(config!.requiresLOS).toBe(true);
    expect(config!.showRangeOverlay).toBe(true);
    expect(config!.showTrajectory).toBe(true);
    expect(config!.origin).toEqual({ x: 5, y: 5 });

    const tooltip = config!.tooltipInfo!(7, 5, 2);
    expect(tooltip.some(line => line.startsWith('Accuracy:'))).toBe(true);
    expect(tooltip.some(line => line.startsWith('Range: 6'))).toBe(true);
    expect(tooltip.some(line => line.startsWith('Damage:'))).toBe(true);

    cancelTargeting();
    playerStatus.value = null;
  });

  it('onConfirm submits a rangedAttack action with the chosen weapon slot', () => {
    playerStatus.value = fakePlayerStatus();
    const weaponStats = {
      accuracyBonus: 0,
      armorPenFlat: 0,
      armorPenPercent: 0,
      baseCritChance: 5,
      blockBypass: 0,
      critMultiplier: 2,
      damageBonus: 0,
      damageDice: 1,
      damageSides: 6,
      range: 4,
      twoHanded: false,
    };
    let captured: unknown = null;
    const submit = (a: unknown) => {
      captured = a;
    };
    enterRangedTargeting(EquipmentSlot.OffHand, 'Crossbow', weaponStats, submit as Parameters<typeof enterRangedTargeting>[3], { x: 0, y: 0 });

    targetingState.value!.onConfirm({ x: 3, y: 0 }, []);

    expect(captured).toEqual({
      targetX: 3,
      targetY: 0,
      type: 'rangedAttack',
      weaponSlot: EquipmentSlot.OffHand,
    });

    cancelTargeting();
    playerStatus.value = null;
  });
});
