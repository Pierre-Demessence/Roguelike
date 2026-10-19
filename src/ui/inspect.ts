import type { EventBus } from '@pierre/ecs/event-bus';

import type { EntityId } from '@/components';
import type { World } from '@/game/world';
import type { GameEvent } from '@/types/events';
import type { EntityStatus } from '@/ui/store';

import { closeAllDynamic, closeDynamicPanel, inspectPanelId, itemPanelId } from '@/ui/panel-manager';
import { inspectedEntities, inspectedItems } from '@/ui/store';
import { computeEntityStatus } from '@/ui/ui-sync-listener';

/** Closes every inspect panel and forgets what they showed. */
export function clearInspected(): void {
  inspectedEntities.value = new Map();
  inspectedItems.value = new Map();
  closeAllDynamic();
}

function closeInspectedEntity(id: number): void {
  if (!inspectedEntities.value.has(id))
    return;
  const next = new Map(inspectedEntities.value);
  next.delete(id);
  inspectedEntities.value = next;
  closeDynamicPanel(inspectPanelId(id));
}

function closeInspectedItem(id: number): void {
  if (!inspectedItems.value.has(id))
    return;
  const next = new Map(inspectedItems.value);
  next.delete(id);
  inspectedItems.value = next;
  closeDynamicPanel(itemPanelId(id));
}

/** Re-reads every inspected creature from the live world; a creature that is gone loses its panel. */
function refreshInspectedEntities(world: World): void {
  if (inspectedEntities.value.size === 0)
    return;
  const next = new Map<number, EntityStatus>();
  const gone: number[] = [];
  for (const id of inspectedEntities.value.keys()) {
    // The store keys panels by plain number, as the panel ids carry them.
    const status = computeEntityStatus(world, id as EntityId);
    if (status)
      next.set(id, status);
    else
      gone.push(id);
  }
  inspectedEntities.value = next;
  for (const id of gone)
    closeDynamicPanel(inspectPanelId(id));
}

/**
 * Keeps the inspect panels truthful: data refreshes every turn, panels close
 * when their creature dies or their item is picked up, and all of them close
 * on a floor change because entity ids are recycled and would name other things.
 * Returns the composite unsubscribe.
 */
export function registerInspectListeners(events: EventBus<GameEvent>, getWorld: () => World): () => void {
  const offs = [
    events.on('EntityDied', event => closeInspectedEntity(event.entityId)),
    events.on('ItemPickedUp', event => closeInspectedItem(event.itemId)),
    events.on('LevelChanged', () => clearInspected()),
    events.on('TickCompleted', () => refreshInspectedEntities(getWorld())),
  ];
  return () => {
    for (const off of offs) off();
  };
}
