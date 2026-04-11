import type { Fighter } from '@/components/fighter';
import type { EntityId } from '@/components/position';
import type { Renderable } from '@/components/renderable';
import type { BaseRenderer } from '@/rendering/base-renderer';
import type { TurnContext } from '@/types/system';

import { RenderOrder } from '@/components/renderable';
import { World } from '@/game/world';
import { GameMap } from '@/map/game-map';
import { TileType } from '@/types/tile';
import { MessageLog } from '@/ui/message-log';

export function createTestMap(width = 20, height = 20): GameMap {
  const map = new GameMap(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      map.setTile(x, y, TileType.Floor);
    }
  }
  return map;
}

export function createMockRenderer(): BaseRenderer {
  return { render() {} } as unknown as BaseRenderer;
}

export function createTestContext(overrides: Partial<TurnContext> = {}): TurnContext {
  const world = overrides.world ?? new World();
  return {
    dungeonLevel: overrides.dungeonLevel ?? 1,
    gameState: overrides.gameState ?? 'playing',
    log: overrides.log ?? new MessageLog(),
    map: overrides.map ?? createTestMap(),
    pendingAction: overrides.pendingAction ?? null,
    playerId: overrides.playerId ?? -1,
    renderer: overrides.renderer ?? createMockRenderer(),
    requestDescend: overrides.requestDescend ?? (() => {}),
    world,
  };
}

const DEFAULT_RENDERABLE: Renderable = {
  name: 'Test Entity',
  fgColor: '#fff',
  glyph: '?',
  renderOrder: RenderOrder.Actor,
};

const DEFAULT_FIGHTER: Fighter = {
  accuracyBonus: 0,
  attributes: { dex: 10, int: 10, str: 10 },
  baseAc: 0,
  baseEv: 10,
  damageBonus: 0,
  damageDice: 1,
  damageSides: 4,
  hp: 10,
  maxHp: 10,
  maxMp: 0,
  mp: 0,
};

export class EntityBuilder {
  private id: EntityId;
  private world: World;

  constructor(world: World) {
    this.world = world;
    this.id = world.createEntity();
  }

  at(x: number, y: number): this {
    this.world.positions.set(this.id, { x, y });
    return this;
  }

  build(): EntityId {
    return this.id;
  }

  fighter(overrides: Partial<Fighter> = {}): this {
    this.world.fighters.set(this.id, { ...DEFAULT_FIGHTER, ...overrides });
    return this;
  }

  renderable(overrides: Partial<Renderable> = {}): this {
    this.world.renderables.set(this.id, { ...DEFAULT_RENDERABLE, ...overrides });
    return this;
  }

  tagged(...tags: ('player' | 'blocker' | 'dead')[]): this {
    for (const tag of tags) {
      if (tag === 'player')
        this.world.players.add(this.id);
      else if (tag === 'blocker')
        this.world.blockers.add(this.id);
      else if (tag === 'dead')
        this.world.dead.add(this.id);
    }
    return this;
  }
}

export function entity(world: World): EntityBuilder {
  return new EntityBuilder(world);
}
