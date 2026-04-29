import type { ScalableNumber } from './theme';

export function evaluateScalable<T extends number>(
  value: T | ScalableNumber,
  depth: number,
): number {
  if (typeof value === 'number')
    return value;
  const { base, max, min, perDepth = 0 } = value;
  let result = base + perDepth * depth;
  if (min !== undefined)
    result = Math.max(min, result);
  if (max !== undefined)
    result = Math.min(max, result);
  return result;
}

export function evaluateParams<P extends Record<string, unknown>>(
  params: P,
  depth: number,
): P {
  const out = { ...params } as Record<string, unknown>;
  for (const key of Object.keys(out)) {
    const v = out[key];
    if (typeof v === 'number' || (typeof v === 'object' && v !== null && 'base' in v)) {
      out[key] = evaluateScalable(v as number, depth);
    }
  }
  return out as P;
}
