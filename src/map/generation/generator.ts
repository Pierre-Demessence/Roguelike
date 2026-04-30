import type { Role, RoleGrid } from './roles';

export type WriteMode = 'paint-fresh' | 'overlay' | 'carve' | 'stamp' | 'crop';

export interface GeneratorContract {
  produces?: Role[];
  readBase?: Role[];
  requires?: Role[];
  writeMode: WriteMode;
  writes: Role[];
}

export interface GeneratorContext {
  grid: RoleGrid;
  height: number;
  width: number;
  rng: () => number;
}

export interface Generator {
  readonly id: string;
  readonly contract: GeneratorContract;
  run: (ctx: GeneratorContext) => void | { error: string };
}
