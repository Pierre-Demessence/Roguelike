import { render } from 'preact';

import { EquipmentSlot } from '@/components/equipment';
import { Game } from '@/game/game';
import { hasRangedTag } from '@/mechanics/ranged';
import { loadPreferences } from '@/persistence/settings';
import { App } from '@/ui/App';
import { createClickSuppressor } from '@/ui/click-suppressor';
import { buildContextMenuEntries } from '@/ui/context-menu-entries';
import { initPanelKeys } from '@/ui/panel-keys';
import { initPanelManager } from '@/ui/panel-manager';
import { contextMenu, gameState, hoveredTile, mouseClientPos, playerStatus, targetingState } from '@/ui/store';
import { cancelTargeting, confirmTarget, updateTargetingHover } from '@/ui/targeting';

import './style.css';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const engine = new Game(canvas);
const actions = engine.getActions();

initPanelKeys();
initPanelManager();
loadPreferences();

document.addEventListener('mousemove', (e) => {
  mouseClientPos.value = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener('dragover', (e) => {
  e.preventDefault();
  e.dataTransfer!.dropEffect = 'move';
});

// A drag-drop can be followed by a click on some browsers, but usually is not, so the mark expires quickly.
const dropClick = createClickSuppressor(250);
// Long enough for a slow press; the mark only exists for presses that started on the canvas, which then click it.
const menuDismissClick = createClickSuppressor(1500);

// Fires before the ContextMenu component's document-capture mousedown handler
window.addEventListener('mousedown', (e) => {
  if (!contextMenu.peek())
    return;
  const menu = document.querySelector('[data-context-menu]');
  if (menu?.contains(e.target as Node))
    return;
  // Only a left press on the canvas is followed by a canvas click; a panel press or a right/middle press is not.
  if (e.target === canvas && e.button === 0)
    menuDismissClick.arm();
}, true);

canvas.addEventListener('drop', (e) => {
  e.preventDefault();
  dropClick.arm();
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

// Middle-mouse drag pans the camera. On the next player turn, the
// follow system snaps the camera back to the player automatically.
let panDragging = false;
let panLastX = 0;
let panLastY = 0;
let panAccumX = 0;
let panAccumY = 0;

canvas.addEventListener('mousemove', (e) => {
  const tile = pixelToTile(e.offsetX, e.offsetY);
  const prev = hoveredTile.peek();
  if (prev && prev.x === tile.x && prev.y === tile.y)
    return;
  hoveredTile.value = tile;

  if (targetingState.peek()) {
    const map = actions.getMap();
    if (map)
      updateTargetingHover(tile.x, tile.y, map);
  }

  actions.requestRender();
});

canvas.addEventListener('mouseleave', () => {
  if (hoveredTile.peek() === null)
    return;
  hoveredTile.value = null;
  actions.requestRender();
});

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 1)
    return;
  if (gameState.peek() !== 'playing')
    return;
  e.preventDefault(); // suppress browser middle-click autoscroll
  panDragging = true;
  panLastX = e.clientX;
  panLastY = e.clientY;
  panAccumX = 0;
  panAccumY = 0;
});

window.addEventListener('mousemove', (e) => {
  if (!panDragging)
    return;
  const cam = actions.getCamera();
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const pxDx = (e.clientX - panLastX) * scaleX;
  const pxDy = (e.clientY - panLastY) * scaleY;
  panLastX = e.clientX;
  panLastY = e.clientY;
  // Drag right → world slides right under cursor → camera moves LEFT.
  panAccumX -= pxDx / cam.cellW;
  panAccumY -= pxDy / cam.cellH;
  const tileDx = Math.trunc(panAccumX);
  const tileDy = Math.trunc(panAccumY);
  if (tileDx === 0 && tileDy === 0)
    return;
  panAccumX -= tileDx;
  panAccumY -= tileDy;
  actions.panCamera(tileDx, tileDy);
});

window.addEventListener('mouseup', (e) => {
  if (e.button !== 1)
    return;
  panDragging = false;
});

canvas.addEventListener('click', (e) => {
  // Evaluate both so a click consumes every mark, not just the first.
  const swallowDrop = dropClick.consume();
  const swallowMenuDismiss = menuDismissClick.consume();
  if (swallowDrop || swallowMenuDismiss)
    return;

  if (gameState.peek() !== 'playing')
    return;

  const tile = pixelToTile(e.offsetX, e.offsetY);

  if (targetingState.peek()) {
    const map = actions.getMap();
    if (map)
      confirmTarget(tile.x, tile.y, map);
    actions.requestRender();
    return;
  }

  const player = actions.getPlayerPosition();
  if (!player)
    return;
  const dx = tile.x - player.x;
  const dy = tile.y - player.y;

  // Adjacent or same tile → single-step action
  if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
    actions.cancelAutoPath();
    actions.submitAction(tileToAction(tile.x, tile.y));
    return;
  }

  // Ranged auto-fire: visible enemy + ranged weapon equipped + within range → fire
  const rangedShot = tryBuildRangedShot(tile.x, tile.y);
  if (rangedShot) {
    actions.cancelAutoPath();
    actions.submitAction(rangedShot);
    return;
  }

  // Distant tile → auto-path (plans via A* and steps tick-by-tick; cancels
  // on any visible enemy after each step, giving "1 step then stop" near
  // enemies). Falls back to a naive single-step only if no path exists
  // (e.g. clicked tile is unexplored / unreachable).
  if (!actions.requestAutoPath(tile.x, tile.y)) {
    actions.submitAction(tileToAction(tile.x, tile.y));
  }
});

function tryBuildRangedShot(tx: number, ty: number): import('@/types/actions').ActionType | null {
  const status = playerStatus.peek();
  if (!status)
    return null;

  const data = actions.getTileTooltipData(tx, ty);
  if (!data || !data.visible)
    return null;
  const enemy = data.entities.find(e => !e.isPlayer && !e.dead && e.level != null);
  if (!enemy)
    return null;

  let slot: EquipmentSlot | null = null;
  let range = 0;
  if (status.equipment.mainHand.weaponStats && hasRangedTag(status.equipment.mainHand.spriteTags)) {
    slot = EquipmentSlot.MainHand;
    range = status.equipment.mainHand.weaponStats.range ?? 1;
  }
  else if (status.equipment.offHand.weaponStats && hasRangedTag(status.equipment.offHand.spriteTags)) {
    slot = EquipmentSlot.OffHand;
    range = status.equipment.offHand.weaponStats.range ?? 1;
  }
  if (!slot)
    return null;

  const player = actions.getPlayerPosition();
  if (!player)
    return null;
  const dist = Math.max(Math.abs(tx - player.x), Math.abs(ty - player.y));
  if (dist < 1 || dist > range)
    return null;

  return { targetX: tx, targetY: ty, type: 'rangedAttack', weaponSlot: slot };
}

function tileToAction(tx: number, ty: number): import('@/types/actions').ActionType {
  const player = actions.getPlayerPosition();
  if (!player)
    return { type: 'wait' };

  if (tx === player.x && ty === player.y)
    return { type: 'wait' };

  const dx = Math.sign(tx - player.x);
  const dy = Math.sign(ty - player.y);
  return { dx, dy, type: 'move' };
}

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();

  if (targetingState.peek()) {
    cancelTargeting();
    return;
  }

  if (gameState.peek() !== 'playing')
    return;

  const tile = pixelToTile(e.offsetX, e.offsetY);
  const data = actions.getTileTooltipData(tile.x, tile.y);
  if (!data || !data.explored)
    return;

  const tileId = actions.getTileType(tile.x, tile.y);
  if (tileId == null)
    return;

  const player = actions.getPlayerPosition();
  if (!player)
    return;

  const entries = buildContextMenuEntries(
    tile.x,
    tile.y,
    player.x,
    player.y,
    data,
    tileId,
    { requestAutoPath: (x, y) => actions.requestAutoPath(x, y), submitAction: a => actions.submitAction(a) },
  );

  if (entries.length === 0)
    return;

  contextMenu.value = { clientX: e.clientX, clientY: e.clientY, entries };
});

const uiRoot = document.getElementById('ui-root')!;
render(<App actions={actions} />, uiRoot);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    engine.dispose();
  });
}
