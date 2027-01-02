use gpui::{AnyElement, Context, div, prelude::*, px};

use crate::i18n::Language;
use crate::theme::{Palette, ThemeMode};
use crate::ui::components::{
    hairline_button, hairline_button_icon, kv_row, section_card, toggle_switch,
};
use crate::ui::icons::UiIcon;
use crate::ui::DriverAppView;

pub fn render_application_section(
    view: &mut DriverAppView,
    pal: &Palette,
    cx: &mut Context<DriverAppView>,
) -> AnyElement {
    let l = view.l10n();
    let cfg = view.runtime.config_snapshot();
    let current_theme = ThemeMode::from_config_str(&cfg.theme);
    let current_lang = l.lang();
    let cfg_path_str = view
        .runtime
        .config_path
        .as_ref()
        .map(|p| p.display().to_string())
        .unwrap_or_else(|| {
            l.tr(
                "Default in-memory configuration",
                "Конфигурация по умолчанию (в памяти)",
            )
            .to_string()
        });

    let app_card = section_card(
        l.tr("Application", "Приложение"),
        Some(
            l.tr(
                "Interface language, light/dark appearance, startup update checks, and config file location.",
                "Язык интерфейса, светлая/тёмная тема, проверка обновлений при запуске и путь к настройкам.",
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
                    .flex_wrap()
                    .items_center()
                    .justify_between()
                    .gap_2()
                    .child(
                        div()
                            .text_xs()
                            .font_weight(gpui::FontWeight::MEDIUM)
                            .text_color(pal.text_primary)
                            .child(l.tr("Language", "Язык")),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_1p5()
                            .children([Language::En, Language::Ru].into_iter().map(|lang_opt| {
                                hairline_button_icon(
                                    format!("lang-{}", lang_opt.as_config_str()),
                                    UiIcon::Globe,
                                    lang_opt.native_label(),
                                    pal,
                                    current_lang == lang_opt,
                                    false,
                                    cx.listener(move |v, _, _, cx| {
                                        v.set_language(lang_opt, cx);
                                    }),
                                )
                            })),
                    ),
            )
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .items_center()
                    .justify_between()
                    .gap_2()
                    .child(
                        div()
                            .text_xs()
                            .font_weight(gpui::FontWeight::MEDIUM)
                            .text_color(pal.text_primary)
                            .child(l.tr("Appearance", "Тема")),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_1p5()
                            .children(
                                [ThemeMode::System, ThemeMode::Dark, ThemeMode::Light]
                                    .into_iter()
                                    .map(|mode| {
                                        let label = match mode {
                                            ThemeMode::System => l.tr("System", "Системная"),
                                            ThemeMode::Dark => l.tr("Dark", "Тёмная"),
                                            ThemeMode::Light => l.tr("Light", "Светлая"),
                                        };
                                        hairline_button(
                                            format!("theme-{}", mode.as_config_str()),
                                            label,
                                            pal,
                                            current_theme == mode,
                                            false,
                                            cx.listener(move |v, _, _, cx| {
                                                v.runtime.update_config_async(move |c| {
                                                    c.theme = mode.as_config_str().to_string();
                                                });
                                                cx.notify();
                                            }),
                                        )
                                    }),
                            ),
                    ),
            )
            .child(
                div()
                    .w_full()
                    .min_w(px(0.0))
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap_3()
                    .child(
                        div()
                            .flex_1()
                            .min_w(px(0.0))
                            .text_xs()
                            .font_weight(gpui::FontWeight::MEDIUM)
                            .text_color(pal.text_primary)
                            .child(l.tr(
                                "Check for GitHub firmware releases on startup",
                                "Проверять обновления прошивок на GitHub при запуске",
                            )),
                    )
                    .child(toggle_switch(
                        "toggle-startup-updates",
                        cfg.check_updates_on_startup,
                        pal,
                        cx.listener(move |v, _, _, cx| {
                            let next = !cfg.check_updates_on_startup;
                            v.runtime.update_config_async(move |c| {
                                c.check_updates_on_startup = next;
                            });
                            cx.notify();
                        }),
                    )),
            )
            .child(kv_row(
                l.tr("Settings file", "Файл настроек"),
                cfg_path_str,
                pal,
            )),
    );

    div()
        .id("application-scroll")
        .flex_1()
        .w_full()
        .min_w(px(0.0))
        .overflow_y_scroll()
        .overflow_x_hidden()
        .p_6()
        .flex()
        .flex_col()
        .gap_4()
        .child(app_card)
        .into_any_element()
}
