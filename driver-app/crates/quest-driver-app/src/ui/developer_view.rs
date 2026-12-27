use std::sync::Arc;

use gpui::{AnyElement, Context, div, prelude::*, px};
use quest_driver_core::ConsoleCategory;
use quest_driver_protocol::{CMD_MAX_PAYLOAD_BYTES, StateSnapshot};

use crate::theme::Palette;
use crate::ui::components::{
    copy_to_clipboard, hairline_button_icon, kv_row, primary_button_icon, section_card,
    toggle_switch,
};
use crate::ui::icons::UiIcon;
use crate::ui::DriverAppView;

pub fn render_developer_section(
    view: &mut DriverAppView,
    snap: &StateSnapshot,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let l = view.l10n();
    let port = view.runtime.engine.bound_port();
    let health_url = format!("http://127.0.0.1:{port}/health");
    let state_url = format!("http://127.0.0.1:{port}/state");
    let schema_url = format!("http://127.0.0.1:{port}/schema");
    let llms_url = format!("http://127.0.0.1:{port}/llms.txt");
    let mcp_url = format!("http://127.0.0.1:{port}/mcp");

    let endpoint_row = |id: &str, label: &str, url: String| {
        let url_copy = url.clone();
        div()
            .w_full()
            .min_w(px(0.0))
            .flex()
            .items_center()
            .justify_between()
            .gap_2()
            .child(kv_row(label, url, pal))
            .child(hairline_button_icon(
                format!("copy-{id}"),
                UiIcon::Copy,
                l.tr("Copy", "Копировать"),
                pal,
                false,
                false,
                cx.listener(move |v, _, _, cx| {
                    copy_to_clipboard(url_copy.clone(), cx);
                    let msg = v
                        .l10n()
                        .tr("Copied endpoint URL", "URL эндпоинта скопирован");
                    v.set_toast(msg, cx);
                }),
            ))
    };

    let endpoints_card = section_card(
        l.tr("Discovery & Protocol Endpoints", "Эндпоинты и протокол"),
        Some(
            l.tr(
                "Machine-readable schema, llms.txt briefing, and loopback-only MCP endpoint.",
                "Машиночитаемая схема, llms.txt и локальный MCP-эндпоинт.",
            )
            .into(),
        ),
        pal,
        div()
            .flex()
            .flex_col()
            .gap_1p5()
            .child(endpoint_row(
                "health",
                l.tr("Health probe", "Проверка здоровья"),
                health_url,
            ))
            .child(endpoint_row(
                "state",
                l.tr("State snapshot", "Снимок состояния"),
                state_url,
            ))
            .child(endpoint_row("schema", "JSON Schema", schema_url))
            .child(endpoint_row(
                "llms",
                l.tr("Agent guide (llms.txt)", "Гид агента (llms.txt)"),
                llms_url,
            ))
            .child(endpoint_row("mcp", "MCP Streamable HTTP", mcp_url)),
    );

    let (mcp_cmd, mcp_args) = resolve_mcp_command_and_args(port);
    let mcp_config = serde_json::to_string_pretty(&serde_json::json!({
        "mcpServers": {
            "quest-hub-driver": {
                "command": mcp_cmd,
                "args": mcp_args,
            }
        }
    }))
    .unwrap_or_default();
    let mcp_copy = mcp_config.clone();

    let mcp_card = section_card(
        l.tr(
            "IDE & CLI Agent Setup (MCP Stdio Proxy)",
            "Настройка IDE / CLI агентов (MCP Stdio Proxy)",
        ),
        Some(
            l.tr(
                "Attaches to the running driver over loopback HTTP without opening a duplicate serial/BLE handle. Uses the full path to this installation's stdio proxy.",
                "Подключается к работающему драйверу по локальному HTTP без повторного открытия USB/BLE порта.",
            )
            .into(),
        ),
        pal,
        div()
            .flex()
            .flex_col()
            .gap_2()
            .child(
                div()
                    .w_full()
                    .min_w(px(0.0))
                    .p_3()
                    .rounded_lg()
                    .bg(pal.surface_inset)
                    .border_1()
                    .border_color(pal.border_subtle)
                    .text_xs()
                    .text_color(pal.text_secondary)
                    .child(mcp_config),
            )
            .child(
                div()
                    .w_full()
                    .min_w(px(0.0))
                    .flex()
                    .justify_end()
                    .child(hairline_button_icon(
                        "copy-mcp-snippet",
                        UiIcon::Copy,
                        l.tr("Copy MCP Config JSON", "Копировать конфиг MCP"),
                        pal,
                        false,
                        false,
                        cx.listener(move |v, _, _, cx| {
                            copy_to_clipboard(mcp_copy.clone(), cx);
                            let msg = v.l10n().tr(
                                "Copied MCP stdio configuration",
                                "Конфигурация MCP скопирована",
                            );
                            v.set_toast(msg, cx);
                        }),
                    )),
            ),
    );

    let raw_text = view.raw_cmd_input.read(cx).text();
    let byte_len = raw_text.trim().len();
    let too_long = byte_len > CMD_MAX_PAYLOAD_BYTES;
    let connected = !matches!(
        snap.transport.state,
        quest_driver_protocol::TransportState::Disconnected
            | quest_driver_protocol::TransportState::Connecting
    );

    let entries = view.runtime.engine.console_entries();
    let filtered: Vec<_> = entries
        .into_iter()
        .filter(|e| {
            if view.show_heartbeats {
                true
            } else {
                !e.text.contains("HEARTBEAT")
                    && !e.text.contains("SYSTEM_MSG:Alive")
                    && !e.text.contains("Receiver hub is active and listening")
            }
        })
        .rev()
        .take(120)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();

    let console_rows: AnyElement = if filtered.is_empty() {
        div()
            .p_3()
            .text_xs()
            .text_color(pal.text_muted)
            .child(l.tr(
                "No Hub TX/RX frames recorded yet.",
                "Кадры TX/RX от приемника пока не зафиксированы.",
            ))
            .into_any_element()
    } else {
        div()
            .flex()
            .flex_col()
            .gap_1()
            .children(filtered.into_iter().map(|entry| {
                let (tag, tag_color) = match entry.category {
                    ConsoleCategory::Tx => ("TX ", pal.dot_blue),
                    ConsoleCategory::Rx => ("RX ", pal.dot_green),
                    ConsoleCategory::System => ("SYS", pal.dot_amber),
                };
                div()
                    .flex()
                    .items_baseline()
                    .gap_2()
                    .text_xs()
                    .child(div().w(px(28.0)).flex_none().text_color(tag_color).child(tag))
                    .child(div().flex_1().text_color(pal.text_primary).child(entry.text))
            }))
            .into_any_element()
    };

    let console_card = section_card(
        l.tr("Raw Hub Console", "Консоль приемника"),
        Some(
            l.tr(
                "Live ASCII wire traffic and diagnostic raw command escape hatch (max 127 payload bytes).",
                "Живой журнал ASCII-протокола и отправка прямых команд (до 127 байт).",
            )
            .into(),
        ),
        pal,
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .child(toggle_switch(
                                "toggle-heartbeats",
                                view.show_heartbeats,
                                pal,
                                cx.listener(|v, _, _, cx| {
                                    v.show_heartbeats = !v.show_heartbeats;
                                    cx.notify();
                                }),
                            ))
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(pal.text_secondary)
                                    .child(l.tr("Show 3s Heartbeats", "Показывать пульс (3 с)")),
                            ),
                    )
                    .child(hairline_button_icon(
                        "clear-console",
                        UiIcon::Trash,
                        l.tr("Clear", "Очистить"),
                        pal,
                        false,
                        false,
                        cx.listener(|v, _, _, cx| {
                            v.runtime.engine.clear_console();
                            cx.notify();
                        }),
                    )),
            )
            .child(
                div()
                    .id("console-log-scroll")
                    .h(px(210.0))
                    .overflow_y_scroll()
                    .p_3()
                    .rounded_lg()
                    .bg(pal.surface_inset)
                    .border_1()
                    .border_color(pal.border_subtle)
                    .child(console_rows),
            )
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap_2()
                    .child(view.raw_cmd_input.clone())
                    .child(
                        div()
                            .text_xs()
                            .text_color(if too_long {
                                pal.dot_red
                            } else {
                                pal.text_muted
                            })
                            .child(format!("{byte_len} / {CMD_MAX_PAYLOAD_BYTES} B")),
                    )
                    .child(primary_button_icon(
                        "send-raw-cmd",
                        UiIcon::Send,
                        l.tr("Send", "Отправить"),
                        pal,
                        !connected || too_long || byte_len == 0,
                        cx.listener(|v, _, _, cx| {
                            let line = v.raw_cmd_input.read(cx).text();
                            v.submit_raw_command(line, cx);
                        }),
                    )),
            ),
    );

    let _ = Arc::strong_count(&view.runtime);

    div()
        .id("developer-scroll")
        .flex_1()
        .w_full()
        .min_w(px(0.0))
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_6()
        .flex()
        .flex_col()
        .gap_4()
        .child(endpoints_card)
        .child(mcp_card)
        .child(console_card)
        .into_any_element()
}

fn resolve_mcp_command_and_args(port: u16) -> (String, Vec<String>) {
    let port_str = port.to_string();
    let mcp_bin_name = if cfg!(windows) {
        "quest-driver-mcp.exe"
    } else {
        "quest-driver-mcp"
    };

    match std::env::current_exe() {
        Ok(exe) => {
            if let Some(dir) = exe.parent() {
                let sibling = dir.join(mcp_bin_name);
                if sibling.is_file() {
                    return (
                        sibling.display().to_string(),
                        vec!["--port".to_string(), port_str],
                    );
                }
            }
            (
                exe.display().to_string(),
                vec!["--mcp".to_string(), "--port".to_string(), port_str],
            )
        }
        Err(_) => (
            mcp_bin_name.to_string(),
            vec!["--port".to_string(), port_str],
        ),
    }
}
