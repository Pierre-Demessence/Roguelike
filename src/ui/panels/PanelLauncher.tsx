import type { PanelId } from '@/ui/panel-manager';

import { FloatingPanel } from '@/ui/components/FloatingPanel';
import { panels, togglePanel } from '@/ui/panel-manager';
import { pushScreen } from '@/ui/store';

interface LauncherButton {
  icon: string;
  label: string;
  panelId?: PanelId;
  action?: () => void;
}

const BUTTONS: LauncherButton[] = [
  { icon: '👤', label: 'Character', panelId: 'character' },
  { icon: '🎒', label: 'Inventory', panelId: 'inventory' },
  { icon: '📜', label: 'Log', panelId: 'message-log' },
  { icon: '☰', label: 'Menu', action: () => pushScreen('pause-menu') },
];

export function PanelLauncher() {
  return (
    <FloatingPanel id="launcher" title="Panels" closable={false} minW={120} minH={50}>
      <div class="launcher-grid">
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
              class={`launcher-btn${isActive ? ' launcher-btn--active' : ''}`}
              onClick={onClick}
              title={btn.label}
            >
              <span class="launcher-btn__icon">{btn.icon}</span>
              <span class="launcher-btn__label">{btn.label}</span>
            </button>
          );
        })}
      </div>
    </FloatingPanel>
  );
}
