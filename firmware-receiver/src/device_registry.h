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
};

using ButtonBoxDevice = RegisteredDevice;

extern RegisteredDevice registry[MAX_DEVICES];
extern bool isPaused;
extern bool isProbing;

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
