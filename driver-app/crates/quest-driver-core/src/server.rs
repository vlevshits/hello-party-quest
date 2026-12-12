use std::net::{IpAddr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;

use axum::extract::ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade};
use axum::extract::{ConnectInfo, Query, State};
use axum::http::{header, HeaderMap, Method, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use quest_driver_protocol::{
    parse_client_message, protocol_json_schema, ClientCommand, ErrorCode, ServerMessage,
    MAX_WS_FRAME_BYTES, PENDING_HELLO_TIMEOUT_MS,
};
use serde::Deserialize;
use tokio::net::TcpListener;
use tokio_util::sync::CancellationToken;
use tower_http::cors::{Any, CorsLayer};

use crate::engine::DriverEngine;
use crate::llms::render_llms_txt;
use crate::mcp::handle_mcp_request;

#[derive(Debug, Default, Deserialize)]
pub struct TokenQuery {
    #[serde(default)]
    pub token: Option<String>,
}

pub struct BoundServer {
    pub local_addr: SocketAddr,
    pub shutdown: CancellationToken,
    pub task: tokio::task::JoinHandle<()>,
}

/// Builds the Axum router (`GET /health`, `/state`, `/schema`, `/llms.txt`, `/ws`, and
/// loopback-only `POST /mcp`).
pub fn build_router(engine: Arc<DriverEngine>) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods([Method::GET, Method::OPTIONS])
        .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE]);

    let public_routes = Router::new()
        .route("/health", get(http_health))
        .route("/state", get(http_state))
        .route("/schema", get(http_schema))
        .route("/llms.txt", get(http_llms_txt))
        .route("/ws", get(ws_upgrade))
        .layer(cors);

    let mcp_route = Router::new().route("/mcp", post(http_mcp));

    public_routes.merge(mcp_route).with_state(engine)
}

/// Binds and serves the HTTP/WebSocket/MCP server until `shutdown` is cancelled.
pub async fn serve(
    engine: Arc<DriverEngine>,
    bind_addr: SocketAddr,
) -> std::io::Result<BoundServer> {
    let listener = TcpListener::bind(bind_addr).await?;
    let local_addr = listener.local_addr()?;
    engine.set_bound_port(local_addr.port());

    let shutdown = CancellationToken::new();
    let token = shutdown.clone();
    let router = build_router(engine);

    let task = tokio::spawn(async move {
        let _ = axum::serve(
            listener,
            router.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .with_graceful_shutdown(token.cancelled_owned())
        .await;
    });

    Ok(BoundServer {
        local_addr,
        shutdown,
        task,
    })
}

fn is_loopback_peer(addr: &SocketAddr) -> bool {
    addr.ip().to_canonical().is_loopback()
}

fn extract_bearer_or_query_token(headers: &HeaderMap, query: &TokenQuery) -> Option<String> {
    if let Some(t) = query.token.as_ref().filter(|s| !s.is_empty()) {
        return Some(t.clone());
    }
    headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "))
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    let a_bytes = a.as_bytes();
    let b_bytes = b.as_bytes();
    if a_bytes.len() != b_bytes.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a_bytes.iter().zip(b_bytes.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

async fn http_health(
    State(engine): State<Arc<DriverEngine>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
) -> impl IntoResponse {
    Json(engine.health(is_loopback_peer(&addr)).await)
}

async fn http_state(
    State(engine): State<Arc<DriverEngine>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Query(query): Query<TokenQuery>,
) -> Response {
    if !is_loopback_peer(&addr) {
        let cfg = engine.config.read().await;
        if cfg.lan_enabled {
            let presented = extract_bearer_or_query_token(&headers, &query);
            let authorized = presented
                .as_deref()
                .is_some_and(|tok| constant_time_eq(tok, &cfg.lan_pin));
            if !authorized {
                return (
                    StatusCode::UNAUTHORIZED,
                    Json(serde_json::json!({
                        "code": "unauthorized",
                        "message": "Missing or invalid LAN access PIN"
                    })),
                )
                    .into_response();
            }
        }
    }
    Json(engine.snapshot()).into_response()
}

async fn http_schema() -> Response {
    let schema = protocol_json_schema();
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/schema+json")],
        Json(schema),
    )
        .into_response()
}

async fn http_llms_txt(State(engine): State<Arc<DriverEngine>>) -> Response {
    let lan_enabled = engine.config.read().await.lan_enabled;
    let body = render_llms_txt(engine.bound_port(), lan_enabled);
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "text/markdown; charset=utf-8")],
        body,
    )
        .into_response()
}

fn valid_loopback_host_header(headers: &HeaderMap, expected_port: u16) -> bool {
    let Some(host) = headers.get(header::HOST).and_then(|v| v.to_str().ok()) else {
        return true; // Direct tests or HTTP/1.0 callers without Host
    };
    let host_only = if let Some(stripped) = host.strip_prefix('[') {
        stripped
            .split(']')
            .next()
            .unwrap_or_default()
            .to_ascii_lowercase()
    } else {
        host.split(':').next().unwrap_or_default().to_ascii_lowercase()
    };
    let port_ok = if let Some(p) = host.rsplit(':').next().and_then(|s| s.parse::<u16>().ok()) {
        // Only treat trailing :port as port when not bare IPv6 without brackets
        host.contains("]:") || host.matches(':').count() == 1 && p == expected_port
    } else {
        true
    };
    let is_local_name = host_only == "localhost"
        || host_only
            .parse::<IpAddr>()
            .is_ok_and(|ip| ip.is_loopback());
    is_local_name && port_ok
}

async fn http_mcp(
    State(engine): State<Arc<DriverEngine>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    body: String,
) -> Response {
    if !is_loopback_peer(&addr) {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({ "error": "MCP endpoint is restricted to loopback" })),
        )
            .into_response();
    }

    // Reject cross-origin browser requests and non-loopback Host headers (DNS rebinding protection)
    if headers.contains_key(header::ORIGIN)
        || !valid_loopback_host_header(&headers, engine.bound_port())
    {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({ "error": "Forbidden Origin or Host header on /mcp" })),
        )
            .into_response();
    }

    match handle_mcp_request(&engine, &body).await {
        Some(resp) => (StatusCode::OK, Json(resp)).into_response(),
        None => StatusCode::ACCEPTED.into_response(),
    }
}

async fn ws_upgrade(
    State(engine): State<Arc<DriverEngine>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Query(query): Query<TokenQuery>,
    ws: WebSocketUpgrade,
) -> Response {
    let loopback = is_loopback_peer(&addr);
    let presented_token = extract_bearer_or_query_token(&headers, &query);
    let (lan_enabled, lan_pin) = {
        let cfg = engine.config.read().await;
        (cfg.lan_enabled, cfg.lan_pin.clone())
    };

    let initially_authorized = if loopback || !lan_enabled {
        true
    } else if let Some(tok) = presented_token.as_deref() {
        if constant_time_eq(tok, &lan_pin) {
            true
        } else {
            return (
                StatusCode::UNAUTHORIZED,
                Json(serde_json::json!({
                    "code": "unauthorized",
                    "message": "Invalid LAN access PIN"
                })),
            )
                .into_response();
        }
    } else {
        // Allow pending-hello window (5000 ms) so browser WS clients can pass hello.token
        false
    };

    ws.max_frame_size(MAX_WS_FRAME_BYTES)
        .max_message_size(MAX_WS_FRAME_BYTES)
        .on_upgrade(move |socket| {
            handle_ws_socket(engine, socket, initially_authorized, lan_pin)
        })
}

async fn send_json_frame(
    sender: &mut futures_util::stream::SplitSink<WebSocket, Message>,
    msg: &ServerMessage,
) -> Result<(), ()> {
    let json = serde_json::to_string(msg).map_err(|_| ())?;
    sender.send(Message::Text(json.into())).await.map_err(|_| ())
}

async fn close_unauthorized(
    mut sender: futures_util::stream::SplitSink<WebSocket, Message>,
    reason: &str,
) {
    let err = ServerMessage::Error {
        req_id: None,
        command: Some("hello".to_string()),
        code: ErrorCode::Unauthorized,
        message: reason.to_string(),
        ts_ms: DriverEngine::now_ms(),
    };
    let _ = send_json_frame(&mut sender, &err).await;
    let _ = sender
        .send(Message::Close(Some(CloseFrame {
            code: 4001,
            reason: "Unauthorized".into(),
        })))
        .await;
}

async fn handle_ws_socket(
    engine: Arc<DriverEngine>,
    socket: WebSocket,
    initially_authorized: bool,
    lan_pin: String,
) {
    let (mut ws_tx, mut ws_rx) = socket.split();
    let client_id = DriverEngine::new_client_id();

    if !initially_authorized {
        let deadline = tokio::time::sleep(Duration::from_millis(PENDING_HELLO_TIMEOUT_MS));
        tokio::pin!(deadline);

        loop {
            tokio::select! {
                _ = &mut deadline => {
                    close_unauthorized(ws_tx, "hello authentication deadline exceeded").await;
                    return;
                }
                next_msg = ws_rx.next() => {
                    let Some(Ok(frame)) = next_msg else {
                        return;
                    };
                    match frame {
                        Message::Text(txt) => {
                            if txt.len() > MAX_WS_FRAME_BYTES {
                                close_unauthorized(ws_tx, "Frame exceeds 64 KiB").await;
                                return;
                            }
                            let Ok(parsed) = parse_client_message(&txt) else {
                                close_unauthorized(ws_tx, "First message must be hello with valid token").await;
                                return;
                            };
                            let token_ok = matches!(
                                &parsed.command,
                                ClientCommand::Hello { token: Some(t), .. }
                                if constant_time_eq(t, &lan_pin)
                            );
                            if !token_ok {
                                close_unauthorized(ws_tx, "Invalid or missing LAN PIN in hello.token").await;
                                return;
                            }
                            let mut out_rx = engine.register_client(client_id.clone(), "Pending".to_string(), false);
                            let reply = engine.handle_client_message(&client_id, parsed).await;
                            let is_err = matches!(reply, ServerMessage::Error { .. });
                            if send_json_frame(&mut ws_tx, &reply).await.is_err() || is_err {
                                engine.handle_client_disconnect(&client_id).await;
                                return;
                            }
                            run_authenticated_loop(engine, client_id, ws_tx, ws_rx, &mut out_rx).await;
                            return;
                        }
                        Message::Ping(p) => { let _ = ws_tx.send(Message::Pong(p)).await; }
                        Message::Close(_) => return,
                        _ => {
                            close_unauthorized(ws_tx, "Expected JSON hello text frame").await;
                            return;
                        }
                    }
                }
            }
        }
    }

    let mut out_rx = engine.register_client(client_id.clone(), "Client".to_string(), false);
    run_authenticated_loop(engine, client_id, ws_tx, ws_rx, &mut out_rx).await;
}

async fn run_authenticated_loop(
    engine: Arc<DriverEngine>,
    client_id: String,
    mut ws_tx: futures_util::stream::SplitSink<WebSocket, Message>,
    mut ws_rx: futures_util::stream::SplitStream<WebSocket>,
    out_rx: &mut tokio::sync::mpsc::Receiver<ServerMessage>,
) {
    loop {
        tokio::select! {
            outbound = out_rx.recv() => {
                let Some(msg) = outbound else {
                    break;
                };
                if send_json_frame(&mut ws_tx, &msg).await.is_err() {
                    break;
                }
            }
            inbound = ws_rx.next() => {
                let Some(frame_res) = inbound else {
                    break;
                };
                let Ok(frame) = frame_res else {
                    break;
                };
                match frame {
                    Message::Text(txt) => {
                        if txt.len() > MAX_WS_FRAME_BYTES {
                            let err = ServerMessage::Error {
                                req_id: None,
                                command: None,
                                code: ErrorCode::PayloadTooLarge,
                                message: format!("WebSocket frame exceeds {MAX_WS_FRAME_BYTES} bytes"),
                                ts_ms: DriverEngine::now_ms(),
                            };
                            if send_json_frame(&mut ws_tx, &err).await.is_err() {
                                break;
                            }
                            continue;
                        }
                        let reply = match parse_client_message(&txt) {
                            Ok(parsed) => engine.handle_client_message(&client_id, parsed).await,
                            Err((code, message)) => ServerMessage::Error {
                                req_id: extract_req_id(&txt),
                                command: extract_type(&txt),
                                code,
                                message,
                                ts_ms: DriverEngine::now_ms(),
                            },
                        };
                        if send_json_frame(&mut ws_tx, &reply).await.is_err() {
                            break;
                        }
                    }
                    Message::Binary(_) => {
                        let err = ServerMessage::Error {
                            req_id: None,
                            command: None,
                            code: ErrorCode::UnsupportedCommand,
                            message: "Binary WebSocket frames are unsupported; send UTF-8 JSON text frames".to_string(),
                            ts_ms: DriverEngine::now_ms(),
                        };
                        if send_json_frame(&mut ws_tx, &err).await.is_err() {
                            break;
                        }
                    }
                    Message::Ping(p) => {
                        if ws_tx.send(Message::Pong(p)).await.is_err() {
                            break;
                        }
                    }
                    Message::Close(_) => break,
                    Message::Pong(_) => {}
                }
            }
        }
    }

    engine.handle_client_disconnect(&client_id).await;
}

fn extract_req_id(raw: &str) -> Option<String> {
    serde_json::from_str::<serde_json::Value>(raw)
        .ok()?
        .get("req_id")?
        .as_str()
        .map(ToOwned::to_owned)
}

fn extract_type(raw: &str) -> Option<String> {
    serde_json::from_str::<serde_json::Value>(raw)
        .ok()?
        .get("type")?
        .as_str()
        .map(ToOwned::to_owned)
}
