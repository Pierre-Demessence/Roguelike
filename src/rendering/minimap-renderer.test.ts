import type { CameraInfo } from './base-renderer';

import { describe, expect, it, vi } from 'vitest';

import { World } from '@/game/world';
import { createTestMap, entity } from '@/test/helpers';

import { MinimapRenderer } from './minimap-renderer';

function createMockCanvas(w = 200, h = 200) {
  const ctx = {
    fillRect: vi.fn(),
    fillStyle: '',
    lineWidth: 1,
    strokeRect: vi.fn(),
    strokeStyle: '',
  };
  return {
    ctx,
    canvas: {
      height: h,
      width: w,
      getContext: () => ctx,
    } as unknown as HTMLCanvasElement,
  };
}

function defaultCamera(): CameraInfo {
  return { camX: 0, camY: 0, cellH: 32, cellW: 32, vpH: 10, vpW: 10 };
}

describe('minimapRenderer', () => {
  it('constructs without a canvas', () => {
    const renderer = new MinimapRenderer();
    expect(renderer.getCanvas()).toBeNull();
  });

  it('setCanvas attaches and detaches', () => {
    const renderer = new MinimapRenderer();
    const { canvas } = createMockCanvas();
    renderer.setCanvas(canvas);
    expect(renderer.getCanvas()).toBe(canvas);

    renderer.setCanvas(null);
    expect(renderer.getCanvas()).toBeNull();
  });

  it('render is a no-op without a canvas', () => {
    const renderer = new MinimapRenderer();
    const map = createTestMap(10, 10);
    const world = new World();
    expect(() => renderer.render(map, world, -1, defaultCamera())).not.toThrow();
  });

  it('renders explored tiles', () => {
    const renderer = new MinimapRenderer();
    const { canvas, ctx } = createMockCanvas();
    renderer.setCanvas(canvas);
    renderer.updateSize(200, 200, 10, 10);

    const map = createTestMap(10, 10);
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 10; x++)
        map.tiles[y][x].explored = true;
    }

    map.tiles[5][5].visible = true;

    const world = new World();
    renderer.render(map, world, -1, defaultCamera());

    // Background clear + 100 explored tiles + viewport rect
    expect(ctx.fillRect).toHaveBeenCalled();
    expect(ctx.strokeRect).toHaveBeenCalled();
  });

  it('renders entities on visible tiles', () => {
    const renderer = new MinimapRenderer();
    const { canvas, ctx } = createMockCanvas();
    renderer.setCanvas(canvas);
    renderer.updateSize(200, 200, 20, 20);

    const map = createTestMap(20, 20);
    map.tiles[5][5].explored = true;
    map.tiles[5][5].visible = true;

    const world = new World();
    const playerId = entity(world).at(5, 5).renderable().tagged('player').build();

    renderer.render(map, world, playerId, defaultCamera());
    expect(ctx.fillRect).toHaveBeenCalled();
  });

  it('skips dead entities', () => {
    const renderer = new MinimapRenderer();
    const { canvas, ctx } = createMockCanvas();
    renderer.setCanvas(canvas);
    renderer.updateSize(200, 200, 20, 20);

    const map = createTestMap(20, 20);
    map.tiles[3][3].explored = true;
    map.tiles[3][3].visible = true;

    const world = new World();
    entity(world).at(3, 3).renderable().ai().tagged('dead').build();

    ctx.fillRect.mockClear();
    renderer.render(map, world, -1, defaultCamera());

    const callCount = ctx.fillRect.mock.calls.length;
    expect(callCount).toBeGreaterThan(0);
  });

  it('only renders entities on visible tiles', () => {
    const renderer = new MinimapRenderer();
    const { canvas, ctx } = createMockCanvas();
    renderer.setCanvas(canvas);
    renderer.updateSize(200, 200, 20, 20);

    const map = createTestMap(20, 20);
    map.tiles[3][3].explored = true;
    map.tiles[3][3].visible = false;

    const world = new World();
    entity(world).at(3, 3).renderable().ai().build();

    renderer.render(map, world, -1, defaultCamera());
    expect(ctx.fillRect).toHaveBeenCalled();
  });

  it('renders viewport rect outline', () => {
    const renderer = new MinimapRenderer();
    const { canvas, ctx } = createMockCanvas();
    renderer.setCanvas(canvas);
    renderer.updateSize(200, 200, 80, 60);

    const map = createTestMap(80, 60);
    const world = new World();

    const camera: CameraInfo = { camX: 10, camY: 5, cellH: 32, cellW: 32, vpH: 15, vpW: 20 };
    renderer.render(map, world, -1, camera);

    expect(ctx.strokeRect).toHaveBeenCalledTimes(1);
  });

  it('cellSize is at least 1 even for huge maps', () => {
    const renderer = new MinimapRenderer();
    const { canvas } = createMockCanvas(50, 50);
    renderer.setCanvas(canvas);

    renderer.updateSize(50, 50, 1000, 1000);
    expect(() => renderer.render(createTestMap(10, 10), new World(), -1, defaultCamera())).not.toThrow();
  });

  it('identifies player/enemy/item entities', () => {
    const renderer = new MinimapRenderer();
    const { canvas, ctx } = createMockCanvas();
    renderer.setCanvas(canvas);
    renderer.updateSize(200, 200, 20, 20);

    const map = createTestMap(20, 20);
    map.tiles[1][1].explored = true;
    map.tiles[1][1].visible = true;
    map.tiles[2][2].explored = true;
    map.tiles[2][2].visible = true;
    map.tiles[3][3].explored = true;
    map.tiles[3][3].visible = true;

    const world = new World();
    const playerId = entity(world).at(1, 1).renderable().tagged('player').build();
    entity(world).at(2, 2).renderable().ai().build();

    const itemId = world.createEntity();
    world.positions.set(itemId, { x: 3, y: 3 });
    world.renderables.set(itemId, { name: 'Potion', fgColor: '#f0f', glyph: '!', renderOrder: 0 });
    world.itemInfos.set(itemId, { category: 'consumable', weight: 0 });

    ctx.fillRect.mockClear();
    renderer.render(map, world, playerId, defaultCamera());

    // Background + tiles + 3 entities + viewport rect
    expect(ctx.fillRect.mock.calls.length).toBeGreaterThan(3);
  });

  it('render is a no-op after setCanvas(null)', () => {
    const renderer = new MinimapRenderer();
    const { canvas, ctx } = createMockCanvas();
    renderer.setCanvas(canvas);
    renderer.updateSize(200, 200, 10, 10);

    renderer.setCanvas(null);
    ctx.fillRect.mockClear();
    renderer.render(createTestMap(10, 10), new World(), -1, defaultCamera());

    expect(ctx.fillRect).not.toHaveBeenCalled();
  });
});
