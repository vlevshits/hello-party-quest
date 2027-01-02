#ifndef QUEST_OTA_H
#define QUEST_OTA_H

#include <stddef.h>
#include <stdint.h>

struct QuestOtaConfig {
    const char *apSsid = nullptr;
    const char *pageTitle = "Quest Hub Device OTA";
    const char *metaLine = "Firmware Update";
    const char *accentColorHex = "#3b82f6";
    const char *rebootButtonLabel = "Reboot Device";
    uint8_t apChannel = 6;
    uint32_t idleTimeoutMs = 300000UL;
    bool feedWatchdog = false;
    void (*onBeforeStart)() = nullptr;
    void (*onProgress)(int pct) = nullptr; // -1 = idle spinner, 0..100 = upload %
    void (*onResult)(bool ok) = nullptr;
    bool (*shouldExit)() = nullptr;
    void (*onLog)(const char *msg) = nullptr;
};

void questOtaFormatMacSsid(char *out, size_t len, const char *prefix);
bool questOtaIsPendingVerify();
bool questOtaConfirmBootValid();
void questOtaEnterMode(const QuestOtaConfig &cfg);

#endif // QUEST_OTA_H
