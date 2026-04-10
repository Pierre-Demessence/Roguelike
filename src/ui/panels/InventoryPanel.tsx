import { useCallback, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { playerStatus, rendererType } from '@/ui/store';
import type { EquipmentSlotInfo, InventoryItemInfo } from '@/ui/store';
import type { EquipmentSlot } from '@/components/equipment';
import { getSpriteUrl } from '@/rendering/sprite-urls';
import { useEngine } from '@/ui/UIContext';
import { FloatingPanel } from '@/ui/components/FloatingPanel';

// Tracks the equippable slot of the currently-dragged item (set by InvSlot, read by EquipCell)
const activeDragSlot = signal<EquipmentSlot | null>(null);

interface DragData {
  source: 'inventory' | 'equipment';
  index?: number;
  slot?: EquipmentSlot;
}

function encodeDrag(data: DragData): string {
  return JSON.stringify(data);
}

function decodeDrag(raw: string): DragData | null {
  try {
    return JSON.parse(raw) as DragData;
  } catch {
    return null;
  }
}

function ItemIcon({ glyph, fgColor }: { glyph: string; fgColor: string }) {
  if (rendererType.value === 'tiles') {
    const url = getSpriteUrl(glyph);
    if (url) return <img class="item-slot__icon" src={url} alt={glyph} draggable={false} />;
  }
  return <span class="item-slot__glyph" style={{ color: fgColor }}>{glyph}</span>;
}

function EquipCell({
  slot,
  label,
  info,
  gridArea,
}: {
  slot: EquipmentSlot;
  label: string;
  info: EquipmentSlotInfo;
  gridArea: string;
}) {
  const { submitAction } = useEngine();
  const occupied = info.entityId !== null;
  const [dragOver, setDragOver] = useState(false);
  const compatible = activeDragSlot.value === slot;

  const onDragStart = useCallback((e: DragEvent) => {
    if (!occupied) { e.preventDefault(); return; }
    e.dataTransfer!.setData('text/plain', encodeDrag({ source: 'equipment', slot }));
    e.dataTransfer!.effectAllowed = 'move';
  }, [occupied, slot]);

  const onDragOver = useCallback((e: DragEvent) => {
    if (activeDragSlot.value !== slot) return;
    const raw = e.dataTransfer!.types.includes('text/plain');
    if (!raw) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'move';
  }, [slot]);

  const onDragEnter = useCallback((e: DragEvent) => {
    if (activeDragSlot.value !== slot) return;
    e.preventDefault();
    setDragOver(true);
  }, [slot]);

  const onDragLeave = useCallback(() => {
    setDragOver(false);
  }, []);

  const onDrop = useCallback((e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const data = decodeDrag(e.dataTransfer!.getData('text/plain'));
    if (!data || data.source !== 'inventory' || data.index === undefined) return;

    const items = playerStatus.value?.inventoryItems;
    const item = items?.[data.index];
    if (!item || item.equippableSlot !== slot) return;

    submitAction({ type: 'equipToSlot', itemIndex: data.index, slot });
  }, [slot, submitAction]);

  const cls = [
    'item-slot item-slot--equip',
    occupied ? '' : 'item-slot--empty',
    dragOver ? 'drag-over' : '',
    compatible ? 'drag-compatible' : '',
  ].filter(Boolean).join(' ');

  return (
    <div
      class={cls}
      style={{ gridArea }}
      draggable={occupied}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {occupied && info.glyph && info.fgColor
        ? <ItemIcon glyph={info.glyph} fgColor={info.fgColor} />
        : <span class="item-slot__label">{label}</span>}
    </div>
  );
}

function InvSlot({ item, index }: { item: InventoryItemInfo; index: number }) {
  const { submitAction } = useEngine();
  const [dragOver, setDragOver] = useState(false);

  const onDragStart = useCallback((e: DragEvent) => {
    e.dataTransfer!.setData('text/plain', encodeDrag({ source: 'inventory', index }));
    e.dataTransfer!.effectAllowed = 'move';
    activeDragSlot.value = item.equippableSlot;
  }, [index, item.equippableSlot]);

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
    if (!data) return;

    if (data.source === 'inventory' && data.index !== undefined && data.index !== index) {
      submitAction({ type: 'reorderInventory', fromIndex: data.index, toIndex: index });
    } else if (data.source === 'equipment' && data.slot) {
      submitAction({ type: 'unequip', slot: data.slot });
    }
  }, [index, submitAction]);

  const onDragEnd = useCallback(() => {
    activeDragSlot.value = null;
  }, []);

  return (
    <div
      class={`item-slot ${dragOver ? 'drag-over' : ''}`}
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      title={item.name}
    >
      <ItemIcon glyph={item.glyph} fgColor={item.fgColor} />
    </div>
  );
}

export function InventoryPanel() {
  const { submitAction } = useEngine();
  const status = playerStatus.value;
  const [invContainerOver, setInvContainerOver] = useState(false);
  if (!status) return null;

  const eq = status.equipment;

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
      submitAction({ type: 'unequip', slot: data.slot });
    }
  }, [submitAction]);

  return (
    <FloatingPanel id="inventory" title="Inventory (i)" minW={160} minH={120}>
      <section class="inventory-panel">
        <div class="inventory-panel__heading">Equipment</div>
        <div class="equip-grid">
          <EquipCell slot={'head' as EquipmentSlot} label="He" info={eq.head} gridArea="head" />
          <EquipCell slot={'mainHand' as EquipmentSlot} label="MH" info={eq.mainHand} gridArea="mh" />
          <EquipCell slot={'body' as EquipmentSlot} label="Bo" info={eq.body} gridArea="body" />
          <EquipCell slot={'offHand' as EquipmentSlot} label="OH" info={eq.offHand} gridArea="oh" />
          <EquipCell slot={'feet' as EquipmentSlot} label="Fe" info={eq.feet} gridArea="feet" />
        </div>

        <div class="inventory-panel__heading">Inventory</div>
        <div
          class={`inv-container ${invContainerOver ? 'drag-over' : ''}`}
          onDragOver={onInvContainerDragOver}
          onDragEnter={onInvContainerDragEnter}
          onDragLeave={onInvContainerDragLeave}
          onDrop={onInvContainerDrop}
        >
          {status.inventoryItems.map((item, i) => (
            <InvSlot key={item.entityId} item={item} index={i} />
          ))}
          {status.inventoryItems.length === 0 && (
            <span class="inv-container__empty">Empty</span>
          )}
        </div>
      </section>
    </FloatingPanel>
  );
}
