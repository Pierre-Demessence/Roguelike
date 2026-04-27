import type { AtlasConfig, LoadedSpriteRule, LoadedSpriteSource, SpriteEntry, SpriteMap, SpritePackConfig, TerrainVariantConfig } from './sprite-config';

import { TILE_SIZE } from '@/config/constants';
import { mergeTerrainMaterials } from '@/types';

const DEFAULT_CHROMAKEY = '#FFFFFF';

const DISALLOWED_SCHEMES = /^(?:javascript|data|file):/i;

function loadImage(url: string): Promise<HTMLImageElement> {
  if (DISALLOWED_SCHEMES.test(url)) {
    return Promise.reject(new Error(`Disallowed URL scheme: ${url}`));
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.crossOrigin = 'anonymous';
    img.src = url;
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

export function isAtlasIndex(entry: SpriteEntry): entry is SpriteEntry & { index: number } {
  return entry.type === 'atlas' && 'index' in entry;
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
  raw: SpriteEntry | string,
  atlasImages: ReadonlyMap<string, HTMLImageElement>,
  atlasConfigs: ReadonlyMap<string, AtlasConfig>,
): Promise<LoadedSpriteEntry> {
  const entry = normalizeEntry(raw);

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
  chromakeySprites: { key: string; canvas: HTMLCanvasElement; chromakeyColor: string }[],
  entry: LoadedSpriteEntry,
): void {
  const { baseCanvas, chromakeyColor, hasMaterialChromakey, key } = entry;
  sprites[key] = baseCanvas;

  if (hasMaterialChromakey) {
    chromakeySprites.push({ canvas: baseCanvas, chromakeyColor, key });
  }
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
  const chromakeySprites: { key: string; canvas: HTMLCanvasElement; chromakeyColor: string }[] = [];

  const spriteEntries = Object.entries(config.sprites);
  const imageResults = await Promise.allSettled(
    spriteEntries.map(async ([key, raw]) => loadSpriteEntry(key, raw, atlasImages, atlasConfigs)),
  );

  for (const result of imageResults) {
    if (result.status === 'fulfilled') {
      addLoadedSpriteEntry(sprites, chromakeySprites, result.value);
    }
    else {
      console.warn(`[sprite-loader] Sprite load failed:`, result.reason);
    }
  }

  const ruleEntries = (config.spriteRules ?? []).map((rule, index) => ({
    rule,
    spriteKey: `__spriteRule:${index}`,
  }));
  const ruleResults = await Promise.allSettled(
    ruleEntries.map(async ({ rule, spriteKey }) => ({
      entry: await loadSpriteEntry(spriteKey, rule.sprite, atlasImages, atlasConfigs),
      rule,
      spriteKey,
    })),
  );

  for (const result of ruleResults) {
    if (result.status === 'fulfilled') {
      const { entry, rule, spriteKey } = result.value;
      addLoadedSpriteEntry(sprites, chromakeySprites, entry);
      spriteRules.push({ base: rule.base, spriteKey, tags: [...rule.tags] });
    }
    else {
      console.warn(`[sprite-loader] Sprite rule load failed:`, result.reason);
    }
  }

  for (const { canvas, chromakeyColor, key } of chromakeySprites) {
    for (const tint of tintSources) {
      const variantKey = `${key}-${tint.id}`;
      if (!sprites[variantKey]) {
        sprites[variantKey] = colorizeChromakey(canvas, tint.fgColor, chromakeyColor);
        generatedSpriteKeys.add(variantKey);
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
  }

  return {
    generatedSpriteKeys,
    spriteRules,
    sprites,
    terrainMaterials: mergeTerrainMaterials(config.terrainMaterials),
    terrainVariants: cloneTerrainVariants(config.terrainVariants),
  };
}
