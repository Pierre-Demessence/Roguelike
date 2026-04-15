import type { GameClass } from '@/types/class';

export const CLASSES: GameClass[] = [
  {
    id: 'warrior',
    name: 'Warrior',
    startingEquipment: [
      { baseTypeId: 'longSword', materialId: 'iron' },
      { baseTypeId: 'buckler', materialId: 'iron' },
      { baseTypeId: 'armor', materialId: 'iron' },
      { baseTypeId: 'helmet', materialId: 'iron' },
    ],
  },
  {
    id: 'rogue',
    name: 'Rogue',
    startingEquipment: [
      { baseTypeId: 'dagger', materialId: 'iron' },
      { baseTypeId: 'boots', materialId: 'leather' },
      { baseTypeId: 'gloves', materialId: 'leather' },
    ],
  },
  {
    id: 'mage',
    name: 'Mage',
    startingEquipment: [
      { baseTypeId: 'club', materialId: 'wood' },
      { baseTypeId: 'robe', materialId: 'cloth' },
      { baseTypeId: 'hat', materialId: 'cloth' },
    ],
  },
];
