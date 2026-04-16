import type { Material } from '@/types/material';

export const MATERIALS: Material[] = [
  { id: 'wood', name: 'Wood', categories: ['weapon', 'armor', 'shield'], damageMod: -1, evMod: -1, fgColor: '#a86', weightMod: 0.6 },
  { id: 'cloth', name: 'Cloth', categories: ['armor'], fgColor: '#ccf', weightMod: 0.4 },
  { id: 'bone', name: 'Bone', categories: ['weapon', 'armor'], damageMod: -1, fgColor: '#edc', weightMod: 0.7 },
  { id: 'leather', name: 'Leather', categories: ['armor'], fgColor: '#a62', weightMod: 0.5 },
  { id: 'iron', name: 'Iron', categories: ['weapon', 'armor', 'shield', 'accessory'], fgColor: '#888', weightMod: 1.0 },
  { id: 'steel', name: 'Steel', acMod: 1, categories: ['weapon', 'armor', 'shield'], damageMod: 1, fgColor: '#bbb', weightMod: 1.1 },
];
