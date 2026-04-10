import type { EntityId, Position } from '@/components/position';
import type { Renderable } from '@/components/renderable';
import type { Fighter } from '@/components/fighter';
import type { AI } from '@/components/ai';
import type { ItemComponent } from '@/components/item';
import { EquipmentSlot, type Equippable } from '@/components/equipment';
import type { Inventory, Equipment } from '@/components/inventory';
import { EventBus } from './event-bus';
import {
  asArray,
  asNumber,
  asObject,
  type SavedWorldData,
} from '@/persistence/save-load';

export class World {
  private nextId = 0;

  events = new EventBus();

  positions = new Map<EntityId, Position>();
  renderables = new Map<EntityId, Renderable>();
  fighters = new Map<EntityId, Fighter>();
  ais = new Map<EntityId, AI>();
  items = new Map<EntityId, ItemComponent>();
  equippables = new Map<EntityId, Equippable>();
  inventories = new Map<EntityId, Inventory>();
  equipments = new Map<EntityId, Equipment>();

  players = new Set<EntityId>();
  blockers = new Set<EntityId>();
  dead = new Set<EntityId>();

  createEntity(): EntityId {
    return this.nextId++;
  }

  destroyEntity(id: EntityId): void {
    this.positions.delete(id);
    this.renderables.delete(id);
    this.fighters.delete(id);
    this.ais.delete(id);
    this.items.delete(id);
    this.equippables.delete(id);
    this.inventories.delete(id);
    this.equipments.delete(id);
    this.players.delete(id);
    this.blockers.delete(id);
    this.dead.delete(id);
  }

  transferPlayer(playerId: EntityId, from: World): void {
    this.nextId = from.nextId;

    const pos = from.positions.get(playerId);
    if (pos) this.positions.set(playerId, pos);
    const rend = from.renderables.get(playerId);
    if (rend) this.renderables.set(playerId, rend);
    const fighter = from.fighters.get(playerId);
    if (fighter) this.fighters.set(playerId, fighter);
    const inv = from.inventories.get(playerId);
    if (inv) {
      this.inventories.set(playerId, inv);
      for (const itemId of inv.items) {
        this.transferItem(itemId, from);
      }
    }
    const equip = from.equipments.get(playerId);
    if (equip) {
      this.equipments.set(playerId, equip);
      for (const itemId of Object.values(equip.slots)) {
        if (itemId !== null) this.transferItem(itemId, from);
      }
    }
    this.players.add(playerId);
    this.blockers.add(playerId);
  }

  private transferItem(itemId: EntityId, from: World): void {
    const rend = from.renderables.get(itemId);
    if (rend) this.renderables.set(itemId, rend);
    const item = from.items.get(itemId);
    if (item) this.items.set(itemId, item);
    const eq = from.equippables.get(itemId);
    if (eq) this.equippables.set(itemId, eq);
  }

  getBlockingAt(x: number, y: number): EntityId | undefined {
    for (const [id, pos] of this.positions) {
      if (pos.x === x && pos.y === y && this.blockers.has(id) && !this.dead.has(id)) {
        return id;
      }
    }
    return undefined;
  }

  getItemsAt(x: number, y: number): EntityId[] {
    const result: EntityId[] = [];
    for (const [id, pos] of this.positions) {
      if (pos.x === x && pos.y === y && (this.items.has(id) || this.equippables.has(id)) && !this.dead.has(id)) {
        result.push(id);
      }
    }
    return result;
  }

  isOccupied(x: number, y: number): boolean {
    for (const [id, pos] of this.positions) {
      if (pos.x === x && pos.y === y && !this.dead.has(id)) return true;
    }
    return false;
  }

  toJSON(): SavedWorldData {
    return {
      nextId: this.nextId,
      positions: [...this.positions.entries()].map(([id, value]) => [id, { ...value }]),
      renderables: [...this.renderables.entries()].map(([id, value]) => [id, { ...value }]),
      fighters: [...this.fighters.entries()].map(([id, value]) => [id, structuredClone(value)]),
      ais: [...this.ais.entries()].map(([id, value]) => [id, structuredClone(value)]),
      items: [...this.items.entries()].map(([id, value]) => [id, structuredClone(value)]),
      equippables: [...this.equippables.entries()].map(([id, value]) => [id, structuredClone(value)]),
      inventories: [...this.inventories.entries()].map(([id, value]) => [id, { items: [...value.items] }]),
      equipments: [...this.equipments.entries()].map(([id, value]) => [id, { slots: { ...value.slots } }]),
      players: [...this.players],
      blockers: [...this.blockers],
      dead: [...this.dead],
    };
  }

  static fromJSON(data: SavedWorldData): World {
    const source = asObject(data, 'World save payload');
    const world = new World();
    world.nextId = asNumber(source.nextId, 'World.nextId');
    world.positions = createMap(source.positions, 'World.positions', parsePosition);
    world.renderables = createMap(source.renderables, 'World.renderables', parseRenderable);
    world.fighters = createMap(source.fighters, 'World.fighters', parseFighter);
    world.ais = createMap(source.ais, 'World.ais', parseAi);
    world.items = createMap(source.items, 'World.items', parseItem);
    world.equippables = createMap(source.equippables, 'World.equippables', parseEquippable);
    world.inventories = createMap(source.inventories, 'World.inventories', parseInventory);
    world.equipments = createMap(source.equipments, 'World.equipments', parseEquipment);
    world.players = createSet(source.players, 'World.players');
    world.blockers = createSet(source.blockers, 'World.blockers');
    world.dead = createSet(source.dead, 'World.dead');
    return world;
  }
}

function createMap<T>(
  value: unknown,
  label: string,
  parseEntryValue: (entry: unknown, label: string) => T,
): Map<EntityId, T> {
  const entries = asArray(value, label);
  const result = new Map<EntityId, T>();

  entries.forEach((entry, index) => {
    const tuple = asArray(entry, `${label}[${index}]`);
    if (tuple.length !== 2) {
      throw new Error(`${label}[${index}] must contain an id and value.`);
    }

    const id = asNumber(tuple[0], `${label}[${index}].id`);
    result.set(id, parseEntryValue(tuple[1], `${label}[${index}].value`));
  });

  return result;
}

function createSet(value: unknown, label: string): Set<EntityId> {
  return new Set(asArray(value, label).map((entry, index) => asNumber(entry, `${label}[${index}]`)));
}

function parsePosition(value: unknown, label: string): Position {
  const parsed = asObject(value, label);
  return {
    x: asNumber(parsed.x, `${label}.x`),
    y: asNumber(parsed.y, `${label}.y`),
  };
}

function parseRenderable(value: unknown, label: string): Renderable {
  const parsed = asObject(value, label);
  return {
    glyph: String(parsed.glyph ?? '?'),
    fgColor: String(parsed.fgColor ?? '#fff'),
    bgColor: typeof parsed.bgColor === 'string' ? parsed.bgColor : undefined,
    name: String(parsed.name ?? '?'),
    renderOrder: asNumber(parsed.renderOrder, `${label}.renderOrder`) as Renderable['renderOrder'],
  };
}

function parseFighter(value: unknown, label: string): Fighter {
  const parsed = asObject(value, label);
  const attributes = parsed.attributes ? parseAttributes(parsed.attributes, `${label}.attributes`) : undefined;

  return {
    maxHp: asNumber(parsed.maxHp, `${label}.maxHp`),
    hp: asNumber(parsed.hp, `${label}.hp`),
    maxMp: asNumber(parsed.maxMp, `${label}.maxMp`),
    mp: asNumber(parsed.mp, `${label}.mp`),
    baseAc: asNumber(parsed.baseAc, `${label}.baseAc`),
    baseEv: asNumber(parsed.baseEv, `${label}.baseEv`),
    attributes,
    damageDice: parsed.damageDice === undefined ? undefined : asNumber(parsed.damageDice, `${label}.damageDice`),
    damageSides: parsed.damageSides === undefined ? undefined : asNumber(parsed.damageSides, `${label}.damageSides`),
    damageBonus: parsed.damageBonus === undefined ? undefined : asNumber(parsed.damageBonus, `${label}.damageBonus`),
    accuracyBonus: parsed.accuracyBonus === undefined ? undefined : asNumber(parsed.accuracyBonus, `${label}.accuracyBonus`),
  };
}

function parseAttributes(value: unknown, label: string): Fighter['attributes'] {
  const parsed = asObject(value, label);
  return {
    str: asNumber(parsed.str, `${label}.str`),
    dex: asNumber(parsed.dex, `${label}.dex`),
    int: asNumber(parsed.int, `${label}.int`),
  };
}

function parseAi(value: unknown, label: string): AI {
  const parsed = asObject(value, label);
  const type = String(parsed.type);
  if (type !== 'basic' && type !== 'confused') {
    throw new Error(`${label}.type is not a supported AI type.`);
  }

  return {
    type,
    turnsRemaining: parsed.turnsRemaining === undefined ? undefined : asNumber(parsed.turnsRemaining, `${label}.turnsRemaining`),
    lastKnownPlayerPos: parsed.lastKnownPlayerPos
      ? parsePosition(parsed.lastKnownPlayerPos, `${label}.lastKnownPlayerPos`)
      : undefined,
  };
}

function parseItem(value: unknown, label: string): ItemComponent {
  const parsed = asObject(value, label);
  const effect = asObject(parsed.effect, `${label}.effect`);
  const type = String(effect.type);
  if (type !== 'heal') {
    throw new Error(`${label}.effect.type is not a supported item effect.`);
  }

  return {
    effect: {
      type,
      amount: asNumber(effect.amount, `${label}.effect.amount`),
    },
  };
}

function parseEquippable(value: unknown, label: string): Equippable {
  const parsed = asObject(value, label);
  const slot = String(parsed.slot);
  if (!Object.values(EquipmentSlot).includes(slot as Equippable['slot'])) {
    throw new Error(`${label}.slot is not a supported equipment slot.`);
  }

  return {
    slot: slot as Equippable['slot'],
    weaponStats: parsed.weaponStats ? parseWeaponStats(parsed.weaponStats, `${label}.weaponStats`) : undefined,
    armorStats: parsed.armorStats ? parseArmorStats(parsed.armorStats, `${label}.armorStats`) : undefined,
  };
}

function parseWeaponStats(value: unknown, label: string): Equippable['weaponStats'] {
  const parsed = asObject(value, label);
  return {
    damageDice: asNumber(parsed.damageDice, `${label}.damageDice`),
    damageSides: asNumber(parsed.damageSides, `${label}.damageSides`),
    accuracyBonus: asNumber(parsed.accuracyBonus, `${label}.accuracyBonus`),
  };
}

function parseArmorStats(value: unknown, label: string): Equippable['armorStats'] {
  const parsed = asObject(value, label);
  return {
    acBonus: asNumber(parsed.acBonus, `${label}.acBonus`),
    evBonus: asNumber(parsed.evBonus, `${label}.evBonus`),
  };
}

function parseInventory(value: unknown, label: string): Inventory {
  const parsed = asObject(value, label);
  return {
    items: asArray(parsed.items, `${label}.items`).map((entry, index) => asNumber(entry, `${label}.items[${index}]`)),
  };
}

function parseEquipment(value: unknown, label: string): Equipment {
  const parsed = asObject(value, label);
  const slots = asObject(parsed.slots, `${label}.slots`);
  return {
    slots: {
      mainHand: slots.mainHand === null ? null : asNumber(slots.mainHand, `${label}.slots.mainHand`),
      offHand: slots.offHand === null ? null : asNumber(slots.offHand, `${label}.slots.offHand`),
      body: slots.body === null ? null : asNumber(slots.body, `${label}.slots.body`),
      head: slots.head === null ? null : asNumber(slots.head, `${label}.slots.head`),
      feet: slots.feet === null ? null : asNumber(slots.feet, `${label}.slots.feet`),
    },
  };
}
