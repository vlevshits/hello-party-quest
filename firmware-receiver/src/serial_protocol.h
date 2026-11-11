#ifndef SERIAL_PROTOCOL_H
#define SERIAL_PROTOCOL_H

#include "main.h"

void broadcastOutput(const char *msg);
void broadcastOutput(const String &msg);
void broadcastPrintf(const char *format, ...);

void handleSerialInput();
void processCommand(const char *rawCmd);
void processCommand(const String &cmd);

#endif // SERIAL_PROTOCOL_H
