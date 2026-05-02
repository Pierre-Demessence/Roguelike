import { DevPowerBreakdown } from '@/ui/components/DevPowerBreakdown';
import { EntityStatBlock } from '@/ui/components/entity-stats';
import { EquipmentGrid } from '@/ui/components/equipment-grid';
import { FloatingPanel } from '@/ui/components/FloatingPanel';
import { playerStatus } from '@/ui/store';

import styles from './CharacterPanel.module.css';

export function CharacterPanel() {
  const status = playerStatus.value;
  if (!status)
    return null;

  const subtitle = [
    `Lvl ${status.level}`,
    `XP ${status.xp}/${status.xpToNextLevel}`,
    status.raceName,
    status.className,
  ].filter(Boolean).join('  ');

  return (
    <FloatingPanel id="character" title="Character (c)" minW={320} minH={100}>
      <div class={styles.root}>
        <div class={styles.header}>
          {status.characterName && (
            <div class={styles.name}>{status.characterName}</div>
          )}
          {subtitle && <div class={styles.subtitle}>{subtitle}</div>}
          {import.meta.env.DEV && status.power != null && (
            <DevPowerBreakdown rows={status.powerBreakdown ?? []} total={status.power} />
          )}
        </div>

        <div class={styles.body}>
          <div class={styles.equipment}>
            <EquipmentGrid />
            {status.encumbranceTier !== 'none' && (
              <div class={`${styles.encumbrance} ${styles[`encumbrance--${status.encumbranceTier}`]}`}>
                {status.encumbranceTier.charAt(0).toUpperCase() + status.encumbranceTier.slice(1)}
              </div>
            )}
          </div>

          <EntityStatBlock status={status} />
        </div>
      </div>
    </FloatingPanel>
  );
}
