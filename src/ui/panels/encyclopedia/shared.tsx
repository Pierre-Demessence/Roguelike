import type { BaseType, Material } from '@/types/material';

import { EquipmentSlot } from '@/components/equipment';
import { materialItemWeight } from '@/content/builders';
import { getBaseType, getMaterial } from '@/content/registry';
import { formatDice } from '@/mechanics/dice';
import { resolveSpriteUrl } from '@/rendering/sprite-urls';
import { computeDisplayName, effectiveItemTags } from '@/types/material';
import { diceDisplayMode, rendererType } from '@/ui/store';

import styles from './EncyclopediaPanel.module.css';

export type TabId = 'races' | 'classes' | 'items' | 'materials' | 'consumables';

export interface TabDef {
  id: TabId;
  label: string;
}

export const TABS: TabDef[] = [
  { id: 'races', label: 'Races' },
  { id: 'classes', label: 'Classes' },
  { id: 'items', label: 'Items' },
  { id: 'materials', label: 'Materials' },
  { id: 'consumables', label: 'Consumables' },
];

// Cross-tab navigation handler (registered by EncyclopediaPanel)
type NavHandler = (tab: TabId, selectedId: string) => void;
let globalNavHandler: NavHandler | null = null;

export function registerNavHandler(handler: NavHandler | null) {
  globalNavHandler = handler;
}

export function navigateTo(tab: TabId, id: string) {
  globalNavHandler?.(tab, id);
}

export const SLOT_LABELS: Record<string, string> = {
  [EquipmentSlot.Amulet]: 'Amulet',
  [EquipmentSlot.Body]: 'Body',
  [EquipmentSlot.Cloak]: 'Cloak',
  [EquipmentSlot.Feet]: 'Feet',
  [EquipmentSlot.Hands]: 'Hands',
  [EquipmentSlot.Head]: 'Head',
  [EquipmentSlot.MainHand]: 'Main Hand',
  [EquipmentSlot.OffHand]: 'Off Hand',
  [EquipmentSlot.Ring1]: 'Ring',
  [EquipmentSlot.Ring2]: 'Ring',
};

// Renders a sprite <img> when tiles are active, otherwise a colored ASCII glyph
export function EntitySprite({ fgColor, glyph, large, materialId, spriteKey, spriteTags }: {
  glyph: string;
  fgColor?: string;
  spriteKey?: string;
  materialId?: string;
  spriteTags?: readonly string[];
  large?: boolean;
}) {
  if (rendererType.value === 'tiles') {
    const url = resolveSpriteUrl(glyph, spriteKey, materialId, spriteTags);
    if (url) {
      return (
        <img
          class={large ? styles.detailSpriteIcon : styles.spriteIcon}
          src={url}
          alt={glyph}
          draggable={false}
        />
      );
    }
  }
  return (
    <span class={large ? styles.detailGlyph : styles.glyph} style={{ color: fgColor }}>
      {glyph}
    </span>
  );
}

export function StatRow({ label, modifier, value }: { label: string; value: string | number; modifier?: number }) {
  let cls = styles.statValue;
  if (modifier !== undefined) {
    if (modifier > 0)
      cls = styles.statPositive;
    else if (modifier < 0)
      cls = styles.statNegative;
  }
  return (
    <div class={styles.statRow}>
      <span class={styles.statLabel}>{label}</span>
      <span class={cls}>{value}</span>
    </div>
  );
}

export function Swatch({ color }: { color: string }) {
  return <span class={styles.swatch} style={{ backgroundColor: color }} />;
}

function safeGetBaseType(id: string): BaseType | null {
  try {
    return getBaseType(id);
  }
  catch {
    return null;
  }
}

function safeGetMaterial(id: string): Material | null {
  try {
    return getMaterial(id);
  }
  catch {
    return null;
  }
}

export function EquipmentEntry({ baseTypeId, materialId }: { baseTypeId: string; materialId: string }) {
  const bt = safeGetBaseType(baseTypeId);
  const mat = safeGetMaterial(materialId);

  if (!bt || !mat) {
    return (
      <div class={styles.statRow}>
        <span class={styles.statLabel}>???</span>
        <span class={styles.statValue}>
          {materialId}
          {' '}
          {baseTypeId}
        </span>
      </div>
    );
  }

  return (
    <div class={styles.statRow}>
      <span class={styles.statLabel}>{SLOT_LABELS[bt.slot] ?? bt.slot}</span>
      <span
        class={`${styles.statValue} ${styles.statClickable}`}
        onClick={() => navigateTo('items', bt.id)}
      >
        <EntitySprite glyph={bt.glyph} fgColor={mat.fgColor} spriteKey={bt.id} materialId={mat.id} spriteTags={effectiveItemTags(bt, mat)} />
        {' '}
        {computeDisplayName(bt, mat)}
      </span>
    </div>
  );
}

// ── Stat computation helpers ──

export function computeWeaponStats(bt: BaseType, mat: Material) {
  return {
    accuracyBonus: bt.accuracyBonus ?? 0,
    armorPenFlat: bt.armorPenFlat ?? 0,
    baseCritChance: bt.baseCritChance ?? 0,
    blockBypass: bt.blockBypass ?? 0,
    critMultiplier: bt.critMultiplier ?? 2,
    damageBonus: mat.damageMod ?? 0,
    damageDice: bt.damageDice ?? 1,
    damageSides: bt.damageSides ?? 4,
    twoHanded: bt.twoHanded ?? false,
  };
}

export function computeArmorStats(bt: BaseType, mat: Material) {
  return {
    acBonus: (bt.acBonus ?? 0) + (mat.acMod ?? 0),
    evBonus: (bt.evBonus ?? 0) + (mat.evMod ?? 0),
  };
}

export function computeShieldStats(bt: BaseType, mat: Material) {
  return {
    blockChance: bt.blockChance ?? 0,
    blockValue: (bt.blockValue ?? 0) + (mat.blockValueMod ?? 0),
    maxBlocksPerTurn: bt.maxBlocksPerTurn ?? 1,
  };
}

// ── Stat block components (used by Items & Materials tabs) ──

export function WeaponStatsBlock({ bt, mat }: { bt: BaseType; mat: Material }) {
  const s = computeWeaponStats(bt, mat);
  const mode = diceDisplayMode.value;
  return (
    <div class={styles.section}>
      <div class={styles.statGrid}>
        <StatRow label="Damage" value={formatDice(s.damageDice, s.damageSides, s.damageBonus, mode)} modifier={s.damageBonus} />
        <StatRow label="Accuracy" value={s.accuracyBonus >= 0 ? `+${s.accuracyBonus}` : `${s.accuracyBonus}`} modifier={s.accuracyBonus} />
        <StatRow label="Crit" value={`${s.baseCritChance}%`} />
        <StatRow label="Crit×" value={`${s.critMultiplier}`} />
        {s.blockBypass > 0 && <StatRow label="Blk Bypass" value={`${s.blockBypass}%`} />}
        {s.armorPenFlat > 0 && <StatRow label="Armor Pen" value={`${s.armorPenFlat}`} />}
        {s.twoHanded && <StatRow label="Hands" value="Two-handed" />}
        <StatRow label="Weight" value={materialItemWeight(bt, mat)} />
      </div>
    </div>
  );
}

export function ArmorStatsBlock({ bt, mat }: { bt: BaseType; mat: Material }) {
  const s = computeArmorStats(bt, mat);
  return (
    <div class={styles.section}>
      <div class={styles.statGrid}>
        <StatRow label="AC" value={s.acBonus >= 0 ? `+${s.acBonus}` : `${s.acBonus}`} modifier={s.acBonus} />
        <StatRow label="Evasion" value={s.evBonus >= 0 ? `+${s.evBonus}` : `${s.evBonus}`} modifier={s.evBonus} />
        <StatRow label="Weight" value={materialItemWeight(bt, mat)} />
      </div>
    </div>
  );
}

export function ShieldStatsBlock({ bt, mat }: { bt: BaseType; mat: Material }) {
  const s = computeShieldStats(bt, mat);
  return (
    <div class={styles.section}>
      <div class={styles.statGrid}>
        <StatRow label="Block %" value={`${s.blockChance}%`} />
        <StatRow label="Block Value" value={s.blockValue} />
        <StatRow label="Blocks/Turn" value={s.maxBlocksPerTurn} />
        <StatRow label="Weight" value={materialItemWeight(bt, mat)} />
      </div>
    </div>
  );
}

export function CombinedItemStats({ bt, mat }: { bt: BaseType; mat: Material }) {
  const name = computeDisplayName(bt, mat);

  return (
    <div class={styles.comboResult}>
      <div class={styles.detailHeader}>
        <EntitySprite glyph={bt.glyph} fgColor={mat.fgColor} spriteKey={bt.id} materialId={mat.id} spriteTags={effectiveItemTags(bt, mat)} large />
        <span class={styles.detailName}>{name}</span>
      </div>
      {bt.category === 'weapon' && <WeaponStatsBlock bt={bt} mat={mat} />}
      {bt.category === 'armor' && <ArmorStatsBlock bt={bt} mat={mat} />}
      {bt.category === 'accessory' && <ArmorStatsBlock bt={bt} mat={mat} />}
      {bt.category === 'shield' && <ShieldStatsBlock bt={bt} mat={mat} />}
    </div>
  );
}
