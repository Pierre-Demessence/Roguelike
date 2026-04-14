import type { EntityStatus } from '@/ui/store';

import { attributeModifier, formatDice } from '@/mechanics/dice';
import { diceDisplayMode } from '@/ui/store';

import styles from './entity-stats.module.css';

export function AttrRow({ name, value }: { name: string; value: number }) {
  const mod = attributeModifier(value);
  const modClass = mod < 0 ? `${styles.attrMod} ${styles.attrModNegative}` : styles.attrMod;

  return (
    <div class={styles.attrRow}>
      <span class={styles.attrName}>{name}</span>
      <span class={styles.attrValue}>
        {value}
        {mod !== 0 && (
          <span class={modClass}>
            {' '}
            (
            {mod > 0 ? '+' : ''}
            {mod}
            )
          </span>
        )}
      </span>
    </div>
  );
}

export function StatRow({ name, value }: { name: string; value: string | number }) {
  return (
    <div class={styles.attrRow}>
      <span class={styles.attrName}>{name}</span>
      <span class={styles.attrValue}>{value}</span>
    </div>
  );
}

export function EntityStatBlock({ status }: { status: EntityStatus }) {
  const hasBlock = status.blockChance > 0;
  const hasBlockBypass = status.blockBypass > 0;
  const hasArmorPen = status.armorPenFlat > 0 || status.armorPenPercent > 0;

  let armorPenLabel = '';
  if (hasArmorPen) {
    const parts: string[] = [];
    if (status.armorPenFlat > 0)
      parts.push(String(status.armorPenFlat));
    if (status.armorPenPercent > 0)
      parts.push(`${Math.round(status.armorPenPercent * 100)}%`);
    armorPenLabel = parts.join(' + ');
  }

  return (
    <div class={styles.stats}>
      <div class={styles.section}>
        <div class={styles.twoCol}>
          <StatRow name="HP" value={`${status.hp}/${status.maxHp}`} />
          <StatRow name="MP" value={`${status.mp}/${status.maxMp}`} />
        </div>
        <div class={styles.twoCol}>
          <StatRow name="HP Regen" value={`${status.hpRegen.toFixed(2)}/t`} />
          <StatRow name="MP Regen" value={`${status.mpRegen.toFixed(2)}/t`} />
        </div>
      </div>

      <div class={styles.section}>
        <div class={styles.heading}>Attributes</div>
        <div class={styles.twoCol}>
          <AttrRow name="STR" value={status.str} />
          <AttrRow name="CON" value={status.con} />
        </div>
        <div class={styles.twoCol}>
          <AttrRow name="DEX" value={status.dex} />
          <AttrRow name="AGI" value={status.agi} />
        </div>
        <div class={styles.twoCol}>
          <AttrRow name="INT" value={status.int} />
          <AttrRow name="WIL" value={status.wil} />
        </div>
        <div class={styles.twoCol}>
          <AttrRow name="PER" value={status.per} />
          <AttrRow name="LCK" value={status.lck} />
        </div>
      </div>

      <div class={styles.section}>
        <div class={styles.heading}>Offense</div>
        <div class={styles.twoCol}>
          <StatRow name="Acc" value={status.accuracy >= 0 ? `+${status.accuracy}` : String(status.accuracy)} />
          <StatRow name="Dmg" value={formatDice(status.damageDice, status.damageSides, status.damageBonus, diceDisplayMode.value)} />
        </div>
        <div class={styles.twoCol}>
          <StatRow name="Crit" value={`${status.critChance.toFixed(1)}%`} />
          <StatRow name="Crit×" value={`${status.critMultiplier.toFixed(1)}`} />
        </div>
        {hasBlockBypass && (
          <StatRow name="Blk Bypass" value={`${status.blockBypass}%`} />
        )}
        {hasArmorPen && (
          <StatRow name="Armor Pen" value={armorPenLabel} />
        )}
      </div>

      <div class={styles.section}>
        <div class={styles.heading}>Evasion</div>
        <div class={styles.twoCol}>
          <StatRow name="Evasion" value={status.evasion >= 0 ? `+${status.evasion}` : String(status.evasion)} />
          <StatRow name="Armor" value={status.totalArmor} />
        </div>
        {hasBlock && (
          <StatRow
            name="Block"
            value={`${status.blockChance}% / ${status.blockValue}dmg / ${status.maxBlocksPerTurn}/turn`}
          />
        )}
      </div>
    </div>
  );
}
