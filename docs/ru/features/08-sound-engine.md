# Звуковой движок

> **Статус:** Реализовано · **Код:** `host-app/src/services/soundEngine.ts`, `host-app/src/services/customSoundStorage.ts`, `host-app/src/hooks/useSoundEffects.ts`, `host-app/src/types/sound.ts` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [05 Конфигурация](../05_configuration.md)

## 1. Обзор
Низколатентный синтезатор **Web Audio API** и плеер пользовательских сэмплов (`soundEngine` синглтон), не требующий статических аудиофайлов в сборке. Процедурно генерирует **28 встроенных сигналов** (4 звуковых пресета × 7 игровых событий), 8-нотную пентатонику для «Саймон говорит» (`playSimonTone`), а также воспроизводит загруженные ведущим файлы (`SoundPackId.Custom`) из `IndexedDB`.

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):**
  - Вкладка **Звук и эффекты** в `GeneralSettingsModal` содержит ползунок общей громкости (`0%`–`100%`), переключатель `Без звука`, 5 карточек пресетов (`ТВ-викторина`, `Классическая аркада`, `Минимал диджитал`, `Мультяшный фан`, `Свои звуки`), кнопки **Прослушать** для каждого из 7 событий, загрузку/удаление `.mp3`/`.wav`/`.ogg` и кнопку сброса настроек звука.
  - Увеличение громкости выше `0%` при включенном mute автоматически включает звук; кнопка **Прослушать** использует независимый узел `previewGain` (`0.7` при mute, иначе `Math.max(0.4, masterVolume)`), позволяя проверить сигнал без включения звука в зале.
- **Экран проектора для зрителей:** Звук формируется в основном окне ведущего (где работают хуки режимов) и выводится на акустику площадки через системный аудиовыход Mac/iPad, HDMI или AirPlay.
- **Аппаратная индикация:** В кнопочных пультах нет динамиков; звуковые эффекты звучат синхронно со сменой LED-сцен WS2812.

## 3. Правила и поведение
- **Разблокировка аудио по первому жесту (WebKit):** При инициализации `SoundEngine` регистрирует одноразовые слушатели `pointerdown`, `keydown` и `touchstart` на `window`, чтобы создать и вызвать `resume()` у `AudioContext` согласно политике автовоспроизведения iPadOS/Safari.
- **5 звуковых паков (`SoundPackId`) × 7 игровых событий (`SoundEffectType`):**

| Событие (`SoundEffectType`) | Игровой триггер | Резерв в паке `CUSTOM` |
| :--- | :--- | :--- |
| `BUZZER` | Валидное нажатие кнопки игрока/команды (`FirstWin`, `PressAll`, `FastestFinger`, викторины) | Синтез `TV_QUIZ` |
| `CORRECT` | Верный ответ в викторине, попадание в `ColorMatch` или удар по кроту | Синтез `TV_QUIZ` |
| `INCORRECT` | Ошибка в викторине, промах в `ColorMatch`, ошибка в `Simon` или вылет в `Elimination` | Синтез `TV_QUIZ` |
| `FALSE_START` | Раннее нажатие на красном сигнале (`FastestFinger`) | Синтез `TV_QUIZ` |
| `ROUND_WIN` | Фанфары победы в раунде или матче | Синтез `TV_QUIZ` |
| `TIMER_TICK` | Тик обратного отсчета таймера | Синтез `TV_QUIZ` |
| `EXPLOSION` | Нажатие «горячей» кнопки `hotBoxId` в `HotPotato` | Синтез `TV_QUIZ` |

- **Пентатоника Саймона (`playSimonTone`):** Отображает `Math.abs(boxIndex - 1) % 8` на мажорную пентатонику от C4 (`C4, D4, E4, G4, A4, C5, D5, E5`, длительность `0.35 с`) парой синусоидального и октавного треугольного осцилляторов.
- **Правило пользовательских звуков:** Загруженные Data URI звучат в игре при выбранном пресете `SoundPackId.Custom` (для незаполненных слотов используется синтез `TV_QUIZ`).

## 4. Конфигурация и хранение данных
| Ключ / Хранилище | Бэкенд | Тип / По умолчанию | Примечания |
| :--- | :--- | :--- | :--- |
| `quest_hub_sound_preset` | `localStorage` | `SoundPackId` (`"TV_QUIZ"`) | `"TV_QUIZ"`, `"CLASSIC_ARCADE"`, `"MINIMAL_DIGITAL"`, `"CARTOON_FUN"`, `"CUSTOM"`. |
| `quest_hub_sound_master_volume` | `localStorage` | строка `float` (`"0.8"`) | Ограничено диапазоном `[0.0, 1.0]`. |
| `quest_hub_sound_is_muted` | `localStorage` | `"true" \| "false"` (`"false"`) | Заглушает `playSfx` и `playSimonTone`. |
| `quest_hub_sound_db` / `custom_sound_store` | `IndexedDB` (`v1`) | `SoundEffectType -> Data URI` | Основное хранилище аудиофайлов (`customSoundStorage.ts`). |
| `quest_hub_custom_sound_files` | `localStorage` | JSON `Record` | Резервная копия с перехватом `QuotaExceededError`. |

## 5. Техническая архитектура
```mermaid
flowchart LR
  Mode["Хук режима / Настройки"] -->|"playSfx / previewSfx"| Engine["Синглтон SoundEngine"]
  Engine -->|"SoundPackId.Custom + файл"| Buffer["AudioBufferSourceNode (Data URI из IndexedDB)"]
  Engine -->|"Встроенный пак / Резерв"| Synth["Процедурные осцилляторы и шум Web Audio"]
  Buffer --> Gain["masterGain / previewGain"]
  Synth --> Gain
  Gain --> Dest["AudioContext.destination"]
```

## 6. Локализация
- **Префиксы ключей (`useI18n.ts`):** `soundSettingsTab`, `audioSettings*`, `soundPreset*`, `masterVolume*`, `muteAudio`, `soundEvent*`, `playPreview`, `uploadAudioFile`, `removeCustomAudio`, `resetSoundSettings`.

## 7. Ограничения и крайние случаи
- **Размер модуля и утечка кэша `AudioBuffer` ([TD-011](../../technical-debt.md)):** Файл `soundEngine.ts` насчитывает `1 018` строк (выше потолка в 800 строк), индексирует `audioBufferCache` по строке `dataUri`, а удаляет по ключу `SoundEffectType` (оставляя старые буферы в памяти до `resetToDefaults()`), содержит неподключенный `lfoGain` и не отключает одноразовые узлы `previewGain`.
- **Незакрытые дескрипторы `IDBDatabase` ([TD-013](../../technical-debt.md)):** `customSoundStorage.ts` не закрывает соединение `IDBDatabase` после завершения транзакций.

## 8. Чек-лист приемки
- [ ] Первое касание или нажатие клавиши на iPadOS/macOS разблокирует `AudioContext` и воспроизводит эффекты с задержкой менее 20 мс.
- [ ] Переключение между `ТВ-викторина`, `Классическая аркада`, `Минимал диджитал` и `Мультяшный фан` мгновенно меняет звучание всех 7 сигналов.
- [ ] Загруженный пользовательский аудиофайл сохраняется в `IndexedDB` (`quest_hub_sound_db`) между перезапусками и звучит при активном пресете `Свои звуки`.
- [ ] Кнопка `Прослушать` при включенном mute проигрывает выбранный эффект без снятия mute для самой игры.
