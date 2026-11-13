# Интернационализация (EN/RU)

> **Статус:** Реализовано · **Код:** `host-app/src/i18n/`, `host-app/src/contexts/I18nContext.tsx`, `host-app/src/hooks/useI18n.ts`, `host-app/src/components/IpadToolbar.tsx` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [05 Конфигурация](../05_configuration.md)

## 1. Обзор
Обеспечивает синхронную двуязычную (**английский** `"en"` и **русский** `"ru"`) локализацию консоли ведущего Quest Hub, всех 11 игровых режимов, модальных окон настроек, генератора названий команд/игроков, базы фильмов и зрительского экрана проектора без внешних runtime-зависимостей.

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):** Кнопка `EN` / `RU` в правой части верхней панели `IpadToolbar` мгновенно переключает язык всего интерфейса без перезагрузки и без прерывания активного раунда.
- **Экран проектора для зрителей:** Автоматически синхронизирует выбранный ведущим язык в реальном времени, переводя баннеры раундов, подсказки, индикаторы очереди команд и названия фильмов (`title_en` / `title_ru`).
- **Аппаратная индикация:** Прямого влияния нет; названия палитр и режимов анимации переводятся в UI, тогда как ASCII-команды протокола остаются языково-нейтральными.

## 3. Правила и поведение
- **Начальное определение локали:** При запуске `useI18n()` читает `localStorage.getItem("quest_hub_lang")`. Если ключ отсутствует или не равен `"en"` / `"ru"`, проверяется `navigator.language.toLowerCase().startsWith("ru")` — выбирается `"ru"` для русской системной локали и `"en"` во всех остальных случаях.
- **Цепочка резервного возврата:** `t(key)` вычисляет `translations[language][key] || translations["en"][key] || key`, гарантируя непустую строку даже при отсутствии перевода.
- **Правила плюрализации:** Счетчики команд на русском используют явные суффиксные ключи (`teamCount_1`, `teamCount_2_4`, `teamCount_5`), выбираемые по правилам склонения числительных (`n % 10`, `n % 100`).
- **Двуязычные предметные данные:**
  - `generateRandomTeamName(lang, existingNames)` (`src/lib/nameGenerator.ts`) генерирует названия команд во множественном числе (`GameFormat.Team`) или имена соло-игроков в единственном числе (`GameFormat.Solo`) на активном языке.
  - Записи `MovieItem` (`src/data/defaultMovies.ts`) содержат парные поля `title_en`/`title_ru` и `category`/`category_ru`.
  - Палитры `COLOR_PALETTE_PRESETS` (`src/data/palettes.ts`) получают локализованные имена через `nameKey` в `src/i18n/`.

## 4. Конфигурация и хранение данных
| Ключ | Хранилище | Тип / Значения | По умолчанию | Примечания |
| :--- | :--- | :--- | :--- | :--- |
| `quest_hub_lang` | `localStorage` | `"en" \| "ru"` | Авто (`navigator.language`) | Синхронизируется между окнами ПК через событие `storage` (`usePersistentState`) и с проектором iPad/ПК через `useProjectorBroadcaster` / `useProjectorReceiver`. |

## 5. Техническая архитектура
- **Модули словаря и контекста:** `host-app/src/i18n/index.ts` собирает объект `translations` (~600 ключей на каждый язык) из 6 модулей по пространствам имён в `host-app/src/i18n/{en,ru}/{common,settings,teams,modes,projector,trivia}.ts` и экспортирует `type Language = "en" | "ru"`, строгий `type TranslationKey` и `type TranslateFn`. `host-app/src/contexts/I18nContext.tsx` (`I18nProvider`, `useI18nContext`, `useT`) предоставляет `{ language, setLanguage, t }`, а `host-app/src/hooks/useI18n.ts` служит тонким реэкспортом.
- **Межоконная синхронизация:** Окна одного origin на ПК синхронизируются через `usePersistentState` (слушатель события `storage`), а `useProjectorBroadcaster` / `useProjectorReceiver` (`src/hooks/projector/`) включают поле `language` в каждый пакет `STATE_SYNC` через события Tauri, `BroadcastChannel("quest-hub-sync")` и мост WebKit `projectorSync` на iPadOS (`ExternalDisplayManager.swift`).

```mermaid
flowchart LR
  Toolbar["IpadToolbar (Переключатель EN/RU)"] -->|"setLanguage(next)"| Hook["I18nContext / useI18n()"]
  Hook -->|"localStorage (usePersistentState)"| LS["quest_hub_lang"]
  LS -->|"событие window storage"| DesktopProj["Desktop ProjectorApp"]
  Hook -->|"STATE_SYNC.language"| Sync["useProjectorBroadcaster -> useProjectorReceiver"]
  Sync -->|"Tauri / BroadcastChannel / WKScriptMessage"| IosProj["iPad External UIWindowScene / Desktop ProjectorApp"]
```

## 6. Локализация
| Область | Префиксы ключей `src/i18n/` | Пример EN / RU |
| :--- | :--- | :--- |
| Оболочка и транспорт | `questHub`, `usbSerial`, `bluetoothLe`, `connectReceiver` | `Connect` / `Подключить` |
| Режимы (`0`–`10`) | `modeSimple`..`modeGuessPicture`, `mode*Desc` | `Buzzer Duel` / `Дуэль кнопок` |
| Команды и очки | `teams*`, `autoAssign*`, `buzzToAssign*`, `grandPrix*` | `Teams` / `Команды` |
| Настройки и аудио | `projector*`, `palette*`, `anim*`, `soundPreset*`, `soundEvent*` | `Breathing` / `Дыхание` |

## 7. Ограничения и крайние случаи
- **Встроенные начальные имена:** `DEFAULT_ROSTER_TEMPLATES` (`src/data/defaultRosters.ts`) и `DEFAULT_PICTURE_SETS` (`src/modes/guessPicture/index.ts`) задают начальные названия по умолчанию на русском языке, пока оператор их не перегенерирует или не изменит.
- **Разделение словаря по пространствам имён:** Переводы разбиты по доменам (`common`, `settings`, `teams`, `modes`, `projector`, `trivia`) в `host-app/src/i18n/{en,ru}/`, чтобы каждый файл оставался компактным и легко расширялся для новых локалей.

## 8. Чек-лист приемки
- [ ] Запуск с пустым `localStorage` выбирает `"ru"`, если `navigator.language` начинается с `"ru"`, и `"en"` в остальных случаях.
- [ ] Нажатие кнопки языка в `IpadToolbar` переключает все подписи интерфейса между `EN` и `RU` и сохраняет `quest_hub_lang`.
- [ ] Смена языка в консоли оператора обновляет открытый `ProjectorView` (как окно на macOS, так и внешний экран `UIWindowScene` на iPadOS) в течение одного кадра синхронизации.
- [ ] Каждый ключ из `translations.en` присутствует в `translations.ru` с непустым значением и проверкой типов `TranslationKey` на этапе компиляции.
