#include "phone_ap.h"
#include "ble_nus.h"
#include "device_registry.h"
#include "phone_ui.h"
#include "serial_protocol.h"

#include <WiFi.h>
#include <esp_http_server.h>
#include <esp_netif.h>
#include <esp_wifi.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

namespace {
constexpr uint8_t PHONE_AP_CHANNEL = 1;
constexpr uint8_t PHONE_AP_MAX_CONN = 8;
constexpr size_t PHONE_RX_QUEUE_DEPTH = 32;
constexpr size_t PHONE_WS_MAX_RX_LEN = 256;
constexpr size_t PHONE_WS_MAX_TX_LEN = 256;
const IPAddress AP_IP(192, 168, 4, 1);
const IPAddress AP_MASK(255, 255, 255, 0);

enum PhoneRxType : uint8_t {
    RX_JOIN = 1,
    RX_NAME = 2,
    RX_PRESS = 3,
    RX_RELEASE = 4,
    RX_LONG = 5,
    RX_DISCONNECT = 6,
};

struct PhoneWsRxItem {
    PhoneRxType type;
    int fd;
    char token[20];
    char name[33];
};

struct PhoneTxJob {
    int fd;
    uint16_t len;
    char json[PHONE_WS_MAX_TX_LEN];
};

bool apActive = false;
char activeSsid[32] = "";
char activePass[33] = "";
char activeLang[4] = "en";
httpd_handle_t phoneHttpd = nullptr;
QueueHandle_t phoneRxQueue = nullptr;

const char *animToJsonStr(uint8_t mode) {
    switch (mode) {
        case ANIM_STILL:      return "still";
        case ANIM_CIRCLE:     return "circle";
        case ANIM_RAINBOW:    return "rainbow";
        case ANIM_SPARKLE:    return "sparkle";
        case ANIM_PULSE:      return "pulse";
        case ANIM_PROGRESS:   return "progress";
        case ANIM_QUADRANTS:  return "quadrants";
        case ANIM_STROBE:     return "strobe";
        case ANIM_CHASE_DUAL: return "chase_dual";
        case ANIM_CONFETTI:   return "confetti";
        default:              return "breathing";
    }
}

void jsonEscapeCopy(const char *src, char *dst, size_t dstSize) {
    if (dst == nullptr || dstSize == 0) {
        return;
    }
    size_t w = 0;
    if (src != nullptr) {
        for (size_t r = 0; src[r] != '\0' && w + 2 < dstSize; r++) {
            char c = src[r];
            if (c == '"' || c == '\\') {
                dst[w++] = '\\';
                dst[w++] = c;
            } else if (static_cast<unsigned char>(c) >= 0x20) {
                dst[w++] = c;
            }
        }
    }
    dst[w] = '\0';
}

bool extractJsonString(const char *json, const char *key, char *out, size_t outSize) {
    if (json == nullptr || key == nullptr || out == nullptr || outSize == 0) {
        return false;
    }
    char pattern[24];
    snprintf(pattern, sizeof(pattern), "\"%s\"", key);
    const char *p = strstr(json, pattern);
    if (p == nullptr) {
        return false;
    }
    p += strlen(pattern);
    while (*p == ' ' || *p == '\t') p++;
    if (*p != ':') {
        return false;
    }
    p++;
    while (*p == ' ' || *p == '\t') p++;
    if (*p != '"') {
        return false;
    }
    p++;
    size_t w = 0;
    while (*p != '\0' && *p != '"' && w + 1 < outSize) {
        if (*p == '\\' && p[1] != '\0') {
            p++;
        }
        out[w++] = *p++;
    }
    out[w] = '\0';
    return true;
}

bool isValidAsciiField(const char *s, size_t minLen, size_t maxLen) {
    if (s == nullptr) {
        return false;
    }
    size_t len = strlen(s);
    if (len < minLen || len > maxLen) {
        return false;
    }
    for (size_t i = 0; i < len; i++) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        if (c < 0x20 || c > 0x7E || c == ':') {
            return false;
        }
    }
    return true;
}

void sendWsWorkCb(void *arg) {
    PhoneTxJob *job = static_cast<PhoneTxJob *>(arg);
    if (job == nullptr) {
        return;
    }
    if (phoneHttpd != nullptr && job->fd >= 0) {
        httpd_ws_frame_t frame;
        memset(&frame, 0, sizeof(frame));
        frame.type = HTTPD_WS_TYPE_TEXT;
        frame.payload = reinterpret_cast<uint8_t *>(job->json);
        frame.len = job->len;
        httpd_ws_send_frame_async(phoneHttpd, job->fd, &frame);
    }
    free(job);
}

void queueWsJson(int fd, const char *json) {
    if (!apActive || phoneHttpd == nullptr || fd < 0 || json == nullptr) {
        return;
    }
    size_t len = strlen(json);
    if (len == 0 || len >= PHONE_WS_MAX_TX_LEN) {
        return;
    }
    PhoneTxJob *job = static_cast<PhoneTxJob *>(malloc(sizeof(PhoneTxJob)));
    if (job == nullptr) {
        return;
    }
    job->fd = fd;
    job->len = static_cast<uint16_t>(len);
    memcpy(job->json, json, len + 1);
    if (httpd_queue_work(phoneHttpd, sendWsWorkCb, job) != ESP_OK) {
        free(job);
    }
}

void closeFdWorkCb(void *arg) {
    int fd = static_cast<int>(reinterpret_cast<intptr_t>(arg));
    if (phoneHttpd != nullptr && fd >= 0) {
        httpd_sess_trigger_close(phoneHttpd, fd);
    }
}

esp_err_t serveRemotePage(httpd_req_t *req) {
    httpd_resp_set_type(req, "text/html; charset=utf-8");
    httpd_resp_set_hdr(req, "Content-Encoding", "gzip");
    httpd_resp_set_hdr(req, "Cache-Control", "no-store");
    return httpd_resp_send(
        req,
        reinterpret_cast<const char *>(PHONE_UI_HTML_GZ),
        static_cast<ssize_t>(PHONE_UI_HTML_GZ_LEN)
    );
}

esp_err_t serveCaptiveRedirect(httpd_req_t *req) {
    httpd_resp_set_status(req, "302 Found");
    httpd_resp_set_hdr(req, "Location", "http://192.168.4.1/");
    httpd_resp_set_hdr(req, "Cache-Control", "no-store");
    return httpd_resp_send(req, nullptr, 0);
}

esp_err_t handleNotFound(httpd_req_t *req, httpd_err_code_t err) {
    (void)err;
    return serveCaptiveRedirect(req);
}

void onWsClientClose(httpd_handle_t hd, int sockfd) {
    (void)hd;
    if (phoneRxQueue != nullptr) {
        PhoneWsRxItem item;
        memset(&item, 0, sizeof(item));
        item.type = RX_DISCONNECT;
        item.fd = sockfd;
        xQueueSend(phoneRxQueue, &item, 0);
    }
}

esp_err_t handleWsRequest(httpd_req_t *req) {
    if (req->method == HTTP_GET) {
        return ESP_OK;
    }

    httpd_ws_frame_t ws_pkt;
    memset(&ws_pkt, 0, sizeof(ws_pkt));
    ws_pkt.type = HTTPD_WS_TYPE_TEXT;
    esp_err_t ret = httpd_ws_recv_frame(req, &ws_pkt, 0);
    if (ret != ESP_OK) {
        return ret;
    }
    if (ws_pkt.len == 0 || ws_pkt.len >= PHONE_WS_MAX_RX_LEN) {
        return ESP_OK;
    }

    char buf[PHONE_WS_MAX_RX_LEN];
    ws_pkt.payload = reinterpret_cast<uint8_t *>(buf);
    ret = httpd_ws_recv_frame(req, &ws_pkt, ws_pkt.len);
    if (ret != ESP_OK) {
        return ret;
    }
    buf[ws_pkt.len] = '\0';

    if (ws_pkt.type != HTTPD_WS_TYPE_TEXT) {
        return ESP_OK;
    }

    char msgType[16] = "";
    if (!extractJsonString(buf, "t", msgType, sizeof(msgType))) {
        return ESP_OK;
    }

    if (strcmp(msgType, "ping") == 0) {
        static const char PONG_JSON[] = "{\"t\":\"pong\"}";
        httpd_ws_frame_t out;
        memset(&out, 0, sizeof(out));
        out.type = HTTPD_WS_TYPE_TEXT;
        out.payload = reinterpret_cast<uint8_t *>(const_cast<char *>(PONG_JSON));
        out.len = sizeof(PONG_JSON) - 1;
        httpd_ws_send_frame(req, &out);
        return ESP_OK;
    }

    if (phoneRxQueue == nullptr) {
        return ESP_OK;
    }

    PhoneWsRxItem item;
    memset(&item, 0, sizeof(item));
    item.fd = httpd_req_to_sockfd(req);

    if (strcmp(msgType, "join") == 0) {
        item.type = RX_JOIN;
        extractJsonString(buf, "tok", item.token, sizeof(item.token));
        extractJsonString(buf, "name", item.name, sizeof(item.name));
    } else if (strcmp(msgType, "name") == 0) {
        item.type = RX_NAME;
        extractJsonString(buf, "v", item.name, sizeof(item.name));
    } else if (strcmp(msgType, "press") == 0) {
        item.type = RX_PRESS;
    } else if (strcmp(msgType, "release") == 0) {
        item.type = RX_RELEASE;
    } else if (strcmp(msgType, "long") == 0) {
        item.type = RX_LONG;
    } else {
        return ESP_OK;
    }

    xQueueSend(phoneRxQueue, &item, 0);
    return ESP_OK;
}

void restoreCustomStaMacAndChannel() {
    uint8_t customMac[6] = {0xDE, 0xAD, 0xBE, 0xEF, 0x32, 0x01};
    esp_wifi_set_mac(WIFI_IF_STA, customMac);
    esp_wifi_set_channel(PHONE_AP_CHANNEL, WIFI_SECOND_CHAN_NONE);
}

void registerHttpHandlers(httpd_handle_t server) {
    static const httpd_uri_t rootUri = {
        .uri = "/", .method = HTTP_GET, .handler = serveRemotePage, .user_ctx = nullptr, .is_websocket = false
    };
    static const httpd_uri_t remoteUri = {
        .uri = "/remote", .method = HTTP_GET, .handler = serveRemotePage, .user_ctx = nullptr, .is_websocket = false
    };
    static const httpd_uri_t wsUri = {
        .uri = "/remote/ws", .method = HTTP_GET, .handler = handleWsRequest, .user_ctx = nullptr, .is_websocket = true
    };
    static const httpd_uri_t gen204 = {
        .uri = "/generate_204", .method = HTTP_GET, .handler = serveCaptiveRedirect, .user_ctx = nullptr, .is_websocket = false
    };
    static const httpd_uri_t hotspot = {
        .uri = "/hotspot-detect.html", .method = HTTP_GET, .handler = serveCaptiveRedirect, .user_ctx = nullptr, .is_websocket = false
    };
    static const httpd_uri_t ncsi = {
        .uri = "/ncsi.txt", .method = HTTP_GET, .handler = serveCaptiveRedirect, .user_ctx = nullptr, .is_websocket = false
    };
    static const httpd_uri_t conntest = {
        .uri = "/connecttest.txt", .method = HTTP_GET, .handler = serveCaptiveRedirect, .user_ctx = nullptr, .is_websocket = false
    };

    httpd_register_uri_handler(server, &rootUri);
    httpd_register_uri_handler(server, &remoteUri);
    httpd_register_uri_handler(server, &wsUri);
    httpd_register_uri_handler(server, &gen204);
    httpd_register_uri_handler(server, &hotspot);
    httpd_register_uri_handler(server, &ncsi);
    httpd_register_uri_handler(server, &conntest);
    httpd_register_err_handler(server, HTTPD_404_NOT_FOUND, handleNotFound);
}
} // namespace

bool isPhoneApActive() {
    return apActive;
}

void emitPhoneApStatus() {
    if (apActive) {
        broadcastPrintf("SYSTEM_MSG:PHONE_AP:ON:%s:%s:192.168.4.1", activeSsid, activePass);
    } else {
        broadcastOutput("SYSTEM_MSG:PHONE_AP:OFF");
    }
}

void setPhoneApLang(const char *lang) {
    bool isRu = (lang != nullptr) && (lang[0] == 'r' || lang[0] == 'R') && (lang[1] == 'u' || lang[1] == 'U');
    strncpy(activeLang, isRu ? "ru" : "en", sizeof(activeLang) - 1);
    activeLang[sizeof(activeLang) - 1] = '\0';
    if (!apActive) {
        return;
    }
    char json[32];
    snprintf(json, sizeof(json), "{\"t\":\"lang\",\"v\":\"%s\"}", activeLang);
    for (int i = 0; i < MAX_DEVICES; i++) {
        if (registry[i].active && registry[i].isVirtualPhone && registry[i].phoneWsFd >= 0) {
            queueWsJson(registry[i].phoneWsFd, json);
        }
    }
}

void startPhoneAp(const char *ssid, const char *password) {
    if (!isValidAsciiField(ssid, 1, 31) || !isValidAsciiField(password, 8, 32)) {
        broadcastOutput("SYSTEM_MSG:PHONE_AP:ERROR:INVALID_CREDENTIALS");
        return;
    }

    if (apActive) {
        stopPhoneAp();
    }

    if (phoneRxQueue == nullptr) {
        phoneRxQueue = xQueueCreate(PHONE_RX_QUEUE_DEPTH, sizeof(PhoneWsRxItem));
    } else {
        xQueueReset(phoneRxQueue);
    }

    // Drain pending BLE notifications briefly, then pause BLE to reclaim DRAM and reduce RF contention
    uint32_t drainStart = millis();
    while ((uint32_t)(millis() - drainStart) < 50UL) {
        drainBleTxQueue();
        delay(5);
    }
    stopBLE();

    WiFi.mode(WIFI_AP_STA);
    WiFi.softAPConfig(AP_IP, AP_IP, AP_MASK);
    if (!WiFi.softAP(ssid, password, PHONE_AP_CHANNEL, 0, PHONE_AP_MAX_CONN)) {
        WiFi.mode(WIFI_STA);
        restoreCustomStaMacAndChannel();
        initBLE();
        broadcastOutput("SYSTEM_MSG:PHONE_AP:ERROR:AP_START_FAILED");
        return;
    }
    restoreCustomStaMacAndChannel();

    // Configure SoftAP DHCP to omit Option 3 (Router / default gateway) and Option 6 (DNS)
    // so iOS/Android keep cellular internet active while talking to 192.168.4.1 on Wi-Fi.
    if (esp_netif_t *apNetif = esp_netif_get_handle_from_ifkey("WIFI_AP_DEF")) {
        esp_netif_dhcps_stop(apNetif);

        esp_netif_ip_info_t ipInfo;
        memset(&ipInfo, 0, sizeof(ipInfo));
        esp_netif_set_ip4_addr(&ipInfo.ip, 192, 168, 4, 1);
        esp_netif_set_ip4_addr(&ipInfo.gw, 0, 0, 0, 0);
        esp_netif_set_ip4_addr(&ipInfo.netmask, 255, 255, 255, 0);
        esp_netif_set_ip_info(apNetif, &ipInfo);

        uint8_t dhcpsOff = 0;
        esp_netif_dhcps_option(
            apNetif,
            ESP_NETIF_OP_SET,
            ESP_NETIF_ROUTER_SOLICITATION_ADDRESS,
            &dhcpsOff,
            sizeof(dhcpsOff)
        );
        esp_netif_dhcps_option(
            apNetif,
            ESP_NETIF_OP_SET,
            ESP_NETIF_DOMAIN_NAME_SERVER,
            &dhcpsOff,
            sizeof(dhcpsOff)
        );

        esp_netif_dhcps_start(apNetif);
    }

    httpd_config_t config = HTTPD_DEFAULT_CONFIG();
    config.server_port = 80;
    config.max_uri_handlers = 10;
    config.lru_purge_enable = true;
    config.close_fn = onWsClientClose;
#ifdef CONFIG_LWIP_MAX_SOCKETS
    int maxSock = CONFIG_LWIP_MAX_SOCKETS - 3;
    if (maxSock < 4) maxSock = 4;
    if (maxSock > 7) maxSock = 7;
    config.max_open_sockets = static_cast<uint16_t>(maxSock);
#else
    config.max_open_sockets = 7;
#endif

    if (httpd_start(&phoneHttpd, &config) != ESP_OK) {
        WiFi.softAPdisconnect(true);
        WiFi.mode(WIFI_STA);
        restoreCustomStaMacAndChannel();
        initBLE();
        phoneHttpd = nullptr;
        broadcastOutput("SYSTEM_MSG:PHONE_AP:ERROR:HTTPD_START_FAILED");
        return;
    }

    registerHttpHandlers(phoneHttpd);

    strncpy(activeSsid, ssid, sizeof(activeSsid) - 1);
    activeSsid[sizeof(activeSsid) - 1] = '\0';
    strncpy(activePass, password, sizeof(activePass) - 1);
    activePass[sizeof(activePass) - 1] = '\0';
    apActive = true;

    emitPhoneApStatus();
}

void stopPhoneAp() {
    if (!apActive) {
        emitPhoneApStatus();
        return;
    }

    // Kick & unregister all active virtual phone slots
    for (int i = 0; i < MAX_DEVICES; i++) {
        if (registry[i].active && registry[i].isVirtualPhone) {
            uint8_t id = registry[i].box_id;
            kickPhoneSlot(i);
            unregisterDevice(id);
            broadcastPrintf("BOX_ID:%u:STATUS:UNREGISTERED", id);
        }
    }

    apActive = false;
    if (phoneHttpd != nullptr) {
        httpd_stop(phoneHttpd);
        phoneHttpd = nullptr;
    }

    WiFi.softAPdisconnect(true);
    WiFi.mode(WIFI_STA);
    restoreCustomStaMacAndChannel();
    initBLE();

    activeSsid[0] = '\0';
    activePass[0] = '\0';
    broadcastOutput("SYSTEM_MSG:PHONE_AP:OFF");
}

void pollPhoneAp() {
    if (!apActive) {
        return;
    }

    if (phoneRxQueue == nullptr) {
        return;
    }

    PhoneWsRxItem item;
    while (xQueueReceive(phoneRxQueue, &item, 0) == pdTRUE) {
        switch (item.type) {
            case RX_JOIN: {
                bool isNew = false;
                uint8_t id = registerVirtualPhone(item.token, item.name, item.fd, isNew);
                (void)isNew;
                if (id == INVALID_BOX_ID) {
                    notifyPhoneErrFd(item.fd, "full", "All 10 button slots are full");
                }
                break;
            }
            case RX_NAME: {
                int idx = findVirtualPhoneByFd(item.fd);
                if (idx != -1) {
                    handleVirtualPhoneRename(idx, item.name);
                }
                break;
            }
            case RX_PRESS: {
                int idx = findVirtualPhoneByFd(item.fd);
                if (idx != -1) {
                    handleVirtualPhonePress(idx);
                }
                break;
            }
            case RX_RELEASE: {
                int idx = findVirtualPhoneByFd(item.fd);
                if (idx != -1) {
                    handleVirtualPhoneRelease(idx);
                }
                break;
            }
            case RX_LONG: {
                int idx = findVirtualPhoneByFd(item.fd);
                if (idx != -1) {
                    handleVirtualPhoneLongPress(idx);
                }
                break;
            }
            case RX_DISCONNECT:
                handleVirtualPhoneDisconnectByFd(item.fd);
                break;
        }
    }
}

void notifyPhoneState(int devIdx, bool isJoined) {
    if (!apActive || devIdx < 0 || devIdx >= MAX_DEVICES) {
        return;
    }
    const RegisteredDevice &dev = registry[devIdx];
    if (!dev.active || !dev.isVirtualPhone || dev.phoneWsFd < 0) {
        return;
    }
    char escName[70];
    jsonEscapeCopy(dev.displayName, escName, sizeof(escName));
    char json[PHONE_WS_MAX_TX_LEN];
    snprintf(
        json,
        sizeof(json),
        "{\"t\":\"%s\",\"id\":%u,\"name\":\"%s\",\"r\":%u,\"g\":%u,\"b\":%u,"
        "\"anim\":\"%s\",\"brt\":%u,\"param\":%u,\"locked\":%s,\"paused\":%s,\"probing\":%s,\"lang\":\"%s\"}",
        isJoined ? "joined" : "state",
        dev.box_id,
        escName,
        dev.r,
        dev.g,
        dev.b,
        animToJsonStr(dev.anim_mode),
        dev.brightness,
        dev.anim_param,
        dev.locked ? "true" : "false",
        isPaused ? "true" : "false",
        isProbing ? "true" : "false",
        activeLang
    );
    queueWsJson(dev.phoneWsFd, json);
}

void notifyPhoneFlash(int devIdx, uint8_t r, uint8_t g, uint8_t b, uint16_t durMs, uint8_t repeats) {
    if (!apActive || devIdx < 0 || devIdx >= MAX_DEVICES) {
        return;
    }
    const RegisteredDevice &dev = registry[devIdx];
    if (!dev.active || !dev.isVirtualPhone || dev.phoneWsFd < 0) {
        return;
    }
    char json[128];
    snprintf(
        json,
        sizeof(json),
        "{\"t\":\"flash\",\"r\":%u,\"g\":%u,\"b\":%u,\"ms\":%u,\"rep\":%u}",
        r, g, b, durMs, repeats
    );
    queueWsJson(dev.phoneWsFd, json);
}

void notifyPhoneLockedFb(int devIdx) {
    if (!apActive || devIdx < 0 || devIdx >= MAX_DEVICES) {
        return;
    }
    const RegisteredDevice &dev = registry[devIdx];
    if (!dev.active || !dev.isVirtualPhone || dev.phoneWsFd < 0) {
        return;
    }
    queueWsJson(dev.phoneWsFd, "{\"t\":\"locked_fb\"}");
}

void notifyPhoneErrFd(int wsFd, const char *code, const char *msg) {
    if (!apActive || wsFd < 0) {
        return;
    }
    char escMsg[96];
    jsonEscapeCopy(msg, escMsg, sizeof(escMsg));
    char json[160];
    snprintf(json, sizeof(json), "{\"t\":\"err\",\"code\":\"%s\",\"msg\":\"%s\"}", code, escMsg);
    queueWsJson(wsFd, json);
}

void kickPhoneSlot(int devIdx) {
    if (devIdx < 0 || devIdx >= MAX_DEVICES) {
        return;
    }
    int fd = registry[devIdx].phoneWsFd;
    registry[devIdx].phoneWsFd = -1;
    if (apActive && phoneHttpd != nullptr && fd >= 0) {
        notifyPhoneErrFd(fd, "kicked", "Removed by host");
        httpd_queue_work(phoneHttpd, closeFdWorkCb, reinterpret_cast<void *>(static_cast<intptr_t>(fd)));
    }
}
