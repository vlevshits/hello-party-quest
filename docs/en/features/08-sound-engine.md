# Sound Engine

> **Status:** Implemented · **Code:** `host-app/src/services/soundEngine.ts`, `host-app/src/services/customSoundStorage.ts`, `host-app/src/hooks/useSoundEffects.ts`, `host-app/src/types/sound.ts` · **Related:** [01 Architecture](../01_architecture.md), [05 Configuration](../05_configuration.md)

## 1. Overview
Zero-asset, low-latency **Web Audio API** synthesizer and custom audio playback engine (`soundEngine` singleton). Synthesizes **28 built-in cues** (4 themed sound packs × 7 gameplay events) plus an 8-note pentatonic scale for Simon Says (`playSimonTone`), and supports user-uploaded audio overrides (`SoundPackId.Custom`) persisted in `IndexedDB`.

## 2. User Experience
- **Operator Console (iPad / Mac):**
  - The **Audio & Sound FX** tab in `GeneralSettingsModal` provides a master volume slider (`0%`–`100%`), mute toggle, 5 preset theme cards (`TV Quiz`, `Classic Arcade`, `Minimal Digital`, `Cartoon Fun`, `Custom`), per-event **Preview** buttons, custom `.mp3`/`.wav`/`.ogg` upload & delete buttons, and a `Reset Sound Settings` action.
  - Moving the volume slider above `0%` while muted automatically unmutes output; **Preview** plays through an isolated `previewGain` (`0.7` when muted, else `Math.max(0.4, masterVolume)`) so hosts can audition sounds silently before unmuting.
- **Spectator Projector:** Audio executes in the host WebView (`soundEngine` runs inside mode hooks on Mac/iPad) and routes to room speakers via macOS/iPadOS system audio, HDMI, or AirPlay.
- **Hardware Feedback:** Button Boxes have no onboard speakers; audio cues fire synchronously alongside WS2812 LED transitions.

## 3. Rules & Behaviour
- **WebKit Gesture Unlock:** On startup, `SoundEngine` attaches one-shot `pointerdown`, `keydown`, and `touchstart` window listeners to create and `resume()` the `AudioContext` under iPadOS/Safari autoplay rules.
- **5 Sound Packs (`SoundPackId`) × 7 Gameplay Events (`SoundEffectType`):**

| Event (`SoundEffectType`) | Gameplay Trigger | Custom Pack Fallback |
| :--- | :--- | :--- |
| `BUZZER` | Valid player/team button press (`FirstWin`, `PressAll`, `FastestFinger`, Trivia) | `TV_QUIZ` synth |
| `CORRECT` | Correct trivia answer, Color Match hit, or Whack-a-Mole hit | `TV_QUIZ` synth |
| `INCORRECT` | Wrong trivia answer, Color Match miss, Simon mistake, or Elimination knock-out | `TV_QUIZ` synth |
| `FALSE_START` | Early press during Red wait phase (`FastestFinger`) | `TV_QUIZ` synth |
| `ROUND_WIN` | Round or match victory fanfare | `TV_QUIZ` synth |
| `TIMER_TICK` | Countdown tick cue | `TV_QUIZ` synth |
| `EXPLOSION` | Pressing `hotBoxId` in `HotPotato` | `TV_QUIZ` synth |

- **Simon Pentatonic Synthesizer (`playSimonTone`):** Maps `Math.abs(boxIndex - 1) % 8` onto C4 major pentatonic (`C4, D4, E4, G4, A4, C5, D5, E5`, default `0.35 s`) using paired sine + octave triangle oscillators.
- **Custom Pack Resolution:** Uploaded Data URIs play during gameplay when `currentPresetId === SoundPackId.Custom` (unmapped events fall back to `TV_QUIZ`).

## 4. Configuration & Persistence
| Key / Store | Backend | Type / Default | Notes |
| :--- | :--- | :--- | :--- |
| `quest_hub_sound_preset` | `localStorage` | `SoundPackId` (`"TV_QUIZ"`) | `"TV_QUIZ"`, `"CLASSIC_ARCADE"`, `"MINIMAL_DIGITAL"`, `"CARTOON_FUN"`, `"CUSTOM"`. |
| `quest_hub_sound_master_volume` | `localStorage` | `float` string (`"0.8"`) | Clamped to `[0.0, 1.0]`. |
| `quest_hub_sound_is_muted` | `localStorage` | `"true" \| "false"` (`"false"`) | Silences `playSfx` and `playSimonTone`. |
| `quest_hub_sound_db` / `custom_sound_store` | `IndexedDB` (`v1`) | `SoundEffectType -> Data URI` | Primary binary-safe custom audio store (`customSoundStorage.ts`). |
| `quest_hub_custom_sound_files` | `localStorage` | JSON `Record` | Best-effort backup ignoring `QuotaExceededError`. |

## 5. Technical Architecture
```mermaid
flowchart LR
  Mode["Mode Hook / Settings UI"] -->|"playSfx / previewSfx"| Engine["SoundEngine Singleton"]
  Engine -->|"SoundPackId.Custom + file"| Buffer["AudioBufferSourceNode (IndexedDB Data URI)"]
  Engine -->|"Built-in Pack / Fallback"| Synth["Procedural Web Audio Oscillators & Noise"]
  Buffer --> Gain["masterGain / previewGain"]
  Synth --> Gain
  Gain --> Dest["AudioContext.destination"]
```

## 6. Localization
- **Key Prefixes (`useI18n.ts`):** `soundSettingsTab`, `audioSettings*`, `soundPreset*`, `masterVolume*`, `muteAudio`, `soundEvent*`, `playPreview`, `uploadAudioFile`, `removeCustomAudio`, `resetSoundSettings`.

## 7. Limitations & Edge Cases
- **Oversized Module & `AudioBuffer` Cache Leak ([TD-011](../../technical-debt.md)):** `soundEngine.ts` is `1,018` lines (above the 800-line ceiling), keys `audioBufferCache` by raw `dataUri` while deleting by `SoundEffectType` (leaving replaced buffers in RAM until `resetToDefaults()`), leaves an LFO gain unwired, and does not disconnect one-shot `previewGain` nodes.
- **Unclosed `IDBDatabase` Handles ([TD-013](../../technical-debt.md)):** `customSoundStorage.ts` opens IndexedDB transactions without closing the `IDBDatabase` connection on completion.

## 8. Acceptance Checklist
- [ ] First tap or keypress on iPadOS/macOS unlocks `AudioContext` and plays procedural cues with sub-20 ms latency.
- [ ] Switching between `TV Quiz`, `Classic Arcade`, `Minimal Digital`, and `Cartoon Fun` changes all 7 synthesized cues immediately.
- [ ] Uploading a custom audio file persists it in `IndexedDB` (`quest_hub_sound_db`) across app restarts and plays it when `Custom` is active.
- [ ] Clicking `Preview` while muted plays the selected cue at audible preview volume without unmuting live gameplay.
