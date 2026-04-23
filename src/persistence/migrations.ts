import { MigrationRegistry } from '@pierre/ecs/modules/save';

// PRE-V1: No migrations needed during development. Old saves can break freely.
// Only register migrations once save format is stable and players have real saves to preserve.
export const migrations = new MigrationRegistry();
