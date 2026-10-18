import type { ContextMenuCallbacks } from './context-menu-entries';
import type { TileId } from '@/types/tile';
import type { TileTooltipData } from '@/ui/UIContext';

import { eid } from '@pierre/ecs/test-utils';
import { describe, expect, it, vi } from 'vitest';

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

const PLAYER = { name: 'Hero', entityId: eid(1), fgColor: '#fff', glyph: '@', isPlayer: true } as const;

function emptyData(label = 'Floor'): TileTooltipData {
  return { entities: [], explored: true, tileLabel: label, visible: true };
}

describe('buildContextMenuEntries', () => {
  it('empty floor (not same tile) → Move here', () => {
    const cb = makeCallbacks();
    const entries = buildContextMenuEntries(3, 3, 2, 3, emptyData(), 'flagstone_floor' as TileId, cb);
    expect(entries).toHaveLength(1);
    expect(entries[0].label).toContain('Move here');
    entries[0].action();
    expect(cb.submitAction).toHaveBeenCalledWith({ dx: 1, dy: 0, type: 'move' });
  });

  it('same tile with only player → Wait', () => {
    const cb = makeCallbacks();
    const data: TileTooltipData = {
      entities: [PLAYER],
      explored: true,
      tileLabel: 'Floor',
      visible: true,
    };
    const entries = buildContextMenuEntries(5, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);
    expect(entries).toHaveLength(1);
    expect(entries[0].label).toContain('Wait');
    entries[0].action();
    expect(cb.submitAction).toHaveBeenCalledWith({ type: 'wait' });
  });

  it('adjacent enemy → Attack + Examine (no Move here)', () => {
    const cb = makeCallbacks();
    const data: TileTooltipData = {
      entities: [{ name: 'Goblin', entityId: eid(42), fgColor: '#0f0', glyph: 'g', level: 2 }],
      explored: true,
      tileLabel: 'Floor',
      visible: true,
    };
    const entries = buildContextMenuEntries(6, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);
    const labels = entries.map(e => e.label);
    expect(labels).toContain('⚔️ Attack Goblin');
    expect(labels).toContain('🔍 Examine Goblin');
    expect(labels).not.toContain(expect.stringContaining('Move'));
  });

  it('distant enemy → Examine + Move to (no Attack)', () => {
    const cb = makeCallbacks();
    const data: TileTooltipData = {
      entities: [{ name: 'Orc', entityId: eid(10), fgColor: '#0f0', glyph: 'O', level: 3 }],
      explored: true,
      tileLabel: 'Floor',
      visible: true,
    };
    const entries = buildContextMenuEntries(10, 10, 5, 5, data, 'flagstone_floor' as TileId, cb);
    const labels = entries.map(e => e.label);
    expect(labels).not.toContain(expect.stringContaining('Attack'));
    expect(labels).toContain('🔍 Examine Orc');
    expect(labels).toContain('🚶 Move to');
    entries.find(e => e.label.includes('Move to'))!.action();
    expect(cb.requestAutoPath).toHaveBeenCalledWith(10, 10);
  });

  it('items on player tile (player + 1 item) → grouped with submenus', () => {
    const cb = makeCallbacks();
    const data: TileTooltipData = {
      explored: true,
      tileLabel: 'Floor',
      visible: true,
      entities: [
        PLAYER,
        { name: 'Iron Sword', entityId: eid(99), fgColor: '#aaa', glyph: '/', itemCategory: 'equipment' },
      ],
    };
    const entries = buildContextMenuEntries(5, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);
    const grouped = entries.filter(e => e.children);
    expect(grouped).toHaveLength(2);
    const playerGroup = grouped.find(e => e.label.includes('(You)'))!;
    expect(playerGroup.children!.some(c => c.label.includes('Wait'))).toBe(true);
    const swordGroup = grouped.find(e => e.label === 'Iron Sword')!;
    expect(swordGroup.children!.some(c => c.label.includes('Pick up'))).toBe(true);
    expect(swordGroup.children!.some(c => c.label.includes('Examine'))).toBe(true);
    swordGroup.children!.find(c => c.label.includes('Pick up'))!.action();
    expect(cb.submitAction).toHaveBeenCalledWith({ targetId: eid(99), type: 'pickup' });
  });

  it('items on different tile → no Pick up, just Move', () => {
    const cb = makeCallbacks();
    const data: TileTooltipData = {
      entities: [{ name: 'Iron Sword', entityId: eid(99), fgColor: '#aaa', glyph: '/', itemCategory: 'equipment' }],
      explored: true,
      tileLabel: 'Floor',
      visible: true,
    };
    const entries = buildContextMenuEntries(6, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);
    const labels = entries.map(e => e.label);
    expect(labels).not.toContain(expect.stringContaining('Pick up'));
    expect(labels.some(l => l.includes('Examine Iron Sword'))).toBe(true);
    expect(labels.some(l => l.includes('Move here'))).toBe(true);
  });

  it('stairs on player tile → Descend + Wait', () => {
    const cb = makeCallbacks();
    const data: TileTooltipData = {
      entities: [PLAYER],
      explored: true,
      tileLabel: 'Stairs Down',
      visible: true,
    };
    const entries = buildContextMenuEntries(5, 5, 5, 5, data, 'stairs_down' as TileId, cb);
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
        { name: 'You', entityId: eid(1), fgColor: '#fff', glyph: '@', isPlayer: true },
        { name: 'Dead Goblin', dead: true, entityId: eid(2), fgColor: '#0f0', glyph: 'g', level: 1 },
      ],
    };
    const entries = buildContextMenuEntries(5, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);
    expect(entries).toHaveLength(1);
    expect(entries[0].label).toContain('Wait');
  });

  describe('grouping (multiple action-bearing entities)', () => {
    it('groups entries per entity when 2+ entities have actions', () => {
      const cb = makeCallbacks();
      const data: TileTooltipData = {
        explored: true,
        tileLabel: 'Floor',
        visible: true,
        entities: [
          { name: 'Iron Sword', entityId: eid(10), fgColor: '#aaa', glyph: '/', itemCategory: 'equipment' },
          { name: 'Bone Club', entityId: eid(11), fgColor: '#cba', glyph: '!', itemCategory: 'equipment', spriteKey: 'bone_club' },
        ],
      };
      const entries = buildContextMenuEntries(5, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);

      const grouped = entries.filter(e => e.children);
      expect(grouped).toHaveLength(2);
      expect(grouped[0].label).toBe('Iron Sword');
      expect(grouped[0].icon?.glyph).toBe('/');
      expect(grouped[1].label).toBe('Bone Club');
      expect(grouped[1].icon?.spriteKey).toBe('bone_club');
    });

    it('submenu actions omit entity name', () => {
      const cb = makeCallbacks();
      const data: TileTooltipData = {
        explored: true,
        tileLabel: 'Floor',
        visible: true,
        entities: [
          { name: 'Iron Sword', entityId: eid(10), fgColor: '#aaa', glyph: '/', itemCategory: 'equipment' },
          { name: 'Bone Club', entityId: eid(11), fgColor: '#cba', glyph: '!', itemCategory: 'equipment' },
        ],
      };
      const entries = buildContextMenuEntries(5, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);
      const firstGroup = entries.find(e => e.children)!;
      const childLabels = firstGroup.children!.map(c => c.label);
      expect(childLabels).toContain('🔍 Examine');
      expect(childLabels).toContain('📦 Pick up');
      expect(childLabels.some(l => l.includes('Iron Sword'))).toBe(false);
    });

    it('groups include player submenu with Wait', () => {
      const cb = makeCallbacks();
      const data: TileTooltipData = {
        explored: true,
        tileLabel: 'Floor',
        visible: true,
        entities: [
          PLAYER,
          { name: 'Iron Sword', entityId: eid(10), fgColor: '#aaa', glyph: '/', itemCategory: 'equipment' },
          { name: 'Bone Club', entityId: eid(11), fgColor: '#cba', glyph: '!', itemCategory: 'equipment' },
        ],
      };
      const entries = buildContextMenuEntries(5, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);
      const playerGroup = entries.find(e => e.label.includes('(You)'))!;
      expect(playerGroup).toBeDefined();
      expect(playerGroup.children!.some(c => c.label.includes('Wait'))).toBe(true);
      const flat = entries.filter(e => !e.children);
      expect(flat.some(e => e.label.includes('Wait'))).toBe(false);
    });

    it('wraps Wait under player submenu when player entity is present', () => {
      const cb = makeCallbacks();
      const data: TileTooltipData = {
        explored: true,
        tileLabel: 'Floor',
        visible: true,
        entities: [
          { name: 'Hero', entityId: eid(1), fgColor: '#fff', glyph: '@', isPlayer: true },
          { name: 'Iron Sword', entityId: eid(10), fgColor: '#aaa', glyph: '/', itemCategory: 'equipment' },
          { name: 'Bone Club', entityId: eid(11), fgColor: '#cba', glyph: '!', itemCategory: 'equipment' },
        ],
      };
      const entries = buildContextMenuEntries(5, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);
      const playerGroup = entries.find(e => e.label.includes('(You)'));
      expect(playerGroup).toBeDefined();
      expect(playerGroup!.label).toBe('Hero (You)');
      expect(playerGroup!.icon?.glyph).toBe('@');
      expect(playerGroup!.children!.some(c => c.label.includes('Wait'))).toBe(true);
      expect(entries.filter(e => !e.children).some(e => e.label.includes('Wait'))).toBe(false);
    });

    it('stays flat when there is a non-same-tile entity (no player actions)', () => {
      const cb = makeCallbacks();
      const data: TileTooltipData = {
        explored: true,
        tileLabel: 'Floor',
        visible: true,
        entities: [
          { name: 'Iron Sword', entityId: eid(10), fgColor: '#aaa', glyph: '/', itemCategory: 'equipment' },
        ],
      };
      const entries = buildContextMenuEntries(6, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);
      expect(entries.every(e => !e.children)).toBe(true);
      expect(entries.some(e => e.label.includes('Iron Sword'))).toBe(true);
    });

    it('group children fire correct actions', () => {
      const cb = makeCallbacks();
      const data: TileTooltipData = {
        explored: true,
        tileLabel: 'Floor',
        visible: true,
        entities: [
          { name: 'Iron Sword', entityId: eid(10), fgColor: '#aaa', glyph: '/', itemCategory: 'equipment' },
          { name: 'Bone Club', entityId: eid(11), fgColor: '#cba', glyph: '!', itemCategory: 'equipment' },
        ],
      };
      const entries = buildContextMenuEntries(5, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);
      const swordGroup = entries.find(e => e.label === 'Iron Sword')!;
      const examineAction = swordGroup.children!.find(c => c.label.includes('Examine'))!;
      examineAction.action();
      expect(cb.submitAction).toHaveBeenCalledWith({ entityId: eid(10), type: 'examine' });
    });
  });

  describe('gold drop context menu', () => {
    it('same tile with gold → Pick up action', () => {
      const cb = makeCallbacks();
      const data: TileTooltipData = {
        explored: true,
        tileLabel: 'Floor',
        visible: true,
        entities: [
          PLAYER,
          { name: '10 Gold', entityId: eid(20), fgColor: '#fd0', glyph: '$', goldAmount: 10 },
        ],
      };
      const entries = buildContextMenuEntries(5, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);
      const goldGroup = entries.find(e => e.label === '10 Gold');
      expect(goldGroup).toBeDefined();
      const pickUp = goldGroup!.children!.find(c => c.label.includes('Pick up'));
      expect(pickUp).toBeDefined();
      pickUp!.action();
      expect(cb.submitAction).toHaveBeenCalledWith({ targetId: eid(20), type: 'pickup' });
    });

    it('not on same tile with gold → no Pick up action', () => {
      const cb = makeCallbacks();
      const data: TileTooltipData = {
        explored: true,
        tileLabel: 'Floor',
        visible: true,
        entities: [
          { name: '10 Gold', entityId: eid(20), fgColor: '#fd0', glyph: '$', goldAmount: 10 },
        ],
      };
      const entries = buildContextMenuEntries(6, 5, 5, 5, data, 'flagstone_floor' as TileId, cb);
      expect(entries.every(e => !e.label.includes('Pick up'))).toBe(true);
    });
  });
});
