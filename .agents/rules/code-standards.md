# Code Standards & Type Safety

Rules for internationalization (i18n), localization, type safety, enum usage, and zero magic strings in the codebase.

---

## 1. Localization & Text Management

* **Mandatory Localization**: All user-facing text—including captions, titles, headers, subtitles, messages, labels, buttons, tooltips, placeholders, empty states, and console/notification descriptions—must be localized via translation resources / i18n dictionaries.
* **No Raw String Literals in UI**: Never embed hardcoded string literals directly in JSX/TSX or UI components for displayed text. Always access strings via translation functions / keys (`t('key')`).
* **Centralized i18n Dictionary**: Maintain translation keys in structured localization files (`useI18n.ts` / translation resource modules).

---

## 2. Type Safety & Enum Enforcement

* **Mandatory Enum Usage**: Use TypeScript `enum`s (or strictly typed enum constants) instead of raw string literals for all domain values, game modes, status types, button identifiers, event names, state machine states, and configuration keys.
* **No Magic Strings**: Never pass or compare arbitrary string literals (e.g. `'color-match'`, `'connected'`, `'simple'`, `'IDLE'`) directly in code logic, UI props, state hooks, switch statements, or component parameters.
* **Centralized Domain Enums**: Declare all enums in dedicated modules (`src/types/enums.ts`) and import them across components, hooks, and services.
