import type { PlacementContext, PopulatorReport } from './types';
import type { Theme } from '@/map/generation/theme';

import { evaluateScalable } from '@/map/generation/scalable';

/**
 * Prefab stamp populator — V1 stub.
 *
 * When a theme declares `prefabs`, this populator finds Vault role cells
 * and logs diagnostic TODOs for each stamp that would be placed. Actual
 * stamping is gated behind the prefab DSL plan; this stub exists so
 * themes can declare prefab pools without Layer 5 needing a follow-up
 * revision to consume them.
 */
export const prefabStamp = {
  id: 'prefab_stamp',

  run(theme: Theme, ctx: PlacementContext): PopulatorReport {
    const pool = theme.prefabs;
    if (!pool || pool.entries.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    const vaultCells = ctx.roleCellsOf('Vault');
    if (vaultCells.length === 0) {
      return { dropped: 0, placed: 0 };
    }

    // V1 stub: log diagnostics, place nothing
    const maxCount = Math.floor(evaluateScalable(pool.maxCount, ctx.depth));

    const diagnostics: Record<string, unknown> = {
      maxCount,
      note: 'prefab_stamp is a V1 stub — no entities placed. Real stamping is deferred to the prefab DSL plan.',
      prefabIds: pool.entries.map(e => e.prefabId),
      vaultCellCount: vaultCells.length,
    };

    if (import.meta.env.DEV) {
      console.warn('[prefab_stamp] V1 stub — would stamp', Math.min(maxCount, vaultCells.length), 'prefabs into vault cells.', diagnostics);
    }

    return { diagnostics, dropped: 0, placed: 0 };
  },
};
