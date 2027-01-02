#ifndef QUEST_NODE_H
#define QUEST_NODE_H

#include "quest_wire.h"
#include <stddef.h>
#include <stdint.h>

static constexpr uint32_t QUEST_RTC_CACHE_MAGIC = 0x514C4E32UL; // "QLN2"

struct QuestNodeRtcCache {
    uint32_t magic;
    uint8_t hub_mac[6];
    uint8_t channel;
    uint8_t device_id;
    uint32_t network_id;
    uint8_t seq;
    uint8_t valid;
};

struct QuestNodeConfig {
    QuestDeviceKind deviceKind = QUEST_DEV_UNKNOWN;
    uint16_t capabilities = 0;
    uint8_t fwMajor = 0;
    uint8_t fwMinor = 0;
    const char *deviceName = "QuestDevice";
    uint32_t announceIntervalMs = 5000UL;
    QuestNodeRtcCache *rtcCache = nullptr;

    void (*onConnected)(uint8_t deviceId, uint8_t channel) = nullptr;
    void (*onDisconnected)() = nullptr;
    void (*onDeviceCommand)(const uint8_t *payload, uint8_t len, uint8_t flags) = nullptr;
    void (*onIdentify)() = nullptr;
    void (*onEnterOta)() = nullptr;
    void (*onSleep)() = nullptr;
    void (*onSetSleepTimeout)(uint8_t minutes) = nullptr;
    void (*onTxResult)(bool ok) = nullptr;
};

class QuestNode {
public:
    enum LinkState : uint8_t {
        LINK_UNINITIALIZED = 0,
        LINK_SCANNING      = 1,
        LINK_PAIRED        = 2
    };

    bool begin(const QuestNodeConfig &cfg);
    void update(uint32_t nowMs);

    bool sendAnnounce(uint8_t flags = 0);
    bool sendDeviceEvent(const void *payload, uint8_t len, uint8_t flags = 0);
    bool sendDeviceState(const void *payload, uint8_t len, uint8_t flags = 0);

    void clearPairing();
    void startScan();

    bool isPaired() const { return _state == LINK_PAIRED; }
    bool isConnected() const { return _connected; }
    LinkState linkState() const { return _state; }
    uint8_t deviceId() const { return _deviceId; }
    uint8_t channel() const { return _channel; }
    uint32_t networkId() const { return _networkId; }
    const uint8_t *hubMac() const { return _hubMac; }
    uint8_t nextSeq();

private:
    void loadPairing();
    void savePairing();
    void syncRtcCache();
    void buildScanOrder();
    bool ensurePeer(const uint8_t *mac);
    void removeHubPeer();
    bool sendFrame(const uint8_t *dstMac, uint8_t msgType, uint8_t flags, const void *payload, uint8_t len);
    void sendDiscoverReq();
    void handleRxFrame(const uint8_t *srcMac, const uint8_t *data, uint8_t len);

    QuestNodeConfig _cfg;
    LinkState _state = LINK_UNINITIALIZED;
    bool _connected = false;
    uint8_t _hubMac[6] = {0};
    uint8_t _channel = 0;
    uint8_t _deviceId = 0;
    uint32_t _networkId = 0;
    uint8_t _seq = 0;
    uint8_t _failedTxCount = 0;
    uint32_t _lastAnnounceMs = 0;

    // Non-blocking channel-hopping scanner state
    uint8_t _scanChannels[13] = {0};
    uint8_t _scanCount = 0;
    uint8_t _scanIndex = 0;
    uint32_t _scanStepStartMs = 0;
    uint8_t _scanStepPhase = 0; // 0 = initial TX, 1 = retry sent, 2 = cooldown pause
};

#endif // QUEST_NODE_H
