import { useState } from 'preact/hooks';

import { getAllBaseTypes, getAllMaterials } from '@/content/registry';
import { formatItemTag } from '@/types/item-tags';
import { isMaterialCompatible } from '@/types/material';

import styles from './EncyclopediaPanel.module.css';
import { CombinedItemStats, EntitySprite, navigateTo, StatRow, Swatch } from './shared';

function materialTagSummary(mat: import('@/types/material').Material): string {
  return mat.tags.map(formatItemTag).join(', ');
}

// ── Detail card ──

function MaterialDetail({ mat }: { mat: import('@/types/material').Material }) {
  const [baseTypeId, setBaseTypeId] = useState<string>('');
  const allBaseTypes = getAllBaseTypes();
  const compatBaseTypes = allBaseTypes.filter(bt => isMaterialCompatible(bt, mat));
  const selectedBt = baseTypeId ? compatBaseTypes.find(bt => bt.id === baseTypeId) : null;

  return (
    <div class={styles.detail}>
      <div class={styles.detailHeader}>
        <Swatch color={mat.fgColor} />
        <span class={styles.detailName}>{mat.name}</span>
        <span class={styles.detailSubtitle}>{materialTagSummary(mat)}</span>
      </div>

      <div class={styles.section}>
        <div class={styles.heading}>Modifiers</div>
        <div class={styles.statGrid}>
          {mat.damageMod !== undefined && <StatRow label="Damage" value={mat.damageMod >= 0 ? `+${mat.damageMod}` : `${mat.damageMod}`} modifier={mat.damageMod} />}
          {mat.acMod !== undefined && <StatRow label="AC" value={mat.acMod >= 0 ? `+${mat.acMod}` : `${mat.acMod}`} modifier={mat.acMod} />}
          {mat.evMod !== undefined && <StatRow label="Evasion" value={mat.evMod >= 0 ? `+${mat.evMod}` : `${mat.evMod}`} modifier={mat.evMod} />}
          {mat.blockValueMod !== undefined && <StatRow label="Block Value" value={mat.blockValueMod >= 0 ? `+${mat.blockValueMod}` : `${mat.blockValueMod}`} modifier={mat.blockValueMod} />}
          <StatRow label="Weight" value={`×${mat.weightMod}`} />
          {mat.damageMod === undefined && mat.acMod === undefined && mat.evMod === undefined && mat.blockValueMod === undefined && (
            <StatRow label="—" value="No stat modifiers" />
          )}
        </div>
      </div>

      <div class={styles.section}>
        <div class={styles.heading}>Compatible Items</div>
        <div class={styles.chipList}>
          {compatBaseTypes.map(bt => (
            <span
              key={bt.id}
              class={`${styles.chip} ${styles.chipValid} ${styles.chipClickable}`}
              onClick={() => navigateTo('items', bt.id)}
            >
              <EntitySprite glyph={bt.glyph} spriteKey={bt.id} />
              {bt.name}
            </span>
          ))}
        </div>
      </div>

      <div class={styles.comboPicker}>
        <div class={styles.comboLabel}>Preview with base type:</div>
        <select
          class={styles.comboSelect}
          value={baseTypeId}
          onChange={e => setBaseTypeId((e.target as HTMLSelectElement).value)}
        >
          <option value="">— Select a base type —</option>
          {compatBaseTypes.map(bt => (
            <option key={bt.id} value={bt.id}>
              {bt.name}
              {' '}
              (
              {bt.category}
              )
            </option>
          ))}
        </select>
        {selectedBt && <CombinedItemStats bt={selectedBt} mat={mat} />}
      </div>
    </div>
  );
}

// ── Tab component ──

export function MaterialsTab({ onSelect, selectedId }: { selectedId: string; onSelect: (id: string) => void }) {
  const materials = getAllMaterials();
  const selected = materials.find(m => m.id === selectedId);

  return (
    <div class={styles.content}>
      <div class={styles.list}>
        {materials.map(m => (
          <div
            key={m.id}
            class={`${styles.listRow}${m.id === selectedId ? ` ${styles.listRowSelected}` : ''}`}
            onClick={() => onSelect(m.id)}
          >
            <Swatch color={m.fgColor} />
            <span class={styles.listName}>{m.name}</span>
            <span class={styles.listTag}>{materialTagSummary(m)}</span>
          </div>
        ))}
      </div>
      {selected && <MaterialDetail mat={selected} />}
    </div>
  );
}
