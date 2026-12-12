#include "ota_mode.h"
#include "ble_nus.h"
#include "main.h"
#include "serial_protocol.h"

#include <Update.h>
#include <WebServer.h>
#include <WiFi.h>
#include <esp_now.h>
#include <esp_ota_ops.h>

namespace {
constexpr uint32_t HUB_OTA_IDLE_TIMEOUT_MS = 300000UL; // 5 minutes
constexpr const char *HUB_OTA_AP_SSID = "QuestHub-Receiver";

const char HUB_OTA_HTML_PAGE[] PROGMEM = R"HTML(<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Quest Hub Receiver OTA</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;background:#121418;color:#f8fafc;margin:0;padding:24px;display:flex;justify-content:center}
  .card{width:100%;max-width:420px;background:#22262f;border:1px solid #3a4150;border-radius:16px;padding:24px;box-sizing:border-box}
  h1{margin:0 0 8px;font-size:20px}
  .meta{color:#b8c1d1;font-size:14px;margin-bottom:20px;line-height:1.5}
  .btn{width:100%;padding:12px 16px;border:0;border-radius:10px;font-size:15px;font-weight:600;cursor:pointer;margin-top:12px}
  .btn-primary{background:#3b82f6;color:#fff}
  .btn-secondary{background:#2a303c;color:#f8fafc}
  input[type=file]{width:100%;padding:10px;background:#161920;color:#f8fafc;border:1px solid #3a4150;border-radius:10px;box-sizing:border-box}
  .bar-wrap{width:100%;height:12px;background:#161920;border-radius:999px;overflow:hidden;margin-top:16px;display:none}
  .bar{height:100%;width:0%;background:#22c55e;transition:width .15s}
  .status{margin-top:12px;font-size:14px;min-height:20px;color:#cbd5e1}
</style>
</head>
<body>
<div class="card">
  <h1>Quest Hub Receiver Hub OTA</h1>
  <div class="meta" id="meta">Loading...</div>
  <form id="f" method="POST" action="/update" enctype="multipart/form-data">
    <input type="file" name="firmware" id="fw" accept=".bin" required>
    <button class="btn btn-primary" type="submit" id="ubtn">Upload Firmware (.bin)</button>
  </form>
  <div class="bar-wrap" id="bw"><div class="bar" id="bar"></div></div>
  <div class="status" id="st"></div>
  <button class="btn btn-secondary" type="button" id="rbtn">Reboot Hub</button>
</div>
<script>
const meta=document.getElementById('meta'),f=document.getElementById('f'),fw=document.getElementById('fw'),
bw=document.getElementById('bw'),bar=document.getElementById('bar'),st=document.getElementById('st'),
ubtn=document.getElementById('ubtn'),rbtn=document.getElementById('rbtn');
meta.textContent='Receiver Hub Firmware: v%FW_MAJ%.%FW_MIN% | Free OTA Space: %FREE_KB% KB';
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

void confirmHubOtaBootValid() {
    const esp_partition_t *running = esp_ota_get_running_partition();
    esp_ota_img_states_t otaState = ESP_OTA_IMG_UNDEFINED;
    if (running != nullptr && esp_ota_get_state_partition(running, &otaState) == ESP_OK) {
        if (otaState == ESP_OTA_IMG_PENDING_VERIFY) {
            if (esp_ota_mark_app_valid_cancel_rollback() == ESP_OK) {
                broadcastOutput("SYSTEM_MSG:HUB_OTA:New firmware verified and rollback cancelled.");
            } else {
                broadcastOutput("SYSTEM_MSG:HUB_OTA:Failed to mark app valid.");
            }
        }
    }
}

void enterHubOtaMode() {
    broadcastPrintf("SYSTEM_MSG:ENTER_HUB_OTA:%s", HUB_OTA_AP_SSID);

    // Flush BLE TX notifications briefly before shutting down BLE and switching to SoftAP
    uint32_t drainStart = millis();
    while ((uint32_t)(millis() - drainStart) < 150UL) {
        drainBleTxQueue();
        delay(5);
    }

    esp_now_deinit();
    stopBLE();
    WiFi.disconnect(true);
    delay(50);
    WiFi.mode(WIFI_AP);
    WiFi.softAP(HUB_OTA_AP_SSID, nullptr, 6);

    Serial.printf("SYSTEM_MSG:HUB_OTA:SoftAP '%s' started on Channel 6 at %s\n",
                  HUB_OTA_AP_SSID, WiFi.softAPIP().toString().c_str());

    WebServer server(80);
    const char *headerKeys[] = {"Content-Length"};
    server.collectHeaders(headerKeys, 1);

    bool otaUploading = false;
    bool otaUploadOk = false;
    bool rebootPending = false;
    uint32_t lastHttpActivity = millis();

    server.on("/", HTTP_GET, [&]() {
        lastHttpActivity = millis();
        String page = FPSTR(HUB_OTA_HTML_PAGE);
        page.replace("%FW_MAJ%", String(HUB_FW_VERSION_MAJOR));
        page.replace("%FW_MIN%", String(HUB_FW_VERSION_MINOR));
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
                Serial.println("SYSTEM_MSG:HUB_OTA:Update succeeded! Rebooting...");
                delay(300);
                ESP.restart();
            } else {
                String err = Update.errorString();
                server.send(500, "text/plain", err);
                Serial.printf("SYSTEM_MSG:HUB_OTA:Update failed: %s\n", err.c_str());
            }
        },
        [&]() {
            HTTPUpload &upload = server.upload();
            if (upload.status == UPLOAD_FILE_START) {
                lastHttpActivity = millis();
                otaUploading = true;
                otaUploadOk = false;
                if (!Update.begin(UPDATE_SIZE_UNKNOWN)) {
                    Update.printError(Serial);
                }
            } else if (upload.status == UPLOAD_FILE_WRITE) {
                lastHttpActivity = millis();
                if (!Update.hasError()) {
                    if (Update.write(upload.buf, upload.currentSize) != upload.currentSize) {
                        Update.printError(Serial);
                    }
                }
            } else if (upload.status == UPLOAD_FILE_END) {
                lastHttpActivity = millis();
                if (Update.end(true)) {
                    otaUploadOk = !Update.hasError();
                    Serial.printf("SYSTEM_MSG:HUB_OTA:Upload complete (%u bytes)\n",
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
                Serial.println("SYSTEM_MSG:HUB_OTA:Upload aborted.");
            }
        }
    );

    server.on("/reboot", HTTP_POST, [&]() {
        lastHttpActivity = millis();
        server.send(200, "text/plain", "Rebooting");
        rebootPending = true;
    });

    server.begin();

    while (true) {
        server.handleClient();

        if (rebootPending) {
            delay(200);
            ESP.restart();
        }

        uint32_t now = millis();
        if (!otaUploading && (uint32_t)(now - lastHttpActivity) >= HUB_OTA_IDLE_TIMEOUT_MS) {
            Serial.println("SYSTEM_MSG:HUB_OTA:Inactivity timeout (5 min). Rebooting...");
            delay(100);
            ESP.restart();
        }

        delay(2);
    }
}
