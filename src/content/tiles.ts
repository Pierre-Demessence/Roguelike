import type { TileId } from '@/types/tile-registry';

import { defineTile } from '@/types/tile-registry';

defineTile({
  id: 'basalt_wall' as TileId,
  name: 'Basalt wall',
  blocksSight: true,
  darkTint: '#252b30',
  glyph: '#',
  passable: false,
  sprite: 'wall',
  tint: '#74808a',
});

defineTile({
  id: 'flagstone_floor' as TileId,
  name: 'Flagstone floor',
  blocksSight: false,
  darkTint: '#202326',
  glyph: '.',
  passable: true,
  sprite: 'floor',
  tint: '#595f64',
});

defineTile({
  id: 'stairs_down' as TileId,
  name: 'Stairs down',
  blocksSight: false,
  darkTint: '#4a3a10',
  glyph: '>',
  passable: true,
  sprite: 'stairsDown',
  tint: '#c9a63a',
});

// New tiles (ready for Layer 3, not placed by current generator)
defineTile({
  id: 'water' as TileId,
  name: 'Water',
  blocksSight: false,
  darkTint: '#1a2640',
  glyph: '~',
  movementCost: 2,
  passable: true,
  sprite: 'liquid_wave',
  tint: '#3a6fb0',
});

defineTile({
  id: 'lava' as TileId,
  name: 'Lava',
  blocksSight: false,
  darkTint: '#5a1a08',
  glyph: '~',
  movementCost: 3,
  onEnter: { amount: 8, effect: 'damage', type: 'fire' },
  onTurn: { amount: 4, effect: 'damage', type: 'fire' },
  passable: true,
  sprite: 'liquid_wave',
  tint: '#d04018',
});

defineTile({
  id: 'chasm' as TileId,
  name: 'Chasm',
  blocksSight: false,
  darkTint: '#101014',
  glyph: ' ',
  onAttemptEnter: 'fall',
  passable: false,
  sprite: 'liquid_wave',
  tint: '#202028',
});

defineTile({
  id: 'oak_door_closed' as TileId,
  name: 'Oak door (closed)',
  blocksSight: true,
  darkTint: '#3a2814',
  glyph: '+',
  opensTo: 'oak_door_open' as TileId,
  passable: false,
  sprite: 'door',
  tint: '#7a5128',
});

defineTile({
  id: 'oak_door_open' as TileId,
  name: 'Oak door (open)',
  blocksSight: false,
  darkTint: '#3a2814',
  glyph: '\'',
  passable: true,
  sprite: 'door_open',
  tint: '#7a5128',
});

// Volcanic theme variant — same sprite as basalt_wall, warmer tint
defineTile({
  id: 'rough_basalt_wall' as TileId,
  name: 'Rough basalt wall',
  blocksSight: true,
  darkTint: '#2a1a14',
  glyph: '#',
  passable: false,
  sprite: 'wall',
  tint: '#8a6860',
});

// Sentinel tile placed by the `trim_to_floor` generator step outside the
// dilated cavern envelope. Must NOT belong to any autotile family so that
// cavern wall tiles adjacent to void compute their mask with the bit
// dropped and render their outer face cleanly. The 'void' sprite key is
// intentionally absent from the sprite pack — the renderer falls back to
// drawing a black background with the empty glyph.
defineTile({
  id: 'void' as TileId,
  name: 'Void',
  blocksSight: true,
  darkTint: '#000',
  glyph: ' ',
  passable: false,
  sprite: 'void',
  tint: '#000',
});
