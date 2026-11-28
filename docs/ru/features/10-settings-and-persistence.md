# Настройки и хранение данных

> **Статус:** Реализовано · **Код:** `host-app/src/components/Settings/GeneralSettingsModal.tsx`, `host-app/src/components/Settings/tabs/{ProjectorTab,LightingTab,AudioTab}.tsx`, `host-app/src/contexts/ThemeContext.tsx`, `host-app/src/lib/imageOptimizer.ts`, `host-app/src/services/pictureStorage.ts`, `host-app/src/services/customSoundStorage.ts` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [05 Конфигурация](../05_configuration.md)

## 1. Обзор
Централизованное окно настроек (`GeneralSettingsModal` + модульные `ProjectorTab`, `LightingTab` и `AudioTab`) и полностью автономная (offline-first) архитектура хранения данных, охватывающая **25 ключей `localStorage`**, **2 базы `IndexedDB`**, энергонезависимую память **Flash NVS** хаба ESP32 (`"receiver-hub"`), политику Content Security Policy (`tauri.conf.json`) и экспорт JSON-файлов на ПК и в вебе (`exportJsonFile` / `save_json_file`). Облачные аккаунты и внешние серверы не требуются.

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):** Кнопка **Настройки** в `Sidebar` открывает `GeneralSettingsModal` с тремя вкладками:
  1. **Проектор (`ProjectorTab.tsx`):** Ползунок масштаба (`1.0×`–`3.0×`, шаг `0.25×`) + быстрые пресеты (`Вписать 1.0×`, `1.5× (Стандарт)`, `Заполнить 2.0×`), заголовок экрана, тумблеры верхней и нижней панелей и загрузка фоновых обоев (сжатие на клиенте до `1920 px` JPEG `0.85`).
  2. **Подсветка кнопок (`LightingTab.tsx`):** 6 плиток `ButtonAnimationMode` (`Дыхание`, `Постоянное свечение`, `Круговой чейзер`, `Радужная волна`, `Звёздное мерцание`, `Пульс`) и 10 палитр `COLOR_PALETTE_PRESETS` (включая `Выключить подсветку` / `"off"`).
  3. **Звук и эффекты (`AudioTab.tsx`):** Общая громкость, `Без звука`, 5 пресетов `SoundPackId` и **8 строк прослушивания/загрузки своих аудиофайлов** (`SoundEffectType`).
- **Экран проектора для зрителей:** Мгновенно получает обновленный масштаб, заголовок, видимость панелей и сжатые обои через `useProjectorBroadcaster` / `useProjectorReceiver` (`src/hooks/projector/`).
- **Аппаратная индикация:** Изменение настроек подсветки рассылает `SET_ANIM_ALL:<anim>` (`selectAnimationMode`) или поштучно `SET_COLOR:<id>:<r>,<g>,<b>[:<anim>]` (`selectPalette`) на подключенные пульты с сохранением в NVS хаба.

## 3. Правила и поведение
- **Именование и версионирование ключей:** Все ключи `localStorage` начинаются с префикса `quest_hub_`; сложные JSON-структуры имеют суффиксы версий `_v1` или `_v2`.
- **Двухуровневая защита от переполнения квоты:** Скалярные настройки и легкие составы команд хранятся в синхронном `localStorage` для мгновенного старта без мерцания, а тяжелые аудиофайлы и наборы картинок `GuessPicture` хранятся в `IndexedDB`; зеркальная запись в `localStorage` обернута в `try / catch` для защиты от лимита ~5 МБ (`QuotaExceededError`) в WebKit.
- **Оптимизация изображений (`optimizeImageFile`):** Растровые изображения (обои проектора и пачки по `3` файла в `GuessPicture`) масштабируются на HTML5 `<canvas>` до `1920 px` по длинной стороне и кодируются в `image/jpeg` с качеством `0.85` (векторные `image/svg+xml` сохраняются без изменений).

## 4. Конфигурация и хранение данных
### 4.1 Реестр ключей `localStorage` (25 ключей)
| Категория | Ключи (`quest_hub_*`) | По умолчанию / Формат |
| :--- | :--- | :--- |
| Оболочка и транспорт (4) | `lang`, `theme` (`StorageKey.Theme`), `connection_mode`, `test_mode` | Авто `"en"\|"ru"`, `"dark"` (`"dark"\|"light"` через `ThemeContext`), `"serial"\|"ble"`, `"false"` |
| Подсветка (2) | `selected_palette`, `selected_animation` | `"VIBRANT_NEON"` (или `"off"`), `"BREATHING"` |
| Проектор (5) | `projector_zoom`, `projector_title`, `projector_bg`, `projector_show_header`, `projector_show_footer` | `"2"`, `"QUEST SPECTATOR"`, пусто, `"true"`, `"true"` |
| Команды и очки (7) | `roster_templates_v2`, `active_template_id_v2`, `session_teams_v2`, `box_assignments_v2`, `game_format_v2`, `scoring_mode_v2`, `auto_advance_turns` | `"template-standard-4"`, `"team"`, `"RAW"`, `"false"` |
| Аудио (4) | `sound_preset`, `sound_master_volume`, `sound_is_muted`, `custom_sound_files` | `"TV_QUIZ"`, `"0.8"`, `"false"`, резерв `{}` |
| Медиа-викторины (3) | `guess_movies_v2`, `movie_lists_v1`, `guess_picture_sets_v1` | Стартовые `DEFAULT_MOVIES` / `DEFAULT_MOVIE_LISTS` / резерв |

### 4.2 Хранилища `IndexedDB` и NVS оборудования
| Хранилище | База / Таблица объектов | Владелец | Содержимое |
| :--- | :--- | :--- | :--- |
| `IndexedDB` (`v1`) | `quest_hub_sound_db` → `custom_sound_store` | `customSoundStorage.ts` | `SoundEffectType` → Data URI аудио |
| `IndexedDB` (`v1`) | `quest_hub_picture_db` → `picture_store` | `pictureStorage.ts` | `"picture_sets_v1"` → `PictureSet[]` |
| ESP32 Flash NVS | `Preferences` `"receiver-hub"` | `firmware-receiver` | `act_`, `mac_`, `r_`, `g_`, `b_`, `lock_`, `anim_` (`1..10`, хранение `standby_*` цветов и анимаций) |

## 5. Техническая архитектура
```mermaid
flowchart TD
  Modal["GeneralSettingsModal (ProjectorTab / LightingTab / AudioTab)"] --> LS["localStorage (25 ключей quest_hub_*)"]
  Modal -->|"Загрузка аудио / картинок"| Opt["optimizeImageFile / FileReader"]
  Opt --> IDB["IndexedDB (quest_hub_sound_db и quest_hub_picture_db)"]
  Modal -->|"selectPalette / selectAnimationMode"| Hub["NVS хаба-приемника ('receiver-hub' standby_*)"]
```

## 6. Локализация
- **Префиксы ключей (`src/i18n/`):** `appearanceSettingsTitle`, `projectorSettingsTab`, `backlightSettingsTab`, `soundSettingsTab`, `buttonAnimationTitle`, `globalColorPalette`, `turnOffLeds`.

## 7. Ограничения и крайние случаи
- **Фолбэк экспорта JSON на iOS:** Команда `save_json_file` в `src-tauri/src/lib.rs` открывает системный диалог `rfd::AsyncFileDialog` на ПК и возвращает `Ok(false)` на iOS, где `exportJsonFile` переключается на Web Share / скачивание Blob через `<a download>`.
- **Ограничения размера JSON-паков:** Импорт JSON-паков медиа и ростеров проверяет схему, количество элементов и безопасные URL-схемы `imageUrl` (`data:image/` или `https:`), отклоняя некорректные или слишком большие файлы (`> 50 МБ` для наборов картинок, `> 10 МБ` для списков фильмов).

## 8. Чек-лист приемки
- [ ] Перезапуск приложения восстанавливает язык, тему (`quest_hub_theme`), режим связи, настройки проектора, составы команд, палитру/анимацию подсветки и параметры звука из `localStorage`.
- [ ] Загрузка обоев высокого разрешения сжимает изображение до `<= 1920 px` JPEG (`0.85`) и передает его в `ProjectorView`.
- [ ] Выбор любой из 10 палитр или 6 анимаций сразу обновляет подключенные пульты и сохраняется между перезапусками.
- [ ] Крупные пользовательские аудиофайлы сохраняются в `IndexedDB` без необработанных исключений `QuotaExceededError`.
