# Режим 10: Угадай картинку (Guess the Picture)

> **Статус:** Реализовано · **Код:** `host-app/src/modes/guessPicture/index.ts`, `host-app/src/lib/quizHardwareSync.ts`, `host-app/src/components/modes/guessPicture/`, `host-app/src/components/PictureManager/`, `host-app/src/services/pictureStorage.ts`, `host-app/src/lib/imageOptimizer.ts` · **Связанные разделы:** [02 Игровые механики](../02_gameplay_mechanics.md), [05 Конфигурация](../05_configuration.md)

## 1. Обзор

**Угадай картинку** (`OperatingMode.GuessPicture = 10`) — командная 3-этапная визуальная викторина на дедукцию. Ведущий формирует категории изображений (`PictureSet`) в `IndexedDB`, комбинирует два набора в дуэльный пул `«ПРОТИВ»` (`VS`) и предлагает командам отгадать скрытые кадры через три стадии CSS-проявления (`Зум`, `Размытие` или `Случайный`) за `+3 / +2 / +1` балла.

## 2. Пользовательский опыт

- **Консоль ведущего (iPad / Mac):** Панель `GuessPictureAdminControls` с бирюзовым акцентом включает выбор двух категорий `«ПРОТИВ»` (`primarySetId`, `secondarySetId`), регулятор `Всего раундов`, переключатель `Эффект проявления` (`Зум`, `Размытие`, `Случайный`), нескрытое превью картинки и ответа для ведущего, кнопки `Следующий этап`, `Верно` / `Неверно` и полноэкранное рабочее пространство `PictureManagerModal` (`ModalShell size="fullscreen"`, без плавающего крестика `<X />` в правом верхнем углу, кнопка `Закрыть` в футере, адаптивный вертикальный скролл на `< lg`, доступное бирюзовое оформление, пакетная загрузка фото с индикатором сжатия, CRUD категорий и импорт/экспорт JSON).
- **Экран проектора:** `GuessPicturePresenterView` работает даже при `0` подключенных пультов, получая компактные пакеты `GuessPictureSyncState` (`currentPicture`, временные метки этапа и параметры проявления без полной библиотеки base64), применяет аппаратно-ускоренные CSS-маски `transform: scale(...)` или `filter: blur(...)` по этапам, показывает баннер `КНОПКА НАЖАТА!`, блокировки команд и чёткий полный кадр `1.0x` + подпись при `PictureSuccess` или `PictureFailed`.
- **Аппаратная и звуковая индикация:** Синхронизирует состояние физических кнопок WS2812 через `quizHardwareSync.ts` (`HIGHLIGHT_WINNER` при нажатии, `LOCK` на заблокированные команды, `UNLOCK` + цвет команды для активных и `RESTORE_STANDBY` в конце/сбросе раунда), принимая нажатия как с беспроводных пультов (`PRESSED`), так и с клавиатуры (`team.buttonKey`); Web Audio воспроизводит `SoundEffectType.Buzzer`, `SoundEffectType.Correct` и `SoundEffectType.Incorrect`.

## 3. Правила и логика работы

- **Модель распределения кнопок:** Только командный режим (`supportsTeamMode: true`, `supportsSoloMode: false`, `ButtonAssignmentMode.DedicatedPerTeam`).
- **Матрица этапов проявления и очков (`PictureRevealMode` и `GuessPictureStage`):**
  - Режим `PictureRevealMode.Random` детерминированно чередует эффекты по индексу: четные `currentItemIndex % 2 === 0` используют `Zoom`, нечетные — `Blur` (режим `Tiles` не реализован).

| Этап | Трансформация `Zoom` (вокруг `zoomPoint`, по умолч. `50% 50%`) | Фильтр `Blur` | Награда за ответ |
| :---: | :--- | :--- | :---: |
| `Stage1` (`1`) | `scale(8.5)` | `blur(45px)` + `scale(1.05)` | **`+3` очка** |
| `Stage2` (`2`) | `scale(4.8)` | `blur(24px)` + `scale(1.05)` | **`+2` очка** |
| `Stage3` (`3`) | `scale(2.2)` | `blur(10px)` + `scale(1.05)` | **`+1` балл** |
| Финал раунда | `scale(1.0)` (полный кадр без кадрирования) | `blur(0px)` + `scale(1.0)` | — |

- **Добив на текущем этапе и блокировки (`handleIncorrect`):**
  - **Верно (`handleCorrect`):** Начисляет `+3 / +2 / +1` балла в `teams[activeTeamId]` и `teamManager.updateTeamScore`, переводя статус в `GuessPictureStatus.PictureSuccess`.
  - **Неверно (`handleIncorrect`):** Выставляет `isLockedOut = true` ответившей команде. Если остались незаблокированные команды (`remainingActiveTeams.length > 0`), игра **остается на текущем этапе** и возвращается в `Guessing` для ответа соперников. Если ошиблись все команды (`remainingActiveTeams.length === 0`), вызывается `nextStage()` (при `< 3`) либо `PictureFailed` (на `Stage 3`).

## 4. Конфигурация и хранение данных

| Параметр / Хранилище | Идентификатор / Ключ | По умолч. | Детали | Бэкенд хранения |
| :--- | :--- | :---: | :--- | :--- |
| Эффект проявления | `revealMode` | `PictureRevealMode.Zoom` | `zoom` / `blur` / `random` | Эфемерный стейт React |
| Двойной пул категорий | `primarySetId` / `secondarySetId` | `"set-movies"` / `"set-bday"` | Дедупликация + перемешивание Фишера-Йетса | Эфемерный стейт React |
| Оптимизация картинок | `optimizeImageFiles` | `<= 1920px`, JPEG `0.85` | Пакеты по `3` файла (`SVG` без перекодирования) | Клиентский `<canvas>` Data URL |
| База изображений | `quest_hub_picture_db` | `2` демо SVG-набора | Store `picture_store`, ключ `picture_sets_v1` | IndexedDB (миграция из `quest_hub_guess_picture_sets_v1`) |
| Файл пака экспорта | `quest_hub_pictures_pack_<ts>.json` | — | JSON `PictureSet[]` | Tauri `save_json_file` / Web-фолбэк |

## 5. Техническая архитектура

- **Ключевые модули:** `useGuessPictureMode` (`host-app/src/modes/guessPicture/index.ts`), `pictureStorage.ts` (обертка IndexedDB), `imageOptimizer.ts` (сжатие через `<canvas>`), `GuessPictureAdminControls`, `GuessPicturePresenterView` и `PictureManagerModal`.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Guessing: startPictureSession() [Этап 1: Зум 8.5x или Блюр 45px, +3 очка]
    Guessing --> Buzzed: Пульт PRESSED или KeyDown (!team.isLockedOut)
    Buzzed --> PictureSuccess: handleCorrect() [+3/+2/+1 -> показ кадра 1.0x]
    Buzzed --> Guessing: handleIncorrect() и есть доступные команды [Тот же этап]
    Buzzed --> Guessing: handleIncorrect(), все ошиблись и Stage < 3 [nextStage()]
    Buzzed --> PictureFailed: handleIncorrect(), все ошиблись и Stage == 3
    PictureSuccess --> Guessing: nextPicture()
    PictureFailed --> Guessing: nextPicture()
```

## 6. Локализация

Ключи определены в `host-app/src/i18n/`:

| Ключ | English (`en`) | Русский (`ru`) |
| :--- | :--- | :--- |
| `modeGuessPicture` | `Guess the Picture` | `Угадай картинку` |
| `revealEffectMode` | `Reveal Effect Mode` | `Эффект проявления` |
| `zoomMode` / `blurMode` / `randomMode` | `Zoom` / `Blur` / `Random` | `Зум` / `Размытие` / `Случайный` |
| `pictureSuccess` / `pictureFailed` | `PICTURE GUESSED!` / `OUT OF ATTEMPTS` | `КАРТИНКА УГАДАНА!` / `ПОПЫТКИ ИСЧЕРПАНЫ` |
| `manageSets` | `Manage Categories & Images` | `Категории и картинки` |

## 7. Ограничения и граничные случаи

- **Валидация URL и размеров при импорте:** `importSetsFromJson` проверяет схемы `imageUrl` (только `data:image/` или `https:`, отклоняя `javascript:` и прочие схемы) и ограничивает размер файла `50 МБ`, число наборов `50` и элементов в наборе `500`.
- **Встроенные демо-наборы:** `DEFAULT_PICTURE_SETS` инициализирует названия демо-категорий на русском языке до редактирования или замены оператором в `PictureManagerModal` (все изменения CRUD и импорта автоматически сохраняются с задержкой через `savePictureSets` в `IndexedDB`).

## 8. Чек-лист приемки

- [ ] Загрузка растровых изображений в `PictureManagerModal` пропорционально уменьшает сторону до `<= 1920 px` (`JPEG 0.85`) батчами по `3` файла.
- [ ] Этапы `Zoom` масштабируют кадр `8.5x` → `4.8x` → `2.2x`, этапы `Blur` применяют `45px` → `24px` → `10px`, а `Random` чередует их между раундами.
- [ ] Неверный ответ блокирует только отвечавшую команду с сохранением текущего этапа для остальных команд; верный ответ начисляет `+3 / +2 / +1` балла и открывает четкий кадр `1.0x`.
- [ ] Экспорт JSON сохраняет архив `quest_hub_pictures_pack_<ts>.json` через Tauri `save_json_file` или браузерную загрузку.
