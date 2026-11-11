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
    // - locked == true && !soft_locked: Hard Red Lock (CMD_LOCK -> solid bright red on box)
    // - locked == true && soft_locked: Custom-RGB Soft Lock (renders custom RGB/off while hub rejects presses)
    bool locked;
    bool soft_locked;
    bool box_hw_locked;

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

    // Timestamps for connection tracking & soft-lock state machine
    uint32_t lastSeenMs;
    uint32_t lastPressMs;
    uint32_t softLockRestoreAtMs;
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

void sendConfigToBox(int devIdx);
void broadcastBoxState(const RegisteredDevice &dev);
void handleEspNowPacket(const EspNowRxItem &item);
void processSoftLockTimers();

#endif // DEVICE_REGISTRY_H
