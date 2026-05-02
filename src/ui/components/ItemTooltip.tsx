import type { ArmorStats, EquipmentSlot, EquipRequirements, ShieldStats, WeaponStats } from '@/components/equipment';
import type { ItemEffect } from '@/components/item-effect';

import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';

import { formatDice } from '@/mechanics/dice';
import { computeTooltipPosition } from '@/ui/components/tooltip-position';
import { diceDisplayMode, hoveredItemTooltip, mouseClientPos } from '@/ui/store';

import tt from './tooltip.module.css';

const SLOT_DISPLAY_NAMES: Record<string, string> = {
  amulet: 'Amulet',
  body: 'Body',
  cloak: 'Cloak',
  feet: 'Feet',
  hands: 'Hands',
  head: 'Head',
  mainHand: 'Main Hand',
  offHand: 'Off Hand',
  ring1: 'Ring 1',
  ring2: 'Ring 2',
};

export function slotDisplayName(slot: EquipmentSlot | string): string {
  return SLOT_DISPLAY_NAMES[slot] ?? slot;
}

interface ItemTooltipProps {
  name: string;
  armorStats?: ArmorStats;
  fgColor: string;
  itemEffect?: ItemEffect;
  power?: number;
  requirements?: EquipRequirements;
  shieldStats?: ShieldStats;
  slot?: EquipmentSlot | null;
  weaponStats?: WeaponStats;
  weight?: number;
}

export function ItemTooltip({ name, armorStats, fgColor, itemEffect, power, requirements, shieldStats, slot, weaponStats, weight }: ItemTooltipProps) {
  const categoryLabel = weaponStats
    ? 'Weapon'
    : shieldStats
      ? 'Shield'
      : armorStats
        ? 'Armor'
        : itemEffect
          ? 'Consumable'
          : 'Item';

  const slotLabel = slot ? slotDisplayName(slot) : null;

  return (
    <div class={`${tt.tooltip} ${tt.item}`}>
      <div class={tt.name} style={{ color: fgColor }}>{name}</div>
      <hr class={tt.separator} />
      <div class={tt.category}>
        {categoryLabel}
        {slotLabel && ` · ${slotLabel}`}
      </div>
      {import.meta.env.DEV && power != null && <DevPowerBlock power={power} />}

      {weaponStats && <WeaponStatsBlock stats={weaponStats} />}
      {armorStats && <ArmorStatsBlock stats={armorStats} />}
      {shieldStats && <ShieldStatsBlock stats={shieldStats} />}
      {itemEffect && <EffectBlock effect={itemEffect} />}
      {weight != null && weight > 0 && <WeightBlock weight={weight} />}
      {requirements && <RequirementsBlock requirements={requirements} />}
    </div>
  );
}

export function DevPowerBlock({ power }: { power: number }) {
  return (
    <div style={{ color: '#888', fontSize: '0.8rem', fontStyle: 'italic', marginTop: '0.2rem' }}>
      <span style={{ color: '#777' }}>P (dev)</span>
      {' '}
      <span style={{ color: '#bbb' }}>{power.toFixed(2)}</span>
    </div>
  );
}

export function WeaponStatsBlock({ stats }: { stats: WeaponStats }) {
  const diceLabel = formatDice(stats.damageDice, stats.damageSides, stats.damageBonus, diceDisplayMode.value);

  return (
    <div class={tt.stats}>
      <StatRow label="Damage" value={diceLabel} />
      {stats.accuracyBonus !== 0 && <StatRow label="Accuracy" value={signed(stats.accuracyBonus)} />}
      {(stats.baseCritChance > 0 || stats.critMultiplier !== 2) && (
        <StatRow label="Crit" value={`${stats.baseCritChance}% (×${stats.critMultiplier.toFixed(1)})`} />
      )}
      {stats.armorPenFlat > 0 && <StatRow label="Armor Pen" value={`${stats.armorPenFlat} flat`} />}
      {stats.armorPenPercent > 0 && <StatRow label="Armor Pen" value={`${stats.armorPenPercent}%`} />}
      {stats.blockBypass > 0 && <StatRow label="Block Bypass" value={`${stats.blockBypass}%`} />}
      {stats.twoHanded && <StatRow label="Two-Handed" value="Yes" />}
    </div>
  );
}

export function ArmorStatsBlock({ stats }: { stats: ArmorStats }) {
  return (
    <div class={tt.stats}>
      {stats.acBonus !== 0 && <StatRow label="AC" value={signed(stats.acBonus)} />}
      {stats.evBonus !== 0 && <StatRow label="EV" value={signed(stats.evBonus)} />}
    </div>
  );
}

export function ShieldStatsBlock({ stats }: { stats: ShieldStats }) {
  return (
    <div class={tt.stats}>
      <StatRow label="Block" value={`${stats.blockChance}%`} />
      <StatRow label="Block Val" value={String(stats.blockValue)} />
      <StatRow label="Blocks/Turn" value={String(stats.maxBlocksPerTurn)} />
    </div>
  );
}

export function EffectBlock({ effect }: { effect: ItemEffect }) {
  if (effect.type === 'heal') {
    return (
      <div class={tt.stats}>
        <StatRow label="Heals" value={`${effect.amount} HP`} />
      </div>
    );
  }
  return null;
}

export function WeightBlock({ weight }: { weight: number }) {
  return (
    <div class={tt.stats}>
      <StatRow label="Weight" value={weight.toFixed(1)} />
    </div>
  );
}

export function RequirementsBlock({ requirements }: { requirements: EquipRequirements }) {
  const parts: string[] = [];
  if (requirements.str)
    parts.push(`STR ${requirements.str}`);
  if (requirements.dex)
    parts.push(`DEX ${requirements.dex}`);
  if (requirements.int)
    parts.push(`INT ${requirements.int}`);
  if (requirements.agi)
    parts.push(`AGI ${requirements.agi}`);

  if (parts.length === 0)
    return null;

  return (
    <div class={tt.requirements}>
      Requires:
      {' '}
      {parts.join(', ')}
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div class={tt.stat}>
      <span class={tt.statLabel}>{label}</span>
      <span class={tt.statValue}>{value}</span>
    </div>
  );
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

export function EmptySlotTooltip({ slotKey }: { slotKey: string }) {
  return (
    <div class={`${tt.tooltip} ${tt.item} ${tt.emptySlot}`}>
      <div class={tt.name}>{slotDisplayName(slotKey)}</div>
    </div>
  );
}

export function ItemTooltipOverlay() {
  const data = hoveredItemTooltip.value;
  const mouse = mouseClientPos.value;
  const ref = useRef<HTMLDivElement>(null);

  const stableData = useMemo(() => data, [
    data?.name,
    data?.fgColor,
    data?.slot,
    data?.slotKey,
    data?.isEmpty,
    data?.weaponStats,
    data?.armorStats,
    data?.shieldStats,
    data?.itemEffect,
    data?.power,
    data?.requirements,
    data?.weight,
  ]);

  useLayoutEffect(() => {
    if (!ref.current || !stableData)
      return;
    const rect = ref.current.getBoundingClientRect();
    const pos = computeTooltipPosition(mouse.x, mouse.y, rect.width, rect.height);
    ref.current.style.left = `${pos.left}px`;
    ref.current.style.top = `${pos.top}px`;
    ref.current.style.visibility = 'visible';
  });

  if (!stableData)
    return null;

  if (stableData.isEmpty && stableData.slotKey) {
    return (
      <div
        ref={ref}
        class={`${tt.tooltip} ${tt.item} ${tt.emptySlot}`}
        style={{ left: '0px', pointerEvents: 'none', position: 'fixed', top: '0px', visibility: 'hidden', zIndex: 100 }}
      >
        <div class={tt.name}>{slotDisplayName(stableData.slotKey)}</div>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      style={{ left: '0px', pointerEvents: 'none', position: 'fixed', top: '0px', visibility: 'hidden', zIndex: 100 }}
    >
      <ItemTooltip
        name={stableData.name}
        fgColor={stableData.fgColor}
        slot={stableData.slot}
        weaponStats={stableData.weaponStats}
        armorStats={stableData.armorStats}
        shieldStats={stableData.shieldStats}
        itemEffect={stableData.itemEffect}
        power={stableData.power}
        requirements={stableData.requirements}
        weight={stableData.weight}
      />
    </div>
  );
}
