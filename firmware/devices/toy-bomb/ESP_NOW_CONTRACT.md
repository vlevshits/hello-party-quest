# ESP-NOW Communication Contract: SmartThings Ecosystem

This document specifies the communication contract for controlling and monitoring devices in the **SmartThings Quest Ecosystem**, specifically between **ToyBomb (ESP32-C3 SuperMini)**, the **Handheld Remote**, and the **Detective Quest Box**.

---

## 1. Physical & Network Layer

* **Protocol:** ESP-NOW (802.11 vendor-action frames)
* **Wi-Fi Mode:** Station (`WIFI_STA`) or AP (`WIFI_AP`) on the remote peer
* **Wi-Fi Channel:** `1` (Must match between ToyBomb and any communicating device)
* **Addressing:**
  * **Broadcast:** `FF:FF:FF:FF:FF:FF` (Used for discovery, announcements, and default multi-device control)
  * **Unicast:** Device MAC address
* **Payload Encryption:** Disabled (`encrypt = false`)

> [!IMPORTANT]
> If your Detective Quest Box or Remote also runs a Wi-Fi Access Point (such as a Web Portal / Captive Portal), the SoftAP channel **must be set to Channel 1** so ESP-NOW shares the same radio frequency.

---

## 2. Device Types (`DeviceType`)

Every device in the ecosystem identifies itself using a `DeviceType`:

```cpp
enum DeviceType : uint8_t {
    DEV_UNKNOWN     = 0x00,
    DEV_TOY_BOMB    = 0x01,  // ToyBomb countdown prop
    DEV_REMOTE      = 0x02,  // Game master / player handheld remote
    DEV_QUEST_BOX   = 0x03,  // Detective quest box (locks, RFID, puzzles)
    DEV_ANY         = 0xFF   // Wildcard target (any device responds)
};
```

---

## 3. Discovery Mechanism

To enable multiple distinct quest devices (ToyBomb, Remote, Detective Quest Box) to co-exist without cross-talk or manual IP/MAC configuration:

1. **Active Discovery (Ping $\to$ Pong):**
   * The **Remote** or **Quest Box** broadcasts `CMD_DISCOVER` (`type = 0x00`, `targetType = DEV_ANY` or `DEV_TOY_BOMB`).
   * ToyBomb receives the ping and immediately replies with `EVENT_ANNOUNCE` (`type = 0x09`), identifying its `senderType = DEV_TOY_BOMB`, `deviceName = "ToyBomb"`, its MAC address, and current state.

2. **Passive Discovery (Boot Beacon):**
   * As soon as ToyBomb powers up or resets, it broadcasts `EVENT_ANNOUNCE` once. Any listening remote or quest box immediately registers that the ToyBomb is online.

3. **Target Filtering:**
   * Packets include `targetType`.
   * ToyBomb only processes packets where `targetType == DEV_ANY` or `targetType == DEV_TOY_BOMB`. Messages meant exclusively for the Detective Quest Box (`targetType = DEV_QUEST_BOX`) are ignored by ToyBomb.

---

## 4. Packet Specification (`BombPacket` / `SmartThingsPacket`)

Messages are packed 19-byte binary structures:

### Byte Layout Table

| Offset | Field | Type | Description / Valid Values |
| :---: | :--- | :---: | :--- |
| `0x00` | `magic` | `uint8_t` | Constant `0xBB` (`PACKET_MAGIC`) |
| `0x01` | `senderType` | `uint8_t` | `DeviceType` of sender (e.g. `DEV_TOY_BOMB = 0x01`, `DEV_REMOTE = 0x02`) |
| `0x02` | `targetType` | `uint8_t` | `DeviceType` of recipient (`DEV_ANY = 0xFF` or `DEV_TOY_BOMB = 0x01`) |
| `0x03` | `type` | `uint8_t` | Command ID or Event ID |
| `0x04` | `state` | `uint8_t` | Current Game State (`0` to `4`) |
| `0x05` | `durationSec` (Low) | `uint16_t` | Configured duration in seconds (Little-Endian) |
| `0x06` | `durationSec` (High) | | |
| `0x07` | `remainingSec` (Low) | `uint16_t` | Current remaining countdown time in seconds |
| `0x08` | `remainingSec` (High) | | |
| `0x09` | `wireRealIntact` | `uint8_t` | `1` = Intact, `0` = Cut (Defuse wire) |
| `0x0A` | `wireFakeIntact` | `uint8_t` | `1` = Intact, `0` = Cut (Booby-trap wire) |
| `0x0B..0x12`| `deviceName` | `char[8]` | Null-terminated name (e.g. `"ToyBomb\0"`) |

Total struct size: **19 bytes**.

### C/C++ Struct Definition

```cpp
constexpr uint8_t PACKET_MAGIC = 0xBB;

struct __attribute__((packed)) BombPacket {
    uint8_t  magic;          // 0xBB
    uint8_t  senderType;     // DEV_TOY_BOMB, DEV_REMOTE, DEV_QUEST_BOX
    uint8_t  targetType;     // DEV_TOY_BOMB, DEV_QUEST_BOX, or DEV_ANY
    uint8_t  type;           // MessageType
    uint8_t  state;          // GameState
    uint16_t durationSec;    // Configured duration (seconds)
    uint16_t remainingSec;   // Remaining countdown time (seconds)
    uint8_t  wireRealIntact; // 1 = connected, 0 = cut
    uint8_t  wireFakeIntact; // 1 = connected, 0 = cut
    char     deviceName[8];  // Short string e.g. "ToyBomb"
};

using SmartThingsPacket = BombPacket;
```

---

## 5. Game States (`GameState`)

| Value | Identifier | Description | LEDs on ToyBomb |
| :---: | :--- | :--- | :--- |
| `0` | `START` | Device ready, waiting to start (`STRT` / `REDY`) | Yellow ON |
| `1` | `RUNNING` | Bomb armed, countdown active, beeping every second | Red ON |
| `2` | `SUCCESS` | **Defused!** Correct wire cut while booby trap intact | Green ON |
| `3` | `FAIL` | **Exploded!** Timer ran out (00:00) OR wrong wire cut | Red ON |
| `4` | `STOPPED` | Countdown paused via remote `CMD_STOP` | Yellow + Red ON |

---

## 6. Message Types

### A. Discovery & Commands (Remote / QuestBox $\to$ ToyBomb)

| ID | Command | Target | Description |
| :---: | :--- | :---: | :--- |
| `0x00` | `CMD_DISCOVER` | `DEV_ANY` / `DEV_TOY_BOMB` | Requests online devices to announce themselves. |
| `0x01` | `CMD_SET_TIME` | `DEV_TOY_BOMB` | Sets duration (pass seconds in `durationSec`). |
| `0x02` | `CMD_START` | `DEV_TOY_BOMB` | Arms the bomb and starts/resumes countdown. Emits `EVENT_ARMED`. |
| `0x03` | `CMD_STOP` | `DEV_TOY_BOMB` | Pauses countdown. Emits `EVENT_STOPPED`. |
| `0x04` | `CMD_RESET` | `DEV_TOY_BOMB` | Resets game back to `START` (`REDY`). Emits `EVENT_RESET`. |
| `0x05` | `CMD_GET_STATUS`| `DEV_TOY_BOMB` | Prompts ToyBomb to immediately reply with an `EVENT_STATUS` packet. |

### B. Events & Announcements (ToyBomb $\to$ Remote / QuestBox)

| ID | Event | Trigger Condition |
| :---: | :--- | :--- |
| `0x09` | `EVENT_ANNOUNCE` | Sent on boot, or in response to `CMD_DISCOVER`. Contains `deviceName = "ToyBomb"`, `senderType = DEV_TOY_BOMB`. |
| `0x10` | `EVENT_STATUS` | Periodic heartbeat (every 1s while `RUNNING`, every 5s when idle), or reply to `CMD_GET_STATUS`. |
| `0x11` | `EVENT_ARMED` | Emitted immediately when countdown starts (via button or `CMD_START`). |
| `0x12` | `EVENT_DISARMED`| **Defused!** Emitted when the correct wire is cut while the booby-trap wire is intact. |
| `0x13` | `EVENT_EXPLODED`| **Exploded!** Emitted when remaining seconds reach `0` OR when the booby-trap wire is cut. |
| `0x14` | `EVENT_STOPPED` | Emitted when paused via `CMD_STOP`. |
| `0x15` | `EVENT_RESET` | Emitted when reset via button or `CMD_RESET`. |

---

## 7. Alternative ASCII Commands

ToyBomb also accepts raw ASCII text strings over ESP-NOW (or USB Serial):

| ASCII String | Action |
| :--- | :--- |
| `DISCOVER` or `PING` | Triggers ToyBomb to reply with `EVENT_ANNOUNCE` |
| `START` | Arms and starts the bomb |
| `STOP` | Pauses countdown |
| `RESET` | Resets to ready |
| `STATUS` | Requests status |
| `TIME <seconds>` | `TIME 300` sets 5 minutes |

---

## 8. Remote / Detective Quest Box Implementation Example

Copy this into your Remote or Detective Quest Box firmware to discover and control ToyBomb:

```cpp
#include <Arduino.h>
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>

constexpr uint8_t PACKET_MAGIC   = 0xBB;
constexpr uint8_t ESPNOW_CHANNEL = 1;

enum DeviceType : uint8_t {
    DEV_UNKNOWN   = 0x00,
    DEV_TOY_BOMB  = 0x01,
    DEV_REMOTE    = 0x02,
    DEV_QUEST_BOX = 0x03,
    DEV_ANY       = 0xFF
};

enum MessageType : uint8_t {
    CMD_DISCOVER    = 0x00,
    EVENT_ANNOUNCE  = 0x09,
    CMD_SET_TIME    = 0x01,
    CMD_START       = 0x02,
    CMD_STOP        = 0x03,
    CMD_RESET       = 0x04,
    CMD_GET_STATUS  = 0x05,

    EVENT_STATUS    = 0x10,
    EVENT_ARMED     = 0x11,
    EVENT_DISARMED  = 0x12,
    EVENT_EXPLODED  = 0x13,
    EVENT_STOPPED   = 0x14,
    EVENT_RESET     = 0x15
};

struct __attribute__((packed)) BombPacket {
    uint8_t  magic;
    uint8_t  senderType;
    uint8_t  targetType;
    uint8_t  type;
    uint8_t  state;
    uint16_t durationSec;
    uint16_t remainingSec;
    uint8_t  wireRealIntact;
    uint8_t  wireFakeIntact;
    char     deviceName[8];
};

const uint8_t broadcastAddress[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

// Send command directed to ToyBomb
void sendToyBombCommand(MessageType cmd, uint16_t durationSec = 0) {
    BombPacket packet = {};
    packet.magic       = PACKET_MAGIC;
    packet.senderType  = DEV_REMOTE;     // or DEV_QUEST_BOX
    packet.targetType  = DEV_TOY_BOMB;   // Specifically targeting ToyBomb
    packet.type        = cmd;
    packet.durationSec = durationSec;
    strncpy(packet.deviceName, "Remote", sizeof(packet.deviceName) - 1);

    esp_now_send(broadcastAddress, reinterpret_cast<const uint8_t*>(&packet), sizeof(packet));
}

// Discover all devices on network
void pingDiscovery() {
    BombPacket packet = {};
    packet.magic      = PACKET_MAGIC;
    packet.senderType = DEV_REMOTE;
    packet.targetType = DEV_ANY;
    packet.type       = CMD_DISCOVER;
    strncpy(packet.deviceName, "Remote", sizeof(packet.deviceName) - 1);

    esp_now_send(broadcastAddress, reinterpret_cast<const uint8_t*>(&packet), sizeof(packet));
    Serial.println("[DISCOVERY] Sent discovery ping...");
}

// Handle incoming packets
#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataRecv(const esp_now_recv_info_t *info, const uint8_t *data, int len) {
#else
void onDataRecv(const uint8_t *mac_addr, const uint8_t *data, int len) {
#endif
    if (len < (int)sizeof(BombPacket)) return;

    const BombPacket *pkt = reinterpret_cast<const BombPacket*>(data);
    if (pkt->magic != PACKET_MAGIC) return;

    // Check device announcement
    if (pkt->type == EVENT_ANNOUNCE) {
        Serial.printf("[DISCOVERY] Discovered device '%s' (Type: 0x%02X, State: %u)\n",
                      pkt->deviceName, pkt->senderType, pkt->state);
        return;
    }

    // Only process ToyBomb events here
    if (pkt->senderType == DEV_TOY_BOMB) {
        switch (pkt->type) {
            case EVENT_ARMED:
                Serial.printf("[TOYBOMB] Armed! Duration: %us\n", pkt->durationSec);
                break;
            case EVENT_DISARMED:
                Serial.printf("[TOYBOMB] DEFUSED! Remaining: %us\n", pkt->remainingSec);
                break;
            case EVENT_EXPLODED:
                Serial.println("[TOYBOMB] EXPLODED!");
                break;
            case EVENT_STOPPED:
                Serial.printf("[TOYBOMB] Paused at %us remaining\n", pkt->remainingSec);
                break;
            case EVENT_RESET:
                Serial.println("[TOYBOMB] Reset to Ready");
                break;
            case EVENT_STATUS:
                Serial.printf("[TOYBOMB STATUS] %02u:%02u | RealWire: %s | TrapWire: %s\n",
                              pkt->remainingSec / 60, pkt->remainingSec % 60,
                              pkt->wireRealIntact ? "OK" : "CUT",
                              pkt->wireFakeIntact ? "OK" : "CUT");
                break;
        }
    }
}

void setup() {
    Serial.begin(115200);

    WiFi.mode(WIFI_STA);
    WiFi.disconnect();
    esp_wifi_set_channel(ESPNOW_CHANNEL, WIFI_SECOND_CHAN_NONE);

    if (esp_now_init() != ESP_OK) {
        Serial.println("ESP-NOW Init Failed!");
        return;
    }

    esp_now_register_recv_cb(onDataRecv);

    esp_now_peer_info_t peerInfo = {};
    memcpy(peerInfo.peer_addr, broadcastAddress, 6);
    peerInfo.channel = ESPNOW_CHANNEL;
    peerInfo.encrypt = false;
    esp_now_add_peer(&peerInfo);

    Serial.println("Ready. Type: '0'=Discover, '1'=Start, '2'=Stop, '3'=Reset, '4'=Set 3min, '5'=Status");

    // Ping to discover on boot
    pingDiscovery();
}

void loop() {
    if (Serial.available()) {
        char c = Serial.read();
        if (c == '0') pingDiscovery();
        else if (c == '1') sendToyBombCommand(CMD_START);
        else if (c == '2') sendToyBombCommand(CMD_STOP);
        else if (c == '3') sendToyBombCommand(CMD_RESET);
        else if (c == '4') sendToyBombCommand(CMD_SET_TIME, 180);
        else if (c == '5') sendToyBombCommand(CMD_GET_STATUS);
    }
}
```
