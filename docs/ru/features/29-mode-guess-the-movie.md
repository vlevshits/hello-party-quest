# Режим 9: Угадай фильм (Guess the Movie)

> **Статус:** Реализовано · **Код:** `host-app/src/modes/guessMovie/index.ts`, `host-app/src/components/modes/guessMovie/`, `host-app/src/components/MovieManager/` · **Связанные разделы:** [02 Игровые механики](../02_gameplay_mechanics.md), [05 Конфигурация](../05_configuration.md)

## 1. Обзор

**Угадай фильм** (`OperatingMode.GuessMovie = 9`) — командная 3-этапная викторина с постепенным открытием эмодзи-подсказок. Режим включает встроенную двуязычную базу из 95 произведений (`DEFAULT_MOVIES`: фильмы, сериалы и мультфильмы) и 7 тематических плейлистов (`DEFAULT_MOVIE_LISTS`). Команды нажимают беспроводные пульты или горячие клавиши клавиатуры, угадывая загаданный тайтл по 3, 4 или 5 эмодзи за `+3 / +2 / +1` балла.

## 2. Пользовательский опыт

- **Консоль ведущего (iPad / Mac):** Панель `GuessMovieAdminControls` с розовым акцентом показывает секретный ответ (`title_ru` / `title_en`, год, жанр, описание) только ведущему, а также фильтры плейлистов и типов медиа, `Всего раундов` (`1–50`), кнопку открытия следующей подсказки, кнопки судейства `Верно` / `Неверно` при нажатии команды, `Пропустить` / `Следующий фильм` и полноэкранное рабочее пространство `MovieManagerModal` (`ModalShell size="fullscreen"`, без плавающего крестика `<X />` в правом верхнем углу, кнопка `Закрыть` в футере, адаптивный вертикальный скролл на `< lg`, доступное розовое оформление, CRUD, конструктор плейлистов и импорт/экспорт JSON).
- **Экран проектора:** `GuessMoviePresenterView` работает даже при `0` подключенных физических пультов, отображая анимированные карточки эмодзи (`3` → `4` → `5` эмодзи), стоимость текущего этапа, плашку нажавшей команды (`КНОПКА НАЖАТА!`), статусы блокировок и финальную карточку итогов со всеми эмодзи, локализованным названием, годом выпуска, жанром и синопсисом при `MovieSuccess` / `MovieFailed`.
- **Аппаратная и звуковая индикация:** Синхронизирует состояние физических кнопок WS2812 через `quizHardwareSync.ts`: допущенные команды разблокируются в цвете своей палитры (`UNLOCK` + `SET_COLOR`), при нажатии срабатывает `HIGHLIGHT_WINNER:<box_id>:<team_rgb>` (победитель пульсирует, соперники мягко блокируются тусклым красным), заблокированные команды жёстко блокируются красным (`LOCK:<box_id>`), а завершение/сброс раунда отправляет `RESTORE_STANDBY`. Web Audio проигрывает `SoundEffectType.Buzzer` при нажатии, `SoundEffectType.Correct` при верном ответе и `SoundEffectType.Incorrect` при ошибке.

## 3. Правила и логика работы

- **Модель распределения кнопок:** Только командный режим (`supportsTeamMode: true`, `supportsSoloMode: false`, `ButtonAssignmentMode.DedicatedPerTeam`). Принимает как аппаратные события `PRESSED` / `PRESSED_DOWN` (через `teamManager.boxAssignments[box_id]` или фолбэк `box-<id>`), так и нажатия клавиш клавиатуры (`team.buttonKey`).
- **Матрица этапов и очков (`getStagePoints`):**

| Этап (`GuessMovieStage`) | Эмодзи на проекторе | Награда за ответ | Переход после оценки |
| :---: | :---: | :---: | :--- |
| `Stage1` (`1`) | Первые `3` эмодзи (`slice(0, 3)`) | **`+3` очка** | Верно → `MovieSuccess`; Неверно → блокировка команды (переход к `Stage2`, если ошиблись все) |
| `Stage2` (`2`) | Первые `4` эмодзи (`slice(0, 4)`) | **`+2` очка** | Верно → `MovieSuccess`; Неверно → блокировка команды (переход к `Stage3`, если ошиблись все) |
| `Stage3` (`3`) | Первые `5` эмодзи (`slice(0, 5)`) | **`+1` балл** | Верно → `MovieSuccess`; Неверно → блокировка команды (`MovieFailed`, если ошиблись все) |

- **Механика нажатия и блокировок (`GuessMovieStatus`):**
  - Таймер обратного отсчета на устный ответ в состоянии `GuessMovieStatus.Buzzed` отсутствует (секундомер `50 мс` встает на паузу на время `Buzzed` и во время `MasterPause`).
  - **Верно (`handleCorrect`):** Добавляет `stagePoints` (`+3 / +2 / +1`) в локальный счет `teams[activeTeamId]` и глобальный `teamManager.updateTeamScore`, восстанавливает дежурную подсветку и переводит раунд в `MovieSuccess`.
  - **Неверно (`handleIncorrect`):** Устанавливает `isLockedOut = true` для `activeTeamId` (сохраняя прежние блокировки этапа) и блокирует физический пульт команды. Если на текущем этапе остались незаблокированные команды, статус возвращается в `Guessing` на **том же этапе** для ответа соперников. Когда ошиблись все команды текущего этапа, `currentStage` увеличивается на `+1`, а `isLockedOut` сбрасывается для новой подсказки (либо наступает `MovieFailed` после Stage 3).

## 4. Конфигурация и хранение данных

| Параметр / Хранилище | Идентификатор / Ключ | По умолч. | Диапазон / Формат | Бэкенд хранения |
| :--- | :--- | :---: | :--- | :--- |
| Всего раундов | `totalRounds` | `10` | `1` – `50` фильмов | Эфемерный стейт React |
| Тип медиа / Плейлист | `categoryFilter` / `activeListId` | `"all"` | `movie` / `series` / `cartoon` / ID списка | Эфемерный стейт React |
| База фильмов | `quest_hub_guess_movies_v2` | `95` записей | JSON `MovieItem[]` | `localStorage` |
| Пользовательские списки | `quest_hub_movie_lists_v1` | `7` списков | JSON `MovieList[]` | `localStorage` |
| Файл пака экспорта | `quest_hub_movies_pack_<ts>.json` | — | `{ movies, customLists }` | Tauri `save_json_file` / Web-фолбэк |

## 5. Техническая архитектура

- **Ключевые модули:** `useGuessMovieMode` (`host-app/src/modes/guessMovie/index.ts`), `DEFAULT_MOVIES` / `DEFAULT_MOVIE_LISTS` (`host-app/src/data/defaultMovies.ts`), `GuessMovieAdminControls`, `GuessMoviePresenterView` и `MovieManagerModal` (`host-app/src/components/MovieManager/movie-manager-modal.tsx`).
- **Трехуровневый экспорт JSON:** Вызывает нативный диалог Tauri `invoke("save_json_file")`, при недоступности пробует `window.showSaveFilePicker`, а затем скачивание через Blob `<a download>`.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Guessing: startMovieSession() [Этап 1: 3 эмодзи, +3 очка]
    Guessing --> Buzzed: Пульт PRESSED или KeyDown (!team.isLockedOut)
    Buzzed --> MovieSuccess: handleCorrect() [+3/+2/+1 в teamManager]
    Buzzed --> Guessing: handleIncorrect() и Stage < 3 [Stage + 1, бан команды]
    Buzzed --> MovieFailed: handleIncorrect() и Stage == 3
    Guessing --> Guessing: nextStage() (Stage < 3)
    Guessing --> MovieFailed: nextStage() (Stage == 3)
    MovieSuccess --> Guessing: nextMovie()
    MovieFailed --> Guessing: nextMovie()
```

## 6. Локализация

Ключи определены в `host-app/src/i18n/` совместно с двуязычными полями `MovieItem` (`title_en`/`title_ru`, `category`/`category_ru`, `description_en`/`description_ru`):

| Ключ | English (`en`) | Русский (`ru`) |
| :--- | :--- | :--- |
| `modeGuessMovie` | `Guess the Movie` | `Угадай фильм` |
| `secretAnswerLabel` | `Secret Movie` | `Загаданный фильм` |
| `buzzedIn` | `BUZZED IN!` | `КНОПКА НАЖАТА!` |
| `movieSuccess` / `movieFailed` | `MOVIE GUESSED!` / `OUT OF ATTEMPTS` | `ФИЛЬМ УГАДАН!` / `ПОПЫТКИ ИСЧЕРПАНЫ` |
| `manageMovies` | `Manage Library` | `Управление библиотекой` |

## 7. Ограничения и граничные случаи

- **6-й и последующие эмодзи:** Записи с `6` и более эмодзи отображают `3 / 4 / 5` эмодзи на этапах `1`–`3` и раскрывают полную последовательность эмодзи с метаданными на итоговой карточке `MovieSuccess` / `MovieFailed`.
- **Лимиты валидации импорта:** `importMoviesFromJson` ограничивает размер файла `10 МБ` (`MAX_IMPORT_MOVIES = 2000`, `MAX_IMPORT_LISTS = 200`), санитизирует строки/массивы эмодзи и пропускает некорректные записи.

## 8. Чек-лист приемки

- [ ] Старт игры формирует очередь из выбранного плейлиста/фильтра и открывает `3` эмодзи на 1-м этапе (`+3`), `4` на 2-м (`+2`) и `5` на 3-м (`+1`), скрывая ответ от зрителей на проекторе.
- [ ] Нажатие привязанного пульта команды или горячей клавиши переводит игру из `Guessing` в `Buzzed`, воспроизводит `Buzzer` и подсвечивает отвечающую команду.
- [ ] Нажатие ведущим `Верно` начисляет `+3 / +2 / +1` балла в `teamManager` и открывает полную карточку фильма (`название`, `год`, `жанр`, `описание`) на проекторе.
- [ ] Создание, редактирование, импорт и экспорт фильмов и плейлистов в `MovieManagerModal` сохраняются между перезапусками в `localStorage`.
