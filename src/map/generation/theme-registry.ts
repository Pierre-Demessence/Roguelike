import type { Theme } from './theme';

const registry = new Map<string, Theme>();

export function registerTheme(theme: Theme): void {
  if (registry.has(theme.id))
    throw new Error(`Theme "${theme.id}" is already registered.`);
  registry.set(theme.id, theme);
}

export function getTheme(id: string): Theme {
  const theme = registry.get(id);
  if (!theme)
    throw new Error(`Unknown theme: "${id}".`);
  return theme;
}
