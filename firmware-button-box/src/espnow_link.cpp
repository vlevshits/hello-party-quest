#include "espnow_link.h"
#include "led_engine.h"
#include "ota_mode.h"

#include <WiFi.h>
#include <esp_wifi.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <string.h>

namespace {
constexpr size_t ESPNOW_QUEUE_DEPTH = 8;
QueueHandle_t espNowRxQueue = nullptr;
QueueHandle_t espNowTxAckQueue = nullptr;
uint8_t failedPingCount = 0;

bool hasConfigChanged(const receiver_packet_t &packet) {
    if (packet.assigned_id != 0 && packet.assigned_id != boxId) {
        return true;
    }
    if (packet.command >= CMD_SET_COLOR && packet.command <= CMD_SET_CONFIG) {
        if (ledR != packet.r || ledG != packet.g || ledB != packet.b) {
            return true;
        }
        if (packet.anim_mode <= ANIM_MAX && animMode != packet.anim_mode) {
            return true;
        }
        if (packet.brightness != 0 && ledBrightness != packet.brightness) {
            return true;
        }
        if (animParam != packet.param) {
            return true;
        }
        if (packet.command == CMD_LOCK && !isLocked) {
            return true;
        }
        if ((packet.command == CMD_UNLOCK || packet.command == CMD_CONFIRM_SUCCESS) && isLocked) {
            return true;
        }
    }
    return false;
}
} // namespace

void initWiFi() {
    WiFi.mode(WIFI_STA);
    WiFi.disconnect();
    esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE);
    esp_wifi_set_ps(WIFI_PS_NONE);
}

void initESPNow() {
    if (espNowRxQueue == nullptr) {
        espNowRxQueue = xQueueCreate(ESPNOW_QUEUE_DEPTH, sizeof(receiver_packet_t));
    }
    if (espNowTxAckQueue == nullptr) {
        espNowTxAckQueue = xQueueCreate(ESPNOW_QUEUE_DEPTH, sizeof(uint8_t));
    }

    if (esp_now_init() != ESP_OK) {
        Serial.println("Error initializing ESP-NOW");
        return;
    }

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    esp_now_register_send_cb(esp_now_send_cb_t(onDataSent));
    esp_now_register_recv_cb(esp_now_recv_cb_t(onDataRecv));
#else
    esp_now_register_send_cb(onDataSent);
    esp_now_register_recv_cb(onDataRecv);
#endif

    esp_now_peer_info_t peerInfo;
    memset(&peerInfo, 0, sizeof(peerInfo));
    memcpy(peerInfo.peer_addr, receiverMac, 6);
    peerInfo.channel = 1;
    peerInfo.encrypt = false;

    if (esp_now_add_peer(&peerInfo) != ESP_OK) {
        Serial.println("Failed to add receiver peer");
    }
}

void sendStatusEvent(uint8_t status, bool wokeFromGpio) {
    packetSeq++;

    button_box_packet_t packet;
    packet.box_id = boxId;
    packet.status = status;
    packet.seq = packetSeq;
    packet.fw_major = FW_VERSION_MAJOR;
    packet.fw_minor = FW_VERSION_MINOR;
    packet.flags = 0;
    if (isLocked) {
        packet.flags |= UPSTREAM_FLAG_LOCKED;
    }
    if (wokeFromGpio) {
        packet.flags |= UPSTREAM_FLAG_WOKE_GPIO;
    }
    if (isOtaPendingVerify()) {
        packet.flags |= UPSTREAM_FLAG_OTA_PENDING;
    }

    if (status == BTN_STATUS_PRESSED || status == BTN_STATUS_LOCKED_ATTEMPT) {
        expectingResponse = true;
    } else if (status == BTN_STATUS_ANNOUNCE) {
        expectingResponse = false;
    }

    esp_err_t result = esp_now_send(receiverMac, reinterpret_cast<const uint8_t *>(&packet), sizeof(packet));
    if (result != ESP_OK) {
        Serial.printf("ESP-NOW send failed (%d) for status=%u\n", result, status);
        if (status == BTN_STATUS_PRESSED || status == BTN_STATUS_LOCKED_ATTEMPT) {
            enterLedState(STATE_FAILED);
            expectingResponse = false;
        }
    }
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataSent(const esp_now_send_info_t *tx_info, esp_now_send_status_t status) {
    (void)tx_info;
#else
void onDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {
    (void)mac_addr;
#endif
    uint8_t ok = (status == ESP_NOW_SEND_SUCCESS) ? 1 : 0;
    if (espNowTxAckQueue != nullptr) {
        xQueueSend(espNowTxAckQueue, &ok, 0);
    }
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void onDataRecv(const esp_now_recv_info_t *recv_info, const uint8_t *incomingData, int len) {
    const uint8_t *src_mac = (recv_info != nullptr) ? recv_info->src_addr : nullptr;
#else
void onDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len) {
    const uint8_t *src_mac = mac_addr;
#endif
    if (src_mac == nullptr || incomingData == nullptr || len < 6 || espNowRxQueue == nullptr) {
        return;
    }
    if (memcmp(src_mac, receiverMac, 6) != 0) {
        return;
    }

    receiver_packet_t packet;
    memset(&packet, 0, sizeof(packet));
    size_t copyLen = (static_cast<size_t>(len) < sizeof(receiver_packet_t))
                         ? static_cast<size_t>(len)
                         : sizeof(receiver_packet_t);
    memcpy(&packet, incomingData, copyLen);
    xQueueSend(espNowRxQueue, &packet, 0);
}

void processEspNowEvents() {
    uint8_t ok = 0;
    while (espNowTxAckQueue != nullptr && xQueueReceive(espNowTxAckQueue, &ok, 0) == pdTRUE) {
        if (ok != 0) {
            failedPingCount = 0;
            connectionEstablished = true;
        } else {
            if (failedPingCount < 255) {
                failedPingCount++;
            }
            if (failedPingCount >= 3) {
                connectionEstablished = false;
            }
            if (currentLedState == STATE_PRESSED) {
                enterLedState(STATE_FAILED);
                expectingResponse = false;
            }
        }
    }

    receiver_packet_t packet;
    while (espNowRxQueue != nullptr && xQueueReceive(espNowRxQueue, &packet, 0) == pdTRUE) {
        failedPingCount = 0;
        connectionEstablished = true;

        bool isPingEcho = (packet.flags & PKT_FLAG_PING_ECHO) != 0;
        bool changed = hasConfigChanged(packet);
        if (!isPingEcho || changed) {
            lastActivityTime = millis();
        }

        if (packet.assigned_id != 0 && packet.assigned_id != boxId) {
            boxId = packet.assigned_id;
            Serial.printf("SYSTEM: Assigned Box ID: %u\n", boxId);
        }

        bool isPressReply = expectingResponse && !isPingEcho;
        bool suppressFlash = (packet.flags & PKT_FLAG_SUPPRESS_FLASH) != 0;
        bool preserveTransientState = isPingEcho && (expectingResponse || (!changed && currentLedState != STATE_IDLE));

        switch (packet.command) {
            case CMD_SET_COLOR:
            case CMD_SET_CONFIG: {
                ledR = packet.r;
                ledG = packet.g;
                ledB = packet.b;
                if (packet.anim_mode <= ANIM_MAX) {
                    animMode = packet.anim_mode;
                }
                if (packet.brightness != 0) {
                    ledBrightness = packet.brightness;
                }
                animParam = packet.param;

                if (!preserveTransientState &&
                    (currentLedState == STATE_SUCCEEDED ||
                     currentLedState == STATE_LOCKED ||
                     currentLedState == STATE_FAILED ||
                     currentLedState == STATE_PRESSED)) {
                    enterLedState(STATE_IDLE);
                }
                break;
            }
            case CMD_LOCK: {
                ledR = packet.r;
                ledG = packet.g;
                ledB = packet.b;
                if (packet.anim_mode <= ANIM_MAX) {
                    animMode = packet.anim_mode;
                }
                if (packet.brightness != 0) {
                    ledBrightness = packet.brightness;
                }
                animParam = packet.param;

                isLocked = true;
                if (isPressReply && !suppressFlash) {
                    enterLedState(STATE_LOCKED);
                } else if (!preserveTransientState && (currentLedState != STATE_CUSTOM_FLASH || !isPingEcho)) {
                    enterLedState(STATE_IDLE);
                }
                break;
            }
            case CMD_UNLOCK:
            case CMD_CONFIRM_SUCCESS: {
                ledR = packet.r;
                ledG = packet.g;
                ledB = packet.b;
                if (packet.anim_mode <= ANIM_MAX) {
                    animMode = packet.anim_mode;
                }
                if (packet.brightness != 0) {
                    ledBrightness = packet.brightness;
                }
                animParam = packet.param;

                isLocked = false;
                if (isPressReply && !suppressFlash) {
                    enterLedState(STATE_SUCCEEDED);
                } else if (!preserveTransientState && (currentLedState != STATE_CUSTOM_FLASH || !isPingEcho)) {
                    enterLedState(STATE_IDLE);
                }
                break;
            }
            case CMD_FLASH: {
                uint32_t durMs = static_cast<uint32_t>(packet.flash_duration_10ms) * 10UL;
                uint8_t repeats = (packet.flash_repeats > 0) ? packet.flash_repeats : 1;
                triggerCustomFlash(packet.r, packet.g, packet.b, durMs, repeats);
                break;
            }
            case CMD_SLEEP: {
                sleepRequested = true;
                break;
            }
            case CMD_SET_SLEEP: {
                sleepTimeoutMin = packet.flash_repeats;
                lastActivityTime = millis();
                Serial.printf("SYSTEM: Sleep timeout set to %u min\n", sleepTimeoutMin);
                break;
            }
            case CMD_ENTER_OTA: {
                otaRequested = true;
                break;
            }
            default:
                break;
        }

        if (!isPingEcho) {
            expectingResponse = false;
        }
    }
}
