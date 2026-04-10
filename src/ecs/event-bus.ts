export interface EventContext {
  readonly consumed: boolean;
  stopPropagation(): void;
}

type EventHandler<TMap, K extends keyof TMap> = (event: TMap[K], ctx: EventContext) => void;

interface HandlerEntry<TMap> {
  handler: EventHandler<TMap, keyof TMap>;
  priority: number;
}

const DEFAULT_MAX_FLUSH_DEPTH = 3;

export class EventBus<TEvent extends { type: string }, TMap extends { [E in TEvent as E['type']]: E } = { [E in TEvent as E['type']]: E }> {
  private queue: TEvent[] = [];
  private listeners = new Map<keyof TMap, HandlerEntry<TMap>[]>();
  private flushing = false;

  emit(event: TEvent): void {
    this.queue.push(event);
  }

  on<K extends keyof TMap & string>(type: K, handler: EventHandler<TMap, K>, priority = 0): () => void {
    const entry: HandlerEntry<TMap> = { handler: handler as EventHandler<TMap, keyof TMap>, priority };
    const entries = this.listeners.get(type);
    if (entries) {
      // Higher priority = runs first — insert in descending order
      let i = 0;
      while (i < entries.length && entries[i].priority >= priority) i++;
      entries.splice(i, 0, entry);
    } else {
      this.listeners.set(type, [entry]);
    }
    return () => this.off(type, handler);
  }

  off<K extends keyof TMap & string>(type: K, handler: EventHandler<TMap, K>): void {
    const entries = this.listeners.get(type);
    if (!entries) return;
    const idx = entries.findIndex(e => e.handler === (handler as EventHandler<TMap, keyof TMap>));
    if (idx >= 0) entries.splice(idx, 1);
  }

  flush(maxDepth = DEFAULT_MAX_FLUSH_DEPTH): void {
    if (this.flushing) return;

    this.flushing = true;
    try {
      let depth = 0;
      while (this.queue.length > 0) {
        if (depth >= maxDepth) {
          console.warn(`EventBus: max flush depth (${maxDepth}) reached, ${this.queue.length} events deferred`);
          break;
        }

        const events = this.queue;
        this.queue = [];

        for (const event of events) {
          const entries = this.listeners.get(event.type as keyof TMap);
          if (!entries) continue;

          let consumed = false;
          const ctx: EventContext = {
            get consumed() { return consumed; },
            stopPropagation() { consumed = true; },
          };

          for (const entry of [...entries]) {
            if (consumed) break;
            entry.handler(event as TMap[keyof TMap], ctx);
          }
        }

        depth++;
      }
    } finally {
      this.flushing = false;
    }
  }
}
