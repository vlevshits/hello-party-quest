# 00 — Internationalization (EN/RU) — Implementation Memory

**Docs:** [EN](../../en/features/00-internationalization.md) · [RU](../../ru/features/00-internationalization.md) · **Chapters:** [01 Architecture](../../en/01_architecture.md) · [05 Configuration](../../en/05_configuration.md) · **Status:** implemented

## 1. Summary
Full English (`"en"`) and Russian (`"ru"`) UI localization across the operator dashboard, all 11 game modes, settings modals, and the companion projector display. Translations live in domain-split modules (`{common,settings,teams,modes,projector,trivia}.ts`) under `host-app/src/i18n/en/` and `host-app/src/i18n/ru/`, composed in `host-app/src/i18n/index.ts` and re-exported by the 7-line `host-app/src/hooks/useI18n.ts` barrel, with `I18nProvider` (`host-app/src/contexts/I18nContext.tsx`) mounted at root in `host-app/src/main.tsx`, automatic browser-locale detection, `localStorage` persistence, and real-time projector synchronization.

## 2. Code Map
| Layer | Location | Key symbols / notes |
| :--- | :--- | :--- |
| Contexts | `host-app/src/contexts/I18nContext.tsx`, `host-app/src/main.tsx` | `I18nProvider` (wraps `ToastProvider` and `App` in `main.tsx`), `useI18nContext()`, `useT()` |
| Dictionaries & barrel | `host-app/src/i18n/index.ts`, `host-app/src/i18n/en/{common,settings,teams,modes,projector,trivia}.ts`, `host-app/src/i18n/ru/{common,settings,teams,modes,projector,trivia}.ts`, `host-app/src/hooks/useI18n.ts` | `Language` (`"en" \| "ru"`), `TranslationKey`, `TranslateFn`, `translations`, `getTranslation()`, `getDefaultLanguage()`, `getCurrentLanguage()`, `useI18n()` (7-line barrel re-exporting `@/i18n`) |
| Hooks / services | `host-app/src/hooks/projector/useProjectorBroadcaster.ts`, `host-app/src/hooks/projector/useProjectorReceiver.ts` | Mirrors `language` into `ProjectorView` over `BroadcastChannel` + WebKit `projectorSync` |
| Helpers / data | `host-app/src/lib/nameGenerator.ts`, `host-app/src/data/defaultMovies.ts`, `host-app/src/data/palettes.ts` | Bilingual team/solo name generator (`en`/`ru`), movie `title_en`/`title_ru` & `category_ru`, palette `nameKey` |
| Components | `host-app/src/components/IpadToolbar.tsx` | Top-right `EN`/`RU` language toggle button consuming `useI18nContext()` / `useI18n()` |
| Persistence | `localStorage` | `quest_hub_lang` (`StorageKey.Lang`: `"en"` or `"ru"`) |
| Tests | `host-app/src/test/useI18n.test.ts`, `host-app/src/test/i18nContext.test.tsx` | Verifies 1:1 `en`/`ru` key parity, fallback, `StorageKey.Lang` sync, and `I18nProvider` / `useT` behavior |

## 3. Key Flows
1. **Initial Locale Resolution**: On mount, `I18nProvider` (`host-app/src/contexts/I18nContext.tsx`) reads `StorageKey.Lang` (`quest_hub_lang`) via `usePersistentState` + `enumCodec`; if absent or invalid, `getDefaultLanguage()` checks `navigator.language.startsWith("ru") ? "ru" : "en"`.
2. **Operator Language Switch**: Clicking the language button in `host-app/src/components/IpadToolbar.tsx` calls `setLanguage(next)` from `I18nContext`, updating all subscribed consumers (`useT()`, `useI18nContext()`, `useI18n()`) without `t`/`language` prop drilling (`G6_t_prop_drilling = 0`) and writing `quest_hub_lang` to `localStorage`.
3. **Cross-Window & iPad Projector Sync**: Same-origin desktop windows receive `StorageEvent` via `usePersistentState(StorageKey.Lang, ..., { sync: true })` inside `I18nProvider` (`host-app/src/contexts/I18nContext.tsx`), while `useProjectorBroadcaster` (`host-app/src/hooks/projector/useProjectorBroadcaster.ts`) → `useProjectorReceiver` (`host-app/src/hooks/projector/useProjectorReceiver.ts`) broadcasts `language` inside `StateSync` so iOS `WKWebView` projectors update immediately even when `storage` events do not cross webviews.

## 4. Invariants & Business Rules
- Zero hardcoded user-facing strings in TSX components (enforced by `.agents/rules/code-standards.md`); all UI copy must resolve through `t("key")`.
- Every key in `translations.en` must have a 1:1 counterpart in `translations.ru`.
- Fallback chain in `t(key)`: `translations[language][key] || translations["en"][key] || key`.
- Russian pluralization for team counts uses explicit suffix keys (`teamCount_1`, `teamCount_2_4`, `teamCount_5`).

## 5. Decisions
- Single in-memory dictionary with zero external i18n runtime dependencies for instant synchronous rendering across operator and projector frames.
- Engineering records (`docs/memory-bank/`, review reports, UX audits, and technical-debt register) are English-only, whereas `docs/en/` ↔ `docs/ru/` maintain strict 1:1 parity (`.agents/rules/memory-bank.md` §5).

## 6. Gotchas & Known Limitations
- **[GOT-011](../gotchas.md#got-011)**: `TranslateFn` is strictly typed as `(key: TranslationKey) => string` (0 `any` escapes in `G5_type_escape`), and `t`/`language` prop drilling is eliminated (`G6_t_prop_drilling = 0` via `I18nProvider` / `useT`), but `GuessPicture` (`host-app/src/modes/guessPicture/index.ts`) still seeds hardcoded Russian category/item names regardless of active locale.
- Dictionaries are split across `host-app/src/i18n/{en,ru}/*.ts` (`45`–`149` lines per file); `host-app/src/hooks/useI18n.ts` is a 7-line compatibility barrel.

## 7. Extension Points
- To add a third language, widen `Language` / `LanguageCode`, add the locale sub-object to `translations` in `host-app/src/i18n/index.ts`, and update the cycler in `host-app/src/components/IpadToolbar.tsx` plus localized fields on `MovieItem` (`host-app/src/modes/types.ts`).

_Last curated: 2026-11-13 (Phase 5 UI-T-051 i18n domain split)_
