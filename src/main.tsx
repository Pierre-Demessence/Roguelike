import { render } from 'preact';

import { Game } from '@/game/game';
import { migrateLegacySaves } from '@/persistence/legacy-migration';
import { migrateOldKeys } from '@/persistence/settings';
import { App } from '@/ui/App';
import { initPanelKeys } from '@/ui/panel-keys';
import { initPanelManager } from '@/ui/panel-manager';
import { gameState, hoveredTile, mouseClientPos } from '@/ui/store';

import './style.css';

migrateOldKeys();
migrateLegacySaves();

const canvas = document.getElementById('game') as HTMLCanvasElement;
const engine = new Game(canvas);
const actions = engine.getActions();

initPanelKeys();
initPanelManager();

document.addEventListener('mousemove', (e) => {
  mouseClientPos.value = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener('dragover', (e) => {
  e.preventDefault();
  e.dataTransfer!.dropEffect = 'move';
});

let justDropped = false;

canvas.addEventListener('drop', (e) => {
  e.preventDefault();
  justDropped = true;
  const raw = e.dataTransfer?.getData('text/plain');
  if (!raw)
    return;
  try {
    const data = JSON.parse(raw) as { source?: string; index?: number };
    if (data.source === 'inventory' && data.index !== undefined) {
      actions.submitAction({ itemIndex: data.index, type: 'dropItem' });
    }
  }
  catch { /* invalid drag data */ }
});

function pixelToTile(offsetX: number, offsetY: number): { x: number; y: number } {
  const cam = actions.getCamera();
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: Math.floor((offsetX * scaleX) / cam.cellW) + cam.camX,
    y: Math.floor((offsetY * scaleY) / cam.cellH) + cam.camY,
  };
}

canvas.addEventListener('mousemove', (e) => {
  const tile = pixelToTile(e.offsetX, e.offsetY);
  const prev = hoveredTile.peek();
  if (prev && prev.x === tile.x && prev.y === tile.y)
    return;
  hoveredTile.value = tile;
  actions.requestRender();
});

canvas.addEventListener('mouseleave', () => {
  if (hoveredTile.peek() === null)
    return;
  hoveredTile.value = null;
  actions.requestRender();
});

canvas.addEventListener('click', (e) => {
  if (justDropped) {
    justDropped = false;
    return;
  }
  if (gameState.peek() !== 'playing')
    return;

  const tile = pixelToTile(e.offsetX, e.offsetY);
  const cam = actions.getCamera();
  const playerX = cam.camX + Math.floor(cam.vpW / 2);
  const playerY = cam.camY + Math.floor(cam.vpH / 2);
  const dx = tile.x - playerX;
  const dy = tile.y - playerY;

  // Adjacent or same tile → single-step action
  if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
    actions.cancelAutoPath();
    actions.submitAction(tileToAction(tile.x, tile.y));
    return;
  }

  // Distant tile → auto-path (falls back to single-step if enemies visible)
  if (!actions.requestAutoPath(tile.x, tile.y)) {
    actions.submitAction(tileToAction(tile.x, tile.y));
  }
});

function tileToAction(tx: number, ty: number): import('@/types/actions').ActionType {
  const cam = actions.getCamera();
  const playerX = cam.camX + Math.floor(cam.vpW / 2);
  const playerY = cam.camY + Math.floor(cam.vpH / 2);

  if (tx === playerX && ty === playerY)
    return { type: 'wait' };

  const dx = Math.sign(tx - playerX);
  const dy = Math.sign(ty - playerY);
  return { dx, dy, type: 'move' };
}

const uiRoot = document.getElementById('ui-root')!;
render(<App actions={actions} />, uiRoot);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    engine.dispose();
  });
}
