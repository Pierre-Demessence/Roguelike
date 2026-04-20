import type { System } from '@/types';

import { FighterDef } from '@/components';
import { computeRegenRates } from '@/mechanics/combat';
import { attributeModifier, clampStat } from '@/mechanics/dice';

export const regenSystem: System = {
  name: 'Regen',
  reads: [FighterDef],
  runAfter: ['AI'],
  runBefore: ['FOV'],
  writes: [FighterDef],

  run(ctx) {
    for (const [id, fighter] of ctx.world.fighters) {
      if (ctx.world.dead.has(id))
        continue;

      const attrs = fighter.attributes;
      const conMod = attributeModifier(clampStat(attrs.con));
      const intMod = attributeModifier(clampStat(attrs.int));
      const { hpRegen, mpRegen } = computeRegenRates(fighter.raceId, conMod, intMod);

      if (hpRegen > 0 && fighter.hp < fighter.maxHp) {
        fighter.hpRegenAccum += hpRegen;
        while (fighter.hpRegenAccum >= 1 && fighter.hp < fighter.maxHp) {
          fighter.hp += 1;
          fighter.hpRegenAccum -= 1;
        }
      }

      if (mpRegen > 0 && fighter.hp > 0 && fighter.mp < fighter.maxMp) {
        fighter.mpRegenAccum += mpRegen;
        while (fighter.mpRegenAccum >= 1 && fighter.mp < fighter.maxMp) {
          fighter.mp += 1;
          fighter.mpRegenAccum -= 1;
        }
      }
    }
  },
};
