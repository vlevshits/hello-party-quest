use std::io::{BufRead, Write};
use std::time::Duration;

use quest_driver_core::DriverConfig;
use quest_driver_protocol::DEFAULT_SERVER_PORT;
use serde_json::{json, Value};
use tokio::io::{AsyncBufRead, AsyncBufReadExt, AsyncWrite, AsyncWriteExt};

/// Resolves the target driver port using:
/// 1) explicit `--port` CLI override,
/// 2) `QUEST_DRIVER_PORT` environment variable,
/// 3) persisted `DriverConfig::default_config_path()` `server_port`,
/// 4) `DEFAULT_SERVER_PORT` (`4777`).
pub fn resolve_driver_port(port_override: Option<u16>) -> u16 {
    if let Some(p) = port_override.filter(|p| *p >= 1024) {
        return p;
    }
    if let Ok(env_str) = std::env::var("QUEST_DRIVER_PORT") {
        if let Ok(p) = env_str.trim().parse::<u16>() {
            if p >= 1024 {
                return p;
            }
        }
    }
    if let Some(path) = DriverConfig::default_config_path() {
        let cfg = DriverConfig::load_from_path(&path);
        return cfg.server_port;
    }
    DEFAULT_SERVER_PORT
}

/// Parses `--port <N>` or `--port=<N>` from CLI arguments.
pub fn parse_port_arg<I, S>(args: I) -> Option<u16>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    let mut iter = args.into_iter();
    while let Some(arg) = iter.next() {
        let s = arg.as_ref();
        if let Some(rest) = s.strip_prefix("--port=") {
            if let Ok(p) = rest.parse::<u16>() {
                return Some(p);
            }
        } else if s == "--port" {
            if let Some(next) = iter.next() {
                if let Ok(p) = next.as_ref().parse::<u16>() {
                    return Some(p);
                }
            }
        }
    }
    None
}

fn extract_json_rpc_id(line: &str) -> Value {
    serde_json::from_str::<Value>(line)
        .ok()
        .and_then(|v| v.get("id").cloned())
        .unwrap_or(Value::Null)
}

fn format_daemon_unreachable_error(id: Value, endpoint_url: &str, reason: &str) -> String {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "error": {
            "code": -32000,
            "message": format!(
                "Quest Hub Driver is not reachable at {endpoint_url} ({reason}). Launch the Quest Hub Driver app before calling MCP tools."
            )
        }
    })
    .to_string()
}

/// Async stdio line loop forwarding newline-delimited JSON-RPC 2.0 frames to `endpoint_url`.
pub async fn proxy_stdio_lines<R, W>(
    mut reader: R,
    mut writer: W,
    endpoint_url: &str,
) -> std::io::Result<()>
where
    R: AsyncBufRead + Unpin,
    W: AsyncWrite + Unpin,
{
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    let mut line = String::new();
    loop {
        line.clear();
        let read = reader.read_line(&mut line).await?;
        if read == 0 {
            break;
        }
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }

        let id = extract_json_rpc_id(trimmed);
        let resp = match client
            .post(endpoint_url)
            .header(reqwest::header::CONTENT_TYPE, "application/json")
            .body(trimmed.to_string())
            .send()
            .await
        {
            Ok(res) => {
                let status = res.status();
                if status == reqwest::StatusCode::NO_CONTENT || status == reqwest::StatusCode::ACCEPTED
                {
                    continue;
                }
                let text = res.text().await.unwrap_or_default();
                if !status.is_success() {
                    format_daemon_unreachable_error(
                        id,
                        endpoint_url,
                        &format!("HTTP {status}: {}", text.trim()),
                    )
                } else {
                    match serde_json::from_str::<Value>(&text) {
                        Ok(val) => val.to_string(),
                        Err(_) => format_daemon_unreachable_error(
                            id,
                            endpoint_url,
                            "Driver returned non-JSON MCP payload",
                        ),
                    }
                }
            }
            Err(err) => format_daemon_unreachable_error(id, endpoint_url, &err.to_string()),
        };

        writer.write_all(resp.as_bytes()).await?;
        writer.write_all(b"\n").await?;
        writer.flush().await?;
    }

    Ok(())
}

/// Blocking entrypoint for `quest-driver-app --mcp` and the `quest-driver-mcp` binary.
/// Uses synchronous std I/O wrapped around a lightweight current-thread Tokio client so
/// pipes behave deterministically across macOS and Windows consoles.
pub fn run_stdio_proxy_blocking(port_override: Option<u16>) -> i32 {
    let port = resolve_driver_port(port_override);
    let endpoint_url = format!("http://127.0.0.1:{port}/mcp");

    let Ok(rt) = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
    else {
        eprintln!("Failed to initialize async runtime for MCP stdio proxy");
        return 1;
    };

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    let stdin = std::io::stdin();
    let stdout = std::io::stdout();
    let mut out = stdout.lock();

    for line_res in stdin.lock().lines() {
        let Ok(raw) = line_res else {
            break;
        };
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            continue;
        }

        let id = extract_json_rpc_id(trimmed);
        let output_line: Option<String> = rt.block_on(async {
            match client
                .post(&endpoint_url)
                .header(reqwest::header::CONTENT_TYPE, "application/json")
                .body(trimmed.to_string())
                .send()
                .await
            {
                Ok(res) => {
                    let status = res.status();
                    if status == reqwest::StatusCode::NO_CONTENT
                        || status == reqwest::StatusCode::ACCEPTED
                    {
                        return None;
                    }
                    let text = res.text().await.unwrap_or_default();
                    if !status.is_success() {
                        Some(format_daemon_unreachable_error(
                            id,
                            &endpoint_url,
                            &format!("HTTP {status}: {}", text.trim()),
                        ))
                    } else {
                        match serde_json::from_str::<Value>(&text) {
                            Ok(val) => Some(val.to_string()),
                            Err(_) => Some(format_daemon_unreachable_error(
                                id,
                                &endpoint_url,
                                "Driver returned non-JSON MCP payload",
                            )),
                        }
                    }
                }
                Err(err) => Some(format_daemon_unreachable_error(
                    id,
                    &endpoint_url,
                    &err.to_string(),
                )),
            }
        });

        if let Some(reply) = output_line {
            if writeln!(out, "{reply}").is_err() || out.flush().is_err() {
                break;
            }
        }
    }

    0
}
