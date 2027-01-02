#include "serial_protocol.h"
#include "ble_nus.h"

#include <ctype.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

namespace {
char serialAccumBuf[CMD_LINE_MAX_LEN];
size_t serialAccumLen = 0;
bool serialOverflowing = false;

uint8_t clampByte(long v) {
    if (v < 0) return 0;
    if (v > 255) return 255;
    return static_cast<uint8_t>(v);
}
} // namespace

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
    char buf[280];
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
                processCommand(serialAccumBuf, false);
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

void processCommand(const char *rawCmd, bool fromBle) {
    if (rawCmd == nullptr || rawCmd[0] == '\0') {
        return;
    }
    processCommand(String(rawCmd), fromBle);
}

void processCommand(const String &rawInput, bool fromBle) {
    String cmd = rawInput;
    cmd.trim();
    if (cmd.length() == 0) {
        return;
    }

    if (handleV2Command(cmd)) {
        return;
    }
    if (handleSceneCommand(cmd)) {
        return;
    }
    handleAdminCommand(cmd, fromBle);
}
