#include "quest_ota.h"

#include <Arduino.h>
#include <Update.h>
#include <WebServer.h>
#include <WiFi.h>
#include <esp_mac.h>
#include <esp_now.h>
#include <esp_ota_ops.h>
#include <esp_task_wdt.h>
#include <stdio.h>

namespace {
constexpr uint32_t OTA_SPINNER_PACE_MS = 32UL;

const char QUEST_OTA_HTML_PAGE[] PROGMEM = R"HTML(<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>%TITLE%</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;background:#0f172a;color:#f8fafc;margin:0;padding:24px;display:flex;justify-content:center}
  .card{width:100%;max-width:420px;background:#1e293b;border:1px solid #334155;border-radius:16px;padding:24px;box-sizing:border-box}
  h1{margin:0 0 8px;font-size:20px}
  .meta{color:#94a3b8;font-size:14px;margin-bottom:20px;line-height:1.5}
  .btn{width:100%;padding:12px 16px;border:0;border-radius:10px;font-size:15px;font-weight:600;cursor:pointer;margin-top:12px}
  .btn-primary{background:%ACCENT%;color:#fff}
  .btn-secondary{background:#334155;color:#e2e8f0}
  input[type=file]{width:100%;padding:10px;background:#0f172a;color:#e2e8f0;border:1px solid #475569;border-radius:10px;box-sizing:border-box}
  .bar-wrap{width:100%;height:12px;background:#0f172a;border-radius:999px;overflow:hidden;margin-top:16px;display:none}
  .bar{height:100%;width:0%;background:#22c55e;transition:width .15s}
  .status{margin-top:12px;font-size:14px;min-height:20px;color:#cbd5e1}
</style>
</head>
<body>
<div class="card">
  <h1>%TITLE%</h1>
  <div class="meta" id="meta">%META% | Free OTA Space: %FREE_KB% KB</div>
  <form id="f" method="POST" action="/update" enctype="multipart/form-data">
    <input type="file" name="firmware" id="fw" accept=".bin" required>
    <button class="btn btn-primary" type="submit" id="ubtn">Upload Firmware (.bin)</button>
  </form>
  <div class="bar-wrap" id="bw"><div class="bar" id="bar"></div></div>
  <div class="status" id="st"></div>
  <button class="btn btn-secondary" type="button" id="rbtn">%REBOOT%</button>
</div>
<script>
const f=document.getElementById('f'),fw=document.getElementById('fw'),
bw=document.getElementById('bw'),bar=document.getElementById('bar'),st=document.getElementById('st'),
ubtn=document.getElementById('ubtn'),rbtn=document.getElementById('rbtn');
f.onsubmit=function(e){
  e.preventDefault();
  if(!fw.files.length)return;
  const fd=new FormData();
  fd.append('firmware',fw.files[0]);
  const xhr=new XMLHttpRequest();
  bw.style.display='block';bar.style.width='0%';ubtn.disabled=true;st.textContent='Uploading...';
  xhr.upload.onprogress=function(ev){
    if(ev.lengthComputable){const p=Math.round((ev.loaded/ev.total)*100);bar.style.width=p+'%';st.textContent='Uploading: '+p+'%';}
  };
  xhr.onload=function(){
    if(xhr.status===200){bar.style.width='100%';st.textContent='Update OK! Rebooting...';}
    else{ubtn.disabled=false;st.textContent='Update failed: '+xhr.responseText;}
  };
  xhr.onerror=function(){ubtn.disabled=false;st.textContent='Upload connection error.';};
  xhr.open('POST','/update');xhr.send(fd);
};
rbtn.onclick=function(){
  st.textContent='Rebooting...';
  fetch('/reboot',{method:'POST'}).catch(()=>{});
};
</script>
</body>
</html>)HTML";

void emitLog(const QuestOtaConfig &cfg, const char *msg) {
    if (cfg.onLog != nullptr) {
        cfg.onLog(msg);
    } else {
        Serial.println(msg);
    }
}
} // namespace

void questOtaFormatMacSsid(char *out, size_t len, const char *prefix) {
    if (out == nullptr || len == 0) {
        return;
    }
    uint8_t mac[6] = {0};
    esp_read_mac(mac, ESP_MAC_WIFI_STA);
    const char *safePrefix = (prefix != nullptr && prefix[0] != '\0') ? prefix : "QuestHub-Device";
    snprintf(out, len, "%s-%02X%02X", safePrefix, mac[4], mac[5]);
}

bool questOtaIsPendingVerify() {
    const esp_partition_t *running = esp_ota_get_running_partition();
    esp_ota_img_states_t otaState = ESP_OTA_IMG_UNDEFINED;
    if (running != nullptr && esp_ota_get_state_partition(running, &otaState) == ESP_OK) {
        return otaState == ESP_OTA_IMG_PENDING_VERIFY;
    }
    return false;
}

bool questOtaConfirmBootValid() {
    if (!questOtaIsPendingVerify()) {
        return false;
    }
    return esp_ota_mark_app_valid_cancel_rollback() == ESP_OK;
}

void questOtaEnterMode(const QuestOtaConfig &cfg) {
    if (cfg.onBeforeStart != nullptr) {
        cfg.onBeforeStart();
    }

    esp_now_deinit();
    WiFi.disconnect(true);
    delay(50);
    WiFi.mode(WIFI_AP);

    char defaultSsid[32] = {0};
    const char *ssid = cfg.apSsid;
    if (ssid == nullptr || ssid[0] == '\0') {
        questOtaFormatMacSsid(defaultSsid, sizeof(defaultSsid), "QuestHub-Device");
        ssid = defaultSsid;
    }

    WiFi.softAP(ssid, nullptr, cfg.apChannel);

    char logBuf[128];
    snprintf(logBuf, sizeof(logBuf), "OTA: SoftAP '%s' started on Channel %u at %s",
             ssid, static_cast<unsigned>(cfg.apChannel), WiFi.softAPIP().toString().c_str());
    emitLog(cfg, logBuf);

    WebServer server(80);
    const char *headerKeys[] = {"Content-Length"};
    server.collectHeaders(headerKeys, 1);

    bool otaUploading = false;
    bool otaUploadOk = false;
    bool rebootPending = false;
    size_t expectedBytes = 0;
    uint32_t lastHttpActivity = millis();
    uint32_t lastProgressMs = 0;

    const char *title = (cfg.pageTitle != nullptr) ? cfg.pageTitle : "Quest Hub Device OTA";
    const char *meta = (cfg.metaLine != nullptr) ? cfg.metaLine : "Firmware Update";
    const char *accent = (cfg.accentColorHex != nullptr) ? cfg.accentColorHex : "#3b82f6";
    const char *rebootLabel = (cfg.rebootButtonLabel != nullptr) ? cfg.rebootButtonLabel : "Reboot Device";

    server.on("/", HTTP_GET, [&]() {
        lastHttpActivity = millis();
        String page = FPSTR(QUEST_OTA_HTML_PAGE);
        page.replace("%TITLE%", title);
        page.replace("%META%", meta);
        page.replace("%ACCENT%", accent);
        page.replace("%REBOOT%", rebootLabel);
        page.replace("%FREE_KB%", String(ESP.getFreeSketchSpace() / 1024));
        server.send(200, "text/html", page);
    });

    server.on(
        "/update",
        HTTP_POST,
        [&]() {
            lastHttpActivity = millis();
            if (otaUploadOk && !Update.hasError()) {
                server.send(200, "text/plain", "OK");
                emitLog(cfg, "OTA: Update succeeded! Rebooting...");
                if (cfg.onResult != nullptr) {
                    cfg.onResult(true);
                }
                delay(300);
                ESP.restart();
            } else {
                String err = Update.errorString();
                server.send(500, "text/plain", err);
                snprintf(logBuf, sizeof(logBuf), "OTA: Update failed: %s", err.c_str());
                emitLog(cfg, logBuf);
                if (cfg.onResult != nullptr) {
                    cfg.onResult(false);
                }
            }
        },
        [&]() {
            HTTPUpload &upload = server.upload();
            if (upload.status == UPLOAD_FILE_START) {
                lastHttpActivity = millis();
                otaUploading = true;
                otaUploadOk = false;
                expectedBytes = 0;
                if (server.hasHeader("Content-Length")) {
                    expectedBytes = static_cast<size_t>(server.header("Content-Length").toInt());
                }
                snprintf(logBuf, sizeof(logBuf), "OTA: Upload start '%s' (content-length=%u)",
                         upload.filename.c_str(), static_cast<unsigned>(expectedBytes));
                emitLog(cfg, logBuf);
                if (!Update.begin(UPDATE_SIZE_UNKNOWN)) {
                    Update.printError(Serial);
                }
                if (cfg.onProgress != nullptr) {
                    cfg.onProgress(0);
                }
            } else if (upload.status == UPLOAD_FILE_WRITE) {
                lastHttpActivity = millis();
                if (cfg.feedWatchdog) {
                    esp_task_wdt_reset();
                }
                if (!Update.hasError()) {
                    if (Update.write(upload.buf, upload.currentSize) != upload.currentSize) {
                        Update.printError(Serial);
                    }
                }
                uint32_t now = millis();
                if (cfg.onProgress != nullptr && (uint32_t)(now - lastProgressMs) >= OTA_SPINNER_PACE_MS) {
                    lastProgressMs = now;
                    int pct = -1;
                    if (expectedBytes > 0) {
                        pct = static_cast<int>((upload.totalSize * 100UL) / expectedBytes);
                        if (pct > 99) pct = 99;
                    } else {
                        pct = static_cast<int>((upload.totalSize / 16384UL) % 100UL);
                    }
                    cfg.onProgress(pct);
                    delay(1);
                }
            } else if (upload.status == UPLOAD_FILE_END) {
                lastHttpActivity = millis();
                if (cfg.feedWatchdog) {
                    esp_task_wdt_reset();
                }
                if (Update.end(true)) {
                    otaUploadOk = !Update.hasError();
                    if (cfg.onProgress != nullptr) {
                        cfg.onProgress(100);
                    }
                    snprintf(logBuf, sizeof(logBuf), "OTA: Upload complete (%u bytes)",
                             static_cast<unsigned>(upload.totalSize));
                    emitLog(cfg, logBuf);
                } else {
                    Update.printError(Serial);
                    otaUploadOk = false;
                }
                otaUploading = false;
            } else if (upload.status == UPLOAD_FILE_ABORTED) {
                Update.abort();
                otaUploading = false;
                otaUploadOk = false;
                emitLog(cfg, "OTA: Upload aborted.");
            }
        }
    );

    server.on("/reboot", HTTP_POST, [&]() {
        lastHttpActivity = millis();
        server.send(200, "text/plain", "Rebooting");
        rebootPending = true;
    });

    server.begin();

    uint32_t lastSpinnerMs = 0;

    while (true) {
        server.handleClient();
        if (cfg.feedWatchdog) {
            esp_task_wdt_reset();
        }

        if (rebootPending) {
            delay(200);
            ESP.restart();
        }

        uint32_t now = millis();
        if (!otaUploading && cfg.onProgress != nullptr && (uint32_t)(now - lastSpinnerMs) >= OTA_SPINNER_PACE_MS) {
            lastSpinnerMs = now;
            cfg.onProgress(-1);
        }

        if (!otaUploading && cfg.idleTimeoutMs > 0 && (uint32_t)(now - lastHttpActivity) >= cfg.idleTimeoutMs) {
            emitLog(cfg, "OTA: Inactivity timeout reached. Rebooting...");
            delay(100);
            ESP.restart();
        }

        if (!otaUploading && cfg.shouldExit != nullptr && cfg.shouldExit()) {
            emitLog(cfg, "OTA: Exit requested by device trigger. Rebooting...");
            delay(100);
            ESP.restart();
        }

        delay(2);
    }
}
