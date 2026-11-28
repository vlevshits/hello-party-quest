#include "ota_mode.h"
#include "led_engine.h"

#include <Update.h>
#include <WebServer.h>
#include <WiFi.h>
#include <esp_mac.h>
#include <esp_now.h>
#include <esp_ota_ops.h>
#include <esp_task_wdt.h>

namespace {
constexpr uint32_t OTA_IDLE_TIMEOUT_MS = 300000UL; // 5 minutes
constexpr uint32_t OTA_EXIT_HOLD_MS = 3000UL;      // 3 seconds button hold to exit
constexpr uint32_t OTA_SPINNER_PACE_MS = 32UL;

const char OTA_HTML_PAGE[] PROGMEM = R"HTML(<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Quest Hub Box OTA</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;background:#0f172a;color:#f8fafc;margin:0;padding:24px;display:flex;justify-content:center}
  .card{width:100%;max-width:420px;background:#1e293b;border:1px solid #334155;border-radius:16px;padding:24px;box-sizing:border-box}
  h1{margin:0 0 8px;font-size:20px}
  .meta{color:#94a3b8;font-size:14px;margin-bottom:20px;line-height:1.5}
  .btn{width:100%;padding:12px 16px;border:0;border-radius:10px;font-size:15px;font-weight:600;cursor:pointer;margin-top:12px}
  .btn-primary{background:#7c3aed;color:#fff}
  .btn-secondary{background:#334155;color:#e2e8f0}
  input[type=file]{width:100%;padding:10px;background:#0f172a;color:#e2e8f0;border:1px solid #475569;border-radius:10px;box-sizing:border-box}
  .bar-wrap{width:100%;height:12px;background:#0f172a;border-radius:999px;overflow:hidden;margin-top:16px;display:none}
  .bar{height:100%;width:0%;background:#22c55e;transition:width .15s}
  .status{margin-top:12px;font-size:14px;min-height:20px;color:#cbd5e1}
</style>
</head>
<body>
<div class="card">
  <h1>Quest Hub Button Box OTA</h1>
  <div class="meta" id="meta">Loading...</div>
  <form id="f" method="POST" action="/update" enctype="multipart/form-data">
    <input type="file" name="firmware" id="fw" accept=".bin" required>
    <button class="btn btn-primary" type="submit" id="ubtn">Upload Firmware (.bin)</button>
  </form>
  <div class="bar-wrap" id="bw"><div class="bar" id="bar"></div></div>
  <div class="status" id="st"></div>
  <button class="btn btn-secondary" type="button" id="rbtn">Reboot Box</button>
</div>
<script>
const meta=document.getElementById('meta'),f=document.getElementById('f'),fw=document.getElementById('fw'),
bw=document.getElementById('bw'),bar=document.getElementById('bar'),st=document.getElementById('st'),
ubtn=document.getElementById('ubtn'),rbtn=document.getElementById('rbtn');
meta.textContent='Box ID: %BOX_ID% | Firmware: v%FW_MAJ%.%FW_MIN% | Free OTA Space: %FREE_KB% KB';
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
} // namespace

bool isOtaPendingVerify() {
    const esp_partition_t *running = esp_ota_get_running_partition();
    esp_ota_img_states_t otaState = ESP_OTA_IMG_UNDEFINED;
    if (running != nullptr && esp_ota_get_state_partition(running, &otaState) == ESP_OK) {
        return otaState == ESP_OTA_IMG_PENDING_VERIFY;
    }
    return false;
}

void confirmOtaBootValid() {
    if (isOtaPendingVerify()) {
        if (esp_ota_mark_app_valid_cancel_rollback() == ESP_OK) {
            Serial.println("OTA: New firmware verified and rollback cancelled.");
        } else {
            Serial.println("OTA: Failed to mark app valid.");
        }
    }
}

void enterOtaMode() {
    Serial.println("OTA: Entering Wireless SoftAP OTA Mode...");

    esp_now_deinit();
    WiFi.disconnect(true);
    delay(50);
    WiFi.mode(WIFI_AP);

    char apSsid[32];
    if (boxId >= 1 && boxId <= 10) {
        snprintf(apSsid, sizeof(apSsid), "QuestHub-Box-%u", boxId);
    } else {
        uint8_t mac[6] = {0};
        esp_read_mac(mac, ESP_MAC_WIFI_STA);
        snprintf(apSsid, sizeof(apSsid), "QuestHub-Box-%02X%02X", mac[4], mac[5]);
    }

    WiFi.softAP(apSsid, nullptr, 6);
    Serial.printf("OTA: SoftAP '%s' started on Channel 6 at %s\n",
                  apSsid, WiFi.softAPIP().toString().c_str());

    WebServer server(80);
    const char *headerKeys[] = {"Content-Length"};
    server.collectHeaders(headerKeys, 1);

    bool otaUploading = false;
    bool otaUploadOk = false;
    bool rebootPending = false;
    size_t expectedBytes = 0;
    uint32_t lastHttpActivity = millis();
    uint32_t lastProgressLedMs = 0;

    server.on("/", HTTP_GET, [&]() {
        lastHttpActivity = millis();
        String page = FPSTR(OTA_HTML_PAGE);
        String idLabel = (boxId >= 1 && boxId <= 10) ? String(boxId) : String("Unassigned");
        page.replace("%BOX_ID%", idLabel);
        page.replace("%FW_MAJ%", String(FW_VERSION_MAJOR));
        page.replace("%FW_MIN%", String(FW_VERSION_MINOR));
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
                Serial.println("OTA: Update succeeded! Flashing green and rebooting...");
                flashOtaStatus(true, 3);
                delay(300);
                ESP.restart();
            } else {
                String err = Update.errorString();
                server.send(500, "text/plain", err);
                Serial.printf("OTA: Update failed: %s\n", err.c_str());
                flashOtaStatus(false, 3);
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
                Serial.printf("OTA: Upload start '%s' (content-length=%u)\n",
                              upload.filename.c_str(), static_cast<unsigned>(expectedBytes));
                if (!Update.begin(UPDATE_SIZE_UNKNOWN)) {
                    Update.printError(Serial);
                }
                renderOtaMode(0);
            } else if (upload.status == UPLOAD_FILE_WRITE) {
                lastHttpActivity = millis();
                esp_task_wdt_reset();
                if (!Update.hasError()) {
                    if (Update.write(upload.buf, upload.currentSize) != upload.currentSize) {
                        Update.printError(Serial);
                    }
                }
                uint32_t now = millis();
                if ((uint32_t)(now - lastProgressLedMs) >= 32UL) {
                    lastProgressLedMs = now;
                    int pct = -1;
                    if (expectedBytes > 0) {
                        pct = static_cast<int>((upload.totalSize * 100UL) / expectedBytes);
                        if (pct > 99) pct = 99;
                    } else {
                        pct = static_cast<int>((upload.totalSize / 16384UL) % 100UL);
                    }
                    renderOtaMode(pct);
                    delay(1);
                }
            } else if (upload.status == UPLOAD_FILE_END) {
                lastHttpActivity = millis();
                esp_task_wdt_reset();
                if (Update.end(true)) {
                    otaUploadOk = !Update.hasError();
                    renderOtaMode(100);
                    Serial.printf("OTA: Upload complete (%u bytes)\n",
                                  static_cast<unsigned>(upload.totalSize));
                } else {
                    Update.printError(Serial);
                    otaUploadOk = false;
                }
                otaUploading = false;
            } else if (upload.status == UPLOAD_FILE_ABORTED) {
                Update.abort();
                otaUploading = false;
                otaUploadOk = false;
                Serial.println("OTA: Upload aborted.");
            }
        }
    );

    server.on("/reboot", HTTP_POST, [&]() {
        lastHttpActivity = millis();
        server.send(200, "text/plain", "Rebooting");
        rebootPending = true;
    });

    server.begin();

    bool buttonReleasedOnce = (digitalRead(BUTTON_PIN) == HIGH);
    uint32_t releaseHighStartMs = 0;
    uint32_t exitHoldStartMs = 0;
    uint32_t lastSpinnerMs = 0;

    while (true) {
        server.handleClient();
        esp_task_wdt_reset();

        if (rebootPending) {
            delay(200);
            ESP.restart();
        }

        uint32_t now = millis();
        if (!otaUploading && (uint32_t)(now - lastSpinnerMs) >= OTA_SPINNER_PACE_MS) {
            lastSpinnerMs = now;
            renderOtaMode(-1);
        }

        if (!otaUploading && (uint32_t)(now - lastHttpActivity) >= OTA_IDLE_TIMEOUT_MS) {
            Serial.println("OTA: Inactivity timeout (5 min). Rebooting...");
            delay(100);
            ESP.restart();
        }

        // Physical button 3-second hold exit (only armed after initial release)
        if (!otaUploading) {
            int raw = digitalRead(BUTTON_PIN);
            if (!buttonReleasedOnce) {
                if (raw == HIGH) {
                    if (releaseHighStartMs == 0) {
                        releaseHighStartMs = now;
                    } else if ((uint32_t)(now - releaseHighStartMs) >= 50UL) {
                        buttonReleasedOnce = true;
                    }
                } else {
                    releaseHighStartMs = 0;
                }
            } else {
                if (raw == LOW) {
                    if (exitHoldStartMs == 0) {
                        exitHoldStartMs = now;
                    } else if ((uint32_t)(now - exitHoldStartMs) >= OTA_EXIT_HOLD_MS) {
                        Serial.println("OTA: Exit requested by 3s button hold. Rebooting...");
                        clearLedsImmediate();
                        delay(100);
                        ESP.restart();
                    }
                } else {
                    exitHoldStartMs = 0;
                }
            }
        }

        delay(2);
    }
}
