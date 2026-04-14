import { EntityStatBlock } from '@/ui/components/entity-stats';
import { EquipmentGrid } from '@/ui/components/equipment-grid';
import { FloatingPanel } from '@/ui/components/FloatingPanel';
import { inspectedEntity } from '@/ui/store';

import styles from './InspectPanel.module.css';

export function InspectPanel() {
  const status = inspectedEntity.value;
  if (!status)
    return null;

  const subtitle = [
    `Lvl ${status.level}`,
    status.raceName,
    status.className,
  ].filter(Boolean).join('  ');

  const title = `${status.name ?? 'Unknown'} — Inspect`;

  return (
    <FloatingPanel id="inspect" title={title} minW={320} minH={100}>
      <div class={styles.root}>
        <div class={styles.header}>
          {subtitle && <div class={styles.subtitle}>{subtitle}</div>}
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
