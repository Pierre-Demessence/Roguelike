import { useCallback } from 'preact/hooks';

import { DevPowerBreakdown } from '@/ui/components/DevPowerBreakdown';
import { ItemIcon } from '@/ui/components/equipment-grid';
import { FloatingPanel } from '@/ui/components/FloatingPanel';
import { ArmorStatsBlock, EffectBlock, RequirementsBlock, ShieldStatsBlock, slotDisplayName, WeaponStatsBlock, WeightBlock } from '@/ui/components/ItemTooltip';
import { closeDynamicPanel, itemPanelId } from '@/ui/panel-manager';
import { inspectedItems } from '@/ui/store';

import styles from './ItemInspectPanel.module.css';

interface ItemInspectPanelProps {
  entityId: number;
}

export function ItemInspectPanel({ entityId }: ItemInspectPanelProps) {
  const status = inspectedItems.value.get(entityId);

  const onClose = useCallback(() => {
    const map = new Map(inspectedItems.value);
    map.delete(entityId);
    inspectedItems.value = map;
    closeDynamicPanel(itemPanelId(entityId));
  }, [entityId]);

  if (!status)
    return null;

  const categoryLabel = status.weaponStats
    ? 'Weapon'
    : status.shieldStats
      ? 'Shield'
      : status.armorStats
        ? 'Armor'
        : status.itemEffect
          ? 'Consumable'
          : 'Item';

  const slotLabel = status.slot ? slotDisplayName(status.slot) : null;
  const title = `${status.name} — Inspect`;

  return (
    <FloatingPanel id={itemPanelId(entityId)} title={title} minW={260} minH={80} onClose={onClose}>
      <div class={styles.root}>
        <div class={styles.header}>
          {status.glyph && (
            <div class={styles.icon}>
              <ItemIcon glyph={status.glyph} fgColor={status.fgColor} spriteKey={status.spriteKey} materialId={status.materialId} spriteTags={status.spriteTags} />
            </div>
          )}
          <div class={styles.name} style={{ color: status.fgColor }}>{status.name}</div>
          <div class={styles.category}>
            {categoryLabel}
            {slotLabel && ` · ${slotLabel}`}
          </div>
          {import.meta.env.DEV && status.power != null && (
            <DevPowerBreakdown rows={status.powerBreakdown ?? []} total={status.power} />
          )}
        </div>

        <div class={styles.body}>
          {status.weaponStats && <WeaponStatsBlock stats={status.weaponStats} />}
          {status.armorStats && <ArmorStatsBlock stats={status.armorStats} />}
          {status.shieldStats && <ShieldStatsBlock stats={status.shieldStats} />}
          {status.itemEffect && <EffectBlock effect={status.itemEffect} />}
          {status.weight != null && status.weight > 0 && <WeightBlock weight={status.weight} />}
          {status.requirements && <RequirementsBlock requirements={status.requirements} />}
        </div>
      </div>
    </FloatingPanel>
  );
}
