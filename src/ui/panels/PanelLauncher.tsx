import type { StaticPanelId } from '@/ui/panel-manager';

import { FloatingPanel } from '@/ui/components/FloatingPanel';
import { panels, togglePanel } from '@/ui/panel-manager';
import { pushScreen } from '@/ui/store';

import styles from './PanelLauncher.module.css';

interface LauncherButton {
  icon: string;
  label: string;
  panelId?: StaticPanelId;
  action?: () => void;
}

const BUTTONS: LauncherButton[] = [
  { icon: '👤', label: 'Character', panelId: 'character' },
  { icon: '🎒', label: 'Inventory', panelId: 'inventory' },
  { icon: '📖', label: 'Encyclopedia', panelId: 'encyclopedia' },
  { icon: '📜', label: 'Log', panelId: 'message-log' },
  { icon: '🗺️', label: 'Map', panelId: 'minimap' },
  ...(import.meta.env.DEV ? [{ icon: '🛠️', label: 'DevTools', panelId: 'devtools' as const }] : []),
  { icon: '☰', label: 'Menu', action: () => pushScreen('pause-menu') },
];

export function PanelLauncher() {
  return (
    <FloatingPanel id="launcher" title="Panels" closable={false} minW={120} minH={50}>
      <div class={styles.grid}>
        {BUTTONS.map((btn) => {
          const isActive = btn.panelId ? panels.value[btn.panelId]?.open : false;
          const onClick = () => {
            if (btn.panelId)
              togglePanel(btn.panelId);
            else btn.action?.();
          };
          return (
            <button
              key={btn.label}
              class={`${styles.btn}${isActive ? ` ${styles.btnActive}` : ''}`}
              onClick={onClick}
              title={btn.label}
            >
              <span class={styles.icon}>{btn.icon}</span>
              <span class={styles.label}>{btn.label}</span>
            </button>
          );
        })}
      </div>
    </FloatingPanel>
  );
}
