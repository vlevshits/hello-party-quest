#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::cell::{Cell, RefCell};
use std::rc::Rc;
use std::sync::Arc;
use std::time::Duration;

use gpui::{
    App, Application, Bounds, KeyBinding, Menu, MenuItem, SystemMenuType, Timer, TitlebarOptions,
    WindowBounds, WindowHandle, WindowKind, WindowOptions, point, prelude::*, px, size,
};
use quest_driver_app::actions::{
    CloseWindow, HideApp, HideOtherApps, OpenMiniWidget, QuitApp, RestoreStandbyAction,
    ShowAllApps, ShowWindow, SwitchToFullWindow, ToggleMiniWidget,
};
use quest_driver_app::mcp_proxy::{parse_port_arg, run_stdio_proxy_blocking};
use quest_driver_app::runtime::DriverRuntime;
use quest_driver_app::tray::{TrayAction, TrayController};
use quest_driver_app::ui::DriverAppView;
use quest_driver_app::ui::mini_widget_view::{MiniWidgetView, mini_widget_initial_size};

type MainWindowSlot = Rc<Cell<Option<WindowHandle<DriverAppView>>>>;
type MiniWindowSlot = Rc<Cell<Option<WindowHandle<MiniWidgetView>>>>;
type SwitchFlag = Rc<Cell<bool>>;

struct SwitchGuard(SwitchFlag);

impl Drop for SwitchGuard {
    fn drop(&mut self) {
        self.0.set(false);
    }
}

fn open_main_window(
    runtime: Arc<DriverRuntime>,
    cx: &mut App,
) -> Option<WindowHandle<DriverAppView>> {
    let bounds = Bounds::centered(None, size(px(1080.0), px(720.0)), cx);
    cx.open_window(
        WindowOptions {
            window_bounds: Some(WindowBounds::Windowed(bounds)),
            window_min_size: Some(size(px(880.0), px(580.0))),
            titlebar: Some(TitlebarOptions {
                title: Some("Quest Hub Driver".into()),
                appears_transparent: false,
                ..Default::default()
            }),
            is_resizable: true,
            is_minimizable: true,
            ..Default::default()
        },
        |window, cx| cx.new(|cx| DriverAppView::new(Arc::clone(&runtime), window, cx)),
    )
    .ok()
}

fn open_mini_widget_window(
    runtime: Arc<DriverRuntime>,
    cx: &mut App,
) -> Option<WindowHandle<MiniWidgetView>> {
    let count = runtime.engine.snapshot().devices.len();
    let bounds = Bounds::centered(None, mini_widget_initial_size(count), cx);
    let kind = if cfg!(target_os = "macos") {
        WindowKind::PopUp
    } else {
        WindowKind::Normal
    };
    cx.open_window(
        WindowOptions {
            window_bounds: Some(WindowBounds::Windowed(bounds)),
            window_min_size: Some(size(px(136.0), px(180.0))),
            titlebar: Some(TitlebarOptions {
                title: Some("Quest Hub Mini".into()),
                appears_transparent: true,
                traffic_light_position: Some(point(px(10.0), px(9.0))),
            }),
            focus: true,
            show: true,
            kind,
            is_movable: true,
            is_resizable: true,
            is_minimizable: false,
            ..Default::default()
        },
        |window, cx| cx.new(|cx| MiniWidgetView::new(Arc::clone(&runtime), window, cx)),
    )
    .ok()
}

fn close_main(main_handle: &MainWindowSlot, cx: &mut App) {
    if let Some(handle) = main_handle.take() {
        let _ = handle.update(cx, |_, window, _| {
            window.remove_window();
        });
    }
}

fn close_mini(mini_handle: &MiniWindowSlot, cx: &mut App) {
    if let Some(handle) = mini_handle.take() {
        let _ = handle.update(cx, |_, window, _| {
            window.remove_window();
        });
    }
}

fn ensure_main(main_handle: &MainWindowSlot, runtime: &Arc<DriverRuntime>, cx: &mut App) {
    if main_handle.get().is_none() {
        main_handle.set(open_main_window(Arc::clone(runtime), cx));
    }
    cx.activate(true);
}

fn spawn_switch_to_mini(
    main_handle: &MainWindowSlot,
    mini_handle: &MiniWindowSlot,
    switching: &SwitchFlag,
    runtime: &Arc<DriverRuntime>,
    cx: &mut App,
) {
    if switching.get() || mini_handle.get().is_some() {
        return;
    }
    switching.set(true);
    let guard = SwitchGuard(Rc::clone(switching));
    let main_handle = Rc::clone(main_handle);
    let mini_handle = Rc::clone(mini_handle);
    let runtime = Arc::clone(runtime);

    cx.spawn(async move |cx| {
        let _guard = guard;
        let closed_any = cx
            .update(|cx| {
                let had_main = main_handle.get().is_some();
                if had_main {
                    close_main(&main_handle, cx);
                }
                had_main
            })
            .unwrap_or(false);

        // Let MacWindow::drop's async native window.close() finish before opening the panel.
        if closed_any {
            Timer::after(Duration::from_millis(15)).await;
        }

        let _ = cx.update(|cx| {
            if mini_handle.get().is_none() {
                mini_handle.set(open_mini_widget_window(Arc::clone(&runtime), cx));
            }
        });
    })
    .detach();
}

fn spawn_switch_to_full(
    main_handle: &MainWindowSlot,
    mini_handle: &MiniWindowSlot,
    switching: &SwitchFlag,
    runtime: &Arc<DriverRuntime>,
    cx: &mut App,
) {
    if switching.get() {
        return;
    }
    switching.set(true);
    let guard = SwitchGuard(Rc::clone(switching));
    let main_handle = Rc::clone(main_handle);
    let mini_handle = Rc::clone(mini_handle);
    let runtime = Arc::clone(runtime);

    cx.spawn(async move |cx| {
        let _guard = guard;
        let closed_any = cx
            .update(|cx| {
                let had_mini = mini_handle.get().is_some();
                if had_mini {
                    close_mini(&mini_handle, cx);
                }
                had_mini
            })
            .unwrap_or(false);

        // Let MacWindow::drop's async NSPanel::close() finish before opening the main window.
        if closed_any {
            Timer::after(Duration::from_millis(15)).await;
        }

        let _ = cx.update(|cx| {
            ensure_main(&main_handle, &runtime, cx);
        });
    })
    .detach();
}

fn spawn_toggle_mini_widget(
    main_handle: &MainWindowSlot,
    mini_handle: &MiniWindowSlot,
    switching: &SwitchFlag,
    runtime: &Arc<DriverRuntime>,
    cx: &mut App,
) {
    if mini_handle.get().is_some() {
        let mini_handle = Rc::clone(mini_handle);
        cx.spawn(async move |cx| {
            let _ = cx.update(|cx| {
                close_mini(&mini_handle, cx);
            });
        })
        .detach();
    } else {
        spawn_switch_to_mini(main_handle, mini_handle, switching, runtime, cx);
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.iter().any(|a| a == "--mcp") {
        let port = parse_port_arg(&args);
        std::process::exit(run_stdio_proxy_blocking(port));
    }

    let runtime = DriverRuntime::start();
    let app = Application::new().with_assets(quest_driver_app::ui::icons::IconAssets);
    let main_handle: MainWindowSlot = Rc::new(Cell::new(None));
    let mini_handle: MiniWindowSlot = Rc::new(Cell::new(None));
    let switching: SwitchFlag = Rc::new(Cell::new(false));

    {
        let main_handle = Rc::clone(&main_handle);
        let runtime = Arc::clone(&runtime);
        app.on_reopen(move |cx: &mut App| {
            if cx.windows().is_empty() {
                ensure_main(&main_handle, &runtime, cx);
            } else {
                cx.activate(true);
            }
        });
    }

    app.run(move |cx: &mut App| {
        cx.bind_keys([
            KeyBinding::new("cmd-q", QuitApp, None),
            KeyBinding::new("cmd-h", HideApp, None),
            KeyBinding::new("cmd-alt-h", HideOtherApps, None),
            KeyBinding::new("cmd-w", CloseWindow, None),
            KeyBinding::new("cmd-shift-m", ToggleMiniWidget, None),
        ]);

        cx.on_action(|_: &QuitApp, cx: &mut App| {
            cx.quit();
        });
        cx.on_action(|_: &HideApp, cx: &mut App| {
            cx.hide();
        });
        cx.on_action(|_: &HideOtherApps, cx: &mut App| {
            cx.hide_other_apps();
        });
        cx.on_action(|_: &ShowAllApps, cx: &mut App| {
            cx.unhide_other_apps();
        });
        {
            let main_handle = Rc::clone(&main_handle);
            let mini_handle = Rc::clone(&mini_handle);
            let switching = Rc::clone(&switching);
            let runtime = Arc::clone(&runtime);
            cx.on_action(move |_: &ShowWindow, cx: &mut App| {
                spawn_switch_to_full(&main_handle, &mini_handle, &switching, &runtime, cx);
            });
        }
        {
            let main_handle = Rc::clone(&main_handle);
            let mini_handle = Rc::clone(&mini_handle);
            let switching = Rc::clone(&switching);
            let runtime = Arc::clone(&runtime);
            cx.on_action(move |_: &OpenMiniWidget, cx: &mut App| {
                spawn_switch_to_mini(&main_handle, &mini_handle, &switching, &runtime, cx);
            });
        }
        {
            let main_handle = Rc::clone(&main_handle);
            let mini_handle = Rc::clone(&mini_handle);
            let switching = Rc::clone(&switching);
            let runtime = Arc::clone(&runtime);
            cx.on_action(move |_: &SwitchToFullWindow, cx: &mut App| {
                spawn_switch_to_full(&main_handle, &mini_handle, &switching, &runtime, cx);
            });
        }
        {
            let main_handle = Rc::clone(&main_handle);
            let mini_handle = Rc::clone(&mini_handle);
            let switching = Rc::clone(&switching);
            let runtime = Arc::clone(&runtime);
            cx.on_action(move |_: &ToggleMiniWidget, cx: &mut App| {
                spawn_toggle_mini_widget(&main_handle, &mini_handle, &switching, &runtime, cx);
            });
        }
        {
            let main_handle = Rc::clone(&main_handle);
            let mini_handle = Rc::clone(&mini_handle);
            cx.on_action(move |_: &CloseWindow, cx: &mut App| {
                let active = cx.active_window();
                let main_handle = Rc::clone(&main_handle);
                let mini_handle = Rc::clone(&mini_handle);
                cx.spawn(async move |cx| {
                    let _ = cx.update(|cx| {
                        if let Some(active) = active {
                            let main_match = main_handle
                                .get()
                                .is_some_and(|h| h.window_id() == active.window_id());
                            let mini_match = mini_handle
                                .get()
                                .is_some_and(|h| h.window_id() == active.window_id());
                            let _ = active.update(cx, |_, window, _| {
                                window.remove_window();
                            });
                            if main_match {
                                main_handle.set(None);
                            }
                            if mini_match {
                                mini_handle.set(None);
                            }
                        } else {
                            close_main(&main_handle, cx);
                            close_mini(&mini_handle, cx);
                        }
                    });
                })
                .detach();
            });
        }
        {
            let runtime = Arc::clone(&runtime);
            cx.on_action(move |_: &RestoreStandbyAction, _| {
                let engine = Arc::clone(&runtime.engine);
                runtime.tokio_rt.spawn(async move {
                    let _ = engine.restore_standby().await;
                });
            });
        }

        cx.set_menus(vec![
            Menu {
                name: "Quest Hub Driver".into(),
                items: vec![
                    MenuItem::os_submenu("Services", SystemMenuType::Services),
                    MenuItem::separator(),
                    MenuItem::action("Hide Quest Hub Driver", HideApp),
                    MenuItem::action("Hide Others", HideOtherApps),
                    MenuItem::action("Show All", ShowAllApps),
                    MenuItem::separator(),
                    MenuItem::action("Quit Quest Hub Driver", QuitApp),
                ],
            },
            Menu {
                name: "Hardware".into(),
                items: vec![MenuItem::action("Restore Standby", RestoreStandbyAction)],
            },
            Menu {
                name: "Window".into(),
                items: vec![
                    MenuItem::action("Show Window", ShowWindow),
                    MenuItem::action("Mini Widget", ToggleMiniWidget),
                    MenuItem::action("Close Window", CloseWindow),
                ],
            },
        ]);

        if let Some(handle) = open_main_window(Arc::clone(&runtime), cx) {
            main_handle.set(Some(handle));
        }
        cx.activate(true);

        // Closing windows hides the UI to the menu bar / tray without stopping transports or server.
        {
            let main_handle = Rc::clone(&main_handle);
            let mini_handle = Rc::clone(&mini_handle);
            cx.on_window_closed(move |cx| {
                let open_ids: Vec<_> = cx.windows().into_iter().map(|w| w.window_id()).collect();
                if let Some(handle) = main_handle.get() {
                    if !open_ids.contains(&handle.window_id()) {
                        main_handle.set(None);
                    }
                }
                if let Some(handle) = mini_handle.get() {
                    if !open_ids.contains(&handle.window_id()) {
                        mini_handle.set(None);
                    }
                }
            })
            .detach();
        }

        // Ensure Cmd+Q or Tray Quit runs clean standby + GOT-004 disconnect teardown.
        {
            let runtime = Arc::clone(&runtime);
            cx.on_app_quit(move |_cx| {
                let rt = Arc::clone(&runtime);
                async move {
                    rt.graceful_shutdown();
                }
            })
            .detach();
        }

        let initial_lang =
            quest_driver_app::i18n::Language::from_config_str(&runtime.config_snapshot().language);
        let tray: Rc<RefCell<Option<TrayController>>> = Rc::new(RefCell::new(
            TrayController::new(&runtime.engine.snapshot(), initial_lang).ok(),
        ));

        // Poll tray menu actions + keep tray status synchronized on the main GPUI loop.
        let runtime_loop = Arc::clone(&runtime);
        let main_handle_loop = Rc::clone(&main_handle);
        let mini_handle_loop = Rc::clone(&mini_handle);
        let switching_loop = Rc::clone(&switching);
        let tray_loop = Rc::clone(&tray);

        cx.spawn(async move |cx| loop {
            Timer::after(Duration::from_millis(50)).await;
            let mut should_quit = false;

            let res = cx.update(|cx| {
                let snap = runtime_loop.engine.snapshot();
                let lang = quest_driver_app::i18n::Language::from_config_str(
                    &runtime_loop.config_snapshot().language,
                );
                let mut actions = Vec::new();
                {
                    let mut tray_ref = tray_loop.borrow_mut();
                    if let Some(tray) = tray_ref.as_mut() {
                        tray.update_status(&snap, lang);
                        while let Some(action) = tray.poll_action() {
                            actions.push(action);
                        }
                    }
                }

                for action in actions {
                    match action {
                        TrayAction::ToggleWindow => {
                            if cx.windows().is_empty() {
                                ensure_main(&main_handle_loop, &runtime_loop, cx);
                            } else {
                                close_main(&main_handle_loop, cx);
                                close_mini(&mini_handle_loop, cx);
                            }
                        }
                        TrayAction::ToggleMiniWidget => {
                            spawn_toggle_mini_widget(
                                &main_handle_loop,
                                &mini_handle_loop,
                                &switching_loop,
                                &runtime_loop,
                                cx,
                            );
                        }
                        TrayAction::RestoreStandby => {
                            let engine = Arc::clone(&runtime_loop.engine);
                            runtime_loop.tokio_rt.spawn(async move {
                                let _ = engine.restore_standby().await;
                            });
                        }
                        TrayAction::ToggleTestMode => {
                            let next = !runtime_loop.engine.snapshot().test_mode;
                            runtime_loop.set_test_mode(next, None);
                        }
                        TrayAction::Quit => {
                            should_quit = true;
                        }
                    }
                }

                if should_quit {
                    cx.quit();
                }
            });

            if res.is_err() || should_quit {
                break;
            }
        })
        .detach();
    });
}
