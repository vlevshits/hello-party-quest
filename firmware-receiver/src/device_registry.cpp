#include "device_registry.h"
#include "serial_protocol.h"

#include <Preferences.h>
#include <string.h>

RegisteredDevice registry[MAX_DEVICES];
bool isPaused = false;
bool isProbing = false;

namespace {
constexpr uint32_t RECONNECT_SILENCE_MS      = 8000;
constexpr uint32_t RECENT_PRESS_WINDOW_MS    = 1500;
constexpr uint32_t SOFT_LOCK_INIT_RESTORE_MS = 30;
constexpr uint32_t SOFT_LOCK_PRESS_REJECT_MS = 350;

struct DeviceBackupState {
    bool valid;
    uint8_t box_id;
    bool locked;
    bool soft_locked;
    uint8_t r;
    uint8_t g;
    uint8_t b;
    uint8_t anim_mode;
};

DeviceBackupState backupStates[MAX_DEVICES];
Preferences preferences;

void resetSlot(int idx) {
    if (idx < 0 || idx >= MAX_DEVICES) {
        return;
    }
    registry[idx].box_id = 0;
    memset(registry[idx].mac, 0, 6);
    registry[idx].active = false;
    registry[idx].locked = false;
    registry[idx].soft_locked = false;
    registry[idx].box_hw_locked = false;
    registry[idx].standby_r = 0;
    registry[idx].standby_g = 128;
    registry[idx].standby_b = 255;
    registry[idx].standby_anim = ANIM_BREATHING;
    registry[idx].r = 0;
    registry[idx].g = 128;
    registry[idx].b = 255;
    registry[idx].anim_mode = ANIM_BREATHING;
    registry[idx].lastSeenMs = 0;
    registry[idx].lastPressMs = 0;
    registry[idx].softLockRestoreAtMs = 0;
}

void removeNvsKeysForId(Preferences &prefs, uint8_t box_id) {
    char key[16];
    snprintf(key, sizeof(key), "act_%u", box_id);
    prefs.remove(key);
    snprintf(key, sizeof(key), "mac_%u", box_id);
    prefs.remove(key);
    snprintf(key, sizeof(key), "r_%u", box_id);
    prefs.remove(key);
    snprintf(key, sizeof(key), "g_%u", box_id);
    prefs.remove(key);
    snprintf(key, sizeof(key), "b_%u", box_id);
    prefs.remove(key);
    snprintf(key, sizeof(key), "lock_%u", box_id);
    prefs.remove(key);
    snprintf(key, sizeof(key), "anim_%u", box_id);
    prefs.remove(key);
}

bool isBoxIdActive(uint8_t box_id) {
    int idx = findDeviceIndex(box_id);
    return (idx != -1) && registry[idx].active;
}
} // namespace

uint8_t parseAnimMode(String val) {
    val.trim();
    val.toUpperCase();
    if (val == "STILL" || val == "1") return ANIM_STILL;
    if (val == "CIRCLE" || val == "2") return ANIM_CIRCLE;
    if (val == "RAINBOW" || val == "3") return ANIM_RAINBOW;
    if (val == "SPARKLE" || val == "4") return ANIM_SPARKLE;
    if (val == "PULSE" || val == "5") return ANIM_PULSE;
    return ANIM_BREATHING;
}

const char *getAnimName(uint8_t mode) {
    switch (mode) {
        case ANIM_STILL:   return "STILL";
        case ANIM_CIRCLE:  return "CIRCLE";
        case ANIM_RAINBOW: return "RAINBOW";
        case ANIM_SPARKLE: return "SPARKLE";
        case ANIM_PULSE:   return "PULSE";
        default:           return "BREATHING";
    }
}

void saveDevice(int idx) {
    if (idx < 0 || idx >= MAX_DEVICES) {
        return;
    }
    const RegisteredDevice &dev = registry[idx];
    if (dev.box_id < 1 || dev.box_id > MAX_DEVICES) {
        return;
    }

    preferences.begin("receiver-hub", false);
    char key[16];

    snprintf(key, sizeof(key), "act_%u", dev.box_id);
    preferences.putBool(key, dev.active);

    snprintf(key, sizeof(key), "mac_%u", dev.box_id);
    preferences.putBytes(key, dev.mac, 6);

    // Always persist standby_* (never transient stage override r/g/b/anim_mode)
    snprintf(key, sizeof(key), "r_%u", dev.box_id);
    preferences.putUChar(key, dev.standby_r);

    snprintf(key, sizeof(key), "g_%u", dev.box_id);
    preferences.putUChar(key, dev.standby_g);

    snprintf(key, sizeof(key), "b_%u", dev.box_id);
    preferences.putUChar(key, dev.standby_b);

    snprintf(key, sizeof(key), "lock_%u", dev.box_id);
    preferences.putBool(key, dev.locked);

    snprintf(key, sizeof(key), "anim_%u", dev.box_id);
    preferences.putUChar(key, dev.standby_anim);

    preferences.end();
}

void loadRegistry() {
    for (int i = 0; i < MAX_DEVICES; i++) {
        resetSlot(i);
        backupStates[i].valid = false;
    }
    isPaused = false;
    isProbing = false;

    preferences.begin("receiver-hub", false);

    // Clean up any legacy invalid box_id == 0 keys from prior firmware versions
    if (preferences.isKey("act_0")) {
        removeNvsKeysForId(preferences, 0);
    }

    int slotIdx = 0;
    for (uint8_t box_id = 1; box_id <= MAX_DEVICES && slotIdx < MAX_DEVICES; box_id++) {
        char key[16];
        snprintf(key, sizeof(key), "act_%u", box_id);
        if (!preferences.isKey(key)) {
            continue;
        }

        RegisteredDevice &dev = registry[slotIdx++];
        dev.box_id = box_id;
        dev.active = preferences.getBool(key, false);

        snprintf(key, sizeof(key), "mac_%u", box_id);
        preferences.getBytes(key, dev.mac, 6);

        snprintf(key, sizeof(key), "r_%u", box_id);
        dev.standby_r = preferences.getUChar(key, 0);

        snprintf(key, sizeof(key), "g_%u", box_id);
        dev.standby_g = preferences.getUChar(key, 128);

        snprintf(key, sizeof(key), "b_%u", box_id);
        dev.standby_b = preferences.getUChar(key, 255);

        snprintf(key, sizeof(key), "lock_%u", box_id);
        dev.locked = preferences.getBool(key, false);

        snprintf(key, sizeof(key), "anim_%u", box_id);
        uint8_t savedAnim = preferences.getUChar(key, ANIM_BREATHING);
        dev.standby_anim = (savedAnim <= ANIM_PULSE) ? savedAnim : ANIM_BREATHING;

        dev.r = dev.standby_r;
        dev.g = dev.standby_g;
        dev.b = dev.standby_b;
        dev.anim_mode = dev.standby_anim;
        dev.soft_locked = false;
        dev.box_hw_locked = dev.locked;

        broadcastPrintf(
            "SYSTEM_MSG:Loaded Box %u from NVS (MAC %02X:%02X:%02X:%02X:%02X:%02X, Color R:%u G:%u B:%u, Anim:%s, Locked:%s)",
            box_id,
            dev.mac[0], dev.mac[1], dev.mac[2], dev.mac[3], dev.mac[4], dev.mac[5],
            dev.r, dev.g, dev.b,
            getAnimName(dev.anim_mode),
            dev.locked ? "YES" : "NO"
        );
    }

    preferences.end();
}

bool unregisterDevice(uint8_t box_id) {
    int idx = findDeviceIndex(box_id);
    if (idx == -1) {
        return false;
    }

    removePeer(registry[idx].mac);
    resetSlot(idx);

    for (int i = 0; i < MAX_DEVICES; i++) {
        if (backupStates[i].valid && backupStates[i].box_id == box_id) {
            backupStates[i].valid = false;
        }
    }

    preferences.begin("receiver-hub", false);
    removeNvsKeysForId(preferences, box_id);
    preferences.end();

    return true;
}

void resetAllDevices() {
    for (int i = 0; i < MAX_DEVICES; i++) {
        if (!isZeroMac(registry[i].mac)) {
            removePeer(registry[i].mac);
        }
        if (registry[i].active && registry[i].box_id >= 1) {
            broadcastPrintf("BOX_ID:%u:STATUS:UNREGISTERED", registry[i].box_id);
        }
        resetSlot(i);
        backupStates[i].valid = false;
    }

    isPaused = false;
    isProbing = false;

    preferences.begin("receiver-hub", false);
    preferences.clear();
    preferences.end();

    broadcastOutput("SYSTEM_MSG:All devices reset and NVS cleared. Devices will re-register on next ping.");
}

void saveBackupStates() {
    for (int i = 0; i < MAX_DEVICES; i++) {
        backupStates[i].valid = registry[i].active;
        backupStates[i].box_id = registry[i].box_id;
        backupStates[i].locked = registry[i].locked;
        backupStates[i].soft_locked = registry[i].soft_locked;
        backupStates[i].r = registry[i].r;
        backupStates[i].g = registry[i].g;
        backupStates[i].b = registry[i].b;
        backupStates[i].anim_mode = registry[i].anim_mode;
    }
}

void broadcastBoxState(const RegisteredDevice &dev) {
    broadcastPrintf("BOX_ID:%u:STATUS:%s", dev.box_id, dev.locked ? "LOCKED" : "IDLE");
    broadcastPrintf("BOX_ID:%u:COLOR:%u,%u,%u", dev.box_id, dev.r, dev.g, dev.b);
    broadcastPrintf("BOX_ID:%u:ANIM:%s", dev.box_id, getAnimName(dev.anim_mode));
}

void restoreBackupStates() {
    for (int i = 0; i < MAX_DEVICES; i++) {
        if (!backupStates[i].valid) {
            continue;
        }
        int idx = findDeviceIndex(backupStates[i].box_id);
        if (idx == -1 || !registry[idx].active) {
            continue;
        }

        RegisteredDevice &dev = registry[idx];
        dev.locked = backupStates[i].locked;
        dev.soft_locked = backupStates[i].soft_locked;
        dev.r = backupStates[i].r;
        dev.g = backupStates[i].g;
        dev.b = backupStates[i].b;
        dev.anim_mode = backupStates[i].anim_mode;
        dev.softLockRestoreAtMs = 0;

        sendConfigToBox(idx);
        broadcastBoxState(dev);
    }
}

void restoreStandbyAll() {
    isPaused = false;
    isProbing = false;

    for (int i = 0; i < MAX_DEVICES; i++) {
        if (!registry[i].active) {
            continue;
        }
        RegisteredDevice &dev = registry[i];
        dev.r = dev.standby_r;
        dev.g = dev.standby_g;
        dev.b = dev.standby_b;
        dev.anim_mode = dev.standby_anim;
        dev.locked = false;
        dev.soft_locked = false;
        dev.softLockRestoreAtMs = 0;

        saveDevice(i);
        sendConfigToBox(i);
        broadcastBoxState(dev);
    }

    broadcastOutput("SYSTEM_MSG:STANDBY_RESTORED");
}

int findDeviceIndex(uint8_t box_id) {
    if (box_id < 1 || box_id > MAX_DEVICES) {
        return -1;
    }
    for (int i = 0; i < MAX_DEVICES; i++) {
        if (registry[i].box_id == box_id) {
            return i;
        }
    }
    return -1;
}

int findDeviceByMac(const uint8_t *mac) {
    if (isZeroMac(mac)) {
        return -1;
    }
    for (int i = 0; i < MAX_DEVICES; i++) {
        if (registry[i].active && memcmp(registry[i].mac, mac, 6) == 0) {
            return i;
        }
    }
    for (int i = 0; i < MAX_DEVICES; i++) {
        if (registry[i].box_id >= 1 && memcmp(registry[i].mac, mac, 6) == 0) {
            return i;
        }
    }
    return -1;
}

int ensureDeviceSlot(uint8_t box_id) {
    if (box_id < 1 || box_id > MAX_DEVICES) {
        return -1;
    }
    int existing = findDeviceIndex(box_id);
    if (existing != -1) {
        return existing;
    }

    // Prefer a completely empty slot (box_id == 0 && !active)
    for (int i = 0; i < MAX_DEVICES; i++) {
        if (!registry[i].active && registry[i].box_id == 0) {
            resetSlot(i);
            registry[i].box_id = box_id;
            return i;
        }
    }

    // Fallback: reuse any inactive slot
    for (int i = 0; i < MAX_DEVICES; i++) {
        if (!registry[i].active) {
            removePeer(registry[i].mac);
            resetSlot(i);
            registry[i].box_id = box_id;
            return i;
        }
    }

    return -1;
}

uint8_t registerDevice(uint8_t client_box_id, const uint8_t *mac) {
    if (isZeroMac(mac)) {
        return INVALID_BOX_ID;
    }

    int idx = findDeviceByMac(mac);
    if (idx != -1) {
        RegisteredDevice &dev = registry[idx];
        if (!dev.active) {
            dev.active = true;
            saveDevice(idx);
            broadcastBoxState(dev);
            broadcastPrintf(
                "SYSTEM_MSG:[NEW DEVICE] Box ID:%u | MAC:%02X:%02X:%02X:%02X:%02X:%02X | Lock:%s",
                dev.box_id,
                mac[0], mac[1], mac[2], mac[3], mac[4], mac[5],
                dev.locked ? "YES" : "NO"
            );
        }
        return dev.box_id;
    }

    uint8_t assigned_id = client_box_id;
    if (assigned_id < 1 || assigned_id > MAX_DEVICES || isBoxIdActive(assigned_id)) {
        assigned_id = INVALID_BOX_ID;
        // First preference: completely unreserved ID in 1..MAX_DEVICES
        for (uint8_t id = 1; id <= MAX_DEVICES; id++) {
            if (findDeviceIndex(id) == -1) {
                assigned_id = id;
                break;
            }
        }
        // Second preference: pre-configured inactive slot in 1..MAX_DEVICES
        if (assigned_id == INVALID_BOX_ID) {
            for (uint8_t id = 1; id <= MAX_DEVICES; id++) {
                if (!isBoxIdActive(id)) {
                    assigned_id = id;
                    break;
                }
            }
        }
        if (assigned_id == INVALID_BOX_ID) {
            broadcastOutput("SYSTEM_MSG:ERROR - Device registry full, cannot register new box.");
            return INVALID_BOX_ID;
        }
    }

    idx = ensureDeviceSlot(assigned_id);
    if (idx == -1) {
        broadcastOutput("SYSTEM_MSG:ERROR - Device registry full, cannot register new box.");
        return INVALID_BOX_ID;
    }

    RegisteredDevice &dev = registry[idx];
    bool hadOldMac = !isZeroMac(dev.mac);
    bool macChanged = (memcmp(dev.mac, mac, 6) != 0);
    if (hadOldMac && macChanged) {
        removePeer(dev.mac);
    }
    memcpy(dev.mac, mac, 6);

    if (!dev.active) {
        dev.active = true;
        saveDevice(idx);
        broadcastBoxState(dev);
        broadcastPrintf(
            "SYSTEM_MSG:[NEW DEVICE] Box ID:%u | MAC:%02X:%02X:%02X:%02X:%02X:%02X | Lock:%s",
            assigned_id,
            mac[0], mac[1], mac[2], mac[3], mac[4], mac[5],
            dev.locked ? "YES" : "NO"
        );
    } else if (macChanged) {
        saveDevice(idx);
        broadcastBoxState(dev);
        broadcastPrintf(
            "SYSTEM_MSG:[MAC UPDATE] Box ID:%u | New MAC:%02X:%02X:%02X:%02X:%02X:%02X",
            assigned_id,
            mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]
        );
    }

    return assigned_id;
}

void sendConfigToBox(int devIdx) {
    if (devIdx < 0 || devIdx >= MAX_DEVICES || !registry[devIdx].active) {
        return;
    }

    RegisteredDevice &dev = registry[devIdx];
    uint32_t now = millis();

    if (!dev.locked) {
        dev.soft_locked = false;
        dev.softLockRestoreAtMs = 0;
        dev.box_hw_locked = false;
        sendPacketToBox(dev.mac, CMD_UNLOCK, dev.r, dev.g, dev.b, dev.box_id, dev.anim_mode);
        return;
    }

    if (!dev.soft_locked) {
        // Hard Red Lock: Button Box enters STATE_LOCKED / red STATE_IDLE (255,0,0)
        dev.softLockRestoreAtMs = 0;
        dev.box_hw_locked = true;
        sendPacketToBox(dev.mac, CMD_LOCK, dev.r, dev.g, dev.b, dev.box_id, dev.anim_mode);
        return;
    }

    // Custom-RGB Soft Lock:
    // If pressed within the last 1500 ms, send CMD_LOCK first (clearing expectingResponse and
    // cancelling STATE_PRESSED/STATE_SUCCEEDED) and schedule CMD_UNLOCK 30 ms later so the box
    // transitions via wasLocked -> STATE_IDLE with custom RGB (e.g. 0,0,0 black or 60,45,10 amber).
    bool recentlyPressed = (dev.lastPressMs != 0) && ((uint32_t)(now - dev.lastPressMs) <= RECENT_PRESS_WINDOW_MS);
    if (recentlyPressed) {
        dev.box_hw_locked = true;
        uint32_t restoreMs = now + SOFT_LOCK_INIT_RESTORE_MS;
        dev.softLockRestoreAtMs = (restoreMs == 0) ? 1 : restoreMs;
        sendPacketToBox(dev.mac, CMD_LOCK, dev.r, dev.g, dev.b, dev.box_id, dev.anim_mode);
    } else {
        dev.softLockRestoreAtMs = 0;
        dev.box_hw_locked = false;
        sendPacketToBox(dev.mac, CMD_UNLOCK, dev.r, dev.g, dev.b, dev.box_id, dev.anim_mode);
    }
}

void handleEspNowPacket(const EspNowRxItem &item) {
    uint8_t assigned_id = registerDevice(item.packet.box_id, item.mac);
    if (assigned_id == INVALID_BOX_ID) {
        return;
    }

    int idx = findDeviceIndex(assigned_id);
    if (idx == -1) {
        return;
    }

    RegisteredDevice &dev = registry[idx];
    uint32_t now = millis();
    bool isNewConnection = (dev.lastSeenMs == 0) || ((uint32_t)(now - dev.lastSeenMs) > RECONNECT_SILENCE_MS);
    dev.lastSeenMs = (now == 0) ? 1 : now;

    if (item.packet.status == 0) {
        if (isNewConnection) {
            broadcastPrintf("BOX_ID:%u:STATUS:%s", assigned_id, dev.locked ? "LOCKED" : "IDLE");
            broadcastPrintf("BOX_ID:%u:CONNECTED", assigned_id);
            broadcastPrintf("SYSTEM_MSG:[CONNECTED] Box ID:%u online", assigned_id);
        }
        // Preserve active soft-lock rejection flash if one is currently in progress
        if (!(dev.locked && dev.soft_locked && dev.softLockRestoreAtMs != 0)) {
            sendConfigToBox(idx);
        }
        return;
    }

    dev.lastPressMs = (now == 0) ? 1 : now;

    if (dev.locked && dev.soft_locked) {
        // Player pressed a soft-locked box:
        // 1. Suppress PRESSED and report LOCKED to the host app
        broadcastPrintf("BOX_ID:%u:STATUS:LOCKED", assigned_id);
        // 2. Immediately send CMD_LOCK to cancel yellow STATE_PRESSED and flash red rejection
        dev.box_hw_locked = true;
        sendPacketToBox(dev.mac, CMD_LOCK, dev.r, dev.g, dev.b, dev.box_id, dev.anim_mode);
        // 3. Restore custom RGB (e.g. 0,0,0 black or 60,45,10 amber) 350 ms later
        uint32_t restoreMs = now + SOFT_LOCK_PRESS_REJECT_MS;
        dev.softLockRestoreAtMs = (restoreMs == 0) ? 1 : restoreMs;
        return;
    }

    const char *statusStr = "IDLE";
    if (dev.locked || item.packet.status == 2) {
        statusStr = "LOCKED";
    } else if (item.packet.status == 1) {
        statusStr = "PRESSED";
    }
    broadcastPrintf("BOX_ID:%u:STATUS:%s", assigned_id, statusStr);
    sendConfigToBox(idx);
}

void processSoftLockTimers() {
    uint32_t now = millis();
    for (int i = 0; i < MAX_DEVICES; i++) {
        RegisteredDevice &dev = registry[i];
        if (!dev.active || !dev.locked || !dev.soft_locked || dev.softLockRestoreAtMs == 0) {
            continue;
        }
        if ((int32_t)(now - dev.softLockRestoreAtMs) >= 0) {
            dev.softLockRestoreAtMs = 0;
            dev.lastPressMs = 0;
            dev.box_hw_locked = false;
            sendPacketToBox(dev.mac, CMD_UNLOCK, dev.r, dev.g, dev.b, dev.box_id, dev.anim_mode);
        }
    }
}
