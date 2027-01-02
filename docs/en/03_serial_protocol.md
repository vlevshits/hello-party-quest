# Serial & Wireless Communication Protocol Specification (`quest_link` v2 + Legacy v1)

> **Project**: Quest Hub Multi-Device Platform  
> **Firmware Versions**: Hub `v3.0` · Button Box `v3.0` · ToyBomb `v2.0` · QuestBox `v2.0`  
> **Source of Truth**: `firmware/libs/quest_link/src/quest_wire.h`

---

## 1. Transports & Dynamic Radio Discovery

1. **Host ↔ Receiver Hub**: USB Serial (`115200` 8N1) or BLE Nordic UART Service (`QuestHub-Receiver`, UUID `6e400001-b5a3-f393-e0a9-e50e24dcca9e`, MTU `247`, `\n`-delimited ASCII lines up to `255` bytes via `CMD_LINE_MAX_LEN = 256`).
2. **Receiver Hub ↔ ESP32 Devices**: Unencrypted **ESP-NOW** over Wi-Fi Station mode with **zero hardcoded MAC addresses and zero hardcoded channels**:
   - The **Receiver Hub** uses its **real factory Wi-Fi STA MAC** (`esp_read_mac`), persists its active channel (`1..11`) in NVS `"receiver-hub"` (`"wifi_ch"`), and auto-selects the cleanest channel on first boot (or via `SCAN_CHANNEL`).
   - All **devices** run `QuestNode` (`firmware/libs/quest_link/src/quest_node.{h,cpp}`):
     - On boot/wake, if a valid pairing (`hub_mac`, `channel`, `device_id`, `network_id`) exists in `RTC_DATA_ATTR` (`QuestNodeRtcCache`, e.g., Button Box deep sleep) or NVS `"quest_link"`, the device locks that channel immediately and sends unicast frames (`< 5 ms` wake latency).
     - If unpaired or after `3` consecutive TX failures, the device enters non-blocking channel-hopping discovery (`cached`, `1, 6, 11, 2..13`), broadcasting `QUEST_MSG_DISCOVER_REQ` (`85 ms` dwell, retry at `40 ms`, `1500 ms` cooldown).
     - On `QUEST_MSG_DISCOVER_ACK`, the device learns the Hub's real MAC, confirmed channel, assigned `device_id` (`1..20`), and `network_id`, persists them, and switches to unicast.
     - On `QUEST_MSG_CHANNEL_MIGRATE` (sent 3× by Hub on `SET_CHANNEL`/`SCAN_CHANNEL`), paired devices switch channel immediately and announce.
   - Phone SoftAP (`QuestHub-Play`) runs on `getActiveChannel()` so ESP-NOW stays live.

---

## 2. `quest_link` v2 Binary Wire Protocol (`magic = 0x51`, `proto_ver = 2`)

Every v2 frame begins with the 10-byte packed `QuestFrameHeader` (`static_assert` in `firmware/libs/quest_link/src/quest_wire.h`):

| Field | Type | Description |
| :--- | :---: | :--- |
| `magic` | `uint8_t` | `0x51` (`'Q'`) — never collides with legacy v1 Button Box (`0..10`) or legacy ToyBomb (`0xBB`) |
| `proto_ver` | `uint8_t` | `2` |
| `device_kind` | `uint8_t` | `0=UNKNOWN`, `1=BUTTON_BOX`, `2=TOY_BOMB`, `3=QUEST_BOX`, `4=ILLUMINATION` |
| `device_id` | `uint8_t` | `0` = unassigned, `1..20` assigned by Hub |
| `msg_type` | `uint8_t` | `0x01=DISCOVER_REQ`, `0x02=DISCOVER_ACK`, `0x03=ANNOUNCE`, `0x04=CHANNEL_MIGRATE`, `0x05=SYS_CMD`, `0x10=DEV_CMD`, `0x11=DEV_EVENT`, `0x12=DEV_STATE` |
| `seq` | `uint8_t` | Monotonic sequence counter for `100 ms` event dedup |
| `flags` | `uint8_t` | `0x01=PING_ECHO`, `0x02=SUPPRESS_FLASH`, `0x04=WOKE_GPIO`, `0x08=OTA_PENDING` |
| `payload_len` | `uint8_t` | `0..118` bytes (`QUEST_MAX_FRAME_LEN = 128`) |
| `fw_major`, `fw_minor` | `uint8_t` | Sender firmware version |

### Capability Bitmask (`uint16_t`)
`BUTTON=0x0001`, `RGB_LED=0x0002`, `DEEP_SLEEP=0x0004`, `OTA=0x0008`, `COUNTDOWN=0x0010`, `LOCKS=0x0020`, `MOTOR=0x0040`, `RFID=0x0080`.

### System Command Opcodes (`QUEST_MSG_SYS_CMD`, `QuestSysCmdPayload` 4B)
`PING=1`, `IDENTIFY=2`, `ENTER_OTA=3`, `SLEEP=4`, `SET_SLEEP=5`, `UNPAIR=6`.

### Device-Specific Payloads
- **ButtonBox (`1`)**: `QuestButtonEventPayload` (2B: `status`, `locked`), `QuestButtonCmdPayload` (11B: `command`, `r,g,b`, `anim_mode`, `brightness`, `param`, `flash_duration_10ms`, `flash_repeats`, `flags`, `reserved`).
- **ToyBomb (`2`)**: `QuestBombCmdPayload` (3B: `op` `1..5` = `SET_TIME`, `START`, `STOP`, `RESET`, `GET_STATUS`; `duration_sec`), `QuestBombStatePayload` (8B: `event` `0..5`, `state` `0..4`, `duration_sec`, `remaining_sec`, `wire_real_intact`, `wire_fake_intact`).
- **QuestBox (`3`)**:
  - `QuestBoxStatePayload` (12B: `locks_energized_mask`, `locks_cooldown_mask`, `flags`, `led_mode`, `motor_pos`, `card_count`, `r,g,b`).
  - `QuestBoxRfidEventPayload` (26B: `uid_len`, `uid[7]`, `authorized`, `lock_mask`, `label[16]`).
  - Command structs (`op` `1..13`): `GET_STATUS`, `UNLOCK_PULSE` (4B), `UNLOCK_SEQ` (6B), `LOCK_ALL`, `MOTOR_HOME`, `MOTOR_MOVE` (5B), `MOTOR_MOVE_TO` (5B), `MOTOR_STOP`, `SET_LED` (7B), `RFID_SET_AUTO_UNLOCK` (2B), `RFID_UPSERT_CARD` (26B), `RFID_DELETE_CARD` (9B), `RFID_RESET_CARDS`.

---

## 3. Receiver Hub v3.0 Host ASCII Commands & Telemetry

### New v2 Multi-Device & Radio Commands
| Command | Effect / Reply |
| :--- | :--- |
| `HUB_INFO` | Emits `SYSTEM_MSG:HUB_FW:<maj>.<min>` and `SYSTEM_MSG:HUB_RADIO:CH=<ch>:MAC=<mac>:PAIR=<OPEN\|LOCKED>` |
| `SET_CHANNEL:<1..11>` | Broadcasts `CHANNEL_MIGRATE` 3×, switches channel, persists NVS `"wifi_ch"`, emits `HUB_RADIO` |
| `SCAN_CHANNEL` | Scores channels `1..11` via `WiFi.scanNetworks`, migrates to cleanest, emits `HUB_RADIO` |
| `PAIR_MODE:OPEN` / `PAIR_MODE:LOCKED` | Opens or locks new-device pairing (`pairingOpen`) and emits `HUB_RADIO` |
| `QL_TX:<id>:<msg_type_hex>:<payload_hex>` | Sends raw v2 payload unicast to v2 device `<id>` |
| `QL_SYS:<id>:<sys_op>[:<arg0>[:<arg1>]]` | Sends `QUEST_SYS_*` command (`PING`, `IDENTIFY`, `ENTER_OTA`, `SLEEP`, `SET_SLEEP`, `UNPAIR`) to any v2 device |

### New v2 Upstream Telemetry Lines
| Line | Meaning |
| :--- | :--- |
| `SYSTEM_MSG:HUB_RADIO:CH=<ch>:MAC=<mac>:PAIR=<OPEN\|LOCKED>` | Hub active channel, factory MAC, and pairing lock status |
| `DEV_JOIN:<id>:<kind>:<fw>:<caps_hex>:<name>` | Device completed `DISCOVER_REQ` → `DISCOVER_ACK` |
| `DEV_ONLINE:<id>:<kind>:<fw>:<caps_hex>:<name>` | Device reconnected via `ANNOUNCE` |
| `DEV_INFO:<id>:<kind>:<online>:<fw>:<caps_hex>:<name>` | Inventory entry emitted by `LIST_DEVICES` |
| `QL_RX:<id>:<kind>:<msg_type_hex>:<flags_hex>:<payload_hex>` | Forwarded `DEV_EVENT` or `DEV_STATE` frame |

### Legacy Compatibility (`BOX_ID:*` & Scene Commands)
- Receiver Hub v3.0 still accepts all legacy v1 `button_box_packet_t` frames (`6`B) and emits `BOX_ID:<id>:STATUS:*`, `BOX_ID:<id>:EVENT:*`, `BOX_ID:<id>:CONNECTED`, and `BOX_ID:<id>:FW:*` for both v1 and v2 Button Boxes so `driver-app v0.1.5` continues working unchanged until Phase 3.
- Bulk scene commands (`STAGE_READY`, `STAGE_GO`, `LOCK_ALL`, `UNLOCK_ALL`, `PAUSE_ALL`, `CONFIG_ALL`, `SET_ANIM_ALL`, `RESTORE_STANDBY`, `HIGHLIGHT_WINNER`, `SOLO_ACTIVE`, `PROBE`, `FLASH`) are strictly guarded by `isButtonBoxSlot()` so they never affect ToyBomb or QuestBox slots.
- `ENTER_OTA:<id>` and `UNREGISTER:<id>` automatically send `QUEST_SYS_ENTER_OTA` / `QUEST_SYS_UNPAIR` to any v2 device (`ButtonBox`, `ToyBomb`, or `QuestBox`).
