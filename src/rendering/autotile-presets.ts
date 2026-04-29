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

const PRESETS = ['wang4', 'wang4-strip', 'wang4-9tile', 'blob47-partial-rotate'] as const;
export type AutotilePresetName = typeof PRESETS[number];

export function isAutotilePreset(value: string): value is AutotilePresetName {
  return (PRESETS as readonly string[]).includes(value);
}

/** True if the preset uses 8-neighbor (corner-aware) topology. */
export function isBlob47Preset(preset: AutotilePresetName): boolean {
  return preset === 'blob47-partial-rotate';
}

/**
 * Roles for `blob47-partial-rotate`. Each role describes its canonical mask
 * (cardinals + corners) and the number of distinct rotations under CW90.
 *
 * Corner bit layout (within the 4-bit `corners` field):
 *   bit 0 = NE, bit 1 = SE, bit 2 = SW, bit 3 = NW.
 * Full mask = cardinals | (corners << 4).
 */
interface Blob47RoleDef {
  cardinals: number;
  corners: number;
  /**
   * If true, also produce a vertically-flipped variant set covering the
   * mirror role. Useful for "asymmetric inner-corner" tiles where one
   * sprite covers both the NE-corner and SE-corner cases via flipY.
   */
  flipY?: boolean;
  /** rot1: 4-fold symmetric (no rotation needed). rot2: 2-fold (1 derived). rot4: asymmetric (3 derived). */
  symmetry: 'rot1' | 'rot2' | 'rot4';
}

const BLOB47_PARTIAL_ROLES: Record<string, Blob47RoleDef> = {
  // SE, no corner
  corner: { cardinals: 0b0110, corners: 0b0000, symmetry: 'rot4' },
  // SE + SE corner
  cornerFull: { cardinals: 0b0110, corners: 0b0010, symmetry: 'rot4' },
  // NESW + SW + SE corners (south pair, two adjacent corners). Cards are
  // rotation-symmetric, so the 4 rotations cover all 4 "cross-with-2-
  // adjacent-corners" masks (111, 207, 159, 63). Diagonal pairs
  // (NE+SW, NW+SE) remain uncovered and degrade gracefully.
  crossDoublePartial: { cardinals: 0b1111, corners: 0b0110, symmetry: 'rot4' },
  // NESW + SW corner only. Cards NESW are rotation-symmetric, so the 4
  // rotations cover all 4 "cross-with-1-corner" masks (79, 143, 31, 47)
  // without needing a flipY mirror.
  crossPartial: { cardinals: 0b1111, corners: 0b0100, symmetry: 'rot4' },
  // S
  edge: { cardinals: 0b0100, corners: 0b0000, symmetry: 'rot4' },
  // NESW + 3 corners (NE + SE + SW; NW empty)
  interior3: { cardinals: 0b1111, corners: 0b0111, symmetry: 'rot4' },
  // NESW, no corners (the cross)
  interiorBare: { cardinals: 0b1111, corners: 0b0000, symmetry: 'rot1' },
  // NESW + all corners (full lake interior)
  interiorFull: { cardinals: 0b1111, corners: 0b1111, symmetry: 'rot1' },
  // NS (vertical pipe)
  pipeV: { cardinals: 0b0101, corners: 0b0000, symmetry: 'rot2' },
  // NES, no corners
  tjunction: { cardinals: 0b0111, corners: 0b0000, symmetry: 'rot4' },
  // NES + NE + SE corners
  tjunctionFull: { cardinals: 0b0111, corners: 0b0011, symmetry: 'rot4' },
  // NES + SE corner only. flipY=true derives the NES + NE mirror, so
  // this single role + sprite covers all 8 "3-cards-1-corner" masks.
  tjunctionPartial: { cardinals: 0b0111, corners: 0b0010, flipY: true, symmetry: 'rot4' },
};

function blob47Mask(role: Blob47RoleDef): number {
  return role.cardinals | (role.corners << 4);
}

/**
 * Rotate an 8-bit blob47 mask CW 90°. Cardinals (bits 0..3) and corners
 * (bits 4..7) each rotate independently within their 4-bit field:
 *   N→E→S→W→N and NE→SE→SW→NW→NE.
 */
function rotateBlob47CW90(mask: number): number {
  const card = mask & 0x0F;
  const corn = (mask >> 4) & 0x0F;
  const newCard = ((card << 1) | (card >> 3)) & 0x0F;
  const newCorn = ((corn << 1) | (corn >> 3)) & 0x0F;
  return newCard | (newCorn << 4);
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
  const blob47 = isBlob47Preset(config.preset);

  if (config.preset === 'wang4') {
    expandWang4Scattered(spriteKey, config, symmetry.rotate, variants);
  }
  else if (config.preset === 'wang4-strip') {
    expandWang4Strip(spriteKey, config, variants, deps);
  }
  else if (config.preset === 'wang4-9tile') {
    expandWang4NineTile(spriteKey, config, variants, deps);
  }
  else {
    expandBlob47Partial(spriteKey, config, symmetry.rotate, variants);
  }

  applyOverrides(spriteKey, config, variants, blob47);
  if (!blob47)
    applyFallbacks(spriteKey, config, variants);
  else if (config.fallbacks && Object.keys(config.fallbacks).length > 0)
    throw new Error(`Sprite "${spriteKey}" autotile preset "${config.preset}": fallbacks are not supported for blob47 (the partial sheet is paired with a map-gen invariant)`);

  const warnings: string[] = [];
  if (!blob47) {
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

/**
 * Expand a `blob47-partial-rotate` config. Each role has a canonical
 * (cardinals, corners) mask; with rotate=true (the only supported mode for
 * this preset), the engine derives the other rotations via CW90.
 *
 * Output keys are 8-bit extended masks (0..255). Of the 47 canonical masks,
 * 28 are covered by the 9 authored roles (rotated). The remaining 19 are
 * filled in by dropping corner bits until a covered cardinal-equivalent
 * mask is found — visually a tile with the right outline but without the
 * inner-corner fill. This makes the renderer robust against map-gen edge
 * cases that the lake-invariant smoothing pass cannot eliminate (e.g.
 * 3-cardinals-with-1-corner elbows).
 */
function expandBlob47Partial(
  spriteKey: string,
  config: AutotileConfig,
  rotate: boolean,
  variants: Record<string, AutotileVariantEntry>,
): void {
  if (!rotate)
    throw new Error(`Sprite "${spriteKey}" autotile preset "blob47-partial-rotate" requires symmetry.rotate=true`);
  const tiles = config.tiles ?? {};
  const validRoles = Object.keys(BLOB47_PARTIAL_ROLES).join(', ');

  for (const [roleName, tile] of Object.entries(tiles)) {
    const role = BLOB47_PARTIAL_ROLES[roleName];
    if (!role) {
      throw new Error(
        `Sprite "${spriteKey}" autotile: role "${roleName}" is not valid for preset "blob47-partial-rotate". Valid roles: ${validRoles}`,
      );
    }
    if (tile.orient !== undefined) {
      throw new Error(
        `Sprite "${spriteKey}" autotile role "${roleName}": "orient" is not supported for preset "blob47-partial-rotate" (canonical mask is derived from the role name).`,
      );
    }
    placeBlob47TileWithRotation(spriteKey, tile, role, variants);
  }

  fillBlob47UncoveredMasks(variants);
}

/**
 * For every 8-bit mask whose cardinals form a covered shape but corner bits
 * are uncovered, alias to the entry with fewer (or zero) corner bits. This
 * preserves the cardinal outline and degrades gracefully on uncovered
 * combinations of corner bits.
 */
function fillBlob47UncoveredMasks(variants: Record<string, AutotileVariantEntry>): void {
  for (let mask = 1; mask <= 255; mask++) {
    if (variants[String(mask)])
      continue;
    const cards = mask & 0x0F;
    let corners = (mask >> 4) & 0x0F;
    // Try progressively dropping corner bits (from highest to lowest) until
    // we find a covered mask. Worst case lands on `cards | 0` (no corners).
    let fallback: AutotileVariantEntry | undefined;
    for (let drop = 0; drop < 4; drop++) {
      const candidate = cards | (corners << 4);
      if (variants[String(candidate)]) {
        fallback = variants[String(candidate)];
        break;
      }
      // Drop the highest set corner bit.
      if (corners === 0)
        break;
      corners &= corners - 1;
    }
    if (!fallback && variants[String(cards)])
      fallback = variants[String(cards)];
    if (fallback)
      variants[String(mask)] = fallback;
  }
}

function placeBlob47TileWithRotation(
  spriteKey: string,
  tile: AutotileTile,
  role: Blob47RoleDef,
  variants: Record<string, AutotileVariantEntry>,
): void {
  const canonicalMask = blob47Mask(role);
  const canonicalEntry = tileToEntry(tile);
  setVariant(spriteKey, variants, canonicalMask, canonicalEntry);

  const refTarget = 'ref' in canonicalEntry
    ? canonicalEntry.ref
    : autotileVariantKey(spriteKey, canonicalMask);
  const baseRotate = 'ref' in canonicalEntry ? (canonicalEntry.rotate ?? 0) : 0;
  const baseFlipX = 'ref' in canonicalEntry ? canonicalEntry.flipX : undefined;
  const baseFlipY = 'ref' in canonicalEntry ? canonicalEntry.flipY : undefined;

  if (role.symmetry !== 'rot1') {
    let mask = canonicalMask;
    for (let steps = 1; steps < 4; steps++) {
      mask = rotateBlob47CW90(mask);
      if (mask === canonicalMask)
        continue;
      if (variants[String(mask)])
        continue;
      const combinedRotate = ((baseRotate + steps * 90) % 360) as 0 | 90 | 180 | 270;
      variants[String(mask)] = {
        flipX: baseFlipX,
        flipY: baseFlipY,
        ref: refTarget,
        rotate: combinedRotate,
      };
    }
  }

  if (role.flipY) {
    // Vertical flip: cardinals N↔S, corners NE↔SE / NW↔SW. Also rotates
    // through CW90 to fill in the mirror set's other orientations.
    // When a sprite is flipped vertically, the visual rotation perceived
    // by the renderer for a given mask reverses; emit `rotate: -steps*90`
    // (mod 360) to keep the on-screen orientation consistent with the
    // mask's intended cardinal layout.
    const mirroredCanonical = flipBlob47MaskY(canonicalMask);
    if (!variants[String(mirroredCanonical)]) {
      variants[String(mirroredCanonical)] = {
        flipX: baseFlipX,
        flipY: !baseFlipY,
        ref: refTarget,
        rotate: (baseRotate % 360) as 0 | 90 | 180 | 270,
      };
    }
    if (role.symmetry !== 'rot1') {
      let mask = mirroredCanonical;
      for (let steps = 1; steps < 4; steps++) {
        mask = rotateBlob47CW90(mask);
        if (mask === mirroredCanonical)
          continue;
        if (variants[String(mask)])
          continue;
        const combinedRotate = ((baseRotate + ((4 - steps) * 90)) % 360) as 0 | 90 | 180 | 270;
        variants[String(mask)] = {
          flipX: baseFlipX,
          flipY: !baseFlipY,
          ref: refTarget,
          rotate: combinedRotate,
        };
      }
    }
  }
}

/**
 * Flip an 8-bit blob47 mask vertically: cardinals N↔S, corners NE↔SE
 * and NW↔SW.
 */
function flipBlob47MaskY(mask: number): number {
  const card = mask & 0x0F;
  const corn = (mask >> 4) & 0x0F;
  // Cards: bit 0=N, bit 2=S → swap.
  const newCard = (card & 0b1010) | ((card & 0b0001) << 2) | ((card & 0b0100) >> 2);
  // Corners: bit 0=NE↔bit 1=SE, bit 3=NW↔bit 2=SW.
  const newCorn
    = ((corn & 0b0001) << 1)
      | ((corn & 0b0010) >> 1)
      | ((corn & 0b0100) << 1)
      | ((corn & 0b1000) >> 1);
  return newCard | (newCorn << 4);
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
  blob47: boolean,
): void {
  const overrides = config.overrides;
  if (!overrides)
    return;
  const max = blob47 ? 255 : 15;
  for (const [maskKey, entry] of Object.entries(overrides)) {
    const m = Number(maskKey);
    if (!Number.isInteger(m) || m < 0 || m > max)
      throw new Error(`Sprite "${spriteKey}" autotile override "${maskKey}" is not a valid mask 0..${max}`);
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
