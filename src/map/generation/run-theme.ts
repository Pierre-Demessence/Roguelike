import type { TileId } from '@/types/tile';

import { buildGenerator } from './generator-registry';
import { runPipeline } from './orchestrator';
import { evaluateParams } from './scalable';
import { getTheme } from './theme-registry';
import { validateGrid } from './validation';

export interface RunThemeConfig {
  depth: number;
  height: number;
  maxRegenerationAttempts?: number;
  seed: number;
  themeId: string;
  width: number;
}

export interface RunThemeResult {
  population: Record<string, unknown>;
  spawn: { x: number; y: number };
  stairs: { x: number; y: number };
  tiles: TileId[][];
}

function mixSeed(seed: number, attempt: number): number {
  return ((seed + attempt * 0x9E3779B9) >>> 0);
}

export function runTheme(
  config: RunThemeConfig,
): RunThemeResult | { error: string } {
  const theme = getTheme(config.themeId);
  const maxAttempts = config.maxRegenerationAttempts ?? 24;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const attemptSeed = mixSeed(config.seed, attempt);

    // Build steps from configured pipeline
    const steps = theme.pipeline.map(cs =>
      buildGenerator(cs.step, evaluateParams(cs.params as Record<string, unknown>, config.depth)),
    );

    const pipelineResult = runPipeline({
      height: config.height,
      seed: attemptSeed,
      steps,
      theme,
      width: config.width,
    });

    if ('error' in pipelineResult)
      continue;

    // Validation
    if (theme.validation) {
      const vErr = validateGrid({
        profile: theme.validation,
        spawn: pipelineResult.spawn,
        stairs: pipelineResult.stairs,
        tiles: pipelineResult.tiles,
      });
      if (vErr)
        continue;
    }

    return {
      population: {},
      spawn: pipelineResult.spawn,
      stairs: pipelineResult.stairs,
      tiles: pipelineResult.tiles,
    };
  }

  return { error: `Regeneration budget exhausted after ${maxAttempts} attempts.` };
}
