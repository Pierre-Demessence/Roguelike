import type { EquipmentSlot, Equippable } from '@/components/equipment';
import type { Attributes } from '@/components/fighter';
import type { Renderable } from '@/components/renderable';
import type { SaveMode } from '@/persistence/save-mode';
import type { GameClass } from '@/types/class';
import type { Race } from '@/types/race';
import type { EquipmentSlotInfo, PlayerStatus } from '@/ui/store';

import { useMemo, useState } from 'preact/hooks';

import { BASELINE_RACE_ID, DEFAULT_CLASS_ID, DEFAULT_RACE_ID } from '@/config/character-creation';
import { NO_ENTITY } from '@/config/constants';
import { deriveMaxHp, deriveMaxMp, materialItem } from '@/content/builders';
import { getAllClasses, getAllClassIds, getAllRaces, getGameClass, getRace } from '@/content/registry';
import { generateName } from '@/persistence/name-generator';
import { resolveSpriteUrl } from '@/rendering/sprite-urls';
import { getValidClassIds, isClassAllowed, requiresClass } from '@/types/race';
import { EquipmentGrid } from '@/ui/components/equipment-grid';
import { ItemTooltipOverlay } from '@/ui/components/ItemTooltip';
import { MenuButton } from '@/ui/components/MenuButton';
import { Overlay, OverlayContent, OverlayHeading } from '@/ui/components/Overlay';

import { popScreen, saveIndex } from '../store';
import { useEngine } from '../UIContext';
import styles from './CharacterCreation.module.css';

const STAT_LABELS: Record<keyof Attributes, string> = {
  agi: 'AGI',
  con: 'CON',
  dex: 'DEX',
  int: 'INT',
  lck: 'LCK',
  per: 'PER',
  str: 'STR',
  wil: 'WIL',
};

const STAT_ORDER: (keyof Attributes)[] = ['str', 'dex', 'int', 'con', 'agi', 'wil', 'per', 'lck'];

function getBaselineStats(): Attributes {
  return { ...getRace(BASELINE_RACE_ID).baseStats };
}

function statDeltaClass(value: number, baseline: number): string {
  if (value > baseline)
    return styles.statUp;
  if (value < baseline)
    return styles.statDown;
  return styles.statNeutral;
}

function formatDelta(value: number, baseline: number): string {
  const diff = value - baseline;
  if (diff > 0)
    return `+${diff}`;
  if (diff < 0)
    return `${diff}`;
  return '';
}

const EMPTY_SLOT: EquipmentSlotInfo = { name: null, entityId: null, fgColor: null, glyph: null };

function emptyEquipment(): PlayerStatus['equipment'] {
  return {
    amulet: EMPTY_SLOT,
    body: EMPTY_SLOT,
    cloak: EMPTY_SLOT,
    feet: EMPTY_SLOT,
    hands: EMPTY_SLOT,
    head: EMPTY_SLOT,
    mainHand: EMPTY_SLOT,
    offHand: EMPTY_SLOT,
    ring1: EMPTY_SLOT,
    ring2: EMPTY_SLOT,
  };
}

function buildEquipmentPreview(classId: string | undefined): PlayerStatus['equipment'] {
  const eq = emptyEquipment();
  if (!classId)
    return eq;

  for (const entry of getGameClass(classId).startingEquipment) {
    const template = materialItem(entry.baseTypeId, entry.materialId);
    const r = template.components!.renderables as Renderable;
    const e = template.components!.equippables as Equippable;
    const slot = e.slot as EquipmentSlot & keyof PlayerStatus['equipment'];
    eq[slot] = {
      name: r.name,
      armorStats: e.armorStats,
      entityId: NO_ENTITY, // the preview has no world; any non-null id marks the slot occupied
      fgColor: r.fgColor,
      glyph: r.glyph,
      materialId: r.materialId,
      requirements: e.requirements,
      shieldStats: e.shieldStats,
      spriteKey: r.spriteKey,
      spriteTags: r.spriteTags,
      weaponStats: e.weaponStats,
    };
  }
  return eq;
}

function RaceSprite({ race }: { race: Race }) {
  const url = resolveSpriteUrl(race.glyph, race.id);
  if (!url)
    return null;
  return <img class={styles.listItemSprite} src={url} alt="" />;
}

export function CharacterCreation() {
  const engine = useEngine();

  const playableRaces = useMemo(() => {
    const races = getAllRaces().filter(r => r.playable);
    return races
      .toSorted((a, b) => a.name.localeCompare(b.name))
      .toSorted((a, b) => {
        if (a.id === DEFAULT_RACE_ID)
          return -1;
        if (b.id === DEFAULT_RACE_ID)
          return 1;
        return 0;
      });
  }, []);
  const allClasses = useMemo(() => {
    return getAllClasses()
      .toSorted((a, b) => a.name.localeCompare(b.name))
      .toSorted((a, b) => {
        if (a.id === DEFAULT_CLASS_ID)
          return -1;
        if (b.id === DEFAULT_CLASS_ID)
          return 1;
        return 0;
      });
  }, []);
  const allClassIds = useMemo(() => getAllClassIds(), []);
  const baselineStats = useMemo(() => getBaselineStats(), []);

  const [name, setName] = useState('');
  const [raceId, setRaceId] = useState(DEFAULT_RACE_ID);
  const [classId, setClassId] = useState<string | undefined>(DEFAULT_CLASS_ID);
  const [mode, setMode] = useState<SaveMode>('permadeath');

  const selectedRace = useMemo(() => getRace(raceId), [raceId]);
  const validClassIds = useMemo(() => new Set(getValidClassIds(selectedRace, allClassIds)), [selectedRace, allClassIds]);

  // Auto-correct class when race changes and current class becomes invalid
  const effectiveClassId = classId && validClassIds.has(classId) ? classId : undefined;

  const attributes = useMemo(() => ({ ...selectedRace.baseStats }), [selectedRace]);
  const maxHp = useMemo(() => deriveMaxHp(raceId, attributes, 1), [raceId, attributes]);
  const maxMp = useMemo(() => deriveMaxMp(raceId, attributes, 1), [raceId, attributes]);

  const baselineHp = useMemo(() => deriveMaxHp(BASELINE_RACE_ID, baselineStats, 1), [baselineStats]);
  const baselineMp = useMemo(() => deriveMaxMp(BASELINE_RACE_ID, baselineStats, 1), [baselineStats]);

  const spriteUrl = useMemo(
    () => resolveSpriteUrl(selectedRace.glyph, raceId, effectiveClassId),
    [selectedRace, raceId, effectiveClassId],
  );

  const equipmentPreview = useMemo(() => buildEquipmentPreview(effectiveClassId), [effectiveClassId]);

  const canStart = !requiresClass(selectedRace) || !!effectiveClassId;

  function handleRandomName(): void {
    const usedNames = new Set(saveIndex.value.filter(s => s.metadata).map(s => s.metadata!.characterName));
    setName(generateName(usedNames));
  }

  function handleSelectRace(race: Race): void {
    setRaceId(race.id);
    if (classId && !isClassAllowed(race, classId)) {
      const valid = getValidClassIds(race, allClassIds);
      setClassId(valid.at(0));
    }
  }

  function handleSelectClass(cls: GameClass): void {
    if (!validClassIds.has(cls.id))
      return;
    setClassId(cls.id);
  }

  function handleStart(): void {
    engine.onNewGame({ name, classId: effectiveClassId, mode, raceId });
  }

  function renderRaceDeltas(race: Race): preact.JSX.Element | null {
    const deltas = STAT_ORDER
      .map((key) => {
        const diff = race.baseStats[key] - baselineStats[key];
        if (diff === 0)
          return null;
        const sign = diff > 0 ? '+' : '';
        const cls = diff > 0 ? styles.statUp : styles.statDown;
        return (
          <span key={key} class={cls}>
            {sign}
            {diff}
            {' '}
            {STAT_LABELS[key]}
          </span>
        );
      })
      .filter(Boolean);

    if (deltas.length === 0)
      return null;
    return <>{deltas}</>;
  }

  function renderClassSprite(cls: GameClass): preact.JSX.Element | null {
    if (!validClassIds.has(cls.id))
      return null;
    const url = resolveSpriteUrl(selectedRace.glyph, raceId, cls.id);
    if (!url)
      return null;
    return <img class={styles.listItemSprite} src={url} alt="" />;
  }

  return (
    <Overlay variant="opaque">
      <OverlayContent class={styles.screen}>
        <OverlayHeading>Create Character</OverlayHeading>

        {/* Name row */}
        <div class={styles.nameRow}>
          <span class={styles.nameLabel}>Name</span>
          <input
            class={styles.nameInput}
            type="text"
            maxLength={30}
            placeholder="Leave blank for random"
            value={name}
            onInput={e => setName((e.target as HTMLInputElement).value)}
          />
          <button class={styles.randomBtn} onClick={handleRandomName} title="Generate random name" type="button">
            🎲
          </button>
        </div>

        {/* Three columns */}
        <div class={styles.columns}>
          {/* Race list */}
          <div class={styles.listColumn}>
            <div class={styles.listHeading}>Race</div>
            <div class={styles.listScroll}>
              {playableRaces.map(race => (
                <div
                  key={race.id}
                  class={`${styles.listItem} ${race.id === raceId ? styles.listItemSelected : ''}`}
                  onClick={() => handleSelectRace(race)}
                >
                  <div class={styles.listItemHeader}>
                    <RaceSprite race={race} />
                    <span class={styles.listItemName}>{race.name}</span>
                  </div>
                  <div class={styles.listItemStats}>
                    {renderRaceDeltas(race)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Class list */}
          <div class={styles.listColumn}>
            <div class={styles.listHeading}>Class</div>
            <div class={styles.listScroll}>
              {allClasses.map((cls) => {
                const allowed = validClassIds.has(cls.id);
                const selected = cls.id === effectiveClassId;
                return (
                  <div
                    key={cls.id}
                    class={[
                      styles.listItem,
                      selected ? styles.listItemSelected : '',
                      !allowed ? styles.listItemDisabled : '',
                    ].join(' ')}
                    onClick={() => handleSelectClass(cls)}
                  >
                    <div class={styles.listItemHeader}>
                      {renderClassSprite(cls)}
                      <span class={styles.listItemName}>{cls.name}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Preview */}
          <div class={styles.preview}>
            {spriteUrl && (
              <img class={styles.previewSprite} src={spriteUrl} alt="Character preview" />
            )}
            <div class={styles.previewTitle}>
              {selectedRace.name}
              {effectiveClassId ? ` ${allClasses.find(c => c.id === effectiveClassId)?.name ?? ''}` : ''}
            </div>
            <div class={styles.sectionHeading}>Base Stats</div>
            <div class={styles.previewStats}>
              {STAT_ORDER.map(key => (
                <div key={key} class={styles.previewStatRow}>
                  <span class={styles.previewStatLabel}>{STAT_LABELS[key]}</span>
                  <span class={`${styles.previewStatValue} ${statDeltaClass(attributes[key], baselineStats[key])}`}>
                    {attributes[key]}
                    {formatDelta(attributes[key], baselineStats[key]) && (
                      <>
                        {' '}
                        (
                        {formatDelta(attributes[key], baselineStats[key])}
                        )
                      </>
                    )}
                  </span>
                </div>
              ))}
            </div>
            <div class={styles.previewDerived}>
              <span>
                <span class={styles.previewDerivedLabel}>HP </span>
                <span class={`${styles.previewDerivedValue} ${statDeltaClass(maxHp, baselineHp)}`}>{maxHp}</span>
              </span>
              <span>
                <span class={styles.previewDerivedLabel}>MP </span>
                <span class={`${styles.previewDerivedValue} ${statDeltaClass(maxMp, baselineMp)}`}>{maxMp}</span>
              </span>
            </div>
            {effectiveClassId && (
              <div class={styles.equipSection}>
                <div class={styles.equipHeading}>Starting Equipment</div>
                <EquipmentGrid equipment={equipmentPreview} readOnly />
              </div>
            )}
          </div>
        </div>

        {/* Mode toggle */}
        <div class={styles.modeRow}>
          <div style={{ display: 'flex' }}>
            <button
              class={`${styles.modeBtn} ${styles.modeBtnPermadeath} ${mode === 'permadeath' ? styles.modeBtnActive : ''}`}
              onClick={() => setMode('permadeath')}
              type="button"
            >
              Permadeath
            </button>
            <button
              class={`${styles.modeBtn} ${mode === 'adventure' ? styles.modeBtnActive : ''}`}
              onClick={() => setMode('adventure')}
              type="button"
            >
              Adventure
            </button>
          </div>
          <div class={styles.modeDesc}>
            {mode === 'permadeath'
              ? 'The intended experience. Death is permanent.'
              : 'Casual mode. Manual saves allowed, no deletion on death.'}
          </div>
        </div>

        {/* Actions */}
        <div class={styles.actions}>
          <MenuButton variant="dim" onClick={() => popScreen()}>
            ← Back
          </MenuButton>
          <MenuButton disabled={!canStart} onClick={handleStart}>
            Start Game →
          </MenuButton>
        </div>
      </OverlayContent>
      <ItemTooltipOverlay />
    </Overlay>
  );
}
