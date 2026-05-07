import type { AtlasConfig, ConcreteSpriteEntry, LoadedAutotile, LoadedSpriteRule, LoadedSpriteSource, SpriteEntry, SpriteMap, SpritePackConfig, SpriteRefEntry, SpriteTransform, TerrainVariantConfig } from './sprite-config';

import { TILE_SIZE } from '@/config/constants';

import { expandAutotile } from './autotile-presets';
import { autotileVariantKey } from './autotile-resolver';

const DEFAULT_CHROMAKEY = '#FFFFFF';

const DISALLOWED_SCHEMES = /^(?:javascript|data|file):/i;
const ABSOLUTE_URL = /^[a-z][a-z0-9+.-]*:\/\//i;
const TRAILING_SLASH = /\/$/;

function resolveAssetUrl(url: string): string {
  if (ABSOLUTE_URL.test(url) || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
  if (url.startsWith('/')) {
    return base.replace(TRAILING_SLASH, '') + url;
  }
  return url;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  if (DISALLOWED_SCHEMES.test(url)) {
    return Promise.reject(new Error(`Disallowed URL scheme: ${url}`));
  }
  const resolved = resolveAssetUrl(url);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${resolved}`));
    img.crossOrigin = 'anonymous';
    img.src = resolved;
  });
}

export function normalizeEntry(value: SpriteEntry | string): SpriteEntry {
  if (typeof value === 'string') {
    return { type: 'image', url: value };
  }
  return value;
}

export function normalizeAtlas(value: AtlasConfig | string): AtlasConfig {
  if (typeof value === 'string') {
    return { url: value };
  }
  return value;
}

function drawToCanvas(
  source: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = TILE_SIZE;
  c.height = TILE_SIZE;
  const ctx = c.getContext('2d')!;
  // Atlas tiles may be smaller than TILE_SIZE; upscale them without interpolation.
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, TILE_SIZE, TILE_SIZE);
  return c;
}

export function isSpriteRefEntry(entry: SpriteEntry): entry is SpriteRefEntry {
  return 'ref' in entry;
}

export function isAtlasIndex(entry: SpriteEntry): entry is SpriteEntry & { index: number } {
  return !isSpriteRefEntry(entry) && entry.type === 'atlas' && 'index' in entry;
}

function applyTransparencyColor(canvas: HTMLCanvasElement, colorHex: string): void {
  const ctx = canvas.getContext('2d')!;
  let imageData: ImageData;
  try {
    imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  }
  catch {
    console.warn('[sprite-loader] Cannot read image data for transparency (CORS / tainted canvas)');
    return;
  }
  const data = imageData.data;
  const [tR, tG, tB] = parseHexColor(colorHex);
  const tolerance = 10;

  for (let i = 0; i < data.length; i += 4) {
    if (
      Math.abs(data[i] - tR) <= tolerance
      && Math.abs(data[i + 1] - tG) <= tolerance
      && Math.abs(data[i + 2] - tB) <= tolerance
    ) {
      data[i + 3] = 0;
    }
  }
  ctx.putImageData(imageData, 0, 0);
}

export interface TintInfo {
  id: string;
  fgColor: string;
}

const HEX_COLOR_RE = /^#(?:([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})|([0-9a-f])([0-9a-f])([0-9a-f]))$/i;

export function parseHexColor(hex: string): [number, number, number] {
  const match = hex.match(HEX_COLOR_RE);
  if (!match) {
    throw new Error(`Invalid hex color: ${hex}. Expected format: #RGB or #RRGGBB`);
  }
  if (match[1]) {
    return [
      Number.parseInt(match[1], 16),
      Number.parseInt(match[2], 16),
      Number.parseInt(match[3], 16),
    ];
  }
  // Expand shorthand: #abc → #aabbcc
  return [
    Number.parseInt(match[4] + match[4], 16),
    Number.parseInt(match[5] + match[5], 16),
    Number.parseInt(match[6] + match[6], 16),
  ];
}

function colorizeChromakey(
  baseCanvas: HTMLCanvasElement,
  materialColor: string,
  chromakeyHex: string,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = TILE_SIZE;
  c.height = TILE_SIZE;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(baseCanvas, 0, 0);

  let imageData: ImageData;
  try {
    imageData = ctx.getImageData(0, 0, TILE_SIZE, TILE_SIZE);
  }
  catch {
    console.warn('[sprite-loader] Cannot read image data (CORS / tainted canvas)');
    return c;
  }
  const data = imageData.data;

  const [ckR, ckG, ckB] = parseHexColor(chromakeyHex);
  const [matR, matG, matB] = parseHexColor(materialColor);

  // Chromakey tolerance: pixels close to the chromakey color get colorized
  const tolerance = 60;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const dr = Math.abs(r - ckR);
    const dg = Math.abs(g - ckG);
    const db = Math.abs(b - ckB);

    if (dr <= tolerance && dg <= tolerance && db <= tolerance) {
      // Normalize pixel brightness to 0..1 range (765 = 255 * 3)
      const brightness = (r + g + b) / 765;
      data[i] = Math.min(255, Math.round(matR * brightness));
      data[i + 1] = Math.min(255, Math.round(matG * brightness));
      data[i + 2] = Math.min(255, Math.round(matB * brightness));
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return c;
}

interface LoadedSpriteEntry {
  baseCanvas: HTMLCanvasElement;
  chromakeyColor: string;
  hasMaterialChromakey: boolean;
  key: string;
}

function cloneTerrainVariants(variants: TerrainVariantConfig | undefined): TerrainVariantConfig {
  if (!variants)
    return {};
  return Object.fromEntries(
    Object.entries(variants).map(([key, entries]) => [
      key,
      entries?.map(entry => ({ ...entry })) ?? [],
    ]),
  ) as TerrainVariantConfig;
}

async function loadSpriteEntry(
  key: string,
  raw: ConcreteSpriteEntry | string,
  atlasImages: ReadonlyMap<string, HTMLImageElement>,
  atlasConfigs: ReadonlyMap<string, AtlasConfig>,
): Promise<LoadedSpriteEntry> {
  const entry = normalizeEntry(raw) as ConcreteSpriteEntry;

  let baseCanvas: HTMLCanvasElement;

  if (entry.type === 'image') {
    const img = await loadImage(entry.url);
    baseCanvas = drawToCanvas(img, 0, 0, img.width, img.height);
  }
  else if (isAtlasIndex(entry)) {
    const atlasImg = atlasImages.get(entry.atlas);
    if (!atlasImg)
      throw new Error(`Atlas "${entry.atlas}" not found for sprite "${key}"`);
    const cfg = atlasConfigs.get(entry.atlas)!;
    const tw = cfg.tileWidth ?? TILE_SIZE;
    const th = cfg.tileHeight ?? TILE_SIZE;
    const cols = Math.floor(atlasImg.width / tw);
    const x = (entry.index % cols) * tw;
    const y = Math.floor(entry.index / cols) * th;
    baseCanvas = drawToCanvas(atlasImg, x, y, tw, th);
    if (cfg.transparencyColor)
      applyTransparencyColor(baseCanvas, cfg.transparencyColor);
  }
  else {
    const atlasImg = atlasImages.get(entry.atlas);
    if (!atlasImg)
      throw new Error(`Atlas "${entry.atlas}" not found for sprite "${key}"`);
    const cfg = atlasConfigs.get(entry.atlas)!;
    const w = entry.w ?? cfg.tileWidth ?? TILE_SIZE;
    const h = entry.h ?? cfg.tileHeight ?? TILE_SIZE;
    if (entry.x + w > atlasImg.width || entry.y + h > atlasImg.height) {
      throw new Error(
        `Atlas region out of bounds for "${key}": x=${entry.x} y=${entry.y} w=${w} h=${h}, atlas=${atlasImg.width}x=${atlasImg.height}`,
      );
    }
    baseCanvas = drawToCanvas(atlasImg, entry.x, entry.y, w, h);
    if (cfg.transparencyColor)
      applyTransparencyColor(baseCanvas, cfg.transparencyColor);
  }

  const hasMaterialChromakey = 'materialChromakey' in entry && entry.materialChromakey === true;
  const chromakeyColor = ('chromakeyColor' in entry && entry.chromakeyColor) || DEFAULT_CHROMAKEY;

  return { baseCanvas, chromakeyColor, hasMaterialChromakey, key };
}

function addLoadedSpriteEntry(
  sprites: SpriteMap,
  chromakeyBases: Map<string, { canvas: HTMLCanvasElement; chromakeyColor: string }>,
  entry: LoadedSpriteEntry,
): void {
  const { baseCanvas, chromakeyColor, hasMaterialChromakey, key } = entry;
  sprites[key] = baseCanvas;

  if (hasMaterialChromakey) {
    chromakeyBases.set(key, { canvas: baseCanvas, chromakeyColor });
  }
}

/**
 * Lazily generate (and cache) a chromakey-tinted variant of `${baseKey}-${tintId}`.
 * Returns the variant key when available, otherwise undefined.
 *
 * Variants are generated on first lookup so startup does not pay the
 * full chromakey × tint cartesian product. Subsequent lookups hit the
 * pre-existing entry in `source.sprites`.
 */
export function ensureTintedSprite(
  source: LoadedSpriteSource,
  baseKey: string,
  tintId: string,
): string | undefined {
  const variantKey = `${baseKey}-${tintId}`;
  if (source.sprites[variantKey])
    return variantKey;
  const base = source.chromakeyBases?.get(baseKey);
  if (!base)
    return undefined;
  const tintColor = source.tintColors?.get(tintId);
  if (!tintColor)
    return undefined;
  const generated = colorizeChromakey(base.canvas, tintColor, base.chromakeyColor);
  source.sprites[variantKey] = generated;
  source.generatedSpriteKeys?.add(variantKey);
  return variantKey;
}

/**
 * Load a sprite pack configuration into a SpriteMap.
 * Missing or failed sprites are omitted — merge with procedural fallbacks after.
 */
export async function loadSpritePack(
  config: SpritePackConfig,
  tintSources: TintInfo[],
  fallback?: LoadedSpriteSource,
): Promise<LoadedSpriteSource> {
  const atlasImages = new Map<string, HTMLImageElement>();
  const atlasConfigs = new Map<string, AtlasConfig>();

  if (config.atlases) {
    const entries = Object.entries(config.atlases);
    const results = await Promise.allSettled(
      entries.map(async ([key, value]) => {
        const atlas = normalizeAtlas(value);
        const img = await loadImage(atlas.url);
        return [key, img, atlas] as const;
      }),
    );

    for (const result of results) {
      if (result.status === 'fulfilled') {
        const [key, img, atlas] = result.value;
        atlasImages.set(key, img);
        atlasConfigs.set(key, atlas);
      }
      else {
        console.warn(`[sprite-loader] Atlas load failed:`, result.reason);
      }
    }
  }

  const sprites: SpriteMap = {};
  const spriteRules: LoadedSpriteRule[] = [];
  const generatedSpriteKeys = new Set<string>();
  const chromakeyBases = new Map<string, { canvas: HTMLCanvasElement; chromakeyColor: string }>();
  const tintColors = new Map<string, string>();
  for (const tint of tintSources) {
    tintColors.set(tint.id, tint.fgColor);
  }
  const autotile: Record<string, LoadedAutotile> = {};
  const spriteRefs: Record<string, SpriteTransform> = {};
  const families = config.families ?? {};

  // Validate families: every member must be a defined sprite key.
  const declaredSpriteKeys = new Set(Object.keys(config.sprites));
  for (const [familyName, members] of Object.entries(families)) {
    for (const member of members) {
      if (!declaredSpriteKeys.has(member)) {
        throw new Error(`Family "${familyName}" references unknown sprite "${member}"`);
      }
    }
  }

  // Resolve ref entries before loading — transform refs cannot point at
  // autotile sprites or other refs.
  const resolvedEntries: Array<[string, ConcreteSpriteEntry | string]> = [];
  for (const [key, raw] of Object.entries(config.sprites)) {
    const entry = normalizeEntry(raw);
    if (isSpriteRefEntry(entry)) {
      const targetRaw = config.sprites[entry.ref];
      if (targetRaw === undefined)
        throw new Error(`Sprite ref "${key}" points to unknown sprite "${entry.ref}"`);
      const targetEntry = normalizeEntry(targetRaw);
      if (isSpriteRefEntry(targetEntry))
        throw new Error(`Sprite ref "${key}" points to another ref "${entry.ref}" (chains not allowed)`);
      if ('autotile' in targetEntry && targetEntry.autotile)
        throw new Error(`Sprite ref "${key}" points to autotile sprite "${entry.ref}"`);
      spriteRefs[key] = { flipX: entry.flipX, flipY: entry.flipY, rotate: entry.rotate };
      resolvedEntries.push([key, targetRaw as ConcreteSpriteEntry | string]);
    }
    else {
      resolvedEntries.push([key, raw as ConcreteSpriteEntry | string]);
    }
  }

  // Collect autotile configs from non-ref entries.
  for (const [key, raw] of Object.entries(config.sprites)) {
    const entry = normalizeEntry(raw);
    if (isSpriteRefEntry(entry) || !entry.autotile)
      continue;

    const expanded = expandAutotile(key, entry.autotile, { atlasConfigs, atlasImages });
    for (const warning of expanded.warnings) {
      console.warn(`[sprite-loader] ${warning}`);
    }

    const topology: 'blob47' | 'wang4' = entry.autotile.preset === 'blob47-partial-rotate' ? 'blob47' : 'wang4';
    const mode = entry.autotile.mode ?? 'sameSprite';
    if (mode === 'family') {
      const familyName = entry.autotile.family;
      if (!familyName)
        throw new Error(`Sprite "${key}" autotile mode 'family' requires 'family' name`);
      const famMembers = families[familyName];
      if (!famMembers)
        throw new Error(`Sprite "${key}" autotile references unknown family "${familyName}"`);
      autotile[key] = {
        familyMembers: new Set(famMembers),
        mode: 'family',
        topology,
        variants: expanded.variants,
      };
    }
    else {
      autotile[key] = {
        familyMembers: new Set([key]),
        mode: 'sameSprite',
        topology,
        variants: expanded.variants,
      };
    }
  }

  const imageResults = await Promise.allSettled(
    resolvedEntries.map(async ([key, raw]) => loadSpriteEntry(key, raw, atlasImages, atlasConfigs)),
  );

  for (const result of imageResults) {
    if (result.status === 'fulfilled') {
      addLoadedSpriteEntry(sprites, chromakeyBases, result.value);
    }
    else {
      console.warn(`[sprite-loader] Sprite load failed:`, result.reason);
    }
  }

  const ruleEntries = (config.spriteRules ?? []).map((rule, index) => {
    const raw = rule.sprite;
    const entry = normalizeEntry(raw);
    if (isSpriteRefEntry(entry)) {
      const targetRaw = config.sprites[entry.ref];
      if (targetRaw !== undefined && !isSpriteRefEntry(normalizeEntry(targetRaw))) {
        return { raw: targetRaw as ConcreteSpriteEntry | string, rule, spriteKey: `__spriteRule:${index}` };
      }
    }
    return { raw: raw as ConcreteSpriteEntry | string, rule, spriteKey: `__spriteRule:${index}` };
  });
  const ruleResults = await Promise.allSettled(
    ruleEntries.map(async ({ raw, rule, spriteKey }) => ({
      entry: await loadSpriteEntry(spriteKey, raw, atlasImages, atlasConfigs),
      rule,
      spriteKey,
    })),
  );

  for (const result of ruleResults) {
    if (result.status === 'fulfilled') {
      const { entry, rule, spriteKey } = result.value;
      addLoadedSpriteEntry(sprites, chromakeyBases, entry);
      spriteRules.push({ base: rule.base, spriteKey, tags: [...rule.tags] });
    }
    else {
      console.warn(`[sprite-loader] Sprite rule load failed:`, result.reason);
    }
  }

  // Pre-load autotile variant canvases for concrete (non-ref) variants.
  const autotileVariantLoads: Array<Promise<LoadedSpriteEntry>> = [];
  const autotileVariantKeys: string[] = [];
  for (const [spriteKey, cfg] of Object.entries(autotile)) {
    for (const [mask, variant] of Object.entries(cfg.variants)) {
      if ('ref' in variant)
        continue; // ref variants are resolved at draw time
      const vKey = autotileVariantKey(spriteKey, Number(mask));
      autotileVariantKeys.push(vKey);
      autotileVariantLoads.push(loadSpriteEntry(vKey, variant as ConcreteSpriteEntry, atlasImages, atlasConfigs));
    }
  }
  if (autotileVariantLoads.length > 0) {
    const variantResults = await Promise.allSettled(autotileVariantLoads);
    for (let i = 0; i < variantResults.length; i++) {
      const result = variantResults[i];
      if (result.status === 'fulfilled') {
        addLoadedSpriteEntry(sprites, chromakeyBases, result.value);
      }
      else {
        console.warn(`[sprite-loader] Autotile variant load failed (${autotileVariantKeys[i]}):`, result.reason);
      }
    }
  }

  if (fallback) {
    const fallbackGeneratedKeys = fallback.generatedSpriteKeys ?? new Set<string>();
    for (const [key, canvas] of Object.entries(fallback.sprites)) {
      if (!sprites[key]) {
        sprites[key] = canvas;
        if (fallbackGeneratedKeys.has(key))
          generatedSpriteKeys.add(key);
      }
    }
    if (fallback.chromakeyBases) {
      for (const [key, base] of fallback.chromakeyBases) {
        if (!chromakeyBases.has(key))
          chromakeyBases.set(key, base);
      }
    }
  }

  return {
    autotile,
    chromakeyBases,
    generatedSpriteKeys,
    spriteRefs,
    spriteRules,
    sprites,
    terrainVariants: cloneTerrainVariants(config.terrainVariants),
    tintColors,
  };
}
