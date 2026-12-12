use std::io::Cursor;
use std::net::SocketAddr;

use quest_driver_app::mcp_proxy::{parse_port_arg, proxy_stdio_lines};
use quest_driver_core::{serve, DriverConfig, DriverEngine};
use serde_json::{json, Value};

#[test]
fn parses_port_cli_variants() {
    assert_eq!(parse_port_arg(["--port", "4888"]), Some(4888));
    assert_eq!(parse_port_arg(["--port=4999"]), Some(4999));
    assert_eq!(parse_port_arg(["--other"]), None);
}

#[tokio::test]
async fn mcp_stdio_proxy_forwards_initialize_resources_and_tools() {
    let engine = DriverEngine::new(DriverConfig::default());
    let bound = serve(engine.clone(), SocketAddr::from(([127, 0, 0, 1], 0)))
        .await
        .unwrap();
    let endpoint = format!("http://{}/mcp", bound.local_addr);

    let input_lines = [
        json!({"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}).to_string(),
        json!({"jsonrpc":"2.0","method":"notifications/initialized"}).to_string(),
        json!({"jsonrpc":"2.0","id":2,"method":"resources/list"}).to_string(),
        json!({"jsonrpc":"2.0","id":3,"method":"resources/read","params":{"uri":"questhub://state"}}).to_string(),
        json!({"jsonrpc":"2.0","id":4,"method":"tools/list"}).to_string(),
        json!({"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"set_test_mode","arguments":{"enabled":true,"box_count":3}}}).to_string(),
        json!({"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"list_devices","arguments":{}}}).to_string(),
        json!({"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"emulate_button_event","arguments":{"box_id":2,"event":"pressed"}}}).to_string(),
    ]
    .join("\n")
        + "\n";

    let mut out_buf: Vec<u8> = Vec::new();
    proxy_stdio_lines(Cursor::new(input_lines.into_bytes()), &mut out_buf, &endpoint)
        .await
        .unwrap();

    let out_str = String::from_utf8(out_buf).unwrap();
    let responses: Vec<Value> = out_str
        .lines()
        .map(|l| serde_json::from_str::<Value>(l).expect("valid JSON-RPC line"))
        .collect();

    // Notification produced no response line -> 7 responses for ids 1..=7
    assert_eq!(responses.len(), 7);
    assert_eq!(responses[0]["id"], 1);
    assert_eq!(responses[0]["result"]["serverInfo"]["name"], "quest-hub-driver");
    assert!(responses[0]["result"]["instructions"]
        .as_str()
        .unwrap()
        .contains("questhub://protocol/llms.txt"));

    assert_eq!(responses[1]["id"], 2);
    assert_eq!(responses[1]["result"]["resources"].as_array().unwrap().len(), 3);

    assert_eq!(responses[2]["id"], 3);
    assert!(responses[2]["result"]["contents"][0]["text"]
        .as_str()
        .unwrap()
        .contains("protocol_version"));

    assert_eq!(responses[3]["id"], 4);
    assert_eq!(responses[3]["result"]["tools"].as_array().unwrap().len(), 6);

    assert_eq!(responses[4]["id"], 5);
    assert_eq!(responses[4]["result"]["isError"], false);

    assert_eq!(responses[5]["id"], 6);
    let dev_text = responses[5]["result"]["content"][0]["text"].as_str().unwrap();
    let dev_json: Value = serde_json::from_str(dev_text).unwrap();
    assert_eq!(dev_json["devices"].as_array().unwrap().len(), 3);

    assert_eq!(responses[6]["id"], 7);
    assert_eq!(responses[6]["result"]["isError"], false);

    bound.shutdown.cancel();
    let _ = bound.task.await;
}

#[tokio::test]
async fn mcp_stdio_proxy_emits_structured_error_when_daemon_stopped() {
    let input = json!({"jsonrpc":"2.0","id":42,"method":"tools/list"}).to_string() + "\n";
    let mut out_buf: Vec<u8> = Vec::new();
    // Port 9 (DISCARD) / closed loopback port should fail connection promptly
    proxy_stdio_lines(
        Cursor::new(input.into_bytes()),
        &mut out_buf,
        "http://127.0.0.1:1/mcp",
    )
    .await
    .unwrap();

    let out_str = String::from_utf8(out_buf).unwrap();
    let val: Value = serde_json::from_str(out_str.trim()).unwrap();
    assert_eq!(val["id"], 42);
    assert_eq!(val["error"]["code"], -32000);
    assert!(val["error"]["message"]
        .as_str()
        .unwrap()
        .contains("Quest Hub Driver is not reachable"));
}
