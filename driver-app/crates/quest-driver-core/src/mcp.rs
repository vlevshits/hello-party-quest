use std::sync::Arc;

use quest_driver_protocol::{
    protocol_json_schema, ClientCommand, DeviceKind, EmulateEventKind, ServerMessage,
};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::engine::DriverEngine;
use crate::llms::render_llms_txt;

const MCP_PROTOCOL_VERSION: &str = "2024-11-05";

const MCP_SERVER_INSTRUCTIONS: &str = "\
Quest Hub Driver MCP Server (Protocol v1).

Before writing client code for games or companion apps, read these MCP resources:
1. questhub://protocol/llms.txt — WebSocket/HTTP protocol guide, auth/CORS, stage & LED command semantics, anim_param formulas, button event lifecycle, AckData mapping, and BLE/ESP-NOW pacing limits.
2. questhub://protocol/schema.json — Draft 2020-12 JSON Schema for ClientMessage, ServerMessage, StateSnapshot, DeviceState, and HealthResponse.

Hardware-free development & verification loop:
  set_test_mode(enabled=true, box_count=4) -> emulate_button_event(box_id, event) -> inspect questhub://state (or list_devices / get_driver_status) -> restore_standby()

Active Controller lease semantics for MCP tools:
- send_hardware_command executes under client_id 'mcp-agent'. When no WebSocket client holds the lease, it auto-claims it; if another WS client holds it, send_hardware_command returns control_held_by_another unless called with force_control=true (which revokes the WS client's lease via control_revoked).
- emulate_button_event, restore_standby, and set_test_mode run as out-of-band operator actions and never acquire, check, or revoke a connected game client's Active Controller lease.
- Read-only tools (get_driver_status, list_devices) and resources (questhub://state, questhub://protocol/*) never modify the lease.";

#[derive(Debug, Deserialize)]
struct JsonRpcRequest {
    #[allow(dead_code)]
    jsonrpc: Option<String>,
    #[serde(default)]
    id: Option<Value>,
    method: String,
    #[serde(default)]
    params: Value,
}

/// Handles a single Streamable HTTP MCP JSON-RPC 2.0 request.
/// Returns `None` for notifications that carry no `id`.
pub async fn handle_mcp_request(engine: &Arc<DriverEngine>, body: &str) -> Option<Value> {
    let req: JsonRpcRequest = match serde_json::from_str(body) {
        Ok(r) => r,
        Err(e) => {
            return Some(json_rpc_error(Value::Null, -32700, format!("Parse error: {e}")));
        }
    };

    let id = req.id.clone();
    if req.method.starts_with("notifications/") && id.is_none() {
        return None;
    }

    let req_id = id.unwrap_or(Value::Null);
    let resp = match req.method.as_str() {
        "initialize" => json_rpc_ok(
            req_id,
            json!({
                "protocolVersion": MCP_PROTOCOL_VERSION,
                "capabilities": {
                    "resources": { "subscribe": false, "listChanged": false },
                    "tools": { "listChanged": false }
                },
                "serverInfo": {
                    "name": "quest-hub-driver",
                    "version": env!("CARGO_PKG_VERSION")
                },
                "instructions": MCP_SERVER_INSTRUCTIONS
            }),
        ),
        "ping" => json_rpc_ok(req_id, json!({})),
        "resources/list" => json_rpc_ok(
            req_id,
            json!({
                "resources": [
                    {
                        "uri": "questhub://protocol/llms.txt",
                        "name": "Quest Hub Driver Protocol (llms.txt)",
                        "description": "Token-efficient Markdown guide and code snippets for v1 driver WebSocket/HTTP API.",
                        "mimeType": "text/markdown"
                    },
                    {
                        "uri": "questhub://protocol/schema.json",
                        "name": "Quest Hub Driver JSON Schema",
                        "description": "Draft 2020-12 JSON Schema generated from quest-driver-protocol.",
                        "mimeType": "application/schema+json"
                    },
                    {
                        "uri": "questhub://state",
                        "name": "Live Driver StateSnapshot",
                        "description": "Current transport, Active Controller lease, and connected/virtual Button Boxes.",
                        "mimeType": "application/json"
                    }
                ]
            }),
        ),
        "resources/read" => handle_resource_read(engine, req_id, &req.params).await,
        "tools/list" => json_rpc_ok(
            req_id,
            json!({
                "tools": [
                    {
                        "name": "get_driver_status",
                        "description": "Returns transport connectivity, Test Mode status, Active Controller lease info, device_count, and HTTP/WS server bind port. Never modifies the controller lease. For the full live snapshot including all devices, read resource questhub://state; see questhub://protocol/llms.txt for endpoint/auth details.",
                        "inputSchema": { "type": "object", "properties": {} }
                    },
                    {
                        "name": "list_devices",
                        "description": "Returns the cached { devices: DeviceState[] } inventory without altering the Active Controller lease. Read resource questhub://state for full transport, controller, and scene state (paused/probing_box_id).",
                        "inputSchema": { "type": "object", "properties": {} }
                    },
                    {
                        "name": "set_test_mode",
                        "description": "Enables or disables Virtual Test Mode (1..10 simulated boxes) for hardware-free client development without acquiring or revoking a WS game client's Active Controller lease. Use with emulate_button_event, questhub://state, and restore_standby.",
                        "inputSchema": {
                            "type": "object",
                            "properties": {
                                "enabled": {
                                    "type": "boolean",
                                    "description": "True to activate simulated boxes; false to disable Test Mode and return to disconnected transport."
                                },
                                "box_count": {
                                    "type": "integer",
                                    "minimum": 1,
                                    "maximum": 20,
                                    "description": "Number of virtual button boxes (1..=20) when enabling Test Mode."
                                },
                                "include_toy_bomb": {
                                    "type": "boolean",
                                    "description": "When enabling Test Mode, also spawn a virtual ToyBomb prop."
                                },
                                "include_quest_box": {
                                    "type": "boolean",
                                    "description": "When enabling Test Mode, also spawn a virtual QuestBox prop."
                                }
                            },
                            "required": ["enabled"]
                        }
                    },
                    {
                        "name": "emulate_button_event",
                        "description": "Triggers a simulated pressed, released, or long_press event in Virtual Test Mode or on any active box of a connected physical Receiver Hub. Runs out-of-band without acquiring, checking, or revoking any connected game client's Active Controller lease. Inspect questhub://state afterward to verify updated DeviceState.",
                        "inputSchema": {
                            "type": "object",
                            "properties": {
                                "box_id": {
                                    "type": "integer",
                                    "minimum": 1,
                                    "maximum": 10,
                                    "description": "Target virtual box ID (1..=10)."
                                },
                                "event": {
                                    "type": "string",
                                    "enum": ["pressed", "released", "long_press"],
                                    "description": "Virtual button event to inject."
                                }
                            },
                            "required": ["box_id", "event"]
                        }
                    },
                    {
                        "name": "send_hardware_command",
                        "description": "Dispatches a typed v1 command JSON object (matching one variant of questhub://protocol/schema.json $defs.ClientMessage) to physical hardware or Virtual Test Mode. Omit 'req_id', and do not pass session/lease commands (hello, ping, get_state, claim_control, release_control). Auto-claims Active Controller as 'mcp-agent' when unclaimed; set force_control=true only when another WebSocket client holds the lease and you intentionally want to revoke it (control_revoked). See questhub://protocol/llms.txt for semantics and defaults.",
                        "inputSchema": {
                            "type": "object",
                            "properties": {
                                "command": {
                                    "type": "object",
                                    "description": "Typed command variant object tagged by 'type' from $defs.ClientMessage (e.g. {\"type\":\"stage_ready\"} or {\"type\":\"highlight_winner\",\"box_id\":1}). Omit 'req_id'. See questhub://protocol/schema.json for all variants and constraints.",
                                    "properties": {
                                        "type": {
                                            "type": "string",
                                            "description": "Snake_case ClientCommand variant name (e.g. stage_ready, stage_go, highlight_winner, lock_all, set_color)."
                                        }
                                    },
                                    "required": ["type"],
                                    "additionalProperties": true
                                },
                                "force_control": {
                                    "type": "boolean",
                                    "default": false,
                                    "description": "If true, forcibly takes over the Active Controller lease before executing, revoking any existing WS controller (control_revoked). Leave false/omitted if unclaimed or if 'mcp-agent' already holds control."
                                }
                            },
                            "required": ["command"]
                        }
                    },
                    {
                        "name": "restore_standby",
                        "description": "Resets all active physical or virtual boxes back to their unlocked standby NVS color/animation (and resets anim_param, paused, probing_box_id). Runs out-of-band without acquiring or revoking any external WebSocket client's Active Controller lease. Inspect questhub://state afterward to confirm standby state.",
                        "inputSchema": { "type": "object", "properties": {} }
                    }
                ]
            }),
        ),
        "tools/call" => handle_tool_call(engine, req_id, &req.params).await,
        other => json_rpc_error(req_id, -32601, format!("Method not found: {other}")),
    };

    Some(resp)
}

async fn handle_resource_read(engine: &Arc<DriverEngine>, id: Value, params: &Value) -> Value {
    let Some(uri) = params.get("uri").and_then(|v| v.as_str()) else {
        return json_rpc_error(id, -32602, "Missing resource 'uri'".to_string());
    };

    match uri {
        "questhub://protocol/llms.txt" => {
            let lan_enabled = engine.config.read().await.lan_enabled;
            let text = render_llms_txt(engine.bound_port(), lan_enabled);
            json_rpc_ok(
                id,
                json!({
                    "contents": [{ "uri": uri, "mimeType": "text/markdown", "text": text }]
                }),
            )
        }
        "questhub://protocol/schema.json" => {
            let text = serde_json::to_string_pretty(&protocol_json_schema()).unwrap_or_default();
            json_rpc_ok(
                id,
                json!({
                    "contents": [{ "uri": uri, "mimeType": "application/schema+json", "text": text }]
                }),
            )
        }
        "questhub://state" => {
            let text = serde_json::to_string_pretty(&engine.snapshot()).unwrap_or_default();
            json_rpc_ok(
                id,
                json!({
                    "contents": [{ "uri": uri, "mimeType": "application/json", "text": text }]
                }),
            )
        }
        _ => json_rpc_error(id, -32602, format!("Unknown resource URI: {uri}")),
    }
}

async fn handle_tool_call(engine: &Arc<DriverEngine>, id: Value, params: &Value) -> Value {
    let Some(name) = params.get("name").and_then(|v| v.as_str()) else {
        return json_rpc_error(id, -32602, "Missing tool 'name'".to_string());
    };
    let args = params.get("arguments").cloned().unwrap_or_else(|| json!({}));

    match name {
        "get_driver_status" => {
            let snap = engine.snapshot();
            let cfg = engine.config.read().await;
            let payload = json!({
                "port": engine.bound_port(),
                "lan_enabled": cfg.lan_enabled,
                "transport": snap.transport,
                "test_mode": snap.test_mode,
                "controller": snap.controller,
                "device_count": snap.devices.len()
            });
            tool_text_result(id, payload, false)
        }
        "list_devices" => {
            let snap = engine.snapshot();
            tool_text_result(id, json!({ "devices": snap.devices }), false)
        }
        "set_test_mode" => {
            let Some(enabled) = args.get("enabled").and_then(|v| v.as_bool()) else {
                return json_rpc_error(id, -32602, "Missing boolean 'enabled'".to_string());
            };
            let box_count = args
                .get("box_count")
                .and_then(|v| v.as_u64())
                .map(|n| n.clamp(1, 20) as u8);
            engine.set_test_mode(enabled, box_count).await;
            if enabled {
                if args.get("include_toy_bomb").and_then(|v| v.as_bool()) == Some(true) {
                    let _ = engine.spawn_virtual_prop(DeviceKind::ToyBomb).await;
                }
                if args.get("include_quest_box").and_then(|v| v.as_bool()) == Some(true) {
                    let _ = engine.spawn_virtual_prop(DeviceKind::QuestBox).await;
                }
            }
            tool_text_result(id, serde_json::to_value(engine.snapshot()).unwrap_or(Value::Null), false)
        }
        "emulate_button_event" => {
            let Some(box_id) = args.get("box_id").and_then(|v| v.as_u64()).and_then(|n| u8::try_from(n).ok()) else {
                return json_rpc_error(id, -32602, "Invalid or missing 'box_id'".to_string());
            };
            let event: EmulateEventKind = match args
                .get("event")
                .cloned()
                .ok_or_else(|| "missing".to_string())
                .and_then(|v| serde_json::from_value(v).map_err(|e| e.to_string()))
            {
                Ok(ev) => ev,
                Err(e) => return json_rpc_error(id, -32602, format!("Invalid 'event': {e}")),
            };
            let reply = engine
                .execute_operator_command(ClientCommand::EmulateEvent { box_id, event })
                .await;
            let is_err = matches!(reply, ServerMessage::Error { .. });
            tool_text_result(id, serde_json::to_value(reply).unwrap_or(Value::Null), is_err)
        }
        "send_hardware_command" => {
            let Some(cmd_val) = args.get("command").cloned() else {
                return json_rpc_error(id, -32602, "Missing 'command' object".to_string());
            };
            let cmd: ClientCommand = match serde_json::from_value(cmd_val) {
                Ok(c) => c,
                Err(e) => return json_rpc_error(id, -32602, format!("Invalid command: {e}")),
            };
            let force = args
                .get("force_control")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let reply = engine.execute_mcp_command(cmd, force).await;
            let is_err = matches!(reply, ServerMessage::Error { .. });
            tool_text_result(id, serde_json::to_value(reply).unwrap_or(Value::Null), is_err)
        }
        "restore_standby" => match engine.restore_standby().await {
            Ok(()) => tool_text_result(id, json!({ "ok": true }), false),
            Err((code, message)) => {
                tool_text_result(id, json!({ "code": code, "message": message }), true)
            }
        },
        _ => json_rpc_error(id, -32601, format!("Unknown tool: {name}")),
    }
}

fn tool_text_result(id: Value, value: Value, is_error: bool) -> Value {
    let text = serde_json::to_string_pretty(&value).unwrap_or_default();
    json_rpc_ok(
        id,
        json!({
            "content": [{ "type": "text", "text": text }],
            "isError": is_error
        }),
    )
}

fn json_rpc_ok(id: Value, result: Value) -> Value {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "result": result
    })
}

fn json_rpc_error(id: Value, code: i64, message: String) -> Value {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "error": { "code": code, "message": message }
    })
}
