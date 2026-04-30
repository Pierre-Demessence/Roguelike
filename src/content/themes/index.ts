import { registerTheme } from '@/map/generation/theme-registry';

import { stoneDungeon } from './stone-dungeon';
import { volcanic } from './volcanic';

export { stoneDungeon, volcanic };

registerTheme(stoneDungeon);
registerTheme(volcanic);
