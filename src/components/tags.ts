import type { TagDef } from '@pierre/ecs/component-store';

export const PlayerTag: TagDef = { name: 'players' };
/** Entities with this tag block movement into their tile. */
export const BlockerTag: TagDef = { name: 'blockers' };
export const DeadTag: TagDef = { name: 'dead' };
/** Entity that can receive player input (may be multiple for summons/party). */
export const PlayerControlledTag: TagDef = { name: 'playerControlled' };
/** Entity currently receiving keyboard input this tick (exactly one). */
export const ActiveTurnTag: TagDef = { name: 'activeTurn' };
/** Camera entity whose `CameraDef` drives rendering (exactly one in this game). */
export const CameraTag: TagDef = { name: 'cameraEntity' };
/** Entity the camera viewport centers on (exactly one). */
export const CameraTargetTag: TagDef = { name: 'cameraTarget' };
