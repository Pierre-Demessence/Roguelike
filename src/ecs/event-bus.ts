type EventHandler<TMap, K extends keyof TMap> = (event: TMap[K]) => void;

export class EventBus<TEvent extends { type: string }, TMap extends { [E in TEvent as E['type']]: E } = { [E in TEvent as E['type']]: E }> {
  private queue: TEvent[] = [];
  private listeners = new Map<keyof TMap, EventHandler<TMap, keyof TMap>[]>();

  emit(event: TEvent): void {
    this.queue.push(event);
  }

  on<K extends keyof TMap & string>(type: K, handler: EventHandler<TMap, K>): void {
    const handlers = this.listeners.get(type);
    if (handlers) {
      handlers.push(handler as EventHandler<TMap, keyof TMap>);
    } else {
      this.listeners.set(type, [handler as EventHandler<TMap, keyof TMap>]);
    }
  }

  off<K extends keyof TMap & string>(type: K, handler: EventHandler<TMap, K>): void {
    const handlers = this.listeners.get(type);
    if (!handlers) return;
    const idx = handlers.indexOf(handler as EventHandler<TMap, keyof TMap>);
    if (idx >= 0) handlers.splice(idx, 1);
  }

  flush(): void {
    const events = this.queue;
    this.queue = [];

    for (const event of events) {
      const handlers = this.listeners.get(event.type as keyof TMap);
      if (!handlers) continue;
      for (const handler of [...handlers]) {
        handler(event as TMap[keyof TMap]);
      }
    }
  }
}
