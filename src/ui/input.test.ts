import { describe, expect, it } from 'vitest';

import { isIgnoredKey } from './input';

function key(k: string, mods: Partial<Record<'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey', boolean>> = {}, altGraph = false) {
  return {
    altKey: false,
    ctrlKey: false,
    key: k,
    metaKey: false,
    shiftKey: false,
    ...mods,
    getModifierState: (name: string) => altGraph && name === 'AltGraph',
  };
}

describe('isIgnoredKey', () => {
  it('lets plain keys through', () => {
    expect(isIgnoredKey(key('f'))).toBe(false);
    expect(isIgnoredKey(key('ArrowUp'))).toBe(false);
  });

  it('lets Shift-typed characters through', () => {
    expect(isIgnoredKey(key('>', { shiftKey: true }))).toBe(false);
  });

  it('ignores Ctrl, Alt and Meta combinations', () => {
    expect(isIgnoredKey(key('f', { ctrlKey: true }))).toBe(true);
    expect(isIgnoredKey(key('c', { metaKey: true }))).toBe(true);
    expect(isIgnoredKey(key('i', { altKey: true }))).toBe(true);
  });

  it('lets AltGr-typed characters through (Windows reports AltGr as Ctrl+Alt)', () => {
    expect(isIgnoredKey(key('>', { altKey: true, ctrlKey: true }, true))).toBe(false);
  });

  it('ignores modifier keys pressed on their own', () => {
    for (const k of ['Shift', 'Control', 'Alt', 'AltGraph', 'Meta'])
      expect(isIgnoredKey(key(k)), k).toBe(true);
  });
});
