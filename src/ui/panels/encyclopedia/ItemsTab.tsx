import { useState } from 'preact/hooks';

import { getAllBaseTypes, getAllMaterials } from '@/content/registry';
import { formatDice } from '@/mechanics/dice';
import { isMaterialCompatible } from '@/types/material';
import { diceDisplayMode } from '@/ui/store';

import styles from './EncyclopediaPanel.module.css';
import { CombinedItemStats, EntitySprite, navigateTo, SLOT_LABELS, StatRow, Swatch } from './shared';

// ── Detail card ──

function BaseTypeDetail({ bt }: { bt: import('@/types/material').BaseType }) {
  const [materialId, setMaterialId] = useState<string>('');
  const allMaterials = getAllMaterials();
  const compatMaterials = allMaterials.filter(m => isMaterialCompatible(bt, m));
  const selectedMat = materialId ? compatMaterials.find(m => m.id === materialId) : null;

  return (
    <div class={styles.detail}>
      <div class={styles.detailHeader}>
        <EntitySprite glyph={bt.glyph} spriteKey={bt.id} large />
        <span class={styles.detailName}>{bt.name}</span>
        <span class={styles.detailSubtitle}>
          {bt.category}
          {' '}
          ·
          {' '}
          {SLOT_LABELS[bt.slot] ?? bt.slot}
        </span>
      </div>

      <div class={styles.section}>
        <div class={styles.heading}>Base Stats</div>
        {bt.category === 'weapon' && (
          <div class={styles.statGrid}>
            <StatRow label="Damage" value={formatDice(bt.damageDice ?? 1, bt.damageSides ?? 4, 0, diceDisplayMode.value)} />
            <StatRow label="Accuracy" value={bt.accuracyBonus ?? 0} />
            <StatRow label="Crit" value={`${bt.baseCritChance ?? 0}%`} />
            <StatRow label="Crit×" value={`${bt.critMultiplier ?? 2}`} />
            {(bt.blockBypass ?? 0) > 0 && <StatRow label="Blk Bypass" value={`${bt.blockBypass}%`} />}
            {(bt.armorPenFlat ?? 0) > 0 && <StatRow label="Armor Pen" value={`${bt.armorPenFlat}`} />}
            {bt.twoHanded && <StatRow label="Hands" value="Two-handed" />}
            <StatRow label="Weight" value={bt.weight} />
          </div>
        )}
        {(bt.category === 'armor' || bt.category === 'accessory') && (
          <div class={styles.statGrid}>
            <StatRow label="AC" value={bt.acBonus ?? 0} />
            <StatRow label="Evasion" value={bt.evBonus ?? 0} />
            <StatRow label="Weight" value={bt.weight} />
          </div>
        )}
        {bt.category === 'shield' && (
          <div class={styles.statGrid}>
            <StatRow label="Block %" value={`${bt.blockChance ?? 0}%`} />
            <StatRow label="Block Value" value={bt.blockValue ?? 0} />
            <StatRow label="Blocks/Turn" value={bt.maxBlocksPerTurn ?? 1} />
            <StatRow label="Weight" value={bt.weight} />
          </div>
        )}
      </div>

      <div class={styles.section}>
        <div class={styles.heading}>Compatible Materials</div>
        <div class={styles.chipList}>
          {compatMaterials.map(m => (
            <span
              key={m.id}
              class={`${styles.chip} ${styles.chipValid} ${styles.chipClickable}`}
              onClick={() => navigateTo('materials', m.id)}
            >
              <Swatch color={m.fgColor} />
              {m.name}
            </span>
          ))}
        </div>
      </div>

      <div class={styles.comboPicker}>
        <div class={styles.comboLabel}>Preview with material:</div>
        <select
          class={styles.comboSelect}
          value={materialId}
          onChange={e => setMaterialId((e.target as HTMLSelectElement).value)}
        >
          <option value="">— Select a material —</option>
          {compatMaterials.map(m => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
        {selectedMat && <CombinedItemStats bt={bt} mat={selectedMat} />}
      </div>
    </div>
  );
}

// ── Tab component ──

export function ItemsTab({ onSelect, selectedId }: { selectedId: string; onSelect: (id: string) => void }) {
  const baseTypes = getAllBaseTypes();
  const selected = baseTypes.find(bt => bt.id === selectedId);

  return (
    <div class={styles.content}>
      <div class={styles.list}>
        {baseTypes.map(bt => (
          <div
            key={bt.id}
            class={`${styles.listRow}${bt.id === selectedId ? ` ${styles.listRowSelected}` : ''}`}
            onClick={() => onSelect(bt.id)}
          >
            <EntitySprite glyph={bt.glyph} spriteKey={bt.id} />
            <span class={styles.listName}>{bt.name}</span>
            <span class={styles.listTag}>{bt.category}</span>
          </div>
        ))}
      </div>
      {selected && <BaseTypeDetail bt={selected} />}
    </div>
  );
}
