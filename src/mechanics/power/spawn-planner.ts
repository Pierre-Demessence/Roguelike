import type { Gated } from './range-gating';

/**
 * Spawn template — a depth/theme-gated content shape consumed by the
 * monster-population layer. Carries base power `P` (one fresh instance,
 * before equipment) plus optional pack/elite annotations.
 *
 * The actual spawn flow lives in
 * `src/map/generation/population/monster-spawning.ts`. This file only
 * declares the shared interface so any module that *describes* a
 * spawnable can extend it (see `EnemySpawnTemplate`).
 */
export interface SpawnTemplate extends Gated {
  readonly id: string;
  /**
   * Marks the template as exempt from any future per-entity power cap.
   * Reserved for designed elite/boss content. No behavior yet — the
   * V1 per-encounter parity model uses pure `D(floor) ± variance`
   * sizing without entity caps. Default `false`.
   */
  readonly eliteOrBoss?: boolean;
  /**
   * Base power of one fresh instance, before equipment. The spawner
   * computes `equipBudget = max(0, targetP - P)` so a stronger race
   * spawns lightly geared and a weaker race fills the gap with gear.
   */
  readonly P: number;
  /**
   * Future-proofing for pack spawning (research §5 Q8). When > 1, the
   * placement layer is expected to spawn a small group sharing one
   * encounter target (`encounterP / packSize` per member). No behavior
   * yet — the field is reserved so adding pack content later is a pure
   * data change rather than a schema migration. Default `1`.
   */
  readonly packSize?: number;
}
