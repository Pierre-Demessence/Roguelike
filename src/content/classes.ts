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
  {
    id: 'hunter',
    name: 'Hunter',
    startingEquipment: [],
  },
  {
    id: 'paladin',
    name: 'Paladin',
    startingEquipment: [],
  },
  {
    id: 'necromancer',
    name: 'Necromancer',
    startingEquipment: [],
  },
  /*
  {
    id: 'berserker',
    name: 'Berserker',
    startingEquipment: [],
  },
  */
  /*
  {
    id: 'monk',
    name: 'Monk',
    startingEquipment: [],
  },
  {
    id: 'alchemist',
    name: 'Alchemist',
    startingEquipment: [],
  },
  */
  /*
  {
    id: 'assassin',
    name: 'Assassin',
    startingEquipment: [],
  },
  */
  /*
  {
    id: 'druid',
    name: 'Druid',
    startingEquipment: [],
  },
  */
  {
    id: 'priest',
    name: 'Priest',
    startingEquipment: [],
  },
  /*
  {
    id: 'bard',
    name: 'Bard',
    startingEquipment: [],
  },
  */
  /*
  {
    id: 'sorcerer',
    name: 'Sorcerer',
    startingEquipment: [],
  },
  */
];
