#include "device_registry.h"
#include "phone_ap.h"
#include "serial_protocol.h"

#include <string.h>

namespace {
struct RGBPreset {
    uint8_t r;
    uint8_t g;
    uint8_t b;
};

constexpr RGBPreset VIRTUAL_PHONE_PALETTE[MAX_DEVICES] = {
    {37, 99, 235},   {34, 197, 94},  {245, 158, 11}, {6, 182, 212},  {239, 68, 68},
    {132, 204, 22},  {249, 115, 22}, {244, 244, 245},{59, 130, 246}, {16, 185, 129},
};

bool isSlotActive(uint8_t box_id) {
    int idx = findDeviceIndex(box_id);
    return (idx != -1) && registry[idx].active;
}
} // namespace

void sanitizePhoneNameInto(const char *raw, char *out, size_t outSize) {
    if (out == nullptr || outSize == 0) {
        return;
    }
    out[0] = '\0';
    if (raw == nullptr) {
        return;
    }
    size_t w = 0;
    for (size_t r = 0; raw[r] != '\0' && w + 1 < outSize; r++) {
        unsigned char c = static_cast<unsigned char>(raw[r]);
        if (c < 0x20 || c == ':' || c == 0x7F) {
            continue;
        }
        out[w++] = static_cast<char>(c);
    }
    while (w > 0 && out[w - 1] == ' ') {
        w--;
    }
    out[w] = '\0';
}

int findVirtualPhoneByFd(int wsFd) {
    if (wsFd < 0) {
        return -1;
    }
    for (int i = 0; i < MAX_DEVICES; i++) {
        if (registry[i].active && registry[i].isVirtualPhone && registry[i].phoneWsFd == wsFd) {
            return i;
        }
    }
    return -1;
}

int findVirtualPhoneByToken(const char *token) {
    if (token == nullptr || token[0] == '\0') {
        return -1;
    }
    for (int i = 0; i < MAX_DEVICES; i++) {
        if (registry[i].active && registry[i].isVirtualPhone &&
            strncmp(registry[i].phoneToken, token, sizeof(registry[i].phoneToken) - 1) == 0) {
            return i;
        }
    }
    return -1;
}

uint8_t registerVirtualPhone(const char *token, const char *name, int wsFd, bool &outIsNew) {
    outIsNew = false;
    if (token == nullptr || token[0] == '\0') {
        return INVALID_BOX_ID;
    }

    int existing = findVirtualPhoneByToken(token);
    if (existing != -1) {
        RegisteredDevice &dev = registry[existing];
        if (dev.phoneWsFd >= 0 && dev.phoneWsFd != wsFd) {
            notifyPhoneErrFd(dev.phoneWsFd, "kicked", "Connected from another session");
        }
        dev.phoneWsFd = wsFd;
        dev.isOnline = true;
        dev.phoneDisconnectMs = 0;
        dev.lastSeenMs = millis() == 0 ? 1 : millis();
        if (name != nullptr && name[0] != '\0') {
            sanitizePhoneNameInto(name, dev.displayName, sizeof(dev.displayName));
        }
        broadcastBoxState(dev);
        broadcastPrintf("BOX_ID:%u:CONNECTED", dev.box_id);
        notifyPhoneState(existing, true);
        return dev.box_id;
    }

    uint8_t assigned_id = INVALID_BOX_ID;
    for (uint8_t id = 1; id <= MAX_DEVICES; id++) {
        if (findDeviceIndex(id) == -1) {
            assigned_id = id;
            break;
        }
    }
    if (assigned_id == INVALID_BOX_ID) {
        for (uint8_t id = 1; id <= MAX_DEVICES; id++) {
            if (!isSlotActive(id)) {
                assigned_id = id;
                break;
            }
        }
    }
    if (assigned_id == INVALID_BOX_ID) {
        return INVALID_BOX_ID;
    }

    int idx = ensureDeviceSlot(assigned_id);
    if (idx == -1) {
        return INVALID_BOX_ID;
    }

    RegisteredDevice &dev = registry[idx];
    dev.active = true;
    dev.isOnline = true;
    dev.isVirtualPhone = true;
    dev.phoneWsFd = wsFd;
    dev.phoneDisconnectMs = 0;
    dev.lastSeenMs = millis() == 0 ? 1 : millis();
    dev.locked = false;
    dev.soft_locked = false;
    const RGBPreset &pal = VIRTUAL_PHONE_PALETTE[(assigned_id - 1) % MAX_DEVICES];
    dev.standby_r = pal.r;
    dev.standby_g = pal.g;
    dev.standby_b = pal.b;
    dev.standby_anim = ANIM_BREATHING;
    dev.r = pal.r;
    dev.g = pal.g;
    dev.b = pal.b;
    dev.anim_mode = ANIM_BREATHING;
    dev.brightness = 200;
    dev.anim_param = 0;
    strncpy(dev.phoneToken, token, sizeof(dev.phoneToken) - 1);
    dev.phoneToken[sizeof(dev.phoneToken) - 1] = '\0';
    sanitizePhoneNameInto(name, dev.displayName, sizeof(dev.displayName));

    outIsNew = true;
    broadcastBoxState(dev);
    broadcastPrintf("BOX_ID:%u:CONNECTED", assigned_id);
    notifyPhoneState(idx, true);
    return assigned_id;
}

void handleVirtualPhonePress(int idx) {
    if (idx < 0 || idx >= MAX_DEVICES || !registry[idx].active || !registry[idx].isVirtualPhone) {
        return;
    }
    RegisteredDevice &dev = registry[idx];
    dev.isOnline = true;
    dev.lastSeenMs = millis() == 0 ? 1 : millis();
    if (dev.locked) {
        notifyPhoneLockedFb(idx);
        broadcastPrintf("BOX_ID:%u:STATUS:LOCKED", dev.box_id);
    } else {
        broadcastPrintf("BOX_ID:%u:STATUS:PRESSED", dev.box_id);
    }
}

void handleVirtualPhoneRelease(int idx) {
    if (idx < 0 || idx >= MAX_DEVICES || !registry[idx].active || !registry[idx].isVirtualPhone) {
        return;
    }
    RegisteredDevice &dev = registry[idx];
    dev.lastSeenMs = millis() == 0 ? 1 : millis();
    broadcastPrintf("BOX_ID:%u:EVENT:RELEASED", dev.box_id);
}

void handleVirtualPhoneLongPress(int idx) {
    if (idx < 0 || idx >= MAX_DEVICES || !registry[idx].active || !registry[idx].isVirtualPhone) {
        return;
    }
    RegisteredDevice &dev = registry[idx];
    dev.lastSeenMs = millis() == 0 ? 1 : millis();
    broadcastPrintf("BOX_ID:%u:EVENT:LONG_PRESS", dev.box_id);
}

void handleVirtualPhoneRename(int idx, const char *rawName) {
    if (idx < 0 || idx >= MAX_DEVICES || !registry[idx].active || !registry[idx].isVirtualPhone) {
        return;
    }
    RegisteredDevice &dev = registry[idx];
    sanitizePhoneNameInto(rawName, dev.displayName, sizeof(dev.displayName));
    broadcastPrintf("BOX_ID:%u:NAME:%s", dev.box_id, dev.displayName);
    notifyPhoneState(idx, false);
}

void handleVirtualPhoneDisconnectByFd(int wsFd) {
    int idx = findVirtualPhoneByFd(wsFd);
    if (idx == -1) {
        return;
    }
    RegisteredDevice &dev = registry[idx];
    dev.phoneWsFd = -1;
    dev.isOnline = false;
    dev.phoneDisconnectMs = millis() == 0 ? 1 : millis();
    broadcastPrintf("BOX_ID:%u:DISCONNECTED", dev.box_id);
}

void setVirtualPhoneHostName(uint8_t box_id, const char *rawName) {
    int idx = findDeviceIndex(box_id);
    if (idx == -1 || !registry[idx].active || !registry[idx].isVirtualPhone) {
        return;
    }
    RegisteredDevice &dev = registry[idx];
    sanitizePhoneNameInto(rawName, dev.displayName, sizeof(dev.displayName));
    notifyPhoneState(idx, false);
}
