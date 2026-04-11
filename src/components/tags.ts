import type { TagDef } from '@/ecs/component-store';

export const PlayerTag: TagDef = { name: 'players' };
/** Entities with this tag block movement into their tile. */
export const BlockerTag: TagDef = { name: 'blockers' };
export const DeadTag: TagDef = { name: 'dead' };
