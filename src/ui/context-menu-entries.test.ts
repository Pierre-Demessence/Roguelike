import type { ContextMenuCallbacks } from './context-menu-entries';
import type { TileTooltipData } from '@/ui/UIContext';

import { describe, expect, it, vi } from 'vitest';

import { TileType } from '@/types/tile';

import { buildContextMenuEntries } from './context-menu-entries';

function makeCallbacks(): ContextMenuCallbacks & { calls: unknown[][] } {
  const calls: unknown[][] = [];
  return {
    calls,
    submitAction: vi.fn((a: unknown) => { calls.push(['submitAction', a]); }),
    requestAutoPath: vi.fn((_x: number, _y: number) => {
      calls.push(['requestAutoPath', _x, _y]);
      return true;
    }),
  };
}

function emptyData(label = 'Floor'): TileTooltipData {
  return { entities: [], explored: true, tileLabel: label, visible: true };
}

describe('buildContextMenuEntries', () => {
  it('empty floor (not same tile) → Move here', () => {
    const cb = makeCallbacks();
    const entries = buildContextMenuEntries(3, 3, 2, 3, emptyData(), TileType.Floor, cb);
    expect(entries).toHaveLength(1);
    expect(entries[0].label).toContain('Move here');
    entries[0].action();
    expect(cb.submitAction).toHaveBeenCalledWith({ dx: 1, dy: 0, type: 'move' });
  });

  it('same tile with no entities → Wait', () => {
    const cb = makeCallbacks();
    const entries = buildContextMenuEntries(5, 5, 5, 5, emptyData(), TileType.Floor, cb);
    expect(entries).toHaveLength(1);
    expect(entries[0].label).toContain('Wait');
    entries[0].action();
    expect(cb.submitAction).toHaveBeenCalledWith({ type: 'wait' });
  });

  it('adjacent enemy → Attack + Examine (no Move here)', () => {
    const cb = makeCallbacks();
    const data: TileTooltipData = {
      entities: [{ name: 'Goblin', entityId: 42, fgColor: '#0f0', glyph: 'g', level: 2 }],
      explored: true,
      tileLabel: 'Floor',
      visible: true,
    };
    const entries = buildContextMenuEntries(6, 5, 5, 5, data, TileType.Floor, cb);
    const labels = entries.map(e => e.label);
    expect(labels).toContain('⚔️ Attack Goblin');
    expect(labels).toContain('🔍 Examine Goblin');
    expect(labels).not.toContain(expect.stringContaining('Move'));
  });

  it('distant enemy → Examine + Move to (no Attack)', () => {
    const cb = makeCallbacks();
    const data: TileTooltipData = {
      entities: [{ name: 'Orc', entityId: 10, fgColor: '#0f0', glyph: 'O', level: 3 }],
      explored: true,
      tileLabel: 'Floor',
      visible: true,
    };
    const entries = buildContextMenuEntries(10, 10, 5, 5, data, TileType.Floor, cb);
    const labels = entries.map(e => e.label);
    expect(labels).not.toContain(expect.stringContaining('Attack'));
    expect(labels).toContain('🔍 Examine Orc');
    expect(labels).toContain('🚶 Move to');
    entries.find(e => e.label.includes('Move to'))!.action();
    expect(cb.requestAutoPath).toHaveBeenCalledWith(10, 10);
  });

  it('items on player tile → Pick up + Wait', () => {
    const cb = makeCallbacks();
    const data: TileTooltipData = {
      entities: [{ name: 'Iron Sword', entityId: 99, fgColor: '#aaa', glyph: '/', itemCategory: 'weapon' }],
      explored: true,
      tileLabel: 'Floor',
      visible: true,
    };
    const entries = buildContextMenuEntries(5, 5, 5, 5, data, TileType.Floor, cb);
    const labels = entries.map(e => e.label);
    expect(labels).toContain('📦 Pick up Iron Sword');
    expect(labels).toContain('🔍 Examine Iron Sword');
    expect(labels).toContain('⏳ Wait');
    entries.find(e => e.label.includes('Pick up'))!.action();
    expect(cb.submitAction).toHaveBeenCalledWith({ type: 'pickup' });
  });

  it('items on different tile → no Pick up, just Move', () => {
    const cb = makeCallbacks();
    const data: TileTooltipData = {
      entities: [{ name: 'Iron Sword', entityId: 99, fgColor: '#aaa', glyph: '/', itemCategory: 'weapon' }],
      explored: true,
      tileLabel: 'Floor',
      visible: true,
    };
    const entries = buildContextMenuEntries(6, 5, 5, 5, data, TileType.Floor, cb);
    const labels = entries.map(e => e.label);
    expect(labels).not.toContain(expect.stringContaining('Pick up'));
    expect(labels.some(l => l.includes('Examine Iron Sword'))).toBe(true);
    expect(labels.some(l => l.includes('Move here'))).toBe(true);
  });

  it('stairs on player tile → Descend + Wait', () => {
    const cb = makeCallbacks();
    const entries = buildContextMenuEntries(5, 5, 5, 5, emptyData('Stairs Down'), TileType.StairsDown, cb);
    const labels = entries.map(e => e.label);
    expect(labels).toContain('🪜 Descend stairs');
    expect(labels).toContain('⏳ Wait');
    entries.find(e => e.label.includes('Descend'))!.action();
    expect(cb.submitAction).toHaveBeenCalledWith({ type: 'descend' });
  });

  it('skips dead entities and the player', () => {
    const cb = makeCallbacks();
    const data: TileTooltipData = {
      explored: true,
      tileLabel: 'Floor',
      visible: true,
      entities: [
        { name: 'You', entityId: 1, fgColor: '#fff', glyph: '@', isPlayer: true },
        { name: 'Dead Goblin', dead: true, entityId: 2, fgColor: '#0f0', glyph: 'g', level: 1 },
      ],
    };
    const entries = buildContextMenuEntries(5, 5, 5, 5, data, TileType.Floor, cb);
    expect(entries).toHaveLength(1);
    expect(entries[0].label).toContain('Wait');
  });
});
