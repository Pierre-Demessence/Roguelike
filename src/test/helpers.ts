import type { EntityId } from '@/components/position';
import type { Renderable } from '@/components/renderable';
import { RenderOrder } from '@/components/renderable';
import type { Fighter } from '@/components/fighter';
import type { TurnContext } from '@/types/system';
import type { BaseRenderer } from '@/rendering/base-renderer';
import { World } from '@/game/world';
import { GameMap } from '@/map/game-map';
import { MessageLog } from '@/ui/message-log';
import { TileType } from '@/types/tile';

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
    world,
    playerId: overrides.playerId ?? -1,
    map: overrides.map ?? createTestMap(),
    log: overrides.log ?? new MessageLog(),
    renderer: overrides.renderer ?? createMockRenderer(),
    dungeonLevel: overrides.dungeonLevel ?? 1,
    gameState: overrides.gameState ?? 'playing',
    pendingAction: overrides.pendingAction ?? null,
    requestDescend: overrides.requestDescend ?? (() => {}),
  };
}

const DEFAULT_RENDERABLE: Renderable = {
  glyph: '?', fgColor: '#fff', name: 'Test Entity', renderOrder: RenderOrder.Actor,
};

const DEFAULT_FIGHTER: Fighter = {
  maxHp: 10, hp: 10, maxMp: 0, mp: 0,
  baseAc: 0, baseEv: 10,
  attributes: { str: 10, dex: 10, int: 10 },
  damageDice: 1, damageSides: 4,
  damageBonus: 0, accuracyBonus: 0,
};

export class EntityBuilder {
  private world: World;
  private id: EntityId;

  constructor(world: World) {
    this.world = world;
    this.id = world.createEntity();
  }

  at(x: number, y: number): this {
    this.world.positions.set(this.id, { x, y });
    return this;
  }

  renderable(overrides: Partial<Renderable> = {}): this {
    this.world.renderables.set(this.id, { ...DEFAULT_RENDERABLE, ...overrides });
    return this;
  }

  fighter(overrides: Partial<Fighter> = {}): this {
    this.world.fighters.set(this.id, { ...DEFAULT_FIGHTER, ...overrides });
    return this;
  }

  tagged(...tags: ('player' | 'blocker' | 'dead')[]): this {
    for (const tag of tags) {
      if (tag === 'player') this.world.players.add(this.id);
      else if (tag === 'blocker') this.world.blockers.add(this.id);
      else if (tag === 'dead') this.world.dead.add(this.id);
    }
    return this;
  }

  build(): EntityId {
    return this.id;
  }
}

export function entity(world: World): EntityBuilder {
  return new EntityBuilder(world);
}
