#include "serial_protocol.h"
#include "device_registry.h"
#include "phone_ap.h"

bool handleSceneCommand(const String &cmd) {
    if (cmd.startsWith("CONFIG_BOX:")) {
        // CONFIG_BOX:<box_id>:<r>,<g>,<b>:<anim>[:<lock>]
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        int c3 = cmd.indexOf(':', c2 + 1);
        if (c1 != -1 && c2 != -1 && c3 != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(c1 + 1, c2), box_id)) {
                return true;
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
        return true;
    }

    if (cmd.startsWith("CONFIG_ALL:")) {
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
                    if (isButtonBoxSlot(registry[i])) {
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
        return true;
    }

    if (cmd.startsWith("SET_ANIM:")) {
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        if (c1 != -1 && c2 != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(c1 + 1, c2), box_id)) {
                return true;
            }
            uint8_t anim = parseAnimMode(cmd.substring(c2 + 1));
            int idx = findDeviceIndex(box_id);
            if (idx != -1) {
                registry[idx].standby_anim = anim;
                registry[idx].anim_mode = anim;
                saveDevice(idx);
                if (registry[idx].active) {
                    sendConfigToBox(idx);
                }
                broadcastPrintf("BOX_ID:%u:ANIM:%s", box_id, getAnimName(anim));
            }
        }
        return true;
    }

    if (cmd.startsWith("SET_ANIM_ALL:")) {
        int c1 = cmd.indexOf(':');
        uint8_t anim = parseAnimMode(cmd.substring(c1 + 1));
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (isButtonBoxSlot(registry[i])) {
                registry[i].standby_anim = anim;
                registry[i].anim_mode = anim;
                saveDevice(i);
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%u:ANIM:%s", registry[i].box_id, getAnimName(anim));
            }
        }
        return true;
    }

    if (cmd == "PAUSE_ALL") {
        if (!isPaused && !isProbing) {
            saveBackupStates();
            isPaused = true;
        }
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (isButtonBoxSlot(registry[i])) {
                registry[i].locked = true;
                registry[i].soft_locked = true;
                registry[i].r = 60;
                registry[i].g = 45;
                registry[i].b = 10;
                registry[i].anim_mode = ANIM_STILL;
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%u:STATUS:LOCKED", registry[i].box_id);
            }
        }
        broadcastOutput("SYSTEM_MSG:PAUSE_ALL_ACTIVE");
        return true;
    }

    if (cmd == "RESUME_ALL") {
        if (isPaused) {
            restoreBackupStates();
            isPaused = false;
            broadcastOutput("SYSTEM_MSG:RESUME_ALL_COMPLETE");
        } else {
            for (int i = 0; i < MAX_DEVICES; i++) {
                if (isButtonBoxSlot(registry[i])) {
                    registry[i].locked = false;
                    registry[i].soft_locked = false;
                    saveDevice(i);
                    sendConfigToBox(i);
                    broadcastPrintf("BOX_ID:%u:STATUS:IDLE", registry[i].box_id);
                }
            }
            broadcastOutput("SYSTEM_MSG:RESUME_ALL_COMPLETE");
        }
        return true;
    }

    if (cmd.startsWith("STAGE_READY")) {
        uint8_t r = 255, g = 0, b = 0;
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            parseRgbTuple(cmd.substring(colon + 1), r, g, b);
        }
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (isButtonBoxSlot(registry[i])) {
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
        return true;
    }

    if (cmd.startsWith("STAGE_GO")) {
        uint8_t r = 0, g = 255, b = 0;
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            parseRgbTuple(cmd.substring(colon + 1), r, g, b);
        }
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (isButtonBoxSlot(registry[i])) {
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
        return true;
    }

    if (cmd == "RESTORE_STANDBY") {
        restoreStandbyAll();
        return true;
    }

    if (cmd.startsWith("HIGHLIGHT_WINNER:")) {
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        String idToken = (c2 != -1) ? cmd.substring(c1 + 1, c2) : cmd.substring(c1 + 1);
        uint8_t winner_id = 0;
        if (!parseValidBoxId(idToken, winner_id)) {
            return true;
        }
        uint8_t winR = 0, winG = 255, winB = 0;
        if (c2 != -1) {
            parseRgbTuple(cmd.substring(c2 + 1), winR, winG, winB);
        }
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (isButtonBoxSlot(registry[i])) {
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
                    dev.b = 0;
                    dev.anim_mode = ANIM_STILL;
                }
                sendConfigToBox(i);
                broadcastBoxState(dev);
            }
        }
        broadcastPrintf("SYSTEM_MSG:WINNER_HIGHLIGHTED:%u", winner_id);
        return true;
    }

    if (cmd.startsWith("SOLO_ACTIVE:")) {
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        int c3 = cmd.indexOf(':', c2 + 1);
        if (c1 != -1 && c2 != -1 && c3 != -1) {
            uint8_t active_id = 0;
            if (!parseValidBoxId(cmd.substring(c1 + 1, c2), active_id)) {
                return true;
            }
            uint8_t r = 0, g = 0, b = 0;
            if (parseRgbTuple(cmd.substring(c2 + 1, c3), r, g, b)) {
                uint8_t anim = parseAnimMode(cmd.substring(c3 + 1));
                for (int i = 0; i < MAX_DEVICES; i++) {
                    if (isButtonBoxSlot(registry[i])) {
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
        return true;
    }

    if (cmd.startsWith("PROBE:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            uint8_t probe_id = 0;
            if (!parseValidBoxId(cmd.substring(colon + 1), probe_id)) {
                return true;
            }
            if (!isProbing && !isPaused) {
                saveBackupStates();
                isProbing = true;
            }
            for (int i = 0; i < MAX_DEVICES; i++) {
                if (isButtonBoxSlot(registry[i])) {
                    RegisteredDevice &dev = registry[i];
                    if (dev.box_id == probe_id) {
                        dev.locked = false;
                        dev.soft_locked = false;
                        dev.r = 255;
                        dev.g = 255;
                        dev.b = 255;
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
        return true;
    }

    if (cmd == "UNPROBE") {
        if (isProbing) {
            restoreBackupStates();
            isProbing = false;
            broadcastOutput("SYSTEM_MSG:PROBE_RESTORED");
        }
        return true;
    }

    if (cmd.startsWith("SET_COLOR:")) {
        int firstColon = cmd.indexOf(':');
        int secondColon = cmd.indexOf(':', firstColon + 1);
        if (firstColon != -1 && secondColon != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(firstColon + 1, secondColon), box_id)) {
                return true;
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
                    dev.r = r;
                    dev.g = g;
                    dev.b = b;
                    if (animStr.length() > 0) {
                        dev.anim_mode = parseAnimMode(animStr);
                    }
                    if (dev.locked) {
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
        return true;
    }

    if (cmd.startsWith("LOCK:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(colon + 1), box_id)) {
                return true;
            }
            int idx = ensureDeviceSlot(box_id);
            if (idx != -1) {
                registry[idx].locked = true;
                registry[idx].soft_locked = false;
                saveDevice(idx);
                if (registry[idx].active) {
                    sendConfigToBox(idx);
                }
                broadcastPrintf("BOX_ID:%u:STATUS:LOCKED", box_id);
            }
        }
        return true;
    }

    if (cmd == "LOCK_ALL") {
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (isButtonBoxSlot(registry[i])) {
                registry[i].locked = true;
                registry[i].soft_locked = false;
                saveDevice(i);
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%u:STATUS:LOCKED", registry[i].box_id);
            }
        }
        return true;
    }

    if (cmd.startsWith("LOCK_OTHERS:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            uint8_t exceptBoxId = 0;
            if (!parseValidBoxId(cmd.substring(colon + 1), exceptBoxId)) {
                return true;
            }
            for (int i = 0; i < MAX_DEVICES; i++) {
                if (isButtonBoxSlot(registry[i]) && registry[i].box_id != exceptBoxId) {
                    registry[i].locked = true;
                    registry[i].soft_locked = false;
                    saveDevice(i);
                    sendConfigToBox(i);
                    broadcastPrintf("BOX_ID:%u:STATUS:LOCKED", registry[i].box_id);
                }
            }
        }
        return true;
    }

    if (cmd == "UNLOCK_ALL") {
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (isButtonBoxSlot(registry[i])) {
                registry[i].locked = false;
                registry[i].soft_locked = false;
                saveDevice(i);
                sendConfigToBox(i);
                broadcastPrintf("BOX_ID:%u:STATUS:IDLE", registry[i].box_id);
            }
        }
        return true;
    }

    if (cmd.startsWith("UNLOCK:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(colon + 1), box_id)) {
                return true;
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
        return true;
    }

    if (cmd.startsWith("SET_BRIGHTNESS:")) {
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        if (c1 != -1 && c2 == -1) {
            uint8_t brt = 200;
            if (parseUintClamped(cmd.substring(c1 + 1), 1, 255, brt)) {
                for (int i = 0; i < MAX_DEVICES; i++) {
                    if (isButtonBoxSlot(registry[i])) {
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
        return true;
    }

    if (cmd.startsWith("SET_PARAM_ALL:")) {
        int colon = cmd.indexOf(':');
        uint8_t param = 0;
        if (colon != -1 && parseUintClamped(cmd.substring(colon + 1), 0, 255, param)) {
            for (int i = 0; i < MAX_DEVICES; i++) {
                if (isButtonBoxSlot(registry[i])) {
                    registry[i].anim_param = param;
                    sendConfigToBox(i);
                }
            }
            broadcastPrintf("SYSTEM_MSG:PARAM_ALL:%u", param);
        }
        return true;
    }

    if (cmd.startsWith("SET_PARAM:")) {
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
        return true;
    }

    if (cmd.startsWith("FLASH:")) {
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        if (c1 != -1 && c2 != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(c1 + 1, c2), box_id)) {
                return true;
            }
            String rem = cmd.substring(c2 + 1);
            int c3 = rem.indexOf(':');
            String rgbStr = (c3 != -1) ? rem.substring(0, c3) : rem;
            uint8_t r = 0, g = 0, b = 0;
            if (!parseRgbTuple(rgbStr, r, g, b)) {
                return true;
            }
            long durMs = 500;
            uint8_t repeats = 1;
            if (c3 != -1) {
                String tail = rem.substring(c3 + 1);
                int c4 = tail.indexOf(':');
                String durStr = (c4 != -1) ? tail.substring(0, c4) : tail;
                if (durStr.length() > 0 && !parseLongToken(durStr, durMs)) {
                    return true;
                }
                if (c4 != -1) {
                    String repStr = tail.substring(c4 + 1);
                    if (repStr.length() > 0 && !parseUintClamped(repStr, 1, 10, repeats)) {
                        return true;
                    }
                }
            }
            long dur10 = durMs / 10;
            if (dur10 < 1) dur10 = 1;
            if (dur10 > 255) dur10 = 255;

            int idx = findDeviceIndex(box_id);
            if (idx != -1 && isButtonBoxSlot(registry[idx])) {
                RegisteredDevice &dev = registry[idx];
                if (dev.isVirtualPhone) {
                    notifyPhoneFlash(idx, r, g, b, static_cast<uint16_t>(dur10 * 10), repeats);
                } else if (dev.isV2Node) {
                    sendButtonV2Cmd(idx, CMD_FLASH, r, g, b, dev.anim_mode,
                                    dev.brightness, dev.anim_param,
                                    static_cast<uint8_t>(dur10), repeats, 0);
                } else {
                    sendPacketToBox(
                        dev.mac, CMD_FLASH, r, g, b, dev.box_id, dev.anim_mode,
                        dev.brightness, dev.anim_param, static_cast<uint8_t>(dur10), repeats, 0, 0
                    );
                }
            }
        }
        return true;
    }

    return false;
}
