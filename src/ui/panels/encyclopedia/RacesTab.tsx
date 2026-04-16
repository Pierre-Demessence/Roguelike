import { useState } from 'preact/hooks';

import { getAllClasses, getAllClassIds, getAllRaces } from '@/content/registry';
import { getValidClassIds } from '@/types/race';

import styles from './EncyclopediaPanel.module.css';
import { EntitySprite, EquipmentEntry, navigateTo, StatRow } from './shared';

// ── Detail card ──

function RaceDetail({ race }: { race: import('@/types/race').Race }) {
  const [classId, setClassId] = useState<string>('');
  const allClasses = getAllClasses();
  const allClassIds = getAllClassIds();
  const validClassIds = getValidClassIds(race, allClassIds);
  const selectedClass = classId ? allClasses.find(c => c.id === classId) : null;

  return (
    <div class={styles.detail}>
      <div class={styles.detailHeader}>
        <EntitySprite glyph={race.glyph} fgColor={race.fgColor} spriteKey={race.id} large />
        <span class={styles.detailName}>{race.name}</span>
        {race.playable
          ? <span class={`${styles.badge} ${styles.badgePlayable}`}>Playable</span>
          : <span class={`${styles.badge} ${styles.badgeEnemy}`}>NPC only</span>}
      </div>

      <div class={styles.section}>
        <div class={styles.heading}>Vitals</div>
        <div class={styles.statGrid}>
          <StatRow label="HP" value={race.baseHp} />
          <StatRow label="MP" value={race.baseMp} />
          <StatRow label="HP Regen" value={`${race.baseHpRegen.toFixed(2)}/t`} />
          <StatRow label="MP Regen" value={`${race.baseMpRegen.toFixed(2)}/t`} />
          <StatRow label="HP Growth" value={`+${race.hpGrowth}/lvl`} />
          <StatRow label="MP Growth" value={`+${race.mpGrowth}/lvl`} />
        </div>
      </div>

      <div class={styles.section}>
        <div class={styles.heading}>Base Attributes</div>
        <div class={styles.statGrid}>
          <StatRow label="STR" value={race.baseStats.str} />
          <StatRow label="CON" value={race.baseStats.con} />
          <StatRow label="DEX" value={race.baseStats.dex} />
          <StatRow label="AGI" value={race.baseStats.agi} />
          <StatRow label="INT" value={race.baseStats.int} />
          <StatRow label="WIL" value={race.baseStats.wil} />
          <StatRow label="PER" value={race.baseStats.per} />
          <StatRow label="LCK" value={race.baseStats.lck} />
        </div>
      </div>

      <div class={styles.section}>
        <div class={styles.heading}>Compatible Classes</div>
        <div class={styles.chipList}>
          {validClassIds.length === 0
            ? <span class={styles.chip}>None (classless)</span>
            : validClassIds.map((id) => {
                const cls = allClasses.find(c => c.id === id);
                return (
                  <span
                    key={id}
                    class={`${styles.chip} ${styles.chipValid} ${styles.chipClickable}`}
                    onClick={() => navigateTo('classes', id)}
                  >
                    {cls?.name ?? id}
                  </span>
                );
              })}
        </div>
      </div>

      {validClassIds.length > 0 && (
        <div class={styles.comboPicker}>
          <div class={styles.comboLabel}>Preview class combination:</div>
          <select
            class={styles.comboSelect}
            value={classId}
            onChange={e => setClassId((e.target as HTMLSelectElement).value)}
          >
            <option value="">— Select a class —</option>
            {validClassIds.map((id) => {
              const cls = allClasses.find(c => c.id === id);
              return <option key={id} value={id}>{cls?.name ?? id}</option>;
            })}
          </select>
          {selectedClass && (
            <div class={styles.comboResult}>
              <div class={styles.heading}>
                Starting Equipment (
                {selectedClass.name}
                )
              </div>
              {selectedClass.startingEquipment.map(entry => (
                <EquipmentEntry key={`${entry.baseTypeId}-${entry.materialId}`} baseTypeId={entry.baseTypeId} materialId={entry.materialId} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Tab component ──

export function RacesTab({ onSelect, selectedId }: { selectedId: string; onSelect: (id: string) => void }) {
  const races = getAllRaces();
  const selected = races.find(r => r.id === selectedId);

  return (
    <div class={styles.content}>
      <div class={styles.list}>
        {races.map(r => (
          <div
            key={r.id}
            class={`${styles.listRow}${r.id === selectedId ? ` ${styles.listRowSelected}` : ''}`}
            onClick={() => onSelect(r.id)}
          >
            <EntitySprite glyph={r.glyph} fgColor={r.fgColor} spriteKey={r.id} />
            <span class={styles.listName}>{r.name}</span>
            <span class={styles.listTag}>{r.playable ? 'Playable' : 'NPC'}</span>
          </div>
        ))}
      </div>
      {selected && <RaceDetail race={selected} />}
    </div>
  );
}
