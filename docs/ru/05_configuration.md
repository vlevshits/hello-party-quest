# Конфигурация, балансировка и профили устройств (Configuration Guide)

> **Проект**: Hello Party Quest (Quest Hub)  
> **Версия экосистемы**: v0.1.7  
> **Целевая аудитория**: Ведущие мероприятий, организаторы квизов, разработчики, системные администраторы

---

## 1. Параметры игрового баланса и тайминги

Все игровые режимы предоставляют настраиваемые параметры задержек, количества раундов и сложности, сохраняемые в локальном состоянии и синхронизируемые с экраном проектора.

### 1.1. Матрица параметров игровых режимов

| Режим | Название параметра | Переменная состояния | Значение по умолч. | Диапазон | Описание и влияние на игру |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Угадай цвет** | Лимит раундов | `roundsLimit` | `5` | $1$ – $50$ | Количество попыток угадывания цвета за одну игру. |
| **Угадай цвет** | Задержка след. раунда | `autoNextDelay` | `1.5с` | $0.5\text{с}$ – $5.0\text{с}$ | Пауза после верного нажатия перед генерацией нового цвета. |
| **Симон говорит** | Начальная длина | `simonStartSteps` | `3` | $1$ – $10$ | Количество шагов в цепочке в первом раунде. |
| **Симон говорит** | Рост сложности | `simonGrowSteps` | `true` | `true` / `false` | Увеличение длины цепочки на +1 шаг при победе. |
| **Быстрый палец** | Лимит раундов | `roundsLimit` | `5` | $1$ – $50$ | Количество раундов в чемпионате на скорость реакции. |
| **Быстрый палец** | Мин. задержка «ГО!» | `delay` (в коде) | `1.5с` | $1.0\text{с}$ – $3.0\text{с}$ | Минимальный интервал ожидания перед зеленым сигналом. |
| **Быстрый палец** | Макс. задержка «ГО!» | `delay` (в коде) | `5.0с` | $3.5\text{с}$ – $8.0\text{с}$ | Максимальный интервал ожидания перед зеленым сигналом. |
| **Поймай крота** | Интервал крота | `moleInterval` | `2.0с` | $0.5\text{с}$ – $5.0\text{с}$ | Время свечения кнопки до фиксации промаха. |
| **Поймай крота** | Лимит очков | `moleScoreLimit` | `10` | $1$ – $50$ | Количество попаданий для немедленной победы. |
| **Поймай крота** | Общий таймер | `moleTimeLimit` | `60с` | $5\text{с}$ – $300\text{с}$ | Общая продолжительность аркадной сессии. |
| **Угадай фильм** | Лимит раундов | `totalRounds` | `10` | $1$ – $50$ | Количество фильмов в вопросах за одну игру. |
| **Угадай картинку** | Эффект проявления | `revealMode` | `Zoom` | `Zoom` / `Blur` / `Random` | Механика скрытия изображения (Зум, Размытие, Случайно). |
| **Квиз** | Формат ответа | `inputMode` | `BuzzerRun` / `Choice` | `buzzer_run` / `choice` | Встроенные демо-программы содержат оба формата (`2–6` вариантов в `Choice`). |
| **Квиз** | Подсчёт и переключатели | `scoringMode`, `pointsEnabled` | `Teams`, `true` | `teams` / `shared_score`, `boolean` | `defaultPoints` (`100`, `0–10000` шаг `25`), `defaultPenalty` (`0`, `0–5000` шаг `25`) или режим без очков (`pointsEnabled: false`). |
| **Квиз** | Таймер отсчёта | `timerEnabled`, `defaultTimerSeconds` | `false` (`20с` в демо) | `1с` – `300с` (шаг `5с`) | Переключатель уровня программы + опциональный таймер на слайде (`OptionalTimerCard`); `0` отключает таймер слайда. |
| **Квиз** | Макет слайда | `defaultLayout` / `slide.layout` | `ClassicTop` | `6` пресетов `QuizSlideLayout` | `ClassicTop`, `TopSingleRow`, `SplitLeft`, `SplitMediaLeft`, `StackedList`, `MediaHero`. |
| **Квиз** | Типографика слайда | `defaultFont` / `slide.font` | `QuizFontFamily.System` | `28` пресетов `QuizFontFamily` | Офлайн-шрифты Latin+Cyrillic (`slide.font ?? program.defaultFont ?? System`) в `7` категориях `QuizFontCategory`. |

### 1.2. Типографика квиза и офлайн-шрифты (`QuizFontFamily`)

Режим «Квиз» включает **`27` встроенных пакетов `@fontsource*` с поддержкой Latin+Cyrillic** (`20` `@fontsource-variable/*` + `7` `@fontsource/*`, подключённых в `host-app/src/index.css`) и системный стек **`System`** (всего `28` пресетов в `QUIZ_FONT_ORDER`, `host-app/src/modes/quiz/fonts.ts`). Приложение делает **ноль внешних запросов к Google Fonts** и полностью соответствует CSP в `tauri.conf.json` (`font-src 'self' data:;`).

Компонент `SlideFontPicker` (`host-app/src/components/QuizManager/SlideFontPicker.tsx`) отображает плашку активного шрифта в его собственном начертании, двуязычный EN/RU поиск (`searchKeywords`), `8` фильтров категорий `QuizFontCategory` (`Все` + `7` категорий), прокручиваемую сетку `max-h-64` в `2`/`3` колонки с образцом `"Aa Бб"` (`text-xs` для `PressStart2P`) и опциональную карточку наследования «По умолчанию» на слайде (`slide.font ?? program.defaultFont ?? QuizFontFamily.System`).

| `QuizFontCategory` | Кол-во | Пресеты `QuizFontFamily` (значения в JSON) | Встроенные пакеты (`host-app/src/index.css`) |
| :--- | :---: | :--- | :--- |
| **`Sans`** | `6` | `System` (`"system"`), `Inter` (`"inter"`), `Rubik` (`"rubik"`), `OpenSans` (`"open_sans"`), `Raleway` (`"raleway"`), `Exo2` (`"exo_2"`) | Системный UI-гротеск + `@fontsource-variable/{inter,rubik,open-sans,raleway,exo-2}` |
| **`Display`** | `6` | `GameShow` (`"game_show"`), `Unbounded` (`"unbounded"`), `Oswald` (`"oswald"`), `RussoOne` (`"russo_one"`), `PressStart2P` (`"press_start_2p"`), `YesevaOne` (`"yeseva_one"`) | `@fontsource-variable/{montserrat,unbounded,oswald}` + `@fontsource/{russo-one,press-start-2p,yeseva-one}` |
| **`Serif`** | `5` | `EditorialSerif` (`"serif"`), `PlayfairDisplay` (`"playfair_display"`), `EBGaramond` (`"eb_garamond"`), `Cormorant` (`"cormorant"`), `Literata` (`"literata"`) | `@fontsource-variable/{lora,playfair-display,eb-garamond,cormorant-garamond,literata}` |
| **`Slab`** | `3` | `PubSlab` (`"slab"`), `Vollkorn` (`"vollkorn"`), `KellySlab` (`"kelly_slab"`) | `@fontsource-variable/{roboto-slab,vollkorn}` + `@fontsource/kelly-slab` |
| **`Rounded`** | `3` | `PartyRounded` (`"rounded"`), `Nunito` (`"nunito"`), `Neucha` (`"neucha"`) | `@fontsource-variable/{comfortaa,nunito}` + `@fontsource/neucha` |
| **`Handwritten`** | `3` | `Caveat` (`"caveat"`), `Pacifico` (`"pacifico"`), `Lobster` (`"lobster"`) | `@fontsource-variable/caveat` + `@fontsource/{pacifico,lobster}` |
| **`Mono`** | `2` | `TechMono` (`"mono"`), `FiraCode` (`"fira_code"`) | `@fontsource-variable/{jetbrains-mono,fira-code}` |

---

## 2. Шаблоны командных ростеров и цветовые палитры

Хост-приложение содержит 4 готовых командных шаблона (`TeamRosterTemplate`) и позволяет создавать неограниченное число пользовательских составов с сохранением в `localStorage` (`quest_hub_roster_templates_v2`).

### 2.1. Предустановленные ростеры (`src/data/defaultRosters.ts`)

| ID и название шаблона | Число команд | Названия команд и цвета палитры | Рекомендуемое применение |
| :--- | :---: | :--- | :--- |
| `template-standard-4`<br>**Стандартный квиз (4 команды)** | 4 | 🐅 Синие Тигры (`#38bdf8`)<br>🦊 Фиолетовые Лисы (`#a855f7`)<br>🐉 Изумрудные Драконы (`#10b981`)<br>🦅 Золотые Соколы (`#f59e0b`) | Классические паб-квизы на 4 команды. |
| `template-duel-2`<br>**Дуэль (2 команды)** | 2 | 🐺 Красные Волки (`#ef4444`)<br>🐻 Синие Медведи (`#06b6d4`) | Финалы и дуэли 1-на-1. |
| `template-party-8`<br>**Корпоратив (8 команд)** | 8 | 🐆 Неоновые Барсы (`#38bdf8`), 🐆 Алые Пантеры (`#ef4444`), 🐱 Изумрудные Рыси (`#10b981`), 🦁 Янтарные Львы (`#f59e0b`), 🦬 Сиреневые Зубры (`#a855f7`), 🦝 Розовые Еноты (`#ec4899`), 🐬 Бирюзовые Дельфины (`#14b8a6`), 🦅 Солнечные Орлы (`#eab308`) | Крупные корпоративные тимбилдинги. |
| `template-kids-4`<br>**Детский праздник (4 команды)** | 4 | 🐧 Веселые Пингвины (`#3b82f6`)<br>🦫 Храбрые Сурикаты (`#f97316`)<br>🐱 Звездные Котята (`#8b5cf6`)<br>🐼 Радужные Панды (`#10b981`) | Дни рождения и детские праздники. |

---

## 3. Звуковые паки и аудиодвижок

Процедурный аудиодвижок на базе Web Audio API (`soundEngine.ts`) поддерживает 5 звуковых паков с полифоническим синтезом:

### 3.1. Профили звуковых паков (`SoundPackId`)

| Идентификатор Enum | Название пресета | Звуковая стилистика и синтез |
| :--- | :--- | :--- |
| `SoundPackId.TvQuiz` | **Телешоу / ТВ-квиз** (По умолч.) | Плотные оркестровые аккорды, сочные баззеры и торжественные фанфары. |
| `SoundPackId.ClassicArcade` | **Классическая аркада 8-Bit** | Чиптюн-арпеджио на прямоугольных волнах, звуки монет и ретро-взрывы 80-х. |
| `SoundPackId.MinimalDigital` | **Современный минимал** | Чистые синусоидальные пинги, мягкие клики и пространственные эффекты. |
| `SoundPackId.CartoonFun` | **Мультфильмы и веселье** | Свистки, комичные пружины, мультяшные звуки падения и дудки. |
| `SoundPackId.Custom` | **Пользовательские звуки** | Загрузка собственных файлов (`.mp3`, `.wav`, `.ogg`) в IndexedDB браузера. |

---

## 4. Аппаратные параметры и профили пультов

```c
// firmware-button-box/include/main.h
#define BUTTON_PIN 3            // Активный LOW вход аркадной кнопки
#define LED_PIN 4               // Линия данных светодиодов WS2812B
#define NUM_LEDS 32             // 4 блока по 8 светодиодов = 32 шт.
#define SERIAL_BAUD 115200      // Скорость Serial монитора
#define INACTIVITY_TIMEOUT 600000 // 10 минут -> Глубокий сон (<15 мкА)
```

| Параметр | Файл | Значение | Описание |
| :--- | :--- | :---: | :--- |
| **Задержка антидребезга** | `firmware-button-box/src/main.cpp` | `50мс` | Подавление механического дребезга контактов кнопки. |
| **Интервал пинга Keepalive** | `firmware-button-box/src/main.cpp` | `5000мс` | Периодическая отправка анонса для поддержания сессии. |
| **Частота дыхания светодиодов** | `firmware-button-box/src/main.cpp` | `16 в минуту` | Синусоидальное дыхание подсветки (`beatsin8(16, 18, 100)`). |
| **Интервал пинга хаба** | `firmware-receiver/src/main.cpp` | `3000мс` | Периодический широковещательный статус хаба в Serial/BLE. |
