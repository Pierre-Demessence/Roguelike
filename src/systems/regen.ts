import type { System } from '@/types';

import { FighterDef } from '@/components';
import { computeRegenRates } from '@/mechanics/combat';
import { attributeModifier, clampStat } from '@/mechanics/dice';
import { getEffectiveAttributes, getEffectiveMaxima } from '@/mechanics/effective-attributes';

export const regenSystem: System = {
  name: 'Regen',
  reads: [FighterDef],
  runAfter: ['AI'],
  writes: [FighterDef],
  runIf: ctx => ctx.turnSpent,

  run(ctx) {
    for (const [id, fighter] of ctx.world.fighters) {
      if (ctx.world.dead.has(id))
        continue;

      const attrs = getEffectiveAttributes(ctx.world, id);
      const conMod = attributeModifier(clampStat(attrs.con));
      const intMod = attributeModifier(clampStat(attrs.int));
      const { hpRegen, mpRegen } = computeRegenRates(fighter.raceId, conMod, intMod);
      const { maxHp, maxMp } = getEffectiveMaxima(ctx.world, id);
      fighter.hp = Math.min(fighter.hp, maxHp);
      fighter.mp = Math.min(fighter.mp, maxMp);

      if (hpRegen > 0 && fighter.hp < maxHp) {
        fighter.hpRegenAccum += hpRegen;
        while (fighter.hpRegenAccum >= 1 && fighter.hp < maxHp) {
          fighter.hp += 1;
          fighter.hpRegenAccum -= 1;
        }
      }

      if (mpRegen > 0 && fighter.hp > 0 && fighter.mp < maxMp) {
        fighter.mpRegenAccum += mpRegen;
        while (fighter.mpRegenAccum >= 1 && fighter.mp < maxMp) {
          fighter.mp += 1;
          fighter.mpRegenAccum -= 1;
        }
      }
    }
  },
};
