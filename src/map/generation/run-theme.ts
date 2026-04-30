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

  let lastPipelineError: string | undefined;
  let lastValidationError: { code: string; error: string } | undefined;
  const failureCounts = new Map<string, number>();
  const recordFailure = (code: string): void => {
    failureCounts.set(code, (failureCounts.get(code) ?? 0) + 1);
  };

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

    if ('error' in pipelineResult) {
      lastPipelineError = pipelineResult.error;
      recordFailure(`pipeline:${pipelineResult.error}`);
      continue;
    }

    // Validation
    if (theme.validation) {
      const vErr = validateGrid({
        profile: theme.validation,
        spawn: pipelineResult.spawn,
        stairs: pipelineResult.stairs,
        tiles: pipelineResult.tiles,
      });
      if (vErr) {
        lastValidationError = vErr;
        recordFailure(vErr.code);
        continue;
      }
    }

    return {
      population: {},
      spawn: pipelineResult.spawn,
      stairs: pipelineResult.stairs,
      tiles: pipelineResult.tiles,
    };
  }

  const breakdown = [...failureCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([code, count]) => `${code}\u00D7${count}`)
    .join(', ');
  const lastDetail = lastValidationError
    ? `last validation: [${lastValidationError.code}] ${lastValidationError.error}`
    : lastPipelineError
      ? `last pipeline: ${lastPipelineError}`
      : 'no failure recorded';
  console.warn(
    `[run-theme] theme="${config.themeId}" exhausted ${maxAttempts} attempts. Failures: ${breakdown}. ${lastDetail}`,
  );
  return {
    error: `Regeneration budget exhausted after ${maxAttempts} attempts (theme="${config.themeId}"). ${lastDetail}. Failure breakdown: ${breakdown}.`,
  };
}
