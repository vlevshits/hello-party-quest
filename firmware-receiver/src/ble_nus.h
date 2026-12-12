#ifndef BLE_NUS_H
#define BLE_NUS_H

#include "main.h"
#include <stddef.h>

void initBLE();
void stopBLE();
bool isBleConnected();

// Pop next newline-terminated command received via BLE NUS RX characteristic
bool dequeueBleCommand(CmdLineItem &outCmd);

// Non-blocking enqueue of an outgoing line (without trailing '\n') for BLE NUS TX notify
void enqueueBleTx(const char *msg, size_t len);

// Drain queued BLE TX notifications (>= 4 ms pacing) and manage disconnect re-advertising
void drainBleTxQueue();

#endif // BLE_NUS_H
