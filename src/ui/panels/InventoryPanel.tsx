import type { EquipmentSlot } from '@/components/equipment';
import type { InventoryItemInfo, PlayerStatus } from '@/ui/store';

import { useCallback, useState } from 'preact/hooks';

import { activeDragSlot, decodeDrag, encodeDrag, ItemIcon } from '@/ui/components/equipment-grid';
import { FloatingPanel } from '@/ui/components/FloatingPanel';
import itemSlotStyles from '@/ui/components/item-slot.module.css';
import { buildInventoryMenuEntries } from '@/ui/inventory-menu-entries';
import { contextMenu, hoveredItemTooltip, playerStatus } from '@/ui/store';
import { enterThrowTargeting } from '@/ui/throw-targeting';
import { useEngine } from '@/ui/UIContext';

import styles from './InventoryPanel.module.css';

function quickEquipSlot(item: InventoryItemInfo, equipment: PlayerStatus['equipment']): EquipmentSlot | null {
  const slots = item.equippableSlots.length > 0
    ? item.equippableSlots
    : item.equippableSlot ? [item.equippableSlot] : [];
  if (slots.length === 0)
    return null;

  const preferredSlot = item.equippableSlot && slots.includes(item.equippableSlot)
    ? item.equippableSlot
    : slots[0]!;
  if (slots.length === 1)
    return preferredSlot;
  if (equipment[preferredSlot].entityId === null)
    return preferredSlot;
  return slots.find(slot => equipment[slot].entityId === null) ?? preferredSlot;
}

function InvSlot({ index, item }: { item: InventoryItemInfo; index: number }) {
  const { getMap, getPlayerPosition, submitAction } = useEngine();
  const [dragOver, setDragOver] = useState(false);

  const onMouseEnter = useCallback(() => {
    hoveredItemTooltip.value = {
      name: item.name,
      armorStats: item.armorStats,
      enchantmentIds: item.enchantmentIds,
      enhancement: item.enhancement,
      fgColor: item.fgColor,
      itemEffect: item.itemEffect,
      power: item.power,
      requirements: item.requirements,
      shieldStats: item.shieldStats,
      slot: item.equippableSlot ?? undefined,
      weaponStats: item.weaponStats,
      weight: item.weight,
    };
  }, [item]);

  const onMouseLeave = useCallback(() => {
    hoveredItemTooltip.value = null;
  }, []);

  const onDragStart = useCallback((e: DragEvent) => {
    e.dataTransfer!.setData('text/plain', encodeDrag({ index, source: 'inventory' }));
    e.dataTransfer!.effectAllowed = 'move';
    activeDragSlot.value = item.equippableSlots.length > 0
      ? item.equippableSlots
      : item.equippableSlot ? [item.equippableSlot] : null;
    hoveredItemTooltip.value = null;
  }, [index, item.equippableSlot, item.equippableSlots]);

  const onDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'move';
  }, []);

  const onDragEnter = useCallback((e: DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const onDragLeave = useCallback(() => {
    setDragOver(false);
  }, []);

  const onDrop = useCallback((e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const data = decodeDrag(e.dataTransfer!.getData('text/plain'));
    if (!data)
      return;

    if (data.source === 'inventory' && data.index !== undefined && data.index !== index) {
      submitAction({ fromIndex: data.index, toIndex: index, type: 'reorderInventory' });
    }
    else if (data.source === 'equipment' && data.slot) {
      submitAction({ slot: data.slot, type: 'unequip' });
    }
  }, [index, submitAction]);

  const onDragEnd = useCallback(() => {
    activeDragSlot.value = null;
  }, []);

  const onDblClick = useCallback(() => {
    if (item.itemEffect) {
      submitAction({ itemIndex: index, type: 'useItem' });
    }
    else {
      const slot = quickEquipSlot(item, playerStatus.value!.equipment);
      if (slot)
        submitAction({ itemIndex: index, slot, type: 'equipToSlot' });
    }
  }, [index, item, submitAction]);

  const onContextMenu = useCallback((e: MouseEvent) => {
    e.preventDefault();
    const entries = buildInventoryMenuEntries(index, item, {
      submitAction,
      onThrow: (i, itm) => {
        const map = getMap();
        const pos = getPlayerPosition();
        if (map && pos)
          enterThrowTargeting(i, itm, submitAction, map, pos);
      },
    });
    if (entries.length > 0)
      contextMenu.value = { clientX: e.clientX, clientY: e.clientY, entries };
  }, [index, item, submitAction]);

  return (
    <div
      class={`${itemSlotStyles.slot} ${dragOver ? itemSlotStyles.dragOver : ''}`}
      draggable
      onDblClick={onDblClick}
      onContextMenu={onContextMenu}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <ItemIcon glyph={item.glyph} fgColor={item.fgColor} spriteKey={item.spriteKey} materialId={item.materialId} spriteTags={item.spriteTags} />
    </div>
  );
}

export function InventoryPanel() {
  const { submitAction } = useEngine();
  const status = playerStatus.value;
  const [invContainerOver, setInvContainerOver] = useState(false);

  const onInvContainerDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'move';
  }, []);

  const onInvContainerDragEnter = useCallback((e: DragEvent) => {
    e.preventDefault();
    setInvContainerOver(true);
  }, []);

  const onInvContainerDragLeave = useCallback(() => {
    setInvContainerOver(false);
  }, []);

  const onInvContainerDrop = useCallback((e: DragEvent) => {
    e.preventDefault();
    setInvContainerOver(false);
    const data = decodeDrag(e.dataTransfer!.getData('text/plain'));
    if (data?.source === 'equipment' && data.slot) {
      submitAction({ slot: data.slot, type: 'unequip' });
    }
  }, [submitAction]);

  if (!status)
    return null;

  return (
    <FloatingPanel id="inventory" title="Inventory (i)" minW={160} minH={80}>
      <section
        class={styles.panel}
        onDragOver={onInvContainerDragOver}
        onDragEnter={onInvContainerDragEnter}
        onDragLeave={onInvContainerDragLeave}
        onDrop={onInvContainerDrop}
      >
        <div class={`${styles.container} ${invContainerOver ? styles.containerDragOver : ''}`}>
          {status.inventoryItems.map((item, i) => (
            <InvSlot key={item.entityId} item={item} index={i} />
          ))}
          {status.inventoryItems.length === 0 && (
            <span class={styles.containerEmpty}>Empty</span>
          )}
        </div>
        <div class={styles.weightBar}>
          <span class={status.encumbranceTier !== 'none' ? styles[`weightBarText${status.encumbranceTier.charAt(0).toUpperCase()}${status.encumbranceTier.slice(1)}`] : ''}>
            {`Weight: ${status.carriedWeight.toFixed(1)} / ${status.carryCapacity.toFixed(0)}`}
          </span>
        </div>
      </section>
    </FloatingPanel>
  );
}
