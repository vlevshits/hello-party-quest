# Sound Engine — Implementation Memory

**Docs:** [EN](../../en/features/08-sound-engine.md) · [RU](../../ru/features/08-sound-engine.md) ·
**Chapters:** [01 Architecture](../../en/01_architecture.md) · [05 Configuration](../../en/05_configuration.md) · **Status:** implemented

## 1. Summary
Low-latency Web Audio API sound engine (`soundEngine` singleton in `host-app/src/services/soundEngine.ts`) providing procedural polyphonic synthesis across 4 built-in `SoundPackId` themes (`TV_QUIZ`, `CLASSIC_ARCADE`, `MINIMAL_DIGITAL`, `CARTOON_FUN`), a pentatonic scale generator for Simon Says (`playSimonTone`), and user-uploaded custom audio overrides (`CUSTOM`) persisted as Data URIs in IndexedDB (`quest_hub_sound_db`) with a `localStorage` backup. Exposed to React components via the `useSoundEffects` pub/sub hook and configured in the Audio tab of `GeneralSettingsModal`.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Firmware | — | Hardware buttons have no speakers; all audio plays on the host device |
| Native (Rust/Swift) | — | Pure Web Audio API + IndexedDB inside Tauri WKWebView / WebView |
| Hooks / services | `host-app/src/services/soundEngine.ts`, `host-app/src/services/sound/packs/{tvQuiz,classicArcade,minimalDigital,cartoonFun}.ts`, `host-app/src/services/customSoundStorage.ts`, `host-app/src/hooks/useSoundEffects.ts` | `soundEngine` (`SoundEngine` singleton, `356`L), modular per-pack synth modules, `loadCustomSoundFiles`, `saveCustomSoundFile`, `deleteCustomSoundFile`, `useSoundEffects` |
| Components | `host-app/src/components/Settings/GeneralSettingsModal.tsx`, `host-app/src/components/Settings/tabs/AudioTab.tsx` | `GeneralSettingsModal` (`94`L shell) delegating Audio & Sound FX tab to `AudioTab` (master volume slider, mute toggle, 5 preset cards, event preview/upload rows) |
| Enums / types | `host-app/src/types/enums.ts`, `host-app/src/types/sound.ts` | `SoundEffectType` (8 events incl. `RoundStart`), `SoundPackId` (5 packs), `SoundSettingsState`, `SOUND_PRESETS`, `SOUND_EVENTS` |
| i18n | `host-app/src/i18n/{en,ru}/settings.ts` (re-exported via `host-app/src/hooks/useI18n.ts`) | `soundSettingsTab`, `audioSettings*`, `soundPreset*`, `masterVolume*`, `muteAudio`, `soundEvent*`, `playPreview`, `uploadAudioFile`, `removeCustomAudio`, `resetSoundSettings` |
| Persistence | `localStorage` + `IndexedDB` | `localStorage`: `quest_hub_sound_preset`, `quest_hub_sound_master_volume`, `quest_hub_sound_is_muted`, `quest_hub_custom_sound_files` (quota-safe backup); `IndexedDB`: `quest_hub_sound_db` → object store `custom_sound_store` |
| Tests | — | None yet |

## 3. Key Flows

### 3.1. Gesture Unlock & Gameplay Cue Playback (`playSfx`)
1. On module import, `new SoundEngine()` loads preset/volume/mute from `localStorage`, asynchronously hydrates `customFiles` from `IndexedDB` (`loadCustomSoundFiles()`), and registers one-shot `pointerdown` / `keydown` / `touchstart` listeners on `window` to create and `resume()` the `AudioContext` on first user interaction (required by WebKit/iOS autoplay policy).
2. Game mode hooks call `soundEngine.playSfx(SoundEffectType.X)` directly (or via `useSoundEffects`).
3. If `isMuted || masterVolume <= 0`, `playSfx` returns immediately.
4. Otherwise `ensureContext()` lazily initializes `AudioContext` + `masterGain` (`GainNode` → `ctx.destination`).
5. If `customUrlOverride` is passed or `currentPresetId === SoundPackId.Custom` has a `customFiles[type]` Data URI, `playCustomAudioBuffer` decodes and caches the `AudioBuffer` in `audioBufferCache` keyed by `cacheKey` (`override:${type}` for custom uploads, cleanly evicted on `setCustomFile`/`removeCustomFile`) and plays an `AudioBufferSourceNode`.
6. If no custom file exists (or decoding fails), `synthesizeSfx` delegates to `services/sound/packs/{tvQuiz,classicArcade,minimalDigital,cartoonFun}.ts` (`Custom` falls back to `TvQuiz` for unmapped events).

### 3.2. Settings Preview (`previewSfx`) & Custom Upload
1. Clicking **Preview** in `AudioTab` (`GeneralSettingsModal`) calls `previewSfx(type)`, which creates an isolated `previewGain` node (`0.7` when muted, else `Math.max(0.4, masterVolume)`) bypassing `masterGain` and disconnects `previewGain` once playback completes so muted hosts can audition cues without leaking audio nodes.
2. Uploading an audio file reads it via `FileReader.readAsDataURL(file)` in `useSoundEffects.uploadCustomSound` → `soundEngine.setCustomFile(type, dataUri)` → `saveCustomSoundFile` writes to `IndexedDB` (`quest_hub_sound_db` / `custom_sound_store`, keyed by `SoundEffectType`) and mirrors into `localStorage` (`quest_hub_custom_sound_files`, ignoring `QuotaExceededError`).

## 4. Invariants & Business Rules
- **8 canonical `SoundEffectType` events:** `Buzzer`, `Correct`, `Incorrect`, `FalseStart`, `RoundStart`, `RoundWin`, `TimerTick`, `Explosion`.
- **5 canonical `SoundPackId` presets:** `TvQuiz` (default), `ClassicArcade`, `MinimalDigital`, `CartoonFun`, `Custom`.
- **Master volume bounds:** Clamped to `[0.0, 1.0]`, default `0.8`. Moving the volume slider above `0` in `AudioTab` while muted automatically unmutes.
- **Simon pentatonic scale:** `playSimonTone(boxIndex, durationSec = 0.35)` maps `Math.abs(boxIndex - 1) % 8` onto C4 major pentatonic (`C4, D4, E4, G4, A4, C5, D5, E5`) using paired sine + octave-harmonic triangle oscillators.
- **Custom files only play in gameplay when `SoundPackId.Custom` is selected:** Uploading a custom file while another preset is active only happens if a custom file already exists for that event (`isCustomPreset || isCustom`), and `playSfx` checks `this.currentPresetId === SoundPackId.Custom` unless `customUrlOverride` is passed.

## 5. Decisions
- **Zero-asset procedural Web Audio synthesis:** All 32 built-in sound effects (4 packs × 8 events) plus Simon tones are synthesized mathematically with oscillators, biquad filters, and noise buffers — zero static `.mp3`/`.wav` assets to bundle, preload, or 404 across Tauri desktop and iOS `file://` origins (see [`decisions.md`](../decisions.md)).
- **External singleton + lightweight pub/sub (`soundEngine.subscribe`):** Mode hooks import `soundEngine` directly without threading React context/props through every mode, while UI controls stay reactive via `useSoundEffects`.

## 6. Gotchas & Known Limitations
- **`TD-011` Resolved:** Split `soundEngine.ts` (`356`L) across `host-app/src/services/sound/packs/*.ts` and `GeneralSettingsModal.tsx` (`94`L) across `Settings/tabs/*`, keyed `audioBufferCache` cleanly (`cacheKey`), wired `lfo -> lfoGain -> osc.frequency` in `cartoonFun.ts`, and disconnected `previewGain` after `previewSfx`.
- **Audio plays on host device, not projector:** Mode hooks only run in the host window, so Web Audio output comes from the Mac/iPad speakers unless routed over HDMI/AirPlay system audio.

## 7. Extension Points
- **Adding a new `SoundEffectType`:** Add enum value in `host-app/src/types/enums.ts`, add metadata entry to `SOUND_EVENTS` in `host-app/src/types/sound.ts`, add i18n keys (`soundEvent<Name>`, `soundEvent<Name>Desc`) in `host-app/src/i18n/{en,ru}/settings.ts`, and implement the case branch in each module under `host-app/src/services/sound/packs/`.
- **Adding a new built-in `SoundPackId`:** Add enum value in `enums.ts`, register in `SOUND_PRESETS` (`types/sound.ts`), create `host-app/src/services/sound/packs/<pack>.ts` + wire in `soundEngine.ts` `synthesizeSfx`, and add EN/RU labels in `host-app/src/i18n/{en,ru}/settings.ts`.

_Last curated: 2026-11-14 (TD-011 SoundEngine & AudioTab modularization, 8 SoundEffectType cues)_
