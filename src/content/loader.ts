import { BASE_TYPES } from './base-types';
import { CLASSES } from './classes';
import { ENCHANTMENTS } from './enchantments';
import { MATERIALS } from './materials';
import { RACES } from './races';
import { content } from './registry';

import './tiles';

content.registerRaces(RACES);
content.registerClasses(CLASSES);
content.registerBaseTypes(BASE_TYPES);
content.registerMaterials(MATERIALS);
content.registerEnchantments(ENCHANTMENTS);

// Builders in enemies/items/player call getRace() at module scope, so races must be registered first
/* eslint-disable antfu/no-top-level-await */
const { ENEMY_TEMPLATES } = await import('./enemies');
const { ITEM_TEMPLATES } = await import('./items');
const { PLAYER_TEMPLATE } = await import('./player');
/* eslint-enable antfu/no-top-level-await */

content.registerEnemies(ENEMY_TEMPLATES);
content.registerItems(ITEM_TEMPLATES);
content.registerPlayer(PLAYER_TEMPLATE);

if (import.meta.hot) {
  import.meta.hot.accept();
}
