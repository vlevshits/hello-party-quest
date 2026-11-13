# 00 — Internationalization (EN/RU) — Implementation Memory

**Docs:** [EN](../../en/features/00-internationalization.md) · [RU](../../ru/features/00-internationalization.md) · **Chapters:** [01 Architecture](../../en/01_architecture.md) · [05 Configuration](../../en/05_configuration.md) · **Status:** implemented

## 1. Summary
Full English (`"en"`) and Russian (`"ru"`) UI localization across the operator dashboard, all 11 game modes, settings modals, and the companion projector display. Translations live in a single strongly-keyed dictionary inside `host-app/src/hooks/useI18n.ts` (~575 keys per language, 1,203 lines total) with automatic browser-locale detection, `localStorage` persistence, and real-time projector synchronization.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Hooks / services | `host-app/src/hooks/useI18n.ts` | `Language` (`"en" \| "ru"`), `translations`, `useI18n()` returning `{ language, setLanguage, t }` |
| Hooks / services | `host-app/src/hooks/projector/useProjectorBroadcaster.ts`, `host-app/src/hooks/projector/useProjectorReceiver.ts` | Mirrors `language` into `ProjectorView` over `BroadcastChannel` + WebKit `projectorSync` |
| Helpers / data | `host-app/src/lib/nameGenerator.ts`, `host-app/src/data/defaultMovies.ts`, `host-app/src/data/palettes.ts` | Bilingual team/solo name generator (`en`/`ru`), movie `title_en`/`title_ru` & `category_ru`, palette `nameKey` |
| Components | `host-app/src/components/IpadToolbar.tsx` | Top-right `EN`/`RU` language toggle button (`onLanguageChange`) |
| Persistence | `localStorage` | `quest_hub_lang` (`"en"` or `"ru"`) |
| Tests | `host-app/src/test/useI18n.test.ts` | Verifies 1:1 `en`/`ru` key parity, fallback, and `StorageKey.Lang` sync |

## 3. Key Flows
1. **Initial Locale Resolution**: On mount, `useI18n` reads `localStorage.getItem("quest_hub_lang")`; if absent or invalid, checks `navigator.language.startsWith("ru") ? "ru" : "en"`.
2. **Operator Language Switch**: Clicking the language button in `host-app/src/components/IpadToolbar.tsx` calls `setLanguage(next)`, updating React state and writing `quest_hub_lang` to `localStorage`.
3. **Cross-Window & iPad Projector Sync**: Same-origin desktop windows receive `StorageEvent` via `usePersistentState(StorageKey.Lang, ..., { sync: true })` (`host-app/src/hooks/useI18n.ts`), while `useProjectorBroadcaster` (`host-app/src/hooks/projector/useProjectorBroadcaster.ts`) → `useProjectorReceiver` (`host-app/src/hooks/projector/useProjectorReceiver.ts`) broadcasts `language` inside `StateSync` so iOS `WKWebView` projectors update immediately even when `storage` events do not cross webviews.

## 4. Invariants & Business Rules
- Zero hardcoded user-facing strings in TSX components (enforced by `.agents/rules/code-standards.md`); all UI copy must resolve through `t("key")`.
- Every key in `translations.en` must have a 1:1 counterpart in `translations.ru`.
- Fallback chain in `t(key)`: `translations[language][key] || translations["en"][key] || key`.
- Russian pluralization for team counts uses explicit suffix keys (`teamCount_1`, `teamCount_2_4`, `teamCount_5`).

## 5. Decisions
- Single in-memory dictionary with zero external i18n runtime dependencies for instant synchronous rendering across operator and projector frames.
- Engineering records (`docs/memory-bank/`, review reports, UX audits, and technical-debt register) are English-only, whereas `docs/en/` ↔ `docs/ru/` maintain strict 1:1 parity (`.agents/rules/memory-bank.md` §5).

## 6. Gotchas & Known Limitations
- **[GOT-011](../gotchas.md#got-011)**: Many component props type `t: (key: any) => string` instead of `keyof typeof translations.en`, hiding missing keys at compile time — currently `ProjectorView.tsx` calls `t("gamePausedTitle")` (actual key: `gamePaused`) and `device-card-status.tsx` calls `t("statusLocked")` (actual key: `locked`), rendering raw key names.
- Minor raw English strings still exist in a few tooltips/titles (e.g., `"Switch Language"` in `host-app/src/components/IpadToolbar.tsx` and `"Confirm Delete"` / `"Cancel"` in `host-app/src/components/DeviceCard/device-card-header.tsx`).
- `host-app/src/hooks/useI18n.ts` is 1,203 lines (exempt dictionary, see [codebase-map.md](../codebase-map.md)); split per namespace if growing substantially.

## 7. Extension Points
- Export `export type TranslationKey = keyof typeof translations.en` from `host-app/src/hooks/useI18n.ts` and replace `t: (key: any) => string` across component props for compile-time key checking.
- To add a third language, widen `Language`, add the locale sub-object to `translations`, and update the cycler in `host-app/src/components/IpadToolbar.tsx` plus localized fields on `MovieItem` (`host-app/src/modes/types.ts`).

_Last curated: 2026-11-13 (Phase 2 UI-T-021..023 infra & projector hooks)_
