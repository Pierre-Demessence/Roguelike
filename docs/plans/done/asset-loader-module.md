# Asset loader module (`@pierre/ecs/modules/asset-loader`)

Implement the deferred backlog item for shared async asset loading and
migrate a real consumer (`top-down-shooter`) so the API shape is proven
outside the module itself.

Backlog entry:
[docs/roadmap/ecs-module-backlog.md -> `modules/asset-loader` V1](../../roadmap/ecs-module-backlog.md#modulesasset-loader-v1--shipped-2026-04-24).

## V1 scope

- Typed handles (`AssetHandle<T>`) for:
  - image
  - audio buffer
  - json
  - text
  - array buffer
  - font face
- URL-keyed cache and in-flight deduplication.
- Batch progress tracking (`onProgress(completed, total, ...)`).
- Minimal cache management API (`has/get/evict/clear`).
- No hot-reload/dev tooling in V1.

## Tasks

- [x] **1. Plan + shape lock**
  - Confirm V1 API and constraints against current consumers.
- [x] **2. Module scaffold**
  - Create `packages/ecs/src/modules/asset-loader/` with
    `asset-loader.ts`, `index.ts`, and `README.md`.
- [x] **3. Implementation**
  - Add handle factories and `AssetLoader` with URL-keyed cache,
    deduped in-flight loads, and batch progress callbacks.
- [x] **4. Engine tests**
  - Add focused unit tests under
    `packages/ecs/src/modules/asset-loader/asset-loader.test.ts` for
    cache behavior, dedupe, parse errors, and progress.
- [x] **5. Consumer migration**
  - Replace top-down-shooter ad-hoc audio fetch/decode cache logic with
    the new asset-loader module.
- [x] **6. Backlog/docs updates**
  - Update `docs/roadmap/ecs-module-backlog.md` to mark asset-loader as
    shipped and add a deferred V2 section if needed.
  - Ensure module README documents V1 boundaries.
- [x] **7. Validation**
  - Run lint, tests, and build.
- [x] **8. Peer review loop**
  - Run mandatory review subagent, fix findings, and re-run until no
    actionable feedback.
