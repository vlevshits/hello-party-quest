#ifndef DEVICE_REGISTRY_H
#define DEVICE_REGISTRY_H

#include "main.h"
#include "espnow_transport.h"

// Registry entry tracking persistent standby config, live stage overrides, and soft-lock state
struct RegisteredDevice {
    uint8_t box_id;   // 0 = empty slot, 1..MAX_DEVICES = allocated ID
    uint8_t mac[6];
    bool active;

    // Lock state:
    // - locked == false: unlocked (CMD_UNLOCK with live RGB + anim)
    // - locked == true && !soft_locked: Hard Red Lock (CMD_LOCK with 255,0,0 STILL -> solid bright red on box)
    // - locked == true && soft_locked: Custom-RGB Lock (CMD_LOCK with custom RGB/off + anim while rejecting presses)
    bool locked;
    bool soft_locked;

    // Persistent standby state saved in NVS ("receiver-hub")
    uint8_t standby_r;
    uint8_t standby_g;
    uint8_t standby_b;
    uint8_t standby_anim;

    // Live hardware state (mutated by transient stage scenes without overwriting standby_*)
    uint8_t r;
    uint8_t g;
    uint8_t b;
    uint8_t anim_mode;

    // v2.0 extended parameters & telemetry
    uint8_t brightness;        // 1..255 (default 200), persisted in NVS as brt_<id>
    uint8_t anim_param;        // 0..255 mode parameter (progress/quadrants/speed/tempo)
    uint8_t sleep_timeout_min; // 0 = disabled, 1..255 min (default 10)
    uint8_t fw_major;          // Reported firmware major version (0 = legacy v1)
    uint8_t fw_minor;          // Reported firmware minor version
    uint8_t lastEventSeq;      // Last upstream event sequence number for dedup
    uint32_t lastEventMs;      // Timestamp of last non-announce event
    bool hasEventSeq;          // True after first v2 event received
    bool fwReported;           // True after BOX_ID:<id>:FW:<maj>.<min> has been emitted

    // Timestamp for connection tracking
    uint32_t lastSeenMs;
    bool isOnline;

    // On-demand SoftAP virtual smartphone button fields (never persisted to NVS)
    bool isVirtualPhone;
    char phoneToken[20];
    char displayName[33];
    int phoneWsFd;
    uint32_t phoneDisconnectMs;

    // v2 multi-device metadata (persisted in NVS as kind_<id>, v2_<id>, name_<id>)
    uint8_t device_kind;   // QuestDeviceKind (default QUEST_DEV_BUTTON_BOX)
    uint16_t capabilities; // QUEST_CAP_* bitmask
    bool isV2Node;         // True if speaking quest_link v2 (0x51)
    char deviceName[17];   // Short NUL-terminated name
};

using ButtonBoxDevice = RegisteredDevice;

extern RegisteredDevice registry[MAX_DEVICES];
extern bool isPaused;
extern bool isProbing;
extern bool pairingOpen;

uint8_t parseAnimMode(String val);
const char *getAnimName(uint8_t mode);

void loadRegistry();
void saveDevice(int idx);
bool unregisterDevice(uint8_t box_id);
void resetAllDevices();

void saveBackupStates();
void restoreBackupStates();
void restoreStandbyAll();

int findDeviceIndex(uint8_t box_id);
int findDeviceByMac(const uint8_t *mac);
int ensureDeviceSlot(uint8_t box_id);
uint8_t registerDevice(uint8_t client_box_id, const uint8_t *mac);
uint8_t registerV2Device(
    uint8_t preferredId,
    uint8_t kind,
    uint16_t caps,
    uint8_t fwMaj,
    uint8_t fwMin,
    const char *name,
    const uint8_t *mac,
    bool &outIsNew
);
bool sendSysCmdToDevice(int devIdx, uint8_t sysOp, uint8_t arg0 = 0, uint16_t arg1 = 0);
bool sendButtonV2Cmd(
    int devIdx,
    uint8_t command,
    uint8_t r,
    uint8_t g,
    uint8_t b,
    uint8_t animMode,
    uint8_t brightness,
    uint8_t param,
    uint8_t flashDur10ms,
    uint8_t flashRepeats,
    uint8_t flags
);
bool isButtonBoxSlot(const RegisteredDevice &dev);

void sendConfigToBox(int devIdx, bool isPingEcho = false);
void broadcastBoxState(const RegisteredDevice &dev);
void handleEspNowPacket(const EspNowRxItem &item);
void pollDevicePresence();

// Virtual SoftAP smartphone button helpers
uint8_t registerVirtualPhone(const char *token, const char *name, int wsFd, bool &outIsNew);
int findVirtualPhoneByFd(int wsFd);
int findVirtualPhoneByToken(const char *token);
void handleVirtualPhonePress(int idx);
void handleVirtualPhoneRelease(int idx);
void handleVirtualPhoneLongPress(int idx);
void handleVirtualPhoneRename(int idx, const char *rawName);
void handleVirtualPhoneDisconnectByFd(int wsFd);
void setVirtualPhoneHostName(uint8_t box_id, const char *rawName);
void sanitizePhoneNameInto(const char *raw, char *out, size_t outSize);

#endif // DEVICE_REGISTRY_H
