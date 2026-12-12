#include "serial_protocol.h"
#include "ble_nus.h"
#include "device_registry.h"

#include <ctype.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

namespace {
char serialAccumBuf[CMD_LINE_MAX_LEN];
size_t serialAccumLen = 0;
bool serialOverflowing = false;

bool parseValidBoxId(const String &token, uint8_t &outId) {
    String trimmed = token;
    trimmed.trim();
    if (trimmed.length() == 0) {
        return false;
    }
    for (size_t i = 0; i < trimmed.length(); i++) {
        if (!isdigit(static_cast<unsigned char>(trimmed[i]))) {
            return false;
        }
    }
    long val = trimmed.toInt();
    if (val < 1 || val > MAX_DEVICES) {
        return false;
    }
    outId = static_cast<uint8_t>(val);
    return true;
}

uint8_t clampByte(long v) {
    if (v < 0) return 0;
    if (v > 255) return 255;
    return static_cast<uint8_t>(v);
}

bool parseLongToken(const String &token, long &outVal) {
    String trimmed = token;
    trimmed.trim();
    if (trimmed.length() == 0) {
        return false;
    }
    for (size_t i = 0; i < trimmed.length(); i++) {
        if (!isdigit(static_cast<unsigned char>(trimmed[i]))) {
            return false;
        }
    }
    outVal = trimmed.toInt();
    return true;
}

bool parseUintClamped(const String &token, long minVal, long maxVal, uint8_t &outVal) {
    long v = 0;
    if (!parseLongToken(token, v)) {
        return false;
    }
    if (v < minVal) v = minVal;
    if (v > maxVal) v = maxVal;
    outVal = static_cast<uint8_t>(v);
    return true;
}

bool parseRgbTuple(const String &rgbStr, uint8_t &r, uint8_t &g, uint8_t &b) {
    int comma1 = rgbStr.indexOf(',');
    if (comma1 == -1) {
        return false;
    }
    int comma2 = rgbStr.indexOf(',', comma1 + 1);
    if (comma2 == -1) {
        return false;
    }
    r = clampByte(rgbStr.substring(0, comma1).toInt());
    g = clampByte(rgbStr.substring(comma1 + 1, comma2).toInt());
    b = clampByte(rgbStr.substring(comma2 + 1).toInt());
    return true;
}

bool parseLockToken(String lockStr) {
    lockStr.trim();
    lockStr.toUpperCase();
    return (lockStr == "1" || lockStr == "LOCK" || lockStr == "LOCKED" || lockStr == "TRUE");
}
} // namespace

void broadcastOutput(const char *msg) {
    if (msg == nullptr) {
        return;
    }
    Serial.println(msg);
    enqueueBleTx(msg, strlen(msg));
}

void broadcastOutput(const String &msg) {
    Serial.println(msg);
    enqueueBleTx(msg.c_str(), msg.length());
}

void broadcastPrintf(const char *format, ...) {
    char buf[256];
    va_list args;
    va_start(args, format);
    int written = vsnprintf(buf, sizeof(buf), format, args);
    va_end(args);

    if (written <= 0) {
        return;
    }
    size_t len = (static_cast<size_t>(written) < sizeof(buf))
                     ? static_cast<size_t>(written)
                     : (sizeof(buf) - 1);
    while (len > 0 && (buf[len - 1] == '\n' || buf[len - 1] == '\r')) {
        buf[--len] = '\0';
    }
    broadcastOutput(buf);
}

void handleSerialInput() {
    while (Serial.available()) {
        char c = static_cast<char>(Serial.read());
        if (c == '\r') {
            continue;
        }
        if (c == '\n') {
            if (serialOverflowing) {
                serialOverflowing = false;
                serialAccumLen = 0;
            } else if (serialAccumLen > 0) {
                serialAccumBuf[serialAccumLen] = '\0';
                processCommand(serialAccumBuf);
                serialAccumLen = 0;
            }
        } else {
            if (serialOverflowing) {
                continue;
            }
            if (serialAccumLen < CMD_LINE_MAX_LEN - 1) {
                serialAccumBuf[serialAccumLen++] = c;
            } else {
                // Exceeded 127 chars without '\n': discard line cleanly through next '\n'
                serialOverflowing = true;
                serialAccumLen = 0;
            }
        }
    }
}

void processCommand(const char *rawCmd) {
    if (rawCmd == nullptr || rawCmd[0] == '\0') {
        return;
    }
    processCommand(String(rawCmd));
}

void processCommand(const String &rawInput) {
    String cmd = rawInput;
    cmd.trim();
    if (cmd.length() == 0) {
        return;
    }

    if (cmd.startsWith("CONFIG_BOX:")) {
        // CONFIG_BOX:<box_id>:<r>,<g>,<b>:<anim>[:<lock>]
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        int c3 = cmd.indexOf(':', c2 + 1);
        if (c1 != -1 && c2 != -1 && c3 != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(c1 + 1, c2), box_id)) {
                return;
            }
            String rgbStr = cmd.substring(c2 + 1, c3);
            String rem = cmd.substring(c3 + 1);
            int c4 = rem.indexOf(':');
            String animStr = (c4 != -1) ? rem.substring(0, c4) : rem;
            String lockStr = (c4 != -1) ? rem.substring(c4 + 1) : "";

            uint8_t r = 0, g = 0, b = 0;
            if (parseRgbTuple(rgbStr, r, g, b)) {
                uint8_t anim = parseAnimMode(animStr);
                int idx = ensureDeviceSlot(box_id);
                if (idx != -1) {
                    RegisteredDevice &dev = registry[idx];
                    dev.standby_r = r;
                    dev.standby_g = g;
                    dev.standby_b = b;
                    dev.standby_anim = anim;
                    dev.r = r;
                    dev.g = g;
                    dev.b = b;
                    dev.anim_mode = anim;

                    if (lockStr.length() > 0) {
                        dev.locked = parseLockToken(lockStr);
                    }
                    dev.soft_locked = dev.locked;

                    saveDevice(idx);
                    if (dev.active) {
                        sendConfigToBox(idx);
                    }
                    broadcastPrintf("BOX_ID:%u:COLOR:%u,%u,%u", box_id, r, g, b);
                    broadcastPrintf("BOX_ID:%u:ANIM:%s", box_id, getAnimName(anim));
                    broadcastPrintf("BOX_ID:%u:STATUS:%s", box_id, dev.locked ? "LOCKED" : "IDLE");
                }
            }
        }
    } else if (cmd.startsWith("CONFIG_ALL:")) {
        // CONFIG_ALL:<r>,<g>,<b>:<anim>[:<lock>]
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        if (c1 != -1 && c2 != -1) {
            String rgbStr = cmd.substring(c1 + 1, c2);
            String rem = cmd.substring(c2 + 1);
            int c3 = rem.indexOf(':');
            String animStr = (c3 != -1) ? rem.substring(0, c3) : rem;
            String lockStr = (c3 != -1) ? rem.substring(c3 + 1) : "";

            uint8_t r = 0, g = 0, b = 0;
            if (parseRgbTuple(rgbStr, r, g, b)) {
                uint8_t anim = parseAnimMode(animStr);
                bool hasLock = (lockStr.length() > 0);
                bool shouldLock = hasLock ? parseLockToken(lockStr) : false;

                for (int i = 0; i < MAX_DEVICES; i++) {
                    if (registry[i].active) {
                        RegisteredDevice &dev = registry[i];
                        dev.standby_r = r;
                        dev.standby_g = g;
                        dev.standby_b = b;
                        dev.standby_anim = anim;
                        dev.r = r;
                        dev.g = g;
                        dev.b = b;
                        dev.anim_mode = anim;
                        if (hasLock) {
                            dev.locked = shouldLock;
                        }
                        dev.soft_locked = dev.locked;

                        saveDevice(i);
                        sendConfigToBox(i);
                        broadcastPrintf("BOX_ID:%u:COLOR:%u,%u,%u", dev.box_id, r, g, b);
                        broadcastPrintf("BOX_ID:%u:ANIM:%s", dev.box_id, getAnimName(anim));
                        broadcastPrintf("BOX_ID:%u:STATUS:%s", dev.box_id, dev.locked ? "LOCKED" : "IDLE");
                    }
                }
            }
        }
    } else if (cmd.startsWith("SET_ANIM:")) {
        // SET_ANIM:<box_id>:<anim>
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        if (c1 != -1 && c2 != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(c1 + 1, c2), box_id)) {
                return;
            }
            uint8_t anim = parseAnimMode(cmd.substring(c2 + 1));
            int idx = findDeviceIndex(box_id);
            if (idx != -1) {
                registry[idx].standby_anim = anim;
                registry[idx].anim_mode = anim;
                saveDevice(idx); // Writes standby_* (never overwrites standby RGB with transient RGB)
                if (registry[idx].active) {
                    sendConfigToBox(idx);
                }
                broadcastPrintf("BOX_ID:%u:ANIM:%s", box_id, getAnimName(anim));
            }
        }
    } else if (cmd.startsWith("SET_ANIM_ALL:")) {
        // SET_ANIM_ALL:<anim>
        int c1 = cmd.indexOf(':');
        uint8_t anim = parseAnimMode(cmd.substring(c1 + 1));
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (registry[i].active) {
                registry[i].standby_anim = anim;
                registry[i].anim_mode = anim;
                saveDevice(i);
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%u:ANIM:%s", registry[i].box_id, getAnimName(anim));
            }
        }
    } else if (cmd == "PAUSE_ALL") {
        if (!isPaused && !isProbing) {
            saveBackupStates();
            isPaused = true;
        }
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (registry[i].active) {
                registry[i].locked = true;
                registry[i].soft_locked = true;
                registry[i].r = 60;
                registry[i].g = 45;
                registry[i].b = 10; // Calm standby amber
                registry[i].anim_mode = ANIM_STILL;
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%u:STATUS:LOCKED", registry[i].box_id);
            }
        }
        broadcastOutput("SYSTEM_MSG:PAUSE_ALL_ACTIVE");
    } else if (cmd == "RESUME_ALL") {
        if (isPaused) {
            restoreBackupStates();
            isPaused = false;
            broadcastOutput("SYSTEM_MSG:RESUME_ALL_COMPLETE");
        } else {
            for (int i = 0; i < MAX_DEVICES; i++) {
                if (registry[i].active) {
                    registry[i].locked = false;
                    registry[i].soft_locked = false;
                    saveDevice(i);
                    sendConfigToBox(i);
                    broadcastPrintf("BOX_ID:%u:STATUS:IDLE", registry[i].box_id);
                }
            }
            broadcastOutput("SYSTEM_MSG:RESUME_ALL_COMPLETE");
        }
    } else if (cmd.startsWith("STAGE_READY")) {
        // STAGE_READY[:<r>,<g>,<b>]
        uint8_t r = 255, g = 0, b = 0;
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            parseRgbTuple(cmd.substring(colon + 1), r, g, b);
        }
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (registry[i].active) {
                registry[i].locked = false;
                registry[i].soft_locked = false;
                registry[i].r = r;
                registry[i].g = g;
                registry[i].b = b;
                registry[i].anim_mode = ANIM_PULSE;
                sendConfigToBox(i);
                broadcastBoxState(registry[i]);
            }
        }
        broadcastOutput("SYSTEM_MSG:STAGE_READY_ACTIVE");
    } else if (cmd.startsWith("STAGE_GO")) {
        // STAGE_GO[:<r>,<g>,<b>]
        uint8_t r = 0, g = 255, b = 0;
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            parseRgbTuple(cmd.substring(colon + 1), r, g, b);
        }
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (registry[i].active) {
                registry[i].locked = false;
                registry[i].soft_locked = false;
                registry[i].r = r;
                registry[i].g = g;
                registry[i].b = b;
                registry[i].anim_mode = ANIM_CIRCLE;
                sendConfigToBox(i);
                broadcastBoxState(registry[i]);
            }
        }
        broadcastOutput("SYSTEM_MSG:STAGE_GO_ACTIVE");
    } else if (cmd == "RESTORE_STANDBY") {
        restoreStandbyAll();
    } else if (cmd.startsWith("HIGHLIGHT_WINNER:")) {
        // HIGHLIGHT_WINNER:<box_id>[:<r>,<g>,<b>]
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        String idToken = (c2 != -1) ? cmd.substring(c1 + 1, c2) : cmd.substring(c1 + 1);
        uint8_t winner_id = 0;
        if (!parseValidBoxId(idToken, winner_id)) {
            return;
        }
        uint8_t winR = 0, winG = 255, winB = 0;
        if (c2 != -1) {
            parseRgbTuple(cmd.substring(c2 + 1), winR, winG, winB);
        }
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (registry[i].active) {
                RegisteredDevice &dev = registry[i];
                if (dev.box_id == winner_id) {
                    dev.locked = false;
                    dev.soft_locked = false;
                    dev.r = winR;
                    dev.g = winG;
                    dev.b = winB;
                    dev.anim_mode = ANIM_PULSE;
                } else {
                    dev.locked = true;
                    dev.soft_locked = true;
                    dev.r = 50;
                    dev.g = 0;
                    dev.b = 0; // Dim red loser light via soft-lock
                    dev.anim_mode = ANIM_STILL;
                }
                sendConfigToBox(i);
                broadcastBoxState(dev);
            }
        }
        broadcastPrintf("SYSTEM_MSG:WINNER_HIGHLIGHTED:%u", winner_id);
    } else if (cmd.startsWith("SOLO_ACTIVE:")) {
        // SOLO_ACTIVE:<box_id>:<r>,<g>,<b>:<anim>
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        int c3 = cmd.indexOf(':', c2 + 1);
        if (c1 != -1 && c2 != -1 && c3 != -1) {
            uint8_t active_id = 0;
            if (!parseValidBoxId(cmd.substring(c1 + 1, c2), active_id)) {
                return;
            }
            uint8_t r = 0, g = 0, b = 0;
            if (parseRgbTuple(cmd.substring(c2 + 1, c3), r, g, b)) {
                uint8_t anim = parseAnimMode(cmd.substring(c3 + 1));
                for (int i = 0; i < MAX_DEVICES; i++) {
                    if (registry[i].active) {
                        RegisteredDevice &dev = registry[i];
                        if (dev.box_id == active_id) {
                            dev.locked = false;
                            dev.soft_locked = false;
                            dev.r = r;
                            dev.g = g;
                            dev.b = b;
                            dev.anim_mode = anim;
                        } else {
                            dev.locked = true;
                            dev.soft_locked = true;
                            dev.r = 0;
                            dev.g = 0;
                            dev.b = 0;
                            dev.anim_mode = ANIM_STILL;
                        }
                        sendConfigToBox(i);
                        broadcastBoxState(dev);
                    }
                }
                broadcastPrintf("SYSTEM_MSG:SOLO_ACTIVE:%u", active_id);
            }
        }
    } else if (cmd.startsWith("PROBE:")) {
        // PROBE:<box_id>
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            uint8_t probe_id = 0;
            if (!parseValidBoxId(cmd.substring(colon + 1), probe_id)) {
                return;
            }
            if (!isProbing && !isPaused) {
                saveBackupStates();
                isProbing = true;
            }
            for (int i = 0; i < MAX_DEVICES; i++) {
                if (registry[i].active) {
                    RegisteredDevice &dev = registry[i];
                    if (dev.box_id == probe_id) {
                        dev.locked = false;
                        dev.soft_locked = false;
                        dev.r = 255;
                        dev.g = 255;
                        dev.b = 255; // Pure brilliant white strobe orbit
                        dev.anim_mode = ANIM_CIRCLE;
                    } else {
                        dev.locked = true;
                        dev.soft_locked = true;
                        dev.r = 0;
                        dev.g = 0;
                        dev.b = 0;
                        dev.anim_mode = ANIM_STILL;
                    }
                    sendConfigToBox(i);
                    broadcastBoxState(dev);
                }
            }
            broadcastPrintf("SYSTEM_MSG:PROBE_ACTIVE:%u", probe_id);
        }
    } else if (cmd == "UNPROBE") {
        if (isProbing) {
            restoreBackupStates();
            isProbing = false;
            broadcastOutput("SYSTEM_MSG:PROBE_RESTORED");
        }
    } else if (cmd.startsWith("SET_COLOR:")) {
        // SET_COLOR:<box_id>:<r>,<g>,<b>[:<anim>]
        int firstColon = cmd.indexOf(':');
        int secondColon = cmd.indexOf(':', firstColon + 1);
        if (firstColon != -1 && secondColon != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(firstColon + 1, secondColon), box_id)) {
                return;
            }
            String rem = cmd.substring(secondColon + 1);
            int thirdColon = rem.indexOf(':');
            String rgbStr = (thirdColon != -1) ? rem.substring(0, thirdColon) : rem;
            String animStr = (thirdColon != -1) ? rem.substring(thirdColon + 1) : "";

            uint8_t r = 0, g = 0, b = 0;
            if (parseRgbTuple(rgbStr, r, g, b)) {
                int idx = ensureDeviceSlot(box_id);
                if (idx != -1) {
                    RegisteredDevice &dev = registry[idx];
                    // Transient live color update only: never overwrite standby_* or flash NVS
                    dev.r = r;
                    dev.g = g;
                    dev.b = b;
                    if (animStr.length() > 0) {
                        dev.anim_mode = parseAnimMode(animStr);
                    }
                    if (dev.locked) {
                        // Allow SET_COLOR on a locked box (e.g. Simon sequence playback) to show custom RGB
                        dev.soft_locked = true;
                    }
                    if (dev.active) {
                        sendConfigToBox(idx);
                    }
                    broadcastPrintf("BOX_ID:%u:COLOR:%u,%u,%u", box_id, r, g, b);
                    broadcastPrintf("BOX_ID:%u:ANIM:%s", box_id, getAnimName(dev.anim_mode));
                }
            }
        }
    } else if (cmd.startsWith("LOCK:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(colon + 1), box_id)) {
                return;
            }
            int idx = ensureDeviceSlot(box_id);
            if (idx != -1) {
                registry[idx].locked = true;
                registry[idx].soft_locked = false; // Hard Red Lock
                saveDevice(idx); // Persists standby_*, never transient stage colors
                if (registry[idx].active) {
                    sendConfigToBox(idx);
                }
                broadcastPrintf("BOX_ID:%u:STATUS:LOCKED", box_id);
            }
        }
    } else if (cmd == "LOCK_ALL") {
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (registry[i].active) {
                registry[i].locked = true;
                registry[i].soft_locked = false; // Hard Red Lock
                saveDevice(i);
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%u:STATUS:LOCKED", registry[i].box_id);
            }
        }
    } else if (cmd.startsWith("LOCK_OTHERS:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            uint8_t exceptBoxId = 0;
            if (!parseValidBoxId(cmd.substring(colon + 1), exceptBoxId)) {
                return;
            }
            for (int i = 0; i < MAX_DEVICES; i++) {
                if (registry[i].active && registry[i].box_id != exceptBoxId) {
                    registry[i].locked = true;
                    registry[i].soft_locked = false; // Hard Red Lock
                    saveDevice(i);
                    sendConfigToBox(i);
                    broadcastPrintf("BOX_ID:%u:STATUS:LOCKED", registry[i].box_id);
                }
            }
        }
    } else if (cmd == "UNLOCK_ALL") {
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (registry[i].active) {
                registry[i].locked = false;
                registry[i].soft_locked = false;
                saveDevice(i);
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%u:STATUS:IDLE", registry[i].box_id);
            }
        }
    } else if (cmd.startsWith("UNLOCK:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(colon + 1), box_id)) {
                return;
            }
            int idx = findDeviceIndex(box_id);
            if (idx != -1) {
                registry[idx].locked = false;
                registry[idx].soft_locked = false;
                saveDevice(idx);
                if (registry[idx].active) {
                    sendConfigToBox(idx);
                }
                broadcastPrintf("BOX_ID:%u:STATUS:IDLE", box_id);
            }
        }
    } else if (cmd.startsWith("UNREGISTER:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(colon + 1), box_id)) {
                return;
            }
            if (unregisterDevice(box_id)) {
                broadcastPrintf("BOX_ID:%u:STATUS:UNREGISTERED", box_id);
                broadcastPrintf("SYSTEM_MSG:Unregistered Box ID %u", box_id);
            }
        }
    } else if (cmd == "LIST_DEVICES") {
        broadcastPrintf("SYSTEM_MSG:HUB_FW:%u.%u", HUB_FW_VERSION_MAJOR, HUB_FW_VERSION_MINOR);
        int reported = 0;
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (registry[i].active) {
                broadcastBoxState(registry[i]);
                reported++;
            }
        }
        if (reported == 0) {
            broadcastOutput("SYSTEM_MSG:No active devices in registry.");
        }
    } else if (cmd == "RESET_ALL" || cmd == "CLEAR_DEVICES") {
        resetAllDevices();
    } else if (cmd == "SLEEP_ALL") {
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (registry[i].active) {
                RegisteredDevice &dev = registry[i];
                sendPacketToBox(dev.mac, CMD_SLEEP, dev.r, dev.g, dev.b, dev.box_id, dev.anim_mode);
            }
        }
        broadcastOutput("SYSTEM_MSG:SLEEP_ALL_SENT");
    } else if (cmd.startsWith("SLEEP:")) {
        int colon = cmd.indexOf(':');
        uint8_t box_id = 0;
        if (colon != -1 && parseValidBoxId(cmd.substring(colon + 1), box_id)) {
            int idx = findDeviceIndex(box_id);
            if (idx != -1 && registry[idx].active) {
                RegisteredDevice &dev = registry[idx];
                sendPacketToBox(dev.mac, CMD_SLEEP, dev.r, dev.g, dev.b, dev.box_id, dev.anim_mode);
                broadcastPrintf("SYSTEM_MSG:SLEEP_SENT:%u", box_id);
            }
        }
    } else if (cmd.startsWith("SET_SLEEP_TIMEOUT:")) {
        // SET_SLEEP_TIMEOUT:<min> or SET_SLEEP_TIMEOUT:<box_id>:<min>
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        if (c1 != -1 && c2 == -1) {
            uint8_t minVal = 0;
            if (parseUintClamped(cmd.substring(c1 + 1), 0, 255, minVal)) {
                for (int i = 0; i < MAX_DEVICES; i++) {
                    if (registry[i].active) {
                        RegisteredDevice &dev = registry[i];
                        dev.sleep_timeout_min = minVal;
                        sendPacketToBox(dev.mac, CMD_SET_SLEEP, dev.r, dev.g, dev.b,
                                        dev.box_id, dev.anim_mode, dev.brightness,
                                        dev.anim_param, 0, minVal, 0, 0);
                    }
                }
                broadcastPrintf("SYSTEM_MSG:SLEEP_TIMEOUT_ALL:%u", minVal);
            }
        } else if (c1 != -1 && c2 != -1) {
            uint8_t box_id = 0;
            uint8_t minVal = 0;
            if (parseValidBoxId(cmd.substring(c1 + 1, c2), box_id) &&
                parseUintClamped(cmd.substring(c2 + 1), 0, 255, minVal)) {
                int idx = ensureDeviceSlot(box_id);
                if (idx != -1) {
                    RegisteredDevice &dev = registry[idx];
                    dev.sleep_timeout_min = minVal;
                    if (dev.active) {
                        sendPacketToBox(dev.mac, CMD_SET_SLEEP, dev.r, dev.g, dev.b,
                                        dev.box_id, dev.anim_mode, dev.brightness,
                                        dev.anim_param, 0, minVal, 0, 0);
                    }
                    broadcastPrintf("SYSTEM_MSG:SLEEP_TIMEOUT:%u:%u", box_id, minVal);
                }
            }
        }
    } else if (cmd.startsWith("ENTER_OTA:")) {
        int colon = cmd.indexOf(':');
        uint8_t box_id = 0;
        if (colon != -1 && parseValidBoxId(cmd.substring(colon + 1), box_id)) {
            int idx = findDeviceIndex(box_id);
            if (idx != -1 && registry[idx].active) {
                RegisteredDevice &dev = registry[idx];
                sendPacketToBox(dev.mac, CMD_ENTER_OTA, dev.r, dev.g, dev.b, dev.box_id, dev.anim_mode);
                broadcastPrintf("SYSTEM_MSG:ENTER_OTA_SENT:%u", box_id);
            }
        }
    } else if (cmd == "ENTER_HUB_OTA") {
        hubOtaRequested = true;
    } else if (cmd.startsWith("SET_BRIGHTNESS:")) {
        // SET_BRIGHTNESS:<val> or SET_BRIGHTNESS:<box_id>:<val>
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        if (c1 != -1 && c2 == -1) {
            uint8_t brt = 200;
            if (parseUintClamped(cmd.substring(c1 + 1), 1, 255, brt)) {
                for (int i = 0; i < MAX_DEVICES; i++) {
                    if (registry[i].active) {
                        registry[i].brightness = brt;
                        saveDevice(i);
                        sendConfigToBox(i);
                    }
                }
                broadcastPrintf("SYSTEM_MSG:BRIGHTNESS_ALL:%u", brt);
            }
        } else if (c1 != -1 && c2 != -1) {
            uint8_t box_id = 0;
            uint8_t brt = 200;
            if (parseValidBoxId(cmd.substring(c1 + 1, c2), box_id) &&
                parseUintClamped(cmd.substring(c2 + 1), 1, 255, brt)) {
                int idx = ensureDeviceSlot(box_id);
                if (idx != -1) {
                    registry[idx].brightness = brt;
                    saveDevice(idx);
                    if (registry[idx].active) {
                        sendConfigToBox(idx);
                    }
                    broadcastPrintf("SYSTEM_MSG:BRIGHTNESS:%u:%u", box_id, brt);
                }
            }
        }
    } else if (cmd.startsWith("SET_PARAM_ALL:")) {
        int colon = cmd.indexOf(':');
        uint8_t param = 0;
        if (colon != -1 && parseUintClamped(cmd.substring(colon + 1), 0, 255, param)) {
            for (int i = 0; i < MAX_DEVICES; i++) {
                if (registry[i].active) {
                    registry[i].anim_param = param;
                    sendConfigToBox(i);
                }
            }
            broadcastPrintf("SYSTEM_MSG:PARAM_ALL:%u", param);
        }
    } else if (cmd.startsWith("SET_PARAM:")) {
        // SET_PARAM:<box_id>:<val>
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        uint8_t box_id = 0;
        uint8_t param = 0;
        if (c1 != -1 && c2 != -1 &&
            parseValidBoxId(cmd.substring(c1 + 1, c2), box_id) &&
            parseUintClamped(cmd.substring(c2 + 1), 0, 255, param)) {
            int idx = ensureDeviceSlot(box_id);
            if (idx != -1) {
                registry[idx].anim_param = param;
                if (registry[idx].active) {
                    sendConfigToBox(idx);
                }
                broadcastPrintf("SYSTEM_MSG:PARAM:%u:%u", box_id, param);
            }
        }
    } else if (cmd.startsWith("FLASH:")) {
        // FLASH:<box_id>:<r>,<g>,<b>[:<dur_ms>[:<repeats>]]
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        if (c1 != -1 && c2 != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(c1 + 1, c2), box_id)) {
                return;
            }
            String rem = cmd.substring(c2 + 1);
            int c3 = rem.indexOf(':');
            String rgbStr = (c3 != -1) ? rem.substring(0, c3) : rem;
            uint8_t r = 0, g = 0, b = 0;
            if (!parseRgbTuple(rgbStr, r, g, b)) {
                return;
            }
            long durMs = 500;
            uint8_t repeats = 1;
            if (c3 != -1) {
                String tail = rem.substring(c3 + 1);
                int c4 = tail.indexOf(':');
                String durStr = (c4 != -1) ? tail.substring(0, c4) : tail;
                if (durStr.length() > 0 && !parseLongToken(durStr, durMs)) {
                    return;
                }
                if (c4 != -1) {
                    String repStr = tail.substring(c4 + 1);
                    if (repStr.length() > 0 && !parseUintClamped(repStr, 1, 10, repeats)) {
                        return;
                    }
                }
            }
            long dur10 = durMs / 10;
            if (dur10 < 1) dur10 = 1;
            if (dur10 > 255) dur10 = 255;

            int idx = findDeviceIndex(box_id);
            if (idx != -1 && registry[idx].active) {
                RegisteredDevice &dev = registry[idx];
                sendPacketToBox(
                    dev.mac, CMD_FLASH, r, g, b, dev.box_id, dev.anim_mode,
                    dev.brightness, dev.anim_param, static_cast<uint8_t>(dur10), repeats, 0, 0
                );
            }
        }
    }
}
