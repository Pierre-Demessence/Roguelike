import { useCallback } from 'preact/hooks';

import { DevPowerBreakdown } from '@/ui/components/DevPowerBreakdown';
import { EntityStatBlock } from '@/ui/components/entity-stats';
import { EquipmentGrid, ItemIcon } from '@/ui/components/equipment-grid';
import { FloatingPanel } from '@/ui/components/FloatingPanel';
import { closeDynamicPanel, inspectPanelId } from '@/ui/panel-manager';
import { inspectedEntities } from '@/ui/store';

import styles from './InspectPanel.module.css';

interface InspectPanelProps {
  entityId: number;
}

export function InspectPanel({ entityId }: InspectPanelProps) {
  const status = inspectedEntities.value.get(entityId);

  const onClose = useCallback(() => {
    const map = new Map(inspectedEntities.value);
    map.delete(entityId);
    inspectedEntities.value = map;
    closeDynamicPanel(inspectPanelId(entityId));
  }, [entityId]);

  if (!status)
    return null;

  const subtitle = [
    `Lvl ${status.level}`,
    status.raceName,
    status.className,
  ].filter(Boolean).join('  ');

  const title = `${status.name ?? 'Unknown'} — Inspect`;

  return (
    <FloatingPanel id={inspectPanelId(entityId)} title={title} minW={320} minH={100} onClose={onClose}>
      <div class={styles.root}>
        <div class={styles.header}>
          {status.glyph && (
            <div class={styles.icon}>
              <ItemIcon glyph={status.glyph} fgColor={status.fgColor ?? '#fff'} spriteKey={status.spriteKey} materialId={status.materialId} spriteTags={status.spriteTags} />
            </div>
          )}
          {subtitle && <div class={styles.subtitle}>{subtitle}</div>}
          {import.meta.env.DEV && status.power != null && (
            <DevPowerBreakdown rows={status.powerBreakdown ?? []} total={status.power} />
          )}
        </div>

        <div class={styles.body}>
          {status.equipment && (
            <div class={styles.equipment}>
              <EquipmentGrid equipment={status.equipment} readOnly />
            </div>
          )}

          <EntityStatBlock status={status} />
        </div>
      </div>
    </FloatingPanel>
  );
}
