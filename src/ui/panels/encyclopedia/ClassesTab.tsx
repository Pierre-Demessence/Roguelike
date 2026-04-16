import { getAllClasses, getAllRaces } from '@/content/registry';
import { isClassAllowed } from '@/types/race';

import styles from './EncyclopediaPanel.module.css';
import { EntitySprite, EquipmentEntry, navigateTo } from './shared';

// ── Detail card ──

function ClassDetail({ cls }: { cls: import('@/types/class').GameClass }) {
  const allRaces = getAllRaces();
  const compatibleRaces = allRaces.filter(r => isClassAllowed(r, cls.id));

  return (
    <div class={styles.detail}>
      <div class={styles.detailHeader}>
        <span class={styles.detailName}>{cls.name}</span>
      </div>

      <div class={styles.section}>
        <div class={styles.heading}>Starting Equipment</div>
        {cls.startingEquipment.map(entry => (
          <EquipmentEntry key={`${entry.baseTypeId}-${entry.materialId}`} baseTypeId={entry.baseTypeId} materialId={entry.materialId} />
        ))}
      </div>

      <div class={styles.section}>
        <div class={styles.heading}>Compatible Races</div>
        <div class={styles.chipList}>
          {compatibleRaces.map(r => (
            <span
              key={r.id}
              class={[styles.chip, r.playable && styles.chipValid, styles.chipClickable].filter(Boolean).join(' ')}
              onClick={() => navigateTo('races', r.id)}
            >
              <EntitySprite glyph={r.glyph} fgColor={r.fgColor} spriteKey={r.id} />
              {r.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Tab component ──

export function ClassesTab({ onSelect, selectedId }: { selectedId: string; onSelect: (id: string) => void }) {
  const classes = getAllClasses();
  const selected = classes.find(c => c.id === selectedId);

  return (
    <div class={styles.content}>
      <div class={styles.list}>
        {classes.map(c => (
          <div
            key={c.id}
            class={`${styles.listRow}${c.id === selectedId ? ` ${styles.listRowSelected}` : ''}`}
            onClick={() => onSelect(c.id)}
          >
            <span class={styles.listName}>{c.name}</span>
            <span class={styles.listTag}>
              {c.startingEquipment.length}
              {' '}
              items
            </span>
          </div>
        ))}
      </div>
      {selected && <ClassDetail cls={selected} />}
    </div>
  );
}
