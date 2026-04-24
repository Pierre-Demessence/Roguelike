# Audio Module Plan

## Goal

Ship a minimal `@pierre/ecs/modules/audio` V1 that provides a reusable
provider contract, a validated audio source component, and a scheduler-ready
audio system primitive.

## Scope

- Core provider contract in engine root exports.
- Audio module files under `packages/ecs/src/modules/audio`.
- Unit tests for validation and system behavior using a fake provider.
- Roadmap/docs updates to reflect V1 shipped and V2 deferred scope.

## V1 API Contract

```ts
type AudioHandle = string;

interface AudioPlayOptions {
  channel?: string;
  delayMs?: number;
  loop?: boolean;
  volume?: number;
}

interface AudioProvider {
  play(clipId: string, options?: AudioPlayOptions): AudioHandle;
  setVolume(channel: string, value: number): void;
  stop(handle: AudioHandle): void;
  dispose(): void;
}

interface AudioSource {
  channel?: string;
  clipId: string;
  loop?: boolean;
  volume?: number;
}

const AudioSourceDef: ComponentDef<AudioSource>;

interface AudioTickCtx { world: EcsWorld }

interface AudioSystemOptions {
  onError?: (error: AudioSystemError) => void;
  name?: string;
  runAfter?: string[];
  provider: AudioProvider;
  queue?: AudioQueue;
  sourceDef?: ComponentDef<AudioSource>;
}

type AudioSystemErrorKind = 'one-shot-play' | 'source-play' | 'source-stop';

interface AudioSystemError {
  clipId?: string;
  entityId?: EntityId;
  error: unknown;
  kind: AudioSystemErrorKind;
}

class AudioQueue {
  play(clipId: string, options?: AudioPlayOptions): void;
  drain(): readonly AudioOneShot[];
  requeueFront(entries: readonly AudioOneShot[]): void;
}

function makeAudioSystem<TCtx extends AudioTickCtx>(
  options: AudioSystemOptions,
): SchedulableSystem<TCtx>;
```

## Checklist

- [x] Create `docs/plans/audio-module.md` and lock V1 API contract.
- [x] Add `packages/ecs/src/audio-provider.ts` and root exports.
- [x] Implement `modules/audio` runtime (`AudioSourceDef`, `AudioQueue`, `makeAudioSystem`).
- [x] Add module tests and README.
- [x] Update roadmap/docs status for modules/audio V1/V2.
- [x] Run lint, targeted tests, full tests, and build.
- [x] Run peer review loop and address findings.
