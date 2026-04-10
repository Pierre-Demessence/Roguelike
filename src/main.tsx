import { render } from 'preact';
import { GameEngine } from '@/core/engine';
import { App } from '@/ui/App';
import { initPanelKeys } from '@/ui/panel-keys';
import { initPanelManager } from '@/ui/panel-manager';
import './style.css';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const engine = new GameEngine(canvas);
const actions = engine.getActions();

initPanelKeys();
initPanelManager();

canvas.addEventListener('dragover', (e) => {
  e.preventDefault();
  e.dataTransfer!.dropEffect = 'move';
});

canvas.addEventListener('drop', (e) => {
  e.preventDefault();
  const raw = e.dataTransfer?.getData('text/plain');
  if (!raw) return;
  try {
    const data = JSON.parse(raw) as { source?: string; index?: number };
    if (data.source === 'inventory' && data.index !== undefined) {
      actions.submitAction({ type: 'dropItem', itemIndex: data.index });
    }
  } catch { /* invalid drag data */ }
});

const uiRoot = document.getElementById('ui-root')!;
render(<App actions={actions} />, uiRoot);
