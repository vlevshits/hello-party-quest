# Internationalization (EN/RU)

> **Status:** Implemented · **Code:** `host-app/src/hooks/useI18n.ts`, `host-app/src/components/IpadToolbar.tsx` · **Related:** [01 Architecture](../01_architecture.md), [05 Configuration](../05_configuration.md)

## 1. Overview
Provides synchronous bilingual (**English** `"en"` and **Russian** `"ru"`) localization across the Quest Hub operator console, all 11 game modes, settings modals, random team/solo name generation, movie trivia datasets, and the companion spectator projector screen without external runtime dependencies.

## 2. User Experience
- **Operator Console (iPad / Mac):** A one-tap `EN` / `RU` button in the top-right `IpadToolbar` switches the entire interface immediately without reloading or interrupting active rounds.
- **Spectator Projector:** Automatically mirrors the operator's active locale in real time, translating round banners, prompts, team turn indicators, and movie titles (`title_en` / `title_ru`).
- **Hardware Feedback:** None directly; LED palette labels and animation names localize in the UI while ASCII wire opcodes remain language-neutral.

## 3. Rules & Behaviour
- **Initial Locale Detection:** On startup, `useI18n()` reads `localStorage.getItem("quest_hub_lang")`. If unset or neither `"en"` nor `"ru"`, it inspects `navigator.language.toLowerCase().startsWith("ru")` — selecting `"ru"` for Russian system locales and `"en"` otherwise.
- **Fallback Chain:** `t(key)` evaluates `translations[language][key] || translations["en"][key] || key`, guaranteeing a non-empty string even if a key is missing in one dictionary.
- **Pluralization Rules:** Russian team count badges use explicit Slavic plural suffix keys (`teamCount_1`, `teamCount_2_4`, `teamCount_5`) selected by modulo arithmetic (`n % 10`, `n % 100`).
- **Bilingual Domain Data:**
  - `generateRandomTeamName(lang, existingNames)` (`src/lib/nameGenerator.ts`) generates plural team names (`GameFormat.Team`) or singular player names (`GameFormat.Solo`) in the active language.
  - `MovieItem` entries (`src/data/defaultMovies.ts`) carry paired `title_en`/`title_ru` and `category`/`category_ru` fields.
  - `COLOR_PALETTE_PRESETS` (`src/data/palettes.ts`) resolve display titles via `nameKey` in `useI18n.ts`.

## 4. Configuration & Persistence
| Key | Storage | Type / Values | Default | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `quest_hub_lang` | `localStorage` | `"en" \| "ru"` | Auto (`navigator.language`) | Synced across desktop windows via `storage` event and to iPad/desktop projectors via `useProjectorSync`. |

## 5. Technical Architecture
- **Dictionary Module:** `host-app/src/hooks/useI18n.ts` exports `type Language = "en" | "ru"`, strict `type TranslationKey`, `type TranslateFn`, `translations` (~600 keys per language), and the `useI18n()` hook returning `{ language, setLanguage, t }`.
- **Cross-Window Sync:** Same-origin desktop windows listen to `window.addEventListener("storage", ...)`, while `useProjectorSync` (`src/hooks/useProjectorSync.ts`) embeds `language` inside every `STATE_SYNC` payload over Tauri events, `BroadcastChannel("quest-hub-sync")`, and the iPadOS WebKit `projectorSync` bridge (`ExternalDisplayManager.swift`).

```mermaid
flowchart LR
  Toolbar["IpadToolbar (EN/RU Toggle)"] -->|"setLanguage(next)"| Hook["useI18n()"]
  Hook -->|"localStorage.setItem"| LS["quest_hub_lang"]
  LS -->|"window storage event"| DesktopProj["Desktop ProjectorApp"]
  Hook -->|"STATE_SYNC.language"| Sync["useProjectorSync"]
  Sync -->|"Tauri / BroadcastChannel / WKScriptMessage"| IosProj["iPad External UIWindowScene / Desktop ProjectorApp"]
```

## 6. Localization
| Domain Area | `useI18n.ts` Key Prefixes | Example EN / RU |
| :--- | :--- | :--- |
| Shell & Transport | `questHub`, `usbSerial`, `bluetoothLe`, `connectReceiver` | `Connect` / `Подключить` |
| Modes (`0`–`10`) | `modeSimple`..`modeGuessPicture`, `mode*Desc` | `Buzzer Duel` / `Дуэль кнопок` |
| Teams & Scoring | `teams*`, `autoAssign*`, `buzzToAssign*`, `grandPrix*` | `Teams` / `Команды` |
| Settings & Audio | `projector*`, `palette*`, `anim*`, `soundPreset*`, `soundEvent*` | `Breathing` / `Дыхание` |

## 7. Limitations & Edge Cases
- **Built-in Seed Names:** `DEFAULT_ROSTER_TEMPLATES` (`src/data/defaultRosters.ts`) and `DEFAULT_PICTURE_SETS` (`src/modes/guessPicture/index.ts`) seed initial default titles in Russian until regenerated or edited by the operator.
- **Dictionary File Size:** `useI18n.ts` (~1,200+ lines) is an exempt static translation table; split by namespace if adding a third locale.

## 8. Acceptance Checklist
- [ ] Launching with an empty `localStorage` selects `"ru"` when `navigator.language` starts with `"ru"` and `"en"` otherwise.
- [ ] Clicking the language button in `IpadToolbar` toggles all operator labels between `EN` and `RU` and persists `quest_hub_lang`.
- [ ] Changing language on the operator console updates an open `ProjectorView` (both macOS window and iPadOS external `UIWindowScene` display) within one sync frame.
- [ ] Every key present in `translations.en` exists in `translations.ru` with non-empty text and compile-time `TranslationKey` safety.
