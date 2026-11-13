# Транспорт Serial и BLE

> **Статус:** Реализовано · **Код:** `host-app/src-tauri/src/serial.rs`, `host-app/src-tauri/src/ble.rs`, `host-app/src/services/serialReceiver.ts`, `host-app/src/hooks/useSerialConnection.ts` · **Связанные главы:** [01 Архитектура](../01_architecture.md), [03 Протокол](../03_serial_protocol.md), [06 Диагностика](../06_troubleshooting.md)

## 1. Обзор
Обеспечивает единый двунаправленный ASCII-транспорт команд и телеметрии между хост-приложением **Quest Hub** (macOS / iPadOS) и **хабом-приемником ESP32** по проводному **USB Serial (`115200` 8N1)** или беспроводному **Bluetooth Low Energy** через Nordic UART Service (`NUS`). Игровые режимы и React-хуки работают через единый сервис `serialReceiver` независимо от выбранного физического канала.

## 2. Пользовательский опыт
- **Консоль оператора (iPad / Mac):**
  - На macOS/ПК компонент `SidebarPortSection` отображает переключатель `USB Serial` / `Bluetooth`, выпадающий список портов/устройств, кнопку обновления/поиска (сканирование BLE `2000 мс`), кнопку `Подключить` / `Отключить` и пульсирующий индикатор связи со счетчиком секунд с момента последнего пакета.
  - На iPadOS переключатель транспорта скрыт и зафиксирован в режиме `Bluetooth`, выполняя поиск `QuestHub-Receiver` (с отображением уровня сигнала RSSI в dBm).
  - Сворачиваемая нижняя панель `Консоль последовательного порта` выводит системные сообщения и (опционально) сырые строки `RX:`.
- **Экран проектора для зрителей:** Пассивно отображает состояние `isConnected` / `isConnecting` через `useProjectorBroadcaster` / `useProjectorReceiver` (`src/hooks/projector/`).
- **Аппаратная индикация:** При подключении автоматически отправляется `LIST_DEVICES`, запрашивая у хаба список зарегистрированных пультов и синхронизируя цвета и анимации сессии.

## 3. Правила и поведение
- **Взаимоисключение каналов:** Одновременно активен только один транспорт (`"serial"` или `"ble"`). Подключение по BLE закрывает открытый UART-порт `AppState.port`, а отключение завершает поток чтения или фоновую Tokio-задачу уведомлений BLE.
- **Фильтрация портов и BLE-устройств:**
  - `list_serial_ports` отбирает порты с подстроками `usbserial`, `usbmodem`, `tty.usb` или `cu.usb` (предпочитая `/dev/cu.*` на macOS).
  - `list_ble_devices` сканирует эфир `2000 мс` через `btleplug`, отбирая периферию с `NUS_SERVICE_UUID` (`6e400001-b5a3-f393-e0a9-e50e24dcca9e`) или именами `QuestHub`, `PartyQuest`, `Receiver`, `ESP32`, `UART`.
- **Исходящие ASCII-команды Хост → Хаб (с разделителем `\n`):**

| Команда | Формат пакета | Действие хаба |
| :--- | :--- | :--- |
| `CONFIG_BOX` | `CONFIG_BOX:<id>:<r>,<g>,<b>:<anim>[:<lock>]` | Атомарная запись RGB, `anim_mode` и опциональной блокировки одного пульта в NVS. |
| `CONFIG_ALL` | `CONFIG_ALL:<r>,<g>,<b>:<anim>[:<lock>]` | Массовая установка RGB, `anim_mode` и блокировки всех активных пультов с записью в NVS. |
| `SET_COLOR` | `SET_COLOR:<id>:<r>,<g>,<b>[:<anim>]` | Обновляет RGB (и опциональную анимацию) пульта; сохраняет в NVS. |
| `SET_ANIM` / `SET_ANIM_ALL` | `SET_ANIM:<id>:<anim>` / `SET_ANIM_ALL:<anim>` | Задает `BREATHING`, `STILL`, `CIRCLE`, `RAINBOW`, `SPARKLE` или `PULSE`; сохраняет в NVS. |
| `LOCK` / `LOCK_ALL` / `LOCK_OTHERS` | `LOCK:<id>` / `LOCK_ALL` / `LOCK_OTHERS:<except_id>` | Блокирует целевые пульты в NVS и по ESP-NOW. |
| `UNLOCK` / `UNLOCK_ALL` | `UNLOCK:<id>` / `UNLOCK_ALL` | Разблокирует целевые пульты в NVS и по ESP-NOW. |
| `PAUSE_ALL` / `RESUME_ALL` | `PAUSE_ALL` / `RESUME_ALL` | Сохраняет снимок `backupStates[]` в RAM и блокирует/восстанавливает все пульты. |
| `STAGE_READY` / `STAGE_GO` | `STAGE_READY[:<r>,<g>,<b>]` / `STAGE_GO[:<r>,<g>,<b>]` | Временная сцена в RAM: красный `PULSE` (`255,0,0`) или зеленый `CIRCLE` (`0,255,0`). |
| `HIGHLIGHT_WINNER` / `SOLO_ACTIVE` | `HIGHLIGHT_WINNER:<id>[:<r>,<g>,<b>]` / `SOLO_ACTIVE:<id>:<r>,<g>,<b>:<anim>` | Временная подсветка пульта `<id>` в RAM с блокировкой остальных. |
| `PROBE` / `UNPROBE` | `PROBE:<id>` / `UNPROBE` | Поиск пульта `<id>` белым `CIRCLE` (гашение остальных) и возврат состояния. |
| `RESTORE_STANDBY` | `RESTORE_STANDBY` | Восстанавливает сохраненные в NVS цвета RGB + `anim_mode` и снимает блокировку. |
| `LIST_DEVICES` | `LIST_DEVICES` | Отправляет строки `STATUS`, `COLOR` и `ANIM` для всех активных пультов. |
| `UNREGISTER` / `RESET_ALL` | `UNREGISTER:<id>` / `RESET_ALL` (`CLEAR_DEVICES`) | Удаляет один пульт или полностью очищает реестр NVS. |

- **Входящая телеметрия Хаб → Хост:** `BOX_ID:<id>:STATUS:<IDLE|PRESSED|LOCKED|UNREGISTERED>`, `BOX_ID:<id>:CONNECTED`, `BOX_ID:<id>:COLOR:<r>,<g>,<b>`, `BOX_ID:<id>:ANIM:<name>` и `SYSTEM_MSG:<text>` (включая heartbeat каждые `3000 мс`).

## 4. Конфигурация и хранение данных
| Параметр / Ключ | Расположение | Значение / По умолчанию | Примечания |
| :--- | :--- | :--- | :--- |
| `quest_hub_connection_mode` | `localStorage` | `"serial" \| "ble"` (`"serial"` на Mac, `"ble"` на iOS) | Принудительно `"ble"`, когда `is_ios === true`. |
| `SERIAL_BAUD` | `serial.rs` / `main.h` | `115200` бод (8N1, таймаут чтения `100 мс`) | Пауза `150 мс` перед повторным открытием порта. |
| `NUS_SERVICE_UUID` | `ble.rs` / `main.cpp` | `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | Запись RX `6e400002-...` (`WithoutResponse`), уведомления TX `6e400003-...`. |

## 5. Техническая архитектура
```mermaid
flowchart LR
  UI["React-хуки и режимы"] -->|"serialReceiver.*"| Svc["SerialReceiverService"]
  Svc -->|"send_serial_cmd / send_ble_cmd"| Tauri["Tauri Rust (serial.rs / ble.rs)"]
  Tauri <-->|"115200 UART или BLE NUS"| Hub["Хаб-приемник ESP32"]
  Hub -->|"ASCII-строки \\n"| Parser["serial::handle_serial_line"]
  Parser -->|"serial-rx и button-event"| Svc
```
- **Единый парсер строк:** Поток чтения `BufReader` (`serialport`) и поток уведомлений `btleplug` (`tokio::select!` с проверкой `is_connected()` каждые `1500 мс`) передают строки в `serial::handle_serial_line`, публикующий события Tauri `serial-rx`, `button-event` (`{ box_id, status }`) и `serial-disconnected`.

## 6. Локализация
- **Префиксы ключей (`src/i18n/`):** `usbSerial`, `bluetoothLe`, `usbReceiverPort`, `bleReceiverDevice`, `scanBleDevices`, `rescanUsbPorts`, `connectReceiver`, `disconnectDongle`, `receiverConnected`, `noPortsFound`, `noBleDevicesFound`.

## 7. Ограничения и крайние случаи
- **Задержка уведомлений BLE и фрагментация RX ([TD-006](../../technical-debt.md)):** Хаб выполняет `delay(10)` на каждую BLE-строку и обрабатывает буфер `MyRxCallbacks::onWrite` без накопления фрагментов до `\n`; длина одной команды должна быть меньше ATT MTU iOS (~185 байт).
- **Жизненный цикл отключения BLE и гонки переподключения ([TD-009](../../technical-debt.md)):** На CoreBluetooth перед `peripheral.disconnect()` обязательно вызывается `BleSession.task_handle.abort()`, а параллельные вызовы connect/disconnect требуют сериализации без `.unwrap()`.

## 8. Чек-лист приемки
- [ ] Сканирование USB-портов на macOS находит подключенные мосты ESP32 (`/dev/cu.usb*`) и открывает соединение на `115200` бод.
- [ ] Сканирование BLE на iPadOS и macOS обнаруживает `QuestHub-Receiver`, подписывается на TX-уведомления NUS и отправляет `LIST_DEVICES`.
- [ ] Физическое отключение USB или выключение питания BLE-хаба генерирует `serial-disconnected` за ~`1.5 с` и сбрасывает статус в UI.
- [ ] Все методы `serialReceiver` идентично работают через USB Serial и BLE NUS.
