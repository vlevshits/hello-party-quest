use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::time::Duration;

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{header, Request, StatusCode};
use futures_util::{SinkExt, StreamExt};
use quest_driver_core::{build_router, serve, DriverConfig, DriverEngine};
use quest_driver_protocol::{BoxStatus, ErrorCode, PROTOCOL_VERSION};
use serde_json::{json, Value};
use tokio_tungstenite::{connect_async, tungstenite::Message as WsMessage};
use tower::ServiceExt;

async fn read_ack(
    ws: &mut tokio_tungstenite::WebSocketStream<
        tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>,
    >,
    req_id: &str,
) -> Value {
    let deadline = tokio::time::sleep(Duration::from_secs(3));
    tokio::pin!(deadline);
    loop {
        tokio::select! {
            _ = &mut deadline => panic!("timed out waiting for ack req_id='{req_id}'"),
            msg = ws.next() => {
                let frame = msg.expect("ws stream ended").expect("ws read error");
                if let WsMessage::Text(txt) = frame {
                    let val: Value = serde_json::from_str(&txt).expect("valid json");
                    if val.get("type").and_then(|v| v.as_str()) == Some("ack")
                        && val.get("req_id").and_then(|v| v.as_str()) == Some(req_id)
                    {
                        return val;
                    }
                }
            }
        }
    }
}

async fn read_until_type(
    ws: &mut tokio_tungstenite::WebSocketStream<
        tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>,
    >,
    expected_type: &str,
) -> Value {
    let deadline = tokio::time::sleep(Duration::from_secs(3));
    tokio::pin!(deadline);
    loop {
        tokio::select! {
            _ = &mut deadline => panic!("timed out waiting for WS message '{expected_type}'"),
            msg = ws.next() => {
                let frame = msg.expect("ws stream ended").expect("ws read error");
                if let WsMessage::Text(txt) = frame {
                    let val: Value = serde_json::from_str(&txt).expect("valid json");
                    if val.get("type").and_then(|v| v.as_str()) == Some(expected_type) {
                        return val;
                    }
                }
            }
        }
    }
}

#[tokio::test]
async fn http_discovery_mcp_and_lan_security_boundaries() {
    let cfg = DriverConfig {
        lan_enabled: true,
        lan_pin: "654321".to_string(),
        ..Default::default()
    };
    let engine = DriverEngine::new(cfg);
    engine.set_bound_port(4777);
    let app = build_router(engine.clone());

    // 1. /health (unauth)
    let mut req = Request::builder()
        .uri("/health")
        .body(Body::empty())
        .unwrap();
    req.extensions_mut()
        .insert(ConnectInfo(SocketAddr::new(IpAddr::V4(Ipv4Addr::new(192, 168, 1, 50)), 40000)));
    let resp = app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let bytes = axum::body::to_bytes(resp.into_body(), 65536).await.unwrap();
    let health: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(health["ok"], true);
    assert_eq!(health["protocol_version"], PROTOCOL_VERSION);
    assert_eq!(health["auth_required"], true);

    // 2. /schema returns draft 2020-12
    let mut req = Request::builder()
        .uri("/schema")
        .body(Body::empty())
        .unwrap();
    req.extensions_mut()
        .insert(ConnectInfo(SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 40001)));
    let resp = app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let bytes = axum::body::to_bytes(resp.into_body(), 524_288).await.unwrap();
    let schema: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(
        schema["$schema"],
        "https://json-schema.org/draft/2020-12/schema"
    );
    assert!(schema["$defs"].get("HealthResponse").is_some());
    assert!(schema["properties"].get("health_response").is_some());
    assert_eq!(schema["$defs"]["DeviceState"]["properties"]["box_id"]["minimum"], 1);
    assert_eq!(schema["$defs"]["DeviceState"]["properties"]["box_id"]["maximum"], 20);

    // 3. /llms.txt renders LAN PIN notice when enabled, loopback-only notice when disabled,
    // plus stage/anim_param/AckData/pacing guidance
    let mut req = Request::builder()
        .uri("/llms.txt")
        .body(Body::empty())
        .unwrap();
    req.extensions_mut()
        .insert(ConnectInfo(SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 40002)));
    let resp = app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let txt = String::from_utf8(
        axum::body::to_bytes(resp.into_body(), 65536)
            .await
            .unwrap()
            .to_vec(),
    )
    .unwrap();
    assert!(txt.contains("ws://127.0.0.1:4777/ws"));
    assert!(txt.contains("ws://<lan-ip>:4777/ws?token=<PIN>"));
    assert!(txt.contains("highlight_winner"));
    assert!(txt.contains("anim_param"));
    assert!(txt.contains("Hardware Pacing / Rate Limits"));

    let loopback_app = build_router(DriverEngine::new(DriverConfig::default()));
    let mut loopback_req = Request::builder()
        .uri("/llms.txt")
        .body(Body::empty())
        .unwrap();
    loopback_req
        .extensions_mut()
        .insert(ConnectInfo(SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 40008)));
    let loopback_resp = loopback_app.oneshot(loopback_req).await.unwrap();
    assert_eq!(loopback_resp.status(), StatusCode::OK);
    let loopback_llms = String::from_utf8(
        axum::body::to_bytes(loopback_resp.into_body(), 65536)
            .await
            .unwrap()
            .to_vec(),
    )
    .unwrap();
    assert!(loopback_llms.contains("LAN: disabled (loopback only)"));
    assert!(!loopback_llms.contains("ws://127.0.0.1:4777/ws (loopback only)"));

    // 4. Non-loopback /state rejected without PIN (401), accepted with Bearer PIN (200)
    let mut req = Request::builder()
        .uri("/state")
        .body(Body::empty())
        .unwrap();
    req.extensions_mut()
        .insert(ConnectInfo(SocketAddr::new(IpAddr::V4(Ipv4Addr::new(192, 168, 1, 50)), 40003)));
    let resp = app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::UNAUTHORIZED);

    let mut req = Request::builder()
        .uri("/state")
        .header(header::AUTHORIZATION, "Bearer 654321")
        .body(Body::empty())
        .unwrap();
    req.extensions_mut()
        .insert(ConnectInfo(SocketAddr::new(IpAddr::V4(Ipv4Addr::new(192, 168, 1, 50)), 40004)));
    let resp = app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    // 5. POST /mcp rejects non-loopback (403) and Origin header (403), accepts loopback
    let mut req = Request::builder()
        .method("POST")
        .uri("/mcp")
        .body(Body::from(r#"{"jsonrpc":"2.0","id":1,"method":"tools/list"}"#))
        .unwrap();
    req.extensions_mut()
        .insert(ConnectInfo(SocketAddr::new(IpAddr::V4(Ipv4Addr::new(192, 168, 1, 50)), 40005)));
    assert_eq!(app.clone().oneshot(req).await.unwrap().status(), StatusCode::FORBIDDEN);

    let mut req = Request::builder()
        .method("POST")
        .uri("/mcp")
        .header(header::ORIGIN, "https://evil.example")
        .body(Body::from(r#"{"jsonrpc":"2.0","id":1,"method":"tools/list"}"#))
        .unwrap();
    req.extensions_mut()
        .insert(ConnectInfo(SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 40006)));
    assert_eq!(app.clone().oneshot(req).await.unwrap().status(), StatusCode::FORBIDDEN);

    // Loopback MCP tool flow: set_test_mode -> emulate_button_event -> send_hardware_command -> restore_standby
    let call_mcp = |payload: Value| {
        let app_ref = app.clone();
        async move {
            let mut req = Request::builder()
                .method("POST")
                .uri("/mcp")
                .header(header::HOST, "127.0.0.1:4777")
                .body(Body::from(payload.to_string()))
                .unwrap();
            req.extensions_mut()
                .insert(ConnectInfo(SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 40007)));
            let resp = app_ref.oneshot(req).await.unwrap();
            assert_eq!(resp.status(), StatusCode::OK);
            let bytes = axum::body::to_bytes(resp.into_body(), 262_144).await.unwrap();
            serde_json::from_slice::<Value>(&bytes).unwrap()
        }
    };

    let init_resp = call_mcp(json!({"jsonrpc":"2.0","id":0,"method":"initialize","params":{}})).await;
    let instructions = init_resp["result"]["instructions"]
        .as_str()
        .expect("initialize.result.instructions must be present");
    assert!(instructions.contains("questhub://protocol/llms.txt"));
    assert!(instructions.contains("questhub://protocol/schema.json"));
    assert!(instructions.contains("set_test_mode"));
    assert!(instructions.contains("emulate_button_event"));
    assert!(instructions.contains("restore_standby"));
    assert!(instructions.contains("force_control"));

    let tools_list = call_mcp(json!({"jsonrpc":"2.0","id":10,"method":"tools/list"})).await;
    let tools = tools_list["result"]["tools"].as_array().unwrap();
    let get_tool = |name: &str| {
        tools
            .iter()
            .find(|t| t["name"].as_str() == Some(name))
            .unwrap_or_else(|| panic!("missing tool {name}"))
    };
    let send_hw_tool = get_tool("send_hardware_command");
    let send_desc = send_hw_tool["description"].as_str().unwrap();
    assert!(send_desc.contains("questhub://protocol/schema.json"));
    assert!(send_desc.contains("$defs.ClientMessage"));
    assert!(!send_desc.contains("$defs.ClientCommand"));
    assert!(send_desc.contains("req_id"));
    assert!(send_desc.contains("force_control"));
    assert!(get_tool("get_driver_status")["description"]
        .as_str()
        .unwrap()
        .contains("questhub://state"));
    assert!(get_tool("list_devices")["description"]
        .as_str()
        .unwrap()
        .contains("questhub://state"));

    let res_list = call_mcp(json!({"jsonrpc":"2.0","id":1,"method":"resources/list"})).await;
    assert_eq!(res_list["result"]["resources"].as_array().unwrap().len(), 3);

    let set_tm = call_mcp(json!({
        "jsonrpc":"2.0","id":2,"method":"tools/call",
        "params":{"name":"set_test_mode","arguments":{"enabled":true,"box_count":3}}
    }))
    .await;
    assert_eq!(set_tm["result"]["isError"], false);
    assert_eq!(engine.snapshot().devices.len(), 3);

    let emu = call_mcp(json!({
        "jsonrpc":"2.0","id":3,"method":"tools/call",
        "params":{"name":"emulate_button_event","arguments":{"box_id":2,"event":"pressed"}}
    }))
    .await;
    assert_eq!(emu["result"]["isError"], false);

    let hw = call_mcp(json!({
        "jsonrpc":"2.0","id":4,"method":"tools/call",
        "params":{"name":"send_hardware_command","arguments":{"command":{"type":"lock","box_id":2}}}
    }))
    .await;
    assert_eq!(hw["result"]["isError"], false);
    assert!(engine.snapshot().devices.iter().find(|d| d.box_id == 2).unwrap().locked);

    let rst = call_mcp(json!({
        "jsonrpc":"2.0","id":5,"method":"tools/call",
        "params":{"name":"restore_standby","arguments":{}}
    }))
    .await;
    assert_eq!(rst["result"]["isError"], false);
    assert!(!engine.snapshot().devices.iter().find(|d| d.box_id == 2).unwrap().locked);
}

#[tokio::test]
async fn websocket_buzzer_duel_lease_takeover_and_disconnect_restore() {
    let engine = DriverEngine::new(DriverConfig::default());
    engine.set_test_mode(true, Some(4)).await;

    let bound = serve(engine.clone(), SocketAddr::from(([127, 0, 0, 1], 0)))
        .await
        .unwrap();
    let ws_url = format!("ws://{}/ws", bound.local_addr);

    let (mut ws1, _) = connect_async(&ws_url).await.unwrap();
    let (mut ws2, _) = connect_async(&ws_url).await.unwrap();

    // 1. Hello on both clients (ws2 subscribes to raw_rx)
    ws1.send(WsMessage::Text(
        json!({"type":"hello","req_id":"h1","client_name":"BuzzerGame","protocol_version":1}).to_string().into(),
    ))
    .await
    .unwrap();
    let ack1 = read_until_type(&mut ws1, "ack").await;
    assert_eq!(ack1["req_id"], "h1");
    assert_eq!(ack1["data"]["state"]["devices"].as_array().unwrap().len(), 4);

    ws2.send(WsMessage::Text(
        json!({"type":"hello","req_id":"h2","client_name":"Observer","protocol_version":1,"subscribe_raw":true}).to_string().into(),
    ))
    .await
    .unwrap();
    let ack2 = read_until_type(&mut ws2, "ack").await;
    assert_eq!(ack2["req_id"], "h2");

    // 2. ws1 claims control & runs stage_ready -> emulate_event(1, pressed) -> highlight_winner(1)
    ws1.send(WsMessage::Text(
        json!({"type":"claim_control","req_id":"c1"}).to_string().into(),
    ))
    .await
    .unwrap();
    let _ = read_ack(&mut ws1, "c1").await;

    ws1.send(WsMessage::Text(
        json!({"type":"stage_ready","req_id":"s1"}).to_string().into(),
    ))
    .await
    .unwrap();
    let _ = read_ack(&mut ws1, "s1").await;

    ws1.send(WsMessage::Text(
        json!({"type":"emulate_event","req_id":"e1","box_id":1,"event":"pressed"}).to_string().into(),
    ))
    .await
    .unwrap();
    let deadline = tokio::time::sleep(Duration::from_secs(3));
    tokio::pin!(deadline);
    let mut saw_raw_pressed = false;
    let mut saw_button_pressed = false;
    while !(saw_raw_pressed && saw_button_pressed) {
        tokio::select! {
            _ = &mut deadline => panic!("timed out waiting for raw_rx + button_pressed"),
            msg = ws2.next() => {
                if let Some(Ok(WsMessage::Text(txt))) = msg {
                    let val: Value = serde_json::from_str(&txt).unwrap();
                    if val["type"] == "raw_rx" && val["line"] == "BOX_ID:1:STATUS:PRESSED" {
                        saw_raw_pressed = true;
                    } else if val["type"] == "button_pressed" && val["box_id"] == 1 {
                        saw_button_pressed = true;
                    }
                }
            }
        }
    }

    ws1.send(WsMessage::Text(
        json!({"type":"highlight_winner","req_id":"w1","box_id":1}).to_string().into(),
    ))
    .await
    .unwrap();
    let _ = read_ack(&mut ws1, "w1").await;
    assert!(engine.snapshot().devices.iter().find(|d| d.box_id == 2).unwrap().locked);

    // 3. ws2 cannot mutate without force takeover
    ws2.send(WsMessage::Text(
        json!({"type":"lock_all","req_id":"bad1"}).to_string().into(),
    ))
    .await
    .unwrap();
    let err = read_until_type(&mut ws2, "error").await;
    assert_eq!(
        serde_json::from_value::<ErrorCode>(err["code"].clone()).unwrap(),
        ErrorCode::ControlHeldByAnother
    );

    // 4. ws2 forces takeover -> ws1 receives control_revoked
    ws2.send(WsMessage::Text(
        json!({"type":"claim_control","req_id":"c2","force":true}).to_string().into(),
    ))
    .await
    .unwrap();
    let revoked = read_until_type(&mut ws1, "control_revoked").await;
    assert_eq!(revoked["new_controller"]["client_name"], "Observer");

    // 5. ws2 closes unexpectedly -> driver automatically sends RESTORE_STANDBY and releases lease
    ws2.close(None).await.unwrap();
    drop(ws2);

    let deadline = tokio::time::sleep(Duration::from_secs(3));
    tokio::pin!(deadline);
    loop {
        tokio::select! {
            _ = &mut deadline => panic!("timed out waiting for control_changed(disconnected)"),
            msg = ws1.next() => {
                if let Some(Ok(WsMessage::Text(txt))) = msg {
                    let val: Value = serde_json::from_str(&txt).unwrap();
                    if val["type"] == "control_changed" && val["reason"] == "disconnected" {
                        assert!(val["controller"].is_null());
                        break;
                    }
                }
            }
        }
    }

    // Verify all boxes returned to unlocked Idle state
    let snap = engine.snapshot();
    assert!(snap.controller.is_none());
    assert!(snap.devices.iter().all(|d| !d.locked && d.status == BoxStatus::Idle));

    bound.shutdown.cancel();
    let _ = bound.task.await;
}

#[tokio::test]
async fn operator_helpers_list_promote_clear_and_bypass_lease() {
    let engine = DriverEngine::new(DriverConfig::default());
    engine.set_test_mode(true, Some(3)).await;

    let bound = serve(engine.clone(), SocketAddr::from(([127, 0, 0, 1], 0)))
        .await
        .unwrap();
    let ws_url = format!("ws://{}/ws", bound.local_addr);

    let (mut ws1, _) = connect_async(&ws_url).await.unwrap();
    let (mut ws2, _) = connect_async(&ws_url).await.unwrap();

    ws1.send(WsMessage::Text(
        json!({"type":"hello","req_id":"h1","client_name":"Alpha","protocol_version":1}).to_string().into(),
    ))
    .await
    .unwrap();
    let _ = read_ack(&mut ws1, "h1").await;

    ws2.send(WsMessage::Text(
        json!({"type":"hello","req_id":"h2","client_name":"Beta","protocol_version":1}).to_string().into(),
    ))
    .await
    .unwrap();
    let _ = read_ack(&mut ws2, "h2").await;

    ws1.send(WsMessage::Text(
        json!({"type":"claim_control","req_id":"c1"}).to_string().into(),
    ))
    .await
    .unwrap();
    let _ = read_ack(&mut ws1, "c1").await;

    let clients = engine.connected_clients();
    assert_eq!(clients.len(), 2);
    let alpha = clients.iter().find(|c| c.client_name == "Alpha").unwrap();
    let beta = clients.iter().find(|c| c.client_name == "Beta").unwrap();
    assert!(alpha.is_controller);
    assert!(!beta.is_controller);

    // Operator command succeeds WITHOUT overriding Alpha's lease
    let ack = engine
        .execute_operator_command(quest_driver_protocol::ClientCommand::Lock { box_id: 2 })
        .await;
    assert!(matches!(ack, quest_driver_protocol::ServerMessage::Ack { .. }));
    assert!(engine.snapshot().devices.iter().find(|d| d.box_id == 2).unwrap().locked);
    assert_eq!(
        engine.snapshot().controller.unwrap().client_id,
        alpha.client_id
    );

    // Promote Beta -> Alpha receives control_revoked
    let promoted = engine.promote_controller(&beta.client_id).await.unwrap();
    assert_eq!(promoted.client_name, "Beta");
    let revoked = read_until_type(&mut ws1, "control_revoked").await;
    assert_eq!(revoked["new_controller"]["client_name"], "Beta");

    // Console clearing
    assert!(!engine.console_entries().is_empty());
    engine.clear_console();
    assert!(engine.console_entries().is_empty());

    bound.shutdown.cancel();
    let _ = bound.task.await;
}

#[tokio::test]
async fn set_box_name_persists_stamps_snapshot_and_broadcasts_device_updated() {
    let mut initial_cfg = DriverConfig::default();
    initial_cfg.set_box_name(1, Some("Red Team".to_string()));
    let engine = DriverEngine::new(initial_cfg);
    engine.set_test_mode(true, Some(3)).await;

    // Box 1 inherits persisted name on connect/snapshot
    let snap = engine.snapshot();
    assert_eq!(
        snap.devices.iter().find(|d| d.box_id == 1).unwrap().name.as_deref(),
        Some("Red Team")
    );
    assert_eq!(
        snap.devices.iter().find(|d| d.box_id == 2).unwrap().name,
        None
    );

    let bound = serve(engine.clone(), SocketAddr::from(([127, 0, 0, 1], 0)))
        .await
        .unwrap();
    let ws_url = format!("ws://{}/ws", bound.local_addr);
    let (mut ws, _) = connect_async(&ws_url).await.unwrap();

    ws.send(WsMessage::Text(
        json!({"type":"hello","req_id":"h1","client_name":"Viewer","protocol_version":1})
            .to_string()
            .into(),
    ))
    .await
    .unwrap();
    let ack = read_ack(&mut ws, "h1").await;
    assert_eq!(ack["data"]["state"]["devices"][0]["name"], "Red Team");

    // Rename Box 2 -> broadcasts device_updated with new name and updates config
    let saved = engine
        .set_box_name(2, Some("  Blue Squad  ".to_string()))
        .await
        .unwrap();
    assert_eq!(saved.as_deref(), Some("Blue Squad"));

    let updated = read_until_type(&mut ws, "device_updated").await;
    assert_eq!(updated["device"]["box_id"], 2);
    assert_eq!(updated["device"]["name"], "Blue Squad");

    // Empty / whitespace clears name back to None
    let cleared = engine.set_box_name(2, Some("   ".to_string())).await.unwrap();
    assert!(cleared.is_none());
    let snap_after = engine.snapshot();
    assert!(snap_after
        .devices
        .iter()
        .find(|d| d.box_id == 2)
        .unwrap()
        .name
        .is_none());
    assert!(!engine.config.read().await.box_names.contains_key(&2));

    // ResetAll + clear_all_box_names wipes paired boxes and saved names
    let renamed = engine
        .set_box_name(1, Some("Team One".to_string()))
        .await
        .unwrap();
    assert_eq!(renamed.as_deref(), Some("Team One"));
    let reset_reply = engine
        .execute_operator_command(quest_driver_protocol::ClientCommand::ResetAll)
        .await;
    assert!(matches!(
        reset_reply,
        quest_driver_protocol::ServerMessage::Ack { .. }
    ));
    engine.clear_all_box_names().await;
    let snap_reset = engine.snapshot();
    assert!(snap_reset.devices.is_empty());
    assert!(engine.config.read().await.box_names.is_empty());

    bound.shutdown.cancel();
    let _ = bound.task.await;
}

#[tokio::test]
async fn non_loopback_ws_enforces_pin_and_closes_4001_on_bad_hello_token() {
    let cfg = DriverConfig {
        lan_enabled: true,
        lan_pin: "998877".to_string(),
        ..Default::default()
    };
    let engine = DriverEngine::new(cfg);
    engine.set_test_mode(true, Some(2)).await;

    // Inject non-loopback ConnectInfo(192.168.1.50:45000) to simulate a LAN client over 127.0.0.1:0
    let router = build_router(engine.clone()).layer(axum::middleware::from_fn(
        |mut req: Request<Body>, next: axum::middleware::Next| async move {
            req.extensions_mut().insert(ConnectInfo(SocketAddr::new(
                IpAddr::V4(Ipv4Addr::new(192, 168, 1, 50)),
                45000,
            )));
            next.run(req).await
        },
    ));

    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let task = tokio::spawn(async move {
        let _ = axum::serve(listener, router).await;
    });

    // 1. Invalid query token rejected at HTTP upgrade with 401
    let bad_url = format!("ws://{addr}/ws?token=000000");
    let err = connect_async(&bad_url).await.unwrap_err();
    assert!(err.to_string().contains("401"));

    // 2. Pending-hello socket with wrong hello.token receives unauthorized + 4001 close
    let pending_url = format!("ws://{addr}/ws");
    let (mut ws_bad, _) = connect_async(&pending_url).await.unwrap();
    ws_bad
        .send(WsMessage::Text(
            json!({"type":"hello","req_id":"h1","client_name":"LAN","protocol_version":1,"token":"wrong"})
                .to_string()
                .into(),
        ))
        .await
        .unwrap();
    let err_frame = read_until_type(&mut ws_bad, "error").await;
    assert_eq!(
        serde_json::from_value::<ErrorCode>(err_frame["code"].clone()).unwrap(),
        ErrorCode::Unauthorized
    );
    let close_msg = ws_bad.next().await.unwrap().unwrap();
    match close_msg {
        WsMessage::Close(Some(cf)) => assert_eq!(u16::from(cf.code), 4001),
        other => panic!("expected Close(4001), got {other:?}"),
    }

    // 3. Pending-hello socket with valid hello.token succeeds
    let (mut ws_ok, _) = connect_async(&pending_url).await.unwrap();
    ws_ok
        .send(WsMessage::Text(
            json!({"type":"hello","req_id":"h2","client_name":"LAN","protocol_version":1,"token":"998877"})
                .to_string()
                .into(),
        ))
        .await
        .unwrap();
    let ack = read_until_type(&mut ws_ok, "ack").await;
    assert_eq!(ack["req_id"], "h2");
    assert_eq!(ack["data"]["state"]["devices"].as_array().unwrap().len(), 2);

    task.abort();
}

#[tokio::test]
async fn mcp_emulate_button_event_does_not_compete_for_lease() {
    let engine = DriverEngine::new(DriverConfig::default());
    let bound = serve(engine.clone(), SocketAddr::from(([127, 0, 0, 1], 0)))
        .await
        .unwrap();
    let base_http = format!("http://{}/mcp", bound.local_addr);
    let ws_url = format!("ws://{}/ws", bound.local_addr);

    let mcp_call = |id: u64, method: &str, params: Value| {
        let endpoint = base_http.clone();
        let method = method.to_string();
        async move {
            let client = reqwest::Client::new();
            let resp = client
                .post(endpoint)
                .json(&json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "method": method,
                    "params": params
                }))
                .send()
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK);
            resp.json::<Value>().await.unwrap()
        }
    };

    // Enable Test Mode via MCP -> does not acquire lease
    let tm = mcp_call(
        1,
        "tools/call",
        json!({"name": "set_test_mode", "arguments": {"enabled": true, "box_count": 3}}),
    )
    .await;
    assert_eq!(tm["result"]["isError"], false);
    assert!(engine.snapshot().controller.is_none());

    // Failure case B: emulate_button_event before WS client writes must NOT steal/claim lease
    let emu_before = mcp_call(
        2,
        "tools/call",
        json!({"name": "emulate_button_event", "arguments": {"box_id": 1, "event": "pressed"}}),
    )
    .await;
    assert_eq!(emu_before["result"]["isError"], false);
    assert!(
        engine.snapshot().controller.is_none(),
        "emulate_button_event must stay out-of-band and leave lease unclaimed"
    );

    // Connect a game WS client, hello, and send stage_go -> auto-claims lease for GameClient
    let (mut ws, _) = connect_async(&ws_url).await.unwrap();
    ws.send(WsMessage::Text(
        json!({"type": "hello", "req_id": "h1", "client_name": "GameClient", "protocol_version": 1})
            .to_string()
            .into(),
    ))
    .await
    .unwrap();
    let _ = read_ack(&mut ws, "h1").await;

    ws.send(WsMessage::Text(
        json!({"type": "stage_go", "req_id": "g1"}).to_string().into(),
    ))
    .await
    .unwrap();
    let go_ack = read_ack(&mut ws, "g1").await;
    assert_eq!(go_ack["command"], "stage_go");
    assert_eq!(
        engine
            .snapshot()
            .controller
            .as_ref()
            .map(|c| c.client_name.as_str()),
        Some("GameClient")
    );

    // Failure case A: emulate_button_event while GameClient holds lease must still succeed
    // and deliver button_pressed to WS without failing control_held_by_another or revoking lease
    let emu_during = mcp_call(
        3,
        "tools/call",
        json!({"name": "emulate_button_event", "arguments": {"box_id": 1, "event": "pressed"}}),
    )
    .await;
    assert_eq!(emu_during["result"]["isError"], false);
    let ev = read_until_type(&mut ws, "button_pressed").await;
    assert_eq!(ev["box_id"], 1);
    assert_eq!(
        engine
            .snapshot()
            .controller
            .as_ref()
            .map(|c| c.client_name.as_str()),
        Some("GameClient")
    );

    bound.shutdown.cancel();
    let _ = bound.task.await;
}

#[tokio::test]
async fn emulate_event_works_in_test_mode_and_on_connected_hardware() {
    use quest_driver_protocol::{ClientCommand, EmulateEventKind, ServerMessage, TransportKind};

    let engine = DriverEngine::new(DriverConfig::default());
    let mut events = engine.subscribe_events();

    // 1. Disconnected: emulate_event returns NotConnected
    let disc_reply = engine
        .execute_operator_command(ClientCommand::EmulateEvent {
            box_id: 1,
            event: EmulateEventKind::Pressed,
        })
        .await;
    assert!(matches!(
        disc_reply,
        ServerMessage::Error {
            code: ErrorCode::NotConnected,
            ..
        }
    ));

    // 2. Test Mode: full Pressed -> LongPress -> Released sequence updates status and broadcasts events
    engine.set_test_mode(true, Some(2)).await;
    while events.try_recv().is_ok() {}

    for ev in [
        EmulateEventKind::Pressed,
        EmulateEventKind::LongPress,
        EmulateEventKind::Released,
    ] {
        let reply = engine
            .execute_operator_command(ClientCommand::EmulateEvent {
                box_id: 1,
                event: ev,
            })
            .await;
        assert!(matches!(reply, ServerMessage::Ack { .. }));
    }

    let mut seen_tm = Vec::new();
    while let Ok(msg) = events.try_recv() {
        match msg {
            ServerMessage::ButtonPressed { box_id: 1, .. } => seen_tm.push("pressed"),
            ServerMessage::ButtonLongPress { box_id: 1, .. } => {
                seen_tm.push("long_press")
            }
            ServerMessage::ButtonReleased { box_id: 1, .. } => {
                seen_tm.push("released")
            }
            _ => {}
        }
    }
    assert_eq!(seen_tm, vec!["pressed", "long_press", "released"]);
    assert_eq!(
        engine
            .snapshot()
            .devices
            .iter()
            .find(|d| d.box_id == 1)
            .unwrap()
            .status,
        BoxStatus::Idle
    );

    // 3. Connected physical transport: works for active box and emits button_locked_attempt when locked
    let (hw_tx, _hw_rx) = tokio::sync::mpsc::channel::<String>(16);
    engine
        .attach_hardware_transport(
            TransportKind::Serial,
            "/dev/tty.test".to_string(),
            None,
            hw_tx,
        )
        .await;
    engine.on_hub_line("BOX_ID:2:CONNECTED");
    engine.on_hub_line("BOX_ID:2:STATUS:IDLE");
    while events.try_recv().is_ok() {}

    for ev in [
        EmulateEventKind::Pressed,
        EmulateEventKind::LongPress,
        EmulateEventKind::Released,
    ] {
        let reply = engine
            .execute_operator_command(ClientCommand::EmulateEvent {
                box_id: 2,
                event: ev,
            })
            .await;
        assert!(matches!(reply, ServerMessage::Ack { .. }));
    }

    let mut seen_hw = Vec::new();
    while let Ok(msg) = events.try_recv() {
        match msg {
            ServerMessage::ButtonPressed { box_id: 2, .. } => seen_hw.push("pressed"),
            ServerMessage::ButtonLongPress { box_id: 2, .. } => {
                seen_hw.push("long_press")
            }
            ServerMessage::ButtonReleased { box_id: 2, .. } => {
                seen_hw.push("released")
            }
            _ => {}
        }
    }
    assert_eq!(seen_hw, vec!["pressed", "long_press", "released"]);

    // Locked physical box emits button_locked_attempt (after 15ms lookahead)
    engine.on_hub_line("BOX_ID:2:STATUS:LOCKED");
    while events.try_recv().is_ok() {}
    let locked_reply = engine
        .execute_operator_command(ClientCommand::EmulateEvent {
            box_id: 2,
            event: EmulateEventKind::Pressed,
        })
        .await;
    assert!(matches!(locked_reply, ServerMessage::Ack { .. }));
    tokio::time::sleep(Duration::from_millis(40)).await;
    let mut got_locked_attempt = false;
    while let Ok(msg) = events.try_recv() {
        if matches!(msg, ServerMessage::ButtonLockedAttempt { box_id: 2, .. }) {
            got_locked_attempt = true;
        }
    }
    assert!(got_locked_attempt);

    // Inactive box ID returns InvalidBoxId
    let inactive_reply = engine
        .execute_operator_command(ClientCommand::EmulateEvent {
            box_id: 9,
            event: EmulateEventKind::Pressed,
        })
        .await;
    assert!(matches!(
        inactive_reply,
        ServerMessage::Error {
            code: ErrorCode::InvalidBoxId,
            ..
        }
    ));
}

#[tokio::test]
async fn virtual_test_mode_toybomb_and_questbox_flows() {
    use quest_driver_protocol::{
        BombEventKind, BombGameState, BombWireKind, ClientCommand, DeviceKind, ServerMessage,
    };

    let engine = DriverEngine::new(DriverConfig::default());
    engine.set_test_mode(true, Some(1)).await;
    let mut events = engine.subscribe_events();

    let bomb_id = engine.spawn_virtual_prop(DeviceKind::ToyBomb).await.unwrap();
    let qbox_id = engine.spawn_virtual_prop(DeviceKind::QuestBox).await.unwrap();
    while events.try_recv().is_ok() {}

    // ToyBomb: set time -> start -> cut real wire -> Disarmed
    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::BombSetTime {
                box_id: bomb_id,
                duration_sec: 90,
            })
            .await,
        ServerMessage::Ack { .. }
    ));
    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::BombStart { box_id: bomb_id })
            .await,
        ServerMessage::Ack { .. }
    ));
    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::EmulateBombWireCut {
                box_id: bomb_id,
                wire: BombWireKind::Real,
            })
            .await,
        ServerMessage::Ack { .. }
    ));

    let mut saw_disarmed = false;
    while let Ok(msg) = events.try_recv() {
        if matches!(
            msg,
            ServerMessage::BombEvent {
                box_id,
                event: BombEventKind::Disarmed,
                ..
            } if box_id == bomb_id
        ) {
            saw_disarmed = true;
        }
    }
    assert!(saw_disarmed, "expected Disarmed BombEvent");

    // ToyBomb: reset -> start -> cut fake wire -> Exploded
    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::BombReset { box_id: bomb_id })
            .await,
        ServerMessage::Ack { .. }
    ));
    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::BombStart { box_id: bomb_id })
            .await,
        ServerMessage::Ack { .. }
    ));
    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::EmulateBombWireCut {
                box_id: bomb_id,
                wire: BombWireKind::Fake,
            })
            .await,
        ServerMessage::Ack { .. }
    ));
    let mut saw_exploded = false;
    while let Ok(msg) = events.try_recv() {
        if matches!(
            msg,
            ServerMessage::BombEvent {
                box_id,
                event: BombEventKind::Exploded,
                ..
            } if box_id == bomb_id
        ) {
            saw_exploded = true;
        }
    }
    assert!(saw_exploded, "expected Exploded BombEvent");
    let bomb_state = engine
        .snapshot()
        .devices
        .into_iter()
        .find(|d| d.box_id == bomb_id)
        .unwrap()
        .bomb
        .unwrap();
    assert_eq!(bomb_state.state, BombGameState::Fail);

    // QuestBox: unlock pulse, motor move, RFID auto-unlock toggle, RFID scan event
    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::QuestBoxUnlockPulse {
                box_id: qbox_id,
                mask: 0x01,
                duration_ms: Some(500),
            })
            .await,
        ServerMessage::Ack { .. }
    ));
    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::QuestBoxMotorMoveTo {
                box_id: qbox_id,
                position: 5000,
            })
            .await,
        ServerMessage::Ack { .. }
    ));
    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::QuestBoxRfidSetAutoUnlock {
                box_id: qbox_id,
                enabled: false,
            })
            .await,
        ServerMessage::Ack { .. }
    ));
    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::EmulateQuestBoxRfid {
                box_id: qbox_id,
                uid: "A1B2C3D4".to_string(),
                label: Some("Master".to_string()),
                authorized: Some(true),
                lock_mask: Some(0x01),
            })
            .await,
        ServerMessage::Ack { .. }
    ));

    let mut saw_rfid = false;
    while let Ok(msg) = events.try_recv() {
        if let ServerMessage::QuestBoxRfidScanned { box_id, scan, .. } = msg {
            if box_id == qbox_id && scan.uid == "A1 B2 C3 D4" && scan.authorized {
                saw_rfid = true;
            }
        }
    }
    assert!(saw_rfid, "expected QuestBoxRfidScanned event");
    let qb_state = engine
        .snapshot()
        .devices
        .into_iter()
        .find(|d| d.box_id == qbox_id)
        .unwrap()
        .quest_box
        .unwrap();
    assert_eq!(qb_state.motor_pos, 5000);
    assert!(!qb_state.rfid_auto_unlock);
    assert_eq!(
        qb_state.last_rfid.as_ref().map(|r| r.uid.as_str()),
        Some("A1 B2 C3 D4")
    );

    // QuestBox RFID card list sync: default Master Key + upsert + list + delete
    assert_eq!(qb_state.cards.len(), 1);
    assert_eq!(qb_state.cards[0].uid, "04 A1 B2 C3");

    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::QuestBoxRfidUpsertCard {
                box_id: qbox_id,
                uid: "11 22 33 44".to_string(),
                label: "Lab Key".to_string(),
                lock_mask: 0x03,
            })
            .await,
        ServerMessage::Ack { .. }
    ));
    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::QuestBoxRfidListCards { box_id: qbox_id })
            .await,
        ServerMessage::Ack { .. }
    ));
    let qb_after_upsert = engine
        .snapshot()
        .devices
        .into_iter()
        .find(|d| d.box_id == qbox_id)
        .unwrap()
        .quest_box
        .unwrap();
    assert_eq!(qb_after_upsert.cards.len(), 2);
    assert!(qb_after_upsert
        .cards
        .iter()
        .any(|c| c.uid == "11 22 33 44" && c.label == "Lab Key" && c.lock_mask == 0x03));

    assert!(matches!(
        engine
            .execute_operator_command(ClientCommand::QuestBoxRfidDeleteCard {
                box_id: qbox_id,
                uid: "11 22 33 44".to_string(),
            })
            .await,
        ServerMessage::Ack { .. }
    ));
    let qb_after_del = engine
        .snapshot()
        .devices
        .into_iter()
        .find(|d| d.box_id == qbox_id)
        .unwrap()
        .quest_box
        .unwrap();
    assert_eq!(qb_after_del.cards.len(), 1);
}
