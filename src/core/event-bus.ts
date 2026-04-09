import type { GameEvent, GameEventType } from '@/types/events';

type EventMap = { [E in GameEvent as E['type']]: E };
type EventHandler<T extends GameEventType = GameEventType> = (event: EventMap[T]) => void;

export class EventBus {
  private queue: GameEvent[] = [];
  private listeners = new Map<GameEventType, EventHandler<GameEventType>[]>();

  emit(event: GameEvent): void {
    this.queue.push(event);
  }

  on<T extends GameEventType>(type: T, handler: EventHandler<T>): void {
    const handlers = this.listeners.get(type);
    if (handlers) {
      handlers.push(handler as EventHandler<GameEventType>);
    } else {
      this.listeners.set(type, [handler as EventHandler<GameEventType>]);
    }
  }

  off<T extends GameEventType>(type: T, handler: EventHandler<T>): void {
    const handlers = this.listeners.get(type);
    if (!handlers) return;
    const idx = handlers.indexOf(handler as EventHandler<GameEventType>);
    if (idx >= 0) handlers.splice(idx, 1);
  }

  // Events emitted inside a handler queue for the NEXT flush (next turn)
  flush(): void {
    const events = this.queue;
    this.queue = [];

    for (const event of events) {
      const handlers = this.listeners.get(event.type);
      if (!handlers) continue;
      for (const handler of [...handlers]) {
        handler(event);
      }
    }
  }
}
