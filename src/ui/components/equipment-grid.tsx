import type { EquipmentSlot } from '@/components/equipment';
import type { EquipmentSlotInfo, PlayerStatus } from '@/ui/store';

import { signal } from '@preact/signals';
import { useCallback, useState } from 'preact/hooks';

import { EquipmentSlot as ES } from '@/components/equipment';
import { resolveSpriteUrl } from '@/rendering/sprite-urls';
import { buildEquipmentMenuEntries } from '@/ui/inventory-menu-entries';
import { contextMenu, hoveredItemTooltip, playerStatus, rendererType } from '@/ui/store';
import { useEngine } from '@/ui/UIContext';

export const activeDragSlot = signal<EquipmentSlot | null>(null);

export interface DragData {
  index?: number;
  slot?: EquipmentSlot;
  source: 'inventory' | 'equipment';
}

export function encodeDrag(data: DragData): string {
  return JSON.stringify(data);
}

export function decodeDrag(raw: string): DragData | null {
  try {
    return JSON.parse(raw) as DragData;
  }
  catch {
    return null;
  }
}

export function ItemIcon({ fgColor, glyph, materialId, spriteKey }: { glyph: string; fgColor: string; spriteKey?: string; materialId?: string }) {
  if (rendererType.value === 'tiles') {
    const url = resolveSpriteUrl(glyph, spriteKey, materialId);
    if (url)
      return <img class="item-slot__icon" src={url} alt={glyph} draggable={false} />;
  }
  return <span class="item-slot__glyph" style={{ color: fgColor }}>{glyph}</span>;
}

function EquipCell({
  gridArea,
  info,
  label,
  readOnly,
  slot,
}: {
  slot: EquipmentSlot;
  label: string;
  info: EquipmentSlotInfo;
  gridArea: string;
  readOnly?: boolean;
}) {
  const { submitAction } = useEngine();
  const occupied = info.entityId !== null;
  const [dragOver, setDragOver] = useState(false);
  const compatible = !readOnly && activeDragSlot.value === slot;

  const onMouseEnter = useCallback(() => {
    if (occupied && info.name) {
      hoveredItemTooltip.value = {
        name: info.name,
        armorStats: info.armorStats,
        fgColor: info.fgColor!,
        itemEffect: info.itemEffect,
        requirements: info.requirements,
        shieldStats: info.shieldStats,
        slot,
        weaponStats: info.weaponStats,
        weight: info.weight,
      };
    }
    else {
      hoveredItemTooltip.value = { name: '', fgColor: '', isEmpty: true, slotKey: slot };
    }
  }, [occupied, info, slot]);

  const onMouseLeave = useCallback(() => {
    hoveredItemTooltip.value = null;
  }, []);

  const onDragStart = useCallback((e: DragEvent) => {
    if (readOnly || !occupied) {
      e.preventDefault();
      return;
    }
    e.dataTransfer!.setData('text/plain', encodeDrag({ slot, source: 'equipment' }));
    e.dataTransfer!.effectAllowed = 'move';
    hoveredItemTooltip.value = null;
  }, [readOnly, occupied, slot]);

  const onDragOver = useCallback((e: DragEvent) => {
    if (readOnly || activeDragSlot.value !== slot)
      return;
    const raw = e.dataTransfer!.types.includes('text/plain');
    if (!raw)
      return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'move';
  }, [readOnly, slot]);

  const onDragEnter = useCallback((e: DragEvent) => {
    if (readOnly || activeDragSlot.value !== slot)
      return;
    e.preventDefault();
    setDragOver(true);
  }, [readOnly, slot]);

  const onDragLeave = useCallback(() => {
    setDragOver(false);
  }, []);

  const onDrop = useCallback((e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (readOnly)
      return;
    const data = decodeDrag(e.dataTransfer!.getData('text/plain'));
    if (!data || data.source !== 'inventory' || data.index === undefined)
      return;

    const items = playerStatus.value?.inventoryItems;
    const item = items?.[data.index];
    if (!item || item.equippableSlot !== slot)
      return;

    submitAction({ itemIndex: data.index, slot, type: 'equipToSlot' });
  }, [readOnly, slot, submitAction]);

  const onDblClick = useCallback(() => {
    if (!readOnly && occupied)
      submitAction({ slot, type: 'unequip' });
  }, [readOnly, occupied, slot, submitAction]);

  const onContextMenu = useCallback((e: MouseEvent) => {
    e.preventDefault();
    if (readOnly)
      return;
    const entries = buildEquipmentMenuEntries(slot, info, submitAction);
    if (entries.length > 0)
      contextMenu.value = { clientX: e.clientX, clientY: e.clientY, entries };
  }, [readOnly, slot, info, submitAction]);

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
      draggable={!readOnly && occupied}
      onDblClick={onDblClick}
      onContextMenu={onContextMenu}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {occupied && info.glyph && info.fgColor
        ? <ItemIcon glyph={info.glyph} fgColor={info.fgColor} spriteKey={info.spriteKey} materialId={info.materialId} />
        : <span class="item-slot__label">{label}</span>}
    </div>
  );
}

export function EquipmentGrid({ equipment, readOnly }: { equipment?: PlayerStatus['equipment']; readOnly?: boolean } = {}) {
  const eq = equipment ?? playerStatus.value?.equipment;
  if (!eq)
    return null;

  return (
    <div class="equip-grid">
      <EquipCell slot={ES.Head} label="He" info={eq.head} gridArea="head" readOnly={readOnly} />
      <EquipCell slot={ES.Cloak} label="Cl" info={eq.cloak} gridArea="cloak" readOnly={readOnly} />
      <EquipCell slot={ES.Ring1} label="R1" info={eq.ring1} gridArea="r1" readOnly={readOnly} />
      <EquipCell slot={ES.Amulet} label="Am" info={eq.amulet} gridArea="am" readOnly={readOnly} />
      <EquipCell slot={ES.Ring2} label="R2" info={eq.ring2} gridArea="r2" readOnly={readOnly} />
      <EquipCell slot={ES.MainHand} label="MH" info={eq.mainHand} gridArea="mh" readOnly={readOnly} />
      <EquipCell slot={ES.Body} label="Bo" info={eq.body} gridArea="body" readOnly={readOnly} />
      <EquipCell slot={ES.OffHand} label="OH" info={eq.offHand} gridArea="oh" readOnly={readOnly} />
      <EquipCell slot={ES.Hands} label="Ha" info={eq.hands} gridArea="hands" readOnly={readOnly} />
      <EquipCell slot={ES.Feet} label="Fe" info={eq.feet} gridArea="feet" readOnly={readOnly} />
    </div>
  );
}
