use schemars::{schema_for, JsonSchema};
use serde::Serialize;

use crate::messages::{ClientMessage, ErrorCode, ServerMessage};
use crate::types::{
    AnimationMode, BoxStatus, ControllerInfo, DeviceState, HealthResponse, StateSnapshot,
    TransportStatus,
};

/// Composite bundle exported at `GET /schema` so draft 2020-12 `$defs` include every
/// protocol envelope and domain model in one self-contained document.
#[derive(Debug, Serialize, JsonSchema)]
#[schemars(title = "QuestHubDriverProtocolV1")]
pub struct ProtocolSchemaBundle {
    pub client_message: ClientMessage,
    pub server_message: ServerMessage,
    /// Unauthenticated JSON payload returned by `GET /health`.
    pub health_response: HealthResponse,
    pub state_snapshot: StateSnapshot,
    pub device_state: DeviceState,
    pub animation_mode: AnimationMode,
    pub box_status: BoxStatus,
    pub transport_status: TransportStatus,
    pub controller_info: ControllerInfo,
    pub error_code: ErrorCode,
}

/// Generates the live JSON Schema (draft 2020-12) for the `v1` driver protocol.
pub fn protocol_json_schema() -> serde_json::Value {
    serde_json::to_value(schema_for!(ProtocolSchemaBundle))
        .unwrap_or_else(|_| serde_json::json!({ "error": "schema serialization failed" }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::messages::{parse_client_message, ClientCommand};
    use crate::types::RgbColor;

    #[test]
    fn parses_client_envelope_with_unit_variant_and_req_id() {
        let json = r#"{"type":"lock_all","req_id":"r-1"}"#;
        let msg = parse_client_message(json).expect("lock_all should parse");
        assert_eq!(msg.req_id.as_deref(), Some("r-1"));
        assert_eq!(msg.command, ClientCommand::LockAll);
    }

    #[test]
    fn distinguishes_unsupported_command_from_invalid_params() {
        let err = parse_client_message(r#"{"type":"launch_missiles","req_id":"1"}"#).unwrap_err();
        assert_eq!(err.0, ErrorCode::UnsupportedCommand);

        let err2 = parse_client_message(r#"{"type":"config_box","box_id":"bad"}"#).unwrap_err();
        assert_eq!(err2.0, ErrorCode::InvalidParams);
    }

    #[test]
    fn animation_mode_roundtrips_with_firmware_tokens() {
        for idx in 0..=10u8 {
            let mode = AnimationMode::from_firmware_str(&idx.to_string()).unwrap();
            assert_eq!(mode.firmware_index(), idx);
            let by_name = AnimationMode::from_firmware_str(mode.as_firmware_str()).unwrap();
            assert_eq!(by_name, mode);
        }
    }

    #[test]
    fn schema_bundle_generates_draft_2020_12() {
        let schema = protocol_json_schema();
        assert_eq!(
            schema.get("$schema").and_then(|v| v.as_str()),
            Some("https://json-schema.org/draft/2020-12/schema")
        );
        let defs = schema.get("$defs").and_then(|v| v.as_object()).unwrap();
        assert!(defs.contains_key("ClientMessage"));
        assert!(defs.contains_key("ServerMessage"));
        assert!(defs.contains_key("HealthResponse"));
        assert!(defs.contains_key("AckData"));
        assert!(defs.contains_key("AnimationMode"));

        let top_props = schema.get("properties").and_then(|v| v.as_object()).unwrap();
        assert!(top_props.contains_key("health_response"));

        // REQ-SCH-02: AckData branches carry descriptions
        let ack_variants = defs["AckData"]["anyOf"]
            .as_array()
            .or_else(|| defs["AckData"]["oneOf"].as_array())
            .expect("AckData should expose anyOf/oneOf branches");
        assert_eq!(ack_variants.len(), 5);
        for branch in ack_variants {
            let desc = branch
                .get("description")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            assert!(!desc.is_empty(), "AckData branch missing description: {branch}");
        }

        // REQ-SCH-02 & REQ-SCH-03: ClientCommand variants carry descriptions and 1..=10 box_id bounds
        let client_variants = defs["ClientMessage"]["oneOf"]
            .as_array()
            .expect("ClientMessage should expose oneOf variants");
        assert!(client_variants.len() >= 35);
        for variant in client_variants {
            let desc = variant
                .get("description")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            assert!(
                !desc.is_empty(),
                "ClientMessage variant missing description: {variant}"
            );
            if let Some(props) = variant.get("properties").and_then(|v| v.as_object()) {
                for key in ["box_id", "except_id"] {
                    if let Some(field_schema) = props.get(key) {
                        assert_eq!(
                            field_schema.get("minimum").and_then(|v| v.as_u64()),
                            Some(1),
                            "Expected minimum: 1 on {key} in {variant}"
                        );
                        assert_eq!(
                            field_schema.get("maximum").and_then(|v| v.as_u64()),
                            Some(10),
                            "Expected maximum: 10 on {key} in {variant}"
                        );
                    }
                }
            }
        }

        // REQ-SCH-03: DeviceState.box_id bounds
        let dev_box_id = &defs["DeviceState"]["properties"]["box_id"];
        assert_eq!(dev_box_id["minimum"], 1);
        assert_eq!(dev_box_id["maximum"], 10);

        // Bug fix: ClientCommand::is_known_type includes enter_hub_ota
        assert!(ClientCommand::is_known_type("enter_hub_ota"));

        // Ensure RgbColor serialization shape is sane
        let color = serde_json::to_value(RgbColor::new(1, 2, 3)).unwrap();
        assert_eq!(color, serde_json::json!({"r": 1, "g": 2, "b": 3}));
    }
}
