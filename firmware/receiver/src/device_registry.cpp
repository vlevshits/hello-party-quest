#include "device_registry.h"
#include "phone_ap.h"
#include "serial_protocol.h"

#include <Preferences.h>
#include <string.h>

RegisteredDevice registry[MAX_DEVICES];
bool isPaused = false;
bool isProbing = false;
bool pairingOpen = true;

namespace {
constexpr uint32_t RECONNECT_SILENCE_MS = 8000;
constexpr uint32_t BOX_OFFLINE_TIMEOUT_MS = 12000;
constexpr uint32_t PHONE_RECLAIM_TIMEOUT_MS = 30000;
constexpr uint32_t EVENT_DEDUP_WINDOW_MS = 100;
constexpr uint8_t DEFAULT_BOX_BRIGHTNESS = 200;
constexpr uint8_t DEFAULT_BOX_SLEEP_MIN = 10;

struct DeviceBackupState {
    bool valid;
    uint8_t box_id;
    bool locked;
    bool soft_locked;
    uint8_t r;
    uint8_t g;
    uint8_t b;
    uint8_t anim_mode;
    uint8_t anim_param;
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
    registry[idx].standby_r = 0;
    registry[idx].standby_g = 128;
    registry[idx].standby_b = 255;
    registry[idx].standby_anim = ANIM_BREATHING;
    registry[idx].r = 0;
    registry[idx].g = 128;
    registry[idx].b = 255;
    registry[idx].anim_mode = ANIM_BREATHING;
    registry[idx].brightness = DEFAULT_BOX_BRIGHTNESS;
    registry[idx].anim_param = 0;
    registry[idx].sleep_timeout_min = DEFAULT_BOX_SLEEP_MIN;
    registry[idx].fw_major = 0;
    registry[idx].fw_minor = 0;
    registry[idx].lastEventSeq = 0;
    registry[idx].lastEventMs = 0;
    registry[idx].hasEventSeq = false;
    registry[idx].fwReported = false;
    registry[idx].lastSeenMs = 0;
    registry[idx].isOnline = false;
    registry[idx].isVirtualPhone = false;
    registry[idx].phoneToken[0] = '\0';
    registry[idx].displayName[0] = '\0';
    registry[idx].phoneWsFd = -1;
    registry[idx].phoneDisconnectMs = 0;
    registry[idx].device_kind = QUEST_DEV_BUTTON_BOX;
    registry[idx].capabilities = 0;
    registry[idx].isV2Node = false;
    registry[idx].deviceName[0] = '\0';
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
    snprintf(key, sizeof(key), "brt_%u", box_id);
    prefs.remove(key);
    snprintf(key, sizeof(key), "kind_%u", box_id);
    prefs.remove(key);
    snprintf(key, sizeof(key), "v2_%u", box_id);
    prefs.remove(key);
    snprintf(key, sizeof(key), "name_%u", box_id);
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
    if (val == "PROGRESS" || val == "6") return ANIM_PROGRESS;
    if (val == "QUADRANTS" || val == "7") return ANIM_QUADRANTS;
    if (val == "STROBE" || val == "8") return ANIM_STROBE;
    if (val == "CHASE_DUAL" || val == "9") return ANIM_CHASE_DUAL;
    if (val == "CONFETTI" || val == "10") return ANIM_CONFETTI;
    return ANIM_BREATHING;
}

const char *getAnimName(uint8_t mode) {
    switch (mode) {
        case ANIM_STILL:      return "STILL";
        case ANIM_CIRCLE:     return "CIRCLE";
        case ANIM_RAINBOW:    return "RAINBOW";
        case ANIM_SPARKLE:    return "SPARKLE";
        case ANIM_PULSE:      return "PULSE";
        case ANIM_PROGRESS:   return "PROGRESS";
        case ANIM_QUADRANTS:  return "QUADRANTS";
        case ANIM_STROBE:     return "STROBE";
        case ANIM_CHASE_DUAL: return "CHASE_DUAL";
        case ANIM_CONFETTI:   return "CONFETTI";
        default:              return "BREATHING";
    }
}

void saveDevice(int idx) {
    if (idx < 0 || idx >= MAX_DEVICES) {
        return;
    }
    const RegisteredDevice &dev = registry[idx];
    if (dev.isVirtualPhone || dev.box_id < 1 || dev.box_id > MAX_DEVICES) {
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

    snprintf(key, sizeof(key), "brt_%u", dev.box_id);
    preferences.putUChar(key, dev.brightness);

    snprintf(key, sizeof(key), "kind_%u", dev.box_id);
    preferences.putUChar(key, dev.device_kind);

    snprintf(key, sizeof(key), "v2_%u", dev.box_id);
    preferences.putBool(key, dev.isV2Node);

    snprintf(key, sizeof(key), "name_%u", dev.box_id);
    preferences.putString(key, dev.deviceName);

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
        dev.standby_anim = (savedAnim <= ANIM_MAX) ? savedAnim : ANIM_BREATHING;

        snprintf(key, sizeof(key), "brt_%u", box_id);
        uint8_t savedBrt = preferences.getUChar(key, DEFAULT_BOX_BRIGHTNESS);
        dev.brightness = (savedBrt > 0) ? savedBrt : DEFAULT_BOX_BRIGHTNESS;

        snprintf(key, sizeof(key), "kind_%u", box_id);
        dev.device_kind = preferences.getUChar(key, QUEST_DEV_BUTTON_BOX);

        snprintf(key, sizeof(key), "v2_%u", box_id);
        dev.isV2Node = preferences.getBool(key, false);

        snprintf(key, sizeof(key), "name_%u", box_id);
        String savedName = preferences.getString(key, "");
        strncpy(dev.deviceName, savedName.c_str(), sizeof(dev.deviceName) - 1);
        dev.deviceName[sizeof(dev.deviceName) - 1] = '\0';

        dev.r = dev.standby_r;
        dev.g = dev.standby_g;
        dev.b = dev.standby_b;
        dev.anim_mode = dev.standby_anim;
        dev.soft_locked = false;

        broadcastPrintf(
            "SYSTEM_MSG:Loaded Box %u from NVS (MAC %02X:%02X:%02X:%02X:%02X:%02X, Color R:%u G:%u B:%u, Anim:%s, Brt:%u, Locked:%s)",
            box_id,
            dev.mac[0], dev.mac[1], dev.mac[2], dev.mac[3], dev.mac[4], dev.mac[5],
            dev.r, dev.g, dev.b,
            getAnimName(dev.anim_mode),
            dev.brightness,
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

    bool wasVirtual = registry[idx].isVirtualPhone;
    if (wasVirtual) {
        kickPhoneSlot(idx);
    } else {
        removePeer(registry[idx].mac);
    }
    resetSlot(idx);

    for (int i = 0; i < MAX_DEVICES; i++) {
        if (backupStates[i].valid && backupStates[i].box_id == box_id) {
            backupStates[i].valid = false;
        }
    }

    if (!wasVirtual) {
        preferences.begin("receiver-hub", false);
        removeNvsKeysForId(preferences, box_id);
        preferences.end();
    }

    return true;
}

void resetAllDevices() {
    for (int i = 0; i < MAX_DEVICES; i++) {
        if (registry[i].isVirtualPhone) {
            kickPhoneSlot(i);
        } else if (!isZeroMac(registry[i].mac)) {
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
        backupStates[i].anim_param = registry[i].anim_param;
    }
}

void broadcastBoxState(const RegisteredDevice &dev) {
    broadcastPrintf("BOX_ID:%u:STATUS:%s", dev.box_id, dev.locked ? "LOCKED" : "IDLE");
    broadcastPrintf("BOX_ID:%u:COLOR:%u,%u,%u", dev.box_id, dev.r, dev.g, dev.b);
    broadcastPrintf("BOX_ID:%u:ANIM:%s", dev.box_id, getAnimName(dev.anim_mode));
    if (dev.isVirtualPhone) {
        broadcastPrintf("BOX_ID:%u:SOURCE:PHONE", dev.box_id);
        if (dev.displayName[0] != '\0') {
            broadcastPrintf("BOX_ID:%u:NAME:%s", dev.box_id, dev.displayName);
        }
    } else if (dev.fw_major > 0) {
        broadcastPrintf("BOX_ID:%u:FW:%u.%u", dev.box_id, dev.fw_major, dev.fw_minor);
    }
    if (!dev.isOnline) {
        broadcastPrintf("BOX_ID:%u:DISCONNECTED", dev.box_id);
    }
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
        dev.anim_param = backupStates[i].anim_param;

        sendConfigToBox(idx);
        broadcastBoxState(dev);
    }
}

void restoreStandbyAll() {
    isPaused = false;
    isProbing = false;

    for (int i = 0; i < MAX_DEVICES; i++) {
        if (!isButtonBoxSlot(registry[i])) {
            continue;
        }
        RegisteredDevice &dev = registry[i];
        dev.r = dev.standby_r;
        dev.g = dev.standby_g;
        dev.b = dev.standby_b;
        dev.anim_mode = dev.standby_anim;
        dev.anim_param = 0;
        dev.locked = false;
        dev.soft_locked = false;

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
            dev.isOnline = true;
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
        dev.isOnline = true;
        saveDevice(idx);
        broadcastBoxState(dev);
        broadcastPrintf(
            "SYSTEM_MSG:[NEW DEVICE] Box ID:%u | MAC:%02X:%02X:%02X:%02X:%02X:%02X | Lock:%s",
            assigned_id,
            mac[0], mac[1], mac[2], mac[3], mac[4], mac[5],
            dev.locked ? "YES" : "NO"
        );
    } else if (macChanged) {
        dev.isOnline = true;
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

bool isButtonBoxSlot(const RegisteredDevice &dev) {
    return dev.active && (dev.device_kind == QUEST_DEV_BUTTON_BOX || dev.isVirtualPhone);
}

bool sendSysCmdToDevice(int devIdx, uint8_t sysOp, uint8_t arg0, uint16_t arg1) {
    if (devIdx < 0 || devIdx >= MAX_DEVICES || !registry[devIdx].active) {
        return false;
    }
    const RegisteredDevice &dev = registry[devIdx];
    if (dev.isVirtualPhone || !dev.isV2Node) {
        return false;
    }
    QuestSysCmdPayload sys;
    sys.sys_op = sysOp;
    sys.arg0 = arg0;
    sys.arg1 = arg1;

    QuestFrameHeader hdr;
    hdr.magic = QUEST_WIRE_MAGIC;
    hdr.proto_ver = QUEST_WIRE_PROTO_V2;
    hdr.device_kind = dev.device_kind;
    hdr.device_id = dev.box_id;
    hdr.msg_type = QUEST_MSG_SYS_CMD;
    hdr.seq = 0;
    hdr.flags = 0;
    hdr.payload_len = sizeof(sys);
    hdr.fw_major = HUB_FW_VERSION_MAJOR;
    hdr.fw_minor = HUB_FW_VERSION_MINOR;

    return sendQuestFrame(dev.mac, hdr, reinterpret_cast<const uint8_t *>(&sys));
}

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
) {
    if (devIdx < 0 || devIdx >= MAX_DEVICES || !registry[devIdx].active) {
        return false;
    }
    const RegisteredDevice &dev = registry[devIdx];
    QuestButtonCmdPayload cmd;
    cmd.command = command;
    cmd.r = r;
    cmd.g = g;
    cmd.b = b;
    cmd.anim_mode = animMode;
    cmd.brightness = brightness;
    cmd.param = param;
    cmd.flash_duration_10ms = flashDur10ms;
    cmd.flash_repeats = flashRepeats;
    cmd.flags = flags;
    cmd.reserved = 0;

    QuestFrameHeader hdr;
    hdr.magic = QUEST_WIRE_MAGIC;
    hdr.proto_ver = QUEST_WIRE_PROTO_V2;
    hdr.device_kind = QUEST_DEV_BUTTON_BOX;
    hdr.device_id = dev.box_id;
    hdr.msg_type = QUEST_MSG_DEV_CMD;
    hdr.seq = 0;
    hdr.flags = flags;
    hdr.payload_len = sizeof(cmd);
    hdr.fw_major = HUB_FW_VERSION_MAJOR;
    hdr.fw_minor = HUB_FW_VERSION_MINOR;

    return sendQuestFrame(dev.mac, hdr, reinterpret_cast<const uint8_t *>(&cmd));
}

uint8_t registerV2Device(
    uint8_t preferredId,
    uint8_t kind,
    uint16_t caps,
    uint8_t fwMaj,
    uint8_t fwMin,
    const char *name,
    const uint8_t *mac,
    bool &outIsNew
) {
    outIsNew = false;
    if (isZeroMac(mac)) {
        return INVALID_BOX_ID;
    }

    int idx = findDeviceByMac(mac);
    if (idx != -1) {
        RegisteredDevice &dev = registry[idx];
        bool changed = !dev.active || !dev.isV2Node || dev.device_kind != kind || dev.capabilities != caps;
        dev.active = true;
        dev.isOnline = true;
        dev.isV2Node = true;
        dev.device_kind = kind;
        dev.capabilities = caps;
        dev.fw_major = fwMaj;
        dev.fw_minor = fwMin;
        if (name != nullptr && name[0] != '\0') {
            strncpy(dev.deviceName, name, sizeof(dev.deviceName) - 1);
            dev.deviceName[sizeof(dev.deviceName) - 1] = '\0';
        }
        if (changed) {
            saveDevice(idx);
        }
        return dev.box_id;
    }

    if (!pairingOpen) {
        return INVALID_BOX_ID;
    }

    uint8_t maxPref = (kind == QUEST_DEV_BUTTON_BOX) ? MAX_LEGACY_BUTTON_ID : MAX_DEVICES;
    uint8_t assignedId = preferredId;
    if (assignedId < 1 || assignedId > MAX_DEVICES || isBoxIdActive(assignedId)) {
        assignedId = INVALID_BOX_ID;
        for (uint8_t id = 1; id <= maxPref; id++) {
            if (findDeviceIndex(id) == -1) {
                assignedId = id;
                break;
            }
        }
        if (assignedId == INVALID_BOX_ID) {
            for (uint8_t id = 1; id <= MAX_DEVICES; id++) {
                if (findDeviceIndex(id) == -1 || !isBoxIdActive(id)) {
                    assignedId = id;
                    break;
                }
            }
        }
    }
    if (assignedId == INVALID_BOX_ID) {
        return INVALID_BOX_ID;
    }

    idx = ensureDeviceSlot(assignedId);
    if (idx == -1) {
        return INVALID_BOX_ID;
    }

    RegisteredDevice &dev = registry[idx];
    if (!isZeroMac(dev.mac) && memcmp(dev.mac, mac, 6) != 0) {
        removePeer(dev.mac);
    }
    memcpy(dev.mac, mac, 6);
    dev.active = true;
    dev.isOnline = true;
    dev.isV2Node = true;
    dev.device_kind = kind;
    dev.capabilities = caps;
    dev.fw_major = fwMaj;
    dev.fw_minor = fwMin;
    if (name != nullptr && name[0] != '\0') {
        strncpy(dev.deviceName, name, sizeof(dev.deviceName) - 1);
        dev.deviceName[sizeof(dev.deviceName) - 1] = '\0';
    }
    outIsNew = true;
    saveDevice(idx);
    return assignedId;
}

void sendConfigToBox(int devIdx, bool isPingEcho) {
    if (devIdx < 0 || devIdx >= MAX_DEVICES || !registry[devIdx].active) {
        return;
    }

    RegisteredDevice &dev = registry[devIdx];
    if (dev.isVirtualPhone) {
        if (!dev.locked) {
            dev.soft_locked = false;
        }
        notifyPhoneState(devIdx, false);
        return;
    }
    if (dev.device_kind != QUEST_DEV_BUTTON_BOX) {
        return;
    }
    uint8_t flags = isPingEcho ? PKT_FLAG_PING_ECHO : 0;

    uint8_t cmd = CMD_UNLOCK;
    uint8_t r = dev.r, g = dev.g, b = dev.b;
    uint8_t anim = dev.anim_mode;
    uint8_t param = dev.anim_param;

    if (!dev.locked) {
        dev.soft_locked = false;
    } else if (!dev.soft_locked) {
        cmd = CMD_LOCK;
        r = 255; g = 0; b = 0;
        anim = ANIM_STILL;
        param = 0;
    } else {
        cmd = CMD_LOCK;
    }

    if (dev.isV2Node) {
        sendButtonV2Cmd(devIdx, cmd, r, g, b, anim, dev.brightness, param, 0, 0, flags);
    } else {
        sendPacketToBox(dev.mac, cmd, r, g, b, dev.box_id, anim, dev.brightness, param, 0, 0, flags, 0);
    }
}

static void handleV2EspNowPacket(const EspNowRxItem &item) {
    QuestFrameHeader hdr;
    memcpy(&hdr, item.raw, sizeof(hdr));
    if (sizeof(QuestFrameHeader) + hdr.payload_len > item.packetLen) {
        return;
    }
    const uint8_t *payload = item.raw + sizeof(QuestFrameHeader);
    uint32_t now = millis();

    if (hdr.msg_type == QUEST_MSG_DISCOVER_REQ || hdr.msg_type == QUEST_MSG_ANNOUNCE) {
        uint16_t caps = 0;
        char nameBuf[17] = {0};
        if (hdr.payload_len >= sizeof(QuestDiscoverReqPayload)) {
            QuestDiscoverReqPayload req;
            memcpy(&req, payload, sizeof(req));
            caps = req.capabilities;
            memcpy(nameBuf, req.name, 16);
            nameBuf[16] = '\0';
        }
        bool isNew = false;
        uint8_t id = registerV2Device(
            hdr.device_id, hdr.device_kind, caps, hdr.fw_major, hdr.fw_minor, nameBuf, item.mac, isNew
        );
        if (id == INVALID_BOX_ID) {
            return;
        }
        int idx = findDeviceIndex(id);
        if (idx == -1) {
            return;
        }
        RegisteredDevice &dev = registry[idx];
        bool reconnected = !dev.isOnline || dev.lastSeenMs == 0 || ((uint32_t)(now - dev.lastSeenMs) > RECONNECT_SILENCE_MS);
        dev.isOnline = true;
        dev.lastSeenMs = (now == 0) ? 1 : now;

        if (hdr.msg_type == QUEST_MSG_DISCOVER_REQ) {
            QuestDiscoverAckPayload ack;
            ack.channel = getActiveChannel();
            ack.assigned_id = id;
            ack.network_id = getHubNetworkId();

            QuestFrameHeader ackHdr;
            ackHdr.magic = QUEST_WIRE_MAGIC;
            ackHdr.proto_ver = QUEST_WIRE_PROTO_V2;
            ackHdr.device_kind = dev.device_kind;
            ackHdr.device_id = id;
            ackHdr.msg_type = QUEST_MSG_DISCOVER_ACK;
            ackHdr.seq = 0;
            ackHdr.flags = 0;
            ackHdr.payload_len = sizeof(ack);
            ackHdr.fw_major = HUB_FW_VERSION_MAJOR;
            ackHdr.fw_minor = HUB_FW_VERSION_MINOR;
            sendQuestFrame(item.mac, ackHdr, reinterpret_cast<const uint8_t *>(&ack));

            broadcastPrintf("DEV_JOIN:%u:%u:%u.%u:%04X:%s",
                            id, dev.device_kind, dev.fw_major, dev.fw_minor, dev.capabilities, dev.deviceName);
        } else if (reconnected || isNew) {
            broadcastPrintf("DEV_ONLINE:%u:%u:%u.%u:%04X:%s",
                            id, dev.device_kind, dev.fw_major, dev.fw_minor, dev.capabilities, dev.deviceName);
        }

        if (dev.device_kind == QUEST_DEV_BUTTON_BOX) {
            if (isNew || reconnected || hdr.msg_type == QUEST_MSG_DISCOVER_REQ) {
                broadcastPrintf("BOX_ID:%u:STATUS:%s", id, dev.locked ? "LOCKED" : "IDLE");
                broadcastPrintf("BOX_ID:%u:CONNECTED", id);
                broadcastPrintf("BOX_ID:%u:FW:%u.%u", id, dev.fw_major, dev.fw_minor);
                dev.fwReported = true;
            }
            sendConfigToBox(idx, true);
        }
        return;
    }

    int idx = findDeviceByMac(item.mac);
    if (idx == -1) {
        return;
    }
    RegisteredDevice &dev = registry[idx];
    dev.isOnline = true;
    dev.lastSeenMs = (now == 0) ? 1 : now;

    if (hdr.msg_type == QUEST_MSG_DEV_EVENT || hdr.msg_type == QUEST_MSG_DEV_STATE) {
        if (hdr.msg_type == QUEST_MSG_DEV_EVENT && dev.hasEventSeq &&
            hdr.seq == dev.lastEventSeq &&
            (uint32_t)(now - dev.lastEventMs) < EVENT_DEDUP_WINDOW_MS) {
            return;
        }
        if (hdr.msg_type == QUEST_MSG_DEV_EVENT) {
            dev.hasEventSeq = true;
            dev.lastEventSeq = hdr.seq;
            dev.lastEventMs = now;
        }

        char hexBuf[QUEST_MAX_PAYLOAD_LEN * 2 + 1];
        static const char HEX_DIGITS[] = "0123456789ABCDEF";
        for (uint8_t i = 0; i < hdr.payload_len; i++) {
            hexBuf[i * 2] = HEX_DIGITS[(payload[i] >> 4) & 0x0F];
            hexBuf[i * 2 + 1] = HEX_DIGITS[payload[i] & 0x0F];
        }
        hexBuf[hdr.payload_len * 2] = '\0';
        broadcastPrintf("QL_RX:%u:%u:%02X:%02X:%s",
                        dev.box_id, dev.device_kind, hdr.msg_type, hdr.flags, hexBuf);

        // Legacy BOX_ID:* bridge for Button Box events
        if (dev.device_kind == QUEST_DEV_BUTTON_BOX &&
            hdr.msg_type == QUEST_MSG_DEV_EVENT &&
            hdr.payload_len >= sizeof(QuestButtonEventPayload)) {
            QuestButtonEventPayload evt;
            memcpy(&evt, payload, sizeof(evt));
            if (evt.status == BTN_STATUS_RELEASED) {
                broadcastPrintf("BOX_ID:%u:EVENT:RELEASED", dev.box_id);
            } else if (evt.status == BTN_STATUS_LONG_PRESS) {
                broadcastPrintf("BOX_ID:%u:EVENT:LONG_PRESS", dev.box_id);
            } else {
                const char *statusStr = "IDLE";
                if (dev.locked || evt.status == BTN_STATUS_LOCKED_ATTEMPT) {
                    statusStr = "LOCKED";
                } else if (evt.status == BTN_STATUS_PRESSED) {
                    statusStr = "PRESSED";
                }
                broadcastPrintf("BOX_ID:%u:STATUS:%s", dev.box_id, statusStr);
                sendConfigToBox(idx, false);
            }
        }
    }
}

void handleEspNowPacket(const EspNowRxItem &item) {
    if (item.packetLen >= sizeof(QuestFrameHeader) &&
        item.raw[0] == QUEST_WIRE_MAGIC &&
        item.raw[1] == QUEST_WIRE_PROTO_V2) {
        handleV2EspNowPacket(item);
        return;
    }

    // Legacy v1 Button Box fallback (2B/6B button_box_packet_t)
    button_box_packet_t legacyPkt;
    memset(&legacyPkt, 0, sizeof(legacyPkt));
    size_t copyLen = (item.packetLen < sizeof(legacyPkt)) ? item.packetLen : sizeof(legacyPkt);
    memcpy(&legacyPkt, item.raw, copyLen);

    uint8_t assigned_id = registerDevice(legacyPkt.box_id, item.mac);
    if (assigned_id == INVALID_BOX_ID) {
        return;
    }

    int idx = findDeviceIndex(assigned_id);
    if (idx == -1) {
        return;
    }

    RegisteredDevice &dev = registry[idx];
    uint32_t now = millis();
    bool isNewConnection =
        (dev.lastSeenMs == 0) || !dev.isOnline || ((uint32_t)(now - dev.lastSeenMs) > RECONNECT_SILENCE_MS);
    dev.isOnline = true;
    dev.lastSeenMs = (now == 0) ? 1 : now;

    bool isV2Packet = (item.packetLen >= sizeof(button_box_packet_t));
    bool fwChanged = false;
    if (isV2Packet) {
        fwChanged = (legacyPkt.fw_major != dev.fw_major) || (legacyPkt.fw_minor != dev.fw_minor);
        dev.fw_major = legacyPkt.fw_major;
        dev.fw_minor = legacyPkt.fw_minor;
    }

    if (legacyPkt.status == BTN_STATUS_ANNOUNCE) {
        if (isNewConnection) {
            broadcastPrintf("BOX_ID:%u:STATUS:%s", assigned_id, dev.locked ? "LOCKED" : "IDLE");
            broadcastPrintf("BOX_ID:%u:CONNECTED", assigned_id);
            broadcastPrintf("SYSTEM_MSG:[CONNECTED] Box ID:%u online", assigned_id);
        }
        if (isV2Packet && dev.fw_major > 0 && (isNewConnection || fwChanged || !dev.fwReported)) {
            dev.fwReported = true;
            broadcastPrintf("BOX_ID:%u:FW:%u.%u", assigned_id, dev.fw_major, dev.fw_minor);
        }
        sendConfigToBox(idx, true);
        return;
    }

    if (isV2Packet && dev.fw_major >= 2) {
        if (dev.hasEventSeq &&
            legacyPkt.seq == dev.lastEventSeq &&
            (uint32_t)(now - dev.lastEventMs) < EVENT_DEDUP_WINDOW_MS) {
            return;
        }
        dev.hasEventSeq = true;
        dev.lastEventSeq = legacyPkt.seq;
        dev.lastEventMs = now;
    }

    if (isNewConnection) {
        broadcastPrintf("BOX_ID:%u:CONNECTED", assigned_id);
        broadcastPrintf("SYSTEM_MSG:[CONNECTED] Box ID:%u online", assigned_id);
    }
    if (isV2Packet && dev.fw_major > 0 && (isNewConnection || fwChanged || !dev.fwReported)) {
        dev.fwReported = true;
        broadcastPrintf("BOX_ID:%u:FW:%u.%u", assigned_id, dev.fw_major, dev.fw_minor);
    }

    if (legacyPkt.status == BTN_STATUS_RELEASED) {
        broadcastPrintf("BOX_ID:%u:EVENT:RELEASED", assigned_id);
        return;
    }

    if (legacyPkt.status == BTN_STATUS_LONG_PRESS) {
        broadcastPrintf("BOX_ID:%u:EVENT:LONG_PRESS", assigned_id);
        return;
    }

    const char *statusStr = "IDLE";
    if (dev.locked || legacyPkt.status == BTN_STATUS_LOCKED_ATTEMPT) {
        statusStr = "LOCKED";
    } else if (legacyPkt.status == BTN_STATUS_PRESSED) {
        statusStr = "PRESSED";
    }
    broadcastPrintf("BOX_ID:%u:STATUS:%s", assigned_id, statusStr);
    sendConfigToBox(idx, false);
}

void pollDevicePresence() {
    uint32_t now = millis();
    for (int i = 0; i < MAX_DEVICES; i++) {
        RegisteredDevice &dev = registry[i];
        if (!dev.active) {
            continue;
        }
        if (dev.isVirtualPhone) {
            if (!dev.isOnline && dev.phoneDisconnectMs != 0 &&
                (uint32_t)(now - dev.phoneDisconnectMs) >= PHONE_RECLAIM_TIMEOUT_MS) {
                uint8_t id = dev.box_id;
                resetSlot(i);
                broadcastPrintf("BOX_ID:%u:STATUS:UNREGISTERED", id);
            }
            continue;
        }
        if (!dev.isOnline || dev.lastSeenMs == 0) {
            continue;
        }
        if ((uint32_t)(now - dev.lastSeenMs) > BOX_OFFLINE_TIMEOUT_MS) {
            dev.isOnline = false;
            broadcastPrintf("BOX_ID:%u:DISCONNECTED", dev.box_id);
            broadcastPrintf("SYSTEM_MSG:[DISCONNECTED] Box ID:%u offline", dev.box_id);
        }
    }
}
