use std::future::Future;
use std::net::SocketAddr;
use std::pin::Pin;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::body::Bytes;
use axum::http::{header, HeaderMap, StatusCode};
use axum::routing::{get, post};
use axum::{Json, Router};
use quest_driver_core::ota::{
    any_update_available, box_has_available_update, is_newer_fw, parse_fw_major_minor,
    receiver_has_available_update, run_bulk_ota, run_receiver_ota, sanitize_cache_filename,
    validate_firmware_bytes, BulkOtaConfig, ButtonBoxRelease, GitHubReleaseClient, OtaBoxOutcome,
    OtaBoxPhase, OtaError, OtaProgressEvent, ReceiverOtaConfig, ReleaseCatalogCheckResult,
    ReleaseCheckResult, WifiController,
};
use quest_driver_core::transport::reconnect_backoff;
use quest_driver_core::{DriverConfig, DriverEngine};
use quest_driver_protocol::{
    AnimationMode, BoxStatus, ClientCommand, ClientMessage, DeviceState, RgbColor, StateSnapshot,
    TransportKind, TransportState, TransportStatus, ESP32_IMAGE_MAGIC, MAX_OTA_BINARY_BYTES,
    PROTOCOL_VERSION,
};
use serde_json::json;
use sha2::{Digest, Sha256};
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;

fn sample_valid_firmware(size: usize) -> Vec<u8> {
    let mut data = vec![0xAAu8; size.max(64)];
    data[0] = ESP32_IMAGE_MAGIC;
    data
}

#[derive(Default)]
struct MockWifi {
    current: Option<String>,
    fail_join: bool,
    calls: Mutex<Vec<String>>,
}

impl WifiController for MockWifi {
    fn current_ssid<'a>(&'a self) -> Pin<Box<dyn Future<Output = Option<String>> + Send + 'a>> {
        Box::pin(async move { self.current.clone() })
    }

    fn join_network<'a>(
        &'a self,
        ssid: &'a str,
    ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + 'a>> {
        let ssid_s = ssid.to_string();
        Box::pin(async move {
            self.calls
                .lock()
                .unwrap()
                .push(format!("join:{ssid_s}"));
            if self.fail_join {
                Err("OS permission denied".to_string())
            } else {
                Ok(())
            }
        })
    }

    fn restore_network<'a>(
        &'a self,
        ssid: &'a str,
    ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + 'a>> {
        let ssid_s = ssid.to_string();
        Box::pin(async move {
            self.calls
                .lock()
                .unwrap()
                .push(format!("restore:{ssid_s}"));
            Ok(())
        })
    }
}

#[test]
fn reconnect_backoff_follows_capped_schedule() {
    assert_eq!(reconnect_backoff(0), Duration::from_secs(1));
    assert_eq!(reconnect_backoff(1), Duration::from_secs(1));
    assert_eq!(reconnect_backoff(2), Duration::from_secs(2));
    assert_eq!(reconnect_backoff(3), Duration::from_secs(4));
    assert_eq!(reconnect_backoff(4), Duration::from_secs(8));
    assert_eq!(reconnect_backoff(5), Duration::from_secs(15));
    assert_eq!(reconnect_backoff(99), Duration::from_secs(15));
}

#[test]
fn firmware_validation_and_version_comparison() {
    let valid = sample_valid_firmware(1024);
    let sha = hex::encode(Sha256::digest(&valid));
    assert_eq!(
        validate_firmware_bytes(&valid, Some(&format!("{sha}  fw.bin"))).unwrap(),
        sha
    );

    // Wrong SHA-256
    assert!(matches!(
        validate_firmware_bytes(&valid, Some(&"0".repeat(64))),
        Err(OtaError::ChecksumMismatch { .. })
    ));

    // Wrong magic byte
    let mut bad_magic = valid.clone();
    bad_magic[0] = 0x00;
    assert!(matches!(
        validate_firmware_bytes(&bad_magic, None),
        Err(OtaError::InvalidBinary(_))
    ));

    // Oversized (> 1.9 MB partition)
    let oversized = sample_valid_firmware(MAX_OTA_BINARY_BYTES + 1);
    assert!(matches!(
        validate_firmware_bytes(&oversized, None),
        Err(OtaError::InvalidBinary(_))
    ));

    // Filename sanitization
    assert!(sanitize_cache_filename("firmware-button-box-v2.1.bin").is_ok());
    assert!(sanitize_cache_filename("../evil.bin").is_err());
    assert!(sanitize_cache_filename("dir/evil.bin").is_err());

    // Version comparison
    assert_eq!(parse_fw_major_minor("firmware-button-box-v2.1.bin"), Some((2, 1)));
    assert!(is_newer_fw(Some("2.0"), (2, 1)));
    assert!(!is_newer_fw(Some("2.1"), (2, 1)));
    assert!(is_newer_fw(None, (2, 0)));
}

#[tokio::test]
async fn heartbeat_watchdog_triggers_reconnecting_and_disconnect_pauses() {
    let cfg = DriverConfig {
        auto_reconnect: true,
        ..Default::default()
    };
    let engine = DriverEngine::new(cfg);
    let (tx, _rx) = mpsc::channel(16);
    engine
        .attach_hardware_transport(TransportKind::Serial, "MOCK_PORT".to_string(), None, tx)
        .await;

    let watchdog =
        engine.spawn_heartbeat_watchdog(Duration::from_millis(80), Duration::from_millis(20));

    // Wait for watchdog timeout
    let deadline = tokio::time::sleep(Duration::from_secs(2));
    tokio::pin!(deadline);
    loop {
        if engine.snapshot().transport.state == TransportState::Reconnecting {
            break;
        }
        tokio::select! {
            _ = &mut deadline => panic!("watchdog did not transition to Reconnecting"),
            _ = tokio::time::sleep(Duration::from_millis(15)) => {}
        }
    }

    // Manual disconnect stops reconnect and resets to Disconnected
    engine.disconnect().await;
    assert_eq!(engine.snapshot().transport.state, TransportState::Disconnected);
    watchdog.abort();
}

#[tokio::test]
async fn github_release_client_fetches_verifies_and_caches_binary() {
    let bin = sample_valid_firmware(2048);
    let sha = hex::encode(Sha256::digest(&bin));
    let bin_for_srv = bin.clone();
    let sha_for_srv = format!("{sha}  firmware-button-box-v2.1.bin\n");

    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr: SocketAddr = listener.local_addr().unwrap();
    let base = format!("http://{addr}");
    let base_for_srv = base.clone();

    let app = Router::new()
        .route(
            "/repos/vlevshits/hello-party-quest/releases",
            get(move |headers: HeaderMap| {
                let b = base_for_srv.clone();
                async move {
                    if headers.get(header::IF_NONE_MATCH).and_then(|v| v.to_str().ok())
                        == Some("\"etag-v21\"")
                    {
                        return (StatusCode::NOT_MODIFIED, HeaderMap::new(), Json(json!(null)));
                    }
                    let mut out_headers = HeaderMap::new();
                    out_headers.insert(header::ETAG, "\"etag-v21\"".parse().unwrap());
                    let body = json!([
                        {
                            "tag_name": "firmware-v2.1",
                            "draft": false,
                            "assets": [
                                {
                                    "name": "firmware-receiver-v2.1.bin",
                                    "size": 1600000,
                                    "browser_download_url": format!("{b}/dl/rx.bin")
                                },
                                {
                                    "name": "firmware-receiver-v2.1-factory.bin",
                                    "size": 1660000,
                                    "browser_download_url": format!("{b}/dl/rx-factory.bin")
                                },
                                {
                                    "name": "firmware-button-box-v2.1-factory.bin",
                                    "size": 900000,
                                    "browser_download_url": format!("{b}/dl/fw-factory.bin")
                                },
                                {
                                    "name": "firmware-receiver-v2.1.bin.sha256",
                                    "size": 90,
                                    "browser_download_url": format!("{b}/dl/rx.bin.sha256")
                                },
                                {
                                    "name": "firmware-button-box-v2.1.bin",
                                    "size": 2048,
                                    "browser_download_url": format!("{b}/dl/fw.bin")
                                },
                                {
                                    "name": "firmware-button-box-v2.1.bin.sha256",
                                    "size": 90,
                                    "browser_download_url": format!("{b}/dl/fw.bin.sha256")
                                },
                                {
                                    "name": "SHA256SUMS.txt",
                                    "size": 256,
                                    "browser_download_url": format!("{b}/dl/SHA256SUMS.txt")
                                }
                            ]
                        }
                    ]);
                    (StatusCode::OK, out_headers, Json(body))
                }
            }),
        )
        .route(
            "/dl/fw.bin",
            get(move || {
                let data = bin_for_srv.clone();
                async move { (StatusCode::OK, data) }
            }),
        )
        .route(
            "/dl/fw.bin.sha256",
            get(move || {
                let s = sha_for_srv.clone();
                async move { (StatusCode::OK, s) }
            }),
        );

    let srv_task = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });

    let cache_dir = std::env::temp_dir().join(format!("qh-ota-test-{}", uuid::Uuid::new_v4()));
    let client = GitHubReleaseClient::new(&base, Some(cache_dir.clone()));

    let ReleaseCheckResult::Found { release, etag } =
        client.check_latest_button_box_release(None).await.unwrap()
    else {
        panic!("expected Found");
    };
    let rel = release.expect("expected release");
    assert_eq!(rel.version, "2.1");
    assert_eq!(rel.asset_name, "firmware-button-box-v2.1.bin");
    assert_eq!(
        rel.sha256_url.as_deref(),
        Some(format!("{base}/dl/fw.bin.sha256").as_str())
    );
    assert_eq!(etag.as_deref(), Some("\"etag-v21\""));

    let ReleaseCatalogCheckResult::Found { catalog, .. } =
        client.check_latest_releases(None).await.unwrap()
    else {
        panic!("expected Found catalog");
    };
    assert_eq!(
        catalog.button_box.as_ref().map(|r| r.asset_name.as_str()),
        Some("firmware-button-box-v2.1.bin")
    );
    let rx_rel = catalog.receiver.expect("expected receiver release");
    assert_eq!(rx_rel.version, "2.1");
    assert_eq!(rx_rel.asset_name, "firmware-receiver-v2.1.bin");
    assert_eq!(
        rx_rel.sha256_url.as_deref(),
        Some(format!("{base}/dl/rx.bin.sha256").as_str())
    );

    // Conditional 304
    let res_304 = client
        .check_latest_button_box_release(etag.as_deref())
        .await
        .unwrap();
    assert_eq!(res_304, ReleaseCheckResult::NotModified);

    // Download + SHA-256 verification + cache write
    let (saved_path, downloaded) = client.download_release_binary(&rel).await.unwrap();
    assert_eq!(downloaded, bin);
    assert!(saved_path.exists());

    // Offline graceful error
    let offline = GitHubReleaseClient::new("http://127.0.0.1:1", Some(cache_dir.clone()));
    assert!(matches!(
        offline.check_latest_button_box_release(None).await,
        Err(OtaError::Network(_))
    ));

    let _ = std::fs::remove_dir_all(&cache_dir);
    srv_task.abort();
}

#[tokio::test]
async fn sequential_bulk_ota_auto_join_guided_fallback_guards_and_cancel() {
    let fw_bytes = sample_valid_firmware(36_000);
    let expected_sha = hex::encode(Sha256::digest(&fw_bytes));

    // Mock SoftAP server validating GET / and sized POST /update multipart field "firmware"
    let received_uploads = Arc::new(Mutex::new(Vec::<Vec<u8>>::new()));
    let uploads_ref = Arc::clone(&received_uploads);
    let softap_app = Router::new()
        .route("/", get(|| async { (StatusCode::OK, "Quest Hub Button Box OTA") }))
        .route(
            "/update",
            post(move |headers: HeaderMap, body: Bytes| {
                let uploads = Arc::clone(&uploads_ref);
                async move {
                    // `ota_mode.cpp` relies on explicit Content-Length
                    let cl = headers
                        .get(header::CONTENT_LENGTH)
                        .and_then(|v| v.to_str().ok())
                        .and_then(|s| s.parse::<usize>().ok())
                        .expect("Content-Length header must be set");
                    assert_eq!(cl, body.len());

                    let body_str = String::from_utf8_lossy(&body);
                    assert!(body_str.contains("name=\"firmware\""));
                    uploads.lock().unwrap().push(body.to_vec());
                    (StatusCode::OK, "OK")
                }
            }),
        );

    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let softap_addr = listener.local_addr().unwrap();
    let softap_url = format!("http://{softap_addr}");
    let softap_task = tokio::spawn(async move {
        let _ = axum::serve(listener, softap_app).await;
    });

    // 1. Test Mode guard
    let engine = DriverEngine::new(DriverConfig::default());
    engine.set_test_mode(true, Some(2)).await;
    let wifi = MockWifi {
        current: Some("PartyWifi".to_string()),
        fail_join: false,
        calls: Mutex::new(Vec::new()),
    };
    let mut ota_cfg = BulkOtaConfig::new(vec![1, 2], "fw.bin".to_string(), fw_bytes.clone());
    ota_cfg.ota_base_url = softap_url.clone();
    assert!(matches!(
        run_bulk_ota(
            engine.clone(),
            &wifi,
            ota_cfg.clone(),
            CancellationToken::new(),
            None
        )
        .await,
        Err(OtaError::TestModeActive)
    ));

    // 2. Attach mock physical hardware + verify Active Controller guard
    let (hw_tx, mut hw_rx) = mpsc::channel::<String>(32);
    engine
        .attach_hardware_transport(TransportKind::Serial, "MOCK".to_string(), None, hw_tx)
        .await;
    let _rx = engine.register_client("c1".to_string(), "QuizApp".to_string(), false);
    let _ = engine
        .handle_client_message(
            "c1",
            ClientMessage {
                req_id: None,
                command: ClientCommand::ClaimControl { force: false },
            },
        )
        .await;
    assert!(matches!(
        run_bulk_ota(
            engine.clone(),
            &wifi,
            ota_cfg.clone(),
            CancellationToken::new(),
            None
        )
        .await,
        Err(OtaError::ActiveControllerHeld(_))
    ));
    engine.force_release_control().await;
    // Drain RESTORE_STANDBY from force_release_control
    let _ = hw_rx.try_recv();

    // Responder task simulating Receiver Hub seeing ENTER_OTA:<id> and rebooting box as FW 2.1
    let engine_hub = Arc::clone(&engine);
    let hub_task = tokio::spawn(async move {
        while let Some(cmd) = hw_rx.recv().await {
            if let Some(id_str) = cmd.strip_prefix("ENTER_OTA:") {
                if let Ok(id) = id_str.trim().parse::<u8>() {
                    let eng = Arc::clone(&engine_hub);
                    tokio::spawn(async move {
                        tokio::time::sleep(Duration::from_millis(180)).await;
                        eng.on_hub_line(&format!("BOX_ID:{id}:CONNECTED"));
                        eng.on_hub_line(&format!("BOX_ID:{id}:FW:2.1"));
                    });
                }
            }
        }
    });

    // 3. Successful sequential 2-box Auto-OTA + SHA-256 + original Wi-Fi restore
    ota_cfg.expected_sha256 = Some(expected_sha);
    ota_cfg.target_version = Some("2.1".to_string());
    ota_cfg.softap_poll_interval = Duration::from_millis(20);
    let (prog_tx, mut prog_rx) = mpsc::channel(64);
    let results = run_bulk_ota(
        engine.clone(),
        &wifi,
        ota_cfg.clone(),
        CancellationToken::new(),
        Some(prog_tx),
    )
    .await
    .unwrap();

    assert_eq!(results.len(), 2);
    assert_eq!(
        results[0].outcome,
        OtaBoxOutcome::Updated {
            fw_version: Some("2.1".to_string())
        }
    );
    assert_eq!(
        results[1].outcome,
        OtaBoxOutcome::Updated {
            fw_version: Some("2.1".to_string())
        }
    );
    assert_eq!(received_uploads.lock().unwrap().len(), 2);
    let wifi_calls = wifi.calls.lock().unwrap().clone();
    assert_eq!(
        wifi_calls,
        vec![
            "join:QuestHub-Box-1",
            "join:QuestHub-Box-2",
            "restore:PartyWifi"
        ]
    );

    let mut saw_upload_progress = false;
    while let Ok(ev) = prog_rx.try_recv() {
        if matches!(
            ev,
            OtaProgressEvent::BoxPhase {
                phase: OtaBoxPhase::Uploading { .. },
                ..
            }
        ) {
            saw_upload_progress = true;
        }
    }
    assert!(saw_upload_progress);

    // 4. Guided Wi-Fi fallback + pre-cancelled token restores original Wi-Fi & skips remaining box
    let wifi_fail = MockWifi {
        current: Some("PartyWifi".to_string()),
        fail_join: true,
        calls: Mutex::new(Vec::new()),
    };
    let cancel = CancellationToken::new();
    let (prog_tx2, mut prog_rx2) = mpsc::channel(64);
    let mut cfg_single = BulkOtaConfig::new(vec![1, 2], "fw.bin".to_string(), fw_bytes);
    cfg_single.ota_base_url = softap_url;
    cfg_single.target_version = Some("2.1".to_string());
    cfg_single.softap_poll_interval = Duration::from_millis(20);

    // Cancel after Box 1 finishes
    let cancel_trigger = cancel.clone();
    let results2 = tokio::join!(
        run_bulk_ota(engine.clone(), &wifi_fail, cfg_single, cancel, Some(prog_tx2)),
        async move {
            let mut saw_manual_prompt = false;
            while let Some(ev) = prog_rx2.recv().await {
                if matches!(
                    ev,
                    OtaProgressEvent::BoxPhase {
                        phase: OtaBoxPhase::AwaitingManualWifi { .. },
                        ..
                    }
                ) {
                    saw_manual_prompt = true;
                }
                if let OtaProgressEvent::BoxFinished { result } = ev {
                    if result.box_id == 1 {
                        cancel_trigger.cancel();
                    }
                }
            }
            assert!(saw_manual_prompt);
        }
    )
    .0
    .unwrap();

    assert_eq!(results2[0].box_id, 1);
    assert!(matches!(results2[0].outcome, OtaBoxOutcome::Updated { .. }));
    assert_eq!(results2[1].box_id, 2);
    assert_eq!(results2[1].outcome, OtaBoxOutcome::Skipped);
    assert!(wifi_fail
        .calls
        .lock()
        .unwrap()
        .contains(&"restore:PartyWifi".to_string()));

    hub_task.abort();
    softap_task.abort();
}

#[tokio::test]
async fn receiver_hub_ota_uploads_restores_wifi_and_verifies_hub_fw() {
    let fw_bytes = sample_valid_firmware(1024 * 12);
    let expected_sha = hex::encode(Sha256::digest(&fw_bytes));

    let received_uploads: Arc<Mutex<Vec<usize>>> = Arc::new(Mutex::new(Vec::new()));
    let uploads_ref = Arc::clone(&received_uploads);
    let softap_app = Router::new()
        .route("/", get(|| async { (StatusCode::OK, "Hub OTA Ready") }))
        .route(
            "/update",
            post(move |headers: HeaderMap, body: Bytes| {
                let u = Arc::clone(&uploads_ref);
                async move {
                    assert!(headers.contains_key(header::CONTENT_LENGTH));
                    u.lock().unwrap().push(body.len());
                    (StatusCode::OK, "OK")
                }
            }),
        );
    let softap_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let softap_url = format!("http://{}", softap_listener.local_addr().unwrap());
    let softap_task = tokio::spawn(async move {
        let _ = axum::serve(softap_listener, softap_app).await;
    });

    let engine = DriverEngine::new(DriverConfig::default());
    let (hw_tx, mut hw_rx) = mpsc::channel::<String>(16);
    engine
        .attach_hardware_transport(TransportKind::Serial, "MOCK".to_string(), None, hw_tx)
        .await;

    let engine_hub = Arc::clone(&engine);
    let hub_task = tokio::spawn(async move {
        while let Some(cmd) = hw_rx.recv().await {
            if cmd == "ENTER_HUB_OTA" {
                let eng = Arc::clone(&engine_hub);
                tokio::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(80)).await;
                    eng.on_hub_line("SYSTEM_MSG:HUB_FW:2.2");
                });
            }
        }
    });

    let wifi = MockWifi {
        current: Some("PartyWifi".to_string()),
        fail_join: false,
        calls: Mutex::new(Vec::new()),
    };
    let mut cfg = ReceiverOtaConfig::new("firmware-receiver-v2.2.bin".to_string(), fw_bytes);
    cfg.expected_sha256 = Some(expected_sha);
    cfg.expected_version = Some((2, 2));
    cfg.ota_base_url = softap_url;
    cfg.enter_ap_delay = Duration::from_millis(10);
    cfg.softap_poll_interval = Duration::from_millis(10);
    cfg.reconnect_timeout = Duration::from_secs(3);

    let phases = Arc::new(Mutex::new(Vec::new()));
    let phases_ref = Arc::clone(&phases);
    let outcome = run_receiver_ota(
        engine.clone(),
        &wifi,
        cfg,
        CancellationToken::new(),
        move |ph| {
            phases_ref.lock().unwrap().push(ph);
        },
    )
    .await
    .unwrap();

    assert_eq!(
        outcome,
        OtaBoxOutcome::Updated {
            fw_version: Some("2.2".to_string())
        }
    );
    assert_eq!(received_uploads.lock().unwrap().len(), 1);
    assert_eq!(
        wifi.calls.lock().unwrap().clone(),
        vec!["join:QuestHub-Receiver", "restore:PartyWifi"]
    );
    assert_eq!(
        engine.snapshot().transport.hub_fw_version.as_deref(),
        Some("2.2")
    );
    assert!(phases
        .lock()
        .unwrap()
        .iter()
        .any(|p| matches!(p, OtaBoxPhase::VerifyingReboot)));

    hub_task.abort();
    softap_task.abort();
}

#[test]
fn update_availability_respects_online_state_hub_version_and_test_mode() {
    let make_rel = |version: &str, major: u32, minor: u32| ButtonBoxRelease {
        tag_name: format!("firmware-v{version}"),
        version: version.to_string(),
        major,
        minor,
        asset_name: format!("fw-v{version}.bin"),
        download_url: "https://example.invalid/fw.bin".to_string(),
        size_bytes: 1024,
        sha256_url: None,
    };
    let make_box = |box_id: u8, online: bool, fw_version: Option<&str>| DeviceState {
        box_id,
        kind: quest_driver_protocol::DeviceKind::ButtonBox,
        capabilities: 0,
        name: None,
        source: quest_driver_protocol::DeviceSource::Physical,
        online,
        status: BoxStatus::Idle,
        locked: false,
        color: RgbColor::new(0, 128, 255),
        animation: AnimationMode::Breathing,
        brightness: 200,
        anim_param: 0,
        fw_version: fw_version.map(ToOwned::to_owned),
        last_seen_ms: 100,
        bomb: None,
        quest_box: None,
    };
    let make_transport = |state: TransportState, hub_fw: Option<&str>| TransportStatus {
        state,
        kind: TransportKind::Serial,
        target: Some("/dev/cu.mock".to_string()),
        display_name: Some("Mock Hub".to_string()),
        reconnect_attempt: 0,
        last_rx_ms: Some(100),
        error: None,
        hub_fw_version: hub_fw.map(ToOwned::to_owned),
        hub_radio: None,
    };

    let rel_box_21 = make_rel("2.1", 2, 1);
    let rel_rx_22 = make_rel("2.2", 2, 2);

    // Hub 2.1 vs latest receiver 2.2 with up-to-date box -> Hub update triggers CTA
    let snap_hub_only = StateSnapshot {
        protocol_version: PROTOCOL_VERSION,
        driver_version: "0.1.1".to_string(),
        transport: make_transport(TransportState::Connected, Some("2.1")),
        controller: None,
        test_mode: false,
        paused: false,
        probing_box_id: None,
        devices: vec![make_box(1, true, Some("2.1"))],
    };
    assert!(receiver_has_available_update(
        &snap_hub_only.transport,
        Some(&rel_rx_22)
    ));
    assert!(any_update_available(
        &snap_hub_only,
        Some(&rel_box_21),
        Some(&rel_rx_22)
    ));

    // Hub 2.2 vs latest receiver 2.2 -> no Hub update
    assert!(!receiver_has_available_update(
        &make_transport(TransportState::Connected, Some("2.2")),
        Some(&rel_rx_22)
    ));

    // Legacy Hub (hub_fw_version: None) -> cannot run wireless Hub OTA
    assert!(!receiver_has_available_update(
        &make_transport(TransportState::Connected, None),
        Some(&rel_rx_22)
    ));

    // Offline boxes (2.0 or Legacy None) must NOT be flagged as updatable
    let offline_v20 = make_box(1, false, Some("2.0"));
    let offline_legacy = make_box(2, false, None);
    assert!(!box_has_available_update(&offline_v20, Some(&rel_box_21)));
    assert!(!box_has_available_update(&offline_legacy, Some(&rel_box_21)));
    let snap_offline_only = StateSnapshot {
        transport: make_transport(TransportState::Connected, Some("2.2")),
        devices: vec![offline_v20, offline_legacy],
        ..snap_hub_only.clone()
    };
    assert!(!any_update_available(
        &snap_offline_only,
        Some(&rel_box_21),
        Some(&rel_rx_22)
    ));

    // Online box 2.0 -> update available; online box 2.1 -> up to date
    let online_v20 = make_box(1, true, Some("2.0"));
    let online_v21 = make_box(2, true, Some("2.1"));
    assert!(box_has_available_update(&online_v20, Some(&rel_box_21)));
    assert!(!box_has_available_update(&online_v21, Some(&rel_box_21)));
    let snap_box_only = StateSnapshot {
        transport: make_transport(TransportState::Connected, Some("2.2")),
        devices: vec![online_v20.clone(), online_v21],
        ..snap_hub_only.clone()
    };
    assert!(any_update_available(
        &snap_box_only,
        Some(&rel_box_21),
        Some(&rel_rx_22)
    ));

    // None releases -> nothing available
    assert!(!box_has_available_update(&online_v20, None));
    assert!(!receiver_has_available_update(
        &make_transport(TransportState::Connected, Some("2.1")),
        None
    ));
    assert!(!any_update_available(&snap_hub_only, None, None));

    // Test mode or Disconnected transport -> never flag updates
    let snap_test = StateSnapshot {
        test_mode: true,
        ..snap_hub_only.clone()
    };
    assert!(!any_update_available(
        &snap_test,
        Some(&rel_box_21),
        Some(&rel_rx_22)
    ));
    let snap_disc = StateSnapshot {
        transport: make_transport(TransportState::Disconnected, Some("2.1")),
        ..snap_hub_only
    };
    assert!(!any_update_available(
        &snap_disc,
        Some(&rel_box_21),
        Some(&rel_rx_22)
    ));
}

#[tokio::test]
async fn multi_kind_release_catalog_and_per_kind_bulk_ota_ssids() {
    use quest_driver_core::ota::{any_catalog_update_available, device_has_available_update};
    use quest_driver_protocol::DeviceKind;
    use std::collections::HashMap;

    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let base = format!("http://{addr}");
    let base_srv = base.clone();

    let app = Router::new().route(
        "/repos/vlevshits/hello-party-quest/releases",
        get(move || {
            let b = base_srv.clone();
            async move {
                let body = json!([
                    {
                        "tag_name": "platform-v3.0",
                        "draft": false,
                        "assets": [
                            { "name": "firmware-receiver-v3.0.bin", "size": 1000, "browser_download_url": format!("{b}/rx.bin") },
                            { "name": "firmware-button-box-v3.0.bin", "size": 1000, "browser_download_url": format!("{b}/box.bin") },
                            { "name": "firmware-toy-bomb-v2.0.bin", "size": 1000, "browser_download_url": format!("{b}/bomb.bin") },
                            { "name": "firmware-quest-box-v2.0.bin", "size": 1000, "browser_download_url": format!("{b}/qbox.bin") }
                        ]
                    }
                ]);
                (StatusCode::OK, Json(body))
            }
        }),
    );
    let srv_task = tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });

    let cache_dir = std::env::temp_dir().join(format!("qh-ota-multi-{}", uuid::Uuid::new_v4()));
    let client = GitHubReleaseClient::new(base, Some(cache_dir.clone()));
    let ReleaseCatalogCheckResult::Found { catalog, .. } =
        client.check_latest_releases(None).await.unwrap()
    else {
        panic!("expected Found");
    };
    let catalog = *catalog;
    assert_eq!(catalog.receiver.as_ref().map(|r| r.version.as_str()), Some("3.0"));
    assert_eq!(
        catalog.for_kind(DeviceKind::ButtonBox).map(|r| r.asset_name.as_str()),
        Some("firmware-button-box-v3.0.bin")
    );
    assert_eq!(
        catalog.for_kind(DeviceKind::ToyBomb).map(|r| r.asset_name.as_str()),
        Some("firmware-toy-bomb-v2.0.bin")
    );
    assert_eq!(
        catalog.for_kind(DeviceKind::QuestBox).map(|r| r.asset_name.as_str()),
        Some("firmware-quest-box-v2.0.bin")
    );

    let bomb_dev = DeviceState {
        box_id: 5,
        kind: DeviceKind::ToyBomb,
        capabilities: 0,
        name: None,
        source: quest_driver_protocol::DeviceSource::Physical,
        online: true,
        status: BoxStatus::Idle,
        locked: false,
        color: RgbColor::new(0, 0, 0),
        animation: AnimationMode::Still,
        brightness: 0,
        anim_param: 0,
        fw_version: Some("1.9".to_string()),
        last_seen_ms: 100,
        bomb: None,
        quest_box: None,
    };
    assert!(device_has_available_update(&bomb_dev, &catalog));
    let snap = StateSnapshot {
        protocol_version: PROTOCOL_VERSION,
        driver_version: "0.1.5".to_string(),
        transport: TransportStatus {
            state: TransportState::Connected,
            kind: TransportKind::Serial,
            hub_fw_version: Some("3.0".to_string()),
            ..Default::default()
        },
        controller: None,
        test_mode: false,
        paused: false,
        probing_box_id: None,
        devices: vec![bomb_dev],
    };
    assert!(any_catalog_update_available(&snap, &catalog));

    // Per-kind BulkOtaConfig joins QuestHub-ToyBomb-<id> and QuestHub-QuestBox-<id>
    let mut bomb_fw = sample_valid_firmware(1024);
    bomb_fw[32] = 0xAA;
    let mut qbox_fw = sample_valid_firmware(1024);
    qbox_fw[32] = 0xBB;
    let received_bodies = Arc::new(Mutex::new(Vec::<Vec<u8>>::new()));
    let bodies_srv = Arc::clone(&received_bodies);
    let softap = Router::new()
        .route("/", get(|| async { (StatusCode::OK, "OK") }))
        .route(
            "/update",
            post(move |body: Bytes| {
                let b = Arc::clone(&bodies_srv);
                async move {
                    b.lock().unwrap().push(body.to_vec());
                    (StatusCode::OK, "OK")
                }
            }),
        );
    let ap_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let ap_url = format!("http://{}", ap_listener.local_addr().unwrap());
    let ap_task = tokio::spawn(async move {
        let _ = axum::serve(ap_listener, softap).await;
    });

    let engine = DriverEngine::new(DriverConfig::default());
    let (hw_tx, mut hw_rx) = mpsc::channel::<String>(32);
    engine
        .attach_hardware_transport(TransportKind::Serial, "MOCK".to_string(), None, hw_tx)
        .await;
    let eng_hub = Arc::clone(&engine);
    let hub_task = tokio::spawn(async move {
        while let Some(line) = hw_rx.recv().await {
            if let Some(id_str) = line.strip_prefix("ENTER_OTA:") {
                if let Ok(id) = id_str.trim().parse::<u8>() {
                    let e = Arc::clone(&eng_hub);
                    tokio::spawn(async move {
                        tokio::time::sleep(Duration::from_millis(120)).await;
                        e.on_hub_line(&format!("BOX_ID:{id}:CONNECTED"));
                        e.on_hub_line(&format!("BOX_ID:{id}:FW:2.0"));
                    });
                }
            }
        }
    });

    let wifi = MockWifi {
        current: Some("Home".to_string()),
        fail_join: false,
        calls: Mutex::new(Vec::new()),
    };
    let mut cfg = BulkOtaConfig::new(vec![5, 6], String::new(), Vec::new());
    cfg.device_kinds = HashMap::from([(5, DeviceKind::ToyBomb), (6, DeviceKind::QuestBox)]);
    cfg.firmware_by_kind = HashMap::from([
        (DeviceKind::ToyBomb, ("bomb.bin".to_string(), bomb_fw.clone())),
        (DeviceKind::QuestBox, ("qbox.bin".to_string(), qbox_fw.clone())),
    ]);
    cfg.target_version_by_kind = HashMap::from([
        (DeviceKind::ToyBomb, "2.0".to_string()),
        (DeviceKind::QuestBox, "2.0".to_string()),
    ]);
    cfg.ota_base_url = ap_url;
    cfg.softap_poll_interval = Duration::from_millis(20);
    cfg.softap_wait_timeout = Duration::from_secs(2);
    cfg.reboot_verify_timeout = Duration::from_secs(2);

    let results = run_bulk_ota(engine, &wifi, cfg, CancellationToken::new(), None)
        .await
        .unwrap();
    assert_eq!(results.len(), 2);
    for r in results {
        assert!(matches!(r.outcome, OtaBoxOutcome::Updated { .. }));
    }

    let calls = wifi.calls.lock().unwrap().clone();
    assert!(calls.contains(&"join:QuestHub-ToyBomb-5".to_string()));
    assert!(calls.contains(&"join:QuestHub-QuestBox-6".to_string()));
    let bodies = received_bodies.lock().unwrap();
    assert_eq!(bodies.len(), 2);
    assert!(bodies[0].windows(bomb_fw.len()).any(|w| w == bomb_fw.as_slice()));
    assert!(bodies[1].windows(qbox_fw.len()).any(|w| w == qbox_fw.as_slice()));

    hub_task.abort();
    ap_task.abort();
    srv_task.abort();
    let _ = std::fs::remove_dir_all(&cache_dir);
}
