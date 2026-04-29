import type { Generator } from './generator';

type GeneratorFactory = (params: Record<string, unknown>) => Generator;

const registry = new Map<string, GeneratorFactory>();

export function registerGenerator(id: string, factory: GeneratorFactory): void {
  if (registry.has(id))
    throw new Error(`Generator "${id}" is already registered.`);
  registry.set(id, factory);
}

export function buildGenerator(id: string, params: Record<string, unknown>): Generator {
  const factory = registry.get(id);
  if (!factory)
    throw new Error(`Unknown generator: "${id}".`);
  return factory(params);
}

export function isGeneratorRegistered(id: string): boolean {
  return registry.has(id);
}
