# Top-Down Shooter Audio Demo Plan

## Goal

Integrate the audio provider and audio module into the top-down-shooter example
using one looping music track and three one-shot effects.

## Scope

- Wire `WebAudioProvider` and `makeAudioSystem` into shooter startup.
- Add gameplay audio triggers for fire, enemy kill, and player hit.
- Add replaceable placeholder clip files so real assets can be dropped in later.
- Keep behavior safe when audio is unavailable (no crashes, no gameplay impact).

## Clip IDs

- `music.main`
- `sfx.fire`
- `sfx.enemyKill`
- `sfx.playerDown`

## Checklist

- [x] Create integration plan and confirm clip contract.
- [x] Update shooter state and world registration for audio components.
- [x] Wire provider, queue, and audio system in shooter startup.
- [x] Hook fire, enemy kill, and player hit sound triggers.
- [x] Add placeholder clip files with stable names.
- [x] Validate shooter build and root lint/test/build.
- [x] Run review loop and address findings.
