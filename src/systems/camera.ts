import type { System } from '@/types';

import { makeFollowCameraSystem } from '@pierre/ecs/modules/camera';
import { PositionDef } from '@pierre/ecs/modules/transform';

import { CameraTag, CameraTargetTag } from '@/components/tags';

/**
 * Centers the world's camera entity on the `CameraTargetTag` entity each tick.
 * Must run before `renderSystem` so rendering sees fresh camera state.
 */
export const cameraFollowSystem: System = {
  ...makeFollowCameraSystem({
    name: 'CameraFollow',
    cameraTag: CameraTag,
    positionDef: PositionDef,
    targetTag: CameraTargetTag,
  }),
  runAfter: ['Regen'],
};
