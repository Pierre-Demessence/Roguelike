import type { EquipmentSlot } from '@/components/equipment';
import type { EquipmentSlotInfo, PlayerStatus } from '@/ui/store';

import { signal } from '@preact/signals';
import { useCallback, useState } from 'preact/hooks';

import { EquipmentSlot as ES } from '@/components/equipment';
import { resolveSpriteUrl } from '@/rendering/sprite-urls';
import { buildEquipmentMenuEntries } from '@/ui/inventory-menu-entries';
import { contextMenu, hoveredItemTooltip, playerStatus, rendererType } from '@/ui/store';
import { useEngine } from '@/ui/UIContext';

import gridStyles from './equipment-grid.module.css';
import itemSlotStyles from './item-slot.module.css';

export const activeDragSlot = signal<EquipmentSlot[] | null>(null);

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

export function ItemIcon({ fgColor, glyph, materialId, spriteKey, spriteTags }: { glyph: string; fgColor: string; spriteKey?: string; materialId?: string; spriteTags?: readonly string[] }) {
  if (rendererType.value === 'tiles') {
    const url = resolveSpriteUrl(glyph, spriteKey, materialId, spriteTags);
    if (url)
      return <img class="item-slot__icon" src={url} alt={glyph} draggable={false} />;
  }
  return <span class="item-slot__glyph" style={{ color: fgColor }}>{glyph}</span>;
}

export interface EquipmentSlotDisplay {
  ghost: boolean;
  info: EquipmentSlotInfo;
}

export function getEquipmentSlotDisplay(equipment: PlayerStatus['equipment'], slot: EquipmentSlot): EquipmentSlotDisplay {
  const isTwoHandedGhost = slot === ES.OffHand
    && equipment.offHand.entityId === null
    && equipment.mainHand.weaponStats?.twoHanded === true;
  if (isTwoHandedGhost)
    return { ghost: true, info: equipment.mainHand };
  return { ghost: false, info: equipment[slot] };
}

function EquipCell({
  ghost,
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
  ghost?: boolean;
}) {
  const { submitAction } = useEngine();
  const occupied = info.entityId !== null;
  const visible = occupied || ghost === true;
  const interactive = !readOnly && occupied && ghost !== true;
  const [dragOver, setDragOver] = useState(false);
  const compatible = !readOnly && ghost !== true && activeDragSlot.value?.includes(slot) === true;

  const onMouseEnter = useCallback(() => {
    if (visible && info.name) {
      hoveredItemTooltip.value = {
        name: info.name,
        armorStats: info.armorStats,
        enchantmentIds: info.enchantmentIds,
        enhancement: info.enhancement,
        fgColor: info.fgColor!,
        itemEffect: info.itemEffect,
        power: info.power,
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
  }, [visible, info, slot]);

  const onMouseLeave = useCallback(() => {
    hoveredItemTooltip.value = null;
  }, []);

  const onDragStart = useCallback((e: DragEvent) => {
    if (!interactive) {
      e.preventDefault();
      return;
    }
    e.dataTransfer!.setData('text/plain', encodeDrag({ slot, source: 'equipment' }));
    e.dataTransfer!.effectAllowed = 'move';
    activeDragSlot.value = info.equippableSlots ?? [slot];
    hoveredItemTooltip.value = null;
  }, [info.equippableSlots, interactive, slot]);

  const onDragOver = useCallback((e: DragEvent) => {
    if (readOnly || ghost === true || activeDragSlot.value?.includes(slot) !== true)
      return;
    const raw = e.dataTransfer!.types.includes('text/plain');
    if (!raw)
      return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'move';
  }, [ghost, readOnly, slot]);

  const onDragEnter = useCallback((e: DragEvent) => {
    if (readOnly || ghost === true || activeDragSlot.value?.includes(slot) !== true)
      return;
    e.preventDefault();
    setDragOver(true);
  }, [ghost, readOnly, slot]);

  const onDragLeave = useCallback(() => {
    setDragOver(false);
  }, []);

  const onDrop = useCallback((e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (readOnly || ghost === true)
      return;
    const data = decodeDrag(e.dataTransfer!.getData('text/plain'));
    if (!data)
      return;

    if (data.source === 'inventory' && data.index !== undefined) {
      const items = playerStatus.value?.inventoryItems;
      const item = items?.[data.index];
      if (!item || !item.equippableSlots.includes(slot))
        return;

      submitAction({ itemIndex: data.index, slot, type: 'equipToSlot' });
    }
    else if (data.source === 'equipment' && data.slot) {
      submitAction({ fromSlot: data.slot, toSlot: slot, type: 'moveEquipment' });
    }
  }, [ghost, readOnly, slot, submitAction]);

  const onDragEnd = useCallback(() => {
    activeDragSlot.value = null;
  }, []);

  const onDblClick = useCallback(() => {
    if (interactive)
      submitAction({ slot, type: 'unequip' });
  }, [interactive, slot, submitAction]);

  const onContextMenu = useCallback((e: MouseEvent) => {
    e.preventDefault();
    if (readOnly || ghost === true)
      return;
    const entries = buildEquipmentMenuEntries(slot, info, submitAction);
    if (entries.length > 0)
      contextMenu.value = { clientX: e.clientX, clientY: e.clientY, entries };
  }, [ghost, readOnly, slot, info, submitAction]);

  const cls = [
    itemSlotStyles.slot,
    itemSlotStyles.slotEquip,
    visible ? '' : itemSlotStyles.slotEmpty,
    ghost === true ? itemSlotStyles.slotGhost : '',
    dragOver ? itemSlotStyles.dragOver : '',
    compatible ? itemSlotStyles.dragCompatible : '',
  ].filter(Boolean).join(' ');

  return (
    <div
      class={cls}
      style={{ gridArea }}
      draggable={interactive}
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
      {visible && info.glyph && info.fgColor
        ? <ItemIcon glyph={info.glyph} fgColor={info.fgColor} spriteKey={info.spriteKey} materialId={info.materialId} spriteTags={info.spriteTags} />
        : <span class={itemSlotStyles.label}>{label}</span>}
    </div>
  );
}

export function EquipmentGrid({ equipment, readOnly }: { equipment?: PlayerStatus['equipment']; readOnly?: boolean } = {}) {
  const eq = equipment ?? playerStatus.value?.equipment;
  if (!eq)
    return null;

  return (
    <div class={gridStyles.grid}>
      <EquipCell slot={ES.Head} label="He" {...getEquipmentSlotDisplay(eq, ES.Head)} gridArea="head" readOnly={readOnly} />
      <EquipCell slot={ES.Cloak} label="Cl" {...getEquipmentSlotDisplay(eq, ES.Cloak)} gridArea="cloak" readOnly={readOnly} />
      <EquipCell slot={ES.Ring1} label="R1" {...getEquipmentSlotDisplay(eq, ES.Ring1)} gridArea="r1" readOnly={readOnly} />
      <EquipCell slot={ES.Amulet} label="Am" {...getEquipmentSlotDisplay(eq, ES.Amulet)} gridArea="am" readOnly={readOnly} />
      <EquipCell slot={ES.Ring2} label="R2" {...getEquipmentSlotDisplay(eq, ES.Ring2)} gridArea="r2" readOnly={readOnly} />
      <EquipCell slot={ES.MainHand} label="MH" {...getEquipmentSlotDisplay(eq, ES.MainHand)} gridArea="mh" readOnly={readOnly} />
      <EquipCell slot={ES.Body} label="Bo" {...getEquipmentSlotDisplay(eq, ES.Body)} gridArea="body" readOnly={readOnly} />
      <EquipCell slot={ES.OffHand} label="OH" {...getEquipmentSlotDisplay(eq, ES.OffHand)} gridArea="oh" readOnly={readOnly} />
      <EquipCell slot={ES.Hands} label="Ha" {...getEquipmentSlotDisplay(eq, ES.Hands)} gridArea="hands" readOnly={readOnly} />
      <EquipCell slot={ES.Feet} label="Fe" {...getEquipmentSlotDisplay(eq, ES.Feet)} gridArea="feet" readOnly={readOnly} />
    </div>
  );
}
