# Event Bus (`src/ecs/event-bus.ts`)

A generic queue-and-flush pub/sub system that decouples event producers
from consumers.

## How It Works

1. Producers call `bus.emit(event)` during their turn — events queue.
2. After all systems run, the engine calls `bus.flush()`.
3. Flush dispatches each queued event to registered handlers, then clears
   the queue.

This avoids mid-tick side effects: all game state mutations from systems
complete before any event handler runs.

## API

| Method | Description |
|--------|-------------|
| `on(type, handler)` | Register a handler for event type |
| `off(type, handler)` | Remove a handler |
| `emit(event)` | Queue an event |
| `flush()` | Dispatch all queued events to handlers |

## Generic Typing

`EventBus<TEvent>` is parameterized by the event union type. Handlers
receive narrowed event types via a mapped type:

```typescript
bus.on('SomeEvent', (event) => {
  // event is narrowed to SomeEvent, not the full union
});
```
