use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::time::Duration;

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode};
use futures_util::{SinkExt, StreamExt};
use quest_driver_core::{build_router, serve, DriverConfig, DriverEngine};
use quest_driver_protocol::{DeviceSource, PROTOCOL_VERSION, TransportKind};
use serde_json::{json, Value};
use tokio::sync::mpsc;
use tokio_tungstenite::{connect_async, tungstenite::Message as WsMessage};
use tower::ServiceExt;

async fn recv_json(
    ws: &mut tokio_tungstenite::WebSocketStream<
        tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>,
    >,
) -> Value {
    let deadline = tokio::time::sleep(Duration::from_secs(3));
    tokio::pin!(deadline);
    tokio::select! {
        _ = &mut deadline => panic!("timed out waiting for ws json"),
        frame = ws.next() => {
            let msg = frame.expect("ws stream ended").expect("ws err");
            let WsMessage::Text(txt) = msg else {
                panic!("expected text frame, got {msg:?}");
            };
            serde_json::from_str(&txt).expect("valid json")
        }
    }
}

async fn recv_until_type(
    ws: &mut tokio_tungstenite::WebSocketStream<
        tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>,
    >,
    expected: &str,
) -> Value {
    let deadline = tokio::time::sleep(Duration::from_secs(3));
    tokio::pin!(deadline);
    loop {
        tokio::select! {
            _ = &mut deadline => panic!("timed out waiting for type='{expected}'"),
            frame = ws.next() => {
                let msg = frame.expect("ws stream ended").expect("ws err");
                if let WsMessage::Text(txt) = msg {
                    let v: Value = serde_json::from_str(&txt).expect("valid json");
                    if v.get("type").and_then(|x| x.as_str()) == Some(expected)
                        || v.get("t").and_then(|x| x.as_str()) == Some(expected)
                    {
                        return v;
                    }
                }
            }
        }
    }
}

#[tokio::test]
async fn lan_security_boundary_isolates_driver_api_from_phone_remote() {
    let cfg = DriverConfig {
        lan_enabled: false,
        phone_lan_enabled: true,
        phone_pin: "246810".to_string(),
        ..Default::default()
    };
    let engine = DriverEngine::new(cfg);
    engine.set_bound_port(4777);
    let app = build_router(engine);

    let remote_peer = ConnectInfo(SocketAddr::new(
        IpAddr::V4(Ipv4Addr::new(192, 168, 1, 77)),
        50000,
    ));

    // Off-host access to driver API endpoints must be 403 when lan_enabled == false
    for path in ["/state", "/schema", "/llms.txt"] {
        let mut req = Request::builder().uri(path).body(Body::empty()).unwrap();
        req.extensions_mut().insert(remote_peer);
        let resp = app.clone().oneshot(req).await.unwrap();
        assert_eq!(resp.status(), StatusCode::FORBIDDEN, "expected 403 on {path}");
    }

    // Off-host WebSocket upgrade to /ws must also be 403 when lan_enabled == false
    let mut ws_req = Request::builder()
        .method("GET")
        .uri("/ws")
        .version(axum::http::Version::HTTP_11)
        .header("Connection", "upgrade")
        .header("Upgrade", "websocket")
        .header("Sec-WebSocket-Version", "13")
        .header("Sec-WebSocket-Key", "dGhlIHNhbXBsZSBub25jZQ==")
        .body(Body::empty())
        .unwrap();
    ws_req.extensions_mut().insert(remote_peer);
    let ws_resp = app.clone().oneshot(ws_req).await.unwrap();
    assert_eq!(ws_resp.status(), StatusCode::FORBIDDEN, "expected 403 on /ws");

    // Off-host access to /remote must succeed with HTML
    let mut req = Request::builder().uri("/remote").body(Body::empty()).unwrap();
    req.extensions_mut().insert(remote_peer);
    let resp = app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = axum::body::to_bytes(resp.into_body(), 65536).await.unwrap();
    let html = String::from_utf8(body.to_vec()).unwrap();
    assert!(html.contains("Quest Hub Button"));
}

#[tokio::test]
async fn phone_only_mode_works_end_to_end_without_receiver() {
    let cfg = DriverConfig {
        phone_lan_enabled: true,
        phone_pin: "112233".to_string(),
        ..Default::default()
    };
    let engine = DriverEngine::new(cfg);
    let srv = serve(
        engine.clone(),
        SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 0),
    )
    .await
    .unwrap();
    let port = srv.local_addr.port();

    // Connect game app client on /ws
    let (mut game_ws, _) = connect_async(format!("ws://127.0.0.1:{port}/ws"))
        .await
        .unwrap();
    game_ws
        .send(WsMessage::Text(
            json!({
                "req_id": "h1",
                "type": "hello",
                "client_name": "TestGame",
                "protocol_version": PROTOCOL_VERSION
            })
            .to_string()
            .into(),
        ))
        .await
        .unwrap();
    let _hello = recv_until_type(&mut game_ws, "ack").await;

    // Connect smartphone on /remote/ws
    let (mut phone_ws, _) = connect_async(format!("ws://127.0.0.1:{port}/remote/ws"))
        .await
        .unwrap();
    phone_ws
        .send(WsMessage::Text(
            json!({"t": "join", "tok": "abc123def456", "name": "Alice"})
                .to_string()
                .into(),
        ))
        .await
        .unwrap();
    let joined = recv_json(&mut phone_ws).await;
    assert_eq!(joined["t"], "joined");
    assert_eq!(joined["id"], 1);
    assert_eq!(joined["name"], "Alice");

    // Game app sees DeviceConnected with PhoneLan source
    let conn_ev = recv_until_type(&mut game_ws, "device_connected").await;
    assert_eq!(conn_ev["device"]["box_id"], 1);
    assert_eq!(conn_ev["device"]["name"], "Alice");
    assert_eq!(conn_ev["device"]["source"], "phone_lan");

    // Health reports writable session even with no hardware hub
    assert!(engine.health(true).await.transport_connected);

    // Game app drives LEDs + flash + lock
    game_ws
        .send(WsMessage::Text(
            json!({
                "req_id": "sg",
                "type": "stage_go",
                "color": {"r": 0, "g": 255, "b": 0}
            })
            .to_string()
            .into(),
        ))
        .await
        .unwrap();
    let st_msg = recv_until_type(&mut phone_ws, "state").await;
    assert_eq!(st_msg["g"], 255);
    assert_eq!(st_msg["anim"], "circle");

    game_ws
        .send(WsMessage::Text(
            json!({
                "req_id": "fl",
                "type": "flash",
                "box_id": 1,
                "color": {"r": 255, "g": 255, "b": 0},
                "duration_ms": 300,
                "repeats": 2
            })
            .to_string()
            .into(),
        ))
        .await
        .unwrap();
    let fl_msg = recv_until_type(&mut phone_ws, "flash").await;
    assert_eq!(fl_msg["rep"], 2);

    // Phone presses, long-presses, and releases
    phone_ws
        .send(WsMessage::Text(json!({"t": "press"}).to_string().into()))
        .await
        .unwrap();
    let press_ev = recv_until_type(&mut game_ws, "button_pressed").await;
    assert_eq!(press_ev["box_id"], 1);

    phone_ws
        .send(WsMessage::Text(json!({"t": "long"}).to_string().into()))
        .await
        .unwrap();
    let long_ev = recv_until_type(&mut game_ws, "button_long_press").await;
    assert_eq!(long_ev["box_id"], 1);

    phone_ws
        .send(WsMessage::Text(json!({"t": "release"}).to_string().into()))
        .await
        .unwrap();
    let rel_ev = recv_until_type(&mut game_ws, "button_released").await;
    assert_eq!(rel_ev["box_id"], 1);

    // Lock phone -> press produces locked_fb and button_locked_attempt
    game_ws
        .send(WsMessage::Text(
            json!({"req_id": "lk", "type": "lock", "box_id": 1})
                .to_string()
                .into(),
        ))
        .await
        .unwrap();
    let lk_state = recv_until_type(&mut phone_ws, "state").await;
    assert_eq!(lk_state["locked"], true);

    phone_ws
        .send(WsMessage::Text(json!({"t": "press"}).to_string().into()))
        .await
        .unwrap();
    let _fb = recv_until_type(&mut phone_ws, "locked_fb").await;
    let attempt = recv_until_type(&mut game_ws, "button_locked_attempt").await;
    assert_eq!(attempt["box_id"], 1);

    // Host rename pushes to phone
    engine.set_box_name(1, Some("Team Spark".to_string())).await.unwrap();
    let renamed = recv_until_type(&mut phone_ws, "state").await;
    assert_eq!(renamed["name"], "Team Spark");

    // Reconnect with same token reclaims Box 1
    drop(phone_ws);
    tokio::time::sleep(Duration::from_millis(50)).await;
    let (mut phone_ws2, _) = connect_async(format!("ws://127.0.0.1:{port}/remote/ws"))
        .await
        .unwrap();
    phone_ws2
        .send(WsMessage::Text(
            json!({"t": "join", "tok": "abc123def456", "name": ""})
                .to_string()
                .into(),
        ))
        .await
        .unwrap();
    let rejoined = recv_json(&mut phone_ws2).await;
    assert_eq!(rejoined["t"], "joined");
    assert_eq!(rejoined["id"], 1);
    assert_eq!(rejoined["name"], "Team Spark");

    srv.shutdown.cancel();
}

#[tokio::test]
async fn hybrid_mode_fans_out_commands_and_avoids_physical_box_ids() {
    let engine = DriverEngine::new(DriverConfig::default());
    let (hw_tx, mut hw_rx) = mpsc::channel::<String>(32);
    engine
        .attach_hardware_transport(TransportKind::Serial, "/dev/null".into(), None, hw_tx)
        .await;
    // Physical hub reports Box 1 connected
    engine.on_hub_line("BOX_ID:1:CONNECTED");
    engine.on_hub_line("BOX_ID:1:STATUS:IDLE");

    let (phone_tx, mut phone_rx) = mpsc::channel(32);
    let (box_id, _sid, _joined) = engine.phone_join("tok-hybrid-1", "Bob", phone_tx).unwrap();
    assert_eq!(box_id, 2, "phone must skip occupied physical Box 1");

    let snap = engine.snapshot();
    assert_eq!(snap.devices.len(), 2);
    assert_eq!(snap.devices[0].source, DeviceSource::Physical);
    assert_eq!(snap.devices[1].source, DeviceSource::PhoneLan);

    // Broadcast command hits both physical writer and phone channel
    engine
        .execute_operator_command(quest_driver_protocol::ClientCommand::StageReady { color: None })
        .await;
    let hw_cmd = hw_rx.recv().await.unwrap();
    assert_eq!(hw_cmd, "STAGE_READY");
    let phone_msg = phone_rx.recv().await.unwrap();
    assert!(matches!(
        phone_msg,
        quest_driver_core::phone_remote::PhoneServerMsg::State { id: 2, .. }
    ));

    // Single-box command targeting LAN phone does NOT leak to physical hub
    engine
        .execute_operator_command(quest_driver_protocol::ClientCommand::Lock { box_id: 2 })
        .await;
    assert!(hw_rx.try_recv().is_err(), "LAN phone lock must not leak to hardware");
}

#[tokio::test]
async fn player_rename_slot_cap_and_phase2_hub_ap_codec_roundtrip() {
    let engine = DriverEngine::new(DriverConfig::default());
    let mut events = engine.subscribe_events();

    // Fill all 10 slots
    let mut txs = Vec::new();
    let mut sid1 = 0u64;
    for i in 1..=10 {
        let (tx, _rx) = mpsc::channel(8);
        let (id, sid, _joined) = engine
            .phone_join(&format!("tok-cap-{i:02}"), &format!("Player {i}"), tx.clone())
            .unwrap();
        assert_eq!(id, i);
        if i == 1 {
            sid1 = sid;
        }
        txs.push(tx);
    }

    // 11th phone must be rejected as full
    let (tx11, _rx11) = mpsc::channel(8);
    let err = engine.phone_join("tok-cap-11", "Overflow", tx11).unwrap_err();
    assert_eq!(err.0, "full");

    // Player-initiated rename emits DeviceUpdated
    engine.phone_set_name(1, sid1, "Renamed One");
    let mut saw_rename = false;
    while let Ok(msg) = events.try_recv() {
        if let quest_driver_protocol::ServerMessage::DeviceUpdated { device, .. } = msg {
            if device.box_id == 1 && device.name.as_deref() == Some("Renamed One") {
                saw_rename = true;
                break;
            }
        }
    }
    assert!(saw_rename, "expected DeviceUpdated for player-initiated rename");

    // Phase 2 Hub AP codec & engine lines
    let hub_engine = DriverEngine::new(DriverConfig::default());
    let (hw_tx, mut hw_rx) = mpsc::channel::<String>(16);
    hub_engine
        .attach_hardware_transport(TransportKind::Serial, "/dev/null".into(), None, hw_tx)
        .await;
    hub_engine.on_hub_line("BOX_ID:3:CONNECTED");
    hub_engine.on_hub_line("BOX_ID:3:SOURCE:PHONE");
    hub_engine.on_hub_line("BOX_ID:3:NAME:Bob");
    hub_engine.on_hub_line("SYSTEM_MSG:PHONE_AP:ON:QuestHub-Play:abcd1234:192.168.4.1");

    let snap = hub_engine.snapshot();
    let dev3 = snap.devices.iter().find(|d| d.box_id == 3).unwrap();
    assert_eq!(dev3.source, DeviceSource::PhoneHub);
    assert_eq!(dev3.name.as_deref(), Some("Bob"));

    let ap = hub_engine.phone_ap_status();
    assert!(ap.active);
    assert_eq!(ap.ssid, "QuestHub-Play");
    assert_eq!(ap.password, "abcd1234");
    assert_eq!(ap.ip, "192.168.4.1");
    assert!(ap.error.is_none());

    // Host rename on PhoneHub forwards SET_NAME:<id>:<name> to hardware_tx
    hub_engine
        .set_box_name(3, Some("Blue".to_string()))
        .await
        .unwrap();
    assert_eq!(hw_rx.recv().await.unwrap(), "SET_NAME:3:Blue");

    hub_engine.on_hub_line("SYSTEM_MSG:PHONE_AP:OFF");
    assert!(!hub_engine.phone_ap_status().active);

    hub_engine.on_hub_line("SYSTEM_MSG:PHONE_AP:ERROR:USB_SERIAL_REQUIRED");
    let ap_err = hub_engine.phone_ap_status();
    assert!(!ap_err.active);
    assert_eq!(ap_err.error.as_deref(), Some("USB_SERIAL_REQUIRED"));
}

#[tokio::test]
async fn receiver_phone_ap_checks_minimum_firmware_version() {
    use quest_driver_core::{hub_fw_meets_min, HubFwSupport, MIN_HUB_FW_PHONE_AP};

    assert_eq!(MIN_HUB_FW_PHONE_AP, (2, 3));
    assert_eq!(
        hub_fw_meets_min(Some("2.2"), MIN_HUB_FW_PHONE_AP),
        HubFwSupport::Unsupported {
            current: "2.2".to_string(),
            required: (2, 3),
        }
    );
    assert_eq!(
        hub_fw_meets_min(Some("2.3"), MIN_HUB_FW_PHONE_AP),
        HubFwSupport::Supported
    );
    assert_eq!(
        hub_fw_meets_min(Some("3.0"), MIN_HUB_FW_PHONE_AP),
        HubFwSupport::Supported
    );
    assert_eq!(
        hub_fw_meets_min(None, MIN_HUB_FW_PHONE_AP),
        HubFwSupport::Unknown { required: (2, 3) }
    );

    let engine = DriverEngine::new(DriverConfig::default());
    let (hw_tx, mut hw_rx) = mpsc::channel::<String>(8);
    engine
        .attach_hardware_transport(TransportKind::Serial, "/dev/null".into(), None, hw_tx)
        .await;

    // Firmware 2.2 must block PHONE_AP:ON and record error message
    engine.on_hub_line("SYSTEM_MSG:HUB_FW:2.2");
    let err = engine.start_receiver_phone_ap().await.unwrap_err();
    assert!(err.contains("v2.2") && err.contains("v2.3"), "unexpected err: {err}");
    assert!(hw_rx.try_recv().is_err(), "PHONE_AP:ON must not be sent to FW 2.2");
    assert!(engine.phone_ap_status().error.as_deref().unwrap().contains("v2.3"));

    // Firmware 2.3 clears error and sends SET_LANG + PHONE_AP:ON
    engine.on_hub_line("SYSTEM_MSG:HUB_FW:2.3");
    engine.start_receiver_phone_ap().await.unwrap();
    let lang_cmd = hw_rx.recv().await.unwrap();
    assert_eq!(lang_cmd, "SET_LANG:en");
    let sent = hw_rx.recv().await.unwrap();
    assert!(sent.starts_with("PHONE_AP:ON:"));
    assert!(engine.phone_ap_status().error.is_none());

    // Live language change broadcasts SET_LANG to Receiver Hub
    engine.set_language("ru").await;
    assert_eq!(hw_rx.recv().await.unwrap(), "SET_LANG:ru");
}

#[tokio::test]
async fn language_sync_updates_lan_phones() {
    let engine = DriverEngine::new(DriverConfig::default());
    let (tx, mut rx) = mpsc::channel(8);
    let (_box_id, _sid, joined) = engine
        .phone_join("tok-lang-1", "Anna", tx)
        .expect("join phone");
    let joined_json = serde_json::to_value(&joined).unwrap();
    assert_eq!(joined_json["lang"], "en");

    engine.set_language("ru").await;
    let msg = rx.recv().await.expect("lang push");
    let json = serde_json::to_value(&msg).unwrap();
    assert_eq!(json["t"], "lang");
    assert_eq!(json["v"], "ru");
}

#[test]
fn non_physical_buttons_never_request_firmware_updates() {
    use quest_driver_core::ota::{any_update_available, box_has_available_update, ButtonBoxRelease};
    use quest_driver_protocol::{
        AnimationMode, BoxStatus, DeviceState, RgbColor, StateSnapshot, TransportState,
        TransportStatus,
    };

    let rel_box = ButtonBoxRelease {
        tag_name: "box-v2.1".to_string(),
        version: "2.1".to_string(),
        major: 2,
        minor: 1,
        asset_name: "fw-v2.1.bin".to_string(),
        download_url: "https://example.invalid/fw.bin".to_string(),
        size_bytes: 1024,
        sha256_url: None,
    };

    let mk = |box_id: u8, source: DeviceSource| DeviceState {
        box_id,
        kind: quest_driver_protocol::DeviceKind::ButtonBox,
        capabilities: 0,
        name: None,
        source,
        online: true,
        status: BoxStatus::Idle,
        locked: false,
        color: RgbColor::new(0, 128, 255),
        animation: AnimationMode::Breathing,
        brightness: 200,
        anim_param: 0,
        fw_version: None,
        last_seen_ms: 100,
        bomb: None,
        quest_box: None,
    };

    let phone_lan = mk(1, DeviceSource::PhoneLan);
    let phone_hub = mk(2, DeviceSource::PhoneHub);
    let virt = mk(3, DeviceSource::Virtual);
    let phys = mk(4, DeviceSource::Physical);

    assert!(!box_has_available_update(&phone_lan, Some(&rel_box)));
    assert!(!box_has_available_update(&phone_hub, Some(&rel_box)));
    assert!(!box_has_available_update(&virt, Some(&rel_box)));
    assert!(box_has_available_update(&phys, Some(&rel_box)));

    let snap = StateSnapshot {
        protocol_version: PROTOCOL_VERSION,
        driver_version: "0.1.3".to_string(),
        transport: TransportStatus {
            state: TransportState::Connected,
            kind: TransportKind::Serial,
            hub_fw_version: Some("2.3".to_string()),
            ..Default::default()
        },
        controller: None,
        test_mode: false,
        paused: false,
        probing_box_id: None,
        devices: vec![phone_lan, phone_hub, virt],
    };
    assert!(!any_update_available(&snap, Some(&rel_box), None));
}
