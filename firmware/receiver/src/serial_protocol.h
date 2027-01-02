#ifndef SERIAL_PROTOCOL_H
#define SERIAL_PROTOCOL_H

#include "main.h"

void broadcastOutput(const char *msg);
void broadcastOutput(const String &msg);
void broadcastPrintf(const char *format, ...);

void handleSerialInput();
void processCommand(const char *rawCmd, bool fromBle = false);
void processCommand(const String &cmd, bool fromBle = false);

// Shared token parser helpers (used by serial_commands_scene.cpp & serial_commands_admin.cpp)
bool parseValidBoxId(const String &token, uint8_t &outId);
bool parseLongToken(const String &token, long &outVal);
bool parseUintClamped(const String &token, long minVal, long maxVal, uint8_t &outVal);
bool parseRgbTuple(const String &rgbStr, uint8_t &r, uint8_t &g, uint8_t &b);
bool parseLockToken(String lockStr);

bool handleSceneCommand(const String &cmd);
bool handleAdminCommand(const String &cmd, bool fromBle);
bool handleV2Command(const String &cmd);

void emitHubRadioStatus();

#endif // SERIAL_PROTOCOL_H
