# Интернационализация (EN/RU)

> **Статус:** Реализовано · **Код:** `host-app/src/hooks/useI18n.ts`, `host-app/src/components/IpadToolbar.tsx` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [05 Конфигурация](../05_configuration.md)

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
  - Палитры `COLOR_PALETTE_PRESETS` (`src/data/palettes.ts`) получают локализованные имена через `nameKey` в `useI18n.ts`.

## 4. Конфигурация и хранение данных
| Ключ | Хранилище | Тип / Значения | По умолчанию | Примечания |
| :--- | :--- | :--- | :--- | :--- |
| `quest_hub_lang` | `localStorage` | `"en" \| "ru"` | Авто (`navigator.language`) | Синхронизируется между окнами ПК через событие `storage` и с проектором iPad/ПК через `useProjectorSync`. |

## 5. Техническая архитектура
- **Модуль словаря:** `host-app/src/hooks/useI18n.ts` экспортирует `type Language = "en" | "ru"`, объект `translations` (~575 ключей на каждый язык) и хук `useI18n()`, возвращающий `{ language, setLanguage, t }`.
- **Межоконная синхронизация:** Окна одного origin на ПК слушают `window.addEventListener("storage", ...)`, а `useProjectorSync` (`src/hooks/useProjectorSync.ts`) включает поле `language` в каждый пакет `STATE_SYNC` через `BroadcastChannel("quest-hub-sync")` и мост WebKit `projectorSync` на iPadOS.

```mermaid
flowchart LR
  Toolbar["IpadToolbar (Переключатель EN/RU)"] -->|"setLanguage(next)"| Hook["useI18n()"]
  Hook -->|"localStorage.setItem"| LS["quest_hub_lang"]
  LS -->|"событие window storage"| DesktopProj["ProjectorView на ПК"]
  Hook -->|"STATE_SYNC.language"| Sync["useProjectorSync"]
  Sync -->|"BroadcastChannel / WKScriptMessage"| IosProj["ProjectorView на iPad / ПК"]
```

## 6. Локализация
| Область | Префиксы ключей `useI18n.ts` | Пример EN / RU |
| :--- | :--- | :--- |
| Оболочка и транспорт | `questHub`, `usbSerial`, `bluetoothLe`, `connectReceiver` | `Connect` / `Подключить` |
| Режимы (`0`–`10`) | `modeSimple`..`modeGuessPicture`, `mode*Desc` | `Buzzer Duel` / `Дуэль кнопок` |
| Команды и очки | `teams*`, `autoAssign*`, `buzzToAssign*`, `grandPrix*` | `Teams` / `Команды` |
| Настройки и аудио | `projector*`, `palette*`, `anim*`, `soundPreset*`, `soundEvent*` | `Breathing` / `Дыхание` |

## 7. Ограничения и крайние случаи
- **Слабая типизация пропа `t` и отсутствующие ключи ([TD-013](../../technical-debt.md)):** Ряд компонентов типизирует `t: (key: any) => string` вместо строгого объединения `TranslationKey`. Из-за этого `ProjectorView.tsx` вызывает `t("gamePausedTitle")` (реальный ключ: `gamePaused`), `device-card-status.tsx` вызывает `t("statusLocked")` (реальный ключ: `locked`), а `pressAll/admin-controls.tsx` вызывает `t("buttons")`, выводя сырые идентификаторы ключей.
- **Остаточные нелокализованные строки ([TD-013](../../technical-debt.md)):** Отдельные подсказки (`title="Switch Language"` в `IpadToolbar.tsx`, `"Confirm Delete"` в `device-card-header.tsx`, `"✕ Close Projector"` в `ExternalDisplayManager.swift`), а также стартовые русские шаблоны команд и категорий картинок (`defaultRosters.ts`, `guessPicture/index.ts`) обходят словарь `useI18n.ts`.
- **Размер файла словаря:** `useI18n.ts` (~1 203 строки) освобожден от лимита 800 строк как статический словарь; при добавлении третьего языка рекомендуется разделить его по пространствам имен.

## 8. Чек-лист приемки
- [ ] Запуск с пустым `localStorage` выбирает `"ru"`, если `navigator.language` начинается с `"ru"`, и `"en"` в остальных случаях.
- [ ] Нажатие кнопки языка в `IpadToolbar` переключает все подписи интерфейса между `EN` и `RU` и сохраняет `quest_hub_lang`.
- [ ] Смена языка в консоли оператора обновляет открытый `ProjectorView` (как окно на macOS, так и внешний/модальный экран на iPadOS) в течение одного кадра синхронизации.
- [ ] Каждый ключ из `translations.en` присутствует в `translations.ru` с непустым значением.
