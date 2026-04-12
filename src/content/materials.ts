import type { Material } from '@/types/material';

export const MATERIALS: Material[] = [
  { id: 'wood', name: 'Wood', categories: ['weapon', 'armor', 'shield'], damageMod: -1, evMod: -1, fgColor: '#a86' },
  { id: 'cloth', name: 'Cloth', categories: ['armor'], fgColor: '#ccf' },
  { id: 'bone', name: 'Bone', categories: ['weapon', 'armor'], damageMod: -1, fgColor: '#edc' },
  { id: 'leather', name: 'Leather', categories: ['armor'], fgColor: '#a62' },
  { id: 'iron', name: 'Iron', categories: ['weapon', 'armor', 'shield', 'accessory'], fgColor: '#888' },
  { id: 'steel', name: 'Steel', acMod: 1, categories: ['weapon', 'armor', 'shield'], damageMod: 1, fgColor: '#bbb' },
];
