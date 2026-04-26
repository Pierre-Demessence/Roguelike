import type { GameClass } from '@/types/class';

export const CLASSES: GameClass[] = [
  {
    id: 'warrior',
    name: 'Warrior',
    fgColor: '#d75a4a',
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
    fgColor: '#8bd450',
    startingEquipment: [
      { baseTypeId: 'dagger', materialId: 'iron' },
      { baseTypeId: 'boots', materialId: 'leather' },
      { baseTypeId: 'gloves', materialId: 'leather' },
    ],
  },
  {
    id: 'mage',
    name: 'Mage',
    fgColor: '#6aa8ff',
    startingEquipment: [
      { baseTypeId: 'club', materialId: 'wood' },
      { baseTypeId: 'robe', materialId: 'cloth' },
      { baseTypeId: 'hat', materialId: 'cloth' },
    ],
  },
  {
    id: 'hunter',
    name: 'Hunter',
    fgColor: '#c7a35a',
    startingEquipment: [],
  },
  {
    id: 'paladin',
    name: 'Paladin',
    fgColor: '#f0df76',
    startingEquipment: [],
  },
  {
    id: 'necromancer',
    name: 'Necromancer',
    fgColor: '#a36adf',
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
    fgColor: '#f3f0d0',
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
