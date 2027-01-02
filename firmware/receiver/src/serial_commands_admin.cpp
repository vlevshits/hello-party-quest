#include "serial_protocol.h"
#include "device_registry.h"
#include "phone_ap.h"

bool handleAdminCommand(const String &cmd, bool fromBle) {
    if (cmd.startsWith("UNREGISTER:")) {
        int colon = cmd.indexOf(':');
        if (colon != -1) {
            uint8_t box_id = 0;
            if (!parseValidBoxId(cmd.substring(colon + 1), box_id)) {
                return true;
            }
            int idx = findDeviceIndex(box_id);
            if (idx != -1 && registry[idx].active && registry[idx].isV2Node && !registry[idx].isVirtualPhone) {
                sendSysCmdToDevice(idx, QUEST_SYS_UNPAIR);
            }
            if (unregisterDevice(box_id)) {
                broadcastPrintf("BOX_ID:%u:STATUS:UNREGISTERED", box_id);
                broadcastPrintf("SYSTEM_MSG:Unregistered Box ID %u", box_id);
            }
        }
        return true;
    }

    if (cmd == "LIST_DEVICES") {
        broadcastPrintf("SYSTEM_MSG:HUB_FW:%u.%u", HUB_FW_VERSION_MAJOR, HUB_FW_VERSION_MINOR);
        emitHubRadioStatus();
        int reported = 0;
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (registry[i].active) {
                const RegisteredDevice &dev = registry[i];
                broadcastPrintf("DEV_INFO:%u:%u:%u:%u.%u:%04X:%s",
                                dev.box_id,
                                dev.device_kind,
                                dev.isOnline ? 1 : 0,
                                dev.fw_major,
                                dev.fw_minor,
                                dev.capabilities,
                                dev.isVirtualPhone ? dev.displayName : dev.deviceName);
                if (isButtonBoxSlot(dev)) {
                    broadcastBoxState(dev);
                }
                reported++;
            }
        }
        if (reported == 0) {
            broadcastOutput("SYSTEM_MSG:No active devices in registry.");
        }
        return true;
    }

    if (cmd == "RESET_ALL" || cmd == "CLEAR_DEVICES") {
        resetAllDevices();
        return true;
    }

    if (cmd == "SLEEP_ALL") {
        for (int i = 0; i < MAX_DEVICES; i++) {
            if (registry[i].active && !registry[i].isVirtualPhone) {
                RegisteredDevice &dev = registry[i];
                if (dev.isV2Node) {
                    if ((dev.capabilities & QUEST_CAP_DEEP_SLEEP) != 0) {
                        sendSysCmdToDevice(i, QUEST_SYS_SLEEP);
                    }
                } else {
                    sendPacketToBox(dev.mac, CMD_SLEEP, dev.r, dev.g, dev.b, dev.box_id, dev.anim_mode);
                }
            }
        }
        broadcastOutput("SYSTEM_MSG:SLEEP_ALL_SENT");
        return true;
    }

    if (cmd.startsWith("SLEEP:")) {
        int colon = cmd.indexOf(':');
        uint8_t box_id = 0;
        if (colon != -1 && parseValidBoxId(cmd.substring(colon + 1), box_id)) {
            int idx = findDeviceIndex(box_id);
            if (idx != -1 && registry[idx].active && !registry[idx].isVirtualPhone) {
                RegisteredDevice &dev = registry[idx];
                if (dev.isV2Node) {
                    sendSysCmdToDevice(idx, QUEST_SYS_SLEEP);
                } else {
                    sendPacketToBox(dev.mac, CMD_SLEEP, dev.r, dev.g, dev.b, dev.box_id, dev.anim_mode);
                }
                broadcastPrintf("SYSTEM_MSG:SLEEP_SENT:%u", box_id);
            }
        }
        return true;
    }

    if (cmd.startsWith("SET_SLEEP_TIMEOUT:")) {
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        if (c1 != -1 && c2 == -1) {
            uint8_t minVal = 0;
            if (parseUintClamped(cmd.substring(c1 + 1), 0, 255, minVal)) {
                for (int i = 0; i < MAX_DEVICES; i++) {
                    if (registry[i].active && !registry[i].isVirtualPhone) {
                        RegisteredDevice &dev = registry[i];
                        dev.sleep_timeout_min = minVal;
                        if (dev.isV2Node) {
                            if ((dev.capabilities & QUEST_CAP_DEEP_SLEEP) != 0) {
                                sendSysCmdToDevice(i, QUEST_SYS_SET_SLEEP, minVal);
                            }
                        } else {
                            sendPacketToBox(dev.mac, CMD_SET_SLEEP, dev.r, dev.g, dev.b,
                                            dev.box_id, dev.anim_mode, dev.brightness,
                                            dev.anim_param, 0, minVal, 0, 0);
                        }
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
                    if (dev.active && !dev.isVirtualPhone) {
                        if (dev.isV2Node) {
                            sendSysCmdToDevice(idx, QUEST_SYS_SET_SLEEP, minVal);
                        } else {
                            sendPacketToBox(dev.mac, CMD_SET_SLEEP, dev.r, dev.g, dev.b,
                                            dev.box_id, dev.anim_mode, dev.brightness,
                                            dev.anim_param, 0, minVal, 0, 0);
                        }
                    }
                    broadcastPrintf("SYSTEM_MSG:SLEEP_TIMEOUT:%u:%u", box_id, minVal);
                }
            }
        }
        return true;
    }

    if (cmd.startsWith("ENTER_OTA:")) {
        int colon = cmd.indexOf(':');
        uint8_t box_id = 0;
        if (colon != -1 && parseValidBoxId(cmd.substring(colon + 1), box_id)) {
            int idx = findDeviceIndex(box_id);
            if (idx != -1 && registry[idx].active && !registry[idx].isVirtualPhone) {
                RegisteredDevice &dev = registry[idx];
                if (dev.isV2Node) {
                    sendSysCmdToDevice(idx, QUEST_SYS_ENTER_OTA);
                } else {
                    sendPacketToBox(dev.mac, CMD_ENTER_OTA, dev.r, dev.g, dev.b, dev.box_id, dev.anim_mode);
                }
                broadcastPrintf("SYSTEM_MSG:ENTER_OTA_SENT:%u", box_id);
            }
        }
        return true;
    }

    if (cmd == "ENTER_HUB_OTA") {
        hubOtaRequested = true;
        return true;
    }

    if (cmd == "PHONE_AP:OFF") {
        stopPhoneAp();
        return true;
    }

    if (cmd == "PHONE_AP:STATUS") {
        emitPhoneApStatus();
        return true;
    }

    if (cmd.startsWith("SET_LANG:")) {
        String lang = cmd.substring(9);
        lang.trim();
        setPhoneApLang(lang.c_str());
        return true;
    }

    if (cmd.startsWith("PHONE_AP:ON:")) {
        if (fromBle) {
            broadcastOutput("SYSTEM_MSG:PHONE_AP:ERROR:USB_SERIAL_REQUIRED");
            return true;
        }
        String tail = cmd.substring(12);
        int colon = tail.indexOf(':');
        if (colon == -1) {
            broadcastOutput("SYSTEM_MSG:PHONE_AP:ERROR:INVALID_PARAMS");
            return true;
        }
        String ssid = tail.substring(0, colon);
        String pass = tail.substring(colon + 1);
        startPhoneAp(ssid.c_str(), pass.c_str());
        return true;
    }

    if (cmd.startsWith("SET_NAME:")) {
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        uint8_t box_id = 0;
        if (c1 != -1 && c2 != -1 && parseValidBoxId(cmd.substring(c1 + 1, c2), box_id)) {
            String name = cmd.substring(c2 + 1);
            setVirtualPhoneHostName(box_id, name.c_str());
        }
        return true;
    }

    return false;
}
