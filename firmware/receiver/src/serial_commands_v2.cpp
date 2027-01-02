#include "serial_protocol.h"
#include "device_registry.h"
#include "espnow_transport.h"

#include <ctype.h>
#include <stdlib.h>

namespace {
int hexNibble(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

bool decodeHex(const String &hex, uint8_t *out, uint8_t maxLen, uint8_t &outLen) {
    size_t n = hex.length();
    if (n == 0) {
        outLen = 0;
        return true;
    }
    if ((n % 2) != 0 || (n / 2) > maxLen) {
        return false;
    }
    for (size_t i = 0; i < n; i += 2) {
        int hi = hexNibble(hex[i]);
        int lo = hexNibble(hex[i + 1]);
        if (hi < 0 || lo < 0) {
            return false;
        }
        out[i / 2] = static_cast<uint8_t>((hi << 4) | lo);
    }
    outLen = static_cast<uint8_t>(n / 2);
    return true;
}

uint8_t parseSysOp(String token) {
    token.trim();
    token.toUpperCase();
    if (token == "PING" || token == "1") return QUEST_SYS_PING;
    if (token == "IDENTIFY" || token == "2") return QUEST_SYS_IDENTIFY;
    if (token == "ENTER_OTA" || token == "3") return QUEST_SYS_ENTER_OTA;
    if (token == "SLEEP" || token == "4") return QUEST_SYS_SLEEP;
    if (token == "SET_SLEEP" || token == "5") return QUEST_SYS_SET_SLEEP;
    if (token == "UNPAIR" || token == "6") return QUEST_SYS_UNPAIR;
    return 0;
}
} // namespace

void emitHubRadioStatus() {
    char macStr[18];
    getHubMacString(macStr, sizeof(macStr));
    broadcastPrintf("SYSTEM_MSG:HUB_RADIO:CH=%u:MAC=%s:PAIR=%s",
                    getActiveChannel(),
                    macStr,
                    pairingOpen ? "OPEN" : "LOCKED");
}

bool handleV2Command(const String &cmd) {
    if (cmd == "HUB_INFO") {
        broadcastPrintf("SYSTEM_MSG:HUB_FW:%u.%u", HUB_FW_VERSION_MAJOR, HUB_FW_VERSION_MINOR);
        emitHubRadioStatus();
        return true;
    }

    if (cmd.startsWith("SET_CHANNEL:")) {
        uint8_t ch = 0;
        if (parseUintClamped(cmd.substring(12), 1, 11, ch)) {
            if (setActiveChannel(ch, true)) {
                emitHubRadioStatus();
            } else {
                broadcastOutput("SYSTEM_MSG:SET_CHANNEL_FAILED");
            }
        }
        return true;
    }

    if (cmd == "SCAN_CHANNEL") {
        uint8_t best = selectCleanestChannel();
        setActiveChannel(best, true);
        emitHubRadioStatus();
        return true;
    }

    if (cmd == "PAIR_MODE:OPEN") {
        pairingOpen = true;
        emitHubRadioStatus();
        return true;
    }

    if (cmd == "PAIR_MODE:LOCKED") {
        pairingOpen = false;
        emitHubRadioStatus();
        return true;
    }

    // QL_TX:<id>:<msg_type_hex>:<payload_hex>
    if (cmd.startsWith("QL_TX:")) {
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        int c3 = cmd.indexOf(':', c2 + 1);
        if (c1 == -1 || c2 == -1 || c3 == -1) {
            broadcastOutput("SYSTEM_MSG:QL_TX_ERR:INVALID_FORMAT");
            return true;
        }
        uint8_t devId = 0;
        if (!parseValidBoxId(cmd.substring(c1 + 1, c2), devId)) {
            broadcastOutput("SYSTEM_MSG:QL_TX_ERR:INVALID_ID");
            return true;
        }
        String typeStr = cmd.substring(c2 + 1, c3);
        typeStr.trim();
        uint8_t msgType = static_cast<uint8_t>(strtoul(typeStr.c_str(), nullptr, 16));
        String hexPayload = cmd.substring(c3 + 1);
        hexPayload.trim();

        uint8_t payload[QUEST_MAX_PAYLOAD_LEN];
        uint8_t payloadLen = 0;
        if (!decodeHex(hexPayload, payload, QUEST_MAX_PAYLOAD_LEN, payloadLen)) {
            broadcastOutput("SYSTEM_MSG:QL_TX_ERR:INVALID_HEX");
            return true;
        }

        int idx = findDeviceIndex(devId);
        if (idx == -1 || !registry[idx].active || !registry[idx].isV2Node) {
            broadcastPrintf("SYSTEM_MSG:QL_TX_ERR:NOT_V2_DEVICE:%u", devId);
            return true;
        }

        QuestFrameHeader hdr;
        hdr.magic = QUEST_WIRE_MAGIC;
        hdr.proto_ver = QUEST_WIRE_PROTO_V2;
        hdr.device_kind = registry[idx].device_kind;
        hdr.device_id = registry[idx].box_id;
        hdr.msg_type = msgType;
        hdr.seq = 0;
        hdr.flags = 0;
        hdr.payload_len = payloadLen;
        hdr.fw_major = HUB_FW_VERSION_MAJOR;
        hdr.fw_minor = HUB_FW_VERSION_MINOR;

        if (!sendQuestFrame(registry[idx].mac, hdr, payload)) {
            broadcastPrintf("SYSTEM_MSG:QL_TX_ERR:SEND_FAILED:%u", devId);
        }
        return true;
    }

    // QL_SYS:<id>:<sys_op>[:<arg0>[:<arg1>]]
    if (cmd.startsWith("QL_SYS:")) {
        int c1 = cmd.indexOf(':');
        int c2 = cmd.indexOf(':', c1 + 1);
        if (c1 == -1 || c2 == -1) {
            broadcastOutput("SYSTEM_MSG:QL_SYS_ERR:INVALID_FORMAT");
            return true;
        }
        uint8_t devId = 0;
        if (!parseValidBoxId(cmd.substring(c1 + 1, c2), devId)) {
            broadcastOutput("SYSTEM_MSG:QL_SYS_ERR:INVALID_ID");
            return true;
        }
        int c3 = cmd.indexOf(':', c2 + 1);
        String opToken = (c3 != -1) ? cmd.substring(c2 + 1, c3) : cmd.substring(c2 + 1);
        uint8_t sysOp = parseSysOp(opToken);
        if (sysOp == 0) {
            broadcastOutput("SYSTEM_MSG:QL_SYS_ERR:INVALID_OP");
            return true;
        }
        uint8_t arg0 = 0;
        uint16_t arg1 = 0;
        if (c3 != -1) {
            int c4 = cmd.indexOf(':', c3 + 1);
            String a0 = (c4 != -1) ? cmd.substring(c3 + 1, c4) : cmd.substring(c3 + 1);
            parseUintClamped(a0, 0, 255, arg0);
            if (c4 != -1) {
                long v = 0;
                if (parseLongToken(cmd.substring(c4 + 1), v) && v >= 0 && v <= 65535) {
                    arg1 = static_cast<uint16_t>(v);
                }
            }
        }
        int idx = findDeviceIndex(devId);
        if (idx != -1 && sendSysCmdToDevice(idx, sysOp, arg0, arg1)) {
            broadcastPrintf("SYSTEM_MSG:QL_SYS_SENT:%u:%u", devId, sysOp);
        } else {
            broadcastPrintf("SYSTEM_MSG:QL_SYS_ERR:SEND_FAILED:%u", devId);
        }
        return true;
    }

    return false;
}
