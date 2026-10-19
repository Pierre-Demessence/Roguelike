import { describe, expect, it, vi } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { enterRangedTargeting } from '@/ui/ranged-targeting';
import { playerStatus, targetingState } from '@/ui/store';
import { cancelTargeting } from '@/ui/targeting';

// Only str/dex are read by enterRangedTargeting; cast through unknown for a minimal stub.
function fakePlayerStatus(overrides: { dex?: number; str?: number } = {}): NonNullable<typeof playerStatus.value> {
  return { dex: 10, str: 10, ...overrides } as unknown as NonNullable<typeof playerStatus.value>;
}

const noTarget = () => null;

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

    enterRangedTargeting(EquipmentSlot.MainHand, 'Hand Crossbow', weaponStats, () => {}, { x: 5, y: 5 }, noTarget);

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
    expect(tooltip.some(line => line.startsWith('Hit chance:'))).toBe(true);
    expect(tooltip.some(line => line.startsWith('Range: 6'))).toBe(true);
    expect(tooltip.some(line => line.startsWith('Damage:'))).toBe(true);

    cancelTargeting();
    playerStatus.value = null;
  });

  describe('tooltip', () => {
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
      range: 6,
      twoHanded: false,
    };

    function tooltipFor(previewShot: Parameters<typeof enterRangedTargeting>[5], status = fakePlayerStatus()): string[] {
      playerStatus.value = status;
      enterRangedTargeting(EquipmentSlot.MainHand, 'Crossbow', weaponStats, () => {}, { x: 5, y: 5 }, previewShot);
      const lines = targetingState.value!.tooltipInfo!(7, 5, 2);
      cancelTargeting();
      playerStatus.value = null;
      return lines;
    }

    it('shows the previewed hit chance and target name', () => {
      const lines = tooltipFor(() => ({ hitChance: 37, targetName: 'Orc' }));
      expect(lines).toContain('Hit chance: 37% (Orc)');
    });

    it('asks the preview about the hovered tile', () => {
      const previewShot = vi.fn(() => null);
      tooltipFor(previewShot);
      expect(previewShot).toHaveBeenCalledWith(7, 5);
    });

    it('shows "no target" when the preview finds no visible fighter', () => {
      expect(tooltipFor(noTarget)).toContain('Hit chance: no target');
    });

    it('adds the DEX modifier to the damage label, not the STR modifier', () => {
      const lines = tooltipFor(noTarget, fakePlayerStatus({ dex: 12, str: 18 }));
      expect(lines).toContain('Damage: 1d6+2');
    });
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
    enterRangedTargeting(EquipmentSlot.OffHand, 'Crossbow', weaponStats, submit as Parameters<typeof enterRangedTargeting>[3], { x: 0, y: 0 }, noTarget);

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
