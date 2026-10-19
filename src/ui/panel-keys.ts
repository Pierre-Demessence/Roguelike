import type { StaticPanelId } from '@/ui/panel-manager';

import { isIgnoredKey } from '@/ui/input';
import { togglePanel } from '@/ui/panel-manager';
import { gameState, topScreen } from '@/ui/store';

const PANEL_KEYS: Record<string, StaticPanelId> = {
  c: 'character',
  e: 'encyclopedia',
  i: 'inventory',
  l: 'message-log',
  m: 'minimap',
  ...(import.meta.env.DEV ? { b: 'power-budget' as const } : {}),
};

function handlePanelKey(e: KeyboardEvent): void {
  if (gameState.value !== 'playing')
    return;
  if (topScreen.value !== null)
    return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
    return;
  if (isIgnoredKey(e))
    return;

  const panelId = PANEL_KEYS[e.key];
  if (!panelId)
    return;

  e.preventDefault();
  togglePanel(panelId);
}

let initialized = false;

export function initPanelKeys(): void {
  if (initialized)
    return;
  initialized = true;
  window.addEventListener('keydown', handlePanelKey);
}
