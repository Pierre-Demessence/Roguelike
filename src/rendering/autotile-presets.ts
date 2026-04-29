import type { AtlasConfig, AutotileConfig, AutotileTile, AutotileVariantEntry, ConcreteSpriteEntry } from './sprite-config';

import { autotileVariantKey } from './autotile-resolver';

export type AutotileOrient
  = | 'iso'
    | 'N' | 'E' | 'S' | 'W'
    | 'NE' | 'SE' | 'SW' | 'NW'
    | 'NS' | 'EW'
    | 'all4'
    | 'missingN' | 'missingE' | 'missingS' | 'missingW';

const ORIENT_TO_MASK: Record<AutotileOrient, number> = {
  all4: 15,
  E: 2,
  EW: 10,
  iso: 0,
  missingE: 13,
  missingN: 14,
  missingS: 11,
  missingW: 7,
  N: 1,
  NE: 3,
  NS: 5,
  NW: 9,
  S: 4,
  SE: 6,
  SW: 12,
  W: 8,
};

// Clockwise 90° rotation table. Verified by tests:
//   Cardinals: N(1) → E(2) → S(4) → W(8) → N
//   Edges (rotated): S(4) → W(8) → N(1) → E(2)
//   Outer corners: SE(6) → SW(12) → NW(9) → NE(3)
//   T-junctions: missingW(7) → missingN(14) → missingE(13) → missingS(11)
//   Pipes: NS(5) ↔ EW(10); iso/all4 are rotation-invariant.
const CW90: Record<AutotileOrient, AutotileOrient> = {
  all4: 'all4',
  E: 'S',
  EW: 'NS',
  iso: 'iso',
  missingE: 'missingS',
  missingN: 'missingE',
  missingS: 'missingW',
  missingW: 'missingN',
  N: 'E',
  NE: 'SE',
  NS: 'EW',
  NW: 'NE',
  S: 'W',
  SE: 'SW',
  SW: 'NW',
  W: 'N',
};

interface RoleDef {
  /** Canonical orient (also the mask covered by rotate=0). */
  orient: AutotileOrient;
}

const WANG4_ROTATE_ROLES: Record<string, RoleDef> = {
  corner: { orient: 'SE' },
  edge: { orient: 'S' },
  interior: { orient: 'all4' },
  isolated: { orient: 'iso' },
  pipeH: { orient: 'EW' },
  pipeV: { orient: 'NS' },
  tjunction: { orient: 'missingW' },
};

const WANG4_NO_ROTATE_ROLES: Record<string, RoleDef> = {
  e: { orient: 'E' },
  interior: { orient: 'all4' },
  isolated: { orient: 'iso' },
  missingE: { orient: 'missingE' },
  missingN: { orient: 'missingN' },
  missingS: { orient: 'missingS' },
  missingW: { orient: 'missingW' },
  n: { orient: 'N' },
  ne: { orient: 'NE' },
  nw: { orient: 'NW' },
  pipeH: { orient: 'EW' },
  pipeV: { orient: 'NS' },
  s: { orient: 'S' },
  se: { orient: 'SE' },
  sw: { orient: 'SW' },
  w: { orient: 'W' },
};

interface NineTileCell {
  col: number;
  orient: AutotileOrient;
  row: number;
}

const WANG4_9TILE_CELLS: NineTileCell[] = [
  { col: 0, orient: 'NW', row: 0 },
  { col: 1, orient: 'N', row: 0 },
  { col: 2, orient: 'NE', row: 0 },
  { col: 0, orient: 'W', row: 1 },
  { col: 1, orient: 'all4', row: 1 },
  { col: 2, orient: 'E', row: 1 },
  { col: 0, orient: 'SW', row: 2 },
  { col: 1, orient: 'S', row: 2 },
  { col: 2, orient: 'SE', row: 2 },
];

const PRESETS = ['wang4', 'wang4-strip', 'wang4-9tile'] as const;
export type AutotilePresetName = typeof PRESETS[number];

export function isAutotilePreset(value: string): value is AutotilePresetName {
  return (PRESETS as readonly string[]).includes(value);
}

export interface ExpandedAutotile {
  variants: Record<string, AutotileVariantEntry>;
  warnings: string[];
}

export interface ExpansionDeps {
  atlasConfigs: ReadonlyMap<string, AtlasConfig>;
  atlasImages: ReadonlyMap<string, HTMLImageElement>;
}

/**
 * Expand a preset-driven autotile config into a 16-entry mask variant table
 * compatible with the existing resolver. Returns warnings for masks that have
 * no coverage; the renderer falls back to the base sprite at runtime.
 */
export function expandAutotile(
  spriteKey: string,
  config: AutotileConfig,
  deps: ExpansionDeps,
): ExpandedAutotile {
  if (!isAutotilePreset(config.preset))
    throw new Error(`Sprite "${spriteKey}" autotile preset "${config.preset}" is not a registered preset`);

  const symmetry = {
    flipX: config.symmetry?.flipX === true,
    flipY: config.symmetry?.flipY === true,
    rotate: config.symmetry?.rotate === true,
  };
  if (symmetry.flipX || symmetry.flipY) {
    throw new Error(`Sprite "${spriteKey}" autotile: flipX/flipY symmetry not yet supported`);
  }

  const variants: Record<string, AutotileVariantEntry> = {};

  if (config.preset === 'wang4') {
    expandWang4Scattered(spriteKey, config, symmetry.rotate, variants);
  }
  else if (config.preset === 'wang4-strip') {
    expandWang4Strip(spriteKey, config, variants, deps);
  }
  else {
    expandWang4NineTile(spriteKey, config, variants, deps);
  }

  applyOverrides(spriteKey, config, variants);
  applyFallbacks(spriteKey, config, variants);

  const warnings: string[] = [];
  const uncovered: number[] = [];
  for (let m = 0; m < 16; m++) {
    if (!variants[String(m)])
      uncovered.push(m);
  }
  if (uncovered.length > 0) {
    warnings.push(
      `Sprite "${spriteKey}" autotile preset "${config.preset}" leaves masks [${uncovered.join(', ')}] uncovered; renderer will fall back to base sprite for those cases.`,
    );
  }

  return { variants, warnings };
}

function expandWang4Scattered(
  spriteKey: string,
  config: AutotileConfig,
  rotate: boolean,
  variants: Record<string, AutotileVariantEntry>,
): void {
  const tiles = config.tiles ?? {};
  const roleSet = rotate ? WANG4_ROTATE_ROLES : WANG4_NO_ROTATE_ROLES;

  for (const [roleName, tile] of Object.entries(tiles)) {
    const role = roleSet[roleName];
    if (!role) {
      const valid = Object.keys(roleSet).join(', ');
      throw new Error(
        `Sprite "${spriteKey}" autotile: role "${roleName}" is not valid for preset "${config.preset}" (rotate=${rotate}). Valid roles: ${valid}`,
      );
    }
    const orient = (tile.orient ?? role.orient) as AutotileOrient;
    if (orient !== role.orient && !rotate) {
      throw new Error(
        `Sprite "${spriteKey}" autotile role "${roleName}": orient "${orient}" requires symmetry.rotate=true to derive other masks`,
      );
    }
    placeTileWithRotation(spriteKey, tile, orient, rotate, variants);
  }
}

function expandWang4Strip(
  spriteKey: string,
  config: AutotileConfig,
  variants: Record<string, AutotileVariantEntry>,
  deps: ExpansionDeps,
): void {
  const source = config.source;
  if (!source || source.layout !== 'contiguous')
    throw new Error(`Sprite "${spriteKey}" autotile preset "wang4-strip" requires source.layout="contiguous"`);
  const atlasName = source.atlas;
  if (!atlasName)
    throw new Error(`Sprite "${spriteKey}" autotile preset "wang4-strip" requires source.atlas`);
  const tilesPerRow = atlasTilesPerRow(spriteKey, atlasName, deps);
  const origin = source.origin ?? [0, 0];
  const shape = source.shape ?? [1, 16];
  const order = source.order ?? 'rowMajor';
  if (shape[0] * shape[1] !== 16)
    throw new Error(`Sprite "${spriteKey}" autotile preset "wang4-strip" requires shape with 16 cells (got ${shape[0]}x${shape[1]})`);

  for (let i = 0; i < 16; i++) {
    const [col, row] = cellToColRow(i, shape, order);
    const index = (origin[1] + row) * tilesPerRow + (origin[0] + col);
    variants[String(i)] = makeAtlasEntry(atlasName, index, config);
  }
}

function expandWang4NineTile(
  spriteKey: string,
  config: AutotileConfig,
  variants: Record<string, AutotileVariantEntry>,
  deps: ExpansionDeps,
): void {
  const source = config.source;
  if (!source)
    throw new Error(`Sprite "${spriteKey}" autotile preset "wang4-9tile" requires a source`);

  if (source.layout === 'contiguous') {
    const atlasName = source.atlas;
    if (!atlasName)
      throw new Error(`Sprite "${spriteKey}" autotile preset "wang4-9tile" contiguous layout requires source.atlas`);
    const tilesPerRow = atlasTilesPerRow(spriteKey, atlasName, deps);
    const origin = source.origin ?? [0, 0];
    for (const cell of WANG4_9TILE_CELLS) {
      const index = (origin[1] + cell.row) * tilesPerRow + (origin[0] + cell.col);
      const tile: AutotileTile = { atlas: atlasName, index, type: 'atlas' };
      placeTileWithRotation(spriteKey, tile, cell.orient, false, variants);
    }
    return;
  }

  // Scattered: tiles map keyed by role/orient.
  const tiles = config.tiles ?? {};
  const cellByOrient = new Map(WANG4_9TILE_CELLS.map(c => [c.orient, c]));
  for (const [roleName, tile] of Object.entries(tiles)) {
    const orient = (tile.orient ?? orientFromRoleName(roleName)) as AutotileOrient | undefined;
    if (!orient || !cellByOrient.has(orient)) {
      throw new Error(
        `Sprite "${spriteKey}" autotile preset "wang4-9tile" role "${roleName}": orient must be one of NW, N, NE, W, all4, E, SW, S, SE`,
      );
    }
    placeTileWithRotation(spriteKey, tile, orient, false, variants);
  }
}

function orientFromRoleName(name: string): AutotileOrient | undefined {
  const lookup: Record<string, AutotileOrient> = {
    e: 'E',
    interior: 'all4',
    n: 'N',
    ne: 'NE',
    nw: 'NW',
    s: 'S',
    se: 'SE',
    sw: 'SW',
    w: 'W',
  };
  return lookup[name];
}

function placeTileWithRotation(
  spriteKey: string,
  tile: AutotileTile,
  canonicalOrient: AutotileOrient,
  rotate: boolean,
  variants: Record<string, AutotileVariantEntry>,
): void {
  const canonicalMask = ORIENT_TO_MASK[canonicalOrient];
  const canonicalEntry = tileToEntry(tile);
  setVariant(spriteKey, variants, canonicalMask, canonicalEntry);

  if (!rotate)
    return;

  const isRotationInvariant = canonicalOrient === 'iso' || canonicalOrient === 'all4';
  if (isRotationInvariant)
    return;

  const refTarget = 'ref' in canonicalEntry
    ? canonicalEntry.ref
    : autotileVariantKey(spriteKey, canonicalMask);
  const baseRotate = 'ref' in canonicalEntry ? (canonicalEntry.rotate ?? 0) : 0;
  const baseFlipX = 'ref' in canonicalEntry ? canonicalEntry.flipX : undefined;
  const baseFlipY = 'ref' in canonicalEntry ? canonicalEntry.flipY : undefined;

  for (let steps = 1; steps < 4; steps++) {
    let derived: AutotileOrient = canonicalOrient;
    for (let i = 0; i < steps; i++) derived = CW90[derived];
    if (derived === canonicalOrient)
      continue;
    const derivedMask = ORIENT_TO_MASK[derived];
    if (variants[String(derivedMask)])
      continue;
    const combinedRotate = ((baseRotate + steps * 90) % 360) as 0 | 90 | 180 | 270;
    variants[String(derivedMask)] = {
      flipX: baseFlipX,
      flipY: baseFlipY,
      ref: refTarget,
      rotate: combinedRotate,
    };
  }
}

function setVariant(
  spriteKey: string,
  variants: Record<string, AutotileVariantEntry>,
  mask: number,
  entry: AutotileVariantEntry,
): void {
  const key = String(mask);
  if (variants[key])
    throw new Error(`Sprite "${spriteKey}" autotile: mask ${mask} is covered by multiple roles`);
  variants[key] = entry;
}

function tileToEntry(tile: AutotileTile): AutotileVariantEntry {
  if (tile.ref) {
    return {
      flipX: tile.flipX,
      flipY: tile.flipY,
      ref: tile.ref,
      rotate: tile.rotate,
    };
  }
  if (tile.type === 'image' && tile.url) {
    return {
      chromakeyColor: tile.chromakeyColor,
      materialChromakey: tile.materialChromakey,
      type: 'image',
      url: tile.url,
    };
  }
  if (tile.type === 'atlas' && tile.atlas !== undefined) {
    if (tile.index !== undefined) {
      return {
        atlas: tile.atlas,
        chromakeyColor: tile.chromakeyColor,
        index: tile.index,
        materialChromakey: tile.materialChromakey,
        type: 'atlas',
      };
    }
    if (tile.x !== undefined && tile.y !== undefined) {
      return {
        atlas: tile.atlas,
        chromakeyColor: tile.chromakeyColor,
        h: tile.h,
        materialChromakey: tile.materialChromakey,
        type: 'atlas',
        w: tile.w,
        x: tile.x,
        y: tile.y,
      };
    }
  }
  throw new Error('Autotile tile entry must be a ref or a complete sprite descriptor');
}

function makeAtlasEntry(atlas: string, index: number, config: AutotileConfig): ConcreteSpriteEntry {
  return {
    atlas,
    chromakeyColor: config.chromakeyColor,
    index,
    materialChromakey: config.materialChromakey,
    type: 'atlas',
  };
}

function applyOverrides(
  spriteKey: string,
  config: AutotileConfig,
  variants: Record<string, AutotileVariantEntry>,
): void {
  const overrides = config.overrides;
  if (!overrides)
    return;
  for (const [maskKey, entry] of Object.entries(overrides)) {
    const m = Number(maskKey);
    if (!Number.isInteger(m) || m < 0 || m > 15)
      throw new Error(`Sprite "${spriteKey}" autotile override "${maskKey}" is not a valid mask 0..15`);
    variants[maskKey] = entry;
  }
}

function applyFallbacks(
  spriteKey: string,
  config: AutotileConfig,
  variants: Record<string, AutotileVariantEntry>,
): void {
  const fallbacks = config.fallbacks;
  if (!fallbacks)
    return;
  const rotate = config.symmetry?.rotate === true;
  const roleSet = rotate ? WANG4_ROTATE_ROLES : WANG4_NO_ROTATE_ROLES;

  const visiting = new Set<string>();
  const resolve = (target: string): AutotileVariantEntry | null => {
    if (visiting.has(target))
      throw new Error(`Sprite "${spriteKey}" autotile fallback chain has a cycle at "${target}"`);
    visiting.add(target);
    try {
      const role = roleSet[target];
      if (role) {
        const m = ORIENT_TO_MASK[role.orient];
        const entry = variants[String(m)];
        if (entry)
          return entry;
        const next = fallbacks[target];
        if (typeof next === 'string')
          return resolve(next);
        return null;
      }
      const m = Number(target);
      if (Number.isInteger(m) && m >= 0 && m <= 15) {
        const entry = variants[String(m)];
        if (entry)
          return entry;
        return null;
      }
      throw new Error(`Sprite "${spriteKey}" autotile fallback target "${target}" is not a valid role or mask`);
    }
    finally {
      visiting.delete(target);
    }
  };

  for (const [from, to] of Object.entries(fallbacks)) {
    const role = roleSet[from];
    let masks: number[];
    if (role) {
      // Apply to all masks this role covers (with rotation if applicable).
      masks = computeMasksForRole(from, rotate);
    }
    else if (Number.isInteger(Number(from)) && Number(from) >= 0 && Number(from) <= 15) {
      masks = [Number(from)];
    }
    else {
      throw new Error(`Sprite "${spriteKey}" autotile fallback key "${from}" is not a valid role or mask`);
    }

    visiting.clear();
    const entry = resolve(to);
    if (!entry) {
      throw new Error(`Sprite "${spriteKey}" autotile fallback "${from}" → "${to}" did not resolve to a covered mask`);
    }
    for (const m of masks) {
      if (!variants[String(m)])
        variants[String(m)] = entry;
    }
  }
}

function computeMasksForRole(roleName: string, rotate: boolean): number[] {
  if (!rotate) {
    const role = WANG4_NO_ROTATE_ROLES[roleName];
    return role ? [ORIENT_TO_MASK[role.orient]] : [];
  }
  const role = WANG4_ROTATE_ROLES[roleName];
  if (!role)
    return [];
  const orient = role.orient;
  if (orient === 'iso' || orient === 'all4')
    return [ORIENT_TO_MASK[orient]];
  const masks = new Set<number>();
  let o: AutotileOrient = orient;
  for (let i = 0; i < 4; i++) {
    masks.add(ORIENT_TO_MASK[o]);
    o = CW90[o];
  }
  return [...masks];
}

function cellToColRow(
  i: number,
  shape: readonly [number, number],
  order: 'rowMajor' | 'colMajor',
): [number, number] {
  const [rows, cols] = shape;
  if (order === 'rowMajor') {
    return [i % cols, Math.floor(i / cols)];
  }
  return [Math.floor(i / rows), i % rows];
}

function atlasTilesPerRow(spriteKey: string, atlasName: string, deps: ExpansionDeps): number {
  const atlasConfig = deps.atlasConfigs.get(atlasName);
  const atlasImage = deps.atlasImages.get(atlasName);
  if (!atlasConfig || !atlasImage)
    throw new Error(`Sprite "${spriteKey}" autotile references unknown or unloaded atlas "${atlasName}"`);
  const tileWidth = atlasConfig.tileWidth ?? 16;
  return Math.max(1, Math.floor(atlasImage.width / tileWidth));
}
