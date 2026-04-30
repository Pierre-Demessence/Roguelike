import type { ComponentDef } from '@pierre/ecs/component-store';

import { asArray, asBoolean, asNumber, asObject } from '@pierre/ecs/validation';

/**
 * Per-perceiver field-of-view state. Each entity that "sees" the map
 * (currently only the player) carries a Vision component holding two
 * byte-per-cell bitmaps indexed by `y * width + x`:
 *
 * - `visible[idx] !== 0` — the cell is in this perceiver's FOV right now
 * - `explored[idx] !== 0` — the cell has been seen at least once (persisted)
 *
 * The FOV system reallocates the arrays whenever the map dimensions
 * change (level transition); cell indices are not stable across resizes
 * so `explored` is reset on size change.
 */
export interface Vision {
  dirty: boolean;
  explored: Uint8Array;
  height: number;
  range: number;
  visible: Uint8Array;
  width: number;
}

export function makeVision(width: number, height: number, range = 0): Vision {
  return {
    dirty: true,
    explored: new Uint8Array(width * height),
    height,
    range,
    visible: new Uint8Array(width * height),
    width,
  };
}

export function visionIndex(width: number, x: number, y: number): number {
  return y * width + x;
}

export function isCellVisible(v: Vision, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= v.width || y >= v.height)
    return false;
  return v.visible[y * v.width + x] !== 0;
}

export function isCellExplored(v: Vision, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= v.width || y >= v.height)
    return false;
  return v.explored[y * v.width + x] !== 0;
}

function parseExplored(raw: unknown, expectedLength: number, label: string): Uint8Array {
  const arr = asArray(raw, label);
  if (arr.length !== expectedLength)
    throw new Error(`${label} length ${arr.length} does not match width*height ${expectedLength}.`);
  const out = new Uint8Array(expectedLength);
  for (let i = 0; i < expectedLength; i++) {
    const v = arr[i];
    out[i] = typeof v === 'number' && v !== 0 ? 1 : 0;
  }
  return out;
}

export const VisionDef: ComponentDef<Vision> = {
  name: 'visions',
  requires: ['position'],
  deserialize(raw, label) {
    const p = asObject(raw, label);
    const width = asNumber(p.width, `${label}.width`);
    const height = asNumber(p.height, `${label}.height`);
    if (width <= 0 || height <= 0)
      throw new Error(`${label} width and height must be positive.`);
    const length = width * height;
    const explored = parseExplored(p.explored, length, `${label}.explored`);
    const range = p.range == null ? 0 : asNumber(p.range, `${label}.range`);
    const dirty = p.dirty == null ? true : asBoolean(p.dirty, `${label}.dirty`);
    return {
      dirty,
      explored,
      height,
      range,
      visible: new Uint8Array(length),
      width,
    };
  },
  serialize(v) {
    return {
      explored: Array.from(v.explored),
      height: v.height,
      range: v.range,
      width: v.width,
    };
  },
};
