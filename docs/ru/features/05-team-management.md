# Управление командами

> **Статус:** Реализовано · **Код:** `host-app/src/hooks/useTeamManager.ts`, `host-app/src/hooks/teams/`, `host-app/src/contexts/TeamsContext.tsx`, `host-app/src/modes/config.ts`, `host-app/src/components/TeamManager/`, `host-app/src/components/BoxAssignment/QuickAssignmentToolbar.tsx`, `host-app/src/components/RoundControlCenter/` · **Связанные главы:** [02 Механики игры](../02_gameplay_mechanics.md), [05 Конфигурация](../05_configuration.md)

## 1. Обзор
Трехуровневая турнирная подсистема, управляющая сохраняемыми **шаблонами составов**, активными командами матча (`sessionTeams: Team[]`) с накопительным счетом и **динамической привязкой пультов** (`boxId -> teamId`) с синхронизацией цветов WS2812, интерактивной **привязкой нажатием** (`Buzz-to-Assign`) и очередью ходов. Статус `Частично` отражает то, что функции `applyStageRankingPoints` и `recordTeamStats` реализованы в `useTeamManager` и отображаются в `StageLeaderboardModal`, но автоматическое начисление очков по итогам раунда пока подключено только в `GuessMovie` и `GuessPicture`.

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):**
  - **`TeamManagerModal`:** Переключает формат `GameFormat.Team` / `GameFormat.Solo`, выбирает систему подсчета `ScoringMode` (`RAW` или `GRAND_PRIX_TIERS`), управляет шаблонами (`2`, `4`, `8` команд или свои), генерирует уникальные названия, позволяет вручную править счет и импортировать/экспортировать JSON.
  - **`QuickAssignmentToolbar`:** Отображается в режимах `DedicatedPerTeam` для запуска `Авто-привязки 1:1`, сброса привязок или включения **Привязки нажатием**, когда игрок привязывает пульт физическим нажатием кнопки.
  - **`TeamTurnBanner` и `StageLeaderboardModal`:** Отображаются в эстафетных режимах `SharedTeamRotation`, подсвечивая текущую команду, переключая ход (вручную или по 3-секундному автотаймеру) и открывая таблицу турнира.
- **Экран проектора для зрителей:** `ProjectorHeader` выводит плашку активной команды в режимах `SharedTeamRotation`, а в режимах `DedicatedPerTeam` названия, цвета и очки команд отображаются прямо на карточках и табло.
- **Аппаратная индикация:** Привязка пульта к команде отправляет `SET_COLOR:<id>:<r>,<g>,<b>` (`serialReceiver.setHexColor`), окрашивая физическое кольцо кнопки в цвет команды.

## 3. Правила и поведение
- **Четыре модели назначения пультов (`getAssignmentMode(mode, gameFormat)` в `src/modes/config.ts`):**

| Модель назначения (`ButtonAssignmentMode`) | Активна в формате `Team` | Активна в формате `Solo` | Подпись карточки |
| :--- | :--- | :--- | :--- |
| `DIRECT_EMULATION` | `Simple` (`0`) | `Simple` (`0`) | Имя `box.name` или `Кнопка #N` |
| `DEDICATED_PER_TEAM` | `FirstWin`, `FastestFinger`, `Elimination`, `GuessMovie`, `GuessPicture` | `GuessMovie`, `GuessPicture` *(всегда командные)* | Имя `team.name` или `Не назначен` |
| `SHARED_TEAM_ROTATION` | `PressAll`, `ColorMatch`, `Simon`, `WhackMole` | — | Нейтральная `Кнопка #N` (играет `activeTeam`) |
| `SOLO_INDIVIDUAL` | `HotPotato` | `FirstWin`, `PressAll`, `ColorMatch`, `Simon`, `HotPotato`, `FastestFinger`, `WhackMole`, `Elimination` | `Игрок N` |

- **Уникальность 1:1 и умная автопривязка последней пары:** Привязка `teamId` к `boxId` снимает `teamId` с любого другого пульта. Если при `connectedBoxes.length > 1` и `sessionTeams.length > 1` остается **ровно 1 свободный пульт и 1 команда без пульта**, `assignBoxToTeam` автоматически связывает эту последнюю пару и отправляет цвет.
- **Формулы подсчета очков (`useTeamManager.ts`):** Все очки ограничены снизу нулем (`Math.max(0, ...)`). Режим `ScoringMode.Raw` суммирует игровые очки напрямую; режим `ScoringMode.GrandPrixTiers` (`calculateGrandPrixPoints`) начисляет `+100` (1-е место), `+60` (2-е), `+30` (3-е) и `+10` (4-е и ниже).

## 4. Конфигурация и хранение данных
| Ключ `localStorage` | Тип / По умолчанию | Назначение |
| :--- | :--- | :--- |
| `quest_hub_roster_templates_v2` | `TeamRosterTemplate[]` | Сохраненные шаблоны команд (инициализируются из `DEFAULT_ROSTER_TEMPLATES`). |
| `quest_hub_active_template_id_v2` | `string` (`"template-standard-4"`) | ID выбранного шаблона состава. |
| `quest_hub_session_teams_v2` | `Team[]` | Активные команды матча, их цвета, общий счет и статистика. |
| `quest_hub_box_assignments_v2` | `Record<number, string>` | Карта привязок `boxId -> teamId`. |
| `quest_hub_game_format_v2` | `"team" \| "solo"` (`"team"`) | Формат текущей сессии `GameFormat`. |
| `quest_hub_scoring_mode_v2` | `"RAW" \| "GRAND_PRIX_TIERS"` (`"RAW"`) | Правило начисления турнирных очков. |
| `quest_hub_auto_advance_turns` | `"true" \| "false"` (`"false"`) | Автопереход хода через 3 секунды в `TeamTurnBanner`. |

## 5. Техническая архитектура
```mermaid
flowchart LR
  Modal["TeamManagerModal"] -->|"sessionTeams и формат"| TM["useTeamManager()"]
  Press["Физическое / Тестовое нажатие"] -->|"onPhysicalPress(boxId)"| TM
  TM -->|"assignBoxToTeam"| Color["serialReceiver.setHexColor()"]
  Config["getAssignmentMode(mode, format)"] --> Grid["DeviceGrid / QuickAssignmentToolbar / TeamTurnBanner"]
```

## 6. Локализация
- **Префиксы ключей (`src/i18n/`):** `teams*`, `teamGame`, `singleGame`, `activeRoster`, `rosterTemplates`, `regenerateNames`, `autoAssign*`, `buzzToAssign*`, `scoringMode*`, `grandPrix*`, `nowPlaying`, `stageLeaderboard*`.

## 7. Ограничения и крайние случаи
- **Ручное начисление очков вне викторин ([TD-014](../../technical-debt.md)):** В `RoundControlCenter.tsx` объект `teamManager` сейчас передается только в `GuessMovie` и `GuessPicture`; в аркадных и эстафетных режимах очки редактируются вручную в `TeamManagerModal` до подключения `applyStageRankingPoints`.
- **Привязка нажатием во время активного раунда ([TD-010](../../technical-debt.md)):** Возврат `true` из `handleBoxPressedForAssignment` блокирует обновление карточки в `useButtonBox`, но параллельный слушатель `onButtonEvent` активного режима все равно получит событие нажатия.
- **Локализация стартовых шаблонов и Web Blob экспорт ([TD-013](../../technical-debt.md)):** `DEFAULT_ROSTER_TEMPLATES` (`src/data/defaultRosters.ts`) содержит русские названия независимо от выбранного языка, а `exportRostersToJson` использует `<a download>` `Blob` вместо Tauri `save_json_file`.

## 8. Чек-лист приемки
- [ ] `Авто-привязка 1:1` связывает подключенные пульты по возрастанию `box.id` с `sessionTeams` и обновляет физические LED-цвета.
- [ ] Включение `Привязки нажатием` и нажатие кнопки связывает пульт с командой, сохраняет уникальность 1:1 и автоматически привязывает последнюю оставшуюся пару.
- [ ] Переключение `GameFormat` между `Командной` и `Одиночной` обновляет подписи в `DeviceGrid` и монтирует `QuickAssignmentToolbar`, `TeamTurnBanner` или соло-метки согласно матрице.
- [ ] Включенный автопереход в `TeamTurnBanner` переключает `activeTeam` через 3 секунды после завершения эстафетного раунда.
