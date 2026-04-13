import { attributeModifier } from '@/mechanics/dice';
import { EquipmentGrid } from '@/ui/components/equipment-grid';
import { FloatingPanel } from '@/ui/components/FloatingPanel';
import { playerStatus } from '@/ui/store';

import styles from './CharacterPanel.module.css';

function AttrRow({ name, value }: { name: string; value: number }) {
  const mod = attributeModifier(value);
  const sign = mod >= 0 ? '+' : '';
  const modClass = mod < 0 ? `${styles.attrMod} ${styles.attrModNegative}` : styles.attrMod;

  return (
    <div class={styles.attrRow}>
      <span class={styles.attrName}>{name}</span>
      <span class={styles.attrValue}>
        {value}
        <span class={modClass}>
          {' '}
          (
          {sign}
          {mod}
          )
        </span>
      </span>
    </div>
  );
}

export function CharacterPanel() {
  const status = playerStatus.value;
  if (!status)
    return null;

  return (
    <FloatingPanel id="character" title="Character (c)" minW={280} minH={100}>
      <div class={styles.root}>
        {status.characterName && (
          <div class={styles.name}>{status.characterName}</div>
        )}
        <div class={styles.body}>
          <div class={styles.equipment}>
            <EquipmentGrid />
          </div>

          <div class={styles.stats}>
            <div class={styles.section}>
              <div class={styles.attrRow}>
                <span class={styles.attrName}>HP</span>
                <span class={styles.attrValue}>
                  {status.hp}
                  /
                  {status.maxHp}
                </span>
              </div>
              <div class={styles.attrRow}>
                <span class={styles.attrName}>MP</span>
                <span class={styles.attrValue}>
                  {status.mp}
                  /
                  {status.maxMp}
                </span>
              </div>
              <div class={styles.attrRow}>
                <span class={styles.attrName}>Depth</span>
                <span class={styles.attrValue}>{status.dungeonLevel}</span>
              </div>
            </div>

            <div class={styles.section}>
              <div class={styles.heading}>Attributes</div>
              <AttrRow name="STR" value={status.str} />
              <AttrRow name="DEX" value={status.dex} />
              <AttrRow name="INT" value={status.int} />
              <AttrRow name="CON" value={status.con} />
              <AttrRow name="AGI" value={status.agi} />
              <AttrRow name="WIL" value={status.wil} />
              <AttrRow name="PER" value={status.per} />
              <AttrRow name="LCK" value={status.lck} />
            </div>

            <div class={styles.section}>
              <div class={styles.heading}>Combat</div>
              <div class={styles.attrRow}>
                <span class={styles.attrName}>Acc</span>
                <span class={styles.attrValue}>{status.accuracy}</span>
              </div>
              <div class={styles.attrRow}>
                <span class={styles.attrName}>Def</span>
                <span class={styles.attrValue}>{status.defense}</span>
              </div>
              <div class={styles.attrRow}>
                <span class={styles.attrName}>Armor</span>
                <span class={styles.attrValue}>{status.totalArmor}</span>
              </div>
              <div class={styles.attrRow}>
                <span class={styles.attrName}>Crit</span>
                <span class={styles.attrValue}>
                  {status.critChance.toFixed(1)}
                  %
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </FloatingPanel>
  );
}
